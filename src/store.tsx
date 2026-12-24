import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import type { Config, Lang, Preferences, Profile } from './lib/types';
import { del, get, patch, post, setToken } from './lib/api';
import { detectLang, isLang, RTL_LANGS, translate, type Vars } from './i18n';

const LANG_KEY = 'fox_ui_lang';

function loadLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (isLang(v)) return v;
  } catch { /* stockage indisponible */ }
  return detectLang();
}

export interface RegisterInput {
  name?: string;
  email: string;
  password: string;
  country?: string;
}

export interface ToastItem { id: number; message: string; kind: 'info' | 'success' | 'error' }

interface AuthResponse {
  token: string;
  account: Profile;
  profile: Profile;
  profiles: Profile[];
  preferences: Preferences | null;
}

type QueryValue = string | number | boolean | undefined | null;
type Query = Record<string, QueryValue>;

interface HttpClient {
  get<T = unknown>(path: string, query?: Query): Promise<T>;
  post<T = unknown>(path: string, body?: unknown, query?: Query): Promise<T>;
  patch<T = unknown>(path: string, body?: unknown, query?: Query): Promise<T>;
  del<T = unknown>(path: string, query?: Query): Promise<T>;
}

interface AppValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Vars) => string;
  rtl: boolean;
  config: Config | null;
  account: Profile | null;
  profile: Profile | null;
  profiles: Profile[];
  prefs: Preferences | null;
  booting: boolean;
  favorites: Set<string>;
  isFavorite: (kind: string, id: string) => boolean;
  toggleFavorite: (kind: string, id: string) => Promise<boolean>;
  refreshFavorites: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  switchProfile: (id: string) => Promise<void>;
  reloadAuth: () => Promise<void>;
  applySession: (s: AuthResponse) => void;
  savePreferences: (p: Partial<Preferences>) => Promise<Preferences | null>;
  updateProfileLocal: (p: Partial<Profile>) => void;
  toasts: ToastItem[];
  toast: (message: string, kind?: ToastItem['kind']) => void;
  http: HttpClient;
}

const AppContext = createContext<AppValue | null>(null);

export function useApp() {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp doit être utilisé dans AppProvider');
  return v;
}

function favKey(kind: string, id: string) {
  return `${kind}:${id}`;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(loadLang);
  const [config, setConfig] = useState<Config | null>(null);
  const [account, setAccount] = useState<Profile | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [booting, setBooting] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  const toastSeq = useRef(0);
  const profileRef = useRef<Profile | null>(null);
  profileRef.current = profile;

  const toast = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  const http = useMemo<HttpClient>(() => ({
    get: <T,>(path: string, query: Query = {}) => get<T>(path, { ...query, lang: langRef.current }, { lang: langRef.current }),
    post: <T,>(path: string, body?: unknown, query: Query = {}) => post<T>(path + toQuery(query), body, { lang: langRef.current }),
    patch: <T,>(path: string, body?: unknown, query: Query = {}) => patch<T>(path + toQuery(query), body, { lang: langRef.current }),
    del: <T,>(path: string, query: Query = {}) => del<T>(path, { ...query, lang: langRef.current }, { lang: langRef.current }),
  }), []);

  const t = useCallback((key: string, vars?: Vars) => translate(lang, key, vars), [lang]);
  const rtl = RTL_LANGS.includes(lang);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = rtl ? 'rtl' : 'ltr';
  }, [lang, rtl]);

  const refreshFavorites = useCallback(async () => {
    if (!profileRef.current) {
      setFavorites(new Set());
      return;
    }
    try {
      const res = await get<{ items: { kind: string; id: string }[] }>('/favorites', { lang: langRef.current }, { lang: langRef.current });
      setFavorites(new Set((res.items || []).map((c) => favKey(c.kind, c.id))));
    } catch {
      setFavorites(new Set());
    }
  }, []);

  const applySession = useCallback((s: AuthResponse) => {
    setToken(s.token);
    setAccount(s.account);
    setProfile(s.profile);
    setProfiles(s.profiles || [s.account]);
    setPrefs(s.preferences || null);
    if (s.preferences && isLang(s.preferences.language)) {
      setLangState(s.preferences.language);
      try { localStorage.setItem(LANG_KEY, s.preferences.language); } catch { /* ignore */ }
    }
    profileRef.current = s.profile;
    void refreshFavorites();
  }, [refreshFavorites]);

  const reloadAuth = useCallback(async () => {
    try {
      const res = await get<{ account: Profile; profile: Profile; profiles: Profile[]; preferences: Preferences | null }>(
        '/auth/me', { lang: langRef.current }, { lang: langRef.current },
      );
      setAccount(res.account);
      setProfile(res.profile);
      setProfiles(res.profiles || [res.account]);
      setPrefs(res.preferences || null);
      profileRef.current = res.profile;
      await refreshFavorites();
    } catch {
      setToken(null);
      setAccount(null);
      setProfile(null);
      setProfiles([]);
      setPrefs(null);
      setFavorites(new Set());
    }
  }, [refreshFavorites]);

  // Configuration localisée (catégories, genres, langues, fournisseurs) : rechargée à chaque changement de langue.
  useEffect(() => {
    let alive = true;
    get<Config>('/config', { lang }, { lang }).then((c) => { if (alive) setConfig(c); }).catch(() => {});
    return () => { alive = false; };
  }, [lang]);

  // Démarrage : session + favoris.
  useEffect(() => {
    let alive = true;
    (async () => {
      await reloadAuth();
      if (alive) setBooting(false);
    })();
    return () => { alive = false; };
  }, [reloadAuth]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    langRef.current = l;
    try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ }
    if (profileRef.current) {
      patch('/preferences', { language: l }, { lang: l }).then(() => {
        setPrefs((p) => (p ? { ...p, language: l } : p));
      }).catch(() => {});
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await post<AuthResponse>('/auth/login', { email, password }, { lang: langRef.current });
    applySession(res);
  }, [applySession]);

  const register = useCallback(async (input: RegisterInput) => {
    const res = await post<Partial<AuthResponse> & { token?: string }>('/auth/register', { ...input, language: langRef.current }, { lang: langRef.current });
    if (res && res.token && res.account && res.profile) {
      applySession(res as AuthResponse);
    } else {
      const loginRes = await post<AuthResponse>('/auth/login', { email: input.email, password: input.password }, { lang: langRef.current });
      applySession(loginRes);
      return;
    }
    if (res && !res.token) {
      const loginRes = await post<AuthResponse>('/auth/login', { email: input.email, password: input.password }, { lang: langRef.current });
      applySession(loginRes);
    }
  }, [applySession]);

  const logout = useCallback(async () => {
    try { await post('/auth/logout', {}, { lang: langRef.current }); } catch { /* session déjà fermée */ }
    setToken(null);
    setAccount(null);
    setProfile(null);
    setProfiles([]);
    setPrefs(null);
    setFavorites(new Set());
    profileRef.current = null;
  }, []);

  const switchProfile = useCallback(async (id: string) => {
    const res = await post<{ token?: string; profile: Profile; profiles: Profile[]; preferences?: Preferences | null }>(
      '/auth/switch-profile', { profileId: id }, { lang: langRef.current },
    );
    if (res.token) setToken(res.token);
    setProfile(res.profile);
    if (res.profiles) setProfiles(res.profiles);
    if (res.preferences !== undefined) {
      setPrefs(res.preferences);
      if (res.preferences && isLang(res.preferences.language)) setLangState(res.preferences.language);
    }
    profileRef.current = res.profile;
    await refreshFavorites();
  }, [refreshFavorites]);

  const savePreferences = useCallback(async (p: Partial<Preferences>) => {
    if (!profileRef.current) return null;
    const res = await patch<{ preferences: Preferences }>('/preferences', { ...p, lang: undefined }, { lang: langRef.current });
    const next = res?.preferences || null;
    if (next) setPrefs(next);
    return next;
  }, []);

  const updateProfileLocal = useCallback((p: Partial<Profile>) => {
    setProfile((cur) => (cur ? { ...cur, ...p } : cur));
    setProfiles((list) => list.map((x) => (x.id === profileRef.current?.id ? { ...x, ...p } : x)));
  }, []);

  const isFavorite = useCallback((kind: string, id: string) => favorites.has(favKey(kind, id)), [favorites]);

  const toggleFavorite = useCallback(async (kind: string, id: string) => {
    const p = profileRef.current;
    if (!p) throw Object.assign(new Error('__auth_required__'), { status: 401 });
    const key = favKey(kind, id);
    const currently = favorites.has(key);
    if (currently) {
      await del('/favorites', { kind, id, lang: langRef.current }, { lang: langRef.current });
      setFavorites((prev) => { const n = new Set(prev); n.delete(key); return n; });
      return false;
    }
    await post('/favorites', { kind, id }, { lang: langRef.current });
    setFavorites((prev) => new Set(prev).add(key));
    return true;
  }, [favorites]);

  const value = useMemo<AppValue>(() => ({
    lang, setLang, t, rtl, config, account, profile, profiles, prefs, booting, favorites,
    isFavorite, toggleFavorite, refreshFavorites, login, register, logout, switchProfile, reloadAuth,
    applySession, savePreferences, updateProfileLocal, toasts, toast, http,
  }), [
    lang, setLang, t, rtl, config, account, profile, profiles, prefs, booting, favorites,
    isFavorite, toggleFavorite, refreshFavorites, login, register, logout, switchProfile, reloadAuth,
    applySession, savePreferences, updateProfileLocal, toasts, toast, http,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function toQuery(q: Query): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}
