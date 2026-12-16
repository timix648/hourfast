import { openSync } from 'node:fs';
// Our test phones, for judges with no second phone. Each is a real Fiber wallet (fiber-lsp-sdk tenant) run by this server,
// so its keys are ours, not the judge's: the page says so. It accepts a demo shift, works it and takes its pay like a phone.
// Each phone runs as one always-on process ("worker.mjs <phone> serve"), so its channel is already connected when a judge
// borrows it. A fresh process needs 15 to 45 s before its channel can receive; starting one per borrow made payouts slow.
// The process restarts itself if its login is refused or its channel stays unusable for 2 minutes; we restart it here.
import { spawn } from 'node:child_process';
const DIR = new URL('.', import.meta.url).pathname, NODE = process.execPath, POOL = (process.env.TEST_PHONES || 'judge1,judge2').split(','), busy = new Map();
const port = p => 18300 + POOL.indexOf(p), local = (p, path, body) => fetch(`http://127.0.0.1:${port(p)}${path}`, body ? { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(20000) } : { signal: AbortSignal.timeout(5000) }).then(async r => { if (!r.ok) throw Error(await r.text()); return r.json(); });
export const testPhonesFree = () => POOL.filter(p => !busy.has(p)).length;

export function startTestPhones(api) {
  for (const phone of POOL) (function up() {
    const log = openSync('/tmp/testphone-' + phone + '.log', 'a');
    spawn(NODE, ['--max-old-space-size=160', 'worker.mjs', phone, 'serve', api, port(phone)], { cwd: DIR, stdio: ['ignore', log, log] }).on('exit', () => setTimeout(async () => {
      up(); const job = busy.get(phone); if (job?.key) for (let i = 0; i < 30; i++) { try { await local(phone, '/assign', { shift: job.sid, key: job.key }); break; } catch { await new Promise(r => setTimeout(r, 2000)); } } // a restart keeps working the same shift
    }, 3000));
  })();
}

export async function lendTestPhone(s, api) {
  const status = await Promise.all(POOL.filter(p => !busy.has(p)).map(p => local(p, '/status').then(x => ({ p, ...x })).catch(() => ({ p, ready: false }))));
  const phone = (status.find(x => x.ready && !x.busy) ?? status[0])?.p; if (!phone) return null; // prefer a phone whose channel is up now
  busy.set(phone, { sid: s.id });
  try {
    const hashes = await local(phone, '/hashes', { shift: s.id, n: s.blocks.length + 1 });
    const r = await fetch(`${api}/api/shifts/${s.id}/accept`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workerName: 'Test phone', hashes }) }), d = await r.json();
    if (!r.ok) throw Error(d.message || 'accept failed');
    busy.set(phone, { sid: s.id, key: d.workerKey }); await local(phone, '/assign', { shift: s.id, key: d.workerKey });
    (async () => { const end = Date.now() + 30 * 60000; try { // free the phone once the shift has nothing left that needs it
      while (Date.now() < end) { await new Promise(r => setTimeout(r, 5000));
        const sh = (await fetch(`${api}/api/shifts/${s.id}`).then(r => r.json()).catch(() => null))?.shift;
        if (sh && ['DONE', 'NO_SHOW', 'DISPUTED', 'CANCELLED_EARLY', 'CANCELLED_LATE', 'NOT_FUNDED'].includes(sh.state) && ![...sh.blocks, sh.trip].some(b => ['DUE', 'PAYING', 'SET_ASIDE', 'STARTED'].includes(b.state))) break; }
    } finally { busy.delete(phone); } })();
    return { phone, workerKey: d.workerKey };
  } catch (e) { busy.delete(phone); throw e; }
}
