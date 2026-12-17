import { useState } from 'react';
import { api, Receipt } from './api';
import { Action } from './ui';
import { money } from './words';

const b64url = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

/** Checks the shift's receipt in this browser, without trusting our server: our signature, and the phone's secret for each payment. */
export function CheckReceipt({ id }: { id: string }) {
  const [lines, setLines] = useState<{ text: string; ok: boolean }[] | null>(null);
  return (
    <div className="receipt-check">
      {!lines ? (
        <>
          <Action kind="ghost" busyText="Checking" onRun={async () => {
            const [r, key]: [Receipt, { x: string }] = await Promise.all([api.receipt(id), api.receiptKey()]);
            const pub = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: key.x }, { name: 'Ed25519' }, false, ['verify']);
            const { signature, items, ...body } = r;
            const flat: Record<string, unknown> = { ...body, items: JSON.stringify(items) };
            const canon = JSON.stringify(flat, Object.keys(flat).sort());
            const sig = await crypto.subtle.verify('Ed25519', pub, b64url(signature), new TextEncoder().encode(canon)).catch(() => false);
            const out = [{ text: sig ? 'Our signature on the receipt is valid.' : 'Our signature on the receipt is not valid.', ok: sig }];
            for (const x of items.filter(x => x.state === 'CLAIMED' && x.preimage)) {
              const h = '0x' + hex(await crypto.subtle.digest('SHA-256', Uint8Array.from(x.preimage!.slice(2).match(/../g) ?? [], b => parseInt(b, 16))));
              const name = x.kind === 'trip' ? 'Trip pay' : `Part ${(x.i ?? 0) + 1}`;
              out.push({ text: h === x.hash ? `${name}, ${money(x.cents)}: proven paid. The phone's secret matches the payment.` : `${name}, ${money(x.cents)}: the secret does not match.`, ok: h === x.hash });
            }
            setLines(out);
          }}>Check the receipt yourself</Action>
          <p className="why">Checked in this browser, so you don't have to trust us.</p>
        </>
      ) : (
        <ul className="clock">{lines.map(l => <li key={l.text} className={l.ok ? 'ok' : 'no'}>{l.text}</li>)}</ul>
      )}
    </div>
  );
}

