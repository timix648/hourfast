import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, saved, Shift } from '../api';
import { getWallet, HourfastWallet, WalletStatus } from '../wallet';
import { Action, Loading, Page, Problem, useNow, usePollWhile, useShift } from '../ui';

const WALLET_READY = 'hf.walletReady';

/** True while the screen is telling the worker to keep the phone open. */
function waitingOnPhone(s: Shift) {
  if (s.state === 'SET_ASIDE') return !!s.trip && !s.trip.hasInvoice;
  if (s.state === 'IN_PROGRESS') { const b = currentBlock(s); return !!b && (b.state !== 'STARTED' || !b.hasInvoice); }
  if (s.state === 'CANCELLED_LATE') return !!s.trip && !['PAID_WORKER', 'CLAIMED', 'RETURNED'].includes(s.trip.state);
  return false;
}
import {
  blockLength, currentBlock, FINAL, holdWord, money, paidCents, shiftPayCents, tripCents, when, workerHeadline,
} from '../words';

export default function WorkerShift() {
  const { id = '' } = useParams();
  const { shift, setShift, error, retry } = useShift(id);
  const [mine, setMine] = useState(() => saved.worker(id));
  const wallet = useWalletFor(id, mine?.workerKey, !!mine && !!shift && shift.state !== 'PROPOSED');
  usePollWhile(id, !!mine && !!shift && waitingOnPhone(shift), setShift);
  const paidNow = shift ? paidCents(shift) + (shift.trip && ['PAID_WORKER', 'CLAIMED'].includes(shift.trip.state) ? shift.trip.payCents : 0) : 0;
  useEffect(() => { if (paidNow) wallet.refreshBalance(); }, [paidNow]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shift) {
    return <Page title="Your shift">{error ? <Problem error={error} retry={retry} /> : <Loading what="Opening your shift" />}</Page>;
  }

  const takenByOther = !mine && shift.state !== 'PROPOSED';
  const tone = ['CANCELLED_EARLY', 'NO_SHOW', 'NOT_FUNDED'].includes(shift.state) ? 'muted'
    : shift.state === 'ACCEPTED' || shift.state === 'SETTING_ASIDE' ? 'wait' : 'good';

  return (
    <Page title={shift.title} mock={shift.mock}>
      <article className="worker" aria-labelledby="headline">
        <p className="eyebrow-line">{shift.title} for {shift.firm.name}, {when(shift.startsAt)}</p>

        {takenByOther ? (
          <h1 id="headline" className="hero muted">Someone else has taken this shift.</h1>
        ) : (
          <Hero shift={shift} tone={tone} />
        )}

        {error && <p className="err" role="status">We lost touch with Hourfast for a moment. Trying again.</p>}

        {!takenByOther && shift.state === 'PROPOSED' && (
          <AcceptForm shift={shift} onAccepted={(s, key, name) => {
            saved.setWorker(id, { workerKey: key, name }); setMine({ workerKey: key, name }); setShift(s);
          }} />
        )}

        {mine && shift.state === 'SET_ASIDE' && (
          <ClockIn shift={shift} workerKey={mine.workerKey} onDone={setShift} />
        )}

        {mine && shift.state === 'SET_ASIDE' && <AtTheDoor shift={shift} workerKey={mine.workerKey} onDone={setShift} />}

        {mine && <PhoneAdvice shift={shift} wallet={wallet} />}

        <Details shift={shift} />

        {mine && !takenByOther && <Holds shift={shift} />}

        {mine && shift.demoBlockSeconds && !FINAL.includes(shift.state) && shift.state !== 'ACCEPTED' && (
          <PhoneSwitch wallet={wallet} />
        )}

        {mine && wallet.balance !== null && (
          <p className="quiet small">Test money in your wallet: {money(wallet.balance)}</p>
        )}

        {mine && (
          <div className="keep">
            <p className="quiet small">
              Keep using this browser on this phone. The keys to your pay live here, so do not clear its data.
            </p>
            {shift.state !== 'PROPOSED' && <RecoveryCode />}
          </div>
        )}
      </article>
    </Page>
  );
}

function Hero({ shift, tone }: { shift: Shift; tone: string }) {
  const s = shift;
  // One main thing per screen: the amount set aside, or what happened to it.
  const big =
    s.state === 'CANCELLED_LATE' ? money(tripCents(s)) :
    s.state === 'DONE' ? money(paidCents(s)) :
    s.state === 'IN_PROGRESS' ? null :
    ['CANCELLED_EARLY', 'NO_SHOW', 'NOT_FUNDED'].includes(s.state) ? null :
    money(shiftPayCents(s));
  return (
    <div className={'hero-wrap ' + tone} aria-live="polite">
      {big && s.state !== 'IN_PROGRESS' && <p className="amount" aria-hidden="true">{big}</p>}
      {s.state === 'IN_PROGRESS' && <Progress shift={s} />}
      <h1 id="headline" className="hero">{workerHeadline(s)}</h1>
    </div>
  );
}

function Progress({ shift }: { shift: Shift }) {
  const paid = shift.blocks.filter(b => ['PAID_WORKER', 'CLAIMED'].includes(b.state)).reduce((a, b) => a + b.payCents, 0);
  return (
    <div className="progress" aria-hidden="true">
      <p className="amount">{money(paid)}<span className="of"> of {money(shiftPayCents(shift))}</span></p>
      <ol className="bar">
        {shift.blocks.map(b => <li key={b.i} className={'seg ' + b.state.toLowerCase()} />)}
      </ol>
    </div>
  );
}

function AcceptForm({ shift, onAccepted }: { shift: Shift; onAccepted: (s: Shift, key: string | undefined, name: string) => void }) {
  const [name, setName] = useState(saved.workerName());
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form className="stack" onSubmit={e => e.preventDefault()} aria-describedby="accept-note">
      <label className="field">
        <span>Your first name</span>
        <input value={name} onChange={e => { setName(e.target.value); setProblem(null); }} autoComplete="given-name" maxLength={40} required />
      </label>
      {problem && <p className="err" role="alert">{problem}</p>}
      <Action busyText="Accepting" onRun={async () => {
        const n = name.trim();
        if (!n) { setProblem('Please write your first name so the firm knows who is coming.'); return; }
        const w = await getWallet();
        const total = shiftPayCents(shift) + tripCents(shift);
        if (localStorage.getItem(WALLET_READY)) {
          const room = await w.canReceive(total).catch(() => null);
          if (room && !room.ok) throw new Error(`Your wallet can receive ${money(room.roomCents)} more, and this shift pays up to ${money(total)}. Collect your other pay first.`);
        }
        const hashes = await w.makeHashes(shift.id, shift.blocks.length + 1);
        const lock = await w.workerLock().catch(() => undefined);
        const r = await api.accept(shift.id, n, hashes, lock);
        saved.setWorkerName(n);
        onAccepted(r.shift, r.workerKey, n);
      }}>Accept this shift</Action>
      <p id="accept-note" className="quiet small">
        You need no coins and nothing to sign. Don't travel until the pay shows as set aside.
      </p>
    </form>
  );
}

/** If the firm will not open the door, saying so starts the clock on the trip pay. */
function AtTheDoor({ shift: s, workerKey, onDone }: { shift: Shift; workerKey?: string; onDone: (s: Shift) => void }) {
  const now = useNow(15000);
  if (s.arrivedAt) {
    return (
      <p className="quiet small">
        The firm knows you are at the door. If the shift has not started {s.demoBlockSeconds ? '1 minute' : '15 minutes'} after the start time, the {money(tripCents(s))} trip pay is yours.
      </p>
    );
  }
  const open = !!s.demoBlockSeconds || Date.parse(s.startsAt) - now < 3600e3;
  if (!open) return null;
  return (
    <div className="door-ask">
      <p className="quiet small">No code yet? Tell the firm you have arrived. If they don't let you start, you still get the trip pay.</p>
      <Action kind="ghost" busyText="Telling the firm" onRun={async () => onDone((await api.arrived(s.id, workerKey)).shift)}>I'm at the door</Action>
    </div>
  );
}

/** Shown on request, so the worker can collect unpaid pay on a new phone. */
function RecoveryCode() {
  const [code, setCode] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <details className="recovery" onToggle={async e => {
      if (!(e.target as HTMLDetailsElement).open || code) return;
      try { setCode((await getWallet()).recoveryCode()); } catch (x) { setErr((x as Error).message); }
    }}>
      <summary>If you lose this phone</summary>
      <p className="small">Write this code on paper and keep it. On a new phone, open <Link to="/restore">hourfast/restore</Link> and type it to collect pay that has not arrived yet. Anyone with the code can collect it, so keep it private.</p>
      {code && <p className="recovery-code" translate="no">{code}</p>}
      {err && <p className="err">{err}</p>}
      <p className="quiet small">Money that already arrived in this phone's wallet is not covered.</p>
    </details>
  );
}

function ClockIn({ shift, workerKey, onDone }: { shift: Shift; workerKey?: string; onDone: (s: Shift) => void }) {
  const [code, setCode] = useState('');
  return (
    <form className="stack clockin" onSubmit={e => e.preventDefault()}>
      <label className="field">
        <span>At the door, type the code the firm shows you</span>
        <input className="code" value={code} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={4}
          onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-describedby="code-help" />
      </label>
      <p id="code-help" className="quiet small">Four numbers. Your first block starts when you enter it.</p>
      <Action disabled={code.length !== 4} busyText="Checking the code" onRun={async () => {
        const r = await api.clockIn(shift.id, code, workerKey);
        onDone(r.shift);
      }}>Start my shift</Action>
    </form>
  );
}

/** Tells the worker, truthfully, whether it is safe to put the phone away. */
function PhoneAdvice({ shift, wallet }: { shift: Shift; wallet: WalletView }) {
  const s = shift;
  let line: string | null = null;
  if (wallet.paused) line = null;
  else if (s.state === 'SET_ASIDE') line = s.trip?.hasInvoice || !tripCents(s) ? 'You can put your phone away.' : 'Getting your pay ready, keep this open.';
  else if (s.state === 'IN_PROGRESS') {
    const b = currentBlock(s);
    if (b?.state === 'STARTED') line = b.hasInvoice ? 'You can put your phone away.' : 'Getting your pay ready, keep this open.';
    else if (b && ['DUE', 'PAYING'].includes(b.state)) line = `Block ${b.i + 1} pay is on its way. Keep this open to receive it.`;
  } else if (s.state === 'CANCELLED_LATE' && s.trip && !['PAID_WORKER', 'CLAIMED'].includes(s.trip.state)) {
    line = 'Your trip pay is on its way. Keep this open to receive it.';
  }
  const owed = [...s.blocks, ...(s.trip ? [s.trip] : [])].some(h => ['STARTED', 'DUE', 'PAYING', 'REVIEW'].includes(h.state));
  const showOpenBy = s.openBy && owed;
  return (
    <div className="advice" aria-live="polite">
      {line && <p className="advice-line">{line}</p>}
      <WalletLine wallet={wallet} />
      {showOpenBy && (
        <p className="quiet small">Open Hourfast before {when(s.openBy!)} to collect everything you are owed.</p>
      )}
    </div>
  );
}

function WalletLine({ wallet }: { wallet: WalletView }) {
  if (wallet.paused) return <p className="quiet">Phone off (pretend). Your pay will wait for you.</p>;
  switch (wallet.status) {
    case 'starting':
      return <p className="quiet">{wallet.message || 'Starting your wallet'}.{/reconnect/i.test(wallet.message || '') ? '' : ' The first time takes about two minutes.'}</p>;
    case 'offline':
      return wallet.message ? <p className="quiet">{wallet.message}</p> : null;
    case 'full':
      return <p className="err">{wallet.message || 'Your wallet is full.'}</p>;
    case 'error':
      return (
        <div className="problem" role="alert">
          <p>{wallet.message || 'Your wallet stopped.'}</p>
          <button className="btn ghost small" onClick={wallet.restart}>Try again</button>
        </div>
      );
    default: return null;
  }
}

function Details({ shift: s }: { shift: Shift }) {
  return (
    <dl className="facts">
      <div><dt>When</dt><dd>{when(s.startsAt)}</dd></div>
      {s.place && <div><dt>Where</dt><dd>{s.place}</dd></div>}
      <div><dt>Pay</dt><dd>{s.blocks.length} block{s.blocks.length > 1 ? 's' : ''} of {money(s.payPerBlockCents)}, {blockLength(s)}</dd></div>
      {tripCents(s) > 0 && <div><dt>Late cancel</dt><dd>{money(tripCents(s))} for your trip if they cancel less than {hours(s.cutoffMinutes)} before</dd></div>}
      <div><dt>You pay</dt><dd>Nothing</dd></div>
    </dl>
  );
}

const hours = (m: number) => m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'}` : `${m} minutes`;

function Holds({ shift: s }: { shift: Shift }) {
  if (['PROPOSED', 'ACCEPTED', 'SETTING_ASIDE', 'NOT_FUNDED'].includes(s.state)) return null;
  const showTrip = s.trip && (s.state === 'CANCELLED_LATE' || s.state === 'SET_ASIDE');
  return (
    <section aria-label="Your pay, block by block">
      <ul className="holds">
        {s.blocks.map(b => (
          <li key={b.i} className={'hold ' + b.state.toLowerCase()}>
            <span>Block {b.i + 1}</span><span>{money(b.payCents)}</span><span className="word">{holdWord(b)}</span>
          </li>
        ))}
        {showTrip && s.trip && (
          <li className={'hold ' + s.trip.state.toLowerCase()}>
            <span>Trip pay</span><span>{money(s.trip.payCents)}</span>
            <span className="word">{s.state === 'SET_ASIDE' ? (s.arrivedAt ? 'yours if they keep you out' : 'only if they cancel late') : holdWord(s.trip)}</span>
          </li>
        )}
      </ul>
    </section>
  );
}

/** For demo shifts: stop the wallet as if the phone were switched off, then start it again. */
function PhoneSwitch({ wallet }: { wallet: WalletView }) {
  return (
    <div className="demo-switch">
      <p className="quiet small">Demo: see the pay wait for a phone that is off.</p>
      <button className="btn ghost small" aria-pressed={wallet.paused} onClick={wallet.paused ? wallet.restart : wallet.pause}>
        {wallet.paused ? 'Turn the phone back on' : 'Pretend this phone is off'}
      </button>
    </div>
  );
}

interface WalletView {
  status: WalletStatus | null; message?: string; balance: number | null; paused: boolean;
  restart: () => void; pause: () => void; refreshBalance: () => void;
}

/** Starts the wallet for this shift in the background, restarts it when the phone wakes, stops it on leave. */
function useWalletFor(shiftId: string, workerKey: string | undefined, active: boolean): WalletView {
  const [status, setStatus] = useState<WalletStatus | null>(null);
  const [message, setMessage] = useState<string | undefined>();
  const [balance, setBalance] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const ref = useRef<HourfastWallet | null>(null);
  const pausedRef = useRef(false);

  const start = () => {
    const w = ref.current; if (!w || pausedRef.current) return;
    w.startReceiving(shiftId, workerKey)
      .then(() => w.balanceCents()).then(c => setBalance(c))
      .catch(e => { setStatus('error'); setMessage((e as Error).message); });
  };

  useEffect(() => {
    if (!active) return;
    let off = () => {}, gone = false;
    getWallet().then(w => {
      if (gone) return;
      ref.current = w;
      off = w.onStatus((s, m) => {
        setStatus(s); setMessage(m);
        if (s === 'online') { localStorage.setItem(WALLET_READY, '1'); w.balanceCents().then(setBalance, () => {}); }
      });
      start();
    }, e => { setStatus('error'); setMessage((e as Error).message); });
    const wake = () => { if (document.visibilityState === 'visible') start(); };
    document.addEventListener('visibilitychange', wake);
    return () => { gone = true; off(); document.removeEventListener('visibilitychange', wake); ref.current?.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, shiftId, workerKey]);

  return {
    status, message, balance, paused,
    restart: () => { pausedRef.current = false; setPaused(false); start(); },
    pause: () => { pausedRef.current = true; setPaused(true); ref.current?.stop(); },
    refreshBalance: () => { if (!pausedRef.current) ref.current?.balanceCents().then(setBalance, () => {}); },
  };
}
