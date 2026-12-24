import type { Lang } from '../lib/types';
import fr from './fr';
import ht from './ht';
import en from './en';
import es from './es';
import pt from './pt';
import de from './de';
import it from './it';
import ar from './ar';

export const dicts: Record<Lang, Record<string, string>> = { fr, ht, en, es, pt, de, it, ar };

export interface UILang { code: Lang; label: string; native: string; rtl?: boolean }

export const UI_LANGS: UILang[] = [
  { code: 'fr', label: 'Français', native: 'Français' },
  { code: 'ht', label: 'Créole haïtien', native: 'Kreyòl ayisyen' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'es', label: 'Español', native: 'Español' },
  { code: 'pt', label: 'Português', native: 'Português' },
  { code: 'de', label: 'Deutsch', native: 'Deutsch' },
  { code: 'it', label: 'Italiano', native: 'Italiano' },
  { code: 'ar', label: 'العربية', native: 'العربية', rtl: true },
];

export function isLang(code: unknown): code is Lang {
  return typeof code === 'string' && (UI_LANGS as { code: string }[]).some((l) => l.code === code);
}

/** Détecte la langue préférée du navigateur parmi les 8 langues de l'interface. */
export function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'fr';
  const candidates = [navigator.language, ...(navigator.languages || [])];
  for (const raw of candidates) {
    const base = String(raw || '').toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'fr';
}

export type Vars = Record<string, string | number>;

export function translate(lang: Lang, key: string, vars?: Vars) {
  const table = dicts[lang] || fr;
  let s = table[key] ?? fr[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  }
  return s;
}

export const RTL_LANGS: Lang[] = ['ar'];
