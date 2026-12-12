import { useEffect, useState } from 'react';
import { FolderPlus, Trash2, X } from 'lucide-react';

interface DeleteNoteDialogProps {
  noteTitle: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteNoteDialog({
  noteTitle,
  onConfirm,
  onCancel,
}: DeleteNoteDialogProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 dark:bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-note-title"
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400">
              <Trash2 className="h-4 w-4" />
            </div>
            <h2
              id="delete-note-title"
              className="text-base font-semibold text-zinc-900 dark:text-slate-100"
            >
              Delete note
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-slate-200 transition-colors"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-slate-400">
          Are you sure you want to delete{' '}
          <span className="font-medium text-zinc-900 dark:text-slate-100">
            “{noteTitle || 'Untitled Note'}”
          </span>
          ? This permanently removes the Markdown file from your vault.
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-zinc-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            Delete Note
          </button>
        </div>
      </div>
    </div>
  );
}

interface DeleteFolderDialogProps {
  folderPath: string;
  affectedCount: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteFolderDialog({
  folderPath,
  affectedCount,
  onConfirm,
  onCancel,
}: DeleteFolderDialogProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 dark:bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-folder-title"
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <h2
            id="delete-folder-title"
            className="text-base font-semibold text-zinc-900 dark:text-slate-100"
          >
            Remove folder
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-slate-200 transition-colors"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-slate-400">
          Remove folder{' '}
          <span className="font-mono text-xs text-zinc-900 dark:text-slate-100">
            {folderPath}
          </span>
          ?
          {affectedCount > 0
            ? ` ${affectedCount} ${affectedCount === 1 ? 'note' : 'notes'} inside will be moved safely to Vault Root.`
            : ' This folder is currently empty.'}
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-zinc-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            Remove Folder
          </button>
        </div>
      </div>
    </div>
  );
}

interface CreateWikiNoteDialogProps {
  targetTitle: string;
  folders: string[];
  defaultFolder: string;
  onConfirm: (title: string, folder: string) => void;
  onCancel: () => void;
}

export function CreateWikiNoteDialog({
  targetTitle,
  folders,
  defaultFolder,
  onConfirm,
  onCancel,
}: CreateWikiNoteDialogProps) {
  const [folder, setFolder] = useState(defaultFolder);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 dark:bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-wiki-title"
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <FolderPlus className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="create-wiki-title"
                className="text-base font-semibold text-zinc-900 dark:text-slate-100"
              >
                Create linked note
              </h2>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                No note matches “{targetTitle}” yet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-slate-200 transition-colors"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <label
            htmlFor="wiki-target-folder"
            className="block text-xs font-medium text-zinc-700 dark:text-slate-300 mb-1.5"
          >
            Destination folder
          </label>
          <select
            id="wiki-target-folder"
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 dark:border-slate-700 bg-zinc-50 dark:bg-slate-950 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <option value="">Vault Root</option>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-zinc-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(targetTitle, folder)}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            Create & Open
          </button>
        </div>
      </div>
    </div>
  );
}
