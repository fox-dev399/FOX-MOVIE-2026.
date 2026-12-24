import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Category, HomePayload, TitleListPayload } from '../lib/types';
import { useApp } from '../store';
import { PosterCard, SectionTitle } from '../components/Cards';
import { ErrorBlock, EmptyState, FullScreenLoader, Pagination } from '../components/ui';
import { cx } from '../lib/format';

const YEARS = Array.from({ length: 70 }, (_, i) => new Date().getFullYear() + 1 - i);

const SORTS: { value: string; fr: string }[] = [
  { value: 'popularity', fr: 'Popularité' },
  { value: 'recent', fr: 'Plus récents' },
  { value: 'rating', fr: 'Mieux notés' },
];

export default function BrowsePage({ mode }: { mode: 'movie' | 'series' | 'category' | 'all' }) {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const { http, t, lang, config } = useApp();
  const [data, setData] = useState<TitleListPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const q = params.get('q') || '';
  const genre = params.get('genre') || '';
  const country = params.get('country') || '';
  const language = params.get('language') || '';
  const year = params.get('year') || '';
  const sort = params.get('sort') || 'popularity';
  const page = Math.max(1, Number(params.get('page') || 1));

  const patch = (next: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === '' || v === null) sp.delete(k);
      else sp.set(k, String(v));
    }
    if (!('page' in next)) sp.delete('page');
    setParams(sp, { replace: true });
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await http.get<TitleListPayload>('/titles', {
        type: mode === 'movie' ? 'movie' : mode === 'series' ? 'series' : undefined,
        category: mode === 'category' ? slug : undefined,
        q: q || undefined, genre: genre || undefined, country: country || undefined, language: language || undefined,
        year: year || undefined, sort, page, pageSize: 24,
      });
      setData(res);
    } catch (e) {
      setError((e as Error)?.message || t('errors.network'));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [http, mode, slug, q, genre, country, language, year, sort, page, t]);

  useEffect(() => { void load(); }, [load, lang]);

  const genres = useMemo(() => {
    if (data?.facets?.genres?.length) return data.facets.genres;
    return config?.genres || [];
  }, [data, config]);
  const countries = useMemo(() => {
    if (data?.facets?.countries?.length) return data.facets.countries;
    return config?.countries || [];
  }, [data, config]);
  const languages = useMemo(() => {
    if (data?.facets?.languages?.length) return data.facets.languages;
    return (config?.contentLanguages || []).filter((l) => !l.ui);
  }, [data, config]);

  const cat: Category | null = data?.category || null;
  const heading = mode === 'movie' ? t('browse.films') : mode === 'series' ? t('common.series') : mode === 'category' ? (cat?.name || slug || '') : 'Catalogue';
  const sub = mode === 'category' ? (cat?.description || '') : t('brand.slogan');

  const activeFilters = [q, genre, country, language, year].filter(Boolean).length;

  return (
    <div className="pb-8">
      <SectionTitle sub={sub}>{heading}</SectionTitle>

      <div className="panel mb-6 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <input
            value={q}
            onChange={(e) => patch({ q: e.target.value })}
            placeholder={t('common.search')}
            className="input lg:max-w-xs"
            aria-label={t('common.search')}
          />
          <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <select value={genre} onChange={(e) => patch({ genre: e.target.value })} className="input" aria-label="Genre">
              <option value="">Genre — {t('browse.all')}</option>
              {genres.map((g) => <option key={g.id} value={g.slug}>{g.name}</option>)}
            </select>
            <select value={country} onChange={(e) => patch({ country: e.target.value })} className="input" aria-label="Pays">
              <option value="">Pays — {t('browse.all')}</option>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
            <select value={language} onChange={(e) => patch({ language: e.target.value })} className="input" aria-label="Langue">
              <option value="">Langue — {t('browse.all')}</option>
              {languages.map((l) => <option key={l.code} value={l.code}>{l.nativeName || l.name}</option>)}
            </select>
            <select value={year} onChange={(e) => patch({ year: e.target.value })} className="input" aria-label="Année">
              <option value="">Année — {t('browse.all')}</option>
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <select value={sort} onChange={(e) => patch({ sort: e.target.value })} className="input" aria-label={t('browse.sort')}>
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.fr}</option>)}
            </select>
          </div>
          {activeFilters > 0 && (
            <button type="button" className="btn-ghost btn-sm shrink-0" onClick={() => setParams(new URLSearchParams(mode === 'category' ? {} : {}), { replace: true })}>
              ✕ Réinitialiser
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <FullScreenLoader label={t('common.loading')} />
      ) : error ? (
        <ErrorBlock message={error} onRetry={() => void load()} />
      ) : data && data.items.length ? (
        <>
          <div className="mb-4 text-xs uppercase tracking-[0.2em] text-stone-500">
            {t('browse.found', { n: data.total })}
          </div>
          <div className={cx('grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6', loading && 'opacity-50')}>
            {data.items.map((c) => <PosterCard key={`${c.kind}:${c.id}`} card={c} />)}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => patch({ page: p })} />
        </>
      ) : (
        <EmptyState
          title={t('browse.any')}
          text={t('common.loginRequiredText')}
          icon="🎬"
          action={<button type="button" className="btn-outline" onClick={() => setParams(new URLSearchParams(), { replace: true })}>{t('browse.all')}</button>}
        />
      )}
    </div>
  );
}

export function CategoriesPage() {
  const { http, t, lang } = useApp();
  const [cats, setCats] = useState<Category[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await http.get<HomePayload>('/home');
      setCats(res.categories);
    } catch (e) {
      setError((e as Error)?.message || t('errors.network'));
    }
  }, [http, t]);
  useEffect(() => { void load(); }, [load, lang]);

  if (error) return <ErrorBlock message={error} onRetry={() => void load()} />;
  if (!cats) return <FullScreenLoader label={t('common.loading')} />;

  return (
    <div className="pb-8">
      <SectionTitle sub={t('home.pickGenre')}>Catégories</SectionTitle>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
        {cats.map((c) => (
          <Link key={c.id} to={`/categorie/${c.slug}`} className="panel group relative overflow-hidden p-5 transition duration-500 hover:border-gold-400/60 hover:shadow-gold">
            <div className="absolute -end-8 -top-8 h-28 w-28 rounded-full bg-gold-500/10 blur-2xl transition group-hover:bg-gold-400/20" aria-hidden="true" />
            <div className="relative">
              <div className="text-[10px] uppercase tracking-[0.24em] text-gold-300/70">{c.kind || 'category'}</div>
              <h3 className="mt-1 font-display text-xl font-semibold text-gold-100 group-hover:text-white">{c.name}</h3>
              {c.description && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-400">{c.description}</p>}
              {typeof c.count === 'number' && <div className="mt-3 text-[11px] text-stone-500">{c.count} titres</div>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
