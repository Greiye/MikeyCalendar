export type Theme = 'system' | 'light' | 'dark' | 'study';

export const THEMES: Array<{ id: Theme; name: string; desc: string }> = [
  { id: 'system', name: 'Default', desc: 'Clean look that follows your device’s light or dark setting' },
  { id: 'light', name: 'Light', desc: 'Default look, always light' },
  { id: 'dark', name: 'Dark', desc: 'Default look, always dark' },
  { id: 'study', name: 'Study notebook', desc: 'Matches your study app: kraft-paper sidebar, ruled notebook paper, sticky notes' },
];

const KEY = 'theme';
const FONTS_ID = 'study-fonts';
const FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&family=Permanent+Marker&family=Courier+Prime:wght@400;700&family=Patrick+Hand&display=swap';

export function loadTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY) as Theme | null;
    return t && THEMES.some((x) => x.id === t) ? t : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
  if (t === 'study' && !document.getElementById(FONTS_ID)) {
    const link = document.createElement('link');
    link.id = FONTS_ID;
    link.rel = 'stylesheet';
    link.href = FONTS_URL;
    document.head.appendChild(link);
  }
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* ignore */
  }
}
