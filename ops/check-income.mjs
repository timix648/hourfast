// For a lender or landlord: check a worker's Hourfast income without trusting Hourfast's server.
//   cd server && npm ci && cd .. && node ops/check-income.mjs <worker lock args> [--json] [--api https://hourfast.tech]
// Checks: the record cell on CKB is the worker's; our signature (pinned key); the shift list matches the cell; every paid item's
// secret hashes to its payment hash; and the signed income statement, whose total can include newer shifts not on CKB yet.
import { checkIncome, RECEIPT_KEY } from '../wallet/income.mjs'; import { createHash } from 'node:crypto';
const args = process.argv.slice(2), lock = args.find(a => /^0x[0-9a-f]{40}$/.test(a)), json = args.includes('--json'), api = args[args.indexOf('--api') + 1]?.startsWith('http') ? args[args.indexOf('--api') + 1] : 'https://hourfast.tech';
if (!lock) { console.error('Usage: node ops/check-income.mjs <worker lock args, 0x + 40 hex> [--json] [--api URL]'); process.exit(2); }
const r = await checkIncome(api, lock);
const st = await (await fetch(`${api}/api/workers/${lock}/statement`)).json(), { signature, receiptKey, howToCheck, ...rest } = st;
const canon = o => JSON.stringify(o, Object.keys(o).sort()), key = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: RECEIPT_KEY }, { name: 'Ed25519' }, false, ['verify']);
const stSigned = receiptKey === RECEIPT_KEY && await crypto.subtle.verify('Ed25519', key, Buffer.from(signature, 'base64url'), new TextEncoder().encode(canon({ ...rest, months: JSON.stringify(st.months), payments: JSON.stringify(st.payments) })));
const stSecrets = st.payments.every(p => '0x' + createHash('sha256').update(Buffer.from(p.secret.slice(2), 'hex')).digest('hex') === p.paymentHash);
const out = { worker: lock, verdict: r.ok && stSigned && stSecrets ? 'checked' : 'NOT checked', onChainRecord: { ok: r.ok, provenCents: r.provenCents, shifts: r.shifts, blocksPaid: r.blocksPaid, tripsPaid: r.tripsPaid, firstShift: r.firstShift, lastShift: r.lastShift, noShows: r.noShows, months: r.months, cell: r.cell, problems: r.problems, why: r.why },
  statement: { signed: stSigned, secretsMatch: stSecrets, totalCents: st.totalCents, months: st.months, payments: st.payments?.length, newerThanRecordCents: st.totalCents - (r.provenCents ?? 0) } };
if (json) { console.log(JSON.stringify(out, null, 1)); process.exit(out.verdict === 'checked' ? 0 : 1); }
const usd = c => '$' + (c / 100).toFixed(2), tick = b => (b ? 'yes' : 'NO');
console.log(`Worker ${lock}\n`);
console.log(`Record on CKB, checked in this process: ${tick(r.ok)}${r.why ? ' (' + r.why + ')' : ''}`);
console.log(`  proven income ${usd(r.provenCents ?? 0)} from ${r.shifts ?? 0} shifts (${r.blocksPaid ?? 0} blocks of work, ${r.tripsPaid ?? 0} trip payments), ${r.firstShift?.slice(0, 10)} to ${r.lastShift?.slice(0, 10)}, no-shows ${r.noShows ?? 0}`);
for (const m of r.months ?? []) console.log(`  ${m.month}: ${usd(m.cents)} over ${m.shifts} shifts`);
console.log(`\nSigned income statement: signature ${tick(stSigned)}, payment secrets ${tick(stSecrets)}, total ${usd(st.totalCents)}${out.statement.newerThanRecordCents > 0 ? ` (${usd(out.statement.newerThanRecordCents)} is from shifts not yet in the record on CKB)` : ''}`);
console.log(`\n${out.verdict === 'checked' ? 'ALL CHECKS PASSED' : 'SOMETHING DID NOT CHECK OUT'}. Test money on CKB testnet.`);
process.exit(out.verdict === 'checked' ? 0 : 1);
