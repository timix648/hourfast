import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, saved, type Shift } from '../api';
import { when } from '../words';
import { getWallet } from '../wallet';
import { Action, Page } from '../ui';

/** On a new phone: the recovery code brings back the shifts that may still owe pay. */
export default function Restore() {
  return (
    <Page title="New phone">
      <h1 className="title rise">Collect your pay on a <span className="it">new phone.</span></h1>
      <p className="lede" style={{ marginTop: 8 }}>
        Your code brings back pay that had not reached your old phone yet, from every shift. Money that already
        arrived in the old phone's wallet does not come back this way, for now.
      </p>
      <RestoreForm />
      <p className="small" style={{ marginTop: 24 }}>Your balance and shifts are on <Link to="/my-wallet">My wallet</Link>.</p>
    </Page>
  );
}

/** Type the recovery code, get back the shifts that may still owe pay. */
export function RestoreForm() {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<{ shiftId: string; shift?: Shift }[] | null>(null);
  return (
    <>
      {!found ? (
        <form className="stack" onSubmit={e => e.preventDefault()}>
          <label className="field">
            <span>Your recovery code</span>
            <input value={code} onChange={e => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false}
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" aria-describedby="code-note" />
          </label>
          <p id="code-note" className="quiet small">Eight groups of four letters and numbers, from the paper you wrote it on.</p>
          <Action kind="go" disabled={code.replace(/[\s-]/g, '').length < 32} busyText="Looking for your shifts" onRun={async () => {
            const list = await (await getWallet()).restore(code);
            for (const s of list) saved.setWorker(s.shiftId, { workerKey: s.workerKey, name: saved.workerName() || 'You' });
            setFound(await Promise.all(list.map(async s => ({ shiftId: s.shiftId, shift: await api.get(s.shiftId).then(r => r.shift).catch(() => undefined) }))));
          }}>Find my shifts</Action>
          {code.replace(/[\s-]/g, '').length < 32 && <p className="why">Type all eight groups to search.</p>}
        </form>
      ) : found.length === 0 ? (
        <p>No shifts are waiting on pay for this code.</p>
      ) : (
        <div className="stack">
          <p>Open each shift once. Its pay lands in about a minute, then go to the next one.</p>
          <ul className="holds">
            {found.map(s => <li key={s.shiftId} className="hold"><span>{s.shift ? <><strong>{s.shift.title}</strong> for {s.shift.firm.name}<br /><span className="quiet small">{when(s.shift.startsAt)}</span></> : 'A shift'}</span><span /><Link className="word" to={'/s/' + s.shiftId}>Open</Link></li>)}
          </ul>
        </div>
      )}
    </>
  );
}
