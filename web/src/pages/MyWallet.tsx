import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, saved, Shift } from '../api';
import { getWallet } from '../wallet';
import { Action, Copy, Page, useCountUp } from '../ui';
import { clock, money, receivedCents as received, when } from '../words';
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

  return (
    <>
      <section className="balance" aria-live="polite">
        <p className="amount">{balance === null ? '…' : money(shown)}</p>
        <p className="strong">{balance === null ? (problem ? 'We could not open your wallet right now.' : 'Opening your wallet on this phone.') : 'In your wallet on this phone. It is yours: only this phone holds the keys.'}</p>
        <p className="quiet small">
          Test dollars with no real value.
          {room !== null && <> It can receive {money(room)} more.</>}
          {shifts && <> Earned from {shifts.length} {shifts.length === 1 ? 'shift' : 'shifts'}: {money(earned)}.</>}
        </p>
        {problem && <p className="err small">{problem}</p>}
      </section>

      {owed.length > 0 && (
        <p className="warn" role="note">{owed.length === 1 ? 'One shift has' : `${owed.length} shifts have`} pay waiting for this phone. Open {owed.length === 1 ? 'it' : 'each one'} below and keep it open until the pay lands.</p>
      )}

      <div className="wallet-actions">
        <CashOut balance={balance} onDone={refresh} />
        <p className="quiet small">You never pay anything in. Money only arrives, from your shifts.</p>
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

      <section className="wallet-part" aria-labelledby="rc-h">
        <h2 id="rc-h" className="sub">Your recovery <span className="it">code.</span></h2>
        <Recovery />
      </section>

      <section className="wallet-part" aria-labelledby="pi-h">
        <h2 id="pi-h" className="sub">Proof of <span className="it">income.</span></h2>
        <IncomeProof />
        <WorkRecord />
      </section>
    </>
  );
}

/** Test money only: it goes back to Hourfast, standing in for the worker's bank or mobile money. */
function CashOut({ balance, onDone }: { balance: number | null; onDone: () => void }) {
  const [done, setDone] = useState<string | null>(null);
  if (!balance) return <p className="quiet small">Nothing to cash out yet.</p>;
  return (
    <div className="stack tight">
      <Action kind="go" busyText="Cashing out" onRun={async () => {
        await (await getWallet()).cashOut(balance);
        setDone(`${money(balance)} cashed out at ${clock(new Date().toISOString())}.`); onDone();
      }}>Cash out {money(balance)}</Action>
      <p className="why">In real use this goes to your bank or mobile money. On this test site it goes back to Hourfast instead.</p>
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
