import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Hold, ProofRun, ProofSummary } from '../api';
import DemoPhone from '../DemoPhone';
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
    return [what, `${money(r.trip!.payCents)} trip pay reached the worker${s && s < 15 ? ` ${s} s later` : ' by itself'}`];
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

/** Measured numbers only, under the buttons. Seconds for payouts only when they are short enough to be a fair claim. */
function HeroProof() {
  const [sum, setSum] = useState<ProofSummary | null>(null);
  useEffect(() => { api.summary().then(setSum, () => {}); }, []);
  if (!sum) return null;
  const lock = sum.secondsToSetAsideMedian, payout = sum.secondsPayWaitedMedian;
  return (
    <p className="hero-proof">
      Real payments on the Fiber test network: {sum.shifts} shifts so far. <Link to="/proof">See every one</Link>.
      {lock != null && lock < 15 && <> Pay locks in about {Math.max(1, Math.round(lock))} s after the firm presses.</>}
      {payout != null && payout < 15 && <> Each part is paid about {Math.round(payout)} s after it ends.</>}
      {' '}The worker pays nothing.
    </p>
  );
}

export default function Home() {
  return (
    <Page wide>
      <section className="home-hero">
        <div className="copy">
          <h1 className="display rise">Your shift pay, <span className="hl sweep">locked in</span> <span className="it">before you leave home.</span></h1>
          <p className="lede rise d1">
            The firm locks your pay in before you travel. If they cancel late, your trip is paid without anyone asking.
            If you work, you are paid as the shift goes, even with your phone off.
          </p>
          <div className="row rise d2">
            <Link className="btn go" to="/break">Try a 2-minute shift <Arrow /></Link>
            <Link className="btn ghost" to="/firm/new">Post a shift</Link>
          </div>
          <HeroProof />
          <p className="quiet small">Got a shift link? Open it from your message. Worked with us before? <Link to="/my-wallet">My wallet</Link> has your pay, and <Link to="/my-wallet#new-phone">a new phone</Link> gets it back.</p>
        </div>
        <DemoPhone />
      </section>

      <Recent />

      <section className="split" aria-labelledby="story-h">
        <h2 id="story-h">A Thursday <span className="it">evening.</span></h2>
        <ol className="timeline body">
          <li><p className="at">4:05 PM</p><p className="say">Ada leaves for a 6 PM catering shift: $72 for four and a half hours. The bus takes an hour.</p></li>
          <li><p className="at">5:10 PM</p><p className="say">"Sorry, we don't need you tonight." The fare is spent and the evening is gone. Usually, nothing is paid.</p></li>
          <li className="ours"><p className="at">Hourfast</p><p className="say">Before Ada left, her phone said "Safe to travel. $72 is locked in for you. If they cancel after 4:00 PM, $10 is yours for the trip." When the message comes, <span className="hl">the $10 is already on its way</span> to her.</p></li>
        </ol>
      </section>

      <section className="facts-strip" aria-label="How common this is">
        <figure>
          <p className="stat">60%</p>
          <figcaption>of UK workers in insecure jobs whose shifts were cancelled got two days' notice or less.</figcaption>
        </figure>
        <figure>
          <p className="stat">59%</p>
          <figcaption>typically get no compensation when a shift is cancelled. On zero hours contracts, 71%.</figcaption>
        </figure>
        <p className="source quiet small">
          Source: <a href="https://assets.publishing.service.gov.uk/media/6a7af526bbafcd1db3b6e3d1/experiences-of-workers-in-insecure-work-research-paper.pdf" rel="noreferrer">Experiences of workers in insecure work</a>, Ipsos for the UK Department for Business, May 2026, pages 6 and 8. Survey data is from the UK.
        </p>
      </section>

      <section className="split" aria-labelledby="also-h">
        <h2 id="also-h">Also <span className="it">true.</span></h2>
        <ul className="also body">
          <li>Your pay still arrives if your phone is off.</li>
          <li>Lose your phone? A recovery code gets the pay back.</li>
          <li>Show a landlord your income with one link.</li>
          <li>The worker pays nothing. The firm pays 3%.</li>
        </ul>
      </section>
    </Page>
  );
}
