// Lost phone: phone A takes a 2-block shift and is paid block 1, then is lost. Phone B types A's recovery code and collects block 2.
// node test/recover.mjs <phoneA> <phoneB>
import { spawn, execFileSync } from 'node:child_process'; import { rmSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite';
const [A = 'ada', Bp = 'ben'] = process.argv.slice(2), PORT = 4622, B = `http://127.0.0.1:${PORT}`, DB = '/tmp/hourfast-recover.db', dir = new URL('..', import.meta.url).pathname, wait = ms => new Promise(r => setTimeout(r, ms));
for (const x of ['', '-wal', '-shm']) rmSync(DB + x, { force: true });
const api = spawn(process.execPath, ['api.mjs'], { cwd: dir, env: { ...process.env, PORT, HOURFAST_DB: DB, PUBLISH_RECORD: '' }, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => api.kill('SIGKILL'));
for (let i = 0; i < 40; i++) { try { await fetch(B + '/api/proof'); break; } catch { await wait(250); } }
const c = async (m, p, b, k) => { const r = await fetch(B + '/api' + p, { method: m, headers: { 'content-type': 'application/json', ...(k ? { authorization: 'Bearer ' + k } : {}) }, body: b && JSON.stringify(b) }); return { status: r.status, ...await r.json() }; };
const last = o => JSON.parse(o.split('\n').filter(l => /^[\[{"]/.test(l)).at(-1)), phone = (who, ...a) => last(execFileSync(process.execPath, ['worker.mjs', who, ...a.map(String)], { cwd: dir, encoding: 'utf8' }));
const work = (who, id, key, s) => { const p = spawn(process.execPath, ['worker.mjs', who, 'work', id, B, key, s], { cwd: dir, stdio: 'ignore' }); p.gone = new Promise(r => p.on('exit', r)); return p; };
const till = async (id, f, t = 300) => { for (let i = 0; i < t * 2; i++) { const { shift } = await c('GET', '/shifts/' + id); if (f(shift)) return shift; await wait(500); } throw Error('timeout ' + JSON.stringify((await c('GET', '/shifts/' + id)).shift.blocks.map(b => b.state))); };
const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
const code = phone(A, 'setcode'), bBefore = phone(Bp, 'balance').own;
const a = await c('POST', '/shifts', { title: 'Recovery test', tripPayCents: 100, blocks: 2, payPerBlockCents: 200, demoBlockSeconds: 40, startsAt: new Date(Date.now() + 60000).toISOString() }); const id = a.shift.id;
const k = await c('POST', `/shifts/${id}/accept`, { workerName: 'Ada', hashes: phone(A, 'hashes', id, 3) }, a.firmKey); if (!k.workerKey) throw Error(k.message);
console.log(at(), 'backup', JSON.stringify(phone(A, 'backup', B, id, k.workerKey)));
await c('POST', `/shifts/${id}/set-aside`, {}, a.firmKey); await till(id, x => x.state !== 'SETTING_ASIDE');
await till(id, x => Date.parse(x.startsAt) - Date.now() < 3e6, 90); await c('POST', `/shifts/${id}/clock-in`, { doorCode: a.doorCode }, k.workerKey);
const pa = work(A, id, k.workerKey, 300); await till(id, x => ['PAID_WORKER', 'CLAIMED'].includes(x.blocks[0].state)); pa.kill('SIGKILL'); await pa.gone;
console.log(at(), 'phone A lost after block 1 was paid. Block 2:', (await c('GET', '/shifts/' + id)).shift.blocks[1].state);
const shifts = phone(Bp, 'restore', B, code); console.log(at(), 'phone B restored', JSON.stringify(shifts.map(s => s.shiftId)));
const pb = work(Bp, id, shifts[0].workerKey, 400); const s = await till(id, x => x.blocks[1].state === 'CLAIMED', 400); await pb.gone;
const gain = Math.round((phone(Bp, 'balance').own - bBefore) * 100);
const row = new DatabaseSync(DB).prepare('SELECT * FROM backups').get(), leak = JSON.stringify(row).includes(code.replace(/-/g, '')) || JSON.stringify(row).includes(code);
console.log(at(), 'block states', s.blocks.map(b => b.state).join(','), '| phone B gained', gain + 'c', '| server row holds the code:', leak, '| box chars', row.box.length);
const ok = s.blocks[1].state === 'CLAIMED' && gain === 200 && !leak; console.log(ok ? 'PASS' : 'FAIL'); api.kill(); process.exit(ok ? 0 : 1);
