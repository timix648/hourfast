import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, FirmRecord, saved, Shift } from '../api';
import { Action, Copy, Loading, Page, Problem, QR, useNow, useShift, PayChoices } from '../ui';
import { partRange, payLine, clock, FINAL, firmHeadline, firmHoldWord, lockCents, money, SET_ASIDE_HOURS, shiftPayCents, tripCents, when, workerName, startLine, startBy, timeOrDay } from '../words';

export default function FirmShift() {
  const { id = '' } = useParams();
  const { shift, setShift, error, retry } = useShift(id);
  const mine = saved.firm(id);
  const now = useNow(5000);

  if (!shift) {
    return <Page wide title="Your shift">{error ? <Problem error={error} retry={retry} /> : <Loading what="Opening the shift" />}</Page>;
  }
  const s = shift, key = mine?.firmKey;
  const start = Date.parse(s.startsAt);
  const late = start - now < s.cutoffMinutes * 60e3;
  const tooEarly = !s.demoBlockSeconds && start - now > SET_ASIDE_HOURS * 3600e3;
  const invite = new URL('/s/' + s.id, location.origin).href;

  return (
    <Page wide title={s.title} mock={s.mock}>
      <div className="firm">
        <section className="firm-main" aria-live="polite">
          {mine && <Link className="back-link" to="/firm">All your shifts</Link>}
          <p className="eyebrow-line rise">{s.title} for {s.firm.name}, <span style={{ whiteSpace: 'nowrap' }}>{startLine(s)}</span></p>
          <h1 className="title rise d1" key={s.state}>{firmHeadline(s)}</h1>
          {mine && <NextStep shift={s} />}
          {error && <p className="err" role="status">We lost touch with Hourfast for a moment. Trying again.</p>}
          {!mine && <p className="quiet">You are viewing this shift. Only the device that posted it can change it.</p>}

          {s.state === 'PROPOSED' && (
            <div className="share">
              <p>Share this link in your group:</p>
              <code className="link" tabIndex={0}>{invite}</code>
              <div className="row">
                <Copy text={invite} label="Copy link" />
                <a className="btn ghost small" href={'https://wa.me/?text=' + encodeURIComponent(`${s.title} shift, pay locked in before you travel: ${invite}`)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
              </div>
            </div>
          )}

          {mine && s.state === 'ACCEPTED' && (
            <div className="stack">
              <p>This locks in {money(lockCents(s))}: {money(shiftPayCents(s))} wages, {money(tripCents(s))} trip pay and our fee. {workerName(s)} is told not to travel until it is done.</p>
              <PayChoices legend="Pay from" name="pay-from" current="Hourfast payroll account" note="In real use you top it up by bank transfer and need no crypto. Here it holds test money." soon={['Bank transfer', 'Debit card']} />
              {tooEarly && <p className="why">You can lock in the pay from {SET_ASIDE_HOURS} hours before the start, which is {when(new Date(start - SET_ASIDE_HOURS * 3600e3).toISOString())}.</p>}
              <Action kind="go" disabled={tooEarly} busyText="Locking in" onRun={async () => setShift((await api.setAside(s.id, key)).shift)}>
                Lock in {money(lockCents(s))}
              </Action>
              {tooEarly && key && <label className="check"><input type="checkbox" checked={!!s.autoLock} onChange={async e => setShift((await api.autoLock(s.id, key, e.target.checked)).shift)} /> <span>{s.autoLock ? `We will lock it in by itself at ${when(s.lockOpensAt!)}. Keep enough in the wallet.` : 'Lock it in for me when the window opens'}</span></label>}
              <OwnWalletChoice shift={s} firmKey={key} now={now} onDone={setShift} />
            </div>
          )}

          {s.state === 'SETTING_ASIDE' && s.payer === 'own' && <PayThese shift={s} />}
          {s.state === 'NOT_FUNDED' && s.events.length > 0 && <p className="quiet">{s.events[s.events.length - 1].text}</p>}

          {mine && (s.state === 'SET_ASIDE' || s.state === 'IN_PROGRESS') && mine.doorCode && (
            <div className="door">
              <p className="quiet">Door code. Show it to {workerName(s)} when they arrive.</p>
              {s.state === 'SET_ASIDE' && !s.arrivedAt && <p className="small">{now > Date.parse(s.startsAt) ? `${workerName(s)} has not started yet. ` : ''}If {workerName(s)} has not started by <b>{timeOrDay(startBy(s))}</b>, the shift closes and everything comes back to you.</p>}
              {s.state === 'SET_ASIDE' && s.arrivedAt && (
                <>
                  <p className="strong">{workerName(s)} has been at the door since {clock(s.arrivedAt)}. If the shift has not started {s.demoBlockSeconds ? '1 minute' : '15 minutes'} after the start time, the trip pay goes to them.</p>
                  {key && <Action kind="ghost" busyText="Sending" onRun={async () => setShift((await api.disputeArrival(s.id, key)).shift)}>Nobody is at the door</Action>}
                  <p className="quiet small">If you press this, the trip pay comes back to you and the shift is marked as disputed on your record and the worker's.</p>
                </>
              )}
              <p className="code-big" aria-label={'Door code ' + mine.doorCode.split('').join(' ')}>{mine.doorCode.split('').map((d, i) => <span key={i} aria-hidden="true">{d}</span>)}</p>
              <div className="row"><Copy text={mine.doorCode} label="Copy code" /></div>
            </div>
          )}

          <Blocks shift={s} />

          {mine && ['PROPOSED', 'ACCEPTED', 'SET_ASIDE'].includes(s.state) && <Cancel shift={s} late={late} firmKey={key} onDone={setShift} />}
          {mine && s.state === 'IN_PROGRESS' && <EndEarly shift={s} firmKey={key} onDone={setShift} />}
          {FINAL.includes(s.state) && <Receipt shift={s} />}
        </section>

        <aside className="firm-side">
          <dl className="facts">
            <div><dt>Worker</dt><dd>{s.worker?.name || 'Nobody yet'}</dd></div>
            <div><dt>Pay</dt><dd>{payLine(s)}</dd></div>
            <div><dt>Trip pay</dt><dd>{money(tripCents(s))} if you cancel less than {s.cutoffMinutes / 60} hour{s.cutoffMinutes === 60 ? '' : 's'} before</dd></div>
            <div><dt>Locks in</dt><dd>{money(lockCents(s))}, including our 3% fee</dd></div>
            <div><dt>Paid from</dt><dd>{s.payer === 'own' ? 'Your own Fiber wallet' : 'Your Hourfast payroll account (test money)'}</dd></div>
            {s.place && <div><dt>Place</dt><dd>{s.place}</dd></div>}
            {s.details && <div><dt>The work</dt><dd>{s.details}</dd></div>}
          </dl>
          <Timeline shift={s} />
          <FirmRecordLine firmId={s.firm.id} />
        </aside>
      </div>
    </Page>
  );
}

function Blocks({ shift: s }: { shift: Shift }) {
  if (s.state === 'PROPOSED') return null;
  return (
    <ul className="holds">
      {s.blocks.map(b => (
        <li key={b.i} className={'hold ' + b.state.toLowerCase()}>
          <span>{partRange(s, b.i)}</span><span>{money(b.payCents)}</span><span className="word">{firmHoldWord(b)}</span>
        </li>
      ))}
      {s.trip && (
        <li className={'hold ' + s.trip.state.toLowerCase()}>
          <span>Trip pay</span><span>{money(s.trip.payCents)}</span><span className="word">{firmHoldWord(s.trip)}</span>
        </li>
      )}
    </ul>
  );
}

function Cancel({ shift: s, late, firmKey, onDone }: { shift: Shift; late: boolean; firmKey?: string; onDone: (s: Shift) => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button className="btn ghost danger-text" onClick={() => setAsking(true)}>Cancel this shift</button>;
  return (
    <div className="confirm" role="group" aria-labelledby="cancel-q">
      <p id="cancel-q" className="strong">
        {late && s.state !== 'SET_ASIDE'
          ? 'This is a late cancel. Nothing has been locked in, so nothing is owed, but it goes on your record.'
          : late
          ? `This is a late cancel. ${money(tripCents(s))} goes to ${workerName(s)} for the trip, and it cannot be undone. The rest comes back to you.`
          : s.state === 'SET_ASIDE' ? 'You are cancelling in time. Everything you lock in comes back to you.' : 'Nothing has been locked in, so nothing is owed.'}
      </p>
      <div className="row">
        <Action kind="danger" busyText="Cancelling" onRun={async () => onDone((await api.cancel(s.id, firmKey)).shift)}>Yes, cancel</Action>
        <button className="btn ghost" onClick={() => setAsking(false)}>Keep the shift</button>
      </div>
    </div>
  );
}

function EndEarly({ shift: s, firmKey, onDone }: { shift: Shift; firmKey?: string; onDone: (s: Shift) => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button className="btn ghost" onClick={() => setAsking(true)}>End the shift early</button>;
  return (
    <div className="confirm" role="group" aria-labelledby="end-q">
      <p id="end-q" className="strong">The part that is running is paid in full. The rest comes back to you.</p>
      <div className="row">
        <Action kind="danger" busyText="Ending" onRun={async () => onDone((await api.endEarly(s.id, firmKey)).shift)}>Yes, end now</Action>
        <button className="btn ghost" onClick={() => setAsking(false)}>Keep going</button>
      </div>
    </div>
  );
}

function Receipt({ shift: s }: { shift: Shift }) {
  const all = [...s.blocks, ...(s.trip ? [s.trip] : [])];
  const paid = all.filter(h => ['PAID_WORKER', 'CLAIMED'].includes(h.state)).reduce((a, h) => a + h.payCents, 0);
  const back = all.filter(h => h.state === 'RETURNED').reduce((a, h) => a + h.payCents, 0);
  const review = all.filter(h => h.state === 'REVIEW').length;
  return (
    <div className="receipt">
      <h2 className="sub">Receipt</h2>
      <dl className="sum">
        <div><dt>Paid to {workerName(s)}</dt><dd>{money(paid)}</dd></div>
        <div><dt>Came back to you</dt><dd>{money(back)}</dd></div>
      </dl>
      {review > 0 && <p className="quiet">We are checking {review === 1 ? 'one payment' : review + ' payments'}.</p>}
      <a className="quiet small" href={`/api/shifts/${s.id}/receipt`} target="_blank" rel="noreferrer">Signed receipt (data)</a>
    </div>
  );
}

function Timeline({ shift: s }: { shift: Shift }) {
  if (!s.events.length) return null;
  return (
    <section aria-label="What happened">
      <h2 className="sub">What happened</h2>
      <ol className="events">
        {[...s.events].reverse().slice(0, 12).map(e => (
          <li key={e.seq} className="appear"><time dateTime={e.at}>{new Date(e.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</time> {e.text || e.kind.replace(/_/g, ' ')}</li>
        ))}
      </ol>
    </section>
  );
}

function FirmRecordLine({ firmId }: { firmId: string }) {
  const [r, setR] = useState<FirmRecord | null>(null);
  useEffect(() => { api.record(firmId).then(setR, () => {}); }, [firmId]);
  if (!r) return null;
  return (
    <details className="menu">
      <summary>Firm record</summary>
    <p className="quiet small">
      {r.mock || firmId === 'firm_demo' ? 'Demo firm, shared by everyone testing this site: ' : "This firm's record: "}{r.shifts} shifts posted, {r.setAside} with pay locked in, {r.cancelledLate} cancelled late
      {r.noShows !== undefined ? `, ${r.noShows} with nobody clocking in` : ''}. <Link to="/proof">See every run</Link>
    </p>
    </details>
  );
}

/** A quieter second way to fund the shift: the firm pays our hold invoices from its own Fiber node. */
function OwnWalletChoice({ shift: s, firmKey, now, onDone }: { shift: Shift; firmKey?: string; now: number; onDone: (s: Shift) => void }) {
  const [open, setOpen] = useState(false);
  if (s.lockMode === 'rolling') return null;
  const tooEarly = !s.demoBlockSeconds && Date.parse(s.startsAt) - now > SET_ASIDE_HOURS * 3600e3;
  return (
    <div className="own">
      <button type="button" className="textlink" aria-expanded={open} onClick={() => setOpen(o => !o)}>Already run a Fiber node? Pay from it instead</button>
      {open && (
        <div className="stack tight appear">
          <p className="small">Pay these from your own Fiber node (version 0.11, test dollars). Nothing is taken until the work is done, and unused pay goes back to your wallet.</p>
          {tooEarly
            ? <p className="why">You can choose this from {SET_ASIDE_HOURS} hours before the start.</p>
            : <Action kind="ghost" busyText="Asking for invoices" onRun={async () => onDone((await api.setAside(s.id, firmKey, 'own')).shift)}>Show me what to pay</Action>}
        </div>
      )}
    </div>
  );
}

/** One line per hold invoice, with Copy and a QR, ticked when their node pays it. */
function PayThese({ shift: s }: { shift: Shift }) {
  // The server lists only unpaid lines, so remember each line and tick it when it is paid or leaves the list.
  const seen = useRef(new Map<string, { item: string; cents: number; invoice: string; paid: boolean }>());
  const now = s.payTheseInvoices ?? [];
  for (const v of seen.current.values()) if (!now.some(x => x.invoice === v.invoice)) v.paid = true;
  for (const x of now) seen.current.set(x.invoice, { ...x });
  const lines = [...seen.current.values()];
  return (
    <section className="own" aria-label="Invoices to pay">
      <p>Pay these from your own Fiber node (version 0.11, test dollars). Nothing is taken until the work is done, and unused pay goes back to your wallet.</p>
      {s.payBy && <p className="strong">Pay by {clock(s.payBy)}.</p>}
      <ul className="own-list">
        {lines.map(l => (
          <li key={l.invoice} className="appear">
            <div className="own-head"><span>{l.item[0].toUpperCase() + l.item.slice(1)}, {money(l.cents)}</span>{l.paid ? <span className="paid">Paid</span> : <span className="quiet">Waiting</span>}</div>
            {!l.paid && (
              <>
                <code className="link" tabIndex={0}>{l.invoice}</code>
                <div className="row"><Copy text={l.invoice} label="Copy invoice" /></div>
                <QR text={l.invoice} label={`QR code for the ${l.item} invoice`} />
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One short line saying what the firm does next. */
function NextStep({ shift: s }: { shift: Shift }) {
  const who = workerName(s);
  const line: Partial<Record<Shift['state'], string>> = {
    PROPOSED: 'Next: share the link. When someone accepts, you lock in the pay.',
    ACCEPTED: `Next: lock in the pay so ${who} can travel.`,
    SETTING_ASIDE: 'This takes a few seconds.',
    SET_ASIDE: `Next: when ${who} arrives, show them the door code.`,
    IN_PROGRESS: `Nothing to do. ${who} is paid as the shift goes.`,
    DONE: 'Your receipt is below.',
  };
  const t = line[s.state];
  return t ? <p className="next-step">{t}</p> : null;
}
