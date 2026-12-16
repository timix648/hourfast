import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Hold, ProofRun } from '../api';
import { Arrow, Page } from '../ui';
import { money } from '../words';

const paid = (h?: Hold | null) => !!h && (h.state === 'PAID_WORKER' || h.state === 'CLAIMED');
const secsBetween = (r: ProofRun, from: string[], to: string[]) => {
  const a = r.events.find(e => from.includes(e.kind)), b = r.events.find(e => to.includes(e.kind));
  return a && b ? Math.max(1, Math.round((Date.parse(b.at) - Date.parse(a.at)) / 1000)) : null;
};

/** One honest line per real run, for the three newest under the headline. */
function describe(r: ProofRun): [string, string] | null {
  const blocks = r.blocks.filter(paid).reduce((a, b) => a + b.payCents, 0);
  if (r.state === 'DONE' && blocks) return ['Full shift', `${money(blocks)} paid to the worker`];
  if (r.state === 'CANCELLED_LATE' && paid(r.trip)) {
    const s = secsBetween(r, ['cancelled', 'not_let_in'], ['trip_paid_worker', 'trip_claimed']);
    const what = r.events.some(e => e.kind === 'not_let_in') ? 'Kept out at the door' : 'Late cancel';
    return [what, `${money(r.trip!.payCents)} trip pay reached the worker${s && s < 600 ? ` ${s} s later` : ''}`];
  }
  if (r.state === 'CANCELLED_EARLY' && [...r.blocks, r.trip].some(h => h?.state === 'RETURNED')) return ['Cancelled in time', 'everything went back to the firm'];
  if (r.state === 'NO_SHOW') return ['Nobody came', 'everything went back to the firm'];
  if (r.state === 'DISPUTED') return ['Arrival disputed', 'trip pay went back to the firm, marked on both records'];
  return null;
}

function Recent() {
  const [lines, setLines] = useState<[string, string][]>([]);
  useEffect(() => {
    api.proof().then(p => {
      const start = (r: ProofRun) => Date.parse(r.events[0]?.at || '') || 0;
      const l = [...p.shifts].sort((a, b) => start(b) - start(a)).map(describe).filter((x): x is [string, string] => !!x).slice(0, 3);
      setLines(l);
    }, () => {});
  }, []);
  if (lines.length < 3) return null;
  return (
    <section className="recent" aria-label="Recent real test runs">
      <ul>
        {lines.map(([a, b], i) => <li key={i}><Link to="/proof"><b>{a}:</b> <span className="quiet">{b}</span></Link></li>)}
      </ul>
      <Link className="textlink" to="/proof">See every run <Arrow /></Link>
    </section>
  );
}

export default function Home() {
  return (
    <Page wide>
      <section className="home-hero">
        <div className="copy">
          <h1 className="display rise">Your shift pay, <span className="hl sweep">set aside</span> <span className="it">before you leave home.</span></h1>
          <p className="lede rise d1">
            Hourfast sets aside a casual shift's pay before the worker travels. If the firm cancels late, the trip is paid
            by itself. Nobody has to ask.
          </p>
          <div className="row rise d2">
            <Link className="btn go" to="/firm/new">Post a shift <Arrow /></Link>
            <Link className="btn ghost" to="/break">Try it with test money</Link>
          </div>
        </div>
        <div className="shot rise d2">
          <img src="/worker-mid-shift.png" width={390} height={844} alt="The worker's phone in Hourfast, mid-shift: $2 of $4 paid. Block 2 of 2 running, paid when it ends." />
          <p className="note n1 float" aria-hidden="true">
            <span className="dot">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
            </span>
            <span><b>Block 1 paid</b><br /><span className="quiet">$2, as soon as it ended.</span></span>
          </p>
          <p className="note n2 float late" aria-hidden="true">
            <b>Block 2 of 2 running</b>
            <span className="track"><i /></span>
          </p>
        </div>
      </section>

      <Recent />

      <section className="split" aria-labelledby="story-h">
        <h2 id="story-h">A Thursday <span className="it">evening.</span></h2>
        <ol className="timeline body">
          <li><p className="at">4:05 PM</p><p className="say">Ada leaves for a 6 PM catering shift. Three blocks of 90 minutes, $24 each. The bus takes an hour.</p></li>
          <li><p className="at">5:10 PM</p><p className="say">"Sorry, we don't need you tonight." The fare is spent and the evening is gone. Usually, nothing is paid.</p></li>
          <li className="ours"><p className="at">Hourfast</p><p className="say">Before Ada left, her phone said "$72 set aside. If they cancel late, $10 is yours for the trip." When the message comes, <span className="hl">the $10 is already on its way</span> to her.</p></li>
        </ol>
      </section>

      <section className="facts-strip" aria-label="How common this is">
        <figure>
          <p className="stat">44%</p>
          <figcaption>of UK hospitality workers in insecure work had shifts cancelled with seven days' notice or less.</figcaption>
        </figure>
        <figure>
          <p className="stat">59%</p>
          <figcaption>typically get no compensation when a shift is cancelled. On zero hours contracts, 71%.</figcaption>
        </figure>
        <p className="source quiet small">
          Source: <a href="https://assets.publishing.service.gov.uk/media/6a7af526bbafcd1db3b6e3d1/experiences-of-workers-in-insecure-work-research-paper.pdf" rel="noreferrer">Experiences of workers in insecure work</a>, Ipsos for the UK Department for Business, May 2026, pages 6 to 9. Survey data is from the UK.
        </p>
      </section>

      <section className="split" aria-labelledby="also-h">
        <h2 id="also-h">Also <span className="it">true.</span></h2>
        <ul className="also body">
          <li>Pay waits while the phone is off.</li>
          <li>The keys stay on the worker's phone. We cannot take the pay for ourselves. If we failed to deliver it, the signed log would show it.</li>
          <li>A lost phone still collects, with a recovery code.</li>
          <li>A landlord can check a worker's income from a link.</li>
          <li>A firm can pay from its own Fiber wallet.</li>
          <li>The worker pays nothing. The firm pays 3%.</li>
        </ul>
      </section>
    </Page>
  );
}
