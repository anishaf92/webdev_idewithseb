import React from 'react';
import { Monitor, Play, RefreshCw, Smartphone, Tablet } from 'lucide-react';
import type { ViewportMode } from '../types';

interface PreviewPaneProps {
  previewSrc: string;
  entryPath: string;
  onEntryPathChange: (path: string) => void;
  autoRun: boolean;
  onToggleAutoRun: () => void;
  onRun: () => void;
  viewport: ViewportMode;
  onViewportChange: (vp: ViewportMode) => void;
  isSyncing: boolean;
  syncError: string | null;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
}

export const PreviewPane: React.FC<PreviewPaneProps> = ({
  previewSrc,
  entryPath,
  onEntryPathChange,
  autoRun,
  onToggleAutoRun,
  onRun,
  viewport,
  onViewportChange,
  isSyncing,
  syncError,
  iframeRef,
}) => {
  return (
    <div className="preview-pane">
      <div className="preview-toolbar">
        <button
          type="button"
          className="btn-run"
          onClick={onRun}
          title="Sync files and run preview (Ctrl+Enter)"
        >
          {isSyncing ? <RefreshCw size={14} className="spin" /> : <Play size={14} />}
          <span>Run</span>
        </button>

        <label className="autorun-toggle" title="Automatically refresh preview when you pause typing">
          <input type="checkbox" checked={autoRun} onChange={onToggleAutoRun} />
          <span>Auto</span>
        </label>

        <div className="path-bar">
          <span className="path-prefix">/</span>
          <input
            type="text"
            value={entryPath}
            onChange={(e) => onEntryPathChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onRun();
            }}
            aria-label="Preview entry HTML path"
            placeholder="index.html"
          />
        </div>

        <div className="viewport-switcher">
          <button
            type="button"
            className={viewport === 'desktop' ? 'active' : ''}
            onClick={() => onViewportChange('desktop')}
            title="Desktop (100%)"
          >
            <Monitor size={14} />
          </button>
          <button
            type="button"
            className={viewport === 'tablet' ? 'active' : ''}
            onClick={() => onViewportChange('tablet')}
            title="Tablet (768px)"
          >
            <Tablet size={14} />
          </button>
          <button
            type="button"
            className={viewport === 'mobile' ? 'active' : ''}
            onClick={() => onViewportChange('mobile')}
            title="Mobile (375px)"
          >
            <Smartphone size={14} />
          </button>
        </div>
      </div>

      {syncError && <div className="sync-error-banner">Sync error: {syncError}</div>}

      <div className="preview-stage">
        <div className={`preview-frame-wrap viewport-${viewport}`}>
          {previewSrc ? (
            <iframe
              ref={iframeRef}
              key={previewSrc}
              src={previewSrc}
              title="Sandboxed Student Output"
              sandbox="allow-scripts allow-forms allow-modals"
              className="preview-iframe"
            />
          ) : (
            <div className="preview-placeholder">Click Run to launch preview</div>
          )}
        </div>
      </div>
    </div>
  );
};
