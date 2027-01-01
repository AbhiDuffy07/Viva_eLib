import { useState } from 'react';

const KEY = 'viva-reader';
export const SIZES = [15, 17, 19, 21, 24, 28];
export const THEMES = { paper: 'Paper', sepia: 'Sepia', night: 'Night' };
export const FONTS = { literata: 'Literata', clear: 'Atkinson', slab: 'Zilla Slab' };
export const SPACING = { tight: 1.4, normal: 1.6, loose: 1.85 };
const DEFAULTS = { theme: 'paper', font: 'literata', size: 19, spacing: 'normal', rate: 1, voice: '' };

export function useReaderSettings() {
  const [settings, setSettings] = useState(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
    } catch {
      return DEFAULTS;
    }
  });
  function change(part) {
    const next = { ...settings, ...part };
    setSettings(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // The choice still works until the page is closed.
    }
  }
  return [settings, change];
}
