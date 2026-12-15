// Proof of income. A worker shows a landlord or lender what they earned, and the reader checks it in their own browser:
// 1. the record cell on CKB is locked by the worker's key, so only they could have put it there;
// 2. our signature on it is valid, against our published key;
// 3. the shift list our server gives hashes to the head stored in that cell, so we cannot add, drop or edit shifts later;
// 4. every paid block carries the secret the worker's phone revealed to take the pay: sha256(secret) = the block's hash;
// 5. optionally, the person showing it signs a word the reader picks, proving they hold the worker's key, not just a copied link.
import { ccc } from '@ckb-ccc/core';
import { checkWorker } from './worker-record.mjs';
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const canonical = o => JSON.stringify(o, Object.keys(o).sort()), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const sha = async h => '0x' + hex(await crypto.subtle.digest('SHA-256', Uint8Array.from(h.slice(2).match(/../g), x => parseInt(x, 16))));
// Our receipt key, pinned here as in docs/receipt-key.json, so a server that swapped keys and re-signed everything is caught.
export const RECEIPT_KEY = 'vFphp7nfZgv76jEubFVzbIXqGsOQ8NS2trRC5FPfhNY';
export const challengeText = word => 'Hourfast proof of income: ' + String(word).trim().slice(0, 40);

export async function checkIncome(api, lockArgs, { word, proof } = {}) {
  const w = await checkWorker(api, lockArgs); if (!w.onChain) return { ok: false, why: w.why };
  const key = await (await fetch(`${api}/api/receipts/key`)).json(); if (key.x !== RECEIPT_KEY) return { ok: false, why: 'The server\'s signing key is not the one published with Hourfast.' };
  const pub = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: key.x }, { name: 'Ed25519' }, false, ['verify']);
  const r = await (await fetch(`${api}/api/workers/${lockArgs}/record`)).json(), entries = r.entries.slice(0, w.onChain.shifts), problems = [], months = {};
  let proven = 0, blocks = 0, tripCents = 0, trips = 0;
  for (const e of entries) {
    const rc = await (await fetch(`${api}/api/shifts/${e.shift}/receipt`)).json(), { signature, items, ...body } = rc;
    if (!await crypto.subtle.verify('Ed25519', pub, un64(signature), enc.encode(canonical({ ...body, items: JSON.stringify(items) })))) { problems.push(e.shift + ': receipt signature is not valid'); continue; }
    let cents = 0; for (const it of items) if (it.state === 'CLAIMED') { if (it.preimage && await sha(it.preimage) === it.hash) { cents += it.cents; if (it.kind === 'block') blocks++; else { trips++; tripCents += it.cents; } } else problems.push(`${e.shift}: paid item ${it.kind} ${it.i} has no valid secret`); }
    if (cents !== e.paidCents) problems.push(`${e.shift}: record says ${e.paidCents}c, receipts prove ${cents}c`);
    proven += cents; const m = e.closedAt.slice(0, 7); months[m] = months[m] ?? { shifts: 0, cents: 0 }; months[m].shifts++; months[m].cents += cents;
  }
  if (proven !== w.onChain.paidCents) problems.push(`record says ${w.onChain.paidCents}c in total, receipts prove ${proven}c`);
  let holder = null; // did the person in front of you sign your word with this worker's key?
  if (word && proof) { try { holder = await ccc.Signer.verifyMessage(challengeText(word), proof) && ccc.hashCkb(proof.identity).slice(0, 42) === lockArgs; } catch { holder = false; } }
  const ok = w.ok && !problems.length && holder !== false;
  return { ok, worker: lockArgs, cell: w.cell, signed: w.signed, matchesHistory: w.matchesHistory, holder, firstShift: entries[0]?.closedAt ?? null, lastShift: entries.at(-1)?.closedAt ?? null,
    shifts: entries.length, worked: w.onChain.worked, blocksPaid: blocks, provenCents: proven, workCents: proven - tripCents, tripCents, tripsPaid: trips, noShows: w.onChain.noShows, cancelledLateOnThem: w.onChain.cancelledLateOnThem,
    months: Object.entries(months).map(([month, v]) => ({ month, ...v })), newerNotOnChain: r.entries.length - entries.length, problems,
    why: ok ? null : holder === false ? 'The person showing this did not sign your word with this worker\'s key.' : w.why ?? problems[0] };
}
