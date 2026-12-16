import { createWallet } from '/wallet/wallet.js';
const $ = id => document.getElementById(id), usd = c => '$' + (c / 100).toFixed(2), sleep = ms => new Promise(r => setTimeout(r, ms));
const w = window.wallet = createWallet(); let S = JSON.parse(sessionStorage.judge || '{}'), shift = null, phoneOn = true, seen = 0;
const save = () => sessionStorage.judge = JSON.stringify(S);
const api = async (path, body, key) => { for (let i = 0; ; i++) try { const r = await fetch('/api' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) } : {}); const d = await r.json(); if (!r.ok) throw Object.assign(Error(d.message), { soft: true }); return d; } catch (e) { if (e.soft || i > 6) throw e; await sleep(1500); } };
const say = (big, sub = '') => { $('p-big').textContent = big; $('p-sub').textContent = sub; };
const log = (t, at = new Date()) => { const li = document.createElement('li'); li.innerHTML = `<time>${new Date(at).toTimeString().slice(0, 8)}</time>`; li.append(t); $('log').prepend(li); };
w.onStatus((s, m) => { $('p-status').textContent = s === 'online' ? 'Wallet ready' : (m || s); });
const enable = (ids, on = true) => ids.forEach(id => $(id).disabled = !on);
async function refresh() {
  if (!S.id) { enable(['post', 'post-rolling']); return; } const { shift: s } = await api('/shifts/' + S.id); shift = s;
  for (const e of s.events.slice(seen)) { log(e.text, e.at); timeIt(e); } seen = s.events.length;
  $('m-aside').textContent = usd(s.totals.setAsideCents); $('m-paid').textContent = usd(s.totals.paidCents); $('m-back').textContent = usd(s.totals.returnedCents);
  enable(['aside', 'aside-own'], s.state === 'ACCEPTED');
  const own = s.payTheseInvoices || []; $('own').hidden = !own.length; $('own-list').replaceChildren(...own.map(x => { const li = document.createElement('li'), code = document.createElement('code'); li.textContent = `${x.item}: ${usd(x.cents)}`; code.textContent = x.invoice; li.append(code); return li; })); enable(['clock', 'late'], s.state === 'SET_ASIDE' && !s.arrivedAt); enable(['end'], s.state === 'IN_PROGRESS');
  enable(['accept', 'borrow'], s.state === 'PROPOSED'); enable(['arrived'], s.state === 'SET_ASIDE' && !s.arrivedAt); enable(['dispute'], s.state === 'SET_ASIDE' && !!s.arrivedAt); enable(['post', 'post-rolling'], ['DONE', 'CANCELLED_LATE', 'CANCELLED_EARLY', 'NO_SHOW', 'DISPUTED', 'NOT_FUNDED'].includes(s.state));
  const owe = [...s.blocks, s.trip].some(b => ['DUE', 'PAYING'].includes(b.state)), done = [...s.blocks, s.trip].every(b => ['CLAIMED', 'RETURNED', 'REVIEW', 'PROPOSED'].includes(b.state));
  if (!phoneOn) return say('', '');
  if (s.state === 'PROPOSED') say(usd(s.blocks.length * s.payPerBlockCents) + ' for this shift', 'Nothing is set aside yet.');
  else if (s.state === 'ACCEPTED') say('Accepted', "Waiting for the firm to set your pay aside. Don't travel yet.");
  else if (s.state === 'SET_ASIDE') say(s.lockMode === 'rolling' ? `Block 1 (${usd(s.payPerBlockCents)}) set aside` : usd(s.blocks.length * s.payPerBlockCents) + ' set aside', (s.lockMode === 'rolling' ? 'Each next block is set aside while you work the one before. ' : '') + `If they cancel late, ${usd(s.trip.payCents)} is yours for the trip.`);
  else if (s.state === 'IN_PROGRESS') say(`Block ${Math.min(s.blocks.filter(b => b.state !== 'SET_ASIDE').length, s.blocks.length)} of ${s.blocks.length}`, s.blocks.some(b => b.state === 'STARTED' && !b.hasInvoice) ? 'Getting your pay ready. Keep this open.' : 'You can put the phone away. Try switching it off.');
  else if (s.state === 'CANCELLED_LATE') say(done ? `They cancelled. ${usd(s.trip.payCents)}, for the trip.` : 'They cancelled late', done ? 'Paid to your wallet.' : 'Your trip pay is on its way.');
  else if (s.state === 'CANCELLED_EARLY') say('They cancelled in time', 'Nothing is owed.');
  else if (s.state === 'DONE') say(owe ? 'Your pay is on its way' : `Finished. ${usd(s.totals.paidCents)} paid.`, '');
  if (done && !S.receipted && ['DONE', 'CANCELLED_LATE', 'CANCELLED_EARLY', 'NO_SHOW', 'DISPUTED'].includes(s.state)) { S.receipted = true; save(); showReceipt(); }
  if (S.borrowed) { $('p-bal').textContent = usd(s.totals.paidCents); $('p-bal').parentElement.lastChild.textContent = 'paid into our test phone'; } else $('p-bal').textContent = usd(await w.balanceCents()); enable(['publish'], done && !!S.receipted);
}
// The clock: from the moment pay is owed (a block ends, or a late cancel) to the moment it is in the worker's wallet.
const T = {}; let ticking = null;
function timeIt(e) { const m = e.kind.match(/^(block|trip)_(due|paid_worker)$/); if (!m) return; const k = m[1] === 'trip' ? 'Trip pay' : 'Block ' + (e.block + 1), at = Date.parse(e.at);
  if (m[2] === 'due') { T[k] = { from: at }; } else if (T[k] && !T[k].to) T[k].to = at; drawClock(); }
function drawClock() { const rows = Object.entries(T).map(([k, t]) => t.to ? `${k}: in the worker's wallet <b>${((t.to - t.from) / 1000).toFixed(1)} s</b> after it was owed` : `${k}: owed, paying <b>${((Date.now() - t.from) / 1000).toFixed(1)} s</b>`);
  $('clock-out').innerHTML = rows.join('<br>'); const live = Object.values(T).some(t => !t.to); if (live && !ticking) ticking = setInterval(drawClock, 100); if (!live && ticking) { clearInterval(ticking); ticking = null; } }
async function showReceipt() {
  const r = await api(`/shifts/${S.id}/receipt`), key = await api('/receipts/key'); const out = [];
  const pub = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: key.x }, { name: 'Ed25519' }, false, ['verify']);
  const { signature, items, ...body } = r, flat = { ...body, items: JSON.stringify(items) }, canon = JSON.stringify(flat, Object.keys(flat).sort());
  const sigOk = await crypto.subtle.verify('Ed25519', pub, Uint8Array.from(atob(signature.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), new TextEncoder().encode(canon)).catch(() => false);
  out.push(`<b>Receipt checked in this browser.</b> Our signature: <span class="${sigOk ? 'ok' : 'no'}">${sigOk ? 'valid' : 'not valid'}</span>.`);
  for (const x of items.filter(x => x.state === 'CLAIMED')) {
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(x.preimage.slice(2).match(/../g), b => parseInt(b, 16))))].map(b => b.toString(16).padStart(2, '0')).join('');
    out.push(`${x.kind === 'trip' ? 'Trip pay' : 'Block ' + (x.i + 1)} ${usd(x.cents)}: the phone's secret matches the payment, <span class="${'0x' + h === x.hash ? 'ok' : 'no'}">${'0x' + h === x.hash ? 'proven paid' : 'does not match'}</span>.`);
  }
  $('proof').innerHTML = out.join('<br>');
}
const post = async lockMode => { enable(['post', 'post-rolling'], false); $('log').innerHTML = ''; seen = 0; $('proof').innerHTML = '';
  const a = await api('/shifts', { firmName: 'Demo Catering', title: 'Waiter', blocks: 2, payPerBlockCents: 200, tripPayCents: 100, demoBlockSeconds: 30, cutoffMinutes: 120, lockMode, startsAt: new Date(Date.now() + 60 * 60000).toISOString() });
  for (const k in T) delete T[k]; drawClock(); S = { ...S, id: a.shift.id, f: a.firmKey, door: a.doorCode, receipted: false, w: undefined, borrowed: false }; save(); refresh(); };
$('post').onclick = () => post('all'); $('post-rolling').onclick = () => post('rolling');
$('borrow').onclick = async () => { enable(['accept', 'borrow'], false);
  try { const x = await api(`/shifts/${S.id}/test-phone`, {}, S.f); S.w = x.workerKey; S.borrowed = true; save(); log('Our test phone accepted. It is a real Fiber wallet run by us; the pay you see lands in its wallet.'); }
  catch (e) { log(e.message); } refresh(); };
$('accept').onclick = async () => { enable(['accept'], false);
  if (S.ready) { const room = await w.canReceive(shift.blocks.length * shift.payPerBlockCents + shift.trip.payCents); if (!room.ok) { say('Your wallet is full', `It can receive ${usd(room.roomCents)} more. Cash out first.`); enable(['accept']); return; } }
  const hashes = await w.makeHashes(S.id, 3), x = await api(`/shifts/${S.id}/accept`, { workerName: 'You', hashes, workerLock: await w.workerLock() }); S.w = x.workerKey; save(); w.startReceiving(S.id, S.w); refresh(); };
$('aside-own').onclick = async () => { enable(['aside', 'aside-own'], false); await api(`/shifts/${S.id}/set-aside`, { payWith: 'own' }, S.f); refresh(); };
$('aside').onclick = async () => { enable(['aside'], false); await api(`/shifts/${S.id}/set-aside`, {}, S.f); refresh(); };
$('clock').onclick = async () => { await api(`/shifts/${S.id}/clock-in`, { doorCode: S.door }, S.w); refresh(); };
$('late').onclick = async () => { await api(`/shifts/${S.id}/cancel`, {}, S.f); refresh(); };
$('arrived').onclick = async () => { await api(`/shifts/${S.id}/arrived`, {}, S.w); log('The firm is keeping the worker out. In 60 seconds trip pay becomes owed.'); refresh(); };
$('dispute').onclick = async () => { await api(`/shifts/${S.id}/dispute-arrival`, {}, S.f); refresh(); };
$('end').onclick = async () => { await api(`/shifts/${S.id}/end-early`, {}, S.f); refresh(); };
$('power').onclick = async () => { phoneOn = !phoneOn; $('phone').classList.toggle('off', !phoneOn); $('power').textContent = phoneOn ? 'Switch the phone off' : 'Switch the phone on';
  $('power').disabled = true; if (phoneOn) { if (!S.borrowed) await w.startReceiving(S.id, S.w); log('Phone switched on.'); } else { await w.stop(); log('Phone switched off. Its wallet is shut down: it cannot sign or receive.'); } $('power').disabled = false; refresh(); };
for (const [id, what] of [['kill-desk', 'desk'], ['kill-api', 'backend']]) $(id).onclick = async () => { try { if (!S.id) return log('Post a shift first. Stopping a service works only during your own demo shift.'); const r = await api('/demo/break', { what, shiftId: S.id }, S.f); log(r.note); } catch (e) { log(e.message); } };
$('publish').onclick = async () => { enable(['publish'], false); $('mine').textContent = 'Saving your record with your own key. About a minute.';
  try { const r = await w.publishRecord(); const lock = await w.workerLock();
    for (let i = 0; i < 40; i++) { const c = await w.checkWorker(lock); if (c.ok) { $('mine').innerHTML = `<span class="ok">Your record on CKB, checked:</span> ${c.onChain.shifts} shifts, ${c.onChain.worked} worked, ${c.onChain.noShows} no-shows. Only your key can change this cell, and our signature on it is valid.`; return; } await sleep(4000); }
    $('mine').textContent = 'Saved, but CKB has not shown it yet. Try again in a minute.'; } catch (e) { $('mine').textContent = e.message; } enable(['publish']); };
const firmCheck = async () => { try { const c = await w.checkFirm('firm_demo'); $('firmcheck').innerHTML = c.ok ? `<span class="ok">Firm record checked on CKB:</span> ${c.onChain.shifts} shifts, ${c.onChain.cancelledLate} cancelled late.` : `Firm record: ${c.why}`; } catch { } };
(async () => {
  firmCheck(); setInterval(() => refresh().catch(() => {}), 1500);
  setInterval(async () => { try { const d = await api('/demo/status'), b = d.lastBreak, ago = b ? (Date.now() - Date.parse(b.at)) / 1000 : 1e9; $('banner').style.display = ago < 60 ? 'block' : 'none'; if (ago < 60) $('banner').textContent = `Someone stopped our ${b.what} ${Math.round(ago)} seconds ago. It restarts by itself, and payments catch up.`; } catch { } }, 5000);
  for (let i = 0; ; i++) try { await w.join(); break; } catch (e) { $('p-status').textContent = 'Retrying: ' + e.message; if (i > 5) return say('This did not work', e.message); await sleep(4000); }
  S.ready = true; save(); enable(['power']); if (S.id && S.w && !S.borrowed) w.startReceiving(S.id, S.w);
  say('Your wallet is ready', 'Now post a shift as the firm, on the left.'); $('p-bal').textContent = usd(await w.balanceCents()); refresh();
})();
