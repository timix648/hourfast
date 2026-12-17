// Load test: workers run shifts at the same time while many simulated judges read the public site.
// node test/load.mjs <worker> [worker...]   Money is checked per shift from the signed receipts.
import { spawn, execFileSync } from 'node:child_process';
const workers = process.argv.slice(2), B = 'http://127.0.0.1:4601', PUB = process.env.HOURFAST_URL || 'https://hourfast.tech', dir = new URL('..', import.meta.url).pathname;
const wait = ms => new Promise(r => setTimeout(r, ms)), lat = [], errs = {};
const c = async (m, p, b, k) => { const r = await fetch(B + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(k ? { authorization: 'Bearer ' + k } : {}) }, body: b && JSON.stringify(b) }); return { status: r.status, ...await r.json() }; };
const last = o => JSON.parse(o.split('\n').filter(l => /^[\[{]/.test(l)).at(-1));
let stop = false;
async function judge(n) { // reads what a judge's browser reads, through the public web server
  const paths = ['/api/proof/summary', '/api/firms/firm_demo/record', '/api/wallet/config', '/judge.html', '/api/evidence'];
  while (!stop) { const p = paths[n % paths.length === 4 && Math.random() > .1 ? 0 : Math.floor(Math.random() * paths.length)], t = performance.now();
    try { const r = await fetch((p.startsWith('/api') ? B : PUB) + p); await r.arrayBuffer(); lat.push(performance.now() - t); if (!r.ok) errs[r.status] = (errs[r.status] || 0) + 1; } catch (e) { errs[e.name] = (errs[e.name] || 0) + 1; }
    await wait(300 + Math.random() * 700); }
}
async function shifts(W, rounds) {
  const out = [];
  for (let k = 0; k < rounds; k++) {
    const a = await c('POST', '/shifts', { title: 'Load', blocks: 2, payPerBlockCents: 100, tripPayCents: 100, demoBlockSeconds: 20, startsAt: new Date(Date.now() + 3600000).toISOString() }), id = a.shift.id;
    const hashes = last(execFileSync(process.execPath, ['worker.mjs', W, 'hashes', id, 3], { cwd: dir, encoding: 'utf8' })), w = (await c('POST', `/shifts/${id}/accept`, { workerName: W, hashes })).workerKey;
    const p = spawn(process.execPath, ['worker.mjs', W, 'work', id, B, w, 200], { cwd: dir, stdio: 'ignore' }), gone = new Promise(r => p.on('exit', r));
    await c('POST', `/shifts/${id}/set-aside`, {}, a.firmKey);
    for (let i = 0; i < 90; i++) { const s = (await c('GET', '/shifts/' + id)).shift; if (s.state === 'SET_ASIDE' && s.trip.hasInvoice) break; await wait(1000); }
    if (k % 2) await c('POST', `/shifts/${id}/cancel`, {}, a.firmKey); else await c('POST', `/shifts/${id}/clock-in`, { doorCode: a.doorCode }, w);
    await gone; const r = await c('GET', `/shifts/${id}/receipt`), want = k % 2 ? 100 : 200;
    out.push({ W, id, state: r.state, paid: r.paidCents, want, ok: r.paidCents === want && r.items.every(x => x.state !== 'CLAIMED' || x.preimage) });
    console.log(new Date().toISOString().slice(11, 19), W, r.state, r.paidCents === want ? 'PASS' : 'WRONG', `paid ${r.paidCents}c, expected ${want}c`);
  }
  return out;
}
const t0 = Date.now(), judges = Array.from({ length: 30 }, (_, i) => judge(i));
const results = (await Promise.all(workers.map(W => shifts(W, 4)))).flat(); stop = true; await Promise.all(judges);
lat.sort((a, b) => a - b); const q = f => lat[Math.floor(lat.length * f)]?.toFixed(0);
console.log(`\n${results.filter(r => r.ok).length} of ${results.length} shifts correct, ${workers.length} workers at once, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
console.log(`30 simulated judges made ${lat.length} requests: median ${q(.5)} ms, 95% under ${q(.95)} ms, slowest ${lat.at(-1)?.toFixed(0)} ms, errors ${JSON.stringify(errs)}`);
process.exit(results.every(r => r.ok) ? 0 : 1);
