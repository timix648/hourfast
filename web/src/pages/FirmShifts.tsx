import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, RosterView, Shift } from '../api';
import { Arrow, Page } from '../ui';
import { firmHeadline, FINAL, lockCents, money, paidCents, when } from '../words';

/** What this device posted: single shifts and teams, from the keys the post page saved. */
function postedHere() {
  const shifts: string[] = [], teams: string[] = [], inTeams = new Set<string>();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) || '';
    if (k.startsWith('hf.roster.')) {
      teams.push(k.slice('hf.roster.'.length));
      try { for (const x of JSON.parse(localStorage.getItem(k) || '{}').slots || []) inTeams.add(x.shiftId); } catch { /* skip */ }
    }
  }
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) || '';
    if (k.startsWith('hf.firm.') && !k.startsWith('hf.firm.name')) { const id = k.slice('hf.firm.'.length); if (!inTeams.has(id)) shifts.push(id); }
  }
  return { shifts, teams };
}

type Row = { kind: 'shift'; s: Shift } | { kind: 'team'; t: RosterView };
const startOf = (r: Row) => Date.parse(r.kind === 'shift' ? r.s.startsAt : r.t.startsAt);
/** The firm has something to do: lock in the pay, or someone is at the door. */
const needsYou = (r: Row) => r.kind === 'shift' ? r.s.state === 'ACCEPTED' || (r.s.state === 'SET_ASIDE' && !!r.s.arrivedAt) : r.t.accepted > r.t.setAside;

/** The firm's own list: every shift posted from this device, newest first, with what needs doing. */
export default function FirmShifts() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    const { shifts, teams } = postedHere();
    Promise.all([
      ...shifts.map(id => api.get(id).then(r => ({ kind: 'shift', s: r.shift }) as Row, () => null)),
      ...teams.map(id => api.roster(id).then(t => ({ kind: 'team', t }) as Row, () => null)),
    ]).then(list => setRows((list.filter(Boolean) as Row[]).sort((a, b) => Number(needsYou(b)) - Number(needsYou(a)) || startOf(b) - startOf(a))));
  }, []);

  const open = rows?.filter(r => r.kind === 'shift' ? !FINAL.includes(r.s.state) : r.t.done + r.t.cancelledLate < r.t.slots) ?? [];
  const past = rows?.filter(r => !open.includes(r)) ?? [];
  return (
    <Page wide title="Your shifts">
      <h1 className="title rise">Your <span className="it">shifts.</span></h1>
      <p className="lede" style={{ marginTop: 8 }}>Every shift posted from this device. Open one to lock in the pay, show the door code or see the receipt.</p>
      <div className="row" style={{ margin: '16px 0 8px' }}><Link className="btn go" to="/firm/new">Post a shift <Arrow /></Link></div>
      {!rows ? <p className="quiet">Loading your shifts.</p> : rows.length === 0 ? (
        <p className="quiet">No shifts posted from this device yet.</p>
      ) : (
        <>
          {open.length > 0 && <List title="Coming up and running" rows={open} />}
          {past.length > 0 && <List title="Finished and cancelled" rows={past} />}
        </>
      )}
      <p className="quiet small" style={{ marginTop: 32 }}>Shifts are kept on the device that posted them, with no account. On another phone or browser you will not see them here, so keep each shift's link if you switch devices.</p>
    </Page>
  );
}

function List({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <section className="wallet-part" aria-label={title}>
      <h2 className="sub">{title}</h2>
      <ul className="holds my-shifts firm-shifts">
        {rows.map(r => r.kind === 'shift' ? (
          <li key={r.s.id} className={'hold' + (needsYou(r) ? ' needs' : '')}>
            <span><b>{r.s.title}</b>{r.s.worker?.name ? <> with {r.s.worker.name}</> : null}<br /><span className="quiet small">{when(r.s.startsAt)}</span><br /><span className="small">{firmHeadline(r.s)}</span></span>
            <span className="amt">{FINAL.includes(r.s.state) || r.s.state === 'IN_PROGRESS' ? <>{money(paidCents(r.s))}<br /><span className="quiet small">paid</span></> : <>{money(lockCents(r.s))}<br /><span className="quiet small">{r.s.state === 'PROPOSED' || r.s.state === 'ACCEPTED' ? 'to lock in' : 'locked in'}</span></>}</span>
            <Link className="word" to={'/firm/s/' + r.s.id}>{needsYou(r) ? (r.s.state === 'ACCEPTED' ? 'Lock in' : 'Door code') : 'Open'}</Link>
          </li>
        ) : (
          <li key={r.t.roster} className={'hold' + (needsYou(r) ? ' needs' : '')}>
            <span><b>{r.t.title}</b>, team of {r.t.slots}<br /><span className="quiet small">{when(r.t.startsAt)}</span><br /><span className="small">{r.t.accepted} of {r.t.slots} accepted, {r.t.setAside} locked in, {r.t.done} finished</span></span>
            <span className="amt">{money(r.t.paidCents)}<br /><span className="quiet small">paid</span></span>
            <Link className="word" to={'/firm/t/' + r.t.roster}>{needsYou(r) ? 'Lock in' : 'Open'}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
