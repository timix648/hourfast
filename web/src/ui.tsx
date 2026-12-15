import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, Shift, watchShift } from './api';

export function Page({ children, wide, mock, title }: { children: ReactNode; wide?: boolean; mock?: boolean; title?: string }) {
  useEffect(() => { document.title = title ? `${title} · Hourfast` : 'Hourfast'; }, [title]);
  return (
    <div className={wide ? 'page wide' : 'page'}>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <Link to="/" className="mark" aria-label="Hourfast home">Hourfast</Link>
        <span className="tags">
          {mock && <span className="tag">Demo data</span>}
          <span className="tag">Test money</span>
        </span>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
    </div>
  );
}

export function Loading({ what = 'Loading' }: { what?: string }) {
  return <p className="quiet loading" role="status">{what}<span className="dots" aria-hidden="true" /></p>;
}

export function Problem({ error, retry }: { error: Error | string; retry?: () => void }) {
  const msg = typeof error === 'string' ? error : error.message;
  return (
    <div className="problem" role="alert">
      <p>{msg}</p>
      {retry && <button className="btn ghost" onClick={retry}>Try again</button>}
    </div>
  );
}

/** A button that runs an async action, shows it is busy, and reports the error beside it. */
export function Action({ onRun, children, kind = 'main', disabled, busyText }:
  { onRun: () => Promise<unknown>; children: ReactNode; kind?: 'main' | 'ghost' | 'danger'; disabled?: boolean; busyText?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  return (
    <div className="action">
      <button className={'btn ' + kind} disabled={disabled || busy} aria-busy={busy}
        onClick={async () => {
          setBusy(true); setErr(null);
          try { await onRun(); } catch (e) { if (live.current) setErr((e as Error).message); }
          finally { if (live.current) setBusy(false); }
        }}>
        {busy ? busyText || 'One moment' : children}
      </button>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}

/** Follows one shift live. */
export function useShift(id: string | undefined) {
  const [shift, setShift] = useState<Shift | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!id) return;
    setError(null);
    return watchShift(id, s => { setShift(s); setError(null); }, e => setError(e));
  }, [id, nonce]);
  return { shift, setShift, error, retry: () => setNonce(n => n + 1) };
}

/** Some changes (like a payment being made ready) send no live update, so check every 3 seconds while waiting on one. */
export function usePollWhile(id: string, on: boolean, onShift: (s: Shift) => void) {
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => { api.get(id).then(r => onShift(r.shift), () => {}); }, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, on]);
}

export function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="btn ghost small" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* user can select the text */ }
    }}>
      <span aria-live="polite">{done ? 'Copied' : label}</span>
    </button>
  );
}

/** Ticks once a second, for countdowns. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
