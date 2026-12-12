export interface Note {
  id: string;
  title: string;
  folder: string; // "" for root, or "Projects/Architecture"
  tags: string[];
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteDraft {
  title: string;
  folder: string;
  tags: string[];
  content: string;
}

export interface FolderNode {
  name: string;
  path: string;
  children: FolderNode[];
  noteCount: number;
  directNoteCount: number;
}

export interface BacklinkMatch {
  sourceNote: Note;
  snippet: string;
  count: number;
}

export interface SearchResult {
  note: Note;
  score: number;
  matchType: 'title' | 'tag' | 'content' | 'folder';
  snippet: string;
}

export type SaveStatus = 'saved' | 'saving' | 'error';
export type ViewMode = 'split' | 'editor' | 'preview';
export type ThemeMode = 'light' | 'dark';
export type ReadingFont = 'sans' | 'serif';
export type StorageBackend = 'filesystem' | 'local';
