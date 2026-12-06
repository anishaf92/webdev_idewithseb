import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode,
  FileJson,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { FileMap, TreeNode } from '../types';
import { buildFileTree, isValidRelativePath, normalizePath } from '../utils/fileTree';

interface FileExplorerProps {
  files: FileMap;
  emptyFolders: string[];
  activeFile: string | null;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => void;
  onCreateFolder: (path: string) => void;
  onRenameNode: (oldPath: string, newPath: string, type: 'file' | 'folder') => void;
  onDeleteNode: (path: string, type: 'file' | 'folder') => void;
  onResetWorkspace: () => void;
}

function getFileIcon(name: string) {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'html' || ext === 'htm') return <FileCode size={14} className="icon-html" />;
  if (ext === 'css') return <FileCode size={14} className="icon-css" />;
  if (ext === 'js' || ext === 'mjs') return <FileCode size={14} className="icon-js" />;
  if (ext === 'json') return <FileJson size={14} className="icon-json" />;
  return <FileText size={14} className="icon-text" />;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({
  files,
  emptyFolders,
  activeFile,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onRenameNode,
  onDeleteNode,
  onResetWorkspace,
}) => {
  const tree = useMemo(() => buildFileTree(files, emptyFolders), [files, emptyFolders]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    css: true,
    js: true,
    data: true,
  });
  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [creating, setCreating] = useState<{ type: 'file' | 'folder'; parent: string } | null>(null);
  const [createValue, setCreateValue] = useState('');
  const [createError, setCreateError] = useState('');
  const [renaming, setRenaming] = useState<{ path: string; type: 'file' | 'folder' } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const toggleFolder = (path: string) => {
    setSelectedFolder(path);
    setExpanded((prev) => ({ ...prev, [path]: prev[path] === false ? true : !prev[path] }));
  };

  const startCreate = (type: 'file' | 'folder', parentOverride?: string) => {
    const parent = parentOverride !== undefined ? parentOverride : selectedFolder;
    setCreating({ type, parent });
    setCreateValue(parent ? `${parent}/` : '');
    setCreateError('');
    if (parent) {
      setExpanded((prev) => ({ ...prev, [parent]: true }));
    }
  };

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!creating) return;
    const clean = normalizePath(createValue);
    if (!isValidRelativePath(clean)) {
      setCreateError('Invalid path (use letters, numbers, -, _, ., /)');
      return;
    }
    if (creating.type === 'file') {
      if (files[clean] !== undefined) {
        setCreateError('File already exists');
        return;
      }
      onCreateFile(clean);
    } else {
      onCreateFolder(clean);
      setExpanded((prev) => ({ ...prev, [clean]: true }));
    }
    setCreating(null);
    setCreateValue('');
    setCreateError('');
  };

  const submitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renaming) return;
    const clean = normalizePath(renameValue);
    if (!isValidRelativePath(clean)) {
      setRenaming(null);
      return;
    }
    if (clean !== renaming.path) {
      onRenameNode(renaming.path, clean, renaming.type);
    }
    setRenaming(null);
  };

  const renderNode = (node: TreeNode, depth: number) => {
    const isFolder = node.type === 'folder';
    const isExpanded = expanded[node.path] !== false;
    const isActive = !isFolder && activeFile === node.path;
    const isSelectedFolder = isFolder && selectedFolder === node.path;
    const isRenamingThis = renaming?.path === node.path && renaming?.type === node.type;

    return (
      <div key={`${node.type}:${node.path}`}>
        <div
          className={`tree-row ${isActive ? 'active' : ''} ${isSelectedFolder ? 'selected-folder' : ''}`}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
          onClick={() => {
            if (isFolder) {
              toggleFolder(node.path);
            } else {
              const parentDir = node.path.includes('/')
                ? node.path.slice(0, node.path.lastIndexOf('/'))
                : '';
              setSelectedFolder(parentDir);
              onSelectFile(node.path);
            }
          }}
        >
          <span className="tree-chevron">
            {isFolder ? (
              isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />
            ) : (
              <span className="tree-spacer" />
            )}
          </span>
          <span className="tree-icon">
            {isFolder ? (
              isExpanded ? <FolderOpen size={14} className="icon-folder" /> : <Folder size={14} className="icon-folder" />
            ) : (
              getFileIcon(node.name)
            )}
          </span>

          {isRenamingThis ? (
            <form onSubmit={submitRename} className="inline-rename-form" onClick={(e) => e.stopPropagation()}>
              <input
                autoFocus
                className="inline-input"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={submitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setRenaming(null);
                }}
              />
            </form>
          ) : (
            <span className="tree-label" title={node.path}>
              {node.name}
            </span>
          )}

          {!isRenamingThis && (
            <span className="tree-actions" onClick={(e) => e.stopPropagation()}>
              {isFolder && (
                <button
                  type="button"
                  title="New file in folder"
                  onClick={() => startCreate('file', node.path)}
                >
                  <FilePlus size={12} />
                </button>
              )}
              <button
                type="button"
                title="Rename"
                onClick={() => {
                  setRenaming({ path: node.path, type: node.type });
                  setRenameValue(node.path);
                }}
              >
                <Pencil size={12} />
              </button>
              <button
                type="button"
                title="Delete"
                onClick={() => onDeleteNode(node.path, node.type)}
              >
                <Trash2 size={12} />
              </button>
            </span>
          )}
        </div>

        {isFolder && isExpanded && node.children?.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  };

  return (
    <aside className="explorer-panel">
      <div className="panel-header">
        <span className="panel-title">FILES</span>
        <div className="panel-actions">
          <button type="button" title="New File (e.g. js/helpers.js)" onClick={() => startCreate('file', '')}>
            <FilePlus size={14} />
          </button>
          <button type="button" title="New Folder" onClick={() => startCreate('folder', '')}>
            <FolderPlus size={14} />
          </button>
          <button
            type="button"
            title="Reset to starter template"
            onClick={() => setConfirmReset((v) => !v)}
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {confirmReset && (
        <div className="reset-banner">
          <span>Reset all files to starter?</span>
          <div className="reset-actions">
            <button
              type="button"
              className="btn-danger-xs"
              onClick={() => {
                onResetWorkspace();
                setConfirmReset(false);
              }}
            >
              Reset
            </button>
            <button type="button" className="btn-ghost-xs" onClick={() => setConfirmReset(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {creating && (
        <form onSubmit={submitCreate} className="create-form">
          <div className="create-label">
            New {creating.type} (use `/` for folders):
          </div>
          <input
            autoFocus
            className="inline-input"
            placeholder={creating.type === 'file' ? 'e.g. js/api.js' : 'e.g. components'}
            value={createValue}
            onChange={(e) => {
              setCreateValue(e.target.value);
              setCreateError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setCreating(null);
            }}
          />
          {createError && <div className="create-error">{createError}</div>}
          <div className="create-buttons">
            <button type="submit" className="btn-primary-xs">
              Create
            </button>
            <button type="button" className="btn-ghost-xs" onClick={() => setCreating(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div
        className="tree-container"
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedFolder('');
        }}
      >
        {tree.map((node) => renderNode(node, 0))}
      </div>
    </aside>
  );
};
