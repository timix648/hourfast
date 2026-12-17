import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, saved, Shift } from '../api';
import { getWallet } from '../wallet';
import { Action, Copy, Page, PayChoices, useCountUp, useSlow, OTHER_TAB } from '../ui';
import { clock, FINAL, money, receivedCents as received, when } from '../words';
import { CodeGroups, IncomeProof, WorkRecord } from './WorkerShift';
import { RestoreForm } from './Restore';

/** The shifts this phone accepted, from what the worker screen saved. */
function myShiftIds(): string[] {
  const ids: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) || '';
    if (k.startsWith('hf.worker.')) ids.push(k.slice('hf.worker.'.length));
  }
  return ids;
}

/** Pay locked in or on its way sits half-arrived in the wallet, and the wallet cannot send money out until it lands. */
const payMoving = (s: Shift) => !FINAL.includes(s.state) && [...s.blocks, ...(s.trip ? [s.trip] : [])].some(h => ['SET_ASIDE', 'STARTED', 'DUE', 'PAYING', 'REVIEW'].includes(h.state));
const waitingOnPhone = (s: Shift) => [...s.blocks, ...(s.trip ? [s.trip] : [])].some(h => ['DUE', 'PAYING'].includes(h.state));

/** The worker's own money: balance, shifts, cash out, recovery code and a new phone. */
export default function MyWallet() {
  const [ids] = useState(myShiftIds);
  const has = ids.length > 0 || !!localStorage.getItem('hf.walletReady');
  // "Lost your phone?" links here with #new-phone: go straight to the code box.
  useEffect(() => { if (location.hash) setTimeout(() => document.querySelector(location.hash)?.scrollIntoView(), 50); }, []);
  return (
    <Page wide title="My wallet">
      <h1 className="title rise">My <span className="it">wallet.</span></h1>
      {has ? <Mine ids={ids} /> : (
        <p className="lede">There is no wallet on this phone yet. It is made the first time you accept a shift from a link, with no account and no money needed.</p>
      )}
      <section id="new-phone" className="wallet-part" aria-labelledby="np-h">
        <h2 id="np-h" className="sub">New phone? <span className="it">Bring your pay back.</span></h2>
        <p className="small">Type the recovery code you saved. It brings back pay that had not reached your old phone yet. Money that already arrived in the old phone's wallet does not come back this way, for now, so cash out often.</p>
        <RestoreForm />
      </section>
    </Page>
  );
}

function Mine({ ids }: { ids: string[] }) {
  const [balance, setBalance] = useState<number | null>(null);
  const [room, setRoom] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const slow = useSlow(!!localStorage.getItem('hf.walletReady') && balance === null && !problem);
  const [shifts, setShifts] = useState<Shift[] | null>(null);

  const refresh = async () => {
    const w = await getWallet();
    const [b, r] = await Promise.all([w.balanceCents(), w.roomCents().catch(() => null)]);
    setBalance(b); setRoom(r);
  };
  useEffect(() => {
    let gone = false;
    refresh().catch(e => !gone && setProblem((e as Error).message));
    Promise.all(ids.map(id => api.get(id).then(r => r.shift, () => null)))
      .then(list => !gone && setShifts((list.filter(Boolean) as Shift[]).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))));
    // Leaving the page gives the wallet's place on our payment server back.
    return () => { gone = true; getWallet().then(w => w.stop()).catch(() => {}); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useCountUp(balance ?? 0, 600);
  const earned = (shifts ?? []).reduce((a, s) => a + received(s), 0);
  const owed = (shifts ?? []).filter(waitingOnPhone);
  const moving = (shifts ?? []).filter(payMoving);
  const extra = balance !== null && shifts ? balance - earned : 0;

  return (
    <>
     <div className="wallet-top">
      <div>
      <section className="balance" aria-live="polite">
        <p className="amount">{balance === null ? '…' : money(shown)}</p>
        <p className="strong">{balance === null ? (problem ? 'We could not open your wallet right now.' : slow ? OTHER_TAB : 'Opening your wallet on this phone.') : 'In your wallet on this phone. It is yours: only this phone holds the keys.'}</p>
        <p className="quiet small">
          Test dollars with no real value.
          {room !== null && <> It can receive {money(room)} more.</>}
          {shifts && shifts.length > 0 && <> Your {shifts.length === 1 ? 'shift has' : `${shifts.length} shifts have`} paid {money(earned)} in all.</>}
          {extra > 0 && extra <= 100 && <> {earned === 0 ? `That ${money(extra)} is` : `The other ${money(extra)} is`} what Hourfast put in to open your wallet, so it can receive pay.</>}
        </p>
        {problem && <p className="err small">{problem}</p>}
      </section>

      {owed.length > 0 && (
        <p className="warn" role="note">{owed.length === 1 ? 'One shift has' : `${owed.length} shifts have`} pay waiting for this phone. Open {owed.length === 1 ? 'it' : 'each one'} below and keep it open until the pay lands.</p>
      )}

      <div className="wallet-actions">
        <CashOut balance={balance} moving={moving} onDone={refresh} />
        <p className="quiet small">You never pay anything in. Money only arrives, from your shifts.</p>
      </div>
      </div>

      <section className="wallet-part" aria-labelledby="sh-h">
        <h2 id="sh-h" className="sub">Your <span className="it">shifts.</span></h2>
        {!shifts ? <p className="quiet">Loading your shifts.</p> : shifts.length === 0 ? <p className="quiet">No shifts on this phone yet.</p> : (
          <ul className="holds my-shifts">
            {shifts.map(s => (
              <li key={s.id} className="hold">
                <span><b>{s.title}</b> for {s.firm.name}<br /><span className="quiet small">{when(s.startsAt)}</span></span>
                <span>{money(received(s))}</span>
                <Link className="word" to={'/s/' + s.id}>{waitingOnPhone(s) ? 'Collect pay' : 'Open'}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
     </div>

     <div className="wallet-top wallet-low">
      <section className="wallet-part" aria-labelledby="rc-h">
        <h2 id="rc-h" className="sub">Your recovery <span className="it">code.</span></h2>
        <Recovery />
      </section>

      <section className="wallet-part" aria-labelledby="pi-h">
        <h2 id="pi-h" className="sub">Proof of <span className="it">income.</span></h2>
        <IncomeProof />
        <WorkRecord />
      </section>
     </div>
    </>
  );
}

/** Test money only: it goes back to Hourfast, standing in for the worker's bank or mobile money. */
function CashOut({ balance, moving, onDone }: { balance: number | null; moving: Shift[]; onDone: () => void }) {
  const [amt, setAmt] = useState('');
  const [done, setDone] = useState<string | null>(null);
  if (!balance) return <p className="quiet small">Nothing to cash out yet. Pay from your shifts lands here.</p>;
  // Our cash-out desk takes $1 to $100 at a time.
  const max = Math.min(balance, 10000);
  const cents = amt.trim() === '' ? max : Math.round(Number(amt) * 100);
  const bad = !Number.isFinite(cents) || cents < 100 ? 'Cash out at least $1.' : cents > max ? `You can cash out up to ${money(max)}.` : null;
  return (
    <div className="stack tight cash-out">
      <h2 className="sub" style={{ marginTop: 8 }}>Cash <span className="it">out.</span></h2>
      <div className="field">
        <label htmlFor="co-amt">How much ($)</label>
        <div className="amount-row">
          <input id="co-amt" type="number" inputMode="decimal" min={1} max={max / 100} step="0.01" value={amt} placeholder={(max / 100).toFixed(2)}
            onChange={e => setAmt(e.target.value)} aria-invalid={amt !== '' && !!bad} aria-describedby="co-note" />
          <button type="button" className="btn ghost small" onClick={() => setAmt((max / 100).toFixed(2))}>All</button>
        </div>
        <p id="co-note" className="quiet small">Leave it empty to cash out everything, {money(max)}.</p>
      </div>
      {amt !== '' && bad && <p className="err small">{bad}</p>}
      <PayChoices legend="Send it to" name="cash-to" current="Hourfast test pool" note="On this test site, money you cash out goes back to Hourfast." soon={['Bank account', 'Mobile money']} />
      {moving.length > 0 && <p className="why">Pay from {moving[0].title}{moving.length > 1 ? ` and ${moving.length - 1} more shift${moving.length > 2 ? 's' : ''}` : ''} is still on its way to this phone. You can cash out once it has landed.</p>}
      <Action kind="go" disabled={!!bad || moving.length > 0} busyText="Cashing out" onRun={async () => {
        try { await (await getWallet()).cashOut(cents); }
        catch (e) { throw new Error(/Wait until/.test((e as Error).message) ? 'Some pay is still on its way to this phone. Cash out once it has landed.' : (e as Error).message); }
        setDone(`${money(cents)} cashed out at ${clock(new Date().toISOString())}.`); setAmt(''); onDone();
      }}>Cash out {money(bad ? max : cents)}</Action>
      {done && <p className="small" role="status">{done}</p>}
    </div>
  );
}

function Recovery() {
  const [code, setCode] = useState<string | null>(null);
  if (!code) return (
    <div className="stack tight">
      <p className="small">With it, a new phone collects pay that has not arrived. Anyone with it can collect it, so keep it private.</p>
      <Action kind="ghost" busyText="Opening" onRun={async () => setCode((await getWallet()).recoveryCode())}>Show my code</Action>
    </div>
  );
  return (
    <div className="stack tight">
      <CodeGroups code={code} />
      <div className="row">
        <Copy text={code} label="Copy" />
        <a className="btn ghost small" href={`https://wa.me/?text=${encodeURIComponent('My Hourfast recovery code. Keep it private: ' + code)}`} target="_blank" rel="noreferrer">Send to my own WhatsApp</a>
      </div>
    </div>
  );
}
