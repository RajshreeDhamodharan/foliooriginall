import type { Note } from '../types/note.ts';
import { getEffectiveTags } from './vaultIndex.ts';

function slugifyForDownload(title: string): string {
  const clean = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return clean || 'note';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportNoteAsMarkdown(note: Note): void {
  const tags = getEffectiveTags(note);
  const frontmatter = [
    '---',
    `title: ${JSON.stringify(note.title)}`,
    note.folder ? `folder: ${JSON.stringify(note.folder)}` : null,
    `tags: ${JSON.stringify(tags)}`,
    `updatedAt: ${JSON.stringify(note.updatedAt)}`,
    '---',
    '',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const filename = `${slugifyForDownload(note.title)}.md`;
  triggerDownload(filename, frontmatter + note.content, 'text/markdown;charset=utf-8');
}

export function exportNoteAsHtml(note: Note, sanitizedBodyHtml: string): void {
  const safeTitle = escapeHtml(note.title || 'Untitled Note');
  const safeFolder = note.folder ? escapeHtml(note.folder) : 'Vault Root';
  const tags = getEffectiveTags(note);
  const tagsText = tags.length > 0 ? tags.map((t) => `#${escapeHtml(t)}`).join(' · ') : '';
  const updatedText = escapeHtml(
    new Date(note.updatedAt).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  );

  const documentHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.7;
      max-width: 760px;
      margin: 0 auto;
      padding: 48px 24px 72px;
      color: #18181b;
      background: #fafafa;
    }
    @media (prefers-color-scheme: dark) {
      body { color: #e2e8f0; background: #0b0e14; }
      header.doc-meta { border-color: #1e293b; color: #94a3b8; }
      pre, code { background: #161d2b; border-color: #1e293b; }
      th, td { border-color: #1e293b; }
      blockquote { background: #111622; border-color: #1e293b; color: #cbd5e1; }
      a { color: #60a5fa; }
    }
    header.doc-meta {
      padding-bottom: 20px;
      margin-bottom: 32px;
      border-bottom: 1px solid #e4e4e7;
      font-size: 13px;
      color: #71717a;
    }
    h1, h2, h3, h4 { line-height: 1.25; margin-top: 1.8em; margin-bottom: 0.6em; font-weight: 600; }
    h1 { font-size: 2rem; margin-top: 0; }
    h2 { font-size: 1.4rem; }
    h3 { font-size: 1.15rem; }
    p, ul, ol, table, pre, blockquote { margin: 1.1em 0; }
    ul, ol { padding-left: 1.5rem; }
    li { margin: 0.35em 0; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.88em;
      background: #f4f4f5;
      padding: 2px 5px;
      border-radius: 4px;
    }
    pre {
      background: #f4f4f5;
      border: 1px solid #e4e4e7;
      border-radius: 8px;
      padding: 16px;
      overflow-x: auto;
    }
    pre code { background: transparent; padding: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 0.94em; }
    th, td { border: 1px solid #e4e4e7; padding: 8px 12px; text-align: left; }
    th { font-weight: 600; }
    blockquote {
      margin: 1.4em 0;
      padding: 12px 18px;
      background: #f4f4f5;
      border: 1px solid #e4e4e7;
      border-radius: 8px;
      color: #3f3f46;
    }
    a { color: #2563eb; text-decoration: underline; text-underline-offset: 3px; }
  </style>
</head>
<body>
  <header class="doc-meta">
    <div>${safeFolder} · Updated ${updatedText}${tagsText ? ` · ${tagsText}` : ''}</div>
  </header>
  <main>
    ${sanitizedBodyHtml}
  </main>
</body>
</html>`;

  const filename = `${slugifyForDownload(note.title)}.html`;
  triggerDownload(filename, documentHtml, 'text/html;charset=utf-8');
}
