import { useState } from 'react';
import { Link } from 'react-router-dom';
import { saved } from '../api';
import { getWallet } from '../wallet';
import { Action, Page } from '../ui';

/** On a new phone: the recovery code brings back the shifts that may still owe pay. */
export default function Restore() {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<{ shiftId: string }[] | null>(null);
  return (
    <Page title="New phone">
      <h1 className="title">Collect your pay on a new phone</h1>
      {!found ? (
        <form className="stack" onSubmit={e => e.preventDefault()}>
          <label className="field">
            <span>Your recovery code</span>
            <input value={code} onChange={e => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false}
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" aria-describedby="code-note" />
          </label>
          <p id="code-note" className="quiet small">Eight groups of four letters and numbers, from the paper you wrote it on.</p>
          <Action disabled={code.replace(/[\s-]/g, '').length < 32} busyText="Looking for your shifts" onRun={async () => {
            const list = await (await getWallet()).restore(code);
            for (const s of list) saved.setWorker(s.shiftId, { workerKey: s.workerKey, name: saved.workerName() || 'You' });
            setFound(list);
          }}>Find my shifts</Action>
        </form>
      ) : found.length === 0 ? (
        <p>No shifts are waiting on pay for this code.</p>
      ) : (
        <div className="stack">
          <p>Open each shift. Keep it open until its pay arrives, then go to the next one.</p>
          <ul className="holds">
            {found.map(s => <li key={s.shiftId} className="hold"><span>Shift {s.shiftId}</span><span /><Link className="word" to={'/s/' + s.shiftId}>Open</Link></li>)}
          </ul>
        </div>
      )}
    </Page>
  );
}
