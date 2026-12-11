import { S } from './state.js';

export function applyTheme() {
  const pref = S.settings.theme || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1416' : '#f4f6f5');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
