/** Two-language text. Game data carries both; the UI resolves at display time. */
export interface Txt {
  pt: string;
  en: string;
}
export type Lang = 'pt' | 'en';

let current: Lang = typeof navigator !== 'undefined' && !/^pt/i.test(navigator.language || 'pt') ? 'en' : 'pt';
export const getLang = () => current;
export const setLang = (l: Lang) => void (current = l);
/** Resolves a text and fills {placeholders}. */
export function tr(t: Txt | string, vars?: Record<string, string | number>): string {
  let s = typeof t === 'string' ? t : t[current];
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, String(vars[k]));
  return s;
}
