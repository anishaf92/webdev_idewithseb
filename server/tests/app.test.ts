import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { sanitizeFilePath, sanitizeWorkspaceId, WorkspaceStore } from '../src/workspaceStore.js';

let server: http.Server;
let baseUrl: string;
let store: WorkspaceStore;

before(async () => {
  store = new WorkspaceStore(60_000);
  const created = createApp({ store });
  server = created.app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('Path & ID Sanitization', () => {
  it('accepts valid workspace IDs and relative paths', () => {
    assert.equal(sanitizeWorkspaceId('ws-student_01'), 'ws-student_01');
    assert.equal(sanitizeFilePath('css/styles.css'), 'css/styles.css');
    assert.equal(sanitizeFilePath('/js/app.js'), 'js/app.js');
    assert.equal(sanitizeFilePath('data\\sample.json'), 'data/sample.json');
  });

  it('rejects path traversal and unsafe workspace IDs', () => {
    assert.equal(sanitizeWorkspaceId('../bad'), null);
    assert.equal(sanitizeWorkspaceId('ab'), null);
    assert.equal(sanitizeFilePath('../secret.txt'), null);
    assert.equal(sanitizeFilePath('js/../../etc/passwd'), null);
    assert.equal(sanitizeFilePath('bad\0file.js'), null);
    assert.equal(sanitizeFilePath('folder/./file.js'), null);
  });
});

describe('Workspace Sync & Sandboxed Preview', () => {
  it('syncs nested folders and serves HTML with console hook + CORS', async () => {
    const syncRes = await fetch(`${baseUrl}/api/workspace/student-alpha`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        files: {
          'index.html': '<!doctype html><html><head><link rel="stylesheet" href="css/app.css"></head><body><h1>Hi</h1><script src="js/main.js"></script><script src="https://cdn.example.com/lib.js"></script></body></html>',
          'css/app.css': 'body { color: red; }',
          'js/main.js': 'export const ok = true;',
          'data/info.json': '{"ok":true}',
        },
      }),
    });
    assert.equal(syncRes.status, 200);
    const syncData = (await syncRes.json()) as { ok: boolean; fileCount: number };
    assert.equal(syncData.ok, true);
    assert.equal(syncData.fileCount, 4);

    const htmlRes = await fetch(`${baseUrl}/preview/student-alpha/index.html`);
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get('access-control-allow-origin'), '*');
    const htmlText = await htmlRes.text();
    assert.match(htmlText, /data-sandbox-hook="true"/);
    assert.match(htmlText, /unhandledrejection/);
    assert.match(htmlText, /<script src="js\/main\.js" crossorigin="anonymous">/);
    assert.match(htmlText, /<script src="https:\/\/cdn\.example\.com\/lib\.js">/);

    const cssRes = await fetch(`${baseUrl}/preview/student-alpha/css/app.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type') || '', /text\/css/);
    assert.equal(await cssRes.text(), 'body { color: red; }');

    const jsRes = await fetch(`${baseUrl}/preview/student-alpha/js/main.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /javascript/);
    assert.equal(await jsRes.text(), 'export const ok = true;');

    const jsonRes = await fetch(`${baseUrl}/preview/student-alpha/data/info.json`);
    assert.equal(jsonRes.status, 200);
    assert.match(jsonRes.headers.get('content-type') || '', /application\/json/);
    assert.equal(await jsonRes.text(), '{"ok":true}');
  });

  it('rejects invalid file paths on sync', async () => {
    const res = await fetch(`${baseUrl}/api/workspace/student-beta`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        files: { '../../evil.txt': 'nope' },
      }),
    });
    assert.equal(res.status, 400);
  });

  it('evicts expired workspaces', () => {
    const localStore = new WorkspaceStore(100);
    localStore.syncWorkspace('ws-old-1', { 'index.html': '<h1>Old</h1>' });
    const removed = localStore.evictExpired(Date.now() + 200);
    assert.equal(removed, 1);
    assert.equal(localStore.hasWorkspace('ws-old-1'), false);
  });
});

describe('API Proxy SSRF Protection', () => {
  it('blocks localhost and private IP addresses', async () => {
    const blockedUrls = [
      'http://127.0.0.1:3000/api/health',
      'http://localhost:3000/api/health',
      'http://192.168.1.1/status',
      'http://169.254.169.254/latest/meta-data/',
      'file:///etc/passwd',
    ];
    for (const target of blockedUrls) {
      const res = await fetch(`${baseUrl}/api/proxy?url=${encodeURIComponent(target)}`);
      assert.ok(res.status === 400 || res.status === 403, `Expected block for ${target}, got ${res.status}`);
    }
  });
});

describe('SEB Config Generator', () => {
  it('generates valid XML plist with URL filter rules and hashed quit password', async () => {
    const res = await fetch(`${baseUrl}/api/seb/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startURL: 'http://192.168.1.50:3000/?kiosk=1',
        allowedDomains: ['jsonplaceholder.typicode.com'],
        enableURLFilter: true,
        kioskMode: true,
        quitPassword: 'secret',
      }),
    });
    assert.equal(res.status, 200);
    const xml = await res.text();
    assert.match(xml, /<key>startURL<\/key>\s*<string>http:\/\/192\.168\.1\.50:3000\/\?kiosk=1<\/string>/);
    assert.match(xml, /https:\/\/jsonplaceholder\.typicode\.com\/\*/);
    assert.match(xml, /<key>allowDeveloperTools<\/key>\s*<false\/>/);
    assert.match(xml, /<key>allowQuit<\/key>\s*<true\/>/);
    assert.match(xml, /<key>showTaskBar<\/key>\s*<true\/>/);
    assert.match(xml, /<key>ignoreExitKeys<\/key>\s*<false\/>/);
    assert.match(xml, /2BB80D537B1DA3E38BD30361AA855686BDE0EACD7162FEF6A25FE97BF527A25B/);
  });
});
