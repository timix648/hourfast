import { createWallet } from '/wallet/wallet.js';
const $ = i => document.getElementById(i), w = createWallet(), lock = new URLSearchParams(location.search).get('w') || '';
const usd = c => '$' + (c / 100).toFixed(2), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const day = s => s ? new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const tick = (b, t) => `<li class="${b ? 'ok' : 'no'}">${b ? '✓' : '✗'} ${t}</li>`;
async function show(o = {}) {
  if (!/^0x[0-9a-f]{40}$/.test(lock)) { $('out').innerHTML = '<p class="no">This link is missing the worker.</p>'; return; }
  const r = await w.checkIncome(lock, o);
  if (!r.cell) { $('out').innerHTML = `<p class="no">${esc(r.why)}</p>`; return r; }
  $('who').textContent = 'Worker ' + lock.slice(0, 10) + '…' + lock.slice(-6) + '. Checked in your browser against CKB testnet; our server is not trusted for any of this.';
  $('out').innerHTML = `<div class="total">${usd(r.provenCents)}</div><p class="soft">received from ${day(r.firstShift)} to ${day(r.lastShift)}: ${usd(r.workCents)} for ${r.blocksPaid} blocks of work over ${r.worked} shifts${r.tripsPaid ? `, and ${usd(r.tripCents)} trip pay for ${r.tripsPaid} shifts the firm cancelled late` : ''}</p>
    <table><tr><th>Month</th><th>Shifts</th><th>Paid</th></tr>${r.months.map(m => `<tr><td>${m.month}</td><td>${m.shifts}</td><td>${usd(m.cents)}</td></tr>`).join('')}</table>
    <p class="soft">No-shows: ${r.noShows}. Shifts the firm cancelled late on them: ${r.cancelledLateOnThem}.${r.newerNotOnChain ? ` ${r.newerNotOnChain} newer shifts are not on CKB yet and are not counted.` : ''}</p>
    <h2>What was checked</h2><ul class="checks">
    ${tick(!!r.cell, 'The record is on CKB in a cell only this worker\'s key can change')}
    ${tick(r.signed, 'Hourfast\'s signature on it is valid')}
    ${tick(r.matchesHistory, 'The shift list matches the record, so nothing was added, dropped or changed later')}
    ${tick(!r.problems.length, r.problems.length ? 'Pay proof failed: ' + esc(r.problems[0]) : 'Every paid block carries the secret only the worker\'s phone could reveal when it took the pay')}
    </ul><p><a href="/api/workers/${lock}/statement.csv">Download the income statement (CSV)</a> · <a href="/api/workers/${lock}/statement">signed version</a></p><p class="soft">Record cell: <code>${r.cell.tx_hash}</code> <a href="https://testnet.explorer.nervos.org/transaction/${r.cell.tx_hash}" rel="noopener">view on the explorer</a></p>`;
  return r;
}
show();
$('go').onclick = async () => { $('holder').textContent = 'Checking…'; let proof; try { proof = JSON.parse(atob($('proof').value.trim())); } catch { $('holder').innerHTML = '<span class="no">That code is not complete.</span>'; return; }
  const r = await show({ word: $('word').value, proof }); $('holder').innerHTML = r?.holder ? '<span class="ok">✓ Yes. They hold this worker\'s key.</span>' : '<span class="no">✗ No. That code was not made by this worker\'s key for your word.</span>'; };
