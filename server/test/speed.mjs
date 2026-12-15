// How long each step takes, phone online the whole time. Times come from the engine's own event log.
// node test/speed.mjs <phone> <shifts>
import { spawn, execFileSync } from 'node:child_process'; import { rmSync, writeFileSync, statSync } from 'node:fs';
const [W = 'ada', N = 10] = process.argv.slice(2), PORT = 4626, B = `http://127.0.0.1:${PORT}`, DB = '/tmp/hourfast-speed.db', dir = new URL('..', import.meta.url).pathname, wait = ms => new Promise(r => setTimeout(r, ms));
const PAUSE = '/var/lib/hourfast/pause-refill'; writeFileSync(PAUSE, 'speed'); process.on('exit', () => rmSync(PAUSE, { force: true }));
for (const x of ['', '-wal', '-shm']) rmSync(DB + x, { force: true });
const api = spawn(process.execPath, ['api.mjs'], { cwd: dir, env: { ...process.env, PORT, HOURFAST_DB: DB, PUBLISH_RECORD: '' }, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => api.kill('SIGKILL'));
for (let i = 0; i < 40; i++) { try { await fetch(B + '/api/proof'); break; } catch { await wait(250); } }
const c = async (m, p, b, k) => (await fetch(B + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(k ? { authorization: 'Bearer ' + k } : {}) }, body: b && JSON.stringify(b) })).json();
const last = o => JSON.parse(o.split('\n').filter(l => /^[\[{"]/.test(l)).at(-1)), phone = (...a) => last(execFileSync(process.execPath, ['worker.mjs', W, ...a.map(String)], { cwd: dir, encoding: 'utf8' }));
const till = async (id, f, t = 300) => { for (let i = 0; i < t * 2; i++) { const { shift } = await c('GET', '/shifts/' + id); if (f(shift)) return shift; await wait(500); } throw Error('timeout'); };
const at = (s, k, i) => { const e = s.events.find(e => e.kind === k && (i === undefined || e.block === i)); return e ? Date.parse(e.at) : null; };
const rows = []; console.log(`phone ${W}, wallet file ${(statSync(`/var/lib/hourfast/secrets/${W}.phone`).size / 1e6).toFixed(1)} MB`);
for (let n = 0; n < N; n++) {
  const a = await c('POST', '/shifts', { title: 'Speed', tripPayCents: 100, blocks: 2, payPerBlockCents: 200, demoBlockSeconds: 15, startsAt: new Date(Date.now() + 60000).toISOString() }), id = a.shift.id;
  const k = await c('POST', `/shifts/${id}/accept`, { workerName: 'Speed', hashes: phone('hashes', id, 3) }, a.firmKey);
  const p = spawn(process.execPath, ['worker.mjs', W, 'work', id, B, k.workerKey, 300], { cwd: dir, stdio: 'ignore' }), gone = new Promise(r => p.on('exit', r));
  await c('POST', `/shifts/${id}/set-aside`, {}, a.firmKey); await till(id, x => x.state !== 'SETTING_ASIDE');
  await c('POST', `/shifts/${id}/clock-in`, { doorCode: a.doorCode }, k.workerKey);
  const s = await till(id, x => x.blocks.every(b => b.state === 'CLAIMED'), 400); p.kill(); await gone;
  for (const i of [0, 1]) rows.push({ aside: (at(s, 'set_aside') - at(s, 'setting_aside')) / 1000, endToPaid: (at(s, 'block_paid_worker', i) - at(s, 'block_due', i)) / 1000, toPhone: (at(s, 'block_paid_worker', i) - at(s, 'block_paying', i)) / 1000, collect: (at(s, 'block_claimed', i) - at(s, 'block_paid_worker', i)) / 1000 });
  console.log(n + 1, JSON.stringify(rows.slice(-2)));
}
const med = k => { const v = rows.map(r => r[k]).filter(x => x >= 0).sort((a, b) => a - b); return { median: v[v.length >> 1], p90: v[Math.floor(v.length * 0.9)], max: v.at(-1), n: v.length }; };
console.log('RESULT', JSON.stringify({ phone: W, setAside: med('aside'), blockEndToWorkerPaid: med('endToPaid'), deskSendToWorkerPaid: med('toPhone'), workerPaidToCollected: med('collect') }));
api.kill(); process.exit(0);
