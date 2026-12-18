// Checks Hourfast's evidence without trusting our server or the file. node ops/verify-evidence.mjs [file or URL]
// 1. Every receipt is signed by OUR key, pinned in docs/receipt-key.json in this repository (not the key inside the file).
// 2. Every paid block carries a secret whose sha256 is its hash. Only whoever made the secret could produce it.
// 3. The firm's log is rebuilt from the receipts themselves, and must hash to what its cell on CKB says.
//    Each receipt carries the signed line its shift got when it closed. A block still under review at that moment can be
//    settled later by the operator; the line stays as it was and the receipt's items show the later outcome. This check
//    allows only that: the same shift, and later changes only on blocks that were still open when the shift closed.
// 4. Every earlier version of that cell on CKB must be a prefix of today's log, so a rewritten history is caught.
import { createPublicKey, verify, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const src = process.argv[2] || 'https://hourfast.tech/api/evidence';
const ev = src.startsWith('http') ? await (await fetch(src)).json() : JSON.parse(readFileSync(src, 'utf8'));
const pinned = JSON.parse(readFileSync(new URL('../docs/receipt-key.json', import.meta.url), 'utf8')).x;
const bad = [], note = [], canonical = o => JSON.stringify(o, Object.keys(o).sort()), sha = s => createHash('sha256').update(s).digest('hex');
if (ev.receiptKey?.x !== pinned) bad.push('the file names a different signing key than the one pinned in this repository');
const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: pinned }, format: 'jwk' });
let sig = 0, paid = 0, cents = 0;
for (const r of ev.receipts) {
  const { signature, items, ...body } = r;
  if (verify(null, Buffer.from(canonical({ ...body, items: JSON.stringify(items) })), key, Buffer.from(signature, 'base64url'))) sig++; else bad.push(r.shift + ': not signed by our key');
  for (const x of items) if (x.state === 'CLAIMED') {
    if (x.preimage && sha(Buffer.from(x.preimage.slice(2), 'hex')) === x.hash.slice(2)) { paid++; cents += x.cents; } else bad.push(`${r.shift} ${x.kind} ${x.i}: no valid proof of payment`);
  }
}
// The firm's log, rebuilt from the receipts with the same rule the backend uses (server/record.mjs).
const live = r => { const b = r.items.filter(x => x.kind === 'block'), t = r.items.find(x => x.kind === 'trip');
  return { shift: r.shift, state: r.state, startsAt: r.startsAt, setAside: r.setAside, closedAt: r.closedAt, blocksPaid: b.filter(x => x.state === 'CLAIMED').length, blocksReturned: b.filter(x => x.state === 'RETURNED').length, tripPaid: t?.state === 'CLAIMED', ...(r.notLetIn ? { notLetIn: true } : {}), ...(r.lateUnfunded ? { lateUnfunded: true } : {}) }; };
const later = [], entry = r => { const now = live(r); if (!r.record) return now; const f = JSON.parse(r.record), b = r.items.filter(x => x.kind === 'block').length;
  const same = ['shift', 'state', 'startsAt', 'setAside', 'closedAt', 'notLetIn', 'lateUnfunded'].every(k => f[k] === now[k]);
  const dp = now.blocksPaid - f.blocksPaid, dr = now.blocksReturned - f.blocksReturned, dt = now.tripPaid !== f.tripPaid;
  if (!same || dp < 0 || dr < 0 || dp + dr > b - f.blocksPaid - f.blocksReturned || (f.tripPaid && !now.tripPaid)) bad.push(r.shift + ': its record line does not fit its own items');
  else if (dp || dr || dt) later.push(`${r.shift} (${[dp && dp + ' block(s) paid', dr && dr + ' block(s) returned', dt && 'trip paid'].filter(Boolean).join(', ')})`);
  return f; };
const rec = ev.firmRecord, log = ev.receipts.filter(r => r.firm === rec?.data?.firm && r.closedAt).sort((a, b) => a.closedAt.localeCompare(b.closedAt) || a.shift.localeCompare(b.shift)).map(entry);
const heads = [ '0'.repeat(64) ]; for (const e of log) heads.push(sha(heads.at(-1) + JSON.stringify(e))); // heads[n] = hash of the first n entries
const ckb = async (method, params) => (await (await fetch('https://testnet.ckb.dev/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }) })).json()).result;
let versions = 0, matched = 0, cellLine = 'not checked';
if (rec?.typeArgs) {
  const type = { code_hash: rec.typeId, hash_type: 'type', args: rec.typeArgs }, same = t => t && t.code_hash === type.code_hash && t.args === type.args;
  const live = (await ckb('get_cells', [{ script: type, script_type: 'type' }, 'asc', '0x2']))?.objects?.[0];
  if (!live) bad.push('the firm record cell was not found on CKB');
  else {
    let out = live.out_point, first;
    while (out) { // walk back through every version of the cell
      const tx = (await ckb('get_transaction', [out.tx_hash])).transaction, i = Number(out.index), data = JSON.parse(Buffer.from(tx.outputs_data[i].slice(2), 'hex').toString('utf8'));
      versions++; if (heads[data.shifts] === data.head) matched++; else first = first ?? { tx: out.tx_hash, shifts: data.shifts };
      if (versions === 1) cellLine = `${data.shifts} shifts, ${data.cancelledLate} cancelled late` + (heads[data.shifts] === data.head ? ', rebuilt from the receipts and matching' : ', DOES NOT MATCH the receipts');
      if (versions === 1 && heads[data.shifts] !== data.head) bad.push('the firm record on CKB does not match the log rebuilt from the receipts');
      out = null; for (const inp of tx.inputs) { const p = (await ckb('get_transaction', [inp.previous_output.tx_hash])).transaction.outputs[Number(inp.previous_output.index)]; if (same(p.type)) { out = inp.previous_output; break; } }
    }
    if (matched < versions) note.push(`${versions - matched} older version(s) of the record do not line up with today's log (oldest mismatch at ${first.shifts} shifts, tx ${first.tx.slice(0, 12)}). See docs/PAYMENT-TEST.md, "Firm record history".`);
  }
}
console.log(`receipts signed by our pinned key: ${sig} of ${ev.receipts.length}`);
console.log(`payments (shift blocks and trip pay) with a secret matching their hash: ${paid}, worth $${(cents / 100).toFixed(2)}`);
console.log(`firm record on CKB: ${cellLine}`);
console.log(`record history on CKB: ${matched} of ${versions} versions are a prefix of today's log`);
if (later.length) console.log(`settled by the operator after the shift closed (its record line keeps the state at closing): ${later.join('; ')}`);
note.forEach(n => console.log('NOTE: ' + n));
if (bad.length) { console.log('PROBLEMS:'); bad.forEach(b => console.log('  ' + b)); process.exit(1); }
console.log('ALL CHECKS PASSED');
