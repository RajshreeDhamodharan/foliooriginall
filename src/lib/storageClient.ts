import type { Note, NoteDraft, StorageBackend } from '../types/note.ts';
import { getStarterNotes, STARTER_FOLDERS } from './starterNotes.ts';

const LS_NOTES_KEY = 'folio_vault_notes_v1';
const LS_FOLDERS_KEY = 'folio_vault_folders_v1';
const LS_INIT_KEY = 'folio_vault_initialized_v1';

export interface VaultSnapshot {
  notes: Note[];
  folders: string[];
  backend: StorageBackend;
}

function readLocalVault(): { notes: Note[]; folders: string[] } {
  const initialized = localStorage.getItem(LS_INIT_KEY);
  if (!initialized) {
    const starterNotes = getStarterNotes();
    localStorage.setItem(LS_NOTES_KEY, JSON.stringify(starterNotes));
    localStorage.setItem(LS_FOLDERS_KEY, JSON.stringify(STARTER_FOLDERS));
    localStorage.setItem(LS_INIT_KEY, '1');
    return { notes: starterNotes, folders: [...STARTER_FOLDERS] };
  }

  try {
    const notesRaw = localStorage.getItem(LS_NOTES_KEY);
    const foldersRaw = localStorage.getItem(LS_FOLDERS_KEY);
    const notes = notesRaw ? (JSON.parse(notesRaw) as Note[]) : [];
    const folders = foldersRaw ? (JSON.parse(foldersRaw) as string[]) : [];
    return {
      notes: Array.isArray(notes) ? notes : [],
      folders: Array.isArray(folders) ? folders : [],
    };
  } catch {
    return { notes: [], folders: [] };
  }
}

function writeLocalVault(notes: Note[], folders: string[]): void {
  localStorage.setItem(LS_NOTES_KEY, JSON.stringify(notes));
  localStorage.setItem(LS_FOLDERS_KEY, JSON.stringify(folders));
  localStorage.setItem(LS_INIT_KEY, '1');
}

export async function loadVault(): Promise<VaultSnapshot> {
  try {
    const res = await fetch('/api/vault');
    if (!res.ok) throw new Error('API unavailable');
    const data = (await res.json()) as { notes: Note[]; folders: string[] };
    writeLocalVault(data.notes, data.folders);
    return {
      notes: data.notes,
      folders: data.folders,
      backend: 'filesystem',
    };
  } catch {
    const local = readLocalVault();
    return {
      notes: local.notes,
      folders: local.folders,
      backend: 'local',
    };
  }
}

export async function createNoteRemote(
  draft: NoteDraft,
  backend: StorageBackend
): Promise<Note> {
  if (backend === 'filesystem') {
    const res = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to create note');
    }
    const data = (await res.json()) as { note: Note };
    return data.note;
  }

  const now = new Date().toISOString();
  const note: Note = {
    id: `note_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
    title: draft.title.trim() || 'Untitled Note',
    folder: draft.folder,
    tags: draft.tags,
    content: draft.content,
    createdAt: now,
    updatedAt: now,
  };
  const local = readLocalVault();
  const nextFolders =
    note.folder && !local.folders.includes(note.folder)
      ? [...local.folders, note.folder]
      : local.folders;
  writeLocalVault([note, ...local.notes], nextFolders);
  return note;
}

export async function updateNoteRemote(
  id: string,
  patch: Partial<NoteDraft>,
  backend: StorageBackend
): Promise<Note> {
  if (backend === 'filesystem') {
    const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to save note');
    }
    const data = (await res.json()) as { note: Note };
    return data.note;
  }

  const local = readLocalVault();
  const existing = local.notes.find((n) => n.id === id);
  if (!existing) throw new Error('Note not found');
  const updated: Note = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  const nextNotes = local.notes.map((n) => (n.id === id ? updated : n));
  const nextFolders =
    updated.folder && !local.folders.includes(updated.folder)
      ? [...local.folders, updated.folder]
      : local.folders;
  writeLocalVault(nextNotes, nextFolders);
  return updated;
}

export async function deleteNoteRemote(
  id: string,
  backend: StorageBackend
): Promise<void> {
  if (backend === 'filesystem') {
    const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to delete note');
    }
    return;
  }

  const local = readLocalVault();
  writeLocalVault(
    local.notes.filter((n) => n.id !== id),
    local.folders
  );
}

export async function createFolderRemote(
  folderPath: string,
  backend: StorageBackend
): Promise<string> {
  if (backend === 'filesystem') {
    const res = await fetch('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: folderPath }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to create folder');
    }
    const data = (await res.json()) as { path: string };
    return data.path;
  }

  const local = readLocalVault();
  const cleaned = folderPath.trim().replace(/^\/+|\/+$/g, '');
  if (!local.folders.includes(cleaned)) {
    writeLocalVault(local.notes, [...local.folders, cleaned]);
  }
  return cleaned;
}

export async function deleteFolderRemote(
  folderPath: string,
  backend: StorageBackend
): Promise<void> {
  if (backend === 'filesystem') {
    const res = await fetch(`/api/folders?path=${encodeURIComponent(folderPath)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to delete folder');
    }
    return;
  }

  const local = readLocalVault();
  const nextNotes = local.notes.map((n) =>
    n.folder === folderPath || n.folder.startsWith(folderPath + '/')
      ? { ...n, folder: '', updatedAt: new Date().toISOString() }
      : n
  );
  const nextFolders = local.folders.filter(
    (f) => f !== folderPath && !f.startsWith(folderPath + '/')
  );
  writeLocalVault(nextNotes, nextFolders);
}
