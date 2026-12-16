import { openSync } from 'node:fs';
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
    // Work in 5-minute rounds: a fresh process renews the wallet's login, so one stuck connection cannot strand the pay. Each new
    // process needs 15 to 45 s before its channel can receive, so 90 s rounds made payouts 43 to 70 s; 300 s rounds measured 20 to 30 s.
    (async () => { const end = Date.now() + 30 * 60000; try {
      while (Date.now() < end) {
        await new Promise(ok => spawn(NODE, ['worker.mjs', phone, 'work', s.id, api, d.workerKey, 300], { cwd: DIR, stdio: ['ignore', openSync('/tmp/testphone-' + phone + '.log', 'a'), openSync('/tmp/testphone-' + phone + '.log', 'a')] }).on('exit', ok));
        const x = await fetch(`${api}/api/shifts/${s.id}`).then(r => r.json()).catch(() => null), sh = x?.shift;
        if (sh && ['DONE', 'NO_SHOW', 'CANCELLED_EARLY', 'CANCELLED_LATE', 'NOT_FUNDED'].includes(sh.state) && ![...sh.blocks, sh.trip].some(b => ['DUE', 'PAYING', 'SET_ASIDE', 'STARTED'].includes(b.state))) break; }
      try { const b = last(await run(phone, 'balance')); if (b.room < 10) await run(phone, 'cashout', 2000, api); } catch {} // keep room for the next judge
      } finally { busy.delete(phone); } })();
    return { phone, workerKey: d.workerKey };
  } catch (e) { busy.delete(phone); throw e; }
}
