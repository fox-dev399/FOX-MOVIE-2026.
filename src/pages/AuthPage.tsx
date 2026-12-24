import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../store';
import { ApiError } from '../lib/api';
import { Spinner } from '../components/ui';

type Mode = 'login' | 'register';
type RegisterInputLike = { email: string; password: string; name: string; country?: string };

export function AuthPage({ mode }: { mode: Mode }) {
  const { t, login, register, config, toast, account } = useApp();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } | null };
  const from = location.state?.from || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isReg = mode === 'register';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (isReg) {
      if (!name.trim()) { setError(t('auth.nameRequired')); return; }
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError(t('auth.emailInvalid')); return; }
      if (password.length < 8) { setError(t('auth.passwordShort')); return; }
    } else if (!email.trim() || !password) {
      setError(t('auth.invalid'));
      return;
    }
    setBusy(true);
    try {
      if (isReg) includeRegister();
      else await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t('errors.generic');
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  // Le store expose register(input) ; on garde un adaptateur unique pour éviter
  // toute divergence de signature entre les deux formulaires.
  async function includeRegister() {
    const input = { email: email.trim(), password, name: name.trim() } as RegisterInputLike;
    if (country) { (input as RegisterInputLike & { country: string }).country = country; }
    await register(input as Parameters<typeof register>[0]);
  }

  async function useDemo(kind: 'user' | 'admin') {
    setError('');
    setBusy(true);
    try {
      const creds = kind === 'admin'
        ? { email: 'admin@foxmovie.app', password: 'FoxMovie-Admin-2026' }
        : { email: 'demo@foxmovie.app', password: 'FoxMovie-Demo-2026' };
      await login(creds.email, creds.password);
      toast(t('auth.welcome'), 'success');
      navigate(kind === 'admin' ? '/admin' : from, { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t('errors.generic');
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  if (account) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <h1 className="font-display text-3xl gold-text">{t('auth.welcome')}</h1>
        <p className="mt-3 text-stone-300">{account.name}</p>
        <Link to="/" className="btn-gold mt-6 inline-flex px-6 py-3">{t('nav.home')}</Link>
      </div>
    );
  }

  return (
    <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-10 px-4 py-10 lg:flex-row lg:items-stretch">
      <div className="hidden flex-1 flex-col justify-center lg:flex">
        <p className="text-[11px] uppercase tracking-[0.4em] text-gold-300/80">{t('brand.slogan')}</p>
        <h1 className="mt-4 font-display text-5xl leading-tight text-white">
          FOX <span className="gold-text">MOVIE</span>
        </h1>
        <p className="mt-4 max-w-md text-stone-300">{isReg ? t('auth.registerSubtitle') : t('auth.loginSubtitle')}</p>
        <div className="mt-8 space-y-3 text-sm text-stone-300">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 text-gold-300">✦</span>
            <div>
              <div className="font-semibold text-stone-100">{t('brand.free')}</div>
              <div className="text-stone-400">{t('brand.freeNote')}</div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="mt-0.5 text-gold-300">✦</span>
            <div>
              <div className="font-semibold text-stone-100">{t('detail.availableAudio')}</div>
              <div className="text-stone-400">{t('detail.availableSubs')}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="panel w-full max-w-md p-6 sm:p-8">
        <h2 className="font-display text-2xl text-white">{isReg ? t('auth.registerTitle') : t('auth.loginTitle')}</h2>
        <p className="mt-1 text-sm text-stone-400">{isReg ? t('auth.registerSubtitle') : t('auth.loginSubtitle')}</p>

        <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
          {isReg && (
            <Field label={t('auth.name')}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} placeholder={t('auth.name')} />
            </Field>
          )}
          <Field label={t('auth.email')}>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
          </Field>
          <Field label={t('auth.password')}>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={isReg ? 'new-password' : 'current-password'} placeholder="••••••••" />
          </Field>
          {isReg && countryOptions(config) && (
            <Field label={t('auth.country')}>
              <select className="input" value={country} onChange={(e) => setCountry(e.target.value)}>
                {countryOptions(config)}
              </select>
            </Field>
          )}
          {error && (
            <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">{error}</div>
          )}
          <button className="btn-gold w-full px-5 py-3 text-sm font-semibold uppercase tracking-[0.2em]" type="submit" disabled={busy}>
            {busy ? <Spinner size="sm" /> : (isReg ? t('auth.registerBtn') : t('auth.loginBtn'))}
          </button>
        </form>

        <div className="mt-5 text-sm text-stone-400">
          {isReg ? (
            <span>{t('auth.haveAccount')} <Link className="gold-text underline-offset-2 hover:underline" to="/connexion" state={location.state}>{t('nav.login')}</Link></span>
          ) : (
            <span>{t('auth.noAccount')} <Link className="gold-text underline-offset-2 hover:underline" to="/inscription" state={location.state}>{t('nav.register')}</Link></span>
          )}
        </div>
        <p className="mt-2 text-xs text-gold-300/80">{t('auth.freeNote')}</p>

        <div className="mt-6 border-t border-white/10 pt-5">
          <div className="text-[11px] uppercase tracking-[0.3em] text-stone-500">{t('auth.demoAccounts')}</div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" className="btn-outline px-3 py-2.5 text-xs" onClick={() => useDemo('user')} disabled={busy}>
              {t('auth.userDemo')}
            </button>
            <button type="button" className="btn-outline px-3 py-2.5 text-xs" onClick={() => useDemo('admin')} disabled={busy}>
              {t('auth.adminDemo')}
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-stone-500">
          <Link to="/" className="hover:text-stone-300">{t('common.back')}</Link>
        </p>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] uppercase tracking-[0.25em] text-stone-400">{label}</span>
      {children}
    </label>
  );
}

function countryOptions(config: ReturnType<typeof useApp>['config']): ReactNode {
  const countries = config?.countries;
  if (!countries || !countries.length) return '';
  return [
    <option key="__any" value="">{countries[0]?.name ? '—' : ''}</option>,
    ...countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>),
  ];
}
