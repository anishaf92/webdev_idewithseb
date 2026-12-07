/**
 * Generates the runtime instrumentation script injected into HTML previews.
 * Captures console methods, runtime errors, unhandled promise rejections,
 * fetch/XHR activity, and supports REPL evaluation from the parent IDE.
 */
export function buildPreviewHookScript(workspaceId: string): string {
  const safeId = JSON.stringify(workspaceId);
  return `<script data-sandbox-hook="true">
(function () {
  var WORKSPACE_ID = ${safeId};
  var SOURCE = 'webdev-sandbox-preview';
  var IDE_SOURCE = 'webdev-sandbox-ide';

  function send(type, payload) {
    try {
      window.parent.postMessage({
        source: SOURCE,
        workspaceId: WORKSPACE_ID,
        type: type,
        payload: payload,
        timestamp: Date.now()
      }, '*');
    } catch (_) {}
  }

  function cleanLocation(text) {
    if (!text) return '';
    return String(text)
      .replace(/https?:\/\/[^/\s)]+\/preview\/[^/\s)]+\//g, '')
      .replace(/\?t=\d+/g, '');
  }

  function formatError(err, fallbackMsg, fallbackLoc) {
    if (err && typeof err === 'object' && (err instanceof Error || (typeof err.message === 'string' && typeof err.stack === 'string'))) {
      var header = (err.name || 'Error') + (err.message ? ': ' + err.message : '');
      var stack = err.stack ? cleanLocation(err.stack) : '';
      if (stack && stack.indexOf(header) === 0) {
        return stack;
      }
      return stack ? header + '\\n' + stack : header + (fallbackLoc ? ' (' + fallbackLoc + ')' : '');
    }
    if (err !== undefined && err !== null) {
      return 'Uncaught ' + formatArg(err, 0, []).text + (fallbackLoc ? ' (' + fallbackLoc + ')' : '');
    }
    return (fallbackMsg || 'Uncaught Error') + (fallbackLoc ? ' (' + fallbackLoc + ')' : '');
  }

  function formatArg(val, depth, seen) {
    if (depth === void 0) depth = 0;
    if (seen === void 0) seen = [];
    if (val === null) return { kind: 'null', text: 'null' };
    if (val === undefined) return { kind: 'undefined', text: 'undefined' };
    var t = typeof val;
    if (t === 'string') return { kind: 'string', text: val };
    if (t === 'number' || t === 'boolean' || t === 'bigint') return { kind: t, text: String(val) };
    if (t === 'symbol') return { kind: 'symbol', text: val.toString() };
    if (t === 'function') return { kind: 'function', text: '[Function: ' + (val.name || 'anonymous') + ']' };
    if (val instanceof Error || (val && typeof val === 'object' && typeof val.message === 'string' && typeof val.stack === 'string')) {
      return { kind: 'error', text: formatError(val, val.message, '') };
    }
    if (typeof Element !== 'undefined' && val instanceof Element) {
      var idPart = val.id ? '#' + val.id : '';
      var clsPart = typeof val.className === 'string' && val.className.trim()
        ? '.' + val.className.trim().split(/\\s+/).join('.')
        : '';
      return { kind: 'dom', text: '<' + val.tagName.toLowerCase() + idPart + clsPart + '>' };
    }
    if (depth >= 4) return { kind: 'object', text: Array.isArray(val) ? '[Array(' + val.length + ')]' : '[Object]' };
    if (seen.indexOf(val) !== -1) return { kind: 'circular', text: '[Circular]' };
    seen = seen.concat([val]);

    try {
      if (val instanceof Date) return { kind: 'date', text: val.toISOString() };
      if (val instanceof RegExp) return { kind: 'regexp', text: val.toString() };
      if (val instanceof Promise) return { kind: 'promise', text: 'Promise { <pending> }' };
      if (Array.isArray(val)) {
        var items = val.slice(0, 50).map(function (item) { return formatArg(item, depth + 1, seen).text; });
        if (val.length > 50) items.push('... ' + (val.length - 50) + ' more');
        return { kind: 'array', text: '[' + items.join(', ') + ']', raw: safeClone(val, 0) };
      }
      var keys = Object.keys(val);
      var parts = keys.slice(0, 40).map(function (k) {
        return k + ': ' + formatArg(val[k], depth + 1, seen).text;
      });
      if (keys.length > 40) parts.push('... ' + (keys.length - 40) + ' more');
      return { kind: 'object', text: '{ ' + parts.join(', ') + ' }', raw: safeClone(val, 0) };
    } catch (e) {
      return { kind: 'object', text: String(val) };
    }
  }

  function safeClone(val, depth) {
    if (depth > 3 || val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) return val.slice(0, 50).map(function (v) { return safeClone(v, depth + 1); });
    var out = {};
    var keys = Object.keys(val).slice(0, 30);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      try { out[k] = safeClone(val[k], depth + 1); } catch (_) { out[k] = '[Unreadable]'; }
    }
    return out;
  }

  var origConsole = {};
  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
    origConsole[level] = console[level] ? console[level].bind(console) : function () {};
    console[level] = function () {
      var args = Array.prototype.slice.call(arguments);
      send('console', {
        level: level,
        args: args.map(function (a) { return formatArg(a, 0, []); })
      });
      return origConsole[level].apply(console, args);
    };
  });

  var origTable = console.table ? console.table.bind(console) : null;
  console.table = function (data) {
    send('console', {
      level: 'table',
      args: [formatArg(data, 0, [])]
    });
    if (origTable) return origTable.apply(console, arguments);
  };

  var origClear = console.clear ? console.clear.bind(console) : null;
  console.clear = function () {
    send('clear', {});
    if (origClear) return origClear.apply(console, arguments);
  };

  window.addEventListener('error', function (event) {
    if (event.target && event.target !== window && (event.target.src || event.target.href)) {
      var url = cleanLocation(event.target.src || event.target.href);
      send('console', {
        level: 'error',
        args: [{ kind: 'error', text: 'Failed to load resource: ' + url }]
      });
      return;
    }
    var cleanFile = event.filename ? cleanLocation(event.filename) : '';
    var loc = cleanFile ? cleanFile + ':' + event.lineno + ':' + event.colno : '';
    var msg = formatError(event.error, event.message || 'Uncaught Error', loc);
    send('console', {
      level: 'error',
      args: [{ kind: 'error', text: msg }]
    });
  }, true);

  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    var msg = (reason instanceof Error || (reason && typeof reason === 'object' && typeof reason.message === 'string'))
      ? 'Unhandled Promise Rejection: ' + formatError(reason, reason.message, '')
      : 'Unhandled Promise Rejection: ' + formatArg(reason, 0, []).text;
    send('console', {
      level: 'error',
      args: [{ kind: 'error', text: msg }]
    });
  });

  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch.bind(window);
    var reqCounter = 0;
    window.fetch = function (input, init) {
      var id = ++reqCounter;
      var url = typeof input === 'string' ? input : (input && input.url ? input.url : String(input));
      var method = (init && init.method) || (typeof input !== 'string' && input && input.method) || 'GET';
      method = String(method).toUpperCase();
      var start = performance.now();
      send('network', { id: id, kind: 'fetch', phase: 'start', method: method, url: url });
      return origFetch(input, init).then(function (res) {
        send('network', {
          id: id,
          kind: 'fetch',
          phase: 'end',
          method: method,
          url: url,
          status: res.status,
          ok: res.ok,
          durationMs: Math.round(performance.now() - start)
        });
        if (!res.ok) {
          send('console', {
            level: 'warn',
            args: [{ kind: 'error', text: 'Fetch HTTP ' + res.status + ' (' + (res.statusText || 'Error') + '): ' + method + ' ' + cleanLocation(url) }]
          });
        }
        return res;
      }, function (err) {
        var errMsg = err && err.message ? err.message : String(err);
        send('network', {
          id: id,
          kind: 'fetch',
          phase: 'error',
          method: method,
          url: url,
          error: errMsg,
          durationMs: Math.round(performance.now() - start)
        });
        throw err;
      });
    };
  }

  if (typeof window.XMLHttpRequest === 'function') {
    var OrigXHR = window.XMLHttpRequest;
    var xhrCounter = 0;
    var origOpen = OrigXHR.prototype.open;
    var origSend = OrigXHR.prototype.send;

    OrigXHR.prototype.open = function (method, url) {
      this.__sbMeta = { id: 'xhr-' + (++xhrCounter), method: String(method || 'GET').toUpperCase(), url: String(url || '') };
      return origOpen.apply(this, arguments);
    };
    OrigXHR.prototype.send = function () {
      var self = this;
      var meta = self.__sbMeta || { id: 'xhr-' + (++xhrCounter), method: 'GET', url: '' };
      var start = performance.now();
      send('network', { id: meta.id, kind: 'xhr', phase: 'start', method: meta.method, url: meta.url });
      self.addEventListener('loadend', function () {
        var duration = Math.round(performance.now() - start);
        if (self.status === 0) {
          send('network', { id: meta.id, kind: 'xhr', phase: 'error', method: meta.method, url: meta.url, error: 'Network/CORS error', durationMs: duration });
        } else {
          send('network', { id: meta.id, kind: 'xhr', phase: 'end', method: meta.method, url: meta.url, status: self.status, ok: self.status >= 200 && self.status < 400, durationMs: duration });
        }
      });
      return origSend.apply(this, arguments);
    };
  }

  window.addEventListener('message', function (event) {
    if (!event.data || event.data.source !== IDE_SOURCE) return;
    if (event.data.type === 'eval' && typeof event.data.code === 'string') {
      try {
        var result = (0, eval)(event.data.code);
        if (result && typeof result.then === 'function') {
          send('console', { level: 'info', args: [{ kind: 'promise', text: 'Promise { <pending> }' }] });
          result.then(function (resolved) {
            send('console', { level: 'log', args: [{ kind: 'info', text: '↳ Resolved:' }, formatArg(resolved, 0, [])] });
          }, function (rejected) {
            send('console', { level: 'error', args: [{ kind: 'error', text: '↳ Rejected:' }, formatArg(rejected, 0, [])] });
          });
        } else {
          send('console', { level: 'log', args: [formatArg(result, 0, [])] });
        }
      } catch (err) {
        send('console', { level: 'error', args: [formatArg(err, 0, [])] });
      }
    }
  });

  send('ready', { url: window.location.pathname });
})();
</script>`;
}

/**
 * Adds crossorigin="anonymous" to relative workspace <script src="..."> tags
 * so sandboxed opaque-origin iframes receive full error messages and line numbers
 * instead of masked "Script error." messages.
 */
function addCrossOriginToLocalScripts(html: string): string {
  return html.replace(/<script\b([^>]*?)>/gi, (fullMatch, attrs: string) => {
    if (/\bcrossorigin\b/i.test(attrs)) return fullMatch;
    const srcMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    if (!srcMatch) return fullMatch;
    const src = (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim();
    if (!src || /^(https?:|\/\/|data:|blob:)/i.test(src)) {
      return fullMatch;
    }
    return `<script${attrs} crossorigin="anonymous">`;
  });
}

/**
 * Injects the console/network hook script right after <head> (or at start of document).
 */
export function injectPreviewHook(html: string, workspaceId: string): string {
  const hook = buildPreviewHookScript(workspaceId);
  const withCorsScripts = addCrossOriginToLocalScripts(html);
  if (/<head[^>]*>/i.test(withCorsScripts)) {
    return withCorsScripts.replace(/<head([^>]*)>/i, `<head$1>\n${hook}`);
  }
  if (/<html[^>]*>/i.test(withCorsScripts)) {
    return withCorsScripts.replace(/<html([^>]*)>/i, `<html$1>\n<head>${hook}</head>`);
  }
  return `${hook}\n${withCorsScripts}`;
}
