import type { BacklinkMatch, FolderNode, Note, SearchResult } from '../types/note.ts';

export const WIKI_HREF_PREFIX = '#folio-wiki/';

function stripCodeFromMarkdown(markdown: string): string {
  // Remove fenced code blocks (``` or ~~~) and inline code (`...`)
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\n]+`/g, ' ');
}

export function extractInlineTags(content: string): string[] {
  const cleaned = stripCodeFromMarkdown(content);
  const found = new Set<string>();
  // Match #tag preceded by start-of-line or whitespace, not followed by # or space
  const regex = /(?:^|[\s(])#([a-zA-Z][a-zA-Z0-9_-]{0,39})\b/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    found.add(match[1].toLowerCase());
  }
  return Array.from(found);
}

export function getEffectiveTags(note: Note): string[] {
  const merged = new Set<string>();
  for (const tag of note.tags) {
    const clean = tag.trim().toLowerCase().replace(/^#+/, '');
    if (clean) merged.add(clean);
  }
  for (const inline of extractInlineTags(note.content)) {
    merged.add(inline);
  }
  return Array.from(merged).sort((a, b) => a.localeCompare(b));
}

export interface WikiLinkOccurrence {
  target: string;
  alias: string;
}

export function extractWikiLinks(content: string): WikiLinkOccurrence[] {
  const cleaned = stripCodeFromMarkdown(content);
  const results: WikiLinkOccurrence[] = [];
  const regex = /\[\[([^\]|\n]+?)(?:\|([^\]\n]+?))?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    const target = match[1].trim();
    const alias = (match[2] ?? match[1]).trim();
    if (target) {
      results.push({ target, alias });
    }
  }
  return results;
}

/**
 * Replaces [[Target]] and [[Target|Alias]] outside code blocks and inline code
 * with safe anchor links `[Alias](#folio-wiki/encodedTarget)` so react-markdown
 * + rehype-sanitize render them securely without allowing unsafe protocols.
 */
export function preprocessWikiLinks(markdown: string): string {
  const lines = markdown.split('\n');
  let inFencedBlock = false;
  let fenceChar = '';

  const processedLines = lines.map((line) => {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFencedBlock) {
        inFencedBlock = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFencedBlock = false;
        fenceChar = '';
      }
      return line;
    }

    if (inFencedBlock) {
      return line;
    }

    // Split by inline code spans (`...`) so code spans remain untouched
    const segments = line.split(/(`[^`]*`)/g);
    return segments
      .map((seg, idx) => {
        if (idx % 2 === 1) return seg; // Inside inline code
        return seg.replace(
          /\[\[([^\]|\n]+?)(?:\|([^\]\n]+?))?\]\]/g,
          (_full, rawTarget: string, rawAlias?: string) => {
            const target = rawTarget.trim();
            const label = (rawAlias ?? rawTarget).trim();
            if (!target) return _full;
            const safeLabel = label.replace(/([[\]\\])/g, '\\$1');
            return `[${safeLabel}](${WIKI_HREF_PREFIX}${encodeURIComponent(target)})`;
          }
        );
      })
      .join('');
  });

  return processedLines.join('\n');
}

export function decodeWikiHref(href?: string): string | null {
  if (!href || !href.startsWith(WIKI_HREF_PREFIX)) return null;
  try {
    return decodeURIComponent(href.slice(WIKI_HREF_PREFIX.length));
  } catch {
    return null;
  }
}

export function findNoteByTitle(notes: Note[], title: string): Note | undefined {
  const needle = title.trim().toLowerCase();
  if (!needle) return undefined;
  return notes.find((n) => n.title.trim().toLowerCase() === needle);
}

export function hasDuplicateTitle(notes: Note[], title: string, excludeId?: string): boolean {
  const needle = title.trim().toLowerCase();
  if (!needle) return false;
  return notes.some((n) => n.id !== excludeId && n.title.trim().toLowerCase() === needle);
}

export function computeBacklinks(notes: Note[], targetNote: Note): BacklinkMatch[] {
  const needle = targetNote.title.trim().toLowerCase();
  if (!needle) return [];

  const matches: BacklinkMatch[] = [];
  for (const source of notes) {
    if (source.id === targetNote.id) continue;
    const links = extractWikiLinks(source.content);
    const matching = links.filter((l) => l.target.toLowerCase() === needle);
    if (matching.length === 0) continue;

    // Find first line containing the wiki link for context snippet
    const lines = source.content.split('\n');
    const matchedLine =
      lines.find((line) => line.toLowerCase().includes(`[[${needle}`)) ?? '';
    const snippet = matchedLine
      .replace(/^#+\s*/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);

    matches.push({
      sourceNote: source,
      snippet: snippet || source.content.slice(0, 120).replace(/\s+/g, ' ').trim(),
      count: matching.length,
    });
  }

  return matches.sort((a, b) => b.sourceNote.updatedAt.localeCompare(a.sourceNote.updatedAt));
}

export function buildFolderTree(notes: Note[], folders: string[]): FolderNode[] {
  const allFolderPaths = new Set<string>(folders.filter(Boolean));
  for (const note of notes) {
    if (note.folder) {
      const parts = note.folder.split('/').filter(Boolean);
      let acc = '';
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part;
        allFolderPaths.add(acc);
      }
    }
  }

  const directCounts = new Map<string, number>();
  for (const note of notes) {
    const key = note.folder || '';
    directCounts.set(key, (directCounts.get(key) ?? 0) + 1);
  }

  const nodeMap = new Map<string, FolderNode>();
  const roots: FolderNode[] = [];

  const sortedPaths = Array.from(allFolderPaths).sort((a, b) => a.localeCompare(b));
  for (const folderPath of sortedPaths) {
    const parts = folderPath.split('/');
    const name = parts[parts.length - 1];
    const node: FolderNode = {
      name,
      path: folderPath,
      children: [],
      noteCount: directCounts.get(folderPath) ?? 0,
      directNoteCount: directCounts.get(folderPath) ?? 0,
    };
    nodeMap.set(folderPath, node);

    if (parts.length === 1) {
      roots.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = nodeMap.get(parentPath);
      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }
    }
  }

  function rollupCounts(node: FolderNode): number {
    let total = node.directNoteCount;
    for (const child of node.children) {
      total += rollupCounts(child);
    }
    node.noteCount = total;
    return total;
  }

  for (const root of roots) {
    rollupCounts(root);
  }

  return roots;
}

export function collectAllTags(notes: Note[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const note of notes) {
    const tags = getEffectiveTags(note);
    for (const tag of tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

function buildSnippet(content: string, query: string): string {
  const clean = content
    .replace(/^#+\s+/gm, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return '';
  if (!query) return clean.slice(0, 96);

  const lower = clean.toLowerCase();
  const idx = lower.indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, 96);

  const start = Math.max(0, idx - 28);
  const end = Math.min(clean.length, idx + query.length + 68);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < clean.length ? '...' : '';
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

export function searchVault(
  notes: Note[],
  query: string,
  folderFilter: string | null,
  tagFilter: string | null
): SearchResult[] {
  const q = query.trim().toLowerCase();

  const filtered = notes.filter((note) => {
    if (folderFilter !== null) {
      if (folderFilter === '__root__') {
        if (note.folder !== '') return false;
      } else if (
        note.folder !== folderFilter &&
        !note.folder.startsWith(folderFilter + '/')
      ) {
        return false;
      }
    }

    if (tagFilter !== null) {
      const tags = getEffectiveTags(note);
      if (!tags.includes(tagFilter.toLowerCase())) return false;
    }

    return true;
  });

  if (!q) {
    return filtered
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((note) => ({
        note,
        score: 0,
        matchType: 'title' as const,
        snippet: buildSnippet(note.content, ''),
      }));
  }

  const results: SearchResult[] = [];
  for (const note of filtered) {
    const titleLower = note.title.toLowerCase();
    const folderLower = note.folder.toLowerCase();
    const tags = getEffectiveTags(note);
    const contentLower = note.content.toLowerCase();

    let score = 0;
    let matchType: SearchResult['matchType'] = 'content';

    if (titleLower === q) {
      score = 100;
      matchType = 'title';
    } else if (titleLower.startsWith(q)) {
      score = 80;
      matchType = 'title';
    } else if (titleLower.includes(q)) {
      score = 60;
      matchType = 'title';
    } else if (tags.some((t) => t.includes(q))) {
      score = 45;
      matchType = 'tag';
    } else if (folderLower.includes(q)) {
      score = 35;
      matchType = 'folder';
    } else if (contentLower.includes(q)) {
      score = 20;
      matchType = 'content';
    }

    if (score > 0) {
      results.push({
        note,
        score,
        matchType,
        snippet: buildSnippet(note.content, q),
      });
    }
  }

  return results.sort(
    (a, b) => b.score - a.score || b.note.updatedAt.localeCompare(a.note.updatedAt)
  );
}

export function getTextStats(content: string): {
  words: number;
  chars: number;
  lines: number;
  readMinutes: number;
} {
  const trimmed = content.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = content.length;
  const lines = content ? content.split('\n').length : 1;
  const readMinutes = Math.max(1, Math.ceil(words / 220));
  return { words, chars, lines, readMinutes };
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
