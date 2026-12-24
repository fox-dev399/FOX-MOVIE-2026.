import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Credit, EpisodeSummary, MovieDetail, Playback, Playlist, SeriesDetail } from '../lib/types';
import { useApp } from '../store';
import { FavButton, PosterCard, posterUrl, micro } from '../components/Cards';
import { Badge, ErrorBlock, FullScreenLoader, Modal, Rating } from '../components/ui';
import { cx, formatRuntime, langName } from '../lib/format';

type MovieFull = MovieDetail & Partial<Playback>;
type SeriesFull = SeriesDetail & Partial<Playback>;

function AddToListModal({ open, onClose, card }: { open: boolean; onClose: () => void; card: { kind: string; id: string; title: string } }) {
  const { http, t, profile, toast } = useApp();
  const [lists, setLists] = useState<Playlist[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    http.get<{ playlists: Playlist[] }>('/playlists')
      .then((r) => setLists(r.playlists || []))
      .catch(() => setLists([]))
      .finally(() => setLoading(false));
  }, [open, http]);

  const add = async (playlistId: string) => {
    setBusy(true);
    try {
      await http.post(`/playlists/${encodeURIComponent(playlistId)}/items`, { kind: card.kind, id: card.id });
      toast(t('card.addedList'), 'success');
      onClose();
    } catch (e) {
      toast((e as Error)?.message || t('errors.network'), 'error');
    } finally { setBusy(false); }
  };

  const createAndAdd = async () => {
    const clean = name.trim();
    if (!clean) return;
    setBusy(true);
    try {
      const res = await http.post<{ playlist?: Playlist; id?: string }>('/playlists', { name: clean });
      const pid = res?.playlist?.id || res?.id;
      if (!pid) throw new Error(t('errors.network'));
      await http.post(`/playlists/${encodeURIComponent(pid)}/items`, { kind: card.kind, id: card.id });
      toast(t('card.addedList'), 'success');
      setName('');
      onClose();
    } catch (e) {
      toast((e as Error)?.message || t('errors.network'), 'error');
    } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('lists.selectTitle')}>
      {!profile ? (
        <div className="space-y-3 py-2 text-sm text-stone-300">
          <p>{t('common.loginRequiredText')}</p>
          <Link to="/connexion" className="btn-gold inline-flex" onClick={onClose}>{t('nav.login')}</Link>
        </div>
      ) : (
        <div className="space-y-4">
          {loading ? (
            <div className="py-6 text-center text-sm text-stone-400">{t('common.loading')}</div>
          ) : lists.length ? (
            <ul className="space-y-2">
              {lists.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void add(l.id)}
                    className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-left text-sm text-stone-100 transition hover:border-gold-400/60 hover:bg-gold-500/10 disabled:opacity-50"
                  >
                    <span className="truncate font-medium">{l.name}</span>
                    <span className="text-[11px] text-stone-400">{(l.items?.length || 0)} · {card.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-stone-400">{t('lists.empty')}</p>
          )}
          <div className="border-t border-white/10 pt-4">
            <label className="mb-1.5 block text-[11px] uppercase tracking-widest text-stone-400" htmlFor="new-list-name">{t('lists.name')}</label>
            <div className="flex gap-2">
              <input id="new-list-name" value={name} onChange={(e) => setName(e.target.value)} className="input flex-1" maxLength={60} placeholder={t('lists.name')} />
              <button type="button" disabled={busy || !name.trim()} onClick={() => void createAndAdd()} className="btn-gold shrink-0 disabled:opacity-50">{t('profiles.save')}</button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Credits({ cast }: { cast?: Credit[] }) {
  if (!cast || !cast.length) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-4 font-display text-xl font-semibold gold-text">{'Distribution'}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cast.slice(0, 10).map((c) => (
          <div key={c.id} className="panel flex items-center gap-3 p-3">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-gold-500/30 bg-gold-500/10">
              {c.image ? <img src={c.image} alt={c.name} loading="lazy" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-sm font-bold text-gold-200">{c.name.slice(0, 1)}</span>}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-stone-100">{c.name}</div>
              <div className="truncate text-[11px] text-stone-400">{c.character || c.role}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function MediaMeta({ m }: { m: MovieFull | SeriesFull }) {
  const { lang } = useApp();
  const audio = m.audioLangs || [];
  const subs = (m.subtitles || []).map((s) => s.lang);
  const subLangs = Array.from(new Set([...(m.subtitleLangs || []), ...subs]));
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-stone-300">
      {m.year && <span className="rounded-full border border-white/10 px-3 py-1">{m.year}</span>}
      {'runtime' in m && m.runtime ? <span className="rounded-full border border-white/10 px-3 py-1">{formatRuntime(m.runtime)}</span> : null}
      {'episodeCount' in m && m.episodeCount ? <span className="rounded-full border border-white/10 px-3 py-1">{m.seasonCount} · {m.episodeCount} ép.</span> : null}
      <Rating value={m.rating} />
      {m.country && <span className="rounded-full border border-white/10 px-3 py-1">{m.country}</span>}
      {m.originalLanguage && <span className="rounded-full border border-white/10 px-3 py-1">{langName(m.originalLanguage)}</span>}
      {audio.length > 0 && <Badge tone="green">🔊 {audio.map((a) => langName(a)).join(' · ')}</Badge>}
      {subLangs.length > 0 && <Badge tone="dark">CC {subLangs.map((a) => langName(a)).join(' · ')}</Badge>}
      <span className="sr-only">{lang}</span>
    </div>
  );
}

function GenreChips({ genres }: { genres?: { id: string; slug: string; name: string }[] }) {
  if (!genres || !genres.length) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {genres.map((g) => (
        <Link key={g.id} to={`/recherche?genre=${encodeURIComponent(g.slug)}`} className="rounded-full border border-gold-500/30 bg-gold-500/5 px-3 py-1 text-xs text-gold-100 transition hover:bg-gold-500/15">
          {g.name}
        </Link>
      ))}
    </div>
  );
}

export function MoviePage() {
  const { id = '' } = useParams();
  const { http, lang, t } = useApp();
  const [m, setM] = useState<MovieFull | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [trailer, setTrailer] = useState(false);
  const [listOpen, setListOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await http.get<MovieFull>(`/movies/${encodeURIComponent(id)}`);
      setM(res);
    } catch (e) {
      setError((e as Error)?.message || t('errors.network'));
      setM(null);
    } finally { setLoading(false); }
  }, [http, id, t]);

  useEffect(() => { void load(); }, [load, lang]);

  if (loading && !m) return <FullScreenLoader label={t('common.loading')} />;
  if (error) return <ErrorBlock message={error} onRetry={() => void load()} />;
  if (!m) return null;

  const target = m.playbackTarget;
  const playUrl = target ? `/regarder/${target.mediaType}/${encodeURIComponent(target.id)}` : '';

  return (
    <article className="pb-10">
      <div className="relative overflow-hidden rounded-3xl border border-white/5">
        <div className="absolute inset-0">
          <img src={posterUrl(m, lang, true)} alt="" aria-hidden="true" className="h-full w-full object-cover opacity-60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070605] via-[#070605]/80 to-[#070605]/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070605] via-transparent to-transparent" />
        </div>
        <div className="relative grid gap-6 p-6 sm:grid-cols-[180px_1fr] sm:items-end sm:p-10 lg:grid-cols-[220px_1fr]">
          <div className="hidden overflow-hidden rounded-2xl border border-gold-500/25 shadow-gold sm:block">
            <img src={posterUrl(m, lang)} alt={m.title} className="aspect-[2/3] w-full object-cover" />
          </div>
          <div>
            {m.categoryName && <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-gold-300/80">{m.categoryName}</div>}
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-white sm:text-5xl">{m.title}</h1>
            {m.tagline && <p className="mt-2 italic text-gold-200/90">{m.tagline}</p>}
            <MediaMeta m={m} />
            <GenreChips genres={m.genres} />
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {target ? (
                <Link to={playUrl} className="btn-gold px-7 py-3 text-base">
                  ▶ {t('home.watch')}
                </Link>
              ) : (
                <span className="btn-outline px-5 py-3 opacity-60">{t('detail.noVideo')}</span>
              )}
              <FavButton card={m} className="!px-5 !py-3 !text-sm" />
              <button type="button" className="btn-outline px-5 py-3" onClick={() => setListOpen(true)}>＋ {t('lists.title')}</button>
              {m.trailerUrl && (
                <button type="button" className="btn-ghost px-4 py-3" onClick={() => setTrailer(true)}>🎞 Bande-annonce</button>
              )}
            </div>
            <div className="mt-3 text-[11px] text-stone-400">{t('brand.freeNote')}</div>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
        <div>
          {m.overview && (
            <section>
              <h2 className="mb-2 font-display text-xl font-semibold gold-text">{t('detail.overview')}</h2>
              <p className="max-w-3xl text-sm leading-relaxed text-stone-300 sm:text-[15px]">{m.overview}</p>
            </section>
          )}
          <Credits cast={m.cast} />
        </div>
        <aside className="panel h-fit p-5 text-sm">
          <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-gold-300/80">{t('detail.language')}</h3>
          <dl className="space-y-2 text-stone-300">
            <div className="flex justify-between gap-3"><dt className="text-stone-500">{t('detail.language')}</dt><dd>{m.originalLanguage ? langName(m.originalLanguage) : '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-500">Audio</dt><dd className="text-end">{(m.audioLangs || []).map((a) => langName(a)).join(', ') || '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-500">{t('detail.subtitles')}</dt><dd className="text-end">{Array.from(new Set([...(m.subtitleLangs || []), ...(m.subtitles || []).map((s) => s.lang)])).map((a) => langName(a)).join(', ') || '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-500">{t('browse.title')}</dt><dd className="text-end">{m.originalTitle || m.title}</dd></div>
            {m.contentRating && <div className="flex justify-between gap-3"><dt className="text-stone-500">Classification</dt><dd>{m.contentRating}</dd></div>}
          </dl>
        </aside>
      </div>

      {m.similar && m.similar.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 font-display text-xl font-semibold gold-text">{t('detail.similar')}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 sm:gap-4">
            {m.similar.map((c) => <PosterCard key={`${c.kind}:${c.id}`} card={c} />)}
          </div>
        </section>
      )}

      <Modal open={trailer} onClose={() => setTrailer(false)} title={`${m.title} — Bande-annonce`} wide>
        {m.trailerUrl ? (
          <video src={m.trailerUrl} controls autoPlay className="aspect-video w-full rounded-xl bg-black" />
        ) : null}
      </Modal>
      <AddToListModal open={listOpen} onClose={() => setListOpen(false)} card={{ kind: 'movie', id: m.id, title: m.title }} />
    </article>
  );
}

function EpisodeRow({ ep, seriesKind = 'series' }: { ep: EpisodeSummary; seriesKind?: string }) {
  const { t } = useApp();
  const href = `/regarder/episode/${encodeURIComponent(ep.id)}`;
  const playable = ep.hasVideo !== false;
  return (
    <li className="group flex gap-4 rounded-2xl border border-white/5 bg-white/[0.015] p-3 transition hover:border-gold-500/30 hover:bg-gold-500/[0.04]">
      <Link to={playable ? href : '#'} onClick={(e) => { if (!playable) e.preventDefault(); }} className="relative block w-40 shrink-0 overflow-hidden rounded-xl sm:w-52">
        <div className="aspect-video overflow-hidden bg-black">
          {ep.still ? (
            <img src={ep.still} alt={ep.title} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-2xl text-gold-500/40">▶</div>
          )}
        </div>
        {playable && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold-500 text-black">▶</span>
          </span>
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-gold-500/15 px-2 py-0.5 text-[11px] font-bold text-gold-200">E{ep.episodeNumber}</span>
          <Link to={playable ? href : '#'} onClick={(e) => { if (!playable) e.preventDefault(); }} className="truncate font-display text-base font-semibold text-stone-100 hover:text-gold-200">{ep.title}</Link>
          {!playable && <Badge tone="dark">{t('detail.noVideo')}</Badge>}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-stone-500">
          {ep.airDate && <span>{ep.airDate}</span>}
          {ep.runtime ? <span>{formatRuntime(ep.runtime)}</span> : null}
          {ep.audioLangs && ep.audioLangs.length > 0 && <span>🔊 {ep.audioLangs.map((a) => langName(a)).join(' · ')}</span>}
          {ep.subtitleLangs && ep.subtitleLangs.length > 0 && <span>CC {ep.subtitleLangs.map((a) => langName(a)).join(' · ')}</span>}
        </div>
        {ep.overview && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-stone-400">{ep.overview}</p>}
      </div>
    </li>
  );
}

export function SeriesPage() {
  const { id = '' } = useParams();
  const { http, lang, t } = useApp();
  const [s, setS] = useState<SeriesFull | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [seasonIdx, setSeasonIdx] = useState(0);
  const [trailer, setTrailer] = useState(false);
  const [listOpen, setListOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await http.get<SeriesFull>(`/series/${encodeURIComponent(id)}`);
      setS(res);
    } catch (e) {
      setError((e as Error)?.message || t('errors.network'));
      setS(null);
    } finally { setLoading(false); }
  }, [http, id, t]);

  useEffect(() => { void load(); }, [load, lang]);

  if (loading && !s) return <FullScreenLoader label={t('common.loading')} />;
  if (error) return <ErrorBlock message={error} onRetry={() => void load()} />;
  if (!s) return null;

  const seasons = s.seasons || [];
  const active = seasons[Math.min(seasonIdx, Math.max(0, seasons.length - 1))];
  const target = s.playbackTarget || (s.firstEpisode ? { mediaType: 'episode' as const, id: s.firstEpisode.id } : null);
  const playUrl = target ? `/regarder/${target.mediaType}/${encodeURIComponent(target.id)}` : '';

  return (
    <article className="pb-10">
      <div className="relative overflow-hidden rounded-3xl border border-white/5">
        <div className="absolute inset-0">
          <img src={posterUrl(s, lang, true)} alt="" aria-hidden="true" className="h-full w-full object-cover opacity-60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070605] via-[#070605]/80 to-[#070605]/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070605] via-transparent to-transparent" />
        </div>
        <div className="relative grid gap-6 p-6 sm:grid-cols-[180px_1fr] sm:items-end sm:p-10 lg:grid-cols-[220px_1fr]">
          <div className="hidden overflow-hidden rounded-2xl border border-gold-500/25 shadow-gold sm:block">
            <img src={posterUrl(s, lang)} alt={s.title} className="aspect-[2/3] w-full object-cover" />
          </div>
          <div>
            {s.categoryName && <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-gold-300/80">{s.categoryName}</div>}
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-white sm:text-5xl">{s.title}</h1>
            {s.tagline && <p className="mt-2 italic text-gold-200/90">{s.tagline}</p>}
            <MediaMeta m={s} />
            <GenreChips genres={s.genres} />
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {target ? (
                <Link to={playUrl} className="btn-gold px-7 py-3 text-base">▶ {t('home.watch')}</Link>
              ) : (
                <span className="btn-outline px-5 py-3 opacity-60">{t('detail.noVideo')}</span>
              )}
              <FavButton card={s} className="!px-5 !py-3 !text-sm" />
              <button type="button" className="btn-outline px-5 py-3" onClick={() => setListOpen(true)}>＋ {t('lists.title')}</button>
              {s.trailerUrl && <button type="button" className="btn-ghost px-4 py-3" onClick={() => setTrailer(true)}>🎞 Bande-annonce</button>}
            </div>
            <div className="mt-3 text-[11px] text-stone-400">{t('brand.freeNote')} · {micro('free', lang)}</div>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
        <div>
          {s.overview && (
            <section>
              <h2 className="mb-2 font-display text-xl font-semibold gold-text">{t('detail.overview')}</h2>
              <p className="max-w-3xl text-sm leading-relaxed text-stone-300 sm:text-[15px]">{s.overview}</p>
            </section>
          )}
          <Credits cast={s.cast} />
        </div>
        <aside className="panel h-fit p-5 text-sm">
          <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-gold-300/80">{t('detail.language')}</h3>
          <dl className="space-y-2 text-stone-300">
            <div className="flex justify-between gap-3"><dt className="text-stone-500">{t('detail.language')}</dt><dd>{s.originalLanguage ? langName(s.originalLanguage) : '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-500">Audio</dt><dd className="text-end">{s.audioLangs.map((a) => langName(a)).join(', ') || '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-500">{t('detail.subtitles')}</dt><dd className="text-end">{s.subtitleLangs.map((a) => langName(a)).join(', ') || '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-500">Saisons</dt><dd>{s.seasonCount}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-stone-500">Épisodes</dt><dd>{s.episodeCount}</dd></div>
            {s.airStatus && <div className="flex justify-between gap-3"><dt className="text-stone-500">Statut</dt><dd>{s.airStatus}</dd></div>}
            <div className="flex justify-between gap-3"><dt className="text-stone-500">{t('browse.title')}</dt><dd className="text-end">{s.originalTitle || s.title}</dd></div>
          </dl>
        </aside>
      </div>

      {seasons.length > 0 && (
        <section className="mt-10">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="me-2 font-display text-xl font-semibold gold-text">Saisons & épisodes</h2>
            <div className="rail-scroll flex max-w-full gap-2 overflow-x-auto pb-1">
              {seasons.map((se, i) => (
                <button
                  key={se.id}
                  type="button"
                  onClick={() => setSeasonIdx(i)}
                  className={cx(
                    'shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition',
                    i === seasonIdx
                      ? 'bg-gradient-to-r from-gold-300 to-gold-500 text-black shadow-gold'
                      : 'border border-white/10 text-stone-300 hover:border-gold-400/60 hover:text-gold-100',
                  )}
                >
                  S{se.seasonNumber} · {se.episodes?.length || 0} ép.
                </button>
              ))}
            </div>
          </div>
          {active && (
            <>
              {(active.title || active.overview) && (
                <div className="mb-3 text-xs text-stone-400">
                  <span className="font-semibold text-gold-200">{active.title || `Saison ${active.seasonNumber}`}</span>
                  {active.overview ? <span> — {active.overview}</span> : null}
                </div>
              )}
              <ul className="space-y-3">
                {(active.episodes || []).map((ep) => <EpisodeRow key={ep.id} ep={ep} seriesKind="series" />)}
              </ul>
            </>
          )}
        </section>
      )}

      {s.similar && s.similar.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 font-display text-xl font-semibold gold-text">{t('home.similarDramas')}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 sm:gap-4">
            {s.similar.map((c) => <PosterCard key={`${c.kind}:${c.id}`} card={c} />)}
          </div>
        </section>
      )}

      <Modal open={trailer} onClose={() => setTrailer(false)} title={`${s.title} — Bande-annonce`} wide>
        {s.trailerUrl ? <video src={s.trailerUrl} controls autoPlay className="aspect-video w-full rounded-xl bg-black" /> : null}
      </Modal>
      <AddToListModal open={listOpen} onClose={() => setListOpen(false)} card={{ kind: 'series', id: s.id, title: s.title }} />
    </article>
  );
}
