// The firm pays from its own Fiber wallet instead of our demo firm node. Node T stands in for that outside wallet.
// node test/own-wallet.mjs <phone>
import { spawn, execFileSync } from 'node:child_process'; import { rmSync, writeFileSync } from 'node:fs'; import { rpc } from '../nodes.mjs';
const W = process.argv[2] || 'ben', PORT = 4623, B = `http://127.0.0.1:${PORT}`, DB = '/tmp/hourfast-own.db', dir = new URL('..', import.meta.url).pathname, wait = ms => new Promise(r => setTimeout(r, ms));
const PAUSE = '/var/lib/hourfast/pause-refill'; writeFileSync(PAUSE, 'test'); process.on('exit', () => rmSync(PAUSE, { force: true })); // the refill loop moves money between our nodes and would blur balance checks
for (const x of ['', '-wal', '-shm']) rmSync(DB + x, { force: true });
const api = spawn(process.execPath, ['api.mjs'], { cwd: dir, env: { ...process.env, PORT, HOURFAST_DB: DB, PUBLISH_RECORD: '' }, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => api.kill('SIGKILL'));
for (let i = 0; i < 40; i++) { try { await fetch(B + '/api/proof'); break; } catch { await wait(250); } }
const c = async (m, p, b, k) => { const r = await fetch(B + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(k ? { authorization: 'Bearer ' + k } : {}) }, body: b && JSON.stringify(b) }); return { status: r.status, ...await r.json() }; };
const last = o => JSON.parse(o.split('\n').filter(l => /^[\[{"]/.test(l)).at(-1)), phone = (...a) => last(execFileSync(process.execPath, ['worker.mjs', W, ...a.map(String)], { cwd: dir, encoding: 'utf8' }));
const till = async (id, f, t = 300) => { for (let i = 0; i < t * 2; i++) { const { shift } = await c('GET', '/shifts/' + id); if (f(shift)) return shift; await wait(500); } throw Error('timeout ' + JSON.stringify((await c('GET', '/shifts/' + id)).shift.blocks.map(b => b.state))); };
const Dkey = (await rpc('D', 'node_info')).pubkey, tBal = async () => Number((await rpc('T', 'list_channels', { pubkey: Dkey })).channels.filter(x => x.state.state_name === 'ChannelReady' && x.funding_udt_type_script).reduce((a, x) => a + BigInt(x.local_balance), 0n)) / 1e6;
// The refill loop moves money between T and the desk, so judge the firm wallet by its own payment records, not its balance.
const paidByT = async sh => { const r = {}; for (const [n, b] of [...sh.blocks, sh.trip].entries()) { const k = n === sh.blocks.length ? 'trip' : 'block' + n; try { r[k] = (await rpc('T', 'get_payment', { payment_hash: b.hash })).status; } catch { r[k] = 'none'; } } return r; };
const make = async () => { const a = await c('POST', '/shifts', { title: 'Own wallet', tripPayCents: 100, blocks: 2, payPerBlockCents: 200, demoBlockSeconds: 15, startsAt: new Date(Date.now() + 90000).toISOString() }); const id = a.shift.id;
  const k = await c('POST', `/shifts/${id}/accept`, { workerName: 'Ben', hashes: phone('hashes', id, 3) }, a.firmKey); return { id, f: a.firmKey, w: k.workerKey, door: a.doorCode }; };
let bad = 0; const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';

// 1. Full shift, firm pays from its own wallet
{ const s = await make(), before = [await tBal(), phone('balance').own];
  const r = await c('POST', `/shifts/${s.id}/set-aside`, { payWith: 'own' }, s.f); console.log(at(), 'asked', r.shift?.state, r.message ?? '');
  const sh = await till(s.id, x => x.payTheseInvoices.length === 3, 60); console.log(at(), 'invoices to pay', sh.payTheseInvoices.map(x => x.item + ' ' + x.cents + 'c').join(', '));
  for (const x of sh.payTheseInvoices) await rpc('T', 'send_payment', { invoice: x.invoice });
  const held = await till(s.id, x => x.state !== 'SETTING_ASIDE', 120); console.log(at(), 'state', held.state, 'payer', held.payer);
  const p = spawn(process.execPath, ['worker.mjs', W, 'work', s.id, B, s.w, 400], { cwd: dir, stdio: 'ignore' }), gone = new Promise(r => p.on('exit', r));
  await till(s.id, x => Date.parse(x.startsAt) <= Date.now(), 120); await c('POST', `/shifts/${s.id}/clock-in`, { doorCode: s.door }, s.w);
  const end = await till(s.id, x => [...x.blocks, x.trip].every(b => ['CLAIMED', 'RETURNED'].includes(b.state)), 400); await gone;
  const t = await paidByT(end), got = Math.round((phone('balance').own - before[1]) * 100);
  const ok = end.blocks.every(b => b.state === 'CLAIMED') && end.trip.state === 'RETURNED' && got === 400 && t.block0 === 'Success' && t.block1 === 'Success' && t.trip === 'Failed';
  console.log(at(), ok ? 'PASS' : 'FAIL', 'full shift from own wallet | blocks', end.blocks.map(b => b.state).join(','), 'trip', end.trip.state, '| firm wallet payments', JSON.stringify(t), '| worker got', got + 'c'); if (!ok) bad++; }

// 2. Firm never pays: shift is not funded, nothing moves
{ const s = await make(), before = await tBal(); await c('POST', `/shifts/${s.id}/set-aside`, { payWith: 'own' }, s.f);
  const sh = await till(s.id, x => x.payTheseInvoices.length === 3, 60); await rpc('T', 'send_payment', { invoice: sh.payTheseInvoices[0].invoice }); // pays only one of three
  await till(s.id, x => x.trip.state === 'SET_ASIDE' || x.state === 'SET_ASIDE', 5).catch(() => {});
  const cancel = await c('POST', `/shifts/${s.id}/cancel`, {}, s.f); const end = await till(s.id, x => [...x.blocks, x.trip].every(b => b.state === 'RETURNED'), 180); // every hold the firm paid must come back
  const t = await paidByT(end), ok = !Object.values(t).includes('Success') && !Object.values(t).includes('Inflight');
  console.log(at(), ok ? 'PASS' : 'FAIL', 'firm paid one of three then cancelled | state', end.state, cancel.status, '| firm wallet payments', JSON.stringify(t)); if (!ok) bad++; }
api.kill(); console.log(bad ? bad + ' problems' : 'ALL PASS'); process.exit(bad ? 1 : 0);
