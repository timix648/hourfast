import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, FirmRecord, saved, Shift } from '../api';
import { Action, Copy, Loading, Page, Problem, useNow, useShift } from '../ui';
import { blockLength, FINAL, firmHeadline, firmHoldWord, lockCents, money, SET_ASIDE_HOURS, shiftPayCents, tripCents, when, workerName } from '../words';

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
          <p className="eyebrow-line">{s.title} for {s.firm.name}, {when(s.startsAt)}</p>
          <h1 className="title">{firmHeadline(s)}</h1>
          {error && <p className="err" role="status">We lost touch with Hourfast for a moment. Trying again.</p>}
          {!mine && <p className="quiet">You are viewing this shift. Only the device that posted it can change it.</p>}

          {s.state === 'PROPOSED' && (
            <div className="share">
              <p>Share this link in your group:</p>
              <code className="link" tabIndex={0}>{invite}</code>
              <Copy text={invite} label="Copy link" />
            </div>
          )}

          {mine && s.state === 'ACCEPTED' && (
            <div className="stack">
              <p>This locks {money(lockCents(s))}: {money(shiftPayCents(s))} wages, {money(tripCents(s))} trip pay and our fee. {workerName(s)} is told not to travel until it is done.</p>
              {tooEarly && <p className="quiet">You can set the pay aside from {SET_ASIDE_HOURS} hours before the start, which is {when(new Date(start - SET_ASIDE_HOURS * 3600e3).toISOString())}.</p>}
              <Action disabled={tooEarly} busyText="Setting aside" onRun={async () => setShift((await api.setAside(s.id, key)).shift)}>
                Set aside {money(lockCents(s))}
              </Action>
            </div>
          )}

          {mine && (s.state === 'SET_ASIDE' || s.state === 'IN_PROGRESS') && mine.doorCode && (
            <div className="door">
              <p className="quiet">Door code. Show it to {workerName(s)} when they arrive.</p>
              {s.state === 'SET_ASIDE' && s.arrivedAt && (
                <p className="strong">{workerName(s)} has been at the door since {new Date(s.arrivedAt).toLocaleTimeString()}. If the shift has not started {s.demoBlockSeconds ? '1 minute' : '15 minutes'} after the start time, the trip pay goes to them.</p>
              )}
              <p className="code-big" aria-label={'Door code ' + mine.doorCode.split('').join(' ')}>{mine.doorCode}</p>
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
            <div><dt>Blocks</dt><dd>{s.blocks.length} × {money(s.payPerBlockCents)}, {blockLength(s)}</dd></div>
            <div><dt>Trip pay</dt><dd>{money(tripCents(s))} if you cancel less than {s.cutoffMinutes / 60} h before</dd></div>
            <div><dt>Locks</dt><dd>{money(lockCents(s))} with our 3% fee</dd></div>
            {s.place && <div><dt>Place</dt><dd>{s.place}</dd></div>}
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
          <span>Block {b.i + 1}</span><span>{money(b.payCents)}</span><span className="word">{firmHoldWord(b)}</span>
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
          ? 'This is a late cancel. Nothing has been set aside, so nothing is owed, but it goes on your record.'
          : late
          ? `This is a late cancel. ${money(tripCents(s))} goes to ${workerName(s)} for the trip, and it cannot be undone. The rest comes back to you.`
          : s.state === 'SET_ASIDE' ? 'You are cancelling in time. Everything you set aside comes back to you.' : 'Nothing has been set aside, so nothing is owed.'}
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
      <p id="end-q" className="strong">The block that is running is paid in full. Later blocks come back to you.</p>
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
          <li key={e.seq}><time dateTime={e.at}>{new Date(e.at).toLocaleTimeString()}</time> {e.text || e.kind.replace(/_/g, ' ')}</li>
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
    <p className="quiet small">
      This firm's record: {r.shifts} shifts posted, {r.setAside} with pay set aside, {r.cancelledLate} cancelled late
      {r.noShows !== undefined ? `, ${r.noShows} with nobody clocking in` : ''}. <Link to="/proof">See every run</Link>
    </p>
  );
}
