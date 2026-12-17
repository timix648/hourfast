import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Page } from '../ui';
import { readMove, saveMove } from '../firmMove';

/** Opened on the new device: bring the firm's shifts here. */
export default function FirmMove() {
  const navigate = useNavigate();
  const [pack] = useState(() => readMove(location.hash));
  // Take the keys out of the address bar straight away, so they are not left on screen or shared by accident.
  useEffect(() => { if (location.hash) history.replaceState(null, '', location.pathname); }, []);
  if (!pack) return (
    <Page title="Move your shifts">
      <h1 className="title rise">This link is <span className="it">not complete.</span></h1>
      <p className="lede">Ask for the link again, or scan the QR code on the other device's Your shifts page.</p>
      <Link className="btn main" to="/firm">Your shifts</Link>
    </Page>
  );
  const n = pack.s.length + pack.r.length;
  return (
    <Page title="Move your shifts">
      <h1 className="title rise">Bring your shifts to <span className="it">this device.</span></h1>
      <p className="lede">{n} {n === 1 ? 'shift' : 'shifts'}{pack.r.length ? `, including ${pack.r.length} team${pack.r.length === 1 ? '' : 's'},` : ''}{pack.n ? ` for ${pack.n}` : ''}. After this you can manage them here and on the other device.</p>
      <p className="small">Only do this on a device you trust: whoever has these shifts can lock in pay or cancel them.</p>
      <div className="row">
        <button className="btn go" onClick={() => { saveMove(pack); navigate('/firm'); }}>Add them here</button>
        <Link className="btn ghost" to="/">Not now</Link>
      </div>
    </Page>
  );
}
