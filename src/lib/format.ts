import type { Lang } from './types';

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

export function formatRuntime(minutes?: number | null, lang: Lang = 'fr') {
  if (!minutes || minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  const unitH = lang === 'en' ? 'h' : lang === 'es' || lang === 'pt' || lang === 'it' ? 'h' : 'h';
  const unitM = lang === 'en' ? 'min' : 'min';
  if (!h) return `${m} ${unitM}`;
  return m ? `${h}${unitH} ${m} ${unitM}` : `${h}${unitH}`;
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

export function formatDate(iso?: string | null, lang: Lang = 'fr') {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  try {
    return new Intl.DateTimeFormat(lang === 'ht' ? 'fr' : lang, { year: 'numeric', month: 'long', day: 'numeric' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function formatScore(rating?: number | null) {
  if (rating === null || rating === undefined || Number.isNaN(Number(rating))) return '';
  const n = Number(rating);
  return n > 0 ? n.toFixed(1) : '';
}

export const LANG_NAMES: Record<string, string> = {
  fr: 'Français', ht: 'Kreyòl ayisyen', en: 'English', es: 'Español', pt: 'Português',
  de: 'Deutsch', it: 'Italiano', ar: 'العربية', ko: '한국어', ja: '日本語', zh: '中文', tr: 'Türkçe', hi: 'हिन्दी',
};

export function langName(code?: string | null) {
  if (!code) return '';
  return LANG_NAMES[code] || code.toUpperCase();
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function debounce<T extends (...args: never[]) => void>(fn: T, delay = 250) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function avatarGlyph(avatar: string) {
  const map: Record<string, string> = { gold: '✦', crown: '♛', star: '★', panda: '🐼', fox: '🦊', lion: '🦁', wolf: '🐺', owl: '🦉' };
  return map[avatar] || '✦';
}

export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
