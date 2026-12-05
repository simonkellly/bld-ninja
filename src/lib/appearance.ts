import { Store } from '@tanstack/react-store';
import { isNative } from '@/lib/platform';

export type Appearance = 'system' | 'light' | 'dark';

// Shares the key used by @heroui/use-theme on the desktop layout.
const KEY = 'heroui-theme';
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function readPreference(): Appearance {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

export const AppearanceStore = new Store({ preference: readPreference() });

function apply() {
  const { preference } = AppearanceStore.state;
  const resolved = preference === 'system' ? (darkQuery.matches ? 'dark' : 'light') : preference;
  const root = document.documentElement;
  root.classList.remove('light', 'dark', 'system');
  root.classList.add(resolved);
  root.style.colorScheme = resolved;
  if (isNative) {
    import('@capacitor/status-bar')
      .then(({ StatusBar, Style }) => StatusBar.setStyle({ style: resolved === 'dark' ? Style.Dark : Style.Light }))
      .catch(() => undefined);
  }
}

let listening = false;

export function initAppearance() {
  apply();
  if (listening) return;
  listening = true;
  darkQuery.addEventListener('change', () => {
    if (AppearanceStore.state.preference === 'system') apply();
  });
}

export function setAppearance(preference: Appearance) {
  try {
    localStorage.setItem(KEY, preference);
  } catch {
    // Persistence is best effort.
  }
  AppearanceStore.setState(() => ({ preference }));
  apply();
}
