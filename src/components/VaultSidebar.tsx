import { useState, type RefObject } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Hash,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { FolderNode, Note, SearchResult } from '../types/note.ts';
import { formatRelativeDate } from '../lib/vaultIndex.ts';

interface VaultSidebarProps {
  notes: Note[];
  folderTree: FolderNode[];
  allTags: Array<{ tag: string; count: number }>;
  searchResults: SearchResult[];
  activeNoteId: string | null;
  searchQuery: string;
  selectedFolder: string | null;
  selectedTag: string | null;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSearchChange: (q: string) => void;
  onSelectFolder: (folder: string | null) => void;
  onSelectTag: (tag: string | null) => void;
  onSelectNote: (id: string) => void;
  onCreateNote: (folder?: string, initialTitle?: string) => void;
  onCreateFolder: (folderPath: string) => Promise<void>;
  onRequestDeleteFolder: (folderPath: string, affectedCount: number) => void;
}

export function VaultSidebar({
  notes,
  folderTree,
  allTags,
  searchResults,
  activeNoteId,
  searchQuery,
  selectedFolder,
  selectedTag,
  searchInputRef,
  onSearchChange,
  onSelectFolder,
  onSelectTag,
  onSelectNote,
  onCreateNote,
  onCreateFolder,
  onRequestDeleteFolder,
}: VaultSidebarProps) {
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    Projects: true,
    Reference: true,
  });
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [showTags, setShowTags] = useState(true);

  const rootNotesCount = notes.filter((n) => n.folder === '').length;

  const toggleExpand = (path: string) => {
    setExpandedFolders((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFolderName.trim().replace(/^\/+|\/+$/g, '');
    if (!cleaned) {
      setFolderError('Enter a folder name');
      return;
    }
    try {
      setFolderError(null);
      await onCreateFolder(cleaned);
      setExpandedFolders((prev) => ({ ...prev, [cleaned]: true }));
      setNewFolderName('');
      setShowNewFolderForm(false);
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : 'Invalid folder name');
    }
  };

  const renderFolderNode = (node: FolderNode, depth: number) => {
    const isExpanded = expandedFolders[node.path] ?? false;
    const isSelected = selectedFolder === node.path;
    const hasChildren = node.children.length > 0;

    return (
      <div key={node.path}>
        <div
          className={`group flex items-center justify-between rounded-md pr-1.5 py-1 text-xs transition-colors ${
            isSelected
              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
              : 'text-zinc-700 dark:text-slate-300 hover:bg-zinc-200/60 dark:hover:bg-slate-800/70'
          }`}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => toggleExpand(node.path)}
              className={`flex h-5 w-4 shrink-0 items-center justify-center rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-slate-200 ${
                hasChildren ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
              aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
              tabIndex={hasChildren ? 0 : -1}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onSelectFolder(isSelected ? null : node.path)}
              className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left"
            >
              {isExpanded || isSelected ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-slate-400" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-slate-500" />
              )}
              <span className="truncate">{node.name}</span>
            </button>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCreateNote(node.path);
              }}
              className="hidden group-hover:flex h-5 w-5 items-center justify-center rounded text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400"
              title={`New note in ${node.name}`}
              aria-label={`New note in ${node.name}`}
            >
              <FilePlus2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequestDeleteFolder(node.path, node.noteCount);
              }}
              className="hidden group-hover:flex h-5 w-5 items-center justify-center rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
              title={`Remove folder ${node.name}`}
              aria-label={`Remove folder ${node.name}`}
            >
              <Trash2 className="h-3 w-3" />
            </button>
            <span className="ml-1 font-mono text-[11px] tabular-nums text-zinc-400 dark:text-slate-500 group-hover:hidden">
              {node.noteCount}
            </span>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div>{node.children.map((child) => renderFolderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  };

  return (
    <aside className="flex h-full w-full flex-col border-r border-zinc-200 dark:border-slate-800 bg-zinc-50 dark:bg-[#0f141f] select-none">
      {/* Instant Search */}
      <div className="p-3 border-b border-zinc-200 dark:border-slate-800">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-400 dark:text-slate-500" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notes, tags..."
            aria-label="Search vault"
            className="w-full rounded-lg border border-zinc-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 py-1.5 pl-8 pr-12 text-xs text-zinc-900 dark:text-slate-100 placeholder:text-zinc-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/35"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-slate-200"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="pointer-events-none absolute right-2.5 font-mono text-[10px] text-zinc-400 dark:text-slate-500">
              ⌘K
            </span>
          )}
        </div>
      </div>

      {/* Scrollable Navigation + Note List */}
      <div className="flex-1 overflow-y-auto folio-scroll">
        {/* Folders Section */}
        <div className="px-2.5 pt-3 pb-2 border-b border-zinc-200/80 dark:border-slate-800/80">
          <div className="mb-1.5 flex items-center justify-between px-1.5">
            <span className="text-[11px] font-semibold tracking-wide text-zinc-500 dark:text-slate-400">
              Folders
            </span>
            <button
              type="button"
              onClick={() => {
                setShowNewFolderForm((v) => !v);
                setFolderError(null);
              }}
              className="flex h-6 w-6 items-center justify-center rounded text-zinc-500 dark:text-slate-400 hover:bg-zinc-200/70 dark:hover:bg-slate-800 hover:text-zinc-900 dark:hover:text-slate-100 transition-colors"
              title="New folder"
              aria-label="New folder"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </div>

          {showNewFolderForm && (
            <form onSubmit={handleCreateFolderSubmit} className="mb-2 px-1">
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="e.g. Projects/Notes"
                  autoFocus
                  className="min-w-0 flex-1 rounded border border-zinc-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  className="rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700 shrink-0"
                >
                  Add
                </button>
              </div>
              {folderError && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{folderError}</p>
              )}
            </form>
          )}

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onSelectFolder(null)}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-xs transition-colors ${
                selectedFolder === null
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-zinc-700 dark:text-slate-300 hover:bg-zinc-200/60 dark:hover:bg-slate-800/70'
              }`}
            >
              <span>All Notes</span>
              <span className="font-mono text-[11px] tabular-nums text-zinc-400 dark:text-slate-500">
                {notes.length}
              </span>
            </button>

            {rootNotesCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onSelectFolder(selectedFolder === '__root__' ? null : '__root__')
                }
                className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-xs transition-colors ${
                  selectedFolder === '__root__'
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium'
                    : 'text-zinc-700 dark:text-slate-300 hover:bg-zinc-200/60 dark:hover:bg-slate-800/70'
                }`}
              >
                <span>Vault Root</span>
                <span className="font-mono text-[11px] tabular-nums text-zinc-400 dark:text-slate-500">
                  {rootNotesCount}
                </span>
              </button>
            )}

            {folderTree.map((node) => renderFolderNode(node, 0))}
          </div>
        </div>

        {/* Tags Filter Section */}
        {allTags.length > 0 && (
          <div className="px-2.5 py-2.5 border-b border-zinc-200/80 dark:border-slate-800/80">
            <button
              type="button"
              onClick={() => setShowTags((v) => !v)}
              className="mb-1.5 flex w-full items-center justify-between px-1.5 text-[11px] font-semibold tracking-wide text-zinc-500 dark:text-slate-400 hover:text-zinc-800 dark:hover:text-slate-200"
            >
              <span>Tags</span>
              <span className="font-mono text-[11px] tabular-nums font-normal text-zinc-400 dark:text-slate-500">
                {allTags.length}
              </span>
            </button>

            {showTags && (
              <div className="flex flex-wrap gap-x-2.5 gap-y-1 px-1.5">
                {allTags.map(({ tag, count }) => {
                  const active = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onSelectTag(active ? null : tag)}
                      className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium'
                          : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Hash className="h-3 w-3 opacity-60" />
                      <span>{tag}</span>
                      <span className="ml-0.5 font-mono text-[10px] tabular-nums opacity-60">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Active Filters Summary + Note List */}
        <div className="px-2.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between px-1.5">
            <span className="text-[11px] font-semibold tracking-wide text-zinc-500 dark:text-slate-400">
              Notes ({searchResults.length})
            </span>
            {(selectedFolder !== null || selectedTag !== null || searchQuery.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  onSelectFolder(null);
                  onSelectTag(null);
                  onSearchChange('');
                }}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                Reset
              </button>
            )}
          </div>

          {searchResults.length === 0 ? (
            <div className="px-2 py-6 text-center">
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                {searchQuery.trim()
                  ? `No notes match “${searchQuery.trim()}”.`
                  : 'No notes in this view yet.'}
              </p>
              <button
                type="button"
                onClick={() =>
                  onCreateNote(
                    selectedFolder && selectedFolder !== '__root__' ? selectedFolder : '',
                    searchQuery.trim() || undefined
                  )
                }
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>
                  {searchQuery.trim()
                    ? `Create “${searchQuery.trim()}”`
                    : 'New Note'}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-0.5">
              {searchResults.map(({ note, snippet }) => {
                const isActive = note.id === activeNoteId;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onSelectNote(note.id)}
                    className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'bg-white dark:bg-slate-800/90 border border-zinc-200 dark:border-slate-700 shadow-2xs'
                        : 'border border-transparent hover:bg-zinc-200/50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="truncate text-[13px] font-medium text-zinc-900 dark:text-slate-100">
                      {note.title || 'Untitled Note'}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-slate-400 truncate">
                      <span>{note.folder || 'Root'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatRelativeDate(note.updatedAt)}</span>
                    </div>
                    {snippet && (
                      <p className="mt-1 line-clamp-1 text-[11px] text-zinc-500 dark:text-slate-400/85">
                        {snippet}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
