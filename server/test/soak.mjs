// Long run against the live backend with random failures. node test/soak.mjs <worker> <shifts>
import { spawn, execFileSync } from 'node:child_process'; import { rpc } from '../nodes.mjs';
import { writeFileSync, rmSync } from 'node:fs'; writeFileSync('/var/lib/hourfast/pause-refill', 'soak test'); process.on('exit', () => rmSync('/var/lib/hourfast/pause-refill', { force: true })); // refills would spoil the balance checks
const W = process.argv[2], N = +process.argv[3] || 10, B = 'http://127.0.0.1:4601', dir = new URL('..', import.meta.url).pathname, wait = ms => new Promise(r => setTimeout(r, ms)), pick = a => a[Math.floor(Math.random() * a.length)];
const c = async (m, p, b, k) => { for (let i = 0; ; i++) try { const r = await fetch(B + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(k ? { authorization: 'Bearer ' + k } : {}) }, body: b && JSON.stringify(b) }); return { status: r.status, ...await r.json() }; } catch (e) { if (i > 30) throw e; await wait(1000); } };
const phone = (...a) => execFileSync(process.execPath, ['worker.mjs', W, ...a.map(String)], { cwd: dir, encoding: 'utf8' }), last = o => JSON.parse(o.split('\n').filter(l => /^[\[{]/.test(l)).at(-1));
const on = (id, key, s) => { const p = spawn(process.execPath, ['worker.mjs', W, 'work', id, B, key, s], { cwd: dir, stdio: 'ignore' }); p.gone = new Promise(r => p.on('exit', r)); return p; };
const firm = async () => { for (let i = 0; ; i++) try { return Number((await rpc('E', 'list_channels', {})).channels.filter(x => x.state.state_name === 'ChannelReady').reduce((a, x) => a + BigInt(x.local_balance) + BigInt(x.offered_tlc_balance), 0n)) / 1e6; } catch (e) { if (i > 30) throw e; await wait(1000); } };
const till = async (id, f, t = 180) => { for (let i = 0; i < t; i++) { const r = await c('GET', '/shifts/' + id); if (r.shift && f(r.shift)) return r.shift; await wait(1000); } throw Error('timeout ' + JSON.stringify((await c('GET', '/shifts/' + id)).shift?.blocks)); };
const breakIt = async () => { if (Math.random() < 0.45) { const what = pick(['desk', 'backend']), r = await c('POST', '/demo/break', { what }); if (r.ok) { log('  broke the', what); await wait(1500); } } };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a); let bad = 0, stats = {};
for (let k = 1; k <= N; k++) {
  const kind = pick(['full', 'full', 'late', 'early', 'noshow', 'ended']), b0 = [await firm(), last(phone('balance')).own * 100];
  try {
    const a = await c('POST', '/shifts', { firmName: 'Demo Catering', title: 'Soak ' + kind, blocks: 2, payPerBlockCents: 100, tripPayCents: 100, demoBlockSeconds: 20, startsAt: new Date(Date.now() + (kind === 'early' ? 4 * 3600000 : kind === 'noshow' ? 0 : 60000)).toISOString() }), id = a.shift.id;
    const w = (await c('POST', `/shifts/${id}/accept`, { workerName: 'Soak', hashes: last(phone('hashes', id, 3)) })).workerKey; await c('POST', `/shifts/${id}/set-aside`, {}, a.firmKey);
    await till(id, s => s.state !== 'SETTING_ASIDE'); await breakIt(); let p = on(id, w, 170), off = false;
    if (kind === 'early') await c('POST', `/shifts/${id}/cancel`, {}, a.firmKey);
    if (kind === 'late') { await till(id, s => s.trip.hasInvoice); await c('POST', `/shifts/${id}/cancel`, {}, a.firmKey); }
    if (kind === 'full' || kind === 'ended') { await till(id, s => s.trip.hasInvoice); await c('POST', `/shifts/${id}/clock-in`, { doorCode: a.doorCode }, w); await till(id, s => s.blocks[0].hasInvoice);
      if (Math.random() < 0.5) { p.kill('SIGKILL'); off = true; await wait(5000 + Math.random() * 30000); p = on(id, w, 170); } await breakIt();
      if (kind === 'ended') { await wait(3000); await c('POST', `/shifts/${id}/end-early`, {}, a.firmKey); } }
    const s = await till(id, s => [...s.blocks, s.trip].every(b => ['CLAIMED', 'RETURNED', 'REVIEW'].includes(b.state)), 240); p.kill(); await wait(2000);
    const paid = s.blocks.filter(b => b.state === 'CLAIMED').length * 100 + (s.trip.state === 'CLAIMED' ? 100 : 0), b1 = [await firm(), last(phone('balance')).own * 100];
    const d = [+(b1[0] - b0[0]).toFixed(2), +(b1[1] - b0[1]).toFixed(2)], ok = d[1] === paid && d[0] === -paid * 1.03 && !s.blocks.some(b => b.state === 'REVIEW');
    if (!ok) bad++; stats[kind] = (stats[kind] || 0) + 1; log(ok ? 'PASS' : 'WRONG', k, kind, s.state, off ? 'phone killed' : '', '| firm', d[0] + 'c worker', d[1] + 'c expected', paid + 'c');
  } catch (e) { bad++; log('FAIL', k, kind, e.message.slice(0, 200)); }
}
log('done', N, 'shifts', JSON.stringify(stats), bad ? bad + ' problems' : 'ALL PASS'); process.exit(0);
