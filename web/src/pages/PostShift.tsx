import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, saved } from '../api';
import { Action, Arrow, Copy, Page, useCountUp } from '../ui';
import { feeFor, lockFor, money, SET_ASIDE_HOURS } from '../words';

const pad = (n: number) => String(n).padStart(2, '0');
const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toCents = (v: string) => Math.round(Number(v) * 100);

const FEE_PERCENT = 3;
/** A new test wallet can receive $30 in total (docs/BUILD.md). */
const MAX_TEST_CENTS = 3000;

export default function PostShift() {
  const navigate = useNavigate();
  // This is a test site, so short demo blocks are on by default: a judge who posts the defaults sees it finish in minutes.
  const soon = new Date(Date.now() + 30 * 60e3); soon.setSeconds(0, 0);
  const [f, setF] = useState({
    firmName: saved.firmName(), title: 'Waiter', place: '', details: '', contact: '', startsAt: localInput(soon),
    workers: 1, blocks: 3, blockMinutes: 90, pay: '6', trip: '3', cutoffHours: '2', autoLock: true, demo: true, demoSeconds: '60',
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
      // A demo shift must start within 2 hours, so move the start close when demo is switched on.
      if (k === 'demo' && v && Date.parse(o.startsAt) - Date.now() > 2 * 3600e3) n.startsAt = localInput(new Date(Date.now() + 30 * 60e3));
      // Suggest half a block for the trip pay until the firm picks its own: every worker we asked found less too small.
      if (k === 'pay' && !touchedTrip) n.trip = String(Math.max(1, Math.round(Number(v) / 2)));
      return n;
    });
    if (k === 'trip') setTouchedTrip(true);
  };

  const pay = toCents(f.pay), trip = toCents(f.trip), wages = pay * f.blocks;
  // Each problem names its field, and shows only after the first Post or after the person leaves that field.
  const all = useMemo(() => {
    const p: [string, string][] = [];
    if (!f.firmName.trim()) p.push(['firmName', 'Add your firm\'s name.']);
    if (!f.title.trim()) p.push(['title', 'Add a job title.']);
    if (!(pay >= 100 && pay <= 10000)) p.push(['pay', 'Pay per block must be from $1 to $100.']);
    if (!(trip >= 100 && trip <= pay)) p.push(['trip', 'Trip pay must be from $1 up to the pay for one block.']);
    if (!f.startsAt || isNaN(Date.parse(f.startsAt))) p.push(['startsAt', 'Pick a start time.']);
    else if (Date.parse(f.startsAt) < Date.now() - 60e3) p.push(['startsAt', 'The start time has passed.']);
    if (f.demo && !(Number(f.demoSeconds) >= 5 && Number(f.demoSeconds) <= 600)) p.push(['demoSeconds', 'Demo blocks must last 5 to 600 seconds.']);
    if (f.demo && Date.parse(f.startsAt) - Date.now() > 2 * 3600e3) p.push(['startsAt', 'A demo shift must start within 2 hours.']);
    if (!f.demo && f.blocks * f.blockMinutes > 480) p.push(['blocks', 'A shift is at most 8 hours.']);
    // A new worker's test wallet can receive $30 in total, so a bigger shift could not be paid on this test site.
    if (pay >= 100 && trip >= 100 && wages + trip > MAX_TEST_CENTS) p.push(['pay', `On this test site a new worker can receive up to ${money(MAX_TEST_CENTS)} in total. Lower the pay so wages and trip pay add up to ${money(MAX_TEST_CENTS)} or less.`]);
    return p;
  }, [f, pay, trip, wages]);
  const problems = all.filter(([k]) => tried || touched[k]).map(([, m]) => m);
  const bad = (k: string) => (tried || touched[k]) && all.some(([x]) => x === k);
  /** The message for one field, shown right under it. */
  const Err = ({ k }: { k: string }) => {
    const m = (tried || touched[k]) ? all.filter(([x]) => x === k).map(([, t]) => t) : [];
    return m.length ? <p className="err small" id={'e-' + k} role="alert">{m[0]}</p> : null;
  };
  const total = useCountUp(lockFor(f.blocks, pay, trip), 400);

  if (posted) {
    const text = `${f.title} shift, ${f.blocks} × ${money(pay)}. Pay set aside before you travel: ${posted.url}`;
    return (
      <Page wide title="Share your shift">
        <section className="stack narrow">
          <h1 className="title">Share this link in <span className="it">your group.</span></h1>
          <p>The first person to accept gets the shift. You set the pay aside after they accept.</p>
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
          <label className="field"><span>Your firm</span><input id="f-firmName" value={f.firmName} onChange={set('firmName')} onBlur={blur('firmName')} aria-invalid={bad('firmName')} autoComplete="organization" maxLength={60} /><Err k="firmName" /></label>
          <label className="field"><span>Job</span><input id="f-title" value={f.title} onChange={set('title')} onBlur={blur('title')} aria-invalid={bad('title')} maxLength={60} /><Err k="title" /></label>
          <label className="field"><span>Workers needed</span>
            <select id="f-workers" value={f.workers} onChange={e => setF(o => ({ ...o, workers: Number(e.target.value) }))}>
              {Array.from({ length: 20 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n === 1 ? '1 worker' : `${n} workers, as a team`}</option>)}
            </select>
          </label>
          {f.workers > 1 && <p className="quiet small" style={{ marginTop: -8 }}>Each worker gets their own link and door code. You set the pay aside, or cancel, for everyone at once.</p>}
          <label className="field"><span>Place <em>(optional)</em></span><input value={f.place} onChange={set('place')} maxLength={80} /></label>
          <label className="field"><span>What they will be doing <em>(optional)</em></span><textarea rows={3} value={f.details} onChange={set('details')} maxLength={600} placeholder="Serve drinks at a wedding for 120 guests. Black trousers, white shirt." /></label>
          <p className="quiet small" style={{ marginTop: -8 }}>Anyone with the shift link can read this. Keep private details for the contact below.</p>
          <label className="field"><span>Your contact for the worker <em>(optional)</em></span><input value={f.contact} onChange={set('contact')} maxLength={120} placeholder="WhatsApp +44 7700 900123, ask for Sam" /></label>
          <p className="quiet small" style={{ marginTop: -8 }}>Only the worker who accepts sees this.</p>
          <label className="field"><span>Starts</span><input id="f-startsAt" type="datetime-local" value={f.startsAt} onChange={set('startsAt')} onBlur={blur('startsAt')} aria-invalid={bad('startsAt')} /><Err k="startsAt" /></label>
          <div className="pair">
            <label className="field"><span>Blocks</span>
              <select id="f-blocks" value={f.blocks} onChange={e => setF(o => ({ ...o, blocks: Number(e.target.value) }))}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="field"><span>Minutes each</span>
              <select value={f.blockMinutes} onChange={e => setF(o => ({ ...o, blockMinutes: Number(e.target.value) }))}>
                {[30, 60, 90, 120, 150].map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>
          <p className="quiet small" style={{ marginTop: -8 }}>The shift is split into blocks, up to 8 hours in all (for example 4 blocks of 120 minutes). The worker is paid as each block ends.{!f.demo && pay > 0 && <> That is {money(Math.round(pay * 60 / f.blockMinutes))} an hour.</>}</p>
          <Err k="blocks" />
          <label className="check"><input type="checkbox" checked={f.demo} onChange={set('demo')} />
            <span>Short demo blocks ({f.demoSeconds || 60} seconds) <span className="quiet" style={{ fontWeight: 400 }}>instead of {f.blockMinutes} minutes</span></span>
          </label>
          {f.demo && (
            <label className="field"><span>Seconds per block</span><input type="number" min={5} max={600} value={f.demoSeconds} onChange={set('demoSeconds')} onBlur={blur('demoSeconds')} aria-invalid={bad('demoSeconds')} id="f-demoSeconds" /><Err k="demoSeconds" /></label>
          )}
          <div className="pair">
            <label className="field"><span>Pay per block ($)</span><input type="number" inputMode="decimal" min={1} max={100} step="0.01" id="f-pay" value={f.pay} onChange={set('pay')} onBlur={blur('pay')} aria-invalid={bad('pay')} /></label>
            <label className="field"><span>Trip pay if you cancel late ($)</span><input type="number" inputMode="decimal" min={1} step="0.01" id="f-trip" value={f.trip} onChange={set('trip')} onBlur={blur('trip')} aria-invalid={bad('trip')} aria-describedby="trip-help" /></label>
          </div>
          <p id="trip-help" className="quiet small">From $1 up to one block's pay. We suggest half a block: workers told us less does not cover the trip.</p>
          <Err k="pay" /><Err k="trip" />
          <label className="field"><span>A cancel is late if it comes less than</span>
            <select value={f.cutoffHours} onChange={set('cutoffHours')}>
              {['1', '2', '4', '6'].map(h => <option key={h} value={h}>{h} hour{h === '1' ? '' : 's'} before the start</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={f.autoLock} onChange={e => setF({ ...f, autoLock: e.target.checked })} /> <span>Set the pay aside for me as soon as it is allowed (6 hours before the start), so I cannot forget</span></label>
        </div>

        <aside className="total" aria-live="polite">
          <p className="quiet">{f.workers > 1 ? `You set aside, for ${f.workers} workers` : 'You set aside'}</p>
          <p className="amount">{money(total * f.workers)}</p>
          <dl className="sum">
            {f.workers > 1 && <div><dt>Each worker</dt><dd>{money(lockFor(f.blocks, pay, trip))}</dd></div>}
            <div><dt>Wages, {f.blocks} × {money(pay)}</dt><dd>{money(wages)}</dd></div>
            <div><dt>Trip pay</dt><dd>{money(trip)}</dd></div>
            <div><dt>Our fee, {FEE_PERCENT}%</dt><dd>{money(f.blocks * feeFor(pay) + feeFor(trip))}</dd></div>
          </dl>
          <p className="quiet small">Nothing is taken now. It comes from your Hourfast payroll account (in real use topped up by bank transfer; here, test money). You set it aside after someone accepts, from {SET_ASIDE_HOURS} hours before the start. If the shift goes ahead, the trip pay and its fee come back to you.</p>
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
              startsAt: new Date(f.startsAt).toISOString(), blocks: f.blocks, blockMinutes: f.blockMinutes,
              payPerBlockCents: pay, tripPayCents: trip, cutoffMinutes: Number(f.cutoffHours) * 60, autoLock: f.autoLock,
              ...(f.demo ? { demoBlockSeconds: Number(f.demoSeconds) } : {}),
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
    </Page>
  );
}
