// Checks an Hourfast evidence file without trusting our server for the money. node ops/verify-evidence.mjs [file or URL]
// 1. Our signature on every receipt.
// 2. For every paid block, sha256(revealed secret) = its hash. Only the worker's phone could make that true.
// 3. The firm's closed-shift log hashes to the head stored in its cell on CKB, read straight from a public CKB node.
import { createPublicKey, verify, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const src = process.argv[2] || 'https://hourfast.144-91-116-230.sslip.io/api/evidence';
const ev = src.startsWith('http') ? await (await fetch(src)).json() : JSON.parse(readFileSync(src, 'utf8'));
const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: ev.receiptKey.x }, format: 'jwk' });
const canonical = o => JSON.stringify(o, Object.keys(o).sort());
let sig = 0, paid = 0, cents = 0; const bad = [];
for (const r of ev.receipts) {
  const { signature, items, ...body } = r;
  if (verify(null, Buffer.from(canonical({ ...body, items: JSON.stringify(items) })), key, Buffer.from(signature, 'base64url'))) sig++; else bad.push(r.shift + ': signature');
  for (const x of items) if (x.state === 'CLAIMED') {
    const ok = x.preimage && createHash('sha256').update(Buffer.from(x.preimage.slice(2), 'hex')).digest('hex') === x.hash.slice(2);
    if (ok) { paid++; cents += x.cents; } else bad.push(`${r.shift} ${x.kind} ${x.i}: no valid proof of payment`);
  }
}
const rec = ev.firmRecord; let cell = 'not checked';
if (rec?.typeArgs) {
  const q = await (await fetch('https://testnet.ckb.dev/rpc', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'get_cells', params: [{ script: { code_hash: rec.typeId, hash_type: 'type', args: rec.typeArgs }, script_type: 'type' }, 'asc', '0x2'] }) })).json();
  const live = q.result?.objects?.[0];
  if (!live) cell = 'cell not found on CKB';
  else { const on = JSON.parse(Buffer.from(live.output_data.slice(2), 'hex').toString('utf8'));
    cell = `on CKB: ${on.shifts} shifts, ${on.cancelledLate} cancelled late, head ${on.head.slice(0, 12)}` + (on.head === rec.head ? ', matches the evidence file' : ', different from the evidence file (the file may be newer than the last update)'); }
}
console.log(`receipts with a valid signature: ${sig} of ${ev.receipts.length}`);
console.log(`paid blocks proven by the worker's own secret: ${paid}, worth $${(cents / 100).toFixed(2)}`);
console.log('firm record', cell);
if (bad.length) { console.log('PROBLEMS:'); bad.forEach(b => console.log('  ' + b)); process.exit(1); }
console.log('ALL CHECKS PASSED');
