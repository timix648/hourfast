import { onElsewhere } from './wallet';
import { Logo } from './Logo';
import { serverNow } from './clock';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { api, ApiError, Shift, watchShift } from './api';

export const GITHUB = 'https://github.com/timix648/hourfast';

/** Wide pages (overviews, the firm) get the menu and footer. Narrow ones (the worker's phone) keep to one job. */
export function Page({ children, wide, mock, title }: { children: ReactNode; wide?: boolean; mock?: boolean; title?: string }) {
  useEffect(() => { document.title = title ? `${title}, Hourfast` : 'Hourfast'; }, [title]);
  return (
    <div className={wide ? 'page wide' : 'page'}>
      <a className="skip" href="#main">Skip to content</a>
      <ElsewhereNotice />
      <header className="top">
        <Link to="/" className="mark"><Logo size={28} wind />Hourfast</Link>
        {wide && (
          <nav className="nav" aria-label="Main">
            <NavLink to="/proof">Every run</NavLink>
            <NavLink to="/break">Try to break it</NavLink>
            <NavLink to="/firm/new">Post a shift</NavLink>
            <NavLink to="/firm" end className="nav-wide-only">Your shifts</NavLink>
          </nav>
        )}
        <span className="tags">
          {mock && <span className="tag">Demo data</span>}
          <span className="tag">Test money</span>
          <NavLink className="icon-btn" to="/my-wallet" aria-label="My wallet" title="My wallet">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3" /><rect x="4" y="7.5" width="16" height="12" rx="2.5" /><circle cx="16" cy="13.5" r="1.3" fill="currentColor" stroke="none" /></svg>
          </NavLink>
          <ThemeSwitch />
        </span>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
      {wide && (
        <footer className="foot">
          <span className="mark"><Logo size={18} />Hourfast</span>
          <a href={GITHUB} rel="noreferrer">Code on GitHub</a>
          <a href="/api/evidence">Evidence file</a>
          <Link to="/proof">Every run</Link>
          <Link to="/my-wallet">My wallet</Link>
          <Link to="/my-wallet#new-phone">Lost your phone?</Link>
          <Link to="/firm">Firms: your shifts</Link>
          <span className="note-end">Test money only. Nothing here has value.</span>
        </footer>
      )}
    </div>
  );
}

export const prefersStill = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Counts a number up from where it was to where it is now, so a change in money is seen, not just shown. */
export function useCountUp(target: number, ms = 900) {
  const [n, setN] = useState(() => (prefersStill() ? target : 0));
  const from = useRef(n);
  useEffect(() => {
    if (prefersStill()) { setN(target); return; }
    const start = performance.now(), a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms), v = Math.round(a + (target - a) * (1 - Math.pow(1 - k, 3)));
      from.current = v; setN(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return n;
}

/** A "+$24 paid" note that rises once when money lands, then goes. */
export function useLanded() {
  const [note, setNote] = useState<{ text: string; key: number } | null>(null);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 4300);
    return () => clearTimeout(t);
  }, [note]);
  const show = (text: string) => setNote({ text, key: Date.now() });
  const el = note ? <p key={note.key} className="landed" role="status">{note.text}</p> : null;
  return { show, el };
}

/** An arrow for main buttons, drawn, not a font glyph. */
export function Arrow() {
  return (
    <span className="arrow" aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </span>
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
  { onRun: () => Promise<unknown>; children: ReactNode; kind?: 'main' | 'go' | 'ghost' | 'danger'; disabled?: boolean; busyText?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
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

/** Light by default; a small switch for dark, remembered on this device. */
function ThemeSwitch() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const flip = () => {
    const next = !dark; setDark(next);
    if (next) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('hf.theme', next ? 'dark' : 'light'); } catch { /* private tab */ }
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', next ? '#141311' : '#f4f1ea');
  };
  return (
    <button type="button" className="theme-switch icon-btn" onClick={flip} aria-pressed={dark} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
      {dark ? (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" /><g stroke="currentColor" strokeWidth="2" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map(a => <line key={a} x1="12" y1="2.5" x2="12" y2="4.5" transform={`rotate(${a} 12 12)`} />)}</g></svg>
      ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="currentColor" /></svg>
      )}
    </button>
  );
}

/** Shown when another tab took the wallet: only one tab can use it at a time. */
function ElsewhereNotice() {
  const [on, setOn] = useState(false);
  useEffect(() => onElsewhere(setOn), []);
  if (!on) return null;
  return (
    <div className="elsewhere" role="alertdialog" aria-labelledby="else-h" aria-describedby="else-p">
      <div className="elsewhere-card">
        <h2 id="else-h" className="sub">Hourfast is open in <span className="it">another tab.</span></h2>
        <p id="else-p">Your wallet works in one tab at a time, so we paused it here. Your pay is safe.</p>
        <button className="btn go" onClick={() => location.reload()}>Use it here</button>
      </div>
    </div>
  );
}

/** One working choice and the ones on the way, greyed out, so people see where bank and mobile money will go. */
export function PayChoices({ legend, name, current, note, soon }: { legend: string; name: string; current: string; note: ReactNode; soon: string[] }) {
  return (
    <fieldset className="mode pay-choices">
      <legend>{legend}</legend>
      <label className="on"><input type="radio" name={name} checked readOnly /><span><b>{current}</b> {note}</span></label>
      {soon.map(x => (
        <label key={x} className="soon"><input type="radio" name={name} disabled /><span><b>{x}</b> <span className="soon-tag">Coming soon</span></span></label>
      ))}
    </fieldset>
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

/** Some changes (like a payment being made ready) send no live update, so check every 3 seconds while waiting on one.
 *  Not while the tab is hidden: that only spends the worker's mobile data. */
export function usePollWhile(id: string, on: boolean, onShift: (s: Shift) => void) {
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') api.get(id).then(r => onShift(r.shift), () => {}); }, 3000);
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
  const [now, setNow] = useState(serverNow);
  useEffect(() => { const t = setInterval(() => setNow(serverNow()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** A QR code drawn as SVG, so it needs no image permission from the site's content policy. */
export function QR({ text, label }: { text: string; label: string }) {
  const q = qrcode(0, 'L'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return (
    <svg className="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" /><path d={d} fill="#161513" />
    </svg>
  );
}

/** The wallet SDK lets one tab use the wallet at a time, and a phone can freeze a background tab while it holds it. If opening
 *  takes this long, say so plainly instead of spinning. */
export const OTHER_TAB = 'Still opening. Hourfast may be open in another tab on this phone: close the other Hourfast tabs, then reload this page.';
export function useSlow(active: boolean, ms = 20000): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => { setSlow(false); if (!active) return; const t = setTimeout(() => setSlow(true), ms); return () => clearTimeout(t); }, [active, ms]);
  return slow;
}
