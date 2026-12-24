import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../store';
import { UI_LANGS } from '../i18n';
import { avatarGlyph, cx } from '../lib/format';

export function FoxMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="foxGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="45%" stopColor="#f0c14b" />
          <stop offset="100%" stopColor="#a6761a" />
        </linearGradient>
      </defs>
      <path
        d="M6 6 L24 18 H40 L58 6 L54 34 C52 48 44 56 32 60 C20 56 12 48 10 34 Z"
        fill="url(#foxGold)"
        stroke="#1b1305"
        strokeWidth="1.5"
      />
      <path d="M20 30 L27 36 L22 40 Z M44 30 L37 36 L42 40 Z" fill="#120c03" />
      <path d="M32 44 L26 50 H38 Z" fill="#120c03" />
    </svg>
  );
}

function useOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return ref;
}

function LangMenu({ compact }: { compact?: boolean }) {
  const { lang, setLang } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useOutside(() => setOpen(false));
  const current = UI_LANGS.find((l) => l.code === lang);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cx('btn-ghost gap-1.5 text-xs', compact && 'px-2')}
        aria-label="Language"
        aria-expanded={open}
      >
        <span aria-hidden="true">🌐</span>
        <span className="font-semibold uppercase tracking-widest">{lang}</span>
      </button>
      {open && (
        <div className="panel absolute end-0 z-50 mt-2 w-56 overflow-hidden p-1.5 fade-in">
          {UI_LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => { setLang(l.code); setOpen(false); }}
              className={cx(
                'flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition',
                l.code === lang ? 'bg-gold-500/20 text-gold-100' : 'text-stone-300 hover:bg-white/5 hover:text-gold-100',
              )}
            >
              <span>{l.native}</span>
              <span className="text-[10px] uppercase tracking-widest text-stone-500">{l.code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SearchBox({ onDone }: { onDone?: () => void }) {
  const { t } = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = q.trim();
    navigate(clean ? `/recherche?q=${encodeURIComponent(clean)}` : '/recherche');
    onDone?.();
  };
  return (
    <form onSubmit={submit} className="relative" role="search">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('common.search')}
        className="input peer w-full pe-9 sm:w-56"
        aria-label={t('common.search')}
      />
      <button type="submit" className="absolute end-2 top-1/2 -translate-y-1/2 text-gold-300/80 hover:text-gold-200" aria-label={t('common.search')}>
        ⌕
      </button>
    </form>
  );
}

function ProfileMenu() {
  const { profile, account, logout, t } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useOutside(() => setOpen(false));
  const navigate = useNavigate();
  const isAdmin = account?.role === 'admin' || profile?.role === 'admin';
  const item = (to: string, label: string, icon: string) => (
    <Link to={to} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-stone-200 hover:bg-white/5 hover:text-gold-100">
      <span aria-hidden="true" className="w-4 text-center">{icon}</span>{label}
    </Link>
  );
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 rounded-full border border-gold-500/30 bg-black/50 p-0.5 pe-3 transition hover:border-gold-400/70">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-gold-300 to-gold-600 text-sm text-black">
          {avatarGlyph(profile?.avatar || 'gold')}
        </span>
        <span className="hidden max-w-24 truncate text-xs font-semibold text-gold-100 sm:block">{profile?.name}</span>
      </button>
      {open && (
        <div className="panel absolute end-0 z-50 mt-2 w-60 p-1.5 fade-in">
          <div className="px-3 py-2">
            <div className="truncate text-sm font-semibold text-gold-100">{profile?.name}</div>
            <div className="truncate text-[11px] text-stone-500">{account?.email}</div>
          </div>
          <div className="my-1 h-px bg-white/10" />
          {item('/profils', 'Profils', '◉')}
          {item('/favoris', t('nav.favorites'), '♥')}
          {item('/historique', t('history.title'), '↺')}
          {item('/listes', t('lists.title'), '≡')}
          {item('/parametres', t('nav.settings'), '⚙')}
          {isAdmin && item('/admin', 'Administration', '✦')}
          <div className="my-1 h-px bg-white/10" />
          <button
            type="button"
            onClick={() => { setOpen(false); void logout().then(() => navigate('/')); }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-red-300 hover:bg-red-500/10"
          >
            <span aria-hidden="true" className="w-4 text-center">⏻</span>Déconnexion
          </button>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const { t, config, profile, booting, account } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const catsRef = useOutside(() => setCatsOpen(false));
  const location = useLocation();
  const categories = config?.categories || [];
  const isAdmin = account?.role === 'admin' || profile?.role === 'admin';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => { setMobile(false); setCatsOpen(false); }, [location.pathname]);

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    cx(
      'relative whitespace-nowrap px-2 py-1 text-[13px] font-medium transition-colors',
      isActive ? 'text-gold-200' : 'text-stone-300 hover:text-gold-100',
    );
  const navItems: { to: string; label: string }[] = [
    { to: '/', label: t('nav.home') },
    { to: '/films', label: t('browse.films') },
    { to: '/series', label: t('common.series') },
    { to: '/categories', label: 'Catégories' },
    { to: '/recherche', label: t('common.search') },
  ];

  return (
    <header
      className={cx(
        'sticky top-0 z-50 border-b transition-all duration-500',
        scrolled ? 'border-gold-500/20 bg-black/85 shadow-[0_10px_40px_-20px_rgba(240,193,75,0.5)] backdrop-blur-xl' : 'border-transparent bg-gradient-to-b from-black/90 to-black/20 backdrop-blur-md',
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-4 px-4 sm:px-6">
        <Link to="/" className="group flex shrink-0 items-center gap-2.5" aria-label="FOX MOVIE">
          <FoxMark className="h-9 w-9 drop-shadow-[0_0_12px_rgba(240,193,75,0.45)] transition-transform duration-500 group-hover:scale-110" />
          <span className="leading-none">
            <span className="block font-display text-xl font-bold tracking-[0.18em] gold-text sm:text-2xl">FOX MOVIE</span>
            <span className="hidden text-[8px] uppercase tracking-[0.42em] text-gold-200/60 md:block">The World of Entertainment</span>
          </span>
        </Link>

        <nav className="ms-4 hidden items-center gap-1 lg:flex" aria-label="Navigation principale">
          {navItems.slice(0, 3).map((it) => (
            <NavLink key={it.to} to={it.to} end={it.to === '/'} className={linkCls}>{it.label}</NavLink>
          ))}
          <div className="relative" ref={catsRef}>
            <button type="button" onClick={() => setCatsOpen((v) => !v)} className="px-2 py-1 text-[13px] font-medium text-stone-300 transition-colors hover:text-gold-100" aria-expanded={catsOpen}>
              Catégories ▾
            </button>
            {catsOpen && (
              <div className="panel absolute start-0 z-50 mt-3 grid w-[520px] grid-cols-2 gap-1 p-2 fade-in">
                {categories.map((c) => (
                  <Link key={c.id} to={`/categorie/${c.slug}`} onClick={() => setCatsOpen(false)} className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm text-stone-200 hover:bg-gold-500/10 hover:text-gold-100">
                    <span className="truncate">{c.name}</span>
                    {typeof c.count === 'number' && <span className="text-[10px] text-stone-500">{c.count}</span>}
                  </Link>
                ))}
                {!categories.length && <span className="p-3 text-sm text-stone-500">—</span>}
              </div>
            )}
          </div>
        </nav>

        <div className="ms-auto flex items-center gap-2">
          <div className="hidden md:block"><SearchBox /></div>
          <LangMenu />
          <Link to="/favoris" className="btn-ghost hidden px-2 text-base text-gold-200/90 sm:inline-flex" aria-label={t('nav.favorites')} title={t('nav.favorites')}>♥</Link>
          {isAdmin && <Link to="/admin" className="btn-ghost hidden px-2 text-xs sm:inline-flex">Admin</Link>}
          {profile ? <ProfileMenu /> : !booting ? (
            <Link to="/connexion" className="btn-gold whitespace-nowrap text-xs sm:text-[13px]">{t('nav.login')}</Link>
          ) : <div className="h-8 w-24 animate-pulse rounded-full bg-white/10" />}
          <button
            type="button"
            className="btn-ghost px-2 text-lg lg:hidden"
            onClick={() => setMobile((v) => !v)}
            aria-label="Menu"
            aria-expanded={mobile}
          >
            {mobile ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {mobile && (
        <div className="max-h-[80vh] overflow-y-auto border-t border-gold-500/15 bg-black/95 px-4 py-4 backdrop-blur-xl lg:hidden fade-in">
          <SearchBox onDone={() => setMobile(false)} />
          <div className="mt-4 flex flex-col gap-1">
            {navItems.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.to === '/'} onClick={() => setMobile(false)} className={({ isActive }) => cx('rounded-lg px-3 py-2 text-sm', isActive ? 'bg-gold-500/15 text-gold-100' : 'text-stone-200 hover:bg-white/5')}>
                {it.label}
              </NavLink>
            ))}
          </div>
          <div className="mt-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-300/70">Catégories</div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            {categories.map((c) => (
              <Link key={c.id} to={`/categorie/${c.slug}`} onClick={() => setMobile(false)} className="rounded-lg px-3 py-2 text-sm text-stone-200 hover:bg-gold-500/10">
                {c.name}
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4">
            {profile ? (
              <>
                <Link to="/profils" className="btn-outline btn-sm" onClick={() => setMobile(false)}>Profils</Link>
                <Link to="/favoris" className="btn-outline btn-sm" onClick={() => setMobile(false)}>{t('nav.favorites')}</Link>
                <Link to="/historique" className="btn-outline btn-sm" onClick={() => setMobile(false)}>{t('history.title')}</Link>
                <Link to="/listes" className="btn-outline btn-sm" onClick={() => setMobile(false)}>{t('lists.title')}</Link>
                <Link to="/parametres" className="btn-outline btn-sm" onClick={() => setMobile(false)}>{t('nav.settings')}</Link>
                {isAdmin && <Link to="/admin" className="btn-outline btn-sm" onClick={() => setMobile(false)}>Administration</Link>}
              </>
            ) : (
              <Link to="/connexion" className="btn-gold btn-sm" onClick={() => setMobile(false)}>{t('nav.login')}</Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  const { t, config } = useApp();
  const categories = config?.categories || [];
  return (
    <footer className="relative mt-20 border-t border-gold-500/20 bg-gradient-to-b from-black to-[#120c04]">
      <div className="mx-auto grid max-w-[1500px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-3">
            <FoxMark className="h-10 w-10" />
            <div>
              <div className="font-display text-2xl tracking-[0.18em] gold-text">FOX MOVIE</div>
              <div className="text-[10px] uppercase tracking-[0.4em] text-gold-200/60">{t('brand.slogan')}</div>
            </div>
          </div>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-stone-400">{t('footer.tagline')}</p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-gold-500/30 bg-gold-500/10 px-4 py-1.5 text-xs font-semibold text-gold-100">
            <span aria-hidden="true">✦</span>{t('footer.free')}
          </p>
        </div>
        <div>
          <h4 className="mb-3 text-[11px] font-bold uppercase tracking-[0.26em] text-gold-300/80">Explorer</h4>
          <ul className="space-y-2 text-sm text-stone-400">
            <li><Link to="/films" className="hover:text-gold-100">{t('browse.films')}</Link></li>
            <li><Link to="/series" className="hover:text-gold-100">{t('common.series')}</Link></li>
            <li><Link to="/recherche" className="hover:text-gold-100">{t('common.search')}</Link></li>
            <li><Link to="/favoris" className="hover:text-gold-100">{t('nav.favorites')}</Link></li>
            <li><Link to="/profils" className="hover:text-gold-100">Profils</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-[11px] font-bold uppercase tracking-[0.26em] text-gold-300/80">Catégories</h4>
          <ul className="space-y-2 text-sm text-stone-400">
            {categories.slice(0, 7).map((c) => (
              <li key={c.id}><Link to={`/categorie/${c.slug}`} className="hover:text-gold-100">{c.name}</Link></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/5 px-5 py-5 text-center text-[11px] text-stone-600 sm:px-8">
        © {new Date().getFullYear()} FOX MOVIE — {t('brand.slogan')} · {t('brand.freeNote')}
      </div>
    </footer>
  );
}

export function ToastHost() {
  const { toasts } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-5 start-1/2 z-[200] flex w-[min(92vw,400px)] -translate-x-1/2 flex-col gap-2 rtl:translate-x-1/2" aria-live="polite">
      {toasts.map((tst) => (
        <div
          key={tst.id}
          className={cx(
            'pointer-events-auto rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-md fade-up',
            tst.kind === 'error' ? 'border-red-500/40 bg-red-950/80 text-red-100' : tst.kind === 'success' ? 'border-gold-500/40 bg-[#1a1407]/90 text-gold-100' : 'border-white/15 bg-black/85 text-stone-200',
          )}
        >
          {tst.message}
        </div>
      ))}
    </div>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return <main className="mx-auto min-h-[60vh] w-full max-w-[1500px] px-4 pt-6 sm:px-6 lg:px-8">{children}</main>;
}
