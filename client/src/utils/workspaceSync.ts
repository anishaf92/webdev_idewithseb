import { STARTER_FILES } from '../starterTemplate';
import type { FileMap } from '../types';

const WORKSPACE_ID_KEY = 'webdev_sandbox_workspace_id';
const FILES_STORAGE_KEY = 'webdev_sandbox_files_v2';
const FOLDERS_STORAGE_KEY = 'webdev_sandbox_folders_v2';

function generateWorkspaceId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `ws-${time}-${rand}`;
}

export function getOrCreateWorkspaceId(): string {
  try {
    const existing = localStorage.getItem(WORKSPACE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
      return existing;
    }
    const next = generateWorkspaceId();
    localStorage.setItem(WORKSPACE_ID_KEY, next);
    return next;
  } catch {
    return generateWorkspaceId();
  }
}

export function loadLocalWorkspace(): { files: FileMap; emptyFolders: string[] } {
  try {
    const rawFiles = localStorage.getItem(FILES_STORAGE_KEY);
    const rawFolders = localStorage.getItem(FOLDERS_STORAGE_KEY);
    const parsedFiles = rawFiles ? (JSON.parse(rawFiles) as FileMap) : null;
    const parsedFolders = rawFolders ? (JSON.parse(rawFolders) as string[]) : [];

    if (parsedFiles && typeof parsedFiles === 'object' && Object.keys(parsedFiles).length > 0) {
      return {
        files: parsedFiles,
        emptyFolders: Array.isArray(parsedFolders) ? parsedFolders : [],
      };
    }
  } catch {
    // Fall back to starter template
  }

  return {
    files: { ...STARTER_FILES },
    emptyFolders: [],
  };
}

export function saveLocalWorkspace(files: FileMap, emptyFolders: string[]): void {
  try {
    localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(files));
    localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(emptyFolders));
  } catch {
    // Ignore storage quota errors in restricted modes
  }
}

export async function syncWorkspaceToServer(
  workspaceId: string,
  files: FileMap
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/workspace/${encodeURIComponent(workspaceId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Sync failed' };
  }
}
