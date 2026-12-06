import React, { useState } from 'react';
import { Ban, Globe, Terminal } from 'lucide-react';
import type { ConsoleEntry, ConsoleLevel, NetworkEntry } from '../types';

interface ConsolePanelProps {
  logs: ConsoleEntry[];
  networkLogs: NetworkEntry[];
  onClearLogs: () => void;
  onClearNetwork: () => void;
  onEvalCode: (code: string) => void;
}

export const ConsolePanel: React.FC<ConsolePanelProps> = ({
  logs,
  networkLogs,
  onClearLogs,
  onClearNetwork,
  onEvalCode,
}) => {
  const [activeTab, setActiveTab] = useState<'console' | 'network'>('console');
  const [filter, setFilter] = useState<'all' | ConsoleLevel>('all');
  const [replInput, setReplInput] = useState('');

  const errorCount = logs.filter((l) => l.level === 'error').length;
  const filteredLogs = filter === 'all' ? logs : logs.filter((l) => l.level === filter);

  const submitRepl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replInput.trim();
    if (!trimmed) return;
    onEvalCode(trimmed);
    setReplInput('');
  };

  return (
    <div className="console-panel">
      <div className="console-toolbar">
        <div className="console-tabs">
          <button
            type="button"
            className={`console-tab ${activeTab === 'console' ? 'active' : ''}`}
            onClick={() => setActiveTab('console')}
          >
            <Terminal size={13} />
            <span>Console</span>
            <span className="badge">{logs.length}</span>
            {errorCount > 0 && <span className="badge badge-error">{errorCount}</span>}
          </button>
          <button
            type="button"
            className={`console-tab ${activeTab === 'network' ? 'active' : ''}`}
            onClick={() => setActiveTab('network')}
          >
            <Globe size={13} />
            <span>Fetch / Network</span>
            <span className="badge">{networkLogs.length}</span>
          </button>
        </div>

        <div className="console-controls">
          {activeTab === 'console' && (
            <select
              className="console-filter"
              value={filter}
              onChange={(e) => setFilter(e.target.value as 'all' | ConsoleLevel)}
              aria-label="Filter console logs"
            >
              <option value="all">All levels</option>
              <option value="log">Logs</option>
              <option value="info">Info</option>
              <option value="warn">Warnings</option>
              <option value="error">Errors</option>
            </select>
          )}
          <button
            type="button"
            className="btn-ghost-xs"
            onClick={activeTab === 'console' ? onClearLogs : onClearNetwork}
            title="Clear"
          >
            <Ban size={12} /> Clear
          </button>
        </div>
      </div>

      {activeTab === 'console' ? (
        <>
          <div className="console-output">
            {filteredLogs.length === 0 ? (
              <div className="console-empty">
                Console output, uncaught errors, and async promise rejections appear here.
              </div>
            ) : (
              filteredLogs.map((entry) => (
                <div key={entry.id} className={`console-line level-${entry.level}`}>
                  <span className="console-time">
                    {new Date(entry.timestamp).toLocaleTimeString([], {
                      hour12: false,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                  <span className="console-level-tag">{entry.level.toUpperCase()}</span>
                  <span className="console-msg">
                    {entry.args.map((arg, idx) => (
                      <span key={idx} className={`arg-kind-${arg.kind}`}>
                        {idx > 0 ? ' ' : ''}
                        {arg.text}
                      </span>
                    ))}
                  </span>
                </div>
              ))
            )}
          </div>

          <form className="console-repl" onSubmit={submitRepl}>
            <span className="repl-prompt">&gt;</span>
            <input
              type="text"
              placeholder="Evaluate JS in preview (e.g. document.title or await fetch(...))"
              value={replInput}
              onChange={(e) => setReplInput(e.target.value)}
            />
          </form>
        </>
      ) : (
        <div className="network-output">
          {networkLogs.length === 0 ? (
            <div className="console-empty">
              fetch() and XMLHttpRequest calls from your code will appear here with status and timing.
            </div>
          ) : (
            <table className="network-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Status</th>
                  <th>URL</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {networkLogs.map((req) => (
                  <tr key={`${req.id}-${req.timestamp}`}>
                    <td>
                      <span className="method-pill">{req.method}</span>
                    </td>
                    <td>
                      {req.phase === 'start' && <span className="status-pending">pending...</span>}
                      {req.phase === 'end' && (
                        <span className={req.ok ? 'status-ok' : 'status-bad'}>{req.status}</span>
                      )}
                      {req.phase === 'error' && (
                        <span className="status-bad" title={req.error}>
                          ERR
                        </span>
                      )}
                    </td>
                    <td className="network-url" title={req.url}>
                      {req.url}
                      {req.error ? <span className="network-err-text"> — {req.error}</span> : null}
                    </td>
                    <td>{req.durationMs !== undefined ? `${req.durationMs} ms` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
