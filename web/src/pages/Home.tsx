import { Link } from 'react-router-dom';
import { Page } from '../ui';

export default function Home() {
  return (
    <Page wide>
      <section className="home-lead">
        <h1 className="display">Know your shift pay is set aside before you leave home.</h1>
        <p className="lede">
          Hourfast locks a casual shift's pay before the worker travels. If the firm cancels late, the worker
          still gets paid for the trip, without asking anyone.
        </p>
        <div className="row">
          <Link className="btn main" to="/break">Try it with test money</Link>
          <Link className="btn ghost" to="/firm/new">Post a shift</Link>
        </div>
      </section>

      <section className="story" aria-labelledby="story-h">
        <h2 id="story-h" className="sub">A Thursday evening</h2>
        <div className="story-cols">
          <div>
            <p className="when">16:05</p>
            <p>Ada leaves for an 18:00 catering shift. Three blocks of 90 minutes, $24 each. The bus takes an hour.</p>
          </div>
          <div>
            <p className="when">17:10</p>
            <p>"Sorry, we don't need you tonight." The fare is spent and the evening is gone. Usually, nothing is paid.</p>
          </div>
          <div>
            <p className="when">With Hourfast</p>
            <p>Before Ada left, her phone said <strong>"$72 set aside. If they cancel late, $10 is yours for the trip."</strong> When the message comes, the $10 is already on its way to her.</p>
          </div>
        </div>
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

      <section className="plain" aria-labelledby="plain-h">
        <h2 id="plain-h" className="sub">Plainly</h2>
        <ul className="plain-list">
          <li>The worker needs no coins, no seed phrase and pays nothing. The firm pays 3%.</li>
          <li>Pay is released block by block as the shift runs. If the phone is off, the pay waits for it.</li>
          <li>The money is held where we cannot spend it. We can delay a payment, and if we do, it goes back to the firm.</li>
          <li>Everything here uses test money. <Link to="/proof">Every test run, including failures</Link>.</li>
        </ul>
      </section>
    </Page>
  );
}
