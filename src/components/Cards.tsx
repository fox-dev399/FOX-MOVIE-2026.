import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { Card, FeaturedCard, Rail } from '../lib/types';
import { useApp } from '../store';
import type { Lang } from '../lib/types';
import { cx, formatRuntime, langName } from '../lib/format';
import { Badge, Rating, ProgressBar } from './ui';

const MICRO: Record<string, Record<Lang, string>> = {
  discover: { fr: 'Découvrir', ht: 'Dekouvri', en: 'Discover', es: 'Descubrir', pt: 'Descobrir', de: 'Entdecken', it: 'Scopri', ar: 'اكتشف' },
  viewAll: { fr: 'Tout voir', ht: 'Wè tout', en: 'View all', es: 'Ver todo', pt: 'Ver tudo', de: 'Alle ansehen', it: 'Vedi tutto', ar: 'عرض الكل' },
  play: { fr: 'Regarder', ht: 'Gade', en: 'Watch', es: 'Ver', pt: 'Assistir', de: 'Ansehen', it: 'Guarda', ar: 'شاهد' },
  episodes: { fr: 'épisodes', ht: 'epizòd', en: 'episodes', es: 'episodios', pt: 'episódios', de: 'Folgen', it: 'episodi', ar: 'حلقة' },
  seasons: { fr: 'saisons', ht: 'sezon', en: 'seasons', es: 'temporadas', pt: 'temporadas', de: 'Staffeln', it: 'stagioni', ar: 'مواسم' },
  free: { fr: '100 % gratuit', ht: '100% gratis', en: '100% free', es: '100% gratis', pt: '100% grátis', de: '100 % kostenlos', it: '100% gratis', ar: 'مجاني 100%' },
};
export function micro(key: string, lang: Lang) { return MICRO[key]?.[lang] || MICRO[key]?.fr || key; }

export function posterUrl(card: { poster?: string; id?: string; kind?: string; backdrop?: string }, lang: string, preferBackdrop = false) {
  if (preferBackdrop && card.backdrop) return card.backdrop;
  if (card.poster) return card.poster;
  if (card.backdrop) return card.backdrop;
  const kind = card.kind === 'series' ? 'series' : 'movie';
  const type = card.kind === 'series' ? 'series' : card.kind || 'movie';
  return `/api/media/${preferBackdrop ? 'backdrop' : 'poster'}/${encodeURIComponent(card.id || '')}?type=${type}&kind=${kind}&lang=${lang}`;
}

export function detailHref(card: Pick<Card, 'kind' | 'slug' | 'id'>) {
  return `/titre/${card.kind}/${encodeURIComponent(card.slug || card.id)}`;
}

export function playHref(card: Pick<Card, 'kind' | 'id'>) {
  return card.kind === 'series' ? detailHref(card) : `/regarder/movie/${encodeURIComponent(card.id)}`;
}

export function useFavoriteAction(card: Pick<Card, 'kind' | 'id'>) {
  const { profile, isFavorite, toggleFavorite, toast, t } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const active = isFavorite(card.kind, card.id);
  const toggle = async () => {
    if (!profile) {
      navigate(`/connexion?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const on = await toggleFavorite(card.kind, card.id);
      toast(on ? t('card.addedList') : t('card.favorite'), 'success');
    } catch (e) {
      toast((e as Error)?.message || t('errors.network'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return { active, toggle, busy };
}

export function FavButton({ card, className }: { card: Pick<Card, 'kind' | 'id'>; className?: string }) {
  const { active, toggle, busy } = useFavoriteAction(card);
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); void toggle(); }}
      disabled={busy}
      className={cx(
        'flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition',
        active ? 'border-gold-400 bg-gold-500/90 text-black' : 'border-white/20 bg-black/55 text-white/85 hover:border-gold-400 hover:text-gold-200',
        className,
      )}
      aria-label="Favori"
      aria-pressed={active}
      title={active ? 'Retirer des favoris' : 'Ajouter aux favoris'}
    >
      {active ? '♥' : '♡'}
    </button>
  );
}

export function PosterCard({ card, progress, badge, className }: { card: Card; progress?: number; badge?: string | null; className?: string }) {
  const { lang } = useApp();
  const href = detailHref(card);
  const img = posterUrl(card, lang);
  return (
    <Link
      to={href}
      className={cx('group card-tile relative block', className)}
      aria-label={card.title}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/5 bg-[#100d08]">
        <img
          src={img}
          alt={card.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition duration-700 will-change-transform group-hover:scale-[1.07]"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = '0.25'; }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/15 to-transparent opacity-90" />
        <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-gold-500/0 transition duration-500 group-hover:ring-gold-400/60" />
        <div className="absolute start-2 top-2 flex flex-col gap-1">
          {badge ? <Badge tone="gold">{badge}</Badge> : null}
          {card.kind === 'series' ? <Badge tone="dark">{card.subcategory || (card.categoryName || 'Série')}</Badge> : null}
        </div>
        <div className="absolute end-2 top-2 flex flex-col items-end gap-1.5 opacity-100 sm:translate-y-[-6px] sm:opacity-0 sm:transition sm:duration-300 sm:group-hover:translate-y-0 sm:group-hover:opacity-100">
          <FavButton card={card} />
        </div>
        <div className="absolute inset-x-0 bottom-0 p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-gold-200/80">
            {card.year ? <span>{card.year}</span> : null}
            {card.runtime ? <span>· {formatRuntime(card.runtime, lang)}</span> : null}
          </div>
          <h3 className="mt-0.5 line-clamp-2 font-display text-[15px] font-semibold leading-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">{card.title}</h3>
          <div className="mt-1 flex items-center gap-2">
            <Rating value={card.rating} />
          </div>
        </div>
        {typeof progress === 'number' && progress > 0.01 ? (
          <div className="absolute inset-x-0 bottom-0">
            <ProgressBar value={progress * 100} />
          </div>
        ) : null}
      </div>
    </Link>
  );
}

export function LandscapeCard({ card, progress, badge }: { card: Card; progress?: number; badge?: string | null }) {
  const { lang } = useApp();
  const href = detailHref(card);
  return (
    <Link to={href} className="group relative block w-72 shrink-0 overflow-hidden rounded-xl border border-white/5 bg-[#100d08] card-tile sm:w-80" aria-label={card.title}>
      <div className="relative aspect-video overflow-hidden">
        <img
          src={posterUrl(card, lang, true)}
          alt={card.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-transparent" />
        <div className="absolute start-2 top-2 flex gap-1.5">
          {badge && <Badge tone="gold">{badge}</Badge>}
          {card.kind === 'series' ? <Badge tone="dark">{micro('episodes', lang) && (card.subcategory || (card.categoryName || 'Série'))}</Badge> : null}
        </div>
        <div className="absolute end-2 top-2">
          <FavButton card={card} />
        </div>
        <div className="absolute inset-x-0 bottom-0 p-3">
          <h3 className="line-clamp-1 font-display text-lg font-semibold text-white">{card.title}</h3>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-gold-200/80">
            {card.year ? <span>{card.year}</span> : null}
            <Rating value={card.rating} />
            {card.categoryName ? <span className="truncate">{card.categoryName}</span> : null}
          </div>
        </div>
        {typeof progress === 'number' && progress > 0.01 ? (
          <div className="absolute inset-x-0 bottom-0"><ProgressBar value={progress * 100} /></div>
        ) : null}
      </div>
    </Link>
  );
}

const RAIL_LABELS: Record<string, Record<Lang, string>> = {
  trending: { fr: 'Tendances du moment', ht: 'Sa k ap fè bri kounye a', en: 'Trending now', es: 'Tendencias', pt: 'Em alta', de: 'Im Trend', it: 'Di tendenza', ar: 'الأكثر رواجاً' },
  newReleases: { fr: 'Nouveautés', ht: 'Sa ki nouvo', en: 'New releases', es: 'Novedades', pt: 'Novidades', de: 'Neuerscheinungen', it: 'Novità', ar: 'أحدث الإصدارات' },
  topRated: { fr: 'Mieux notés', ht: 'Pi byen note', en: 'Top rated', es: 'Mejor valoradas', pt: 'Mais bem avaliados', de: 'Bestbewertet', it: 'Più votati', ar: 'الأعلى تقييماً' },
  dramas: { fr: 'Dramas internationaux', ht: 'Drama entènasyonal', en: 'International dramas', es: 'Dramas internacionales', pt: 'Dramas internacionais', de: 'Internationale Dramen', it: 'Drama internazionali', ar: 'دراما عالمية' },
  animes: { fr: 'Animes', ht: 'Anime', en: 'Anime', es: 'Anime', pt: 'Anime', de: 'Anime', it: 'Anime', ar: 'أنمي' },
  animations: { fr: 'Animations', ht: 'Animasyon', en: 'Animation', es: 'Animación', pt: 'Animação', de: 'Animation', it: 'Animazione', ar: 'رسوم متحركة' },
  documentaries: { fr: 'Documentaires', ht: 'Dokimantè', en: 'Documentaries', es: 'Documentales', pt: 'Documentários', de: 'Dokumentationen', it: 'Documentari', ar: 'وثائقيات' },
  tv: { fr: 'Téléréalité & divertissement', ht: 'Téléréalité & divètisman', en: 'Reality & entertainment', es: 'Reality y entretenimiento', pt: 'Reality e entretenimento', de: 'Reality & Unterhaltung', it: 'Reality e intrattenimento', ar: 'برامج وترفيه' },
  editorial: { fr: 'Sélection de la rédaction', ht: 'Seleksyon redaksyon an', en: "Editor's picks", es: 'Selección editorial', pt: 'Seleção editorial', de: 'Redaktionsauswahl', it: 'Scelta della redazione', ar: 'اختيارات المحررين' },
  forYou: { fr: 'Recommandé pour vous', ht: 'Rekòmande pou ou', en: 'Recommended for you', es: 'Recomendado para ti', pt: 'Recomendado para você', de: 'Für dich empfohlen', it: 'Consigliato per te', ar: 'مقترح لك' },
  becauseYouWatched: { fr: 'Parce que vous avez regardé', ht: 'Paske ou te gade', en: 'Because you watched', es: 'Porque viste', pt: 'Porque você assistiu', de: 'Weil du gesehen hast', it: 'Perché hai visto', ar: 'لأنك شاهدت' },
  similarDramas: { fr: 'Dramas similaires', ht: 'Drama ki sanble', en: 'Similar dramas', es: 'Dramas similares', pt: 'Dramas semelhantes', de: 'Ähnliche Dramen', it: 'Drama simili', ar: 'دراما مشابهة' },
  moreLike: { fr: 'Plus de contenus similaires', ht: 'Plis kontni ki sanble', en: 'More like this', es: 'Más contenido similar', pt: 'Mais conteúdo semelhante', de: 'Ähnliche Inhalte', it: 'Altri contenuti simili', ar: 'محتوى مشابه' },
  trendingInCountry: { fr: 'Tendances dans votre pays', ht: 'Tandans nan peyi ou', en: 'Trending in your country', es: 'Tendencias en tu país', pt: 'Em alta no seu país', de: 'Trends in deinem Land', it: 'Di tendenza nel tuo paese', ar: 'رائج في بلدك' },
};

export function railLabel(rail: Rail, lang: Lang) {
  if (rail.genre?.name) return rail.genre.name;
  return RAIL_LABELS[rail.key]?.[lang] || RAIL_LABELS[rail.key]?.fr || rail.key;
}

export function railHref(rail: Rail) {
  if (rail.genre) return `/recherche?genre=${encodeURIComponent(rail.genre.slug)}`;
  switch (rail.key) {
    case 'films': return '/films';
    case 'series': case 'dramas': case 'similarDramas': return rail.key === 'series' ? '/series' : '/categorie/dramas';
    case 'animes': return '/categorie/animes';
    case 'animations': return '/categorie/animations';
    case 'documentaries': return '/categorie/documentaires';
    case 'tv': return '/categorie/tv';
    case 'trending': case 'trendingInCountry': return '/recherche?sort=popularity';
    case 'newReleases': return '/recherche?sort=recent';
    case 'topRated': return '/recherche?sort=rating';
    default: return '/recherche';
  }
}

export function RailRow({ title, href, items, layout = 'poster', seed }: { title: string; href?: string; items: Card[]; layout?: 'poster' | 'landscape'; seed?: ReactNode }) {
  const { lang } = useApp();
  const scroller = useRef<HTMLDivElement>(null);
  if (!items.length) return null;
  const scrollBy = (dir: number) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(320, el.clientWidth * 0.7), behavior: 'smooth' });
  };
  return (
    <section className="mt-10">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2.5 font-display text-xl font-semibold text-white sm:text-2xl">
            <span className="inline-block h-5 w-1 rounded-full bg-gradient-to-b from-gold-300 to-gold-600" aria-hidden="true" />
            <span className="truncate gold-text">{title}</span>
            {seed}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden gap-1 sm:flex">
            <button type="button" onClick={() => scrollBy(-1)} className="btn-ghost h-8 w-8 p-0" aria-label="Précédent">‹</button>
            <button type="button" onClick={() => scrollBy(1)} className="btn-ghost h-8 w-8 p-0" aria-label="Suivant">›</button>
          </div>
          {href && <Link to={href} className="text-xs font-semibold text-gold-300 hover:text-gold-100">{micro('viewAll', lang)} →</Link>}
        </div>
      </div>
      <div ref={scroller} className="rail-scroll flex gap-3 overflow-x-auto pb-3 sm:gap-4">
        {items.map((c) => layout === 'landscape'
          ? <LandscapeCard key={`${c.kind}:${c.id}`} card={c} />
          : <PosterCard key={`${c.kind}:${c.id}`} card={c} className="w-[142px] shrink-0 sm:w-[176px]" />)}
      </div>
    </section>
  );
}

export function Hero({ items }: { items: FeaturedCard[] }) {
  const { lang, t } = useApp();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = items.length;
  useEffect(() => {
    if (count <= 1 || paused) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), 8000);
    return () => window.clearInterval(id);
  }, [count, paused]);
  useEffect(() => { if (index >= count) setIndex(0); }, [count, index]);
  if (!count) return null;
  const feat = items[Math.min(index, count - 1)];
  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-gold-500/20 shadow-[0_30px_80px_-40px_rgba(240,193,75,0.45)]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carrousel"
    >
      <div className="relative h-[440px] w-full sm:h-[520px] lg:h-[600px]">
        <img
          key={feat.id}
          src={posterUrl(feat, lang, true)}
          alt={feat.title}
          className="absolute inset-0 h-full w-full object-cover object-center fade-in"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/10" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/40 to-transparent rtl:bg-gradient-to-l" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black to-transparent" />

        <div className="relative flex h-full flex-col justify-end p-6 sm:p-10 lg:p-14">
          <div className="max-w-2xl fade-up">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge tone="gold">✦ {feat.badge || t('brand.freeNote')}</Badge>
              {feat.categoryName && <Badge tone="dark">{feat.categoryName}</Badge>}
              {feat.subcategory && <Badge tone="dark">{feat.subcategory}</Badge>}
              <Badge tone="green">{micro('free', lang)}</Badge>
            </div>
            <h1 className="font-display text-4xl font-bold leading-[1.02] tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] sm:text-5xl lg:text-6xl">
              {feat.title}
            </h1>
            {feat.tagline && <p className="mt-2 font-display text-lg italic text-gold-200/90">{feat.tagline}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-300">
              {feat.year ? <span>{feat.year}</span> : null}
              <Rating value={feat.rating} />
              {feat.runtime ? <span>{formatRuntime(feat.runtime, lang)}</span> : null}
              {feat.originalLanguage ? <span className="uppercase tracking-wider text-gold-200/70">{langName(feat.originalLanguage)}</span> : null}
            </div>
            {feat.genres && feat.genres.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {feat.genres.slice(0, 4).map((g) => <Badge key={g.id} tone="dark">{g.name}</Badge>)}
              </div>
            )}
            {feat.overview && <p className="mt-4 line-clamp-3 max-w-xl text-sm leading-relaxed text-stone-300 sm:text-[15px]">{feat.overview}</p>}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link to={feat.kind === 'movie' ? playHref(feat) : detailHref(feat)} className="btn-gold px-6 py-3 text-base">
                <span aria-hidden="true">▶</span> {t('home.watch')}
              </Link>
              <Link to={detailHref(feat)} className="btn-outline px-5 py-3">
                {micro('discover', lang)}
              </Link>
              <div className="hidden sm:block"><FavButton card={feat} className="h-10 w-10" /></div>
            </div>
          </div>
        </div>

        <div className="absolute end-4 top-1/2 hidden -translate-y-1/2 flex-col gap-1.5 sm:flex">
          <button type="button" onClick={() => setIndex((i) => (i - 1 + count) % count)} className="btn-ghost h-9 w-9 rounded-full p-0" aria-label="Précédent">‹</button>
          <button type="button" onClick={() => setIndex((i) => (i + 1) % count)} className="btn-ghost h-9 w-9 rounded-full p-0" aria-label="Suivant">›</button>
        </div>

        {count > 1 && (
          <div className="absolute bottom-4 end-6 flex items-center gap-1.5">
            {items.map((it, i) => (
              <button
                key={it.id + i}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Slide ${i + 1}`}
                className={cx('h-1.5 rounded-full transition-all duration-500', i === index ? 'w-8 bg-gold-400' : 'w-2 bg-white/30 hover:bg-white/60')}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="mb-6">
      <div className="gold-divider mb-4" />
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        <span className="gold-text">{children}</span>
      </h1>
      {sub && <p className="mt-2 max-w-2xl text-sm text-stone-400">{sub}</p>}
    </div>
  );
}
