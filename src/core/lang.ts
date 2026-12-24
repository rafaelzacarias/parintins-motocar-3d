/** Two-language text. Game data carries both; the UI resolves at display time. */
export interface Txt {
  pt: string;
  en: string;
}
export type Lang = 'pt' | 'en';
export type Sex = 'm' | 'f';

let current: Lang = typeof navigator !== 'undefined' && !/^pt/i.test(navigator.language || 'pt') ? 'en' : 'pt';
export const getLang = () => current;
export const setLang = (l: Lang) => void (current = l);

/** Whom the game talks to, and about: the player's character. */
let driver: Sex = 'm';
export const setSex = (s: Sex) => void (driver = s);

/**
 * Resolves a text and fills {placeholders}. Words that depend on who is driving carry both forms, {his|hers}:
 * "Bora, man{o|a}!", "{Rei|Rainha} da Rampa". `sex` picks the form for somebody other than the current driver.
 */
export function tr(t: Txt | string, vars?: Record<string, string | number>, sex: Sex = driver): string {
  let s = typeof t === 'string' ? t : t[current];
  if (s.includes('|')) s = s.replace(/\{([^{}|]*)\|([^{}|]*)\}/g, sex === 'f' ? '$2' : '$1');
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, String(vars[k]));
  return s;
}
