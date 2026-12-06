import compression from 'compression';
import express, { type Express, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import mime from 'mime-types';
import { injectPreviewHook } from './previewHook.js';
import { handleApiProxy } from './proxy.js';
import { generateSebConfigXml } from './sebGenerator.js';
import {
  sanitizeFilePath,
  sanitizeWorkspaceId,
  WorkspaceStore,
} from './workspaceStore.js';

export interface AppOptions {
  store?: WorkspaceStore;
  clientDistDir?: string;
}

export function createApp(options: AppOptions = {}): { app: Express; store: WorkspaceStore } {
  const app = express();
  const store = options.store ?? new WorkspaceStore();

  app.disable('x-powered-by');
  app.use(compression());
  app.use(express.json({ limit: '2.5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const stats = store.getStats();
    res.json({
      ok: true,
      activeWorkspaces: stats.activeWorkspaces,
      totalBytes: stats.totalBytes,
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  app.put('/api/workspace/:workspaceId', (req: Request, res: Response) => {
    const workspaceId = String(req.params.workspaceId || '');
    const files = req.body?.files;
    const result = store.syncWorkspace(workspaceId, files);
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.get('/api/workspace/:workspaceId/files', (req: Request, res: Response) => {
    const workspaceId = String(req.params.workspaceId || '');
    const files = store.listFiles(workspaceId);
    if (!files) {
      res.status(404).json({ ok: false, error: 'Workspace not found' });
      return;
    }
    res.json({ ok: true, files });
  });

  app.options('/api/proxy', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.status(204).end();
  });

  app.all('/api/proxy', (req: Request, res: Response) => {
    void handleApiProxy(req, res);
  });

  app.post('/api/seb/config', (req: Request, res: Response) => {
    const startURL = typeof req.body?.startURL === 'string' ? req.body.startURL.trim() : '';
    if (!startURL) {
      res.status(400).json({ ok: false, error: 'startURL is required' });
      return;
    }
    try {
      const parsed = new URL(startURL);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        res.status(400).json({ ok: false, error: 'startURL must use http or https' });
        return;
      }
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid startURL' });
      return;
    }

    const allowedDomains = Array.isArray(req.body?.allowedDomains)
      ? req.body.allowedDomains.filter((d: unknown): d is string => typeof d === 'string')
      : [];

    const xml = generateSebConfigXml({
      startURL,
      allowedDomains,
      enableURLFilter: req.body?.enableURLFilter !== false,
      allowDeveloperTools: req.body?.allowDeveloperTools === true,
      allowQuit: req.body?.allowQuit !== false,
      quitPassword: typeof req.body?.quitPassword === 'string' ? req.body.quitPassword : '',
      kioskMode: req.body?.kioskMode !== false,
    });

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="webdev-sandbox.seb"');
    res.send(xml);
  });

  // CORS preflight for opaque sandboxed iframe preview
  app.use('/preview', (req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/preview/:workspaceId', (req: Request, res: Response) => {
    const cleanId = sanitizeWorkspaceId(String(req.params.workspaceId || ''));
    if (!cleanId) {
      res.status(400).send('Invalid workspace ID');
      return;
    }
    res.redirect(302, `/preview/${encodeURIComponent(cleanId)}/index.html`);
  });

  app.get('/preview/:workspaceId/*filepath', (req: Request, res: Response) => {
    const cleanId = sanitizeWorkspaceId(String(req.params.workspaceId || ''));
    if (!cleanId) {
      res.status(400).send('Invalid workspace ID');
      return;
    }

    const rawSegments = req.params.filepath;
    const rawFilePath = Array.isArray(rawSegments)
      ? rawSegments.join('/')
      : String(rawSegments || '');
    const targetPath = !rawFilePath || rawFilePath.endsWith('/')
      ? `${rawFilePath}index.html`
      : rawFilePath;

    const cleanPath = sanitizeFilePath(targetPath);
    if (!cleanPath) {
      res.status(400).send('Invalid file path');
      return;
    }

    if (!store.hasWorkspace(cleanId)) {
      res
        .status(404)
        .type('text/html; charset=utf-8')
        .send(
          '<!doctype html><html><body style="font-family:sans-serif;padding:24px;color:#334155;"><h3>Preview not synced</h3><p>Click <strong>Run</strong> in the editor to build and preview your workspace.</p></body></html>'
        );
      return;
    }

    const file = store.getFile(cleanId, cleanPath);
    if (!file) {
      res
        .status(404)
        .type('text/plain; charset=utf-8')
        .send(`File not found in workspace: ${cleanPath}`);
      return;
    }

    const ext = path.posix.extname(cleanPath).toLowerCase();
    if (ext === '.html' || ext === '.htm') {
      res.type('text/html; charset=utf-8');
      res.send(injectPreviewHook(file.content, cleanId));
      return;
    }

    const mimeType = mime.lookup(cleanPath);
    const detected = (mimeType ? mime.contentType(mimeType) : false) || 'text/plain; charset=utf-8';
    res.type(detected);
    res.send(file.content);
  });

  const clientDistDir = options.clientDistDir;
  if (clientDistDir && fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir, { index: 'index.html' }));
    app.get('*rest', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/preview/')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  return { app, store };
}
