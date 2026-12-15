import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Hold, ProofRun, ProofSummary } from '../api';
import { Copy, Loading, Page, Problem } from '../ui';
import { money } from '../words';

const OUTCOME: Record<string, string> = {
  DONE: 'Finished and paid', CANCELLED_LATE: 'Cancelled late, trip paid', CANCELLED_EARLY: 'Cancelled in time',
  NO_SHOW: 'Nobody clocked in', NOT_FUNDED: 'Could not set aside', PROPOSED: 'Waiting for a worker',
  ACCEPTED: 'Accepted', SETTING_ASIDE: 'Setting aside', SET_ASIDE: 'Set aside', IN_PROGRESS: 'Running',
};
const secs = (n: number) => n < 90 ? `${Math.round(n * 10) / 10} s` : n < 5400 ? `${Math.round(n / 60)} min` : `${Math.round(n / 360) / 10} h`;
const paid = (h: Hold) => h.state === 'PAID_WORKER' || h.state === 'CLAIMED';
const holdsOf = (r: ProofRun) => [...r.blocks, ...(r.trip ? [r.trip] : [])];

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
  const problemRun = (r: ProofRun) => r.state === 'NOT_FUNDED' || holdsOf(r).some(h => h.state === 'REVIEW');
  const byState = runs.reduce<Record<string, number>>((a, r) => ({ ...a, [r.state]: (a[r.state] || 0) + 1 }), {});
  const startOf = (r: ProofRun) => Date.parse(r.events[0]?.at || '') || 0;
  const shown = [...runs].sort((x, y) => startOf(y) - startOf(x)).filter(r => filter === 'all' || problemRun(r));

  return (
    <Page wide title="Proof" mock={mock}>
      <h1 className="title">Every run, as it happened</h1>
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
            {Object.entries(byState).map(([k, v]) => `${OUTCOME[k] || k}: ${v}`).join(' · ')}
          </p>

          <div className="row" role="group" aria-label="Show">
            <button className="btn ghost small" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All runs</button>
            <button className="btn ghost small" aria-pressed={filter === 'problems'} onClick={() => setFilter('problems')}>Only problems</button>
          </div>

          {shown.length === 0 ? <p className="quiet">No problem runs.</p> : (
            <div className="table-wrap" tabIndex={0} aria-label="Runs, newest first">
              <table className="runs">
                <thead><tr><th scope="col">When</th><th scope="col">Shift</th><th scope="col">Result</th><th scope="col">Blocks</th><th scope="col">Trip pay</th><th scope="col">Took</th></tr></thead>
                <tbody>
                  {shown.map(r => <Run key={r.shiftId} r={r} />)}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <p className="quiet small">
        Want to try it yourself? <Link to="/break">Try to break it</Link>. Every receipt is signed: download the <a href="/api/evidence">full evidence file</a> and check it with <code>ops/verify-evidence.mjs</code> from our repository.
      </p>
    </Page>
  );
}

function Run({ r }: { r: ProofRun }) {
  const first = r.events[0]?.at, last = r.events[r.events.length - 1]?.at;
  const took = first && last ? Math.round((Date.parse(last) - Date.parse(first)) / 1000) : null;
  return (
    <tr className={r.state === 'NOT_FUNDED' || holdsOf(r).some(h => h.state === 'REVIEW') ? 'bad' : ''}>
      <td>{first ? new Date(first).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</td>
      <td><Link to={'/firm/s/' + r.shiftId}>{r.shiftId}</Link></td>
      <td>{OUTCOME[r.state] || r.state}</td>
      <td>{r.blocks.map(b => <HoldChip key={b.i} h={b} label={'Block ' + (b.i + 1)} />)}</td>
      <td>{r.trip ? <HoldChip h={r.trip} label="Trip" /> : null}</td>
      <td>{took === null ? '' : took < 120 ? `${took} s` : `${Math.round(took / 60)} min`}</td>
    </tr>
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
