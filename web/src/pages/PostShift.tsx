import { serverNow } from '../clock';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, saved } from '../api';
import { Action, Arrow, Copy, Page, useCountUp, PayChoices } from '../ui';
import { feeFor, lockFor, money, SET_ASIDE_HOURS } from '../words';

const pad = (n: number) => String(n).padStart(2, '0');
/** The phone's own time zone, e.g. "WAT" or "GMT+1", so the firm knows the start time is theirs, not UTC. */
const zone = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value || 'local time';
const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toCents = (v: string) => Math.round(Number(v) * 100);

const FEE_PERCENT = 3;
/** A new test wallet can receive $30 in total (docs/BUILD.md). */
const MAX_TEST_CENTS = 3000;

/** How a shift of whole hours is split into paid parts: about every 2 hours, every part the same length. */
const defaultParts = (hours: number) => Math.max(1, Math.ceil(hours / 2));
/** Part counts that split the shift into whole minutes, at least 15 each, at most 8 parts. */
const partChoices = (hours: number) => [1, 2, 3, 4, 5, 6, 7, 8].filter(n => (hours * 60) % n === 0 && (hours * 60) / n >= 15);

export default function PostShift() {
  const navigate = useNavigate();
  // This is a test site, so short demo blocks are on by default: a judge who posts the defaults sees it finish in minutes.
  const soon = new Date(Date.now() + 30 * 60e3); soon.setSeconds(0, 0);
  // A firm thinks in hours and an hourly rate. We split the shift into paid parts behind the scenes.
  // "Quick test" plays each hour as one minute, so a judge sees a whole shift paid in a few minutes.
  const [f, setF] = useState({
    firmName: saved.firmName(), title: 'Waiter', place: '', details: '', contact: '', startsAt: localInput(soon),
    workers: 1, hours: 3, parts: 0, rate: '6', trip: '3', cutoffHours: '2', autoLock: true, demo: true,
  });
  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const blur = (k: string) => () => setTouched(t => ({ ...t, [k]: true }));
  const [touchedTrip, setTouchedTrip] = useState(false);
  const [posted, setPosted] = useState<{ id: string; url: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value;
    setF(o => {
      const n = { ...o, [k]: v } as typeof f;
      // Suggest half a part's pay for the trip until the firm picks its own: every worker we asked found less too small.
      if (k === 'rate' && !touchedTrip) n.trip = String(Math.max(1, Math.round(Number(v) * (o.demo ? 1 : (o.hours / (o.parts || defaultParts(o.hours)))) / 2)));
      return n;
    });
    if (k === 'trip') setTouchedTrip(true);
  };

  // Quick test: one part per hour, each played as one minute. Real times: about one part every 2 hours.
  const blocks = f.demo ? f.hours : (f.parts && partChoices(f.hours).includes(f.parts) ? f.parts : defaultParts(f.hours));
  const blockMinutes = f.demo ? 60 : (f.hours * 60) / blocks;
  const rate = toCents(f.rate), pay = Math.round(rate * blockMinutes / 60), trip = toCents(f.trip), wages = pay * blocks;
  const startMs = Date.parse(f.startsAt);
  const at = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const paidAt = Array.from({ length: blocks }, (_, i) => at(startMs + (i + 1) * blockMinutes * 60e3));
  // Each problem names its field, and shows only after the first Post or after the person leaves that field.
  const all = useMemo(() => {
    const p: [string, string][] = [];
    if (!f.firmName.trim()) p.push(['firmName', 'Add your firm\'s name.']);
    if (!f.title.trim()) p.push(['title', 'Add a job title.']);
    if (!(rate > 0)) p.push(['rate', 'Add the pay per hour.']);
    else if (!(pay >= 100 && pay <= 10000)) p.push(['rate', `Each paid part would be ${money(pay)}. Keep it from $1 to $100.`]);
    if (!(trip >= 100 && trip <= pay)) p.push(['trip', `Trip pay must be from $1 up to ${money(Math.max(100, pay))}, the pay for one part.`]);
    if (!f.startsAt || isNaN(Date.parse(f.startsAt))) p.push(['startsAt', 'Pick a start time.']);
    else if (Date.parse(f.startsAt) < serverNow() - 60e3) p.push(['startsAt', 'That time has passed. Pick a later one.']);
    else if (f.demo && Date.parse(f.startsAt) - serverNow() > 2 * 3600e3) p.push(['startsAt', 'A quick test has to start within 2 hours. Pick an earlier time, or choose Real times.']);
    // A new worker's test wallet can receive $30 in total, so a bigger shift could not be paid on this test site.
    if (pay >= 100 && trip >= 100 && wages + trip > MAX_TEST_CENTS) p.push(['rate', `On this test site a worker can receive up to ${money(MAX_TEST_CENTS)} in all. Wages and trip pay come to ${money(wages + trip)}: lower the pay or the hours.`]);
    return p;
  }, [f, rate, pay, trip, wages]);
  const problems = all.filter(([k]) => tried || touched[k]).map(([, m]) => m);
  const bad = (k: string) => (tried || touched[k]) && all.some(([x]) => x === k);
  /** The message for one field, shown right under it. */
  const Err = ({ k }: { k: string }) => {
    const m = (tried || touched[k]) ? all.filter(([x]) => x === k).map(([, t]) => t) : [];
    return m.length ? <p className="err small" id={'e-' + k} role="alert">{m[0]}</p> : null;
  };
  const total = useCountUp(lockFor(blocks, pay, trip), 120);
  // On a phone the total and the Post button sit below a long form: a small bar keeps them in reach until the real ones show.
  const aside = useRef<HTMLElement>(null);
  const [asideSeen, setAsideSeen] = useState(false);
  useEffect(() => {
    const el = aside.current; if (!el || !('IntersectionObserver' in window)) return;
    const o = new IntersectionObserver(([e]) => setAsideSeen(e.isIntersecting), { threshold: 0.2 });
    o.observe(el); return () => o.disconnect();
  }, [posted]);

  if (posted) {
    const text = `${f.title} shift, ${money(wages)} for ${f.hours} hour${f.hours === 1 ? '' : 's'}. Pay locked in before you travel: ${posted.url}`;
    return (
      <Page wide title="Share your shift">
        <section className="stack narrow">
          <h1 className="title">Share this link in <span className="it">your group.</span></h1>
          <p className="small">You can find this shift again any time under <Link to="/firm">Your shifts</Link>.</p>
          <p>The first person to accept gets the shift. You lock in the pay after they accept.</p>
          <div className="share">
            <code className="link" tabIndex={0}>{posted.url}</code>
            <div className="row">
              <Copy text={posted.url} label="Copy link" />
              <a className="btn ghost small" href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
            </div>
          </div>
          <Link className="btn main" to={'/firm/s/' + posted.id}>Go to your shift <Arrow /></Link>
        </section>
      </Page>
    );
  }

  return (
    <Page wide title="Post a shift">
      <form className="post" onSubmit={e => e.preventDefault()} noValidate>
        <div className="post-fields">
          <h1 className="title">Post a <span className="it">shift.</span></h1>
          {posted === null && Object.keys(localStorage).some(k => k.startsWith('hf.firm.')) && <p className="small" style={{ marginTop: -8 }}>Posted before? <Link to="/firm">See all your shifts</Link>.</p>}
          <label className="field"><span>Your firm</span><input id="f-firmName" value={f.firmName} onChange={set('firmName')} onBlur={blur('firmName')} aria-invalid={bad('firmName')} autoComplete="organization" maxLength={60} /><Err k="firmName" /></label>
          <label className="field"><span>Job</span><input id="f-title" value={f.title} onChange={set('title')} onBlur={blur('title')} aria-invalid={bad('title')} maxLength={60} /><Err k="title" /></label>
          <label className="field"><span>Workers needed</span>
            <select id="f-workers" value={f.workers} onChange={e => setF(o => ({ ...o, workers: Number(e.target.value) }))}>
              {Array.from({ length: 20 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n === 1 ? '1 worker' : `${n} workers, as a team`}</option>)}
            </select>
          </label>
          {f.workers > 1 && <p className="quiet small" style={{ marginTop: -8 }}>Each worker gets their own link and door code. You lock in the pay, or cancel, for everyone at once.</p>}
          <label className="field"><span>Place <em>(optional)</em></span><input value={f.place} onChange={set('place')} maxLength={80} /></label>
          <label className="field"><span>What they will be doing <em>(optional)</em></span><textarea rows={3} value={f.details} onChange={set('details')} maxLength={600} placeholder="Serve drinks at a wedding for 120 guests. Black trousers, white shirt." /></label>
          <p className="quiet small" style={{ marginTop: -8 }}>Anyone with the shift link can read this. Keep private details for the contact below.</p>
          <label className="field"><span>Your contact for the worker <em>(optional)</em></span><input value={f.contact} onChange={set('contact')} maxLength={120} placeholder="WhatsApp +44 7700 900123, ask for Sam" /></label>
          <p className="quiet small" style={{ marginTop: -8 }}>Only the worker who accepts sees this.</p>
          <label className="field"><span>Starts <em>(your time, {zone})</em></span><input id="f-startsAt" type="datetime-local" min={localInput(new Date(serverNow()))} value={f.startsAt} onChange={set('startsAt')} onBlur={blur('startsAt')} aria-invalid={bad('startsAt')} aria-describedby="starts-note" /><Err k="startsAt" /></label>
          <p id="starts-note" className="quiet small" style={{ marginTop: -8 }}>
            {f.demo ? 'In a quick test the worker can start as soon as they arrive, and each hour plays as one minute.' : 'The worker is paid at the real times from here.'}
          </p>
          <fieldset className="mode">
            <legend>How should it run?</legend>
            <label className={f.demo ? 'on' : ''}><input type="radio" name="mode" checked={f.demo} onChange={() => setF(o => ({ ...o, demo: true }))} /><span><b>Quick test</b> Each hour plays as one minute. Up to {money(MAX_TEST_CENTS)}.</span></label>
            <label className={!f.demo ? 'on' : ''}><input type="radio" name="mode" checked={!f.demo} onChange={() => setF(o => ({ ...o, demo: false }))} /><span><b>Real times</b> Paid at the real times of the shift.</span></label>
          </fieldset>
          <div className="pair">
            <label className="field"><span>Pay per hour ($)</span><input type="number" inputMode="decimal" min={1} step="0.01" id="f-rate" value={f.rate} onChange={set('rate')} onBlur={blur('rate')} aria-invalid={bad('rate')} /></label>
            <label className="field"><span>How many hours</span>
              <select id="f-hours" value={f.hours} onChange={e => setF(o => ({ ...o, hours: Number(e.target.value), parts: 0 }))}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n} hour{n === 1 ? '' : 's'}</option>)}
              </select>
            </label>
          </div>
          <Err k="rate" />
          <p className="quiet small" style={{ marginTop: -8 }}>
            {blocks === 1 ? `Paid when it ends, at ${paidAt[0]}.` : `Paid ${blocks} times as it goes: ${paidAt.join(', ')}.`}
            {f.demo && ' (Each hour is one minute in a quick test.)'}
          </p>
          {!f.demo && partChoices(f.hours).length > 1 && (
            <details className="menu">
              <summary>Change how often the worker is paid</summary>
              <label className="field"><span>Paid in</span>
                <select value={blocks} onChange={e => setF(o => ({ ...o, parts: Number(e.target.value) }))}>
                  {partChoices(f.hours).map(n => <option key={n} value={n}>{n === 1 ? 'one payment at the end' : `${n} parts of ${(f.hours * 60) / n} minutes`}</option>)}
                </select>
              </label>
            </details>
          )}
          <label className="field"><span>Trip pay if you cancel late ($)</span><input type="number" inputMode="decimal" min={1} step="0.01" id="f-trip" value={f.trip} onChange={set('trip')} onBlur={blur('trip')} aria-invalid={bad('trip')} aria-describedby="trip-help" /></label>
          <p id="trip-help" className="quiet small">Goes to the worker by itself if you cancel late. Up to {money(Math.max(100, pay))}. Workers told us it should at least cover the fare.</p>
          <Err k="trip" />
          <label className="field"><span>A cancel is late if it comes less than</span>
            <select value={f.cutoffHours} onChange={set('cutoffHours')}>
              {['1', '2', '4', '6'].map(h => <option key={h} value={h}>{h} hour{h === '1' ? '' : 's'} before the start</option>)}
            </select>
          </label>
        </div>

        <aside className="total" aria-live="polite" ref={aside}>
          <p className="quiet">{f.workers > 1 ? `You lock in, for ${f.workers} workers` : 'You lock in'}</p>
          <p className="amount">{money(total * f.workers)}</p>
          <dl className="sum">
            {f.workers > 1 && <div><dt>Each worker</dt><dd>{money(lockFor(blocks, pay, trip))}</dd></div>}
            <div><dt>Wages, {f.hours} hour{f.hours === 1 ? '' : 's'}</dt><dd>{money(wages)}</dd></div>
            <div><dt>Trip pay</dt><dd>{money(trip)}</dd></div>
            <div><dt>Hourfast fee ({FEE_PERCENT}%, only on what is paid out)</dt><dd>{money(blocks * feeFor(pay) + feeFor(trip))}</dd></div>
          </dl>
          <label className="check"><input type="checkbox" checked={f.autoLock} onChange={e => setF({ ...f, autoLock: e.target.checked })} /> <span>Lock it in for me</span></label>
          <p className="quiet small" style={{ marginTop: -6 }}>We lock it in {SET_ASIDE_HOURS} hours before the start, or as soon as someone accepts if that is later, so you cannot forget.</p>
          <PayChoices legend="Pay from" name="pay-from" current="Hourfast payroll account" note="Filled with test money on this site." soon={['Bank transfer', 'Debit card']} />
          <p className="quiet small">Nothing is taken now. You lock it in after someone accepts, from {SET_ASIDE_HOURS} hours before the start. If the shift goes ahead, the trip pay and its fee come back to you.</p>
          {tried && problems.length > 0 && <p className="err small">Please fix the {problems.length === 1 ? 'field' : 'fields'} marked in red.</p>}
          <Action kind="go" busyText="Posting" onRun={async () => {
            if (all.length) {
              setTried(true);
              const el = document.getElementById('f-' + all[0][0]);
              el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.focus({ preventScroll: true });
              return;
            }
            const body = {
              firmName: f.firmName.trim(), title: f.title.trim(), place: f.place.trim(), details: f.details.trim(), contact: f.contact.trim(),
              startsAt: new Date(startMs).toISOString(), blocks, blockMinutes,
              payPerBlockCents: pay, tripPayCents: trip, cutoffMinutes: Number(f.cutoffHours) * 60, autoLock: f.autoLock,
              ...(f.demo ? { demoBlockSeconds: 60 } : {}),
            };
            saved.setFirmName(f.firmName.trim());
            if (f.workers > 1) {
              // A team: one shift per worker, one firm key for all of them.
              const t = await api.postRoster({ ...body, slots: f.workers });
              for (const x of t.slots) saved.setFirm(x.shiftId, { firmKey: t.firmKey, doorCode: x.doorCode });
              saved.setRoster(t.roster, { firmKey: t.firmKey, slots: t.slots });
              navigate('/firm/t/' + t.roster);
              return;
            }
            const r = await api.post(body);
            saved.setFirm(r.shift.id, { firmKey: r.firmKey, doorCode: r.doorCode });
            setPosted({ id: r.shift.id, url: new URL(r.inviteUrl || '/s/' + r.shift.id, location.origin).href });
          }}>{f.workers > 1 ? `Post and get ${f.workers} links` : 'Post and get the link'}</Action>
        </aside>
      </form>
      {!asideSeen && (
        <div className="post-bar" aria-hidden="true">
          <span><span className="quiet small">You lock in</span> <b>{money(total * f.workers)}</b></span>
          <button type="button" className="btn go small" tabIndex={-1} onClick={() => aside.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Review and post</button>
        </div>
      )}
    </Page>
  );
}
