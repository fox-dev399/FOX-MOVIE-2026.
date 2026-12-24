import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Card, HistoryEntry, Playlist } from '../lib/types';
import { useApp } from '../store';
import { LandscapeCard, PosterCard, SectionTitle, posterUrl } from '../components/Cards';
import { Badge, ConfirmDialog, EmptyState, ErrorBlock, Modal, ProgressBar, Spinner } from '../components/ui';
import { cx, formatClock, formatDate } from '../lib/format';

/* ------------------------------- Commun ------------------------------- */

function AuthWall({ text }: { text: string }) {
  const { t } = useApp();
  return (
    <EmptyState
      icon={<span className="font-display text-4xl gold-plain">✦</span>}
      title={t('common.loginRequired')}
      text={text}
      action={
        <Link to="/connexion" className="btn-gold px-6 py-2.5 text-sm">
          {t('nav.login')} — {t('brand.free')}
        </Link>
      }
    />
  );
}

/* ------------------------------- Favoris ------------------------------- */

export function FavoritesPage() {
  const { t, profile, http, toast, favorites } = useApp();
  const [items, setItems] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (!profile) { setLoading(false); return; }
    setLoading(true); setError('');
    http.get<{ items: Card[]; total: number }>('/favorites')
      .then((r) => setItems(r.items || []))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [http, profile]);

  useEffect(() => { load(); }, [load, favorites.size > 0]);

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <SectionTitle sub={t('favorites.subtitle')}>{t('favorites.title')}</SectionTitle>
        <div className="panel mt-8"><AuthWall text={t('common.loginRequiredText')} /></div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <SectionTitle sub={t('favorites.subtitle')}>{t('favorites.title')}</SectionTitle>
      <div className="gold-line my-6" />
      {loading ? <Spinner label={t('common.loading')} /> : error ? (
        <ErrorBlock message={error} onRetry={load} retryLabel={t('common.retry')} />
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={<span className="text-4xl">♡</span>}
            title={t('favorites.empty')}
            text={t('favorites.emptyHint')}
            action={<Link to="/films" className="btn-gold px-6 py-2.5">{t('favorites.explore')}</Link>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {items.map((c) => (
            <PosterCard key={`${c.kind}-${c.id}`} card={c} />
          ))}
        </div>
      )}
      {toast ? null : null}
    </div>
  );
}

/* ------------------------------ Historique ----------------------------- */

export function HistoryPage() {
  const { t, lang, profile, http, toast } = useApp();
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(() => {
    if (!profile) { setLoading(false); return; }
    setLoading(true); setError('');
    http.get<{ items: HistoryEntry[] }>('/history')
      .then((r) => setItems(r.items || []))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [http, profile]);

  useEffect(() => { load(); }, [load, lang]);

  async function removeOne(entry: HistoryEntry) {
    setBusyId(entry.id);
    try {
      await http.del(`/history/${encodeURIComponent(entry.id)}`);
      setItems((list) => list.filter((x) => x.id !== entry.id));
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusyId('');
    }
  }

  async function clearAll() {
    setConfirmClear(false);
    try {
      await http.del('/history');
      setItems([]);
      toast(t('history.removed'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <SectionTitle sub={t('history.subtitle')}>{t('history.title')}</SectionTitle>
        <div className="panel mt-8"><AuthWall text={t('common.loginRequiredText')} /></div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionTitle sub={t('history.subtitle')}>{t('history.title')}</SectionTitle>
        {items.length > 0 && (
          <button type="button" className="btn-danger btn-sm" onClick={() => setConfirmClear(true)}>
            {t('history.clear')}
          </button>
        )}
      </div>
      <div className="gold-line my-6" />
      {loading ? <Spinner label={t('common.loading')} /> : error ? (
        <ErrorBlock message={error} onRetry={load} retryLabel={t('common.retry')} />
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={<span className="text-4xl">◷</span>}
            title={t('history.empty')}
            text={t('history.emptyHint')}
            action={<Link to="/" className="btn-gold px-6 py-2.5">{t('nav.home')}</Link>}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((h) => {
            const playTo = h.target.mediaType === 'episode'
              ? `/regarder/episode/${h.target.id}`
              : `/regarder/movie/${h.target.id}`;
            const img = h.mediaType === 'episode' && h.episode?.still
              ? h.episode.still
              : posterUrl(h.series || h.title, lang, true);
            return (
              <div key={h.id} className="panel group flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <Link to={playTo} className="relative block w-full shrink-0 overflow-hidden rounded-xl sm:w-52">
                  <img src={img} alt="" loading="lazy" className="aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="btn-gold btn-sm">{t('history.resume')}</span>
                  </span>
                  {h.progress > 0 && (
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-black/60">
                      <span className="block h-full bg-gold-400" style={{ width: `${Math.round(Math.min(1, h.progress) * 100)}%` }} />
                    </span>
                  )}
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="dark">{h.mediaType === 'movie' ? t('common.movie') : t('common.episode')}</Badge>
                    {h.completed && <Badge tone="green">{t('history.completed')}</Badge>}
                    {h.episode && (
                      <span className="text-xs text-gold-300">
                        S{h.episode.seasonNumber} · E{h.episode.episodeNumber}
                      </span>
                    )}
                  </div>
                  <Link to={h.mediaType === 'movie' ? `/films/${h.title.slug}` : `/series/${(h.series || h.title).slug}`} className="mt-1.5 block truncate font-display text-xl text-stone-50 hover:text-gold-200">
                    {h.series?.title || h.title.title}
                  </Link>
                  {h.episode && <div className="truncate text-sm text-stone-400">{h.episode.title}</div>}
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-gold-400">▶</span>
                      {formatClock(h.positionSeconds)} / {formatClock(h.durationSeconds)}
                    </span>
                    <span>{Math.round(h.progress * 100)}%</span>
                    <span>{formatDate(h.updatedAt, lang)}</span>
                  </div>
                  <ProgressBar value={h.progress} className="mt-2" />
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link to={playTo} className="btn-gold btn-sm">{h.completed ? t('player.replay') : t('history.resume')}</Link>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => removeOne(h)} disabled={busyId === h.id}>
                    {t('history.remove')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <ConfirmDialog
        open={confirmClear}
        title={t('history.clear')}
        text={t('history.clearConfirm')}
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.no')}
        danger
        onConfirm={clearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}

/* -------------------------------- Listes ------------------------------- */

export function ListsPage() {
  const { t, profile, http, toast } = useApp();
  const navigate = useNavigate();
  const [lists, setLists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Playlist | null>(null);

  const load = useCallback(() => {
    if (!profile) { setLoading(false); return; }
    setLoading(true); setError('');
    http.get<{ items: Playlist[] }>('/playlists')
      .then((r) => setLists(r.items || []))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [http, profile]);

  useEffect(() => { load(); }, [load]);

  async function createList() {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    try {
      const r = await http.post<{ playlist: Playlist }>('/playlists', { name });
      setLists((cur) => [r.playlist, ...cur]);
      setNewName('');
      setCreating(false);
      toast(t('lists.added'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeList() {
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    try {
      await http.del(`/playlists/${encodeURIComponent(target.id)}`);
      setLists((cur) => cur.filter((x) => x.id !== target.id));
      toast(t('common.delete'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <SectionTitle sub={t('lists.subtitle')}>{t('lists.title')}</SectionTitle>
        <div className="panel mt-8"><AuthWall text={t('common.loginRequiredText')} /></div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionTitle sub={t('lists.subtitle')}>{t('lists.title')}</SectionTitle>
        <button type="button" className="btn-gold btn-sm" onClick={() => setCreating(true)}>+ {t('lists.create')}</button>
      </div>
      <div className="gold-line my-6" />
      {loading ? <Spinner label={t('common.loading')} /> : error ? (
        <ErrorBlock message={error} onRetry={load} retryLabel={t('common.retry')} />
      ) : lists.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={<span className="text-4xl">☰</span>}
            title={t('lists.empty')}
            text={t('lists.emptyHint')}
            action={<button type="button" className="btn-gold px-6 py-2.5" onClick={() => setCreating(true)}>{t('lists.create')}</button>}
          />
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {lists.map((pl) => (
            <div key={pl.id} className="panel flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-display text-2xl text-stone-50">{pl.name}</h3>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {t('lists.has', { n: pl.items.length })} · {formatDate(pl.createdAt)}
                  </p>
                </div>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setDeleting(pl)} aria-label={t('common.delete')}>✕</button>
              </div>
              {pl.items.length === 0 ? (
                <p className="mt-5 rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-stone-500">
                  {t('lists.emptyList')}
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {pl.items.slice(0, 8).map((c) => (
                    <Link key={c.itemId} to={c.kind === 'movie' ? `/films/${c.slug}` : `/series/${c.slug}`} className="block overflow-hidden rounded-lg">
                      <img src={posterUrl(c, 'fr')} alt={c.title} loading="lazy" className="aspect-[2/3] w-full object-cover transition-transform duration-500 hover:scale-105" />
                    </Link>
                  ))}
                </div>
              )}
              <div className="mt-auto flex items-center justify-between pt-4">
                <span className="text-xs text-stone-500">{t('lists.added')}</span>
                <button type="button" className="btn-outline btn-sm" onClick={() => navigate(`/listes/${pl.id}`)}>
                  {t('common.viewAll')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title={t('lists.addTitle')}>
        <div className="space-y-4">
          <label className="block">
            <span className="label">{t('lists.newName')}</span>
            <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} autoFocus placeholder={t('lists.name')} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost btn-sm" onClick={() => setCreating(false)}>{t('common.cancel')}</button>
            <button type="button" className="btn-gold btn-sm" onClick={createList} disabled={busy || !newName.trim()}>
              {busy ? <Spinner size="sm" /> : t('lists.create')}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title={t('common.delete')}
        text={t('lists.deleteConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        danger
        onConfirm={removeList}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

export function ListDetailPage() {
  const { id = '' } = useParams();
  const { t, profile, http, toast } = useApp();
  const [lists, setLists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyItem, setBusyItem] = useState('');

  const load = useCallback(() => {
    if (!profile) { setLoading(false); return; }
    setLoading(true); setError('');
    http.get<{ items: Playlist[] }>('/playlists')
      .then((r) => setLists(r.items || []))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [http, profile]);

  useEffect(() => { load(); }, [load, id]);

  const list = useMemo(() => lists.find((p) => p.id === id) || null, [lists, id]);

  async function removeItem(itemId: string) {
    setBusyItem(itemId);
    try {
      await http.del(`/playlists/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`);
      setLists((cur) => cur.map((p) => (p.id === id ? { ...p, items: p.items.filter((x) => x.itemId !== itemId) } : p)));
      toast(t('lists.removeItem'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusyItem('');
    }
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <SectionTitle>{t('lists.title')}</SectionTitle>
        <div className="panel mt-8"><AuthWall text={t('common.loginRequiredText')} /></div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to="/listes" className="text-xs uppercase tracking-[0.2em] text-gold-300 hover:text-gold-100">← {t('lists.title')}</Link>
          <h1 className="mt-1 font-display text-3xl text-stone-50">{list?.name || t('lists.selectTitle')}</h1>
          {list && <p className="mt-1 text-xs text-stone-500">{t('lists.has', { n: list.items.length })}</p>}
        </div>
      </div>
      <div className="gold-line my-6" />
      {loading ? <Spinner label={t('common.loading')} /> : error ? (
        <ErrorBlock message={error} onRetry={load} retryLabel={t('common.retry')} />
      ) : !list ? (
        <div className="panel">
          <EmptyState title={t('lists.selectTitle')} text={t('lists.emptyHint')} action={<Link to="/listes" className="btn-gold px-6 py-2.5">{t('lists.title')}</Link>} />
        </div>
      ) : list.items.length === 0 ? (
        <div className="panel">
          <EmptyState icon={<span className="text-4xl">☰</span>} title={t('lists.empty')} text={t('lists.emptyHint')} action={<Link to="/films" className="btn-gold px-6 py-2.5">{t('favorites.explore')}</Link>} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {list.items.map((c) => (
            <div key={c.itemId} className="relative">
              <PosterCard card={c} />
              <button type="button" className="btn-danger btn-sm absolute right-1.5 top-1.5 !px-2 !py-1 text-[10px]" onClick={() => removeItem(c.itemId)} disabled={busyItem === c.itemId}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export { LandscapeCard };
