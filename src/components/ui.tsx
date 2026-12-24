import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx, formatScore } from '../lib/format';

export function Spinner({ label, size = 'md' }: { label?: string; size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-14 w-14' : 'h-9 w-9';
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center" role="status" aria-live="polite">
      <div className={cx('relative', dim)}>
        <div className="absolute inset-0 rounded-full border-2 border-gold-500/20" />
        <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-gold-300 border-r-gold-500 animate-spin" />
      </div>
      <span className="text-xs uppercase tracking-[0.24em] text-gold-200/80">{label || 'FOX MOVIE'}</span>
    </div>
  );
}

export function FullScreenLoader({ label }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-5">
        <div className="relative h-20 w-20">
          <div className="absolute inset-0 rounded-full border border-gold-500/25" />
          <div className="absolute inset-2 rounded-full border border-gold-500/15" />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-gold-300 animate-spin" />
          <div className="absolute inset-0 flex items-center justify-center font-display text-2xl gold-text">F</div>
        </div>
        <div className="font-display text-xl gold-text">FOX MOVIE</div>
        {label && <div className="text-xs uppercase tracking-[0.28em] text-stone-400">{label}</div>}
      </div>
    </div>
  );
}

export function ErrorBlock({ message, onRetry, retryLabel }: { message: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div className="panel mx-auto my-10 max-w-lg p-8 text-center fade-up">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-red-500/40 bg-red-500/10 text-2xl text-red-300">!</div>
      <p className="text-sm text-stone-300">{message}</p>
      {onRetry && (
        <button type="button" className="btn-outline mt-5" onClick={onRetry}>{retryLabel || 'Réessayer'}</button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="panel mx-auto my-8 flex max-w-xl flex-col items-center gap-4 p-10 text-center fade-up">
      <div className="flex h-16 w-16 items-center justify-center rounded-full border border-gold-500/30 bg-gold-500/10 text-2xl text-gold-200">
        {icon || '✦'}
      </div>
      <h3 className="font-display text-2xl text-gold-100">{title}</h3>
      {text && <p className="max-w-md text-sm leading-relaxed text-stone-400">{text}</p>}
      {action}
    </div>
  );
}

export function Rating({ value, className }: { value?: number | null; className?: string }) {
  const s = formatScore(value);
  if (!s) return null;
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border border-gold-500/40 bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-gold-200', className)}>
      <span className="text-gold-400">★</span>{s}
    </span>
  );
}

export function Badge({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'dark' | 'red' | 'green' }) {
  const tones = {
    gold: 'border-gold-500/50 bg-gold-500/15 text-gold-100',
    dark: 'border-white/15 bg-black/65 text-stone-200',
    red: 'border-red-500/50 bg-red-500/15 text-red-200',
    green: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200',
  };
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]', tones[tone])}>
      {children}
    </span>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm fade-in sm:items-center" onMouseDown={(e) => { if (e.target === ref.current) onClose(); }} ref={ref}>
      <div className={cx('panel relative my-8 w-full p-6 scale-in', wide ? 'max-w-3xl' : 'max-w-lg')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3 className="font-display text-2xl gold-text">{title}</h3>
          <button type="button" onClick={onClose} className="btn-ghost btn-sm" aria-label="Fermer">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Pagination({ page, totalPages, onChange, label }: { page: number; totalPages: number; onChange: (p: number) => void; label?: string }) {
  if (totalPages <= 1) return null;
  const nums: (number | '…')[] = [];
  const push = (n: number | '…') => { if (nums[nums.length - 1] !== n) nums.push(n); };
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) push(i);
    else push('…');
  }
  return (
    <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label={label || 'Pagination'}>
      <button type="button" className="btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>‹</button>
      {nums.map((n, i) => n === '…' ? (
        <span key={`e${i}`} className="px-2 text-stone-500">…</span>
      ) : (
        <button key={n} type="button" onClick={() => onChange(n)} className={cx('h-9 min-w-9 rounded-full px-3 text-sm font-semibold transition', n === page ? 'btn-gold' : 'border border-white/10 text-stone-300 hover:border-gold-500/50 hover:text-gold-200')}>
          {n}
        </button>
      ))}
      <button type="button" className="btn-outline btn-sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>›</button>
    </nav>
  );
}

export function ConfirmDialog({ open, title, text, confirmLabel, cancelLabel, onConfirm, onCancel, danger }: {
  open: boolean; title: string; text?: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onCancel: () => void; danger?: boolean;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      {text && <p className="text-sm leading-relaxed text-stone-300">{text}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" className="btn-ghost" onClick={onCancel}>{cancelLabel}</button>
        <button type="button" className={cx(danger ? 'btn-danger' : 'btn-gold')} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}

export function useDebounced<T>(value: T, delay = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={cx('h-1 w-full overflow-hidden rounded-full bg-white/10', className)}>
      <div className="h-full rounded-full bg-gradient-to-r from-gold-600 via-gold-400 to-gold-200" style={{ width: `${pct}%` }} />
    </div>
  );
}
