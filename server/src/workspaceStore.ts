export const MAX_FILE_SIZE_BYTES = 512 * 1024; // 512 KB per file
export const MAX_WORKSPACE_BYTES = 2 * 1024 * 1024; // 2 MB per student workspace
export const MAX_FILES_PER_WORKSPACE = 100;
export const MAX_WORKSPACES = 500;
export const WORKSPACE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

export interface WorkspaceEntry {
  id: string;
  files: Map<string, string>;
  totalBytes: number;
  updatedAt: number;
}

/**
 * Validates a workspace identifier (alphanumeric, dashes, underscores, 4-64 chars).
 */
export function sanitizeWorkspaceId(rawId: string): string | null {
  if (typeof rawId !== 'string') return null;
  const trimmed = rawId.trim();
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Sanitizes a relative file path inside a workspace.
 * Rejects path traversal, empty segments, leading slashes, and unsafe characters.
 */
export function sanitizeFilePath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  let normalized = rawPath.replace(/\\/g, '/').trim();
  normalized = normalized.replace(/^\/+/, '');
  if (!normalized || normalized.length > 200) return null;
  if (normalized.includes('\0')) return null;

  const segments = normalized.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return null;
    if (/[<>:"|?*\x00-\x1f]/.test(seg)) return null;
  }
  return segments.join('/');
}

/**
 * In-memory workspace store sized for 55+ concurrent students with TTL eviction.
 */
export class WorkspaceStore {
  private workspaces = new Map<string, WorkspaceEntry>();
  private cleanupTimer?: NodeJS.Timeout;

  constructor(private readonly ttlMs: number = WORKSPACE_TTL_MS) {}

  startCleanupLoop(intervalMs: number = 10 * 60 * 1000): void {
    if (this.cleanupTimer) return;
    this.cleanupTimer = setInterval(() => this.evictExpired(), intervalMs);
    this.cleanupTimer.unref();
  }

  stopCleanupLoop(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }
  }

  hasWorkspace(id: string): boolean {
    const cleanId = sanitizeWorkspaceId(id);
    if (!cleanId) return false;
    const entry = this.workspaces.get(cleanId);
    if (!entry) return false;
    if (Date.now() - entry.updatedAt > this.ttlMs) {
      this.workspaces.delete(cleanId);
      return false;
    }
    return true;
  }

  syncWorkspace(
    rawId: string,
    rawFiles: Record<string, unknown>
  ): { ok: true; fileCount: number; totalBytes: number } | { ok: false; error: string } {
    const id = sanitizeWorkspaceId(rawId);
    if (!id) {
      return { ok: false, error: 'Invalid workspace ID' };
    }
    if (!rawFiles || typeof rawFiles !== 'object' || Array.isArray(rawFiles)) {
      return { ok: false, error: 'Files payload must be an object map' };
    }

    const entries = Object.entries(rawFiles);
    if (entries.length > MAX_FILES_PER_WORKSPACE) {
      return { ok: false, error: `Too many files (max ${MAX_FILES_PER_WORKSPACE})` };
    }

    const nextFiles = new Map<string, string>();
    let totalBytes = 0;

    for (const [rawPath, rawContent] of entries) {
      const cleanPath = sanitizeFilePath(rawPath);
      if (!cleanPath) {
        return { ok: false, error: `Invalid file path: ${rawPath}` };
      }
      if (typeof rawContent !== 'string') {
        return { ok: false, error: `File content must be a string: ${cleanPath}` };
      }
      const byteLen = Buffer.byteLength(rawContent, 'utf8');
      if (byteLen > MAX_FILE_SIZE_BYTES) {
        return { ok: false, error: `File exceeds ${MAX_FILE_SIZE_BYTES} bytes: ${cleanPath}` };
      }
      totalBytes += byteLen;
      if (totalBytes > MAX_WORKSPACE_BYTES) {
        return { ok: false, error: `Workspace exceeds ${MAX_WORKSPACE_BYTES} bytes` };
      }
      nextFiles.set(cleanPath, rawContent);
    }

    if (!this.workspaces.has(id) && this.workspaces.size >= MAX_WORKSPACES) {
      this.evictOldest();
    }

    this.workspaces.set(id, {
      id,
      files: nextFiles,
      totalBytes,
      updatedAt: Date.now(),
    });

    return { ok: true, fileCount: nextFiles.size, totalBytes };
  }

  getFile(rawId: string, rawPath: string): { content: string; path: string } | null {
    const id = sanitizeWorkspaceId(rawId);
    const cleanPath = sanitizeFilePath(rawPath);
    if (!id || !cleanPath) return null;

    const entry = this.workspaces.get(id);
    if (!entry) return null;

    if (Date.now() - entry.updatedAt > this.ttlMs) {
      this.workspaces.delete(id);
      return null;
    }

    entry.updatedAt = Date.now();
    const content = entry.files.get(cleanPath);
    if (content === undefined) return null;
    return { content, path: cleanPath };
  }

  listFiles(rawId: string): string[] | null {
    const id = sanitizeWorkspaceId(rawId);
    if (!id) return null;
    const entry = this.workspaces.get(id);
    if (!entry) return null;
    entry.updatedAt = Date.now();
    return Array.from(entry.files.keys()).sort();
  }

  evictExpired(now: number = Date.now()): number {
    let removed = 0;
    for (const [id, entry] of this.workspaces.entries()) {
      if (now - entry.updatedAt > this.ttlMs) {
        this.workspaces.delete(id);
        removed++;
      }
    }
    return removed;
  }

  private evictOldest(): void {
    let oldestId: string | null = null;
    let oldestTime = Infinity;
    for (const [id, entry] of this.workspaces.entries()) {
      if (entry.updatedAt < oldestTime) {
        oldestTime = entry.updatedAt;
        oldestId = id;
      }
    }
    if (oldestId) {
      this.workspaces.delete(oldestId);
    }
  }

  getStats(): { activeWorkspaces: number; totalBytes: number } {
    let totalBytes = 0;
    for (const entry of this.workspaces.values()) {
      totalBytes += entry.totalBytes;
    }
    return { activeWorkspaces: this.workspaces.size, totalBytes };
  }
}
