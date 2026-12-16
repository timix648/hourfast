import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, saved } from '../api';
import { Action, Copy, Loading, Page, Problem, useShift } from '../ui';
import { firmHeadline, firmHoldWord, FINAL, money, workerName } from '../words';

const KEY = 'hf.breakShift', BKEY = 'hf.borrowed.';

/** A guided page for judges: run a short real shift and try the ways it can go wrong. */
export default function Break() {
  const [id, setId] = useState<string | null>(() => localStorage.getItem(KEY));

  const start = async () => {
    const r = await api.post({
      firmName: 'Judge test', title: 'Waiter', place: '', startsAt: new Date(Date.now() + 30 * 60e3).toISOString(),
      blocks: 2, blockMinutes: 60, payPerBlockCents: 200, tripPayCents: 100, cutoffMinutes: 120, demoBlockSeconds: 60,
    });
    saved.setFirm(r.shift.id, { firmKey: r.firmKey, doorCode: r.doorCode });
    localStorage.setItem(KEY, r.shift.id);
    setId(r.shift.id);
  };

  return (
    <Page wide title="Try to break it">
      <h1 className="title rise">Try to <span className="it">break it.</span></h1>
      <p className="lede">
        Run a real two-minute shift with test money, then try the things that usually cost a worker money.
      </p>
      {!id ? (
        <div className="stack narrow">
          <Action kind="go" busyText="Posting" onRun={start}>Start a test shift</Action>
          <p className="why">Two blocks of $2, a minute each, and $1 trip pay. Prefer one screen? The <a href="/judge.html">judge page</a> plays both sides.</p>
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
        <Action kind="ghost" busyText="Stopping" onRun={stop('desk')}>Stop the payment desk</Action>
        <Action kind="ghost" busyText="Stopping" onRun={stop('backend')}>Stop the backend</Action>
      </div>
      {note && <p className="quiet small" role="status">{note}</p>}
    </div>
  );
}

function Run({ id, onNew }: { id: string; onNew: () => void }) {
  const [borrowed, setBorrowed] = useState<string | null>(() => localStorage.getItem(BKEY + id));
  const { shift: s, setShift, error, retry } = useShift(id);
  const firm = saved.firm(id);
  if (!s) return error ? <Problem error={error} retry={retry} /> : <Loading />;
  const worker = new URL('/s/' + id, location.origin).href;
  const key = firm?.firmKey;
  const done = FINAL.includes(s.state);

  return (
    <div className="break">
      <ol className="steps">
        <li className={s.state === 'PROPOSED' ? 'now' : 'past'}>
          <h2>Be the worker</h2>
          {s.state === 'PROPOSED' && !borrowed && <div className="stack tight">
            <Action kind="go" busyText="Borrowing" onRun={async () => { const r = await api.borrow(id, key); localStorage.setItem(BKEY + id, r.workerKey); setBorrowed(r.workerKey); setShift(r.shift); }}>Use our test phone</Action>
            <p className="why">Fastest. Our real test phone accepts in seconds.</p>
          </div>}
          {!borrowed && (
            <>
              <p className="small" style={{ marginTop: 12 }}>{s.state === 'PROPOSED' ? 'Or be the worker yourself, on another phone or tab:' : 'The worker\'s screen:'}</p>
              <div className="row"><Copy text={worker} label="Copy link" />
                <a className="btn ghost small" href={worker} target="_blank" rel="noreferrer">Open as the worker</a></div>
            </>
          )}
          {borrowed && <p className="quiet small">Our test phone is the worker for this shift. Its pay lands in its own Fiber wallet.</p>}
          {borrowed && s.state === 'SET_ASIDE' && <div className="row">
            <Action kind="go" busyText="Starting" onRun={async () => setShift((await api.clockIn(id, firm?.doorCode ?? '', borrowed)).shift)}>The worker arrives and enters the code</Action>
            {!s.arrivedAt && <Action kind="ghost" busyText="Telling the firm" onRun={async () => setShift((await api.arrived(id, borrowed)).shift)}>The worker is at the door, kept out</Action>}
          </div>}
        </li>
        <li className={s.state === 'ACCEPTED' ? 'now' : s.state === 'PROPOSED' ? '' : 'past'}>
          <h2>Be the firm: set the pay aside</h2>
          {s.state === 'ACCEPTED'
            ? <Action kind="go" busyText="Setting aside" onRun={async () => setShift((await api.setAside(id, key)).shift)}>Set aside for {workerName(s)}</Action>
            : <p className="quiet">{s.state === 'PROPOSED' ? 'Waiting for the worker to accept.' : 'Done.'}</p>}
        </li>
        <li className={s.state === 'SET_ASIDE' || s.state === 'IN_PROGRESS' ? 'now' : ''}>
          <h2>Now try one</h2>
          <ul className="tries">
            <Try title="Cancel late." text="The worker gets the $1 trip pay by itself.">
              {s.state === 'SET_ASIDE' && <Action kind="danger" busyText="Cancelling" onRun={async () => setShift((await api.cancel(id, key)).shift)}>Cancel late</Action>}
            </Try>
            <Try title="Switch the phone off." text={<>Start with code <span className="code-inline">{firm?.doorCode ?? ''}</span>, then press "Pretend this phone is off" on the worker's screen. Turn it back on after a block: the pay lands.</>} />
            <Try title="End early." text="The running block is paid, the rest comes back.">
              {s.state === 'IN_PROGRESS' && <Action kind="ghost" busyText="Ending" onRun={async () => setShift((await api.endEarly(id, key)).shift)}>End the shift now</Action>}
            </Try>
            <Try title="Keep the worker out." text={<>On the worker's screen, tap "They won't give me a code", then "I'm at the door". A minute later the trip pay arrives.</>} />
            <Try title="Lose the phone." text={<>Copy the code under "If you lose this phone", then type it on the <Link to="/restore">new phone page</Link> in another browser. Unpaid pay still comes.</>} />
            <Try title="Pay from your own Fiber wallet." text={<>Have a Fiber node? Before setting aside, open the <Link to={'/firm/s/' + id}>firm view</Link> and choose "Pay from my own Fiber wallet".</>} />
            <Try title="Stop our service." text="This really stops it. It restarts in seconds and carries on.">
              <StopButtons id={id} firmKey={key} />
            </Try>
          </ul>
        </li>
      </ol>

      <section className="ledger" aria-live="polite" aria-labelledby="ledger-h">
        <h2 id="ledger-h" className="sub">Where the money is</h2>
        <p className="strong">{firmHeadline(s)}</p>
        <ul className="holds">
          {s.blocks.map(b => <li key={b.i} className={'hold ' + b.state.toLowerCase()}><span>Block {b.i + 1}</span><span>{money(b.payCents)}</span><span className="word">{firmHoldWord(b)}</span></li>)}
          {s.trip && <li className={'hold ' + s.trip.state.toLowerCase()}><span>Trip pay</span><span>{money(s.trip.payCents)}</span><span className="word">{firmHoldWord(s.trip)}</span></li>}
        </ul>
        <ol className="events">
          {[...s.events].reverse().map(e => <li key={e.seq} className="appear"><time dateTime={e.at}>{new Date(e.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</time> {e.text || e.kind.replace(/_/g, ' ')}</li>)}
        </ol>
        <div className="row">
          <Link className="btn ghost small" to={'/firm/s/' + id}>Full firm view</Link>
          <button className="btn ghost small" onClick={onNew}>{done ? 'Start another' : 'Start over'}</button>
        </div>
      </section>
    </div>
  );
}
