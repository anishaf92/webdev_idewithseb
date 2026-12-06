import type { Request, Response } from 'express';
import net from 'node:net';

const MAX_PROXY_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
const PROXY_TIMEOUT_MS = 10_000;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower === '0.0.0.0' ||
    lower === '[::1]' ||
    lower === '::1'
  ) {
    return true;
  }

  const stripped = lower.replace(/^\[|\]$/g, '');
  const ipVersion = net.isIP(stripped);
  if (ipVersion === 4) {
    const parts = stripped.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  } else if (ipVersion === 6) {
    if (stripped === '::1' || stripped === '::') return true;
    if (stripped.startsWith('fe80:') || stripped.startsWith('fc') || stripped.startsWith('fd')) {
      return true;
    }
  }
  return false;
}

export function getAllowedApiDomains(): string[] {
  const raw = process.env.ALLOWED_API_DOMAINS || '';
  return raw
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Optional CORS-friendly API proxy for external public APIs.
 * Blocks private/loopback addresses to prevent SSRF.
 */
export async function handleApiProxy(req: Request, res: Response): Promise<void> {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Missing ?url= query parameter' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.status(400).json({ error: 'Invalid target URL' });
    return;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    res.status(400).json({ error: 'Only http and https URLs are allowed' });
    return;
  }

  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    res.status(403).json({ error: 'Proxy access to private or loopback hosts is blocked' });
    return;
  }

  const allowlist = getAllowedApiDomains();
  if (allowlist.length > 0) {
    const host = parsed.hostname.toLowerCase();
    const matched = allowlist.some((d) => host === d || host.endsWith(`.${d}`));
    if (!matched) {
      res.status(403).json({ error: `Domain not in ALLOWED_API_DOMAINS: ${host}` });
      return;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);

  try {
    const method = req.method.toUpperCase();
    const forwardHeaders: Record<string, string> = {};
    if (typeof req.headers['accept'] === 'string') {
      forwardHeaders['accept'] = req.headers['accept'];
    }
    if (typeof req.headers['content-type'] === 'string') {
      forwardHeaders['content-type'] = req.headers['content-type'];
    }

    const hasBody = method !== 'GET' && method !== 'HEAD';
    const body = hasBody && req.body !== undefined
      ? (typeof req.body === 'string' ? req.body : JSON.stringify(req.body))
      : undefined;

    const upstream = await fetch(parsed.toString(), {
      method,
      headers: forwardHeaders,
      body,
      signal: controller.signal,
    });

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.byteLength > MAX_PROXY_BODY_BYTES) {
      res.status(502).json({ error: 'Upstream response too large' });
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    const contentType = upstream.headers.get('content-type');
    if (contentType) {
      res.setHeader('Content-Type', contentType);
    }
    res.status(upstream.status).send(buf);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream request failed';
    res.status(502).json({ error: message });
  } finally {
    clearTimeout(timer);
  }
}
