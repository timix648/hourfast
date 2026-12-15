// One-off: adds the worker's revealed secret to receipts of shifts paid before we stored it.
import { DatabaseSync } from 'node:sqlite';
import { payment } from '../server/nodes.mjs';
const d = new DatabaseSync('/var/lib/hourfast/hourfast.db'); let n = 0;
for (const r of d.prepare('SELECT id, body FROM shifts').all()) {
  const s = JSON.parse(r.body); let changed = false;
  for (const b of [...s.blocks, s.trip].filter(Boolean)) if (b.state === 'CLAIMED' && !b.preimage) {
    const p = await payment('D', b.hash);
    if (p?.payment_preimage) { b.preimage = p.payment_preimage; changed = true; n++; }
  }
  if (changed) d.prepare('UPDATE shifts SET body=? WHERE id=?').run(JSON.stringify(s), r.id);
}
console.log('added', n);
