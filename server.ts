import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { getStarterNotes, STARTER_FOLDERS } from './src/lib/starterNotes.ts';
import type { Note } from './src/types/note.ts';

const PORT = Number(process.env.PORT) || 3000;
const VAULT_ROOT = path.resolve(process.cwd(), 'vault');
const INIT_MARKER = path.join(VAULT_ROOT, '.folio-initialized');
const FOLDER_MARKER = '.folio-folder';

function resolveSafeVaultPath(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalized.includes('\0')) {
    throw new Error('Invalid null byte in path');
  }
  const segments = normalized.split('/').filter(Boolean);
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      throw new Error('Path traversal segment is not allowed');
    }
  }
  const resolved = path.resolve(VAULT_ROOT, ...segments);
  if (resolved !== VAULT_ROOT && !resolved.startsWith(VAULT_ROOT + path.sep)) {
    throw new Error('Path escapes vault root');
  }
  return resolved;
}

function sanitizeFolderPath(rawFolder: unknown): string {
  if (typeof rawFolder !== 'string') return '';
  const cleaned = rawFolder.replace(/\\/g, '/').trim();
  if (!cleaned) return '';
  const segments = cleaned
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    if (seg === '.' || seg === '..' || /[<>:"\\|?*\0]/.test(seg) || seg.startsWith('.')) {
      throw new Error(`Invalid folder name segment: ${seg}`);
    }
  }
  return segments.join('/');
}

function sanitizeNoteId(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    throw new Error('Invalid note id');
  }
  const trimmed = rawId.trim();
  if (!trimmed || !/^[a-zA-Z0-9_-]{1,120}$/.test(trimmed)) {
    throw new Error('Invalid note id format');
  }
  return trimmed;
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return (base || 'untitled-note').slice(0, 80);
}

function yamlEscape(value: string): string {
  return JSON.stringify(value);
}

function parseFrontmatter(raw: string): { meta: Record<string, string | string[]>; body: string } {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, body: normalized };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  const altEndIdx = normalized.endsWith('\n---') ? normalized.length - 4 : -1;
  const closeIdx = endIdx !== -1 ? endIdx : altEndIdx;
  if (closeIdx === -1) {
    return { meta: {}, body: normalized };
  }

  const header = normalized.slice(4, closeIdx);
  const bodyStart = endIdx !== -1 ? closeIdx + 5 : normalized.length;
  const body = normalized.slice(bodyStart);

  const meta: Record<string, string | string[]> = {};
  const lines = header.split('\n');
  let currentListKey: string | null = null;

  for (const line of lines) {
    if (currentListKey && /^\s*-\s+/.test(line)) {
      const item = line.replace(/^\s*-\s+/, '').trim().replace(/^["']|["']$/g, '');
      const existing = meta[currentListKey];
      if (Array.isArray(existing) && item) {
        existing.push(item);
      }
      continue;
    }

    currentListKey = null;
    const match = line.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const [, key, rawVal] = match;
    const val = rawVal.trim();

    if (val === '') {
      meta[key] = [];
      currentListKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) {
          meta[key] = parsed.map((v) => String(v).trim()).filter(Boolean);
          continue;
        }
      } catch {
        // Fallback comma split
      }
      meta[key] = val
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else {
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        try {
          meta[key] = val.startsWith('"') ? JSON.parse(val) : val.slice(1, -1);
        } catch {
          meta[key] = val.slice(1, -1);
        }
      } else {
        meta[key] = val;
      }
    }
  }

  return { meta, body };
}

function serializeNoteToMarkdown(note: Note): string {
  const safeTags = Array.from(new Set(note.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)));
  const lines = [
    '---',
    `id: ${yamlEscape(note.id)}`,
    `title: ${yamlEscape(note.title)}`,
    `tags: ${JSON.stringify(safeTags)}`,
    `createdAt: ${yamlEscape(note.createdAt)}`,
    `updatedAt: ${yamlEscape(note.updatedAt)}`,
    '---',
    '',
  ];
  return lines.join('\n') + note.content;
}

interface DiskNoteEntry {
  note: Note;
  filePath: string;
}

async function ensureVaultSeeded(): Promise<void> {
  await fs.mkdir(VAULT_ROOT, { recursive: true });
  try {
    await fs.access(INIT_MARKER);
    return;
  } catch {
    // First initialization
  }

  for (const folder of STARTER_FOLDERS) {
    const dir = resolveSafeVaultPath(folder);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, FOLDER_MARKER), '', 'utf8');
  }

  const starterNotes = getStarterNotes();
  for (const note of starterNotes) {
    const folderDir = note.folder ? resolveSafeVaultPath(note.folder) : VAULT_ROOT;
    await fs.mkdir(folderDir, { recursive: true });
    const filePath = resolveSafeVaultPath(
      note.folder ? `${note.folder}/${slugifyTitle(note.title)}.md` : `${slugifyTitle(note.title)}.md`
    );
    await fs.writeFile(filePath, serializeNoteToMarkdown(note), 'utf8');
  }

  await fs.writeFile(INIT_MARKER, new Date().toISOString(), 'utf8');
}

async function scanVault(): Promise<{ entries: DiskNoteEntry[]; folders: string[] }> {
  await ensureVaultSeeded();
  const entries: DiskNoteEntry[] = [];
  const folderSet = new Set<string>();

  async function walk(dir: string, relDir: string): Promise<void> {
    const items = await fs.readdir(dir, { withFileTypes: true });
    for (const item of items) {
      if (item.name.startsWith('.')) continue;
      const fullPath = path.join(dir, item.name);
      const relPath = relDir ? `${relDir}/${item.name}` : item.name;

      if (item.isDirectory()) {
        folderSet.add(relPath);
        await walk(fullPath, relPath);
      } else if (item.isFile() && item.name.toLowerCase().endsWith('.md')) {
        const raw = await fs.readFile(fullPath, 'utf8');
        const stats = await fs.stat(fullPath);
        const { meta, body } = parseFrontmatter(raw);

        const fallbackTitle = item.name.replace(/\.md$/i, '').replace(/[-_]+/g, ' ');
        const title =
          typeof meta.title === 'string' && meta.title.trim()
            ? meta.title.trim()
            : fallbackTitle;
        const id =
          typeof meta.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(meta.id)
            ? meta.id
            : crypto.createHash('sha1').update(relPath).digest('hex').slice(0, 16);
        const tags = Array.isArray(meta.tags) ? meta.tags : [];
        const createdAt =
          typeof meta.createdAt === 'string' && meta.createdAt
            ? meta.createdAt
            : stats.birthtime.toISOString();
        const updatedAt =
          typeof meta.updatedAt === 'string' && meta.updatedAt
            ? meta.updatedAt
            : stats.mtime.toISOString();

        entries.push({
          filePath: fullPath,
          note: {
            id,
            title,
            folder: relDir,
            tags,
            content: body,
            createdAt,
            updatedAt,
          },
        });
      }
    }
  }

  await walk(VAULT_ROOT, '');
  entries.sort((a, b) => b.note.updatedAt.localeCompare(a.note.updatedAt));
  return {
    entries,
    folders: Array.from(folderSet).sort((a, b) => a.localeCompare(b)),
  };
}

async function findAvailableFilePath(
  folder: string,
  title: string,
  ignoreFilePath?: string
): Promise<string> {
  const baseSlug = slugifyTitle(title);
  const folderRel = folder ? `${folder}/` : '';
  let candidate = resolveSafeVaultPath(`${folderRel}${baseSlug}.md`);
  let suffix = 2;

  while (true) {
    if (ignoreFilePath && candidate === ignoreFilePath) {
      return candidate;
    }
    try {
      await fs.access(candidate);
      candidate = resolveSafeVaultPath(`${folderRel}${baseSlug}-${suffix}.md`);
      suffix += 1;
    } catch {
      return candidate;
    }
  }
}

function sanitizeTags(rawTags: unknown): string[] {
  if (!Array.isArray(rawTags)) return [];
  const cleaned = rawTags
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-'))
    .filter((t) => t.length > 0 && t.length <= 40);
  return Array.from(new Set(cleaned));
}

async function startServer() {
  await ensureVaultSeeded();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', storage: 'filesystem' });
  });

  app.get('/api/vault', async (_req, res) => {
    try {
      const { entries, folders } = await scanVault();
      res.json({
        notes: entries.map((e) => e.note),
        folders,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read vault' });
    }
  });

  app.post('/api/notes', async (req, res) => {
    try {
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 160)
          : 'Untitled Note';
      const folder = sanitizeFolderPath(req.body?.folder ?? '');
      const tags = sanitizeTags(req.body?.tags);
      const content = typeof req.body?.content === 'string' ? req.body.content : '';
      const id =
        typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(req.body.id)
          ? req.body.id
          : `note_${crypto.randomBytes(6).toString('hex')}`;

      const now = new Date().toISOString();
      const note: Note = {
        id,
        title,
        folder,
        tags,
        content,
        createdAt: now,
        updatedAt: now,
      };

      const targetDir = folder ? resolveSafeVaultPath(folder) : VAULT_ROOT;
      await fs.mkdir(targetDir, { recursive: true });
      if (folder) {
        await fs.writeFile(path.join(targetDir, FOLDER_MARKER), '', 'utf8');
      }

      const filePath = await findAvailableFilePath(folder, title);
      await fs.writeFile(filePath, serializeNoteToMarkdown(note), 'utf8');
      res.status(201).json({ note });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create note' });
    }
  });

  app.put('/api/notes/:id', async (req, res) => {
    try {
      const id = sanitizeNoteId(req.params.id);
      const { entries } = await scanVault();
      const existing = entries.find((e) => e.note.id === id);

      if (!existing) {
        res.status(404).json({ error: 'Note not found' });
        return;
      }

      const nextTitle =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 160)
          : existing.note.title;
      const nextFolder =
        req.body?.folder !== undefined
          ? sanitizeFolderPath(req.body.folder)
          : existing.note.folder;
      const nextTags =
        req.body?.tags !== undefined ? sanitizeTags(req.body.tags) : existing.note.tags;
      const nextContent =
        typeof req.body?.content === 'string' ? req.body.content : existing.note.content;

      const updated: Note = {
        ...existing.note,
        title: nextTitle,
        folder: nextFolder,
        tags: nextTags,
        content: nextContent,
        updatedAt: new Date().toISOString(),
      };

      const targetDir = nextFolder ? resolveSafeVaultPath(nextFolder) : VAULT_ROOT;
      await fs.mkdir(targetDir, { recursive: true });
      if (nextFolder) {
        await fs.writeFile(path.join(targetDir, FOLDER_MARKER), '', 'utf8');
      }

      const needsMove =
        nextFolder !== existing.note.folder ||
        slugifyTitle(nextTitle) !== slugifyTitle(existing.note.title);

      const targetPath = needsMove
        ? await findAvailableFilePath(nextFolder, nextTitle, existing.filePath)
        : existing.filePath;

      await fs.writeFile(targetPath, serializeNoteToMarkdown(updated), 'utf8');
      if (targetPath !== existing.filePath) {
        await fs.unlink(existing.filePath).catch(() => undefined);
      }

      res.json({ note: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update note' });
    }
  });

  app.delete('/api/notes/:id', async (req, res) => {
    try {
      const id = sanitizeNoteId(req.params.id);
      const { entries } = await scanVault();
      const existing = entries.find((e) => e.note.id === id);

      if (!existing) {
        res.status(404).json({ error: 'Note not found' });
        return;
      }

      await fs.unlink(existing.filePath);
      res.json({ deletedId: id });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete note' });
    }
  });

  app.post('/api/folders', async (req, res) => {
    try {
      const folder = sanitizeFolderPath(req.body?.path);
      if (!folder) {
        res.status(400).json({ error: 'Folder path is required' });
        return;
      }
      const dir = resolveSafeVaultPath(folder);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, FOLDER_MARKER), '', 'utf8');
      res.status(201).json({ path: folder });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create folder' });
    }
  });

  app.post('/api/folders/rename', async (req, res) => {
    try {
      const oldPath = sanitizeFolderPath(req.body?.oldPath);
      const newPath = sanitizeFolderPath(req.body?.newPath);
      if (!oldPath || !newPath) {
        res.status(400).json({ error: 'Both oldPath and newPath are required' });
        return;
      }
      if (oldPath === newPath) {
        res.json({ path: newPath });
        return;
      }
      if (newPath.startsWith(oldPath + '/')) {
        res.status(400).json({ error: 'Cannot move a folder inside itself' });
        return;
      }

      const sourceDir = resolveSafeVaultPath(oldPath);
      const targetDir = resolveSafeVaultPath(newPath);
      await fs.mkdir(path.dirname(targetDir), { recursive: true });

      try {
        await fs.access(targetDir);
        res.status(409).json({ error: 'Target folder already exists' });
        return;
      } catch {
        // Target does not exist, safe to rename
      }

      await fs.rename(sourceDir, targetDir);
      res.json({ path: newPath });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to rename folder' });
    }
  });

  app.delete('/api/folders', async (req, res) => {
    try {
      const folder = sanitizeFolderPath(req.body?.path ?? req.query?.path);
      if (!folder) {
        res.status(400).json({ error: 'Folder path is required' });
        return;
      }
      const dir = resolveSafeVaultPath(folder);
      const { entries } = await scanVault();
      const affected = entries.filter(
        (e) => e.note.folder === folder || e.note.folder.startsWith(folder + '/')
      );

      // Move notes inside deleted folder safely to root so data is never accidentally lost
      for (const entry of affected) {
        const movedNote: Note = {
          ...entry.note,
          folder: '',
          updatedAt: new Date().toISOString(),
        };
        const newPath = await findAvailableFilePath('', movedNote.title);
        await fs.writeFile(newPath, serializeNoteToMarkdown(movedNote), 'utf8');
        await fs.unlink(entry.filePath);
      }

      await fs.rm(dir, { recursive: true, force: true });
      res.json({ deletedPath: folder, movedNotesCount: affected.length });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete folder' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Folio server:', err);
  process.exit(1);
});
