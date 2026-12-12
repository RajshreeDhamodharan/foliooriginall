import { useMemo, useState, type ReactNode, type RefObject } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import { ArrowUpRight, Check, Copy, Link2, Plus } from 'lucide-react';
import type { Note, ReadingFont } from '../types/note.ts';
import {
  computeBacklinks,
  decodeWikiHref,
  findNoteByTitle,
  preprocessWikiLinks,
} from '../lib/vaultIndex.ts';

interface MarkdownPreviewProps {
  note: Note;
  allNotes: Note[];
  readingFont: ReadingFont;
  previewScrollRef: RefObject<HTMLDivElement | null>;
  previewContentRef: RefObject<HTMLDivElement | null>;
  onWikiLinkClick: (targetTitle: string) => void;
  onSelectNote: (noteId: string) => void;
  onToggleTaskCheckbox: (checkboxIndex: number) => void;
}

function CodeBlockPre({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);

  const extractText = (node: ReactNode): string => {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractText).join('');
    if (node && typeof node === 'object' && 'props' in node) {
      const props = (node as { props?: { children?: ReactNode } }).props;
      return extractText(props?.children);
    }
    return '';
  };

  const handleCopy = async () => {
    const text = extractText(children);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={handleCopy}
        className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded border border-zinc-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 px-2 py-1 text-[11px] font-sans text-zinc-600 dark:text-slate-300 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
        aria-label="Copy code block"
      >
        {copied ? (
          <>
            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" />
            <span>Copy</span>
          </>
        )}
      </button>
      <pre>{children}</pre>
    </div>
  );
}

export function MarkdownPreview({
  note,
  allNotes,
  readingFont,
  previewScrollRef,
  previewContentRef,
  onWikiLinkClick,
  onSelectNote,
  onToggleTaskCheckbox,
}: MarkdownPreviewProps) {
  const processedMarkdown = useMemo(
    () => preprocessWikiLinks(note.content),
    [note.content]
  );

  const backlinks = useMemo(
    () => computeBacklinks(allNotes, note),
    [allNotes, note]
  );

  let taskCheckboxCounter = 0;

  return (
    <div
      ref={previewScrollRef}
      className="h-full overflow-y-auto bg-white dark:bg-[#0b0e14] px-7 py-6 sm:px-10 sm:py-8 folio-scroll"
    >
      <div className="mx-auto max-w-[70ch]">
        <div
          ref={previewContentRef}
          className={`folio-prose ${readingFont === 'serif' ? 'folio-prose-serif' : ''}`}
        >
          {note.content.trim() ? (
            <Markdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeSanitize]}
              components={{
                a: ({ href, children }) => {
                  const wikiTarget = decodeWikiHref(href);
                  if (wikiTarget !== null) {
                    const existing = findNoteByTitle(allNotes, wikiTarget);
                    if (existing) {
                      return (
                        <button
                          type="button"
                          onClick={() => onWikiLinkClick(wikiTarget)}
                          className="folio-wiki-link inline font-medium text-blue-600 dark:text-blue-400 underline decoration-blue-400/50 underline-offset-3 hover:decoration-blue-600 dark:hover:decoration-blue-300 cursor-pointer text-left"
                          title={`Open “${existing.title}”`}
                        >
                          {children}
                        </button>
                      );
                    }
                    return (
                      <button
                        type="button"
                        onClick={() => onWikiLinkClick(wikiTarget)}
                        className="folio-wiki-link inline-flex items-baseline gap-0.5 font-medium text-amber-700 dark:text-amber-400 underline decoration-dashed decoration-amber-500/60 underline-offset-3 hover:text-amber-800 dark:hover:text-amber-300 cursor-pointer text-left"
                        title={`Create new note “${wikiTarget}”`}
                      >
                        <span>{children}</span>
                        <Plus className="inline h-3 w-3 self-center opacity-75" />
                      </button>
                    );
                  }

                  const isAnchor = href?.startsWith('#');
                  return (
                    <a
                      href={href}
                      target={isAnchor ? undefined : '_blank'}
                      rel={isAnchor ? undefined : 'noopener noreferrer'}
                      className="inline-flex items-baseline gap-0.5"
                    >
                      <span>{children}</span>
                      {!isAnchor && (
                        <ArrowUpRight className="inline h-3 w-3 self-center opacity-60" />
                      )}
                    </a>
                  );
                },
                input: ({ type, checked, ...rest }) => {
                  if (type === 'checkbox') {
                    const currentIdx = taskCheckboxCounter++;
                    return (
                      <input
                        type="checkbox"
                        checked={Boolean(checked)}
                        onChange={() => onToggleTaskCheckbox(currentIdx)}
                        aria-label={`Toggle task item ${currentIdx + 1}`}
                      />
                    );
                  }
                  return <input type={type} checked={checked} {...rest} readOnly />;
                },
                pre: ({ children }) => <CodeBlockPre>{children}</CodeBlockPre>,
              }}
            >
              {processedMarkdown}
            </Markdown>
          ) : (
            <p className="text-sm italic text-zinc-400 dark:text-slate-500">
              Nothing in this note yet. Start typing Markdown on the left to preview it here.
            </p>
          )}
        </div>

        {/* Backlinks Section */}
        <section
          aria-label="Backlinks"
          className="mt-14 border-t border-zinc-200 dark:border-slate-800 pt-6 pb-8"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-slate-400">
            <Link2 className="h-3.5 w-3.5" />
            <span>Backlinks</span>
            <span className="font-mono font-normal tabular-nums text-zinc-400 dark:text-slate-500">
              ({backlinks.length})
            </span>
          </div>

          {backlinks.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-400 dark:text-slate-500">
              No other notes link to <span className="font-mono">[[{note.title}]]</span> yet.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {backlinks.map(({ sourceNote, snippet }) => (
                <button
                  key={sourceNote.id}
                  type="button"
                  onClick={() => onSelectNote(sourceNote.id)}
                  className="block w-full rounded-lg border border-zinc-200/90 dark:border-slate-800 bg-zinc-50/70 dark:bg-[#0f141f] px-3.5 py-2.5 text-left hover:border-blue-300 dark:hover:border-blue-800 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-slate-100">
                      {sourceNote.title}
                    </span>
                    <span className="text-[11px] text-zinc-400 dark:text-slate-500">
                      {sourceNote.folder || 'Vault Root'}
                    </span>
                  </div>
                  {snippet && (
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-600 dark:text-slate-400">
                      {snippet}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
