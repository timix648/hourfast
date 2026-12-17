import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, RosterView, saved, ShiftState } from '../api';
import { Action, Copy, Loading, Page, Problem } from '../ui';
import { money, when } from '../words';

/** What each worker's place in the team is doing, in the firm's words. */
const STATE: Record<ShiftState, string> = {
  PROPOSED: 'Waiting for someone to accept', ACCEPTED: 'Accepted, pay not locked in yet', SETTING_ASIDE: 'Locking in the pay',
  SET_ASIDE: 'Pay locked in', IN_PROGRESS: 'Working', DONE: 'Finished and paid', CANCELLED_LATE: 'Cancelled late',
  CANCELLED_EARLY: 'Cancelled in time', NO_SHOW: 'Nobody came', DISPUTED: 'Arrival disputed', NOT_FUNDED: 'Could not lock in',
};
const OPEN: ShiftState[] = ['PROPOSED', 'ACCEPTED', 'SETTING_ASIDE', 'SET_ASIDE'];

/** A team booked with one post: live counts, every worker's link and code, and one button for everyone. */
export default function Team() {
  const { id = '' } = useParams();
  const mine = saved.roster(id);
  const [t, setT] = useState<RosterView | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [asking, setAsking] = useState(false);
  const [report, setReport] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => api.roster(id).then(r => { if (live) { setT(r); setError(null); } }, e => { if (live) setError(e); });
    load(); const timer = setInterval(load, 3000);
    return () => { live = false; clearInterval(timer); };
  }, [id]);

  if (!t) return <Page wide title="Your team">{error ? <Problem error={error} /> : <Loading what="Opening your team" />}</Page>;

  const link = (shiftId: string) => new URL('/s/' + shiftId, location.origin).href;
  const code = (shiftId: string) => mine?.slots.find(x => x.shiftId === shiftId)?.doorCode;
  const waiting = t.shifts.filter(s => s.state === 'PROPOSED');
  const toSetAside = t.shifts.filter(s => s.state === 'ACCEPTED').length;
  const canCancel = t.shifts.some(s => OPEN.includes(s.state));
  const allLinks = waiting.map((s, i) => `${i + 1}. ${link(s.id)}`).join('\n');
  const share = `${t.title} shifts, pay locked in before you travel. One link per person, first to accept gets it:\n${allLinks}`;

  const next =
    waiting.length === t.slots ? 'Next: share the links. Each person takes one.' :
    toSetAside ? `Next: lock in the pay for the ${toSetAside === 1 ? 'worker who has' : toSetAside + ' workers who have'} accepted.` :
    waiting.length ? `Waiting for ${waiting.length} more ${waiting.length === 1 ? 'worker' : 'workers'} to accept.` :
    t.working ? 'Nothing to do. Each worker is paid as the shift goes.' : null;

  const runAll = (what: 'set-aside' | 'cancel') => async () => {
    const r = await api.rosterAll(id, what, mine?.firmKey);
    setT(r); setAsking(false);
    const bad = r.done.filter(x => !x.ok);
    setReport(bad.length ? `${r.done.length - bad.length} done. ${bad.length} could not: ${bad[0].message}` : `${what === 'cancel' ? 'Cancelled' : 'Pay locked in'} for ${r.done.length} ${r.done.length === 1 ? 'worker' : 'workers'}.`);
  };

  return (
    <Page wide title={`Team for ${t.title}`}>
      <Link className="back-link" to="/firm">All your shifts</Link>
      <p className="eyebrow-line rise">{t.title}, {when(t.startsAt)}</p>
      <h1 className="title rise d1">Your team of <span className="it">{t.slots}.</span></h1>
      {!mine && <p className="quiet">You are viewing this team. Only the device that posted it can change it.</p>}
      {mine && next && <p className="next-step">{next}</p>}

      <dl className="tally">
        <div><dt>Accepted</dt><dd>{t.accepted} of {t.slots}</dd></div>
        <div><dt>Pay locked in</dt><dd>{t.setAside}</dd></div>
        <div><dt>Working</dt><dd>{t.working}</dd></div>
        <div><dt>Paid to the team</dt><dd>{money(t.paidCents)}</dd></div>
      </dl>

      {mine && (
        <div className="row" style={{ margin: '24px 0' }}>
          {toSetAside > 0 && (
            <Action kind="go" busyText="Locking in" onRun={runAll('set-aside')}>
              Lock in pay for {toSetAside === 1 ? '1 worker' : `${toSetAside} workers`}
            </Action>
          )}
          {waiting.length > 0 && (
            <>
              <Copy text={allLinks} label={`Copy ${waiting.length === 1 ? 'the link' : `all ${waiting.length} links`}`} />
              <a className="btn ghost small" href={'https://wa.me/?text=' + encodeURIComponent(share)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
            </>
          )}
        </div>
      )}
      {report && <p className="small" role="status">{report}</p>}

      <h2 className="sub">The team</h2>
      <ul className="runs">
        {t.shifts.map((s, i) => (
          <li key={s.id} className="run">
            <span className="t">Worker {i + 1}</span>
            <span className="what">
              <b>{s.worker || 'Nobody yet'}</b>{s.testPhone ? ' (our test phone)' : ''}. {!s.worker && s.state.startsWith('CANCELLED') ? 'Cancelled' : STATE[s.state]}{s.paidCents ? `, ${money(s.paidCents)} paid` : ''}.
            </span>
            <span className="chips team-acts">
              {mine && s.state === 'PROPOSED' && <Copy text={link(s.id)} label="Copy link" />}
              {mine && ['SET_ASIDE', 'IN_PROGRESS'].includes(s.state) && code(s.id) && <span>Door code <span className="code-inline">{code(s.id)}</span> </span>}
              <Link className="small" to={'/firm/s/' + s.id}>Open</Link>
            </span>
          </li>
        ))}
      </ul>

      {mine && canCancel && (
        !asking ? <button className="btn ghost danger-text" onClick={() => setAsking(true)}>Cancel the whole team</button> : (
          <div className="confirm" role="group" aria-labelledby="cancel-all">
            <p id="cancel-all" className="strong">This cancels every place that has not started. Anyone whose pay is locked in and is cancelled late gets their trip pay. The rest comes back to you.</p>
            <div className="row">
              <Action kind="danger" busyText="Cancelling" onRun={runAll('cancel')}>Yes, cancel everyone</Action>
              <button className="btn ghost" onClick={() => setAsking(false)}>Keep the team</button>
            </div>
          </div>
        )
      )}
    </Page>
  );
}
