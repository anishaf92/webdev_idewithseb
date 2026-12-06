import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Code2, PanelBottomClose, PanelBottomOpen, Shield } from 'lucide-react';
import { CodeEditor } from './components/CodeEditor';
import { ConsolePanel } from './components/ConsolePanel';
import { FileExplorer } from './components/FileExplorer';
import { PreviewPane } from './components/PreviewPane';
import { SebSetupModal } from './components/SebSetupModal';
import { STARTER_FILES } from './starterTemplate';
import type { ConsoleEntry, ConsoleLevel, FileMap, NetworkEntry, ViewportMode } from './types';
import { normalizePath } from './utils/fileTree';
import {
  getOrCreateWorkspaceId,
  loadLocalWorkspace,
  saveLocalWorkspace,
  syncWorkspaceToServer,
} from './utils/workspaceSync';

const MAX_LOG_ITEMS = 300;

export const App: React.FC = () => {
  const workspaceId = useMemo(() => getOrCreateWorkspaceId(), []);
  const initial = useMemo(() => loadLocalWorkspace(), []);

  const [files, setFiles] = useState<FileMap>(initial.files);
  const [emptyFolders, setEmptyFolders] = useState<string[]>(initial.emptyFolders);
  const [openTabs, setOpenTabs] = useState<string[]>(() => {
    const keys = Object.keys(initial.files);
    if (keys.includes('index.html')) return ['index.html'];
    return keys.length > 0 ? [keys[0]] : [];
  });
  const [activeFile, setActiveFile] = useState<string | null>(() => {
    const keys = Object.keys(initial.files);
    if (keys.includes('index.html')) return 'index.html';
    return keys.length > 0 ? keys[0] : null;
  });

  const [entryPath, setEntryPath] = useState('index.html');
  const [previewSrc, setPreviewSrc] = useState('');
  const [autoRun, setAutoRun] = useState(true);
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showConsole, setShowConsole] = useState(true);
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [networkLogs, setNetworkLogs] = useState<NetworkEntry[]>([]);
  const [showSebModal, setShowSebModal] = useState(() => {
    return typeof window !== 'undefined' && window.location.hash === '#seb';
  });

  const isKioskMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('kiosk') === '1';
  }, []);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const filesRef = useRef(files);
  filesRef.current = files;

  // Persist locally on every edit
  useEffect(() => {
    saveLocalWorkspace(files, emptyFolders);
  }, [files, emptyFolders]);

  const runPreview = useCallback(
    async (clearConsoleOnRun = true) => {
      setIsSyncing(true);
      setSyncError(null);
      if (clearConsoleOnRun) {
        setLogs([]);
        setNetworkLogs([]);
      }
      const res = await syncWorkspaceToServer(workspaceId, filesRef.current);
      setIsSyncing(false);
      if (!res.ok) {
        setSyncError(res.error);
        return;
      }
      const cleanEntry = normalizePath(entryPath) || 'index.html';
      const url = `/preview/${encodeURIComponent(workspaceId)}/${cleanEntry}?t=${Date.now()}`;
      setPreviewSrc(url);
    },
    [entryPath, workspaceId]
  );

  // Initial sync & run on mount
  useEffect(() => {
    void runPreview(false);
  }, []);

  // Auto-run debounced when files change
  useEffect(() => {
    if (!autoRun) return;
    const timer = setTimeout(() => {
      void runPreview(true);
    }, 650);
    return () => clearTimeout(timer);
  }, [files, autoRun, runPreview]);

  // Listen for console / error / network events from the sandboxed iframe
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== 'webdev-sandbox-preview' || data.workspaceId !== workspaceId) {
        return;
      }
      const ts = typeof data.timestamp === 'number' ? data.timestamp : Date.now();

      if (data.type === 'clear') {
        setLogs([]);
        return;
      }

      if (data.type === 'console' && data.payload) {
        const level = (data.payload.level || 'log') as ConsoleLevel;
        const args = Array.isArray(data.payload.args) ? data.payload.args : [];
        setLogs((prev) => {
          const next = [
            ...prev,
            {
              id: `${ts}-${Math.random().toString(36).slice(2, 7)}`,
              level,
              args,
              timestamp: ts,
            },
          ];
          return next.length > MAX_LOG_ITEMS ? next.slice(-MAX_LOG_ITEMS) : next;
        });
        return;
      }

      if (data.type === 'network' && data.payload) {
        const p = data.payload as NetworkEntry;
        setNetworkLogs((prev) => {
          const idx = prev.findIndex((item) => item.id === p.id);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = { ...updated[idx], ...p, timestamp: ts };
            return updated;
          }
          const next = [...prev, { ...p, timestamp: ts }];
          return next.length > MAX_LOG_ITEMS ? next.slice(-MAX_LOG_ITEMS) : next;
        });
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [workspaceId]);

  const handleSelectFile = (path: string) => {
    setActiveFile(path);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
  };

  const handleCloseTab = (path: string) => {
    setOpenTabs((prev) => {
      const remaining = prev.filter((p) => p !== path);
      if (activeFile === path) {
        setActiveFile(remaining.length > 0 ? remaining[remaining.length - 1] : null);
      }
      return remaining;
    });
  };

  const handleCreateFile = (path: string) => {
    const clean = normalizePath(path);
    if (!clean) return;
    setFiles((prev) => ({ ...prev, [clean]: '' }));
    // Remove any parent empty folder markers that now contain this file
    setEmptyFolders((prev) =>
      prev.filter((folder) => !clean.startsWith(`${folder}/`))
    );
    handleSelectFile(clean);
  };

  const handleCreateFolder = (path: string) => {
    const clean = normalizePath(path);
    if (!clean) return;
    setEmptyFolders((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  };

  const handleRenameNode = (oldPath: string, newPath: string, type: 'file' | 'folder') => {
    if (type === 'file') {
      setFiles((prev) => {
        if (prev[oldPath] === undefined || prev[newPath] !== undefined) return prev;
        const next = { ...prev };
        next[newPath] = next[oldPath];
        delete next[oldPath];
        return next;
      });
      setOpenTabs((prev) => prev.map((t) => (t === oldPath ? newPath : t)));
      if (activeFile === oldPath) setActiveFile(newPath);
    } else {
      const prefix = `${oldPath}/`;
      const newPrefix = `${newPath}/`;
      setFiles((prev) => {
        const next: FileMap = {};
        for (const [k, v] of Object.entries(prev)) {
          if (k.startsWith(prefix)) {
            next[`${newPrefix}${k.slice(prefix.length)}`] = v;
          } else {
            next[k] = v;
          }
        }
        return next;
      });
      setEmptyFolders((prev) =>
        prev.map((f) => {
          if (f === oldPath) return newPath;
          if (f.startsWith(prefix)) return `${newPrefix}${f.slice(prefix.length)}`;
          return f;
        })
      );
      setOpenTabs((prev) =>
        prev.map((t) => (t.startsWith(prefix) ? `${newPrefix}${t.slice(prefix.length)}` : t))
      );
      if (activeFile?.startsWith(prefix)) {
        setActiveFile(`${newPrefix}${activeFile.slice(prefix.length)}`);
      }
    }
  };

  const handleDeleteNode = (path: string, type: 'file' | 'folder') => {
    if (type === 'file') {
      setFiles((prev) => {
        const next = { ...prev };
        delete next[path];
        return next;
      });
      handleCloseTab(path);
    } else {
      const prefix = `${path}/`;
      setFiles((prev) => {
        const next: FileMap = {};
        for (const [k, v] of Object.entries(prev)) {
          if (!k.startsWith(prefix)) next[k] = v;
        }
        return next;
      });
      setEmptyFolders((prev) => prev.filter((f) => f !== path && !f.startsWith(prefix)));
      setOpenTabs((prev) => {
        const remaining = prev.filter((t) => !t.startsWith(prefix));
        if (activeFile?.startsWith(prefix)) {
          setActiveFile(remaining.length > 0 ? remaining[remaining.length - 1] : null);
        }
        return remaining;
      });
    }
  };

  const handleResetWorkspace = () => {
    setFiles({ ...STARTER_FILES });
    setEmptyFolders([]);
    setOpenTabs(['index.html']);
    setActiveFile('index.html');
    setEntryPath('index.html');
  };

  const handleEditorChange = (value: string) => {
    if (!activeFile) return;
    setFiles((prev) => {
      if (prev[activeFile] === value) return prev;
      return { ...prev, [activeFile]: value };
    });
  };

  const handleEvalCode = (code: string) => {
    const target = iframeRef.current?.contentWindow;
    if (!target) return;
    setLogs((prev) => [
      ...prev,
      {
        id: `repl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        level: 'info',
        args: [{ kind: 'string', text: `> ${code}` }],
        timestamp: Date.now(),
      },
    ]);
    target.postMessage(
      {
        source: 'webdev-sandbox-ide',
        type: 'eval',
        code,
      },
      '*'
    );
  };

  const errorCount = logs.filter((l) => l.level === 'error').length;

  return (
    <div className="ide-shell">
      <header className="top-bar">
        <div className="brand">
          <Code2 size={18} className="brand-icon" />
          <span className="brand-title">Web Dev Sandbox</span>
          <span className="brand-pill">HTML · CSS · JS · Async API</span>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="btn-header"
            onClick={() => setShowConsole((v) => !v)}
            title="Toggle Console & Network drawer"
          >
            {showConsole ? <PanelBottomClose size={14} /> : <PanelBottomOpen size={14} />}
            <span>Console</span>
            {errorCount > 0 && <span className="badge badge-error">{errorCount}</span>}
          </button>

          {!isKioskMode && (
            <button
              type="button"
              className="btn-header"
              onClick={() => setShowSebModal(true)}
              title="Generate Safe Exam Browser (.seb) configuration"
            >
              <Shield size={14} />
              <span>SEB Config</span>
            </button>
          )}
        </div>
      </header>

      <main className="workspace-grid">
        <FileExplorer
          files={files}
          emptyFolders={emptyFolders}
          activeFile={activeFile}
          onSelectFile={handleSelectFile}
          onCreateFile={handleCreateFile}
          onCreateFolder={handleCreateFolder}
          onRenameNode={handleRenameNode}
          onDeleteNode={handleDeleteNode}
          onResetWorkspace={handleResetWorkspace}
        />

        <CodeEditor
          openTabs={openTabs}
          activeFile={activeFile}
          content={activeFile ? (files[activeFile] ?? '') : ''}
          onSelectTab={setActiveFile}
          onCloseTab={handleCloseTab}
          onChange={handleEditorChange}
          onRunShortcut={() => void runPreview(true)}
        />

        <section className="right-pane">
          <div className="preview-section">
            <PreviewPane
              previewSrc={previewSrc}
              entryPath={entryPath}
              onEntryPathChange={setEntryPath}
              autoRun={autoRun}
              onToggleAutoRun={() => setAutoRun((v) => !v)}
              onRun={() => void runPreview(true)}
              viewport={viewport}
              onViewportChange={setViewport}
              isSyncing={isSyncing}
              syncError={syncError}
              iframeRef={iframeRef}
            />
          </div>

          {showConsole && (
            <div className="console-section">
              <ConsolePanel
                logs={logs}
                networkLogs={networkLogs}
                onClearLogs={() => setLogs([])}
                onClearNetwork={() => setNetworkLogs([])}
                onEvalCode={handleEvalCode}
              />
            </div>
          )}
        </section>
      </main>

      {showSebModal && <SebSetupModal onClose={() => setShowSebModal(false)} />}
    </div>
  );
};
