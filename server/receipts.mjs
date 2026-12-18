// Signed receipts and the evidence file. A paid block carries the secret the worker's phone revealed when it took the pay:
// sha256(secret) = the block's hash, which only the phone could make true. Our signature then says which shift it belongs to.
import { generateKeyPairSync, createPrivateKey, createPublicKey, sign, createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { entry } from './record.mjs';
const DIR = process.env.HOURFAST_NODES || '/var/lib/hourfast', KEY = DIR + '/secrets/receipt.key';
if (!existsSync(KEY)) writeFileSync(KEY, generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' }), { mode: 0o600 });
const priv = createPrivateKey(readFileSync(KEY));
export const publicKey = createPublicKey(priv).export({ format: 'jwk' }).x; // base64url, Ed25519
export const canonical = o => JSON.stringify(o, Object.keys(o).sort());
export function receipt(s) {
  const items = [...s.blocks, s.trip].filter(Boolean).map(b => ({ kind: b.trip ? 'trip' : 'block', i: b.i, cents: b.payCents, hash: b.hash, state: b.state, preimage: b.state === 'CLAIMED' ? b.preimage ?? null : null }));
  const body = { app: 'hourfast', network: 'ckb-testnet', shift: s.id, firm: s.firm.id, state: s.state, startsAt: s.startsAt, startedAt: s.clockedInAt ? new Date(s.clockedInAt).toISOString() : null, closedAt: s.closedAt ?? null, setAside: !!s.setAsideAt, notLetIn: !!s.notLetIn, lateUnfunded: !!s.lateUnfunded,
    paidCents: items.filter(x => x.state === 'CLAIMED').reduce((a, x) => a + x.cents, 0), items: JSON.stringify(items),
    record: s.closedAt ? JSON.stringify(entry(s)) : null }; // the line published on CKB, fixed when the shift closed; items show what happened after
  return { ...body, items, signature: sign(null, Buffer.from(canonical(body)), priv).toString('base64url') };
}
// Our signed statement of a worker's history. The worker stores it in a cell only their own key can change.
export function attest(o) { const body = { app: 'hourfast-worker', ...o }; return { ...body, signature: sign(null, Buffer.from(canonical(body)), priv).toString('base64url') }; }
export const sha = h => createHash('sha256').update(Buffer.from(h.slice(2), 'hex')).digest('hex');
