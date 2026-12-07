import React, { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { Compartment, EditorState } from '@codemirror/state';
import { acceptCompletion, ifNotIn } from '@codemirror/autocomplete';
import { indentWithTab } from '@codemirror/commands';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript, javascriptLanguage, scopeCompletionSource } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { oneDark } from '@codemirror/theme-one-dark';
import { X } from 'lucide-react';
import { jsWebCompletionSource } from '../utils/jsCompletions';

interface CodeEditorProps {
  openTabs: string[];
  activeFile: string | null;
  content: string;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onChange: (value: string) => void;
  onRunShortcut: () => void;
}

function getLanguageExtension(filePath: string | null) {
  const ext = filePath?.split('.').pop()?.toLowerCase() || '';
  if (ext === 'html' || ext === 'htm') return html();
  if (ext === 'css') return css();
  if (ext === 'js' || ext === 'mjs' || ext === 'jsx') return javascript({ jsx: true });
  if (ext === 'json') return json();
  return [];
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  openTabs,
  activeFile,
  content,
  onSelectTab,
  onCloseTab,
  onChange,
  onRunShortcut,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartmentRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);
  const activeFileRef = useRef(activeFile);

  onChangeRef.current = onChange;
  onRunRef.current = onRunShortcut;
  activeFileRef.current = activeFile;

  useEffect(() => {
    if (!hostRef.current) return;

    const state = EditorState.create({
      doc: content,
      extensions: [
        basicSetup,
        oneDark,
        javascriptLanguage.data.of({
          autocomplete: ifNotIn(
            ['LineComment', 'BlockComment', 'String', 'TemplateString'],
            scopeCompletionSource(window)
          ),
        }),
        javascriptLanguage.data.of({
          autocomplete: ifNotIn(
            ['LineComment', 'BlockComment', 'String', 'TemplateString'],
            jsWebCompletionSource
          ),
        }),
        langCompartmentRef.current.of(getLanguageExtension(activeFile)),
        keymap.of([
          { key: 'Tab', run: acceptCompletion },
          indentWithTab,
          {
            key: 'Mod-Enter',
            run: () => {
              onRunRef.current();
              return true;
            },
          },
          {
            key: 'Mod-s',
            run: () => {
              onRunRef.current();
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorView.theme({
          '&': { height: '100%', fontSize: '13.5px' },
          '.cm-scroller': {
            overflow: 'auto',
            fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
          },
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // Update language extension when active file changes
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartmentRef.current.reconfigure(getLanguageExtension(activeFile)),
    });
  }, [activeFile]);

  // Sync external document change (e.g., switching tabs or resetting template)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== content) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: content },
      });
    }
  }, [content, activeFile]);

  return (
    <section className="editor-panel">
      <div className="tabs-bar">
        {openTabs.map((tabPath) => {
          const isActive = tabPath === activeFile;
          const fileName = tabPath.split('/').pop() || tabPath;
          return (
            <div
              key={tabPath}
              className={`editor-tab ${isActive ? 'active' : ''}`}
              title={tabPath}
              onClick={() => onSelectTab(tabPath)}
            >
              <span className="tab-name">{fileName}</span>
              <span className="tab-path">{tabPath.includes('/') ? tabPath : ''}</span>
              <button
                type="button"
                className="tab-close"
                aria-label={`Close ${tabPath}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tabPath);
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}
      </div>

      {activeFile ? (
        <div className="codemirror-host" ref={hostRef} />
      ) : (
        <div className="empty-editor">
          <p>Select or create a file from the left panel to start coding.</p>
        </div>
      )}
    </section>
  );
};
