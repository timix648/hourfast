import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, saved, Shift } from '../api';
import { getWallet, HourfastWallet, WalletStatus } from '../wallet';
import { Action, Copy, Loading, Page, Problem, QR, useCountUp, useLanded, useNow, usePollWhile, useShift, useSlow, OTHER_TAB } from '../ui';
import { currentBlock, FINAL, holdWord, money, paidCents, partRange, paidAtWords, partTimes, payLine, shiftPayCents, tripCents, workerHeadline, startLine, lateWords, receivedCents, startBy, timeOrDay } from '../words';

const WALLET_READY = 'hf.walletReady';
const CODE_SHOWN = 'hf.recoveryShown';

/** True while the screen is telling the worker to keep the phone open. */
function waitingOnPhone(s: Shift) {
  if (s.state === 'SET_ASIDE') return !!s.trip && !s.trip.hasInvoice;
  if (s.state === 'IN_PROGRESS') { const b = currentBlock(s); return !!b && (b.state !== 'STARTED' || !b.hasInvoice); }
  if (s.state === 'CANCELLED_LATE') return !!s.trip && !['PAID_WORKER', 'CLAIMED', 'RETURNED'].includes(s.trip.state);
  return false;
}

const blockMs = (s: Shift) => (s.demoBlockSeconds ? s.demoBlockSeconds * 1000 : s.blockMinutes * 60000);

/** When a part of the shift ends, once the worker has clocked in. */
function blockEnd(s: Shift, i: number): number | null {
  return s.events.some(e => e.kind === 'clocked_in' || e.kind === 'block_started') ? partTimes(s, i).end : null;
}

/** A short buzz on phones that have it. Nothing on others. */
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* not allowed */ } };


export default function WorkerShift() {
  const { id = '' } = useParams();
  const { shift, setShift, error, retry } = useShift(id);
  // ?watch=<workerKey> shows our test phone's screen on /break. It only watches: the test phone holds the keys and runs the wallet.
  const watch = useSearchParams()[0].get('watch');
  const viewOnly = !!watch && !saved.worker(id);
  const [mine, setMine] = useState(() => saved.worker(id) ?? (watch ? { workerKey: watch, name: '' } : null));
  const [codeDue, setCodeDue] = useState(() => !localStorage.getItem(CODE_SHOWN));
  const wallet = useWalletFor(id, mine?.workerKey, !viewOnly && !!mine && !!shift && shift.state !== 'PROPOSED');
  usePollWhile(id, !!mine && !!shift && waitingOnPhone(shift), setShift);
  // A phone that locks its screen stops the wallet, and the pay cannot be made ready. Keep it awake while that matters.
  useWakeLock(!viewOnly && !!mine && !!shift && waitingOnPhone(shift) && !wallet.paused);
  const landed = useLanded();
  const got = shift ? receivedCents(shift) : 0;
  const lastGot = useRef<number | null>(null);
  useEffect(() => {
    if (!shift) return;
    if (lastGot.current !== null && got > lastGot.current && mine) {
      const note = `+${money(got - lastGot.current)} paid`;
      landed.show(note); buzz([30, 60, 30]);
      // A tab in the background still shows that money arrived.
      const was = document.title; document.title = note; setTimeout(() => { if (document.title === note) document.title = was; }, 8000);
      wallet.refreshBalance(); setTimeout(wallet.refreshBalance, 4000); setTimeout(wallet.refreshBalance, 12000);
    }
    lastGot.current = got;
  }, [got]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shift) {
    return <Page title="Your shift">{error ? <Problem error={error} retry={retry} /> : <Loading what="Opening your shift" />}</Page>;
  }

  const takenByOther = !mine && shift.state !== 'PROPOSED';
  // Colour is what a worker reads at a bus stop: ink before accepting, amber while it is not safe, green once it is.
  const tone = ['CANCELLED_EARLY', 'NO_SHOW', 'DISPUTED', 'NOT_FUNDED'].includes(shift.state) ? 'muted'
    : shift.state === 'PROPOSED' ? 'ink'
    : shift.state === 'ACCEPTED' || shift.state === 'SETTING_ASIDE' ? 'wait' : 'good';
  const done = FINAL.includes(shift.state);

  return (
    <Page title={shift.title} mock={shift.mock}>
      <article className={'worker' + (wallet.paused ? ' phone-off' : '')} aria-labelledby="headline">
        {viewOnly && <p className="quiet small">Our test phone's screen. It works and collects its pay by itself.</p>}
        <p className="eyebrow-line">{shift.title} for {shift.firm.name}</p>
        <p className="when-big">{startLine(shift)}{shift.place ? <span className="quiet">, {shift.place}</span> : null}</p>

        {takenByOther ? (
          <h1 id="headline" className="hero muted">Someone else has taken this shift.</h1>
        ) : (
          <Hero shift={shift} tone={tone} watching={!!mine} />
        )}

        {error && <p className="err" role="status">We lost touch with Hourfast for a moment. Trying again.</p>}

        {!takenByOther && shift.state === 'PROPOSED' && (
          <AcceptForm shift={shift} onAccepted={(s, key, name) => {
            saved.setWorker(id, { workerKey: key, name }); setMine({ workerKey: key, name }); setShift(s);
          }} />
        )}

        {!takenByOther && shift.state === 'PROPOSED' && (
          <p className="promise">Hourfast holds your pay before you travel. If they cancel {lateWords(shift)}, <span className="it">you are paid for the trip.</span></p>
        )}

        {shift.details && !takenByOther && <p className="details-text">{shift.details}</p>}
        {mine?.workerKey && shift.hasContact && <Contact id={shift.id} workerKey={mine.workerKey ?? ''} />}

        {mine && shift.state === 'SET_ASIDE' && <ClockIn shift={shift} workerKey={mine.workerKey} onDone={setShift} />}

        {mine && !done && !viewOnly && <StatusLine shift={shift} wallet={wallet} />}

        {/* The recovery code waits until the pay is locked in: right after Accept is the worst moment to ask for paper. */}
        {mine && !viewOnly && codeDue && ['SET_ASIDE', 'IN_PROGRESS'].includes(shift.state) && (
          <SaveRecovery onDone={() => { localStorage.setItem(CODE_SHOWN, '1'); setCodeDue(false); }} />
        )}

        {mine && shift.state === 'DONE' && (
          <>
            <Link className="btn ghost small" to={'/receipt/' + shift.id} style={{ justifySelf: 'start' }}>See your receipt</Link>
            {!viewOnly && <WorkRecord />}
            {wallet.balance !== null && <p className="next">Your wallet now holds <b>{money(wallet.balance)}</b> of test money{wallet.balance >= 100 ? <>: {money(100)} that Hourfast put in to open it, and {money(wallet.balance - 100)} from your shifts</> : null}.</p>}
            {!viewOnly && <IncomeProof open />}
          </>
        )}

        <div className="below">
          <Details shift={shift} />
          {mine && !takenByOther && <Holds shift={shift} />}

          {mine && !viewOnly && shift.demoBlockSeconds && !done && shift.state !== 'ACCEPTED' && <PhoneSwitch wallet={wallet} />}

          {mine && shift.state !== 'DONE' && wallet.balance !== null && (
            <p className="quiet small">Your wallet on this phone holds <b>{money(wallet.balance)}</b> of test money{wallet.balance >= 100 ? <>: {money(100)} that Hourfast put in to open it, and {money(wallet.balance - 100)} from your shifts</> : null}.</p>
          )}

          {mine && !viewOnly && (
            <div className="keep">
              <Link className="btn ghost small" to="/my-wallet">My wallet: balance, cash out, all my shifts</Link>
              <LosePhone />
              {shift.state !== 'DONE' && <details className="menu"><summary>Proof of income</summary><IncomeProof /></details>}
            </div>
          )}
        </div>
      </article>
      {landed.el}
    </Page>
  );
}

function Hero({ shift, tone, watching }: { shift: Shift; tone: string; watching?: boolean }) {
  const s = shift;
  // One main thing per screen: the amount locked in, or what happened to it.
  const big =
    s.state === 'CANCELLED_LATE' ? (s.lateUnfunded ? null : tripCents(s)) :
    s.state === 'DONE' ? paidCents(s) :
    ['IN_PROGRESS', 'CANCELLED_EARLY', 'NO_SHOW', 'DISPUTED', 'NOT_FUNDED'].includes(s.state) ? null :
    shiftPayCents(s);
  // The moment the pay is locked in while the worker watches: the tick draws and the phone buzzes, once.
  const prev = useRef(s.state);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (s.state === 'SET_ASIDE' && (prev.current === 'ACCEPTED' || prev.current === 'SETTING_ASIDE')) { setArrived(true); if (watching) buzz(40); }
    prev.current = s.state;
  }, [s.state, watching]);
  const travel = s.state === 'ACCEPTED' || s.state === 'SETTING_ASIDE' ? 'no' : s.state === 'SET_ASIDE' ? 'yes' : null;
  return (
    <div className={'hero-wrap ' + tone + (arrived ? ' arrived' : '')} aria-live="polite">
      {travel === 'no' && <p className="travel no">Don't travel yet.</p>}
      {travel === 'yes' && <p className="travel yes"><Tick /> Safe to travel.</p>}
      {big !== null && <Amount cents={big} />}
      {s.state === 'IN_PROGRESS' && <><Progress shift={s} /><BarKey shift={s} /></>}
      <h1 id="headline" className="hero">
        {s.state === 'IN_PROGRESS' ? <BlockLine shift={s} />
          : s.state === 'PROPOSED' ? <><span className="sr-only">{money(shiftPayCents(s))} </span>{workerHeadline(s)}</>
          : s.state === 'SET_ASIDE' && tripCents(s) ? <>{money(shiftPayCents(s))} is locked in for you. If they cancel {lateWords(s)}, <span className="it">{money(tripCents(s))} is yours</span> for the trip.</>
          : workerHeadline(s)}
      </h1>
    </div>
  );
}

export function Tick() {
  return (
    <svg className="tick" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Amount({ cents, of }: { cents: number; of?: number }) {
  const n = useCountUp(cents, 600);
  return (
    <p className="amount" aria-hidden="true">
      {money(n)}{of !== undefined && <span className="of">of {money(of)}</span>}
    </p>
  );
}

/** "Working 6:00 to 7:30 PM. Its pay is sent when it ends, at 7:30 PM." with a countdown: workers think in times, not blocks. */
function BlockLine({ shift: s }: { shift: Shift }) {
  const now = useNow(1000);
  const b = currentBlock(s);
  if (!b) return <>Your shift is running. {money(paidCents(s))} paid so far.</>;
  // Say what is true now: when several parts have ended, or the whole shift has, say so instead of naming the first one.
  const ended = s.blocks.filter(x => ['DUE', 'PAYING', 'REVIEW'].includes(x.state));
  const onWay = ended.reduce((a, x) => a + x.payCents, 0);
  if (b.state !== 'STARTED' && !s.blocks.some(x => ['SET_ASIDE', 'STARTED'].includes(x.state)))
    return <>Your work time is over. <span className="it">{money(onWay)} is on its way to this phone.</span></>;
  if (b.state !== 'STARTED' && ended.length > 1)
    return <>{ended.length} parts are done. <span className="it">{money(onWay)} is on its way to this phone.</span></>;
  if (b.state !== 'STARTED') return <>{partRange(s, b.i)} is done. <span className="it">Its pay is on its way.</span></>;
  const end = blockEnd(s, b.i);
  const left = end ? Math.max(0, Math.round((end - now) / 1000)) : null;
  const mmss = left === null ? '' : left >= 3600 ? `${Math.floor(left / 3600)} h ${Math.floor((left % 3600) / 60)} min` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <>
      Working {partRange(s, b.i)}. <span className="it">Its pay is sent when it ends, {paidAtWords(s, b.i)}.</span>
      {left !== null && left > 0 && <span className="next quiet" style={{ display: 'block', fontSize: 17, letterSpacing: 0 }}>{mmss} left</span>}
    </>
  );
}

function Progress({ shift: s }: { shift: Shift }) {
  const now = useNow(1000);
  const paid = paidCents(s);
  return (
    <div className="progress" aria-hidden="true">
      <Amount cents={paid} of={shiftPayCents(s)} />
      <ol className="bar">
        {s.blocks.map(b => {
          let w = 0;
          if (b.state === 'STARTED') { const end = blockEnd(s, b.i); w = end ? Math.min(100, Math.max(0, 100 - ((end - now) / blockMs(s)) * 100)) : 50; }
          return <li key={b.i} className={'seg ' + b.state.toLowerCase()}>{b.state === 'STARTED' && <i style={{ width: w + '%' }} />}</li>;
        })}
      </ol>
    </div>
  );
}

/** A small key under the bar: only the colours it shows right now. */
function BarKey({ shift: s }: { shift: Shift }) {
  const has = (...k: string[]) => s.blocks.some(b => k.includes(b.state));
  const items: [string, string][] = [];
  if (has('PAID_WORKER', 'CLAIMED')) items.push(['k-paid', 'Paid']);
  if (has('STARTED')) items.push(['k-work', 'Working now']);
  if (has('DUE', 'PAYING')) items.push(['k-way', 'On its way']);
  if (has('REVIEW')) items.push(['k-check', 'Being checked']);
  if (has('PROPOSED', 'SET_ASIDE')) items.push(['k-next', 'Still to come']);
  if (has('RETURNED')) items.push(['k-back', 'Went back to the firm']);
  if (items.length < 2 && !has('DUE', 'PAYING', 'REVIEW')) return null;
  return <ul className="bar-key">{items.map(([c, t]) => <li key={c} className={c}><i />{t}</li>)}</ul>;
}

function AcceptForm({ shift, onAccepted }: { shift: Shift; onAccepted: (s: Shift, key: string | undefined, name: string) => void }) {
  const [name, setName] = useState(saved.workerName());
  const [problem, setProblem] = useState<string | null>(null);
  const risk = useKeysRisk();
  // Start making the wallet as soon as the worker opens the link, so its 2-minute first start happens while they read
  // the job, not after they accept. Harmless if they never accept: it is the same wallet any later shift will use.
  useEffect(() => { if (!risk) getWallet().then(w => w.join()).catch(() => {}); }, [risk]);
  return (
    <form className="stack" onSubmit={e => e.preventDefault()} aria-describedby="accept-note">
      {risk === 'in-app' && <OpenInChrome />}
      {risk === 'private' && (
        <p className="warn" role="note">This looks like a private tab. When it closes, the keys to your pay go with it. Open the link in a normal tab before you accept.</p>
      )}
      <label className="field">
        <span>Your first name</span>
        <input value={name} onChange={e => { setName(e.target.value); setProblem(null); }} autoComplete="given-name" maxLength={40} required aria-invalid={!!problem} />
      </label>
      {problem && <p className="err" role="alert">{problem}</p>}
      <Action kind="main" busyText="Accepting" onRun={async () => {
        const n = name.trim();
        if (!n) { setProblem('Please write your first name so the firm knows who is coming.'); return; }
        const w = await getWallet();
        const total = shiftPayCents(shift) + tripCents(shift);
        if (localStorage.getItem(WALLET_READY)) {
          const room = await w.canReceive(total).catch(() => null);
          if (room && !room.ok) throw new Error(`Your wallet can receive ${money(room.roomCents)} more, and this shift pays up to ${money(total)}. Collect your other pay first.`);
        }
        // Ask the browser not to clear this site's storage when space runs low: the keys to the pay live there.
        navigator.storage?.persist?.().catch(() => {});
        const hashes = await w.makeHashes(shift.id, shift.blocks.length + 1);
        const lock = await w.workerLock().catch(() => undefined);
        const r = await api.accept(shift.id, n, hashes, lock);
        saved.setWorkerName(n);
        onAccepted(r.shift, r.workerKey, n);
      }}>Accept this shift</Action>
      <p id="accept-note" className="quiet small">
        You don't need an account or any money. Don't travel until your pay shows as locked in. These are test dollars with no real value.
      </p>
    </form>
  );
}

/** Shown once the pay is locked in: the code that lets a new phone collect pay that has not arrived. */
function SaveRecovery({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => { getWallet().then(w => setCode(w.recoveryCode()), () => {}); }, []);
  if (!code) return null;
  const toSelf = `https://wa.me/?text=${encodeURIComponent('My Hourfast recovery code. Keep it private: ' + code)}`;
  return (
    <section className="recovery-once appear" aria-labelledby="rec-h">
      <h2 id="rec-h" className="sub">Save your <span className="it">recovery code.</span></h2>
      <p className="small">If you lose this phone, this code lets a new one collect pay that has not arrived. Anyone with it can collect it, so keep it private.</p>
      <CodeGroups code={code} />
      <div className="row">
        <Copy text={code} label="Copy" />
        <a className="btn ghost small" href={toSelf} target="_blank" rel="noreferrer">Send to my own WhatsApp</a>
        <button className="btn ghost small" onClick={onDone}>Done</button>
      </div>
      <p className="why">You can see it again under "If you lose this phone".</p>
    </section>
  );
}

export function CodeGroups({ code }: { code: string }) {
  const groups = code.includes('-') || /\s/.test(code) ? code.split(/[\s-]+/).filter(Boolean) : code.match(/.{1,4}/g) ?? [code];
  return <p className="recovery-code" translate="no">{groups.join(' ')}</p>;
}

function ClockIn({ shift, workerKey, onDone }: { shift: Shift; workerKey?: string; onDone: (s: Shift) => void }) {
  const [code, setCode] = useState('');
  return (
    <form className="stack clockin" onSubmit={e => e.preventDefault()}>
      <label className="field">
        <span>Door code from the manager</span>
        <input className="code" value={code} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={4}
          onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} aria-describedby="code-help" />
      </label>
      <Action kind="main" disabled={code.length !== 4} busyText="Checking the code" onRun={async () => {
        const r = await api.clockIn(shift.id, code, workerKey);
        onDone(r.shift);
      }}>Start my shift</Action>
      <p id="code-help" className="why">{code.length !== 4 ? 'Type the 4 numbers to start. Your paid time starts then.' : 'Your paid time starts when you press Start.'}</p>
      {!shift.arrivedAt && <p className="quiet small">If you have not started by <b>{timeOrDay(startBy(shift))}</b>, the shift closes and the pay goes back to the firm. Arrived but they won't give you the code? Tap the link below.</p>}
      <AtTheDoor shift={shift} workerKey={workerKey} onDone={onDone} />
    </form>
  );
}

/** If the firm will not open the door, saying so starts the clock on the trip pay. */
function AtTheDoor({ shift: s, workerKey, onDone }: { shift: Shift; workerKey?: string; onDone: (s: Shift) => void }) {
  const now = useNow(15000);
  const [open, setOpen] = useState(false);
  const wait = s.demoBlockSeconds ? '1 minute' : '15 minutes';
  if (s.arrivedAt) {
    return <p className="quiet small">The firm knows you are at the door. If the shift has not started {wait} after the start time, the {money(tripCents(s))} trip pay is yours.</p>;
  }
  const allowed = !!s.demoBlockSeconds || Date.parse(s.startsAt) - now < 3600e3;
  if (!allowed) return null;
  return (
    <div className="door-ask">
      <button type="button" className="textlink" aria-expanded={open} onClick={() => setOpen(o => !o)}>They won't give me a code</button>
      {open && (
        <div className="stack tight appear">
          <p className="small">Tell the firm you have arrived. If the shift has not started {wait} after the start time, you still get the {money(tripCents(s))} trip pay.</p>
          <Action kind="ghost" busyText="Telling the firm" onRun={async () => onDone((await api.arrived(s.id, workerKey)).shift)}>I'm at the door</Action>
        </div>
      )}
    </div>
  );
}

/** The wallet speaks in network terms. A worker gets plain words; anything we don't recognise gets a calm general line. */
const KNOWN = /^(Starting|Getting test funds|Opening your wallet|Reconnecting)$/;
function plain(m?: string): string | undefined {
  if (!m || KNOWN.test(m)) return m;
  if (/tenant limit|busy|too many/i.test(m)) return 'Our payment server is busy right now. Your pay is safe and waits for you. We keep trying, or open this link again later';
  if (/time[sd]? ?out|websocket|rpc|network|subscription|fetch|socket/i.test(m)) return 'Your wallet lost its connection. Your pay is safe and waits for you. We keep trying, or open this link again later';
  if (/[A-Z]{3,}|[{}<>]|0x[0-9a-f]/i.test(m) && !/^[A-Z][a-z]/.test(m)) return 'Your wallet hit a problem. Your pay is safe and waits for you';
  return m.replace(/\.$/, '');
}

/** One line that says truthfully whether the phone can be put away. */
function StatusLine({ shift: s, wallet }: { shift: Shift; wallet: WalletView }) {
  const tabStuck = useSlow(!!localStorage.getItem(WALLET_READY) && wallet.status === 'starting' && !/reconnect/i.test(wallet.message || ''));
  const lapse = s.demoBlockSeconds ? '30 minutes' : '12 hours';
  let line: string | null = null, waiting = false;
  if (s.state === 'SET_ASIDE') {
    const ready = s.trip?.hasInvoice || !tripCents(s);
    line = ready ? 'You can put your phone away.' : 'Getting your pay ready. Keep this open for a moment.'; waiting = !ready;
  } else if (s.state === 'IN_PROGRESS') {
    const b = currentBlock(s);
    if (b?.state === 'STARTED') { line = b.hasInvoice ? 'You can put your phone away.' : 'Getting your pay ready. Keep this open for a moment.'; waiting = !b.hasInvoice; }
    else if (b && ['DUE', 'PAYING'].includes(b.state)) { line = `Pay for ${partRange(s, b.i)} is landing now, usually within a minute. If you close this, it waits: open this link any time in the next ${lapse} and it lands then.`; waiting = true; }
  } else if (s.state === 'CANCELLED_LATE' && s.trip && !['PAID_WORKER', 'CLAIMED', 'RETURNED'].includes(s.trip.state)) {
    line = `Your trip pay is landing now, usually within a minute. If you close this, it waits: open this link any time in the next ${lapse} and it lands then.`; waiting = true;
  }
  const owed = [...s.blocks, ...(s.trip ? [s.trip] : [])].some(h => ['STARTED', 'DUE', 'PAYING', 'REVIEW'].includes(h.state));
  // If the pay has been "getting ready" for over 3 minutes, say so plainly instead of leaving the worker guessing.
  const now = useNow(15000);
  const since = useRef<number | null>(null);
  if (waiting && since.current === null) since.current = now;
  if (!waiting) since.current = null;
  const slow = waiting && since.current !== null && now - since.current > 180e3;

  let body: JSX.Element | null = null;
  if (wallet.paused) body = <p className="advice-line wait">Phone off (pretend). Your pay will wait for you.</p>;
  else if (wallet.status === 'error') body = (
    <div className="problem" role="alert">
      <p>{plain(wallet.message) ? plain(wallet.message) + '.' : 'Your wallet stopped.'}</p>
      <button className="btn ghost small" onClick={wallet.restart}>Try again</button>
    </div>
  );
  else if (wallet.status === 'full') body = <p className="err">{plain(wallet.message) ? plain(wallet.message) + '.' : 'Your wallet is full.'}</p>;
  // The wallet lost its connection and is getting it back: say so, even if the pay is already safe.
  else if (tabStuck) body = <p className="advice-line wait" role="alert">{OTHER_TAB}</p>;
  else if (wallet.status === 'starting' && /reconnect/i.test(wallet.message || '')) body = <p className="advice-line wait">Reconnecting. Your pay is safe and waits for you.</p>;
  else if (wallet.status === 'starting' && waiting) body = (
    <>
      <p className="advice-line wait">{plain(wallet.message) || 'Starting your wallet'}.{KNOWN.test(wallet.message || '') && !/reconnect/i.test(wallet.message || '') ? ' The first time takes about two minutes.' : ''}</p>
      {!localStorage.getItem(WALLET_READY) && <p className="small"><b>Keep this screen on.</b> This happens only once.</p>}
    </>
  );
  else if (line) body = <p className={'advice-line' + (waiting ? ' wait' : '')}>{line}</p>;

  return (
    <div className="advice" aria-live="polite">
      {body}
      {slow && !wallet.paused && <p className="small">This is taking longer than usual. Keep this page open, and tell {s.firm.name} if it has not changed soon.</p>}
      {s.state === 'IN_PROGRESS' && s.blocks.some(b => b.state === 'STARTED') && <p className="quiet small">Need to leave early? Ask the manager to end the shift. The part you are working is still paid.</p>}
      {owed && <p className="quiet small">You do not need this open while you work. After your shift, open this link once, any time within {lapse}, and your pay lands in about a minute.</p>}
      <p className="quiet small">Your pay goes to a wallet we made on this phone, in this browser, when you accepted. Only this phone can spend it, and it signs for your pay by itself.</p>
    </div>
  );
}

function Details({ shift: s }: { shift: Shift }) {
  return (
    <dl className="facts">
      <div><dt>Pay</dt><dd>{payLine(s)}</dd></div>
      {/* Only while a cancel could still happen: after that, the line is noise. */}
      {tripCents(s) > 0 && ['PROPOSED', 'ACCEPTED', 'SETTING_ASIDE', 'SET_ASIDE'].includes(s.state) && <div><dt>Late cancel</dt><dd>{money(tripCents(s))} for your trip if they cancel {lateWords(s)}</dd></div>}
      <div><dt>You pay</dt><dd>Nothing</dd></div>
    </dl>
  );
}


function Holds({ shift: s }: { shift: Shift }) {
  if (['PROPOSED', 'ACCEPTED', 'SETTING_ASIDE', 'NOT_FUNDED'].includes(s.state)) return null;
  const showTrip = s.trip && (s.state === 'CANCELLED_LATE' || s.state === 'SET_ASIDE');
  return (
    <section aria-label="Your pay, part by part">
      <ul className="holds">
        {s.blocks.map(b => (
          <li key={b.i} className={'hold ' + b.state.toLowerCase()}>
            <span>{partRange(s, b.i)}</span><span>{money(b.payCents)}</span><span className="word">{holdWord(b)}</span>
          </li>
        ))}
        {showTrip && s.trip && (
          <li className={'hold ' + s.trip.state.toLowerCase()}>
            <span>Trip pay</span><span>{money(s.trip.payCents)}</span>
            <span className="word">{s.state === 'SET_ASIDE' ? (s.arrivedAt ? 'yours if they keep you out' : `only if they cancel ${lateWords(s)}`) : holdWord(s.trip)}</span>
          </li>
        )}
      </ul>
    </section>
  );
}

/** The keys warning and the recovery code, kept out of the way until needed. */
function LosePhone() {
  const [code, setCode] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <details className="menu" onToggle={async e => {
      if (!(e.target as HTMLDetailsElement).open || code) return;
      try { setCode((await getWallet()).recoveryCode()); } catch (x) { setErr((x as Error).message); }
    }}>
      <summary>If you lose this phone</summary>
      <p className="small">The keys to your pay live in this browser, so keep using it and don't clear its data.</p>
      <p className="small">Write this code on paper. On a new phone, open <Link to="/restore">the new phone page</Link> and type it to collect pay that has not arrived yet. Anyone with the code can collect it, so keep it private.</p>
      {code && <CodeGroups code={code} />}
      {err && <p className="err">{err}</p>}
      <p className="quiet small">Money that already arrived in this phone's wallet is not covered, for now.</p>
    </details>
  );
}

/** A link a landlord or lender can open, and a code that proves the phone is the worker's. */
export function IncomeProof({ open }: { open?: boolean }) {
  const [link, setLink] = useState<string | null>(null);
  const [word, setWord] = useState('');
  const [proof, setProof] = useState<string | null>(null);
  const share = link ? `https://wa.me/?text=${encodeURIComponent('My shifts paid through Hourfast: ' + link)}` : '';
  return (
    <section className={open ? 'stack' : 'stack tight'} aria-label="Proof of income">
      {open && <h2 className="sub" style={{ marginTop: 8 }}>Show your <span className="it">income.</span></h2>}
      <p className="small">A landlord or lender can open a link that lists the shifts you were paid for.</p>
      {!link ? (
        <Action kind="ghost" busyText="Making your link" onRun={async () => setLink(await (await getWallet()).incomeLink())}>Share proof of income</Action>
      ) : (
        <div className="share appear">
          <p className="link" translate="no">{link}</p>
          <div className="row"><Copy text={link} label="Copy link" /><a className="btn ghost small" href={share} target="_blank" rel="noreferrer">Send on WhatsApp</a></div>
        </div>
      )}
      <details className="menu prove">
        <summary>Asked to prove the link is really yours?</summary>
        <ol className="how">
          <li>The landlord or lender opens your link and gives you a word, any word, like <b>mango</b>.</li>
          <li>Type that word here and tap <b>Make my code</b>.</li>
          <li>Show them the code. Their page checks it: only this phone can make it, so they know the shifts are yours.</li>
        </ol>
        <form className="stack tight" onSubmit={e => e.preventDefault()}>
          <label className="field"><span>The word they gave you</span>
            <input value={word} onChange={e => { setWord(e.target.value); setProof(null); }} maxLength={40} autoCapitalize="off" placeholder="mango" />
          </label>
          <Action kind="ghost" disabled={!word.trim()} busyText="Making your code" onRun={async () => setProof(await (await getWallet()).proveIncome(word.trim()))}>Make my code</Action>
        </form>
        {proof && (
          <div className="stack tight appear">
            <QR text={proof} label="Your proof code as a QR code" />
            <p className="link" translate="no">{proof}</p>
            <div className="row"><Copy text={proof} label="Copy code" /></div>
          </div>
        )}
      </details>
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

  // Keep the wallet total current as parts are paid (a local read, no network cost).
  useEffect(() => { if (!active) return; const t = setInterval(() => { const w = ref.current; if (w && !pausedRef.current) w.balanceCents().then(setBalance, () => {}); }, 15000); return () => clearInterval(t); }, [active]);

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

function Contact({ id, workerKey }: { id: string; workerKey: string }) {
  const [c, setC] = useState('');
  useEffect(() => { api.contact(id, workerKey).then(r => setC(r.contact)).catch(() => {}); }, [id, workerKey]);
  return c ? <p className="quiet">Questions about the job: <b>{c}</b></p> : null;
}

/** Holds a screen wake lock while on, and takes it again when the worker comes back to the tab. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    if (!on || !wl) return;
    let lock: { release(): Promise<void> } | null = null, gone = false;
    const take = () => { if (document.visibilityState === 'visible') wl.request('screen').then(l => { if (gone) l.release(); else lock = l; }, () => {}); };
    take();
    document.addEventListener('visibilitychange', take);
    return () => { gone = true; document.removeEventListener('visibilitychange', take); lock?.release().catch(() => {}); };
  }, [on]);
}

/** Facebook, Instagram, TikTok and other apps open links in their own browser, which keeps the keys away from Chrome
 *  and may clear them. Android web views say "; wv)" in their user agent. */
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|TikTok|musical_ly|BytedanceWebview|Snapchat|; wv\)/i;

/** Whether the keys to the pay are at risk in this browser: an app's own browser, or a private tab. */
function useKeysRisk(): 'in-app' | 'private' | null {
  const [risk, setRisk] = useState<'in-app' | 'private' | null>(() => (IN_APP.test(navigator.userAgent) ? 'in-app' : null));
  useEffect(() => {
    if (risk) return;
    // Private tabs get a small storage allowance (Chrome gives them about 100 MB, a normal tab gigabytes).
    navigator.storage?.estimate?.().then(e => { if (e.quota && e.quota < 200e6) setRisk('private'); }, () => {});
  }, [risk]);
  return risk;
}

function OpenInChrome() {
  const android = /Android/i.test(navigator.userAgent);
  const intent = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`;
  return (
    <div className="warn" role="note">
      <p><b>Open this in {android ? 'Chrome' : 'Safari'} to keep your pay safe.</b> This app's own browser can lose the keys to your pay.</p>
      <div className="row">
        {android && <a className="btn main small" href={intent}>Open in Chrome</a>}
        <Copy text={location.href} label="Copy the link" />
      </div>
    </div>
  );
}

/** The worker's own record of shifts on CKB, saved with the worker's key. Anyone can check it without asking us. */
export function WorkRecord() {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <details className="menu">
      <summary>Save my work record on CKB</summary>
      <p className="small">Your shifts, signed with your own key, on a public record anyone can check. It takes about a minute.</p>
      {!msg?.startsWith('Saved and checked') && <Action kind="ghost" busyText="Saving" onRun={async () => {
        const w = await getWallet() as HourfastWallet & { publishRecord(): Promise<unknown>; checkWorker(l: string): Promise<{ ok: boolean; onChain?: { shifts: number; worked: number; noShows: number } }> };
        await w.publishRecord();
        const lock = await w.workerLock();
        for (let i = 0; i < 40; i++) {
          const c = await w.checkWorker(lock).catch(() => null);
          if (c?.ok && c.onChain) { const n = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`; setMsg(`Saved and checked on CKB: ${n(c.onChain.shifts, 'shift')}, ${c.onChain.worked} worked, ${n(c.onChain.noShows, 'no-show')}.`); return; }
          await new Promise(r => setTimeout(r, 3000));
        }
        setMsg('Saved. CKB has not shown it yet. Check again in a minute.');
      }}>Save my record</Action>}
      {msg && <p className="small" role="status">{msg}</p>}
    </details>
  );
}
