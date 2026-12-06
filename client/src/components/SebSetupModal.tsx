import React, { useState } from 'react';
import { Download, ShieldCheck, X } from 'lucide-react';

interface SebSetupModalProps {
  onClose: () => void;
}

export const SebSetupModal: React.FC<SebSetupModalProps> = ({ onClose }) => {
  const defaultOrigin =
    typeof window !== 'undefined' ? `${window.location.origin}/?kiosk=1` : 'http://localhost:3000/?kiosk=1';

  const [startURL, setStartURL] = useState(defaultOrigin);
  const [allowedDomainsText, setAllowedDomainsText] = useState(
    'jsonplaceholder.typicode.com\npokeapi.co\napi.github.com'
  );
  const [enableURLFilter, setEnableURLFilter] = useState(true);
  const [kioskMode, setKioskMode] = useState(true);
  const [allowQuit, setAllowQuit] = useState(true);
  const [quitPassword, setQuitPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDownloading(true);
    try {
      const allowedDomains = allowedDomainsText
        .split(/[\n,]+/)
        .map((d) => d.trim())
        .filter(Boolean);

      const res = await fetch('/api/seb/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startURL,
          allowedDomains,
          enableURLFilter,
          allowDeveloperTools: false,
          allowQuit,
          quitPassword,
          kioskMode,
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'webdev-sandbox.seb';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate .seb file');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <ShieldCheck size={18} />
            <span>Safe Exam Browser (SEB) Configuration</span>
          </div>
          <button type="button" className="btn-ghost-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleDownload} className="seb-form">
          <p className="seb-hint">
            Generate a ready-to-use <code>.seb</code> file for your 55 students. Using{' '}
            <code>?kiosk=1</code> hides this SEB setup button from students. When{' '}
            <strong>Allow quitting SEB</strong> is enabled, exit SEB using{' '}
            <code>Ctrl + Q</code> or the Quit icon in the bottom-right SEB taskbar.
          </p>

          <label className="field-label">
            <span>Server Start URL (reachable by all 55 students, e.g. LAN IP)</span>
            <input
              type="url"
              required
              value={startURL}
              onChange={(e) => setStartURL(e.target.value)}
              placeholder="http://192.168.1.50:3000/?kiosk=1"
            />
          </label>

          <label className="field-label">
            <span>Allowed External API Domains (one per line or comma-separated)</span>
            <textarea
              rows={3}
              value={allowedDomainsText}
              onChange={(e) => setAllowedDomainsText(e.target.value)}
              placeholder="jsonplaceholder.typicode.com"
            />
          </label>

          <div className="checkbox-grid">
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={kioskMode}
                onChange={(e) => setKioskMode(e.target.checked)}
              />
              <span>Kiosk mode (fullscreen, block app switching)</span>
            </label>
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={enableURLFilter}
                onChange={(e) => setEnableURLFilter(e.target.checked)}
              />
              <span>Enable URL Filter (allow server + listed APIs only)</span>
            </label>
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={allowQuit}
                onChange={(e) => setAllowQuit(e.target.checked)}
              />
              <span>Allow quitting SEB</span>
            </label>
          </div>

          <label className="field-label">
            <span>Quit Password (optional — leave blank for no password)</span>
            <input
              type="password"
              value={quitPassword}
              onChange={(e) => setQuitPassword(e.target.value)}
              placeholder="Instructor password to exit SEB"
            />
          </label>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Close
            </button>
            <button type="submit" className="btn-primary" disabled={downloading}>
              <Download size={14} />
              <span>{downloading ? 'Generating...' : 'Download webdev-sandbox.seb'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
