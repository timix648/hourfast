import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, Receipt, Shift } from '../api';
import { Loading, Page, Problem } from '../ui';
import { CheckReceipt } from '../ReceiptCheck';
import { clock, day, money, partRange, when } from '../words';

const STATUS: Record<string, string> = {
  DONE: 'Worked and paid', CANCELLED_LATE: 'Cancelled late', CANCELLED_EARLY: 'Cancelled in time', NO_SHOW: 'Nobody started',
  DISPUTED: 'Disputed at the door', NOT_FUNDED: 'Pay was never locked in', IN_PROGRESS: 'Still running', SET_ASIDE: 'Pay locked in, not started',
};
const ITEM: Record<string, string> = { CLAIMED: 'Paid', PAID_WORKER: 'Paid', RETURNED: 'Back to the firm', REVIEW: 'Being checked', DUE: 'On its way', PAYING: 'On its way', SET_ASIDE: 'Locked in', STARTED: 'Working', PROPOSED: 'Not locked in' };

/** A receipt a person can read, print or send, with our signature and the proof checkable in the browser. */
export default function ReceiptPage() {
  const { id = '' } = useParams();
  const [r, setR] = useState<Receipt | null>(null);
  const [s, setS] = useState<Shift | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([api.receipt(id), api.get(id)]).then(([rc, sh]) => { setR(rc); setS(sh.shift); }, e => setErr((e as Error).message));
  }, [id]);
  if (err) return <Page title="Receipt"><Problem error={{ message: err } as never} /></Page>;
  if (!r || !s) return <Page title="Receipt"><Loading /></Page>;

  const items = r.items;
  const paid = items.filter(x => ['CLAIMED', 'PAID_WORKER'].includes(x.state)).reduce((a, x) => a + x.cents, 0);
  const back = items.filter(x => x.state === 'RETURNED').reduce((a, x) => a + x.cents, 0);
  const started = r.startedAt as string | null, closed = r.closedAt as string | null;
  const url = location.origin + '/receipt/' + id;
  const name = (x: Receipt['items'][number]) => x.kind === 'trip' ? 'Trip pay' : started ? `${partRange(s, x.i ?? 0)}` : `Part ${(x.i ?? 0) + 1}`;

  return (
    <Page title={'Receipt, ' + s.title}>
      <article className="receipt-page">
        <p className="eyebrow-line">Receipt · {s.id}</p>
        <h1 className="title rise">{s.title} <span className="it">for {s.firm.name}.</span></h1>
        <dl className="sum receipt-facts">
          <div><dt>Worker</dt><dd>{s.worker?.name || 'Not taken'}</dd></div>
          <div><dt>Date</dt><dd>{day(started || (r.startsAt as string))}</dd></div>
          {started && <div><dt>Worked</dt><dd>{clock(started)}{closed ? ` to ${clock(closed)}` : ''}</dd></div>}
          <div><dt>Status</dt><dd>{STATUS[r.state as string] || String(r.state)}</dd></div>
        </dl>

        <h2 className="sub">What was <span className="it">paid.</span></h2>
        <ul className="holds receipt-lines">
          {items.map(x => (
            <li key={x.kind + (x.i ?? '')} className={'hold ' + x.state.toLowerCase()}>
              <span>{name(x)}</span>
              <span>{money(x.cents)}</span>
              <span className="word">{ITEM[x.state] || x.state}</span>
            </li>
          ))}
        </ul>
        <dl className="sum receipt-total">
          <div><dt>Paid to {s.worker?.name || 'the worker'}</dt><dd><b>{money(paid)}</b></dd></div>
          {back > 0 && <div><dt>Came back to {s.firm.name}</dt><dd>{money(back)}</dd></div>}
        </dl>

        <section className="receipt-proof">
          <h2 className="sub">Is it <span className="it">genuine?</span></h2>
          <p className="small">Hourfast signs every receipt, and each payment carries a secret only the worker's phone could have released. Check both here, in your own browser, without trusting us.</p>
          <CheckReceipt id={id} />
        </section>

        <div className="row no-print" style={{ marginTop: 24 }}>
          <button className="btn main" onClick={() => window.print()}>Print or save as PDF</button>
          <a className="btn ghost" href={'https://wa.me/?text=' + encodeURIComponent(`Receipt: ${s.title} for ${s.firm.name}, ${money(paid)} paid. ${url}`)} target="_blank" rel="noreferrer">Send on WhatsApp</a>
        </div>
        <p className="quiet small no-print" style={{ marginTop: 16 }}>
          <button type="button" className="textlink" onClick={() => history.length > 1 ? history.back() : (location.href = '/')}>Back</button> · <a href={`/api/shifts/${id}/receipt`} target="_blank" rel="noreferrer">Signed data for developers</a>
        </p>
        <p className="quiet small print-only">Checked at {url} · Generated {when(new Date().toISOString())} · Test money on the CKB test network.</p>
      </article>
    </Page>
  );
}
