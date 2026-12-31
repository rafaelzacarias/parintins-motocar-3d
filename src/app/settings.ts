import type { Settings } from '../game/types';

const KEY = 'motocar-parintins-settings-v1';

export const DEFAULTS: Settings = {
  lang: /^pt/i.test(navigator.language || 'pt') ? 'pt' : 'en', quality: 'auto', master: 0.85, music: 0.6, sfx: 0.9, cameraShake: true, invertY: false, analytics: true, units: 'kmh', fov: 62, touch: 'auto', rival: 'classic', relaxed: false, saver: 'auto',
};

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage unavailable: settings last for this session only.
  }
}
