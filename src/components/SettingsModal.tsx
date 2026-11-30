import { useEffect } from 'react';
import { THEMES, type Theme } from '../lib/theme';

interface Props {
  theme: Theme;
  onTheme: (t: Theme) => void;
  onClose: () => void;
}

export function SettingsModal({ theme, onTheme, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-label="Settings">
        <h2 className="settings-title">Settings</h2>
        <fieldset className="theme-pick">
          <legend>Appearance</legend>
          {THEMES.map((t) => (
            <label key={t.id} className={`theme-opt${theme === t.id ? ' on' : ''}`}>
              <input type="radio" name="theme" value={t.id} checked={theme === t.id} onChange={() => onTheme(t.id)} />
              <span className={`swatch sw-${t.id}`} aria-hidden="true" />
              <span className="theme-text">
                <span className="theme-name">{t.name}</span>
                <span className="theme-desc">{t.desc}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="modal-actions">
          <span className="grow" />
          <button type="button" className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
