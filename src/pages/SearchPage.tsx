import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { SearchPayload, Suggestion } from '../lib/types';
import { useApp } from '../store';
import { PosterCard, SectionTitle } from '../components/Cards';
import { EmptyState, ErrorBlock, Pagination, Spinner, useDebounced } from '../components/ui';
import { cx } from '../lib/format';

export default function SearchPage() {
  const { http, t, lang } = useApp();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q') || '';
  const [input, setInput] = useState(q);
  const debounced = useDebounced(input, 220);
  const [suggest, setSuggest] = useState<Suggestion[]>([]);
  const [openSuggest, setOpenSuggest] = useState(false);
  const [data, setData] = useState<SearchPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setInput(q); }, [q]);

  const genre = params.get('genre') || '';
  const country = params.get('country') || '';
  const language = params.get('language') || '';
  const year = params.get('year') || '';
  const type = params.get('type') || '';
  const person = params.get('person') || '';
  const sort = params.get('sort') || 'popularity';
  const page = Math.max(1, Number(params.get('page') || 1));

  const patch = (next: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === null || v === '') sp.delete(k);
      else sp.set(k, String(v));
    }
    if (!('page' in next)) sp.delete('page');
    setParams(sp, { replace: true });
  };

  // Saisie instantanée : la barre pilote le paramètre ?q (l'URL reste partageable).
  useEffect(() => {
    const clean = debounced.trim();
    if (clean === q) return;
    const sp = new URLSearchParams(params);
    if (clean) sp.set('q', clean); else sp.delete('q');
    sp.delete('page');
    setParams(sp, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  useEffect(() => {
    let alive = true;
    const clean = debounced.trim();
    if (clean.length < 2) { setSuggest([]); return; }
    (async () => {
      try {
        const res = await http.get<{ items: Suggestion[] }>('/search/suggest', { q: clean });
        if (alive) setSuggest(res.items || []);
      } catch { if (alive) setSuggest([]); }
    })();
    return () => { alive = false; };
  }, [debounced, http, lang]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpenSuggest(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await http.get<SearchPayload>('/search', {
        q: q || undefined, type: type || undefined, genre: genre || undefined, country: country || undefined,
        language: language || undefined, year: year || undefined, person: person || undefined, sort, page, pageSize: 24,
      });
      setData(res);
    } catch (e) {
      setError((e as Error)?.message || t('errors.network'));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [http, q, type, genre, country, language, year, person, sort, page, t]);

  useEffect(() => { void load(); }, [load, lang]);

  const genres = data?.facets?.genres || [];
  const countries = data?.facets?.countries || [];
  const languages = data?.facets?.languages || [];
  const years = useMemo(() => Array.from({ length: 60 }, (_, i) => new Date().getFullYear() + 1 - i), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setOpenSuggest(false);
    patch({ q: input.trim() || undefined, person: undefined });
  };

  const pickSuggestion = (s: Suggestion) => {
    setOpenSuggest(false);
    if (s.type === 'title' && s.id) navigate(`/titre/${s.kind || 'movie'}/${encodeURIComponent(s.slug || s.id)}`);
    else if (s.type === 'genre' && s.slug) patch({ q: undefined, genre: s.slug });
    else if (s.type === 'person') patch({ q: undefined, person: s.label });
  };

  const filtersActive = [type, genre, country, language, year, person, sort !== 'popularity' ? sort : ''].filter(Boolean).length;

  return (
    <div className="pb-8">
      <SectionTitle sub={t('search.title')}>{t('common.search')}</SectionTitle>

      <div className="relative" ref={boxRef}>
        <form onSubmit={submit} className="relative">
          <input
            value={input}
            onChange={(e) => { setInput(e.target.value); setOpenSuggest(true); }}
            onFocus={() => setOpenSuggest(true)}
            placeholder={t('common.search')}
            className="input h-14 w-full rounded-2xl border-gold-500/30 ps-12 text-base shadow-[0_10px_40px_-24px_rgba(240,193,75,0.7)]"
            aria-label={t('common.search')}
            autoComplete="off"
          />
          <span className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-xl text-gold-300">⌕</span>
          <button type="submit" className="btn-gold absolute end-2 top-1/2 -translate-y-1/2 px-4">{t('common.search')}</button>
        </form>

        {openSuggest && input.trim().length >= 2 && suggest.length > 0 && (
          <div className="panel absolute inset-x-0 top-16 z-40 max-h-96 overflow-y-auto p-1.5 fade-in">
            {suggest.map((s, i) => (
              <button
                key={`${s.type}:${s.id || s.slug || s.label}:${i}`}
                type="button"
                onClick={() => pickSuggestion(s)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-stone-200 hover:bg-gold-500/10 hover:text-gold-100"
              >
                <span className="w-5 text-center text-gold-300/80" aria-hidden="true">
                  {s.type === 'person' ? '☺' : s.type === 'genre' ? '#' : '🎬'}
                </span>
                <span className="flex-1 truncate">{s.label}</span>
                <span className="text-[10px] uppercase tracking-widest text-stone-500">{s.type}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="panel mt-5 p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
          <select value={type} onChange={(e) => patch({ type: e.target.value })} className="input" aria-label="Type">
            <option value="">Tous types</option>
            <option value="movie">{t('home.films')}</option>
            <option value="series">{t('common.series')}</option>
          </select>
          <select value={genre} onChange={(e) => patch({ genre: e.target.value })} className="input" aria-label="Genre">
            <option value="">Genre</option>
            {genres.map((g) => <option key={g.id} value={g.slug}>{g.name}</option>)}
          </select>
          <select value={country} onChange={(e) => patch({ country: e.target.value })} className="input" aria-label="Pays">
            <option value="">Pays</option>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
          <select value={language} onChange={(e) => patch({ language: e.target.value })} className="input" aria-label="Langue">
            <option value="">Langue</option>
            {languages.map((l) => <option key={l.code} value={l.code}>{l.nativeName || l.name}</option>)}
          </select>
          <select value={year} onChange={(e) => patch({ year: e.target.value })} className="input" aria-label="Année">
            <option value="">Année</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select value={sort} onChange={(e) => patch({ sort: e.target.value })} className="input" aria-label={t('browse.sort')}>
            <option value="popularity">Popularité</option>
            <option value="recent">Plus récents</option>
            <option value="rating">Mieux notés</option>
            <option value="relevance">Pertinence</option>
          </select>
          {filtersActive > 0 && (
            <button type="button" className="btn-ghost btn-sm" onClick={() => { const sp = new URLSearchParams(); if (q) sp.set('q', q); setParams(sp, { replace: true }); }}>
              ✕ Réinitialiser
            </button>
          )}
        </div>
        {person && (
          <div className="mt-3 flex items-center gap-2 text-xs text-gold-200">
            <span className="rounded-full border border-gold-500/40 bg-gold-500/10 px-3 py-1">☺ {person}</span>
            <button type="button" className="text-stone-400 underline hover:text-gold-200" onClick={() => patch({ person: undefined })}>retirer</button>
          </div>
        )}
      </div>

      {!q && !filtersActive && data && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {(data.history?.length || 0) > 0 && (
            <div className="panel p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.24em] text-gold-300/80">{t('search.recent')}</h3>
                <button type="button" className="text-[11px] text-stone-400 hover:text-red-300" onClick={async () => { try { await http.del('/search/history'); void load(); } catch { /* ignore */ } }}>{t('search.clearHistory')}</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.history.map((h) => (
                  <button key={h} type="button" onClick={() => { setInput(h); patch({ q: h }); }} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-stone-200 hover:border-gold-400 hover:text-gold-100">↺ {h}</button>
                ))}
              </div>
            </div>
          )}
          {(data.popular?.length || 0) > 0 && (
            <div className="panel p-5">
              <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-gold-300/80">{t('search.suggestions')} · {t('home.personalized')}</h3>
              <div className="flex flex-wrap gap-2">
                {data.popular.map((h) => (
                  <button key={h} type="button" onClick={() => { setInput(h); patch({ q: h }); }} className="rounded-full border border-gold-500/25 bg-gold-500/5 px-3 py-1.5 text-xs text-gold-100 hover:border-gold-400 hover:bg-gold-500/15">↑ {h}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loading && !data ? (
        <Spinner label={t('common.loading')} />
      ) : error ? (
        <ErrorBlock message={error} onRetry={() => void load()} />
      ) : data && data.items.length ? (
        <>
          <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-[0.2em] text-stone-500">
            <span>{q ? t('search.resultsFor', { q }) : t('browse.found', { n: data.total })} · {data.total}</span>
            {loading && <Spinner size="sm" />}
          </div>
          <div className={cx('grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6', loading && 'opacity-50')}>
            {data.items.map((c) => <PosterCard key={`${c.kind}:${c.id}`} card={c} />)}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => patch({ page: p })} />
        </>
      ) : (
        <EmptyState icon="⌕" title={t('browse.any')} text={q ? t('search.resultsFor', { q }) : t('common.loginRequiredText')} />
      )}
    </div>
  );
}
