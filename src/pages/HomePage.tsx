import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HistoryEntry, HomePayload } from '../lib/types';
import { useApp } from '../store';
import { Hero, RailRow, posterUrl, railHref, railLabel, micro, FavButton } from '../components/Cards';
import { ErrorBlock, FullScreenLoader, ProgressBar } from '../components/ui';
import { formatClock } from '../lib/format';

function ContinueCard({ entry }: { entry: HistoryEntry }) {
  const { lang } = useApp();
  const to = `/regarder/${entry.target.mediaType}/${encodeURIComponent(entry.target.id)}`;
  const card = entry.title;
  return (
    <Link to={to} className="group relative block w-64 shrink-0 overflow-hidden rounded-xl border border-white/5 bg-[#100d08] card-tile sm:w-72" aria-label={card.title}>
      <div className="relative aspect-video overflow-hidden">
        <img src={posterUrl(card, lang, true)} alt={card.title} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-transparent" />
        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition duration-300 group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gold-500/90 text-lg text-black shadow-lg">▶</span>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-gold-300">
            {entry.mediaType === 'episode' && entry.episode
              ? `S${entry.episode.seasonNumber} · E${entry.episode.episodeNumber}`
              : card.kind === 'series' ? 'Série' : 'Film'}
          </div>
          <h3 className="line-clamp-1 font-display text-lg text-white">{card.title}</h3>
          <div className="mt-1 flex items-center justify-between text-[11px] text-stone-300">
            <span>{formatClock(entry.positionSeconds)} / {formatClock(entry.durationSeconds)}</span>
            <span className="text-gold-300">{Math.round(entry.progress * 100)} %</span>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0"><ProgressBar value={entry.progress * 100} /></div>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const { http, lang, profile, t } = useApp();
  const [data, setData] = useState<HomePayload | null>(null);
  const [cont, setCont] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const home = await http.get<HomePayload>('/home');
      setData(home);
      if (profile) {
        try {
          const c = await http.get<{ items: HistoryEntry[] }>('/continue-watching');
          setCont(c.items || []);
        } catch { setCont([]); }
      } else {
        setCont([]);
      }
    } catch (e) {
      setError((e as Error)?.message || t('errors.network'));
    } finally {
      setLoading(false);
    }
  }, [http, profile, t]);

  useEffect(() => { void load(); }, [load, lang]);

  if (loading && !data) return <FullScreenLoader label={t('common.loading')} />;
  if (error && !data) return <ErrorBlock message={error} onRetry={() => void load()} />;
  if (!data) return null;

  return (
    <div className="pb-6">
      <Hero items={data.hero} />

      {!profile && (
        <section className="panel relative mt-6 overflow-hidden p-6 sm:p-8 fade-up">
          <div className="absolute -end-16 -top-16 h-56 w-56 rounded-full bg-gold-500/15 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-gold-300/80">{t('brand.freeNote')}</div>
              <h2 className="mt-1 font-display text-2xl font-bold gold-text sm:text-3xl">{t('home.discoverTitle')}</h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-300">{t('home.guestText')}</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link to="/inscription" className="btn-gold px-6 py-3">{t('auth.registerTitle')}</Link>
              <Link to="/connexion" className="btn-outline px-5 py-3">{t('nav.login')}</Link>
            </div>
          </div>
        </section>
      )}

      {data.categories.length > 0 && (
        <div className="mt-6 flex gap-2 overflow-x-auto pb-2 rail-scroll">
          {data.categories.map((c) => (
            <Link key={c.id} to={`/categorie/${c.slug}`} className="shrink-0 rounded-full border border-gold-500/25 bg-black/40 px-4 py-2 text-xs font-semibold text-gold-100 transition hover:border-gold-400 hover:bg-gold-500/15">
              {c.name}
            </Link>
          ))}
        </div>
      )}

      {cont.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex items-end justify-between">
            <h2 className="flex items-center gap-2.5 font-display text-xl font-semibold sm:text-2xl">
              <span className="inline-block h-5 w-1 rounded-full bg-gradient-to-b from-gold-300 to-gold-600" aria-hidden="true" />
              <span className="gold-text">{micro('play', lang)} · {t('nav.favorites') === 'f' ? '' : ''}{profile?.name}</span>
            </h2>
            <Link to="/historique" className="text-xs font-semibold text-gold-300 hover:text-gold-100">{t('history.title')} →</Link>
          </div>
          <div className="rail-scroll flex gap-3 overflow-x-auto pb-3">
            {cont.map((e) => <ContinueCard key={e.id} entry={e} />)}
          </div>
        </section>
      )}

      {profile && data.hero[0] && (
        <div className="mt-8 flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3 text-sm text-stone-300">
          <span className="text-gold-300">✦</span>
          <span className="flex-1">{t('home.personalized')} — {profile.name}</span>
          <div className="hidden sm:block"><FavButton card={data.hero[0]} /></div>
        </div>
      )}

      {data.rails.map((rail) => (
        <RailRow
          key={`${rail.key}:${rail.genre?.id || ''}:${rail.seed?.id || ''}:${rail.country || ''}`}
          title={railLabel(rail, lang)}
          href={railHref(rail)}
          items={rail.items}
          layout={rail.layout || 'poster'}
        />
      ))}

      {!data.rails.length && (
        <ErrorBlock message={t('browse.any')} onRetry={() => void load()} retryLabel={t('common.search')} />
      )}
    </div>
  );
}
