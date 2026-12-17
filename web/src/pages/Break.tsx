import { serverNow } from '../clock';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, saved } from '../api';
import { Action, Copy, Loading, Page, Problem, QR, useNow, useShift } from '../ui';
import { firmHeadline, firmHoldWord, FINAL, money, partRange, workerName } from '../words';
import type { Receipt, Shift } from '../api';

const KEY = 'hf.breakShift', BKEY = 'hf.borrowed.';

/** A guided page for judges: run a short real shift and try the ways it can go wrong. */
export default function Break() {
  const [id, setId] = useState<string | null>(() => localStorage.getItem(KEY));
  const wide = useWide();

  const start = (lockMode: 'all' | 'rolling') => async () => {
    const r = await api.post({ lockMode,
      firmName: 'Judge test', title: 'Waiter', place: '', startsAt: new Date(serverNow() + 30 * 60e3).toISOString(),
      blocks: 2, blockMinutes: 60, payPerBlockCents: 200, tripPayCents: 100, cutoffMinutes: 120, demoBlockSeconds: 60,
    });
    saved.setFirm(r.shift.id, { firmKey: r.firmKey, doorCode: r.doorCode });
    localStorage.setItem(KEY, r.shift.id);
    setId(r.shift.id);
  };

  return (
    <Page wide title="Try to break it">
      <BreakBanner />
      <h1 className="title rise">Try to <span className="it">break it.</span></h1>
      <p className="lede">
        Run a real two-minute shift with test money, then try the things that usually cost a worker money.
      </p>
      {!id ? (
        <div className="stack narrow">
          <Action kind="go" busyText="Posting" onRun={start('all')}>Start a test shift</Action>
          <p className="why">Two parts of $2, a minute each, and $1 trip pay. {wide ? 'You play the firm, and the worker\'s phone shows beside you.' : 'You play the firm. Our test phone can be the worker.'}</p>
          <Action kind="ghost" busyText="Posting" onRun={start('rolling')}>Or lock in one part at a time</Action>
        </div>
      ) : (
        <Run id={id} onNew={() => { localStorage.removeItem(KEY); setId(null); }} />
      )}
    </Page>
  );
}

/** One try per row: what to do on the left, its button on the same line. */
function Try({ title, text, children }: { title: string; text: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li>
      <div><p><strong>{title}</strong> {text}</p></div>
      {children}
    </li>
  );
}

function StopButtons({ id, firmKey }: { id: string; firmKey?: string }) {
  const [note, setNote] = useState<string | null>(null);
  const stop = (what: 'desk' | 'backend') => async () => { setNote(null); setNote((await api.breakIt(what, id, firmKey)).note); };
  return (
    <div className="stack tight" style={{ margin: 0 }}>
      <div className="row">
        <Action kind="ghost" busyText="Crashing it" onRun={stop('desk')}>Crash our payment server</Action>
        <Action kind="ghost" busyText="Crashing it" onRun={stop('backend')}>Crash our website server</Action>
      </div>
      {note && <p className="quiet small" role="status">{note}</p>}
    </div>
  );
}

function Run({ id, onNew }: { id: string; onNew: () => void }) {
  const [borrowed, setBorrowed] = useState<string | null>(() => localStorage.getItem(BKEY + id));
  const { shift: s, setShift, error, retry } = useShift(id);
  const firm = saved.firm(id);
  const wide = useWide();
  if (!s) return error ? <Problem error={error} retry={retry} /> : <Loading />;
  // With our test phone, the phone screen only watches: the test phone holds the keys.
  const worker = new URL('/s/' + id + (borrowed ? '?watch=' + encodeURIComponent(borrowed) : ''), location.origin).href;
  const key = firm?.firmKey;
  const done = FINAL.includes(s.state);

  return (
    <div className={'break' + (wide ? ' with-phone' : '')}>
      <div className="side">
      <ol className="steps">
        <li className={s.state === 'PROPOSED' ? 'now' : 'past'}>
          <h2>Be the worker</h2>
          {s.state === 'PROPOSED' && !borrowed && <div className="stack tight">
            <Action kind="go" busyText="Borrowing" onRun={async () => { const r = await api.borrow(id, key); localStorage.setItem(BKEY + id, r.workerKey); setBorrowed(r.workerKey); setShift(r.shift); }}>Use our test phone</Action>
            <p className="why">Fastest. Our real test phone accepts in seconds.</p>
          </div>}
          {!borrowed && s.state === 'PROPOSED' && (
            <p className="small" style={{ marginTop: 12 }}>{wide ? 'Or be the worker yourself: accept on the phone on the right. Its wallet is made in this browser.' : 'Or be the worker yourself, on another phone or tab:'}</p>
          )}
          {!borrowed && s.state === 'PROPOSED' && (
            <details className="menu">
              <summary>Use a real phone as the worker</summary>
              <p className="small">Scan this with the phone's camera and open it in Chrome.</p>
              <QR text={worker} label="The worker's link as a QR code" />
            </details>
          )}
          {!wide && (
            <div className="row"><Copy text={worker} label="Copy link" />
              <a className="btn ghost small" href={worker} target="_blank" rel="noreferrer">{borrowed ? 'See the worker\'s screen' : 'Open as the worker'}</a></div>
          )}
          {!borrowed && s.state !== 'PROPOSED' && <p className="quiet">Done{workerName(s) ? `: ${workerName(s)} accepted` : ''}.</p>}
          {borrowed && <p className="quiet small">Our test phone is the worker for this shift. Its pay lands in its own Fiber wallet.</p>}
          {borrowed && s.state === 'SET_ASIDE' && <div className="row">
            <Action kind="go" busyText="Starting" onRun={async () => setShift((await api.clockIn(id, firm?.doorCode ?? '', borrowed)).shift)}>The worker arrives and enters the code</Action>
          </div>}
        </li>
        <li className={s.state === 'ACCEPTED' ? 'now' : s.state === 'PROPOSED' ? '' : 'past'}>
          <h2>Be the firm: lock in the pay</h2>
          {s.state === 'ACCEPTED'
            ? <Action kind="go" busyText="Locking in" onRun={async () => setShift((await api.setAside(id, key)).shift)}>Lock in pay for {workerName(s)}</Action>
            : <p className="quiet">{s.state === 'PROPOSED' ? 'Waiting for the worker to accept.' : 'Done.'}</p>}
          {s.state === 'ACCEPTED' && <p className="why">Have your own Fiber node? Pay from it in the <Link to={'/firm/s/' + id}>firm view</Link> instead.</p>}
        </li>
        <li className={s.state === 'SET_ASIDE' || s.state === 'IN_PROGRESS' ? 'now' : ''}>
          <h2>Now try one</h2>
          {s.state === 'SET_ASIDE' || s.state === 'IN_PROGRESS' ? (
            <>
              <ul className="tries">
                {s.state === 'SET_ASIDE' && <Try title="Cancel late." text="The worker gets the trip pay by itself.">
                  <Action kind="danger" busyText="Cancelling" onRun={async () => setShift((await api.cancel(id, key)).shift)}>Cancel late</Action>
                </Try>}
                {s.state === 'SET_ASIDE' && borrowed && !s.arrivedAt && <Try title="Keep the worker out." text="The worker says they are at the door. A minute later the trip pay is theirs.">
                  <Action kind="ghost" busyText="Telling the firm" onRun={async () => setShift((await api.arrived(id, borrowed)).shift)}>Keep them out</Action>
                </Try>}
                {s.state === 'SET_ASIDE' && !!s.arrivedAt && <Try title="Say nobody is at the door." text="The trip pay goes back to you, and the shift is marked disputed on both records.">
                  <Action kind="ghost" busyText="Answering" onRun={async () => setShift((await api.disputeArrival(id, key ?? '')).shift)}>Nobody is at the door</Action>
                </Try>}
                {s.state === 'SET_ASIDE' && !borrowed && <Try title="Keep the worker out." text={<>On the worker's screen, tap "They won't give me a code", then "I'm at the door". A minute later the trip pay is theirs.</>} />}
                {!borrowed && <Try title="Switch the phone off." text={<>{s.state === 'SET_ASIDE' ? <>Start with code <span className="code-inline">{firm?.doorCode ?? ''}</span>, then on</> : 'On'} the worker's screen press "Pretend this phone is off". Turn it back on later: the waiting pay lands.</>} />}
                {s.state === 'IN_PROGRESS' && <Try title="End early." text="The part that is running is paid, the rest comes back.">
                  <Action kind="ghost" busyText="Ending" onRun={async () => setShift((await api.endEarly(id, key)).shift)}>End the shift now</Action>
                </Try>}
              </ul>
              <details className="menu more-tries">
                <summary>More ways to break it</summary>
                <ul className="tries">
                  <Try title="Crash our servers." text="This really stops them. They restart in seconds. Your pay still arrives: that is the point.">
                    <StopButtons id={id} firmKey={key} />
                  </Try>
                  {!borrowed && <Try title="Lose the phone." text={<>Copy the code under "If you lose this phone", then type it on the <Link to="/restore">new phone page</Link> in another browser. Unpaid pay still comes.</>} />}
                </ul>
              </details>
            </>
          ) : (
            <p className="quiet">{done ? 'This shift is over. Start another to try more.' : 'Once the pay is locked in, try to break it here.'}</p>
          )}
        </li>
      </ol>

      <section className="ledger" aria-live="polite" aria-labelledby="ledger-h">
        <h2 id="ledger-h" className="sub">Where the money is</h2>
        <p className="strong">{firmHeadline(s)}</p>
        {s.totals && <p className="totals"><span><b>{money(s.totals.setAsideCents)}</b> locked in</span><span><b>{money(s.totals.paidCents)}</b> paid to the worker</span><span><b>{money(s.totals.returnedCents)}</b> back to the firm</span></p>}
        <PayClock shift={s} />
        <ul className="holds">
          {s.blocks.map(b => <li key={b.i} className={'hold ' + b.state.toLowerCase()}><span>{partRange(s, b.i)}</span><span>{money(b.payCents)}</span><span className="word">{firmHoldWord(b)}</span></li>)}
          {s.trip && <li className={'hold ' + s.trip.state.toLowerCase()}><span>Trip pay</span><span>{money(s.trip.payCents)}</span><span className="word">{firmHoldWord(s.trip)}</span></li>}
        </ul>
        <details className="menu">
          <summary>Every step, as recorded</summary>
        <ol className="events">
            {[...s.events].reverse().map(e => <li key={e.seq} className="appear"><time dateTime={e.at}>{new Date(e.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</time> {e.text || e.kind.replace(/_/g, ' ')}</li>)}
          </ol>
        </details>
        {done && <CheckReceipt id={id} />}
        <div className="row">
          <Link className="btn ghost small" to={'/firm/s/' + id}>Full firm view</Link>
          <button className="btn ghost small" onClick={onNew}>{done ? 'Start another' : 'Start over'}</button>
        </div>
      </section>
      </div>

      {wide && (
        <figure className="live-phone">
          <div className="phone"><iframe key={worker} src={worker} title="The worker's phone" allow="screen-wake-lock; clipboard-write" /></div>
          <figcaption className="quiet small">{borrowed ? 'Our test phone\'s screen, live.' : 'The worker\'s phone, live. Its wallet runs in this browser.'} <a href={worker} target="_blank" rel="noreferrer">Open it in a tab</a></figcaption>
        </figure>
      )}
    </div>
  );
}

/** Wide enough to put the worker's phone beside the firm controls. */
function useWide() {
  const q = '(min-width: 1000px)';
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q); const f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return wide;
}

/** If someone crashed one of our servers in the last minute, say so: it explains a pause. */
function BreakBanner() {
  const [last, setLast] = useState<{ what: string; at: string } | null>(null);
  const now = useNow(5000);
  useEffect(() => {
    const get = () => api.demoStatus().then(r => setLast(r.lastBreak), () => {});
    get(); const t = setInterval(get, 10000); return () => clearInterval(t);
  }, []);
  if (!last) return null;
  const ago = Math.round((now - Date.parse(last.at)) / 1000);
  if (ago > 60 || ago < 0) return null;
  return <p className="warn" role="status" style={{ marginBottom: 24 }}>Someone crashed our {last.what === 'desk' ? 'payment server' : 'website server'} {ago} s ago. It restarts by itself, and pay still arrives.</p>;
}

const b64url = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

/** Checks the shift's receipt in this browser, without trusting our server: our signature, and the phone's secret for each payment. */
function CheckReceipt({ id }: { id: string }) {
  const [lines, setLines] = useState<{ text: string; ok: boolean }[] | null>(null);
  return (
    <div className="receipt-check">
      {!lines ? (
        <>
          <Action kind="ghost" busyText="Checking" onRun={async () => {
            const [r, key]: [Receipt, { x: string }] = await Promise.all([api.receipt(id), api.receiptKey()]);
            const pub = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: key.x }, { name: 'Ed25519' }, false, ['verify']);
            const { signature, items, ...body } = r;
            const flat: Record<string, unknown> = { ...body, items: JSON.stringify(items) };
            const canon = JSON.stringify(flat, Object.keys(flat).sort());
            const sig = await crypto.subtle.verify('Ed25519', pub, b64url(signature), new TextEncoder().encode(canon)).catch(() => false);
            const out = [{ text: sig ? 'Our signature on the receipt is valid.' : 'Our signature on the receipt is not valid.', ok: sig }];
            for (const x of items.filter(x => x.state === 'CLAIMED' && x.preimage)) {
              const h = '0x' + hex(await crypto.subtle.digest('SHA-256', Uint8Array.from(x.preimage!.slice(2).match(/../g) ?? [], b => parseInt(b, 16))));
              const name = x.kind === 'trip' ? 'Trip pay' : `Part ${(x.i ?? 0) + 1}`;
              out.push({ text: h === x.hash ? `${name}, ${money(x.cents)}: proven paid. The phone's secret matches the payment.` : `${name}, ${money(x.cents)}: the secret does not match.`, ok: h === x.hash });
            }
            setLines(out);
          }}>Check the receipt yourself</Action>
          <p className="why">Checked in this browser, so you don't have to trust us.</p>
        </>
      ) : (
        <ul className="clock">{lines.map(l => <li key={l.text} className={l.ok ? 'ok' : 'no'}>{l.text}</li>)}</ul>
      )}
    </div>
  );
}

/** Measured, not promised: how long each payment in this shift really took, and a live count while one is on its way. */
function PayClock({ shift: s }: { shift: Shift }) {
  const now = useNow(200);
  const at = (kind: string, block?: number) => s.events.find(e => e.kind === kind && (block === undefined || e.block === block))?.at;
  const fmt = (n: number) => (n < 10 ? n.toFixed(1) : Math.round(n)) + ' s';
  const lines: { text: string; live?: boolean }[] = [];
  const t = (a?: string) => (a ? Date.parse(a) : null);
  const lockFrom = t(at('setting_aside')), lockTo = t(at('set_aside'));
  if (lockFrom !== null && lockTo !== null) lines.push({ text: `Pay locked in ${fmt((lockTo - lockFrom) / 1000)} after the firm pressed.` });
  s.blocks.forEach(b => {
    const from = t(at('block_due', b.i)), to = t(at('block_paid_worker', b.i));
    if (from === null) return;
    if (to !== null) lines.push({ text: `Pay for ${partRange(s, b.i)} reached the worker ${fmt((to - from) / 1000)} after it ended.` });
    else if (!['RETURNED', 'CLAIMED', 'PAID_WORKER'].includes(b.state)) lines.push({ text: `Pay for ${partRange(s, b.i)} is on its way: ${fmt(Math.max(0, now - from) / 1000)}`, live: true });
  });
  const tf = t(at('cancelled') ?? at('not_let_in')), tt = t(at('trip_paid_worker'));
  if (tf !== null && tt !== null) lines.push({ text: `Trip pay reached the worker ${fmt((tt - tf) / 1000)} after the cancel.` });
  else if (tf !== null && s.trip && ['DUE', 'PAYING'].includes(s.trip.state)) lines.push({ text: `Trip pay is on its way: ${fmt(Math.max(0, now - tf) / 1000)}`, live: true });
  if (!lines.length) return null;
  return <ul className="clock">{lines.map(l => <li key={l.text.replace(/[\d.]+ s$/, '')} className={l.live ? 'live' : 'appear'}>{l.text}</li>)}</ul>;
}
