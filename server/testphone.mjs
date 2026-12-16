// Our test phones, for judges with no second phone. Each is a real Fiber wallet (fiber-lsp-sdk tenant) run by this server,
// so its keys are ours, not the judge's: the page says so. It accepts a demo shift, works it and takes its pay like a phone.
import { execFile, spawn } from 'node:child_process';
const DIR = new URL('.', import.meta.url).pathname, NODE = process.execPath, POOL = (process.env.TEST_PHONES || 'judge1,judge2').split(','), busy = new Map();
const run = (...a) => new Promise((ok, no) => execFile(NODE, ['worker.mjs', ...a.map(String)], { cwd: DIR, timeout: 180000 }, (e, out) => e ? no(e) : ok(out)));
const last = o => JSON.parse(o.split('\n').filter(l => /^[\[{"]/.test(l)).at(-1));
export const testPhonesFree = () => POOL.filter(p => !busy.has(p)).length;

export async function lendTestPhone(s, api) {
  const phone = POOL.find(p => !busy.has(p)); if (!phone) return null;
  busy.set(phone, s.id);
  try {
    const n = s.blocks.length + 1, hashes = last(await run(phone, 'hashes', s.id, n));
    const r = await fetch(`${api}/api/shifts/${s.id}/accept`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workerName: 'Test phone', hashes }) }), d = await r.json();
    if (!r.ok) throw Error(d.message || 'accept failed');
    const p = spawn(NODE, ['worker.mjs', phone, 'work', s.id, api, d.workerKey, 1500], { cwd: DIR, stdio: 'ignore' });
    p.on('exit', async () => { // keep room to receive the next judge's pay
      try { const b = last(await run(phone, 'balance')); if (b.room < 10) await run(phone, 'cashout', 2000, api); } catch {}
      busy.delete(phone); });
    return { phone, workerKey: d.workerKey };
  } catch (e) { busy.delete(phone); throw e; }
}
