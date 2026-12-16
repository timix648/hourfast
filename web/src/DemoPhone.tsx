import { Logo } from './Logo';
import { useEffect, useRef, useState } from 'react';
import { prefersStill, useCountUp } from './ui';
import { money } from './words';

// The home page phone: Ada's shift told in eight seconds, drawn with the worker screen's own styles.
// Amber "Don't travel yet", then green "Safe to travel", then the first part runs and is paid.
// It plays twice, then rests on the paid state. Under reduced motion it shows the paid state at once.

type Phase = 'wait' | 'safe' | 'work' | 'paid';
const STEPS: [Phase, number][] = [['wait', 1500], ['safe', 1500], ['work', 2500], ['paid', 2500]];
const PART = 2400, TOTAL = 7200, TRIP = 1000;

export default function DemoPhone() {
  const still = prefersStill();
  // k counts steps across both plays: 0 to 7. It rests on step 7, the paid state.
  const LAST = STEPS.length * 2 - 1;
  const [k, setK] = useState(still ? LAST : 0);
  const [visible, setVisible] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const phase = STEPS[k % STEPS.length][0];

  // Pause while the phone is off screen.
  useEffect(() => {
    const el = box.current; if (!el || !('IntersectionObserver' in window)) return;
    const o = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    o.observe(el); return () => o.disconnect();
  }, []);

  useEffect(() => {
    if (still || !visible || k >= LAST) return;
    const t = window.setTimeout(() => setK(x => x + 1), STEPS[k % STEPS.length][1]);
    return () => clearTimeout(t);
  }, [still, visible, k, LAST]);

  const paid = useCountUp(phase === 'paid' ? PART : 0, 400);
  const tone = phase === 'wait' ? 'wait' : 'good';

  return (
    <div className="shot" ref={box}>
      <div className="phone" role="img" aria-label="A worker's phone in Hourfast. Don't travel yet, then Safe to travel: $72 is locked in, and $10 is theirs for the trip if the firm cancels late. Then the first part is paid: $24 of $72.">
        <div className="phone-screen worker" aria-hidden="true">
          <p className="ph-top"><span className="mark"><Logo size={20} />Hourfast</span><span className="tag">Test money</span></p>
          <p className="eyebrow-line">Waiter for Riverside Catering</p>
          <p className="when-big">{phase === 'work' || phase === 'paid' ? 'Started Thu, 6:00 PM' : 'Thu, 6:00 PM'}</p>
          <div className={'hero-wrap ' + tone + (phase === 'safe' ? ' arrived' : '')}>
            {phase === 'wait' && <p className="travel no">Don't travel yet.</p>}
            {phase === 'safe' && <p className="travel yes"><Tick /> Safe to travel.</p>}
            {(phase === 'wait' || phase === 'safe') && <p className="amount">{money(TOTAL)}</p>}
            {(phase === 'work' || phase === 'paid') && (
              <div className="progress">
                <p className="amount">{money(paid)}<span className="of">of {money(TOTAL)}</span></p>
                <ol className="bar">
                  <li className={'seg ' + (phase === 'paid' ? 'paid_worker' : 'started')}>{phase === 'work' && <i className="fill" />}</li>
                  <li className={'seg ' + (phase === 'paid' ? 'started' : '')} />
                  <li className="seg" />
                </ol>
              </div>
            )}
            <p className="hero">
              {phase === 'wait' && <>Riverside Catering has not locked in your {money(TOTAL)} yet.</>}
              {phase === 'safe' && <>{money(TOTAL)} is locked in for you. If they cancel after 4:00 PM, <span className="it">{money(TRIP)} is yours</span> for the trip.</>}
              {phase === 'work' && <>Working 6:00 to 7:30 PM. Paid <span className="it">at 7:30 PM.</span></>}
              {phase === 'paid' && <>Working 7:30 to 9:00 PM. {money(PART)} paid so far.</>}
            </p>
          </div>
          <p className={'advice-line' + (phase === 'wait' ? ' wait' : '')}>{phase === 'wait' ? 'Wait for it before you leave.' : 'You can put your phone away.'}</p>
          <dl className="facts">
            <div><dt>Pay</dt><dd>{money(TOTAL)}, paid in 3 parts, every 90 minutes.</dd></div>
            <div><dt>Late cancel</dt><dd>{money(TRIP)} for your trip if they cancel after 4:00 PM</dd></div>
            <div><dt>You pay</dt><dd>Nothing</dd></div>
          </dl>
          {phase === 'paid' && <p className="ph-toast">+{money(PART)} paid</p>}
        </div>
      </div>
      {!still && k >= LAST && <button type="button" className="btn ghost small replay" onClick={() => setK(0)}>Replay</button>}
    </div>
  );
}

function Tick() {
  return (
    <svg className="tick" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
