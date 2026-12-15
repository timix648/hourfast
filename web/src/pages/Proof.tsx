import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Hold, ProofRun, ProofSummary } from '../api';
import { Copy, Loading, Page, Problem } from '../ui';
import { clock, day, money } from '../words';

const OUTCOME: Record<string, string> = {
  DONE: 'Finished and paid', CANCELLED_LATE: 'Cancelled late, trip paid', CANCELLED_EARLY: 'Cancelled in time',
  NO_SHOW: 'Nobody clocked in', NOT_FUNDED: 'Could not set aside', PROPOSED: 'Waiting for a worker',
  ACCEPTED: 'Accepted', SETTING_ASIDE: 'Setting aside', SET_ASIDE: 'Set aside', IN_PROGRESS: 'Running',
};
const secs = (n: number) => n < 90 ? `${Math.round(n * 10) / 10} s` : n < 5400 ? `${Math.round(n / 60)} min` : `${Math.round(n / 360) / 10} h`;
const paid = (h: Hold) => h.state === 'PAID_WORKER' || h.state === 'CLAIMED';
const holdsOf = (r: ProofRun) => [...r.blocks, ...(r.trip ? [r.trip] : [])];
const startOf = (r: ProofRun) => Date.parse(r.events[0]?.at || '') || 0;
const problemRun = (r: ProofRun) => r.state === 'NOT_FUNDED' || holdsOf(r).some(h => h.state === 'REVIEW');

/** Honest context for runs that look wrong. */
const NOTES: Record<string, string> = {
  sh_198bb733: 'Our first long test, before a wallet fix that morning. The firm got the $1.03 back; the test phone did not get its $1.',
};

type Item = { kind: 'run'; r: ProofRun } | { kind: 'group'; runs: ProofRun[] };

/** Runs that started in the same minute with the same result (a load test) fold into one line. */
function fold(runs: ProofRun[]): Item[] {
  const out: Item[] = [];
  for (let i = 0; i < runs.length;) {
    const r = runs[i], min = Math.floor(startOf(r) / 60000);
    let j = i + 1;
    while (j < runs.length && runs[j].state === r.state && Math.floor(startOf(runs[j]) / 60000) === min && !problemRun(runs[j])) j++;
    if (j - i >= 4 && !problemRun(r)) out.push({ kind: 'group', runs: runs.slice(i, j) }); else for (let k = i; k < j; k++) out.push({ kind: 'run', r: runs[k] });
    i = j;
  }
  return out;
}

export default function Proof() {
  const [runs, setRuns] = useState<ProofRun[] | null>(null);
  const [mock, setMock] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [filter, setFilter] = useState<'all' | 'problems'>('all');
  const [sum, setSum] = useState<ProofSummary | null>(null);
  useEffect(() => { api.summary().then(setSum, () => {}); }, []);
  const load = () => { setError(null); api.proof().then(r => { setRuns(r.shifts); setMock(!!r.mock); }, setError); };
  useEffect(load, []);

  if (!runs) return <Page wide title="Proof">{error ? <Problem error={error} retry={load} /> : <Loading what="Loading every run" />}</Page>;

  const all = runs.flatMap(holdsOf);
  const review = all.filter(h => h.state === 'REVIEW');
  const byState = runs.reduce<Record<string, number>>((a, r) => ({ ...a, [r.state]: (a[r.state] || 0) + 1 }), {});
  const shown = [...runs].sort((x, y) => startOf(y) - startOf(x)).filter(r => filter === 'all' || problemRun(r));

  return (
    <Page wide title="Proof" mock={mock}>
      <h1 className="title rise">Every run, <span className="it">as it happened.</span></h1>
      <p className="lede">Each line is a shift run on the test network through our real payment path, including the ones that went wrong. Nothing here is edited.</p>

      {runs.length === 0 ? <p className="quiet">No runs yet.</p> : (
        <>
          <dl className="tally">
            <div><dt>Runs</dt><dd>{runs.length}</dd></div>
            <div><dt>Paid to workers</dt><dd>{money(all.filter(paid).reduce((a, h) => a + h.payCents, 0))}</dd></div>
            <div><dt>Came back to firms</dt><dd>{money(all.filter(h => h.state === 'RETURNED').reduce((a, h) => a + h.payCents, 0))}</dd></div>
            <div><dt>Payments being checked</dt><dd>{review.length}</dd></div>
          </dl>
          {sum && (
            <p className="small">
              {sum.secondsToSetAsideMedian !== null && <>Setting pay aside takes {secs(sum.secondsToSetAsideMedian)} (median). </>}
              {sum.secondsPayWaitedMedian !== null && <>Once sent, pay reached the phone in {secs(sum.secondsPayWaitedMedian)} (median); the longest wait, with the phone off, was {secs(sum.secondsPayWaitedLongest!)}. </>}
              {sum.lateCancels.total > 0 && <>Of {sum.lateCancels.total} late cancels, the trip pay reached the worker in {sum.lateCancels.tripPaid}.</>}
            </p>
          )}
          <p className="quiet small">
            {Object.entries(byState).map(([k, v]) => `${OUTCOME[k] || k}: ${v}`).join(', ')}
          </p>

          <div className="row" role="group" aria-label="Show">
            <button className="btn ghost small" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All runs</button>
            <button className="btn ghost small" aria-pressed={filter === 'problems'} onClick={() => setFilter('problems')}>Only problems</button>
          </div>

          {shown.length === 0 ? <p className="quiet">No problem runs.</p> : (
            <Days runs={shown} />
          )}
        </>
      )}
      <p className="quiet small">
        Want to try it yourself? <Link to="/break">Try to break it</Link>. Every receipt is signed: download the <a href="/api/evidence">full evidence file</a> and check it with <code>ops/verify-evidence.mjs</code> from our repository.
      </p>
    </Page>
  );
}

function Days({ runs }: { runs: ProofRun[] }) {
  const days: [string, ProofRun[]][] = [];
  for (const r of runs) {
    const d = startOf(r) ? day(new Date(startOf(r)).toISOString()) : 'Unknown day';
    if (days.length && days[days.length - 1][0] === d) days[days.length - 1][1].push(r); else days.push([d, [r]]);
  }
  return (
    <>
      {days.map(([d, rs]) => (
        <section key={d} aria-label={d}>
          <h2 className="day">{d}</h2>
          <ul className="runs">
            {fold(rs).map(it => it.kind === 'run' ? <Run key={it.r.shiftId} r={it.r} /> : <Group key={it.runs[0].shiftId} runs={it.runs} />)}
          </ul>
        </section>
      ))}
    </>
  );
}

const took = (r: ProofRun) => {
  const first = r.events[0]?.at, last = r.events[r.events.length - 1]?.at;
  const t = first && last ? Math.round((Date.parse(last) - Date.parse(first)) / 1000) : null;
  return t === null ? '' : t < 120 ? `${t} s` : `${Math.round(t / 60)} min`;
};

function Run({ r }: { r: ProofRun }) {
  const first = r.events[0]?.at, t = took(r), note = NOTES[r.shiftId];
  return (
    <li className={'run' + (problemRun(r) ? ' bad' : '')}>
      <span className="t">{first ? clock(first) : ''}</span>
      <span className="what">
        <b>{OUTCOME[r.state] || r.state}</b>{t ? `, ${t}` : ''}. <Link className="quiet small" to={'/firm/s/' + r.shiftId}>{r.shiftId}</Link>
        {note && <span className="explain quiet" style={{ display: 'block' }}>{note}</span>}
      </span>
      <span className="chips">
        {r.blocks.map(b => <HoldChip key={b.i} h={b} label={'Block ' + (b.i + 1)} />)}
        {r.trip ? <HoldChip h={r.trip} label="Trip" /> : null}
      </span>
    </li>
  );
}

function Group({ runs }: { runs: ProofRun[] }) {
  const [open, setOpen] = useState(false);
  const r = runs[0], first = r.events[0]?.at;
  const what = r.state === 'CANCELLED_EARLY' && holdsOf(r).every(h => h.state === 'PROPOSED')
    ? `${runs.length} load-test shifts, cancelled in time, nothing set aside`
    : `${runs.length} load-test shifts, ${(OUTCOME[r.state] || r.state).toLowerCase()}`;
  if (open) return <>{runs.map(x => <Run key={x.shiftId} r={x} />)}</>;
  return (
    <li className="run group">
      <span className="t">{first ? clock(first) : ''}</span>
      <span className="what">{what}.</span>
      <span className="chips"><button className="btn ghost small" onClick={() => setOpen(true)}>Show all {runs.length}</button></span>
    </li>
  );
}

function HoldChip({ h, label }: { h: Hold; label: string }) {
  const word = paid(h) ? 'paid' : h.state === 'RETURNED' ? 'back' : h.state === 'REVIEW' ? 'checking' : h.state === 'PROPOSED' ? 'never set aside' : h.state.toLowerCase().replace('_', ' ');
  return (
    <details className={'chip ' + h.state.toLowerCase()}>
      <summary>{money(h.payCents)} {word}<span className="sr-only">, {label}</span></summary>
      {h.hash && <span className="hash"><code>{h.hash}</code> <Copy text={h.hash} label="Copy" /></span>}
    </details>
  );
}
