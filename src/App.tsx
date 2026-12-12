import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Columns2,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  Hash,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  PanelLeftClose,
  PenLine,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Note,
  NoteDraft,
  ReadingFont,
  SaveStatus,
  StorageBackend,
  ThemeMode,
  ViewMode,
} from './types/note.ts';
import {
  createFolderRemote,
  createNoteRemote,
  deleteFolderRemote,
  deleteNoteRemote,
  loadVault,
  updateNoteRemote,
} from './lib/storageClient.ts';
import {
  buildFolderTree,
  collectAllTags,
  extractInlineTags,
  findNoteByTitle,
  formatRelativeDate,
  hasDuplicateTitle,
  searchVault,
} from './lib/vaultIndex.ts';
import { exportNoteAsHtml, exportNoteAsMarkdown } from './lib/exportNote.ts';
import { VaultSidebar } from './components/VaultSidebar.tsx';
import { MarkdownEditor } from './components/MarkdownEditor.tsx';
import { MarkdownPreview } from './components/MarkdownPreview.tsx';
import {
  CreateWikiNoteDialog,
  DeleteFolderDialog,
  DeleteNoteDialog,
} from './components/VaultDialogs.tsx';

const THEME_STORAGE_KEY = 'folio_theme_v1';
const FONT_STORAGE_KEY = 'folio_reading_font_v1';

function toggleCheckboxInMarkdown(markdown: string, targetIndex: number): string {
  const lines = markdown.split('\n');
  let inFence = false;
  let fenceChar = '';
  let count = 0;

  const updated = lines.map((line) => {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      return line;
    }

    if (inFence) return line;

    const taskMatch = line.match(/^(\s*(?:[-*+]|\d+\.)\s+\[)([ xX])(\]\s+.*)$/);
    if (taskMatch) {
      if (count === targetIndex) {
        count += 1;
        const nextMark = taskMatch[2] === ' ' ? 'x' : ' ';
        return `${taskMatch[1]}${nextMark}${taskMatch[3]}`;
      }
      count += 1;
    }
    return line;
  });

  return updated.join('\n');
}

export default function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [backend, setBackend] = useState<StorageBackend>('filesystem');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [distractionFree, setDistractionFree] = useState(false);
  const [syncScroll, setSyncScroll] = useState(true);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [readingFont, setReadingFont] = useState<ReadingFont>(() => {
    const saved = localStorage.getItem(FONT_STORAGE_KEY);
    return saved === 'serif' ? 'serif' : 'sans';
  });

  const [tagDraft, setTagDraft] = useState('');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDeleteFolder, setPendingDeleteFolder] = useState<{
    path: string;
    count: number;
  } | null>(null);
  const [pendingWikiCreate, setPendingWikiCreate] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const previewContentRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // Pending debounced save tracking
  const saveTimerRef = useRef<number | null>(null);
  const pendingPatchRef = useRef<{ id: string; patch: Partial<NoteDraft> } | null>(null);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(FONT_STORAGE_KEY, readingFont);
  }, [readingFont]);

  // Initial vault load
  useEffect(() => {
    let active = true;
    loadVault()
      .then((snapshot) => {
        if (!active) return;
        setNotes(snapshot.notes);
        setFolders(snapshot.folders);
        setBackend(snapshot.backend);
        if (snapshot.notes.length > 0) {
          const welcome = snapshot.notes.find((n) => n.id === 'welcome-to-folio');
          setActiveNoteId(welcome ? welcome.id : snapshot.notes[0].id);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load vault');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Close export dropdown on outside click
  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [exportMenuOpen]);

  // Decoupled indexing via deferred notes state
  const deferredNotes = useDeferredValue(notes);
  const deferredQuery = useDeferredValue(searchQuery);

  const folderTree = useMemo(
    () => buildFolderTree(deferredNotes, folders),
    [deferredNotes, folders]
  );

  const allTags = useMemo(() => collectAllTags(deferredNotes), [deferredNotes]);

  const searchResults = useMemo(
    () => searchVault(deferredNotes, deferredQuery, selectedFolder, selectedTag),
    [deferredNotes, deferredQuery, selectedFolder, selectedTag]
  );

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId]
  );

  const allAvailableFolders = useMemo(() => {
    const set = new Set<string>(folders);
    for (const n of notes) {
      if (n.folder) set.add(n.folder);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [folders, notes]);

  const duplicateTitleWarning = useMemo(() => {
    if (!activeNote) return false;
    return hasDuplicateTitle(notes, activeNote.title, activeNote.id);
  }, [notes, activeNote]);

  const inlineBodyTags = useMemo(() => {
    if (!activeNote) return [];
    const explicit = new Set(activeNote.tags.map((t) => t.toLowerCase()));
    return extractInlineTags(activeNote.content).filter((t) => !explicit.has(t));
  }, [activeNote]);

  // Flush pending debounced save immediately
  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingPatchRef.current;
    if (!pending) return;
    pendingPatchRef.current = null;

    setSaveStatus('saving');
    try {
      const savedNote = await updateNoteRemote(pending.id, pending.patch, backend);
      setNotes((prev) =>
        prev.map((n) => (n.id === savedNote.id ? { ...n, updatedAt: savedNote.updatedAt } : n))
      );
      setSaveStatus('saved');
      setSaveError(null);
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to save changes');
    }
  }, [backend]);

  const scheduleNoteUpdate = useCallback(
    (noteId: string, patch: Partial<NoteDraft>) => {
      const now = new Date().toISOString();
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                ...patch,
                updatedAt: now,
              }
            : n
        )
      );

      if (patch.folder && !folders.includes(patch.folder)) {
        setFolders((prev) => [...prev, patch.folder!].sort((a, b) => a.localeCompare(b)));
      }

      if (pendingPatchRef.current && pendingPatchRef.current.id !== noteId) {
        void flushPendingSave();
      }

      pendingPatchRef.current = {
        id: noteId,
        patch: {
          ...(pendingPatchRef.current?.id === noteId ? pendingPatchRef.current.patch : {}),
          ...patch,
        },
      };

      setSaveStatus('saving');
      setSaveError(null);

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }

      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void flushPendingSave();
      }, 400);
    },
    [folders, flushPendingSave]
  );

  const handleSelectNote = useCallback(
    (id: string) => {
      if (id === activeNoteId) {
        setMobileSidebarOpen(false);
        return;
      }
      void flushPendingSave();
      setActiveNoteId(id);
      setTagDraft('');
      setExportMenuOpen(false);
      setMobileSidebarOpen(false);
    },
    [activeNoteId, flushPendingSave]
  );

  const handleCreateNote = useCallback(
    async (folderOverride?: string, titleOverride?: string) => {
      await flushPendingSave();
      const folder =
        folderOverride !== undefined
          ? folderOverride
          : selectedFolder && selectedFolder !== '__root__'
          ? selectedFolder
          : '';

      let title = titleOverride?.trim() || 'Untitled Note';
      if (!titleOverride) {
        let idx = 1;
        while (hasDuplicateTitle(notes, title)) {
          idx += 1;
          title = `Untitled Note ${idx}`;
        }
      }

      const draft: NoteDraft = {
        title,
        folder,
        tags: selectedTag ? [selectedTag] : [],
        content: `# ${title}\n\n`,
      };

      try {
        const created = await createNoteRemote(draft, backend);
        setNotes((prev) => [created, ...prev]);
        if (created.folder && !folders.includes(created.folder)) {
          setFolders((prev) => [...prev, created.folder].sort((a, b) => a.localeCompare(b)));
        }
        setActiveNoteId(created.id);
        setSaveStatus('saved');
        setSaveError(null);
        setMobileSidebarOpen(false);
        if (viewMode === 'preview') setViewMode('split');
        setMobilePane('editor');

        requestAnimationFrame(() => {
          editorTextareaRef.current?.focus();
        });
      } catch (err) {
        setSaveStatus('error');
        setSaveError(err instanceof Error ? err.message : 'Failed to create note');
      }
    },
    [backend, flushPendingSave, folders, notes, selectedFolder, selectedTag, viewMode]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (distractionFree) setDistractionFree(false);
        setSidebarOpen(true);
        setMobileSidebarOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      } else if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void handleCreateNote();
      } else if (mod && e.key === '\\') {
        e.preventDefault();
        setDistractionFree((v) => !v);
      } else if (e.key === 'Escape') {
        setExportMenuOpen(false);
        if (distractionFree && !deleteDialogOpen && !pendingDeleteFolder && !pendingWikiCreate) {
          setDistractionFree(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    distractionFree,
    deleteDialogOpen,
    pendingDeleteFolder,
    pendingWikiCreate,
    handleCreateNote,
  ]);

  const handleConfirmDeleteNote = async () => {
    if (!activeNote) return;
    const idToDelete = activeNote.id;
    setDeleteDialogOpen(false);
    if (pendingPatchRef.current?.id === idToDelete) {
      pendingPatchRef.current = null;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    }

    try {
      await deleteNoteRemote(idToDelete, backend);
      const remaining = notes.filter((n) => n.id !== idToDelete);
      setNotes(remaining);
      setActiveNoteId(remaining.length > 0 ? remaining[0].id : null);
      setSaveStatus('saved');
      setSaveError(null);
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to delete note');
    }
  };

  const handleCreateFolder = async (folderPath: string) => {
    const createdPath = await createFolderRemote(folderPath, backend);
    setFolders((prev) =>
      prev.includes(createdPath)
        ? prev
        : [...prev, createdPath].sort((a, b) => a.localeCompare(b))
    );
  };

  const handleConfirmDeleteFolder = async () => {
    if (!pendingDeleteFolder) return;
    const targetPath = pendingDeleteFolder.path;
    setPendingDeleteFolder(null);
    await flushPendingSave();

    try {
      await deleteFolderRemote(targetPath, backend);
      setNotes((prev) =>
        prev.map((n) =>
          n.folder === targetPath || n.folder.startsWith(targetPath + '/')
            ? { ...n, folder: '', updatedAt: new Date().toISOString() }
            : n
        )
      );
      setFolders((prev) =>
        prev.filter((f) => f !== targetPath && !f.startsWith(targetPath + '/'))
      );
      if (
        selectedFolder === targetPath ||
        selectedFolder?.startsWith(targetPath + '/')
      ) {
        setSelectedFolder(null);
      }
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to remove folder');
    }
  };

  const handleWikiLinkClick = (targetTitle: string) => {
    const match = findNoteByTitle(notes, targetTitle);
    if (match) {
      handleSelectNote(match.id);
    } else {
      setPendingWikiCreate(targetTitle);
    }
  };

  const handleConfirmCreateWikiNote = async (title: string, folder: string) => {
    setPendingWikiCreate(null);
    await handleCreateNote(folder, title);
  };

  const handleAddTag = (raw: string) => {
    if (!activeNote) return;
    const cleaned = raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!cleaned) return;
    if (activeNote.tags.includes(cleaned)) {
      setTagDraft('');
      return;
    }
    scheduleNoteUpdate(activeNote.id, { tags: [...activeNote.tags, cleaned] });
    setTagDraft('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    if (!activeNote) return;
    scheduleNoteUpdate(activeNote.id, {
      tags: activeNote.tags.filter((t) => t !== tagToRemove),
    });
  };

  const handleEditorScrollRatio = (ratio: number) => {
    if (!syncScroll || viewMode !== 'split') return;
    const previewEl = previewScrollRef.current;
    if (!previewEl) return;
    const maxScroll = previewEl.scrollHeight - previewEl.clientHeight;
    if (maxScroll > 0) {
      previewEl.scrollTop = ratio * maxScroll;
    }
  };

  const handleToggleTaskCheckbox = (checkboxIdx: number) => {
    if (!activeNote) return;
    const nextContent = toggleCheckboxInMarkdown(activeNote.content, checkboxIdx);
    if (nextContent !== activeNote.content) {
      scheduleNoteUpdate(activeNote.id, { content: nextContent });
    }
  };

  const handleExportHtml = () => {
    if (!activeNote || !previewContentRef.current) return;
    exportNoteAsHtml(activeNote, previewContentRef.current.innerHTML);
    setExportMenuOpen(false);
  };

  const handleExportMarkdown = () => {
    if (!activeNote) return;
    exportNoteAsMarkdown(activeNote);
    setExportMenuOpen(false);
  };

  const handleRetrySave = () => {
    if (!activeNote) return;
    pendingPatchRef.current = {
      id: activeNote.id,
      patch: {
        title: activeNote.title,
        folder: activeNote.folder,
        tags: activeNote.tags,
        content: activeNote.content,
      },
    };
    void flushPendingSave();
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#fafafa] dark:bg-[#0b0e14] text-zinc-600 dark:text-slate-400">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Opening vault...</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#fafafa] dark:bg-[#0b0e14] p-6">
        <div className="max-w-md rounded-xl border border-zinc-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-red-600 dark:text-red-400" />
          <h1 className="mt-3 text-base font-semibold text-zinc-900 dark:text-slate-100">
            Could not open vault
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-slate-400">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            Reload Workspace
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#fafafa] dark:bg-[#0b0e14] text-zinc-900 dark:text-slate-100">
      {/* Top Application Header */}
      {!distractionFree && (
        <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-zinc-200 dark:border-slate-800 bg-white dark:bg-[#0f141f] px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            {/* Mobile Sidebar Toggle */}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              className="flex md:hidden h-8 w-8 items-center justify-center rounded-md text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle navigation drawer"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            {/* Desktop Sidebar Toggle */}
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="hidden md:flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 dark:text-slate-400 hover:bg-zinc-100 dark:hover:bg-slate-800 hover:text-zinc-900 dark:hover:text-slate-100 transition-colors"
              title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
              aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeft className="h-4 w-4" />
              )}
            </button>

            {/* Brand Wordmark */}
            <span
              className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-slate-50 whitespace-nowrap shrink-0"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              Folio
            </span>

            {/* Breadcrumb Trail */}
            {activeNote && (
              <nav
                aria-label="Note path"
                className="hidden sm:flex min-w-0 items-center gap-1.5 text-xs text-zinc-500 dark:text-slate-400"
              >
                <span aria-hidden="true" className="text-zinc-300 dark:text-slate-700">
                  /
                </span>
                <span className="truncate max-w-[180px]">
                  {activeNote.folder || 'Vault Root'}
                </span>
                <span aria-hidden="true" className="text-zinc-300 dark:text-slate-700">
                  /
                </span>
                <span className="truncate max-w-[240px] font-medium text-zinc-700 dark:text-slate-200">
                  {activeNote.title || 'Untitled Note'}
                </span>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors"
              title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              aria-label="Toggle color theme"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCreateNote()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>New Note</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Three-Column Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Collapsible Sidebar */}
        {!distractionFree && sidebarOpen && (
          <div className="hidden md:block w-72 shrink-0 h-full overflow-hidden">
            <VaultSidebar
              notes={notes}
              folderTree={folderTree}
              allTags={allTags}
              searchResults={searchResults}
              activeNoteId={activeNoteId}
              searchQuery={searchQuery}
              selectedFolder={selectedFolder}
              selectedTag={selectedTag}
              searchInputRef={searchInputRef}
              onSearchChange={setSearchQuery}
              onSelectFolder={setSelectedFolder}
              onSelectTag={setSelectedTag}
              onSelectNote={handleSelectNote}
              onCreateNote={(folder, initialTitle) =>
                void handleCreateNote(folder, initialTitle)
              }
              onCreateFolder={handleCreateFolder}
              onRequestDeleteFolder={(path, count) =>
                setPendingDeleteFolder({ path, count })
              }
            />
          </div>
        )}

        {/* Mobile Drawer Sidebar */}
        {!distractionFree && mobileSidebarOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <div
              className="fixed inset-0 bg-zinc-950/40 dark:bg-black/60"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-zinc-50 dark:bg-[#0f141f] shadow-xl">
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-slate-800 px-3 py-2">
                <span
                  className="text-base font-semibold text-zinc-900 dark:text-slate-100"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Vault
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  className="rounded p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-slate-100"
                  aria-label="Close sidebar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <VaultSidebar
                  notes={notes}
                  folderTree={folderTree}
                  allTags={allTags}
                  searchResults={searchResults}
                  activeNoteId={activeNoteId}
                  searchQuery={searchQuery}
                  selectedFolder={selectedFolder}
                  selectedTag={selectedTag}
                  searchInputRef={searchInputRef}
                  onSearchChange={setSearchQuery}
                  onSelectFolder={setSelectedFolder}
                  onSelectTag={setSelectedTag}
                  onSelectNote={handleSelectNote}
                  onCreateNote={(folder, initialTitle) =>
                    void handleCreateNote(folder, initialTitle)
                  }
                  onCreateFolder={handleCreateFolder}
                  onRequestDeleteFolder={(path, count) =>
                    setPendingDeleteFolder({ path, count })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* Active Note Editor & Preview Workspace */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white dark:bg-[#0b0e14]">
          {!activeNote ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <BookOpen className="h-8 w-8 text-zinc-300 dark:text-slate-700" />
              <h1
                className="mt-4 text-xl font-semibold text-zinc-900 dark:text-slate-100"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                {notes.length === 0 ? 'Your vault is empty' : 'No note selected'}
              </h1>
              <p className="mt-1.5 max-w-sm text-sm text-zinc-500 dark:text-slate-400">
                {notes.length === 0
                  ? 'Create your first Markdown note to begin organizing ideas, folders, and wiki links.'
                  : 'Choose a note from the sidebar or create a new one.'}
              </p>
              <button
                type="button"
                onClick={() => void handleCreateNote()}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>{notes.length === 0 ? 'Create First Note' : 'New Note'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Note Header & Workspace Controls */}
              <div className="shrink-0 border-b border-zinc-200 dark:border-slate-800 px-4 py-3 sm:px-6 bg-white dark:bg-[#0b0e14]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Editable Note Title */}
                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={activeNote.title}
                      onChange={(e) =>
                        scheduleNoteUpdate(activeNote.id, { title: e.target.value })
                      }
                      placeholder="Note title..."
                      aria-label="Note title"
                      style={{ fontFamily: 'var(--font-serif)' }}
                      className="w-full min-w-[180px] bg-transparent text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 dark:text-slate-50 placeholder:text-zinc-400 dark:placeholder:text-slate-600 focus:outline-none"
                    />
                    {duplicateTitleWarning && (
                      <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                        Another note shares this exact title. Consider renaming for unambiguous wiki links.
                      </p>
                    )}
                  </div>

                  {/* Workspace Toolbar */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {/* Desktop Split / Editor / Preview Segmented Switcher */}
                    <div className="hidden lg:flex items-center rounded-lg border border-zinc-200 dark:border-slate-800 bg-zinc-100/80 dark:bg-slate-900 p-0.5">
                      <button
                        type="button"
                        onClick={() => setViewMode('split')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          viewMode === 'split'
                            ? 'bg-white dark:bg-slate-800 text-zinc-900 dark:text-slate-100 shadow-2xs'
                            : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <Columns2 className="h-3.5 w-3.5" />
                        <span>Split</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('editor')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          viewMode === 'editor'
                            ? 'bg-white dark:bg-slate-800 text-zinc-900 dark:text-slate-100 shadow-2xs'
                            : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <PenLine className="h-3.5 w-3.5" />
                        <span>Editor</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('preview')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          viewMode === 'preview'
                            ? 'bg-white dark:bg-slate-800 text-zinc-900 dark:text-slate-100 shadow-2xs'
                            : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>
                    </div>

                    {/* Mobile / Tablet Edit vs Preview Switcher */}
                    <div className="flex lg:hidden items-center rounded-lg border border-zinc-200 dark:border-slate-800 bg-zinc-100/80 dark:bg-slate-900 p-0.5">
                      <button
                        type="button"
                        onClick={() => setMobilePane('editor')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          mobilePane === 'editor'
                            ? 'bg-white dark:bg-slate-800 text-zinc-900 dark:text-slate-100 shadow-2xs'
                            : 'text-zinc-600 dark:text-slate-400'
                        }`}
                      >
                        <PenLine className="h-3.5 w-3.5" />
                        <span>Write</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobilePane('preview')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          mobilePane === 'preview'
                            ? 'bg-white dark:bg-slate-800 text-zinc-900 dark:text-slate-100 shadow-2xs'
                            : 'text-zinc-600 dark:text-slate-400'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>
                    </div>

                    {/* Reading Font Toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        setReadingFont((f) => (f === 'sans' ? 'serif' : 'sans'))
                      }
                      className="hidden sm:inline-flex h-7 items-center rounded-md border border-zinc-200 dark:border-slate-800 px-2.5 text-xs text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                      title="Toggle preview reading font (Sans / Serif)"
                    >
                      {readingFont === 'serif' ? 'Serif' : 'Sans'}
                    </button>

                    {/* Scroll Sync Toggle (Split Mode) */}
                    {viewMode === 'split' && (
                      <button
                        type="button"
                        onClick={() => setSyncScroll((s) => !s)}
                        className={`hidden xl:inline-flex h-7 items-center rounded-md border px-2.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          syncScroll
                            ? 'border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : 'border-zinc-200 dark:border-slate-800 text-zinc-600 dark:text-slate-400 hover:bg-zinc-100 dark:hover:bg-slate-800'
                        }`}
                        title="Synchronize editor and preview scrolling"
                      >
                        Sync Scroll
                      </button>
                    )}

                    {/* Export Dropdown */}
                    <div ref={exportMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setExportMenuOpen((v) => !v)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 dark:border-slate-800 px-2.5 text-xs text-zinc-700 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                        aria-expanded={exportMenuOpen}
                        aria-haspopup="menu"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Export</span>
                      </button>

                      {exportMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 top-8 z-30 w-44 rounded-lg border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1 shadow-lg"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleExportMarkdown}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-zinc-700 dark:text-slate-200 hover:bg-zinc-100 dark:hover:bg-slate-800"
                          >
                            <FileText className="h-3.5 w-3.5 text-zinc-400" />
                            <span>Markdown (.md)</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleExportHtml}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-zinc-700 dark:text-slate-200 hover:bg-zinc-100 dark:hover:bg-slate-800"
                          >
                            <FileCode2 className="h-3.5 w-3.5 text-zinc-400" />
                            <span>Document (.html)</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Distraction-Free Mode Toggle */}
                    <button
                      type="button"
                      onClick={() => setDistractionFree((v) => !v)}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                        distractionFree
                          ? 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'border-zinc-200 dark:border-slate-800 text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-800'
                      }`}
                      title="Toggle distraction-free mode (⌘/Ctrl + \)"
                    >
                      {distractionFree ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5" />
                          <span>Exit Focus</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Focus</span>
                        </>
                      )}
                    </button>

                    {/* Delete Note */}
                    <button
                      type="button"
                      onClick={() => setDeleteDialogOpen(true)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 dark:border-slate-800 text-zinc-500 dark:text-slate-400 hover:border-red-200 dark:hover:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                      title="Delete note"
                      aria-label="Delete note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Unboxed Metadata Bar: Folder, Editable Tags, Save Status */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-zinc-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {/* Folder Selector */}
                    <label className="inline-flex items-center gap-1.5">
                      <Folder className="h-3.5 w-3.5 text-zinc-400 dark:text-slate-500" />
                      <select
                        value={activeNote.folder}
                        onChange={(e) =>
                          scheduleNoteUpdate(activeNote.id, { folder: e.target.value })
                        }
                        aria-label="Note folder"
                        className="bg-transparent text-xs font-medium text-zinc-700 dark:text-slate-300 hover:text-zinc-900 dark:hover:text-slate-100 focus:outline-none cursor-pointer"
                      >
                        <option value="" className="bg-white dark:bg-slate-900">
                          Vault Root
                        </option>
                        {allAvailableFolders.map((f) => (
                          <option key={f} value={f} className="bg-white dark:bg-slate-900">
                            {f}
                          </option>
                        ))}
                      </select>
                    </label>

                    <span aria-hidden="true" className="text-zinc-300 dark:text-slate-700">
                      ·
                    </span>

                    {/* Clean Unboxed Tag Editor */}
                    <div className="flex flex-wrap items-center gap-2">
                      {activeNote.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-0.5 text-xs text-zinc-600 dark:text-slate-300"
                        >
                          <Hash className="h-3 w-3 text-zinc-400" />
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            className="ml-0.5 rounded p-0.5 text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                            aria-label={`Remove tag ${tag}`}
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))}

                      {inlineBodyTags.map((tag) => (
                        <span
                          key={`inline-${tag}`}
                          className="inline-flex items-center gap-0.5 text-xs text-zinc-400 dark:text-slate-500"
                          title="Detected from note body"
                        >
                          <Hash className="h-3 w-3" />
                          <span>{tag}</span>
                        </span>
                      ))}

                      <input
                        type="text"
                        value={tagDraft}
                        onChange={(e) => setTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            handleAddTag(tagDraft);
                          }
                        }}
                        onBlur={() => {
                          if (tagDraft.trim()) handleAddTag(tagDraft);
                        }}
                        placeholder="+ add tag"
                        aria-label="Add tag"
                        className="w-20 bg-transparent text-xs text-zinc-700 dark:text-slate-200 placeholder:text-zinc-400 dark:placeholder:text-slate-500 focus:w-28 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Save Status & Timestamp */}
                  <div className="flex items-center gap-2 text-[11px] shrink-0">
                    {saveStatus === 'saving' && (
                      <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-slate-400">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>Saving...</span>
                      </span>
                    )}
                    {saveStatus === 'saved' && (
                      <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-slate-400">
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Saved</span>
                      </span>
                    )}
                    {saveStatus === 'error' && (
                      <button
                        type="button"
                        onClick={handleRetrySave}
                        className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline"
                        title={saveError || 'Save failed'}
                      >
                        <AlertCircle className="h-3 w-3" />
                        <span>Save failed · Retry</span>
                      </button>
                    )}

                    <span aria-hidden="true" className="text-zinc-300 dark:text-slate-700">
                      ·
                    </span>
                    <span className="tabular-nums">
                      Updated {formatRelativeDate(activeNote.updatedAt)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Split / Editor / Preview Panes */}
              <div className="relative min-h-0 flex-1 overflow-hidden">
                <div
                  className={`grid h-full grid-cols-1 ${
                    viewMode === 'split' ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
                  }`}
                >
                  <div
                    className={`min-h-0 h-full overflow-hidden ${
                      mobilePane === 'editor' ? 'block' : 'hidden'
                    } ${
                      viewMode === 'preview' ? 'lg:hidden' : 'lg:block'
                    } ${
                      viewMode === 'split'
                        ? 'lg:border-r lg:border-zinc-200 dark:lg:border-slate-800'
                        : ''
                    }`}
                  >
                    <MarkdownEditor
                      note={activeNote}
                      allNotes={notes}
                      textareaRef={editorTextareaRef}
                      onChangeContent={(content) =>
                        scheduleNoteUpdate(activeNote.id, { content })
                      }
                      onScrollRatio={handleEditorScrollRatio}
                    />
                  </div>

                  <div
                    className={`min-h-0 h-full overflow-hidden ${
                      mobilePane === 'preview' ? 'block' : 'hidden'
                    } ${
                      viewMode === 'editor' ? 'lg:hidden' : 'lg:block'
                    }`}
                  >
                    <MarkdownPreview
                      note={activeNote}
                      allNotes={notes}
                      readingFont={readingFont}
                      previewScrollRef={previewScrollRef}
                      previewContentRef={previewContentRef}
                      onWikiLinkClick={handleWikiLinkClick}
                      onSelectNote={handleSelectNote}
                      onToggleTaskCheckbox={handleToggleTaskCheckbox}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Confirmation Dialogs */}
      {deleteDialogOpen && activeNote && (
        <DeleteNoteDialog
          noteTitle={activeNote.title}
          onConfirm={() => void handleConfirmDeleteNote()}
          onCancel={() => setDeleteDialogOpen(false)}
        />
      )}

      {pendingDeleteFolder && (
        <DeleteFolderDialog
          folderPath={pendingDeleteFolder.path}
          affectedCount={pendingDeleteFolder.count}
          onConfirm={() => void handleConfirmDeleteFolder()}
          onCancel={() => setPendingDeleteFolder(null)}
        />
      )}

      {pendingWikiCreate !== null && (
        <CreateWikiNoteDialog
          targetTitle={pendingWikiCreate}
          folders={allAvailableFolders}
          defaultFolder={activeNote?.folder ?? ''}
          onConfirm={(title, folder) => void handleConfirmCreateWikiNote(title, folder)}
          onCancel={() => setPendingWikiCreate(null)}
        />
      )}
    </div>
  );
}
