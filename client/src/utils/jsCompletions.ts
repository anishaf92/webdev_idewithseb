import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';

const KNOWN_WINDOW_GLOBALS = new Set([
  'window',
  'document',
  'console',
  'Math',
  'JSON',
  'Object',
  'Array',
  'Promise',
  'String',
  'Number',
  'Boolean',
  'Date',
  'RegExp',
  'Map',
  'Set',
  'localStorage',
  'sessionStorage',
  'navigator',
  'location',
  'history',
  'screen',
  'URL',
  'URLSearchParams',
  'FormData',
]);

function method(label: string, detail?: string): Completion {
  return { label, type: 'method', detail };
}

function prop(label: string, detail?: string): Completion {
  return { label, type: 'property', detail };
}

const MEMBER_COMPLETIONS: Completion[] = [
  // Fetch Response & Promise
  method('json', 'Response'),
  method('text', 'Response'),
  method('blob', 'Response'),
  prop('ok', 'Response'),
  prop('status', 'Response'),
  prop('statusText', 'Response'),
  prop('headers', 'Response'),
  method('then', 'Promise'),
  method('catch', 'Promise'),
  method('finally', 'Promise'),

  // DOM Element & Document
  method('addEventListener', 'EventTarget'),
  method('removeEventListener', 'EventTarget'),
  method('querySelector', 'Element'),
  method('querySelectorAll', 'Element'),
  method('getElementById', 'Document'),
  method('getElementsByClassName', 'Document'),
  method('createElement', 'Document'),
  method('appendChild', 'Node'),
  method('append', 'Element'),
  method('prepend', 'Element'),
  method('remove', 'Element'),
  method('replaceChildren', 'Element'),
  method('setAttribute', 'Element'),
  method('getAttribute', 'Element'),
  method('removeAttribute', 'Element'),
  method('hasAttribute', 'Element'),
  method('closest', 'Element'),
  method('matches', 'Element'),
  method('focus', 'HTMLElement'),
  method('blur', 'HTMLElement'),
  method('click', 'HTMLElement'),
  method('reset', 'HTMLFormElement'),
  prop('innerHTML', 'Element'),
  prop('textContent', 'Node'),
  prop('innerText', 'HTMLElement'),
  prop('value', 'HTMLInputElement'),
  prop('checked', 'HTMLInputElement'),
  prop('disabled', 'HTMLElement'),
  prop('src', 'HTMLImageElement'),
  prop('alt', 'HTMLImageElement'),
  prop('href', 'HTMLAnchorElement'),
  prop('id', 'Element'),
  prop('className', 'Element'),
  prop('classList', 'Element'),
  prop('style', 'HTMLElement'),
  prop('dataset', 'HTMLElement'),
  prop('children', 'Element'),
  prop('parentElement', 'Node'),

  // classList
  method('add', 'classList'),
  method('toggle', 'classList'),
  method('contains', 'classList'),

  // Event
  method('preventDefault', 'Event'),
  method('stopPropagation', 'Event'),
  prop('target', 'Event'),
  prop('currentTarget', 'Event'),
  prop('key', 'KeyboardEvent'),
  prop('code', 'KeyboardEvent'),

  // Array
  method('map', 'Array'),
  method('filter', 'Array'),
  method('forEach', 'Array'),
  method('find', 'Array'),
  method('findIndex', 'Array'),
  method('some', 'Array'),
  method('every', 'Array'),
  method('reduce', 'Array'),
  method('includes', 'Array / String'),
  method('indexOf', 'Array / String'),
  method('push', 'Array'),
  method('pop', 'Array'),
  method('shift', 'Array'),
  method('unshift', 'Array'),
  method('slice', 'Array / String'),
  method('splice', 'Array'),
  method('concat', 'Array / String'),
  method('join', 'Array'),
  method('sort', 'Array'),
  method('reverse', 'Array'),
  method('flat', 'Array'),
  prop('length', 'Array / String'),

  // String & Number
  method('trim', 'String'),
  method('trimStart', 'String'),
  method('trimEnd', 'String'),
  method('split', 'String'),
  method('toLowerCase', 'String'),
  method('toUpperCase', 'String'),
  method('startsWith', 'String'),
  method('endsWith', 'String'),
  method('replace', 'String'),
  method('replaceAll', 'String'),
  method('substring', 'String'),
  method('padStart', 'String'),
  method('padEnd', 'String'),
  method('match', 'String'),
  method('toFixed', 'Number'),

  // Map / Set / Storage
  method('get', 'Map'),
  method('set', 'Map'),
  method('has', 'Map / Set'),
  method('delete', 'Map / Set'),
  method('clear', 'Map / Set / console'),
  method('getItem', 'Storage'),
  method('setItem', 'Storage'),
  method('removeItem', 'Storage'),
];

const GLOBAL_COMPLETIONS: Completion[] = [
  { label: 'fetch', type: 'function' },
  { label: 'async', type: 'keyword' },
  { label: 'await', type: 'keyword' },
  { label: 'document', type: 'variable' },
  { label: 'window', type: 'variable' },
  { label: 'console', type: 'variable' },
  { label: 'localStorage', type: 'variable' },
  { label: 'sessionStorage', type: 'variable' },
  { label: 'JSON', type: 'variable' },
  { label: 'Math', type: 'variable' },
  { label: 'Promise', type: 'class' },
  { label: 'Object', type: 'class' },
  { label: 'Array', type: 'class' },
  { label: 'setTimeout', type: 'function' },
  { label: 'setInterval', type: 'function' },
  { label: 'clearTimeout', type: 'function' },
  { label: 'clearInterval', type: 'function' },
  { label: 'parseInt', type: 'function' },
  { label: 'parseFloat', type: 'function' },
  { label: 'isNaN', type: 'function' },
  { label: 'encodeURIComponent', type: 'function' },
  { label: 'decodeURIComponent', type: 'function' },
];

export function jsWebCompletionSource(context: CompletionContext): CompletionResult | null {
  const memberMatch = context.matchBefore(/([a-zA-Z_$][\w$]*|\)|\]|\})\.[\w$]*/);
  if (memberMatch) {
    const dotIdx = memberMatch.text.lastIndexOf('.');
    const receiver = memberMatch.text.slice(0, dotIdx);
    // Let scopeCompletionSource(window) handle exact browser globals like document., Math., JSON., console.
    if (KNOWN_WINDOW_GLOBALS.has(receiver)) {
      return null;
    }
    return {
      from: memberMatch.from + dotIdx + 1,
      options: MEMBER_COMPLETIONS,
      validFor: /^[\w$]*$/,
    };
  }

  const wordMatch = context.matchBefore(/[a-zA-Z_$][\w$]*/);
  if (!wordMatch) return null;
  if (wordMatch.from === wordMatch.to && !context.explicit) return null;

  return {
    from: wordMatch.from,
    options: GLOBAL_COMPLETIONS,
    validFor: /^[\w$]*$/,
  };
}
