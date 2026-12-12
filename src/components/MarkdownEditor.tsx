import { useMemo, useRef, useState, type RefObject } from 'react';
import {
  Bold,
  CheckSquare,
  Code,
  Heading2,
  Italic,
  Link2,
  List,
  Table,
} from 'lucide-react';
import type { Note } from '../types/note.ts';
import { getTextStats } from '../lib/vaultIndex.ts';

interface MarkdownEditorProps {
  note: Note;
  allNotes: Note[];
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChangeContent: (content: string) => void;
  onScrollRatio?: (ratio: number) => void;
}

interface AutocompleteState {
  startIndex: number;
  query: string;
}

export function MarkdownEditor({
  note,
  allNotes,
  textareaRef,
  onChangeContent,
  onScrollRatio,
}: MarkdownEditorProps) {
  const [autocomplete, setAutocomplete] = useState<AutocompleteState | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const suppressScrollRef = useRef(false);

  const stats = useMemo(() => getTextStats(note.content), [note.content]);

  const matchingNotes = useMemo(() => {
    if (!autocomplete) return [];
    const q = autocomplete.query.toLowerCase();
    return allNotes
      .filter((n) => n.id !== note.id && n.title.toLowerCase().includes(q))
      .slice(0, 7);
  }, [autocomplete, allNotes, note.id]);

  const detectAutocomplete = (text: string, cursorPos: number) => {
    const beforeCursor = text.slice(0, cursorPos);
    const lastOpen = beforeCursor.lastIndexOf('[[');
    if (lastOpen === -1) {
      setAutocomplete(null);
      return;
    }
    const between = beforeCursor.slice(lastOpen + 2);
    if (between.includes(']]') || between.includes('\n')) {
      setAutocomplete(null);
      return;
    }
    setAutocomplete({ startIndex: lastOpen, query: between });
    setSelectedIndex(0);
  };

  const insertWikiAutocomplete = (targetTitle: string) => {
    const el = textareaRef.current;
    if (!el || !autocomplete) return;
    const cursorPos = el.selectionStart ?? note.content.length;
    const before = note.content.slice(0, autocomplete.startIndex);
    const after = note.content.slice(cursorPos);
    const insertion = `[[${targetTitle}]]`;
    const next = `${before}${insertion}${after}`;
    onChangeContent(next);
    setAutocomplete(null);

    const nextPos = before.length + insertion.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const applyWrapSyntax = (prefix: string, suffix: string, placeholder: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const selected = note.content.slice(start, end);
    const inner = selected || placeholder;
    const next =
      note.content.slice(0, start) + prefix + inner + suffix + note.content.slice(end);
    onChangeContent(next);

    requestAnimationFrame(() => {
      el.focus();
      const selStart = start + prefix.length;
      const selEnd = selStart + inner.length;
      el.setSelectionRange(selStart, selEnd);
    });
  };

  const insertAtLineStart = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const lineStart = note.content.lastIndexOf('\n', start - 1) + 1;
    const next =
      note.content.slice(0, lineStart) + prefix + note.content.slice(lineStart);
    onChangeContent(next);

    requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const insertBlockSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? note.content.length;
    const needsLeadingNewline = start > 0 && note.content[start - 1] !== '\n';
    const insertion = (needsLeadingNewline ? '\n\n' : '') + snippet;
    const next =
      note.content.slice(0, start) + insertion + note.content.slice(start);
    onChangeContent(next);

    requestAnimationFrame(() => {
      el.focus();
      const pos = start + insertion.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (autocomplete && matchingNotes.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % matchingNotes.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + matchingNotes.length) % matchingNotes.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertWikiAutocomplete(matchingNotes[selectedIndex].title);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setAutocomplete(null);
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const next =
        note.content.slice(0, start) + '  ' + note.content.slice(end);
      onChangeContent(next);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (!onScrollRatio || suppressScrollRef.current) return;
    const el = e.currentTarget;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll > 0) {
      onScrollRatio(el.scrollTop / maxScroll);
    }
  };

  return (
    <div className="relative flex h-full flex-col bg-white dark:bg-[#0b0e14]">
      {/* Markdown Formatting Bar */}
      <div className="flex items-center gap-0.5 overflow-x-auto border-b border-zinc-200/80 dark:border-slate-800/80 px-3 py-1.5 bg-zinc-50/60 dark:bg-[#0f141f]">
        <button
          type="button"
          onClick={() => insertAtLineStart('## ')}
          className="flex h-7 items-center gap-1 rounded px-2 text-xs text-zinc-600 dark:text-slate-300 hover:bg-zinc-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Heading 2"
          aria-label="Insert heading"
        >
          <Heading2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyWrapSyntax('**', '**', 'bold text')}
          className="flex h-7 items-center rounded px-2 text-xs text-zinc-600 dark:text-slate-300 hover:bg-zinc-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Bold"
          aria-label="Bold"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyWrapSyntax('*', '*', 'italic text')}
          className="flex h-7 items-center rounded px-2 text-xs text-zinc-600 dark:text-slate-300 hover:bg-zinc-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Italic"
          aria-label="Italic"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyWrapSyntax('`', '`', 'code')}
          className="flex h-7 items-center rounded px-2 text-xs text-zinc-600 dark:text-slate-300 hover:bg-zinc-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Inline Code"
          aria-label="Inline Code"
        >
          <Code className="h-3.5 w-3.5" />
        </button>
        <span className="mx-1 h-4 w-px bg-zinc-200 dark:bg-slate-800 shrink-0" />
        <button
          type="button"
          onClick={() => insertAtLineStart('- ')}
          className="flex h-7 items-center rounded px-2 text-xs text-zinc-600 dark:text-slate-300 hover:bg-zinc-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Bullet list"
          aria-label="Bullet list"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => insertAtLineStart('- [ ] ')}
          className="flex h-7 items-center rounded px-2 text-xs text-zinc-600 dark:text-slate-300 hover:bg-zinc-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Task checklist"
          aria-label="Task checklist"
        >
          <CheckSquare className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            insertBlockSnippet('| Column A | Column B |\n| :--- | :--- |\n| Value 1 | Value 2 |')
          }
          className="flex h-7 items-center rounded px-2 text-xs text-zinc-600 dark:text-slate-300 hover:bg-zinc-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Insert Table"
          aria-label="Insert Table"
        >
          <Table className="h-3.5 w-3.5" />
        </button>
        <span className="mx-1 h-4 w-px bg-zinc-200 dark:bg-slate-800 shrink-0" />
        <button
          type="button"
          onClick={() => applyWrapSyntax('[[', ']]', 'Note Title')}
          className="flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors whitespace-nowrap shrink-0"
          title="Insert Wiki Link [[Note Title]]"
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>Wiki Link</span>
        </button>
      </div>

      {/* Wiki-Link Autocomplete Popover */}
      {autocomplete && matchingNotes.length > 0 && (
        <div
          className="absolute left-6 top-11 z-30 w-72 rounded-lg border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1"
          role="listbox"
          aria-label="Wiki link suggestions"
        >
          <div className="px-2.5 py-1 text-[11px] font-medium text-zinc-400 dark:text-slate-500">
            Link to note
          </div>
          {matchingNotes.map((candidate, idx) => (
            <button
              key={candidate.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertWikiAutocomplete(candidate.title);
              }}
              className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs transition-colors ${
                idx === selectedIndex
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-zinc-700 dark:text-slate-200 hover:bg-zinc-100 dark:hover:bg-slate-800'
              }`}
            >
              <span className="truncate">{candidate.title}</span>
              <span className="ml-2 shrink-0 text-[10px] text-zinc-400 dark:text-slate-500">
                {candidate.folder || 'Root'}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Raw Markdown Textarea */}
      <textarea
        ref={textareaRef}
        value={note.content}
        onChange={(e) => {
          onChangeContent(e.target.value);
          detectAutocomplete(e.target.value, e.target.selectionStart ?? e.target.value.length);
        }}
        onClick={(e) =>
          detectAutocomplete(
            e.currentTarget.value,
            e.currentTarget.selectionStart ?? e.currentTarget.value.length
          )
        }
        onKeyDown={handleKeyDown}
        onScroll={handleScroll}
        spellCheck={false}
        placeholder="Start writing in Markdown... Use [[Note Title]] to link notes or #tag to categorize."
        aria-label="Markdown editor"
        className="flex-1 w-full resize-none bg-transparent px-6 py-5 font-mono text-[13.5px] leading-[1.7] text-zinc-900 dark:text-slate-200 placeholder:text-zinc-400 dark:placeholder:text-slate-600 focus:outline-none folio-scroll"
      />

      {/* Clean Unboxed Stats Bar */}
      <div className="flex items-center justify-between border-t border-zinc-200/80 dark:border-slate-800/80 px-5 py-1.5 text-[11px] text-zinc-500 dark:text-slate-400 bg-zinc-50/40 dark:bg-[#0f141f]">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span>{stats.words} words</span>
          <span aria-hidden="true">·</span>
          <span>{stats.chars} chars</span>
          <span aria-hidden="true">·</span>
          <span>{stats.lines} lines</span>
        </div>
        <span className="tabular-nums">{stats.readMinutes} min read</span>
      </div>
    </div>
  );
}
