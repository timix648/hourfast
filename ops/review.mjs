// Payments stuck in REVIEW. Run on the server only.
//   node ops/review.mjs                      list them, with what each node says
//   node ops/review.mjs <shift> <item> return   send it back to the firm (only if the worker was not paid)
//   node ops/review.mjs <shift> <item> retry    pay the worker again from a fresh invoice (only if the firm's hold is still there)
// If the worker was already paid, either command collects from the firm instead. Nothing happens unless the nodes' own records agree.
import { readFileSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite';
const API = 'http://127.0.0.1:4601/api', [shift, item, action] = process.argv.slice(2);
if (!shift) {
  const rows = new DatabaseSync('/var/lib/hourfast/hourfast.db', { readOnly: true }).prepare('SELECT body FROM shifts').all().map(r => JSON.parse(r.body));
  const stuck = rows.flatMap(s => [...s.blocks, s.trip].filter(Boolean).map((b, n) => ({ s, b, n }))).filter(x => x.b.state === 'REVIEW');
  if (!stuck.length) console.log('Nothing in review.');
  for (const { s, b, n } of stuck) console.log(`${s.id} item ${n} (${b.trip ? 'trip pay' : 'block ' + (b.i + 1)}), $${(b.payCents / 100).toFixed(2)}, ${s.state}, last error: ${b.why ?? 'none'}`);
} else {
  const token = readFileSync('/var/lib/hourfast/secrets/operator.token', 'utf8').trim();
  const r = await fetch(`${API}/admin/review/${shift}/${item}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ action }) });
  console.log(JSON.stringify(await r.json(), null, 1));
}
