// Checks that need no Fiber nodes and no secrets, so they run in CI on every push: node --test test/unit.mjs
// The money path itself is tested on testnet by test/e2e.mjs, recover.mjs and own-wallet.mjs (see docs/PAYMENT-TEST.md).
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { createHash } from 'node:crypto';
const dir = mkdtempSync(tmpdir() + '/hourfast-'); mkdirSync(dir + '/secrets'); process.env.HOURFAST_NODES = dir; // receipts.mjs makes a throwaway key here
const rec = await import('../../wallet/recovery.mjs'), { chain: browserChain } = await import('../../wallet/check.mjs');
const { chain, entry, workerEntry, freeze } = await import('../record.mjs'), { receipt, publicKey, canonical } = await import('../receipts.mjs');

test('recovery code: round trip, and forgiving of common misreads', () => {
  const c = rec.newCode(); assert.match(c, /^([A-Z2-9]{4}-){7}[A-Z2-9]{4}$/);
  assert.deepEqual(rec.parse(c.toLowerCase().replace(/-/g, ' ')), rec.parse(c));
  assert.throws(() => rec.parse('ABCD-EFGH'), /not complete/);
});

test('payment secrets come from the code: same shift and block, same secret, on any phone', async () => {
  const c = rec.newCode(), a = await rec.secret(c, 'sh_1', 0);
  assert.equal(a, await rec.secret(c, 'sh_1', 0));
  assert.notEqual(a, await rec.secret(c, 'sh_1', 1)); assert.notEqual(a, await rec.secret(c, 'sh_2', 0)); assert.notEqual(a, await rec.secret(rec.newCode(), 'sh_1', 0));
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('backup box: only the right code opens it, and the server name does not reveal the code', async () => {
  const c = rec.newCode(), box = await rec.seal(c, { v: 1, shifts: { sh_1: { key: 'k', n: 3 } } });
  assert.equal(box.id, await rec.backupId(c)); assert.ok(!box.box.includes(c.replace(/-/g, '')));
  assert.deepEqual(await rec.unseal(c, box.box), { v: 1, shifts: { sh_1: { key: 'k', n: 3 } } });
  await assert.rejects(rec.unseal(rec.newCode(), box.box), /does not open/);
});

const shift = () => ({ id: 'sh_t', firm: { id: 'firm_demo' }, state: 'CANCELLED_LATE', startsAt: '2026-12-15T10:00:00.000Z', setAsideAt: 1, closedAt: '2026-12-15T10:05:00.000Z', worker: { lock: '0xabc' },
  blocks: [{ i: 0, payCents: 200, hash: '0x' + '1'.repeat(64), state: 'RETURNED' }], trip: { i: 1, trip: true, payCents: 100, hash: '0x' + '2'.repeat(64), state: 'REVIEW' } });

test('server and browser hash the record the same way', async () => {
  const es = [entry(shift()), { ...entry(shift()), shift: 'sh_u' }];
  assert.equal(chain(es), await browserChain(es));
});

test('a closed shift keeps its record line after a later fix', () => {
  const s = shift(); freeze(s); const before = [entry(s), workerEntry(s)];
  s.trip.state = 'CLAIMED'; s.trip.preimage = '0x' + '3'.repeat(64); // the operator settles the review item later
  assert.deepEqual([entry(s), workerEntry(s)], before);
});

test('receipts are signed so anyone can check them with our public key', async () => {
  const s = shift(); s.blocks[0].state = 'CLAIMED'; const p = '0x' + '4'.repeat(64); s.blocks[0].preimage = p; s.blocks[0].hash = '0x' + createHash('sha256').update(Buffer.from(p.slice(2), 'hex')).digest('hex');
  const r = receipt(s), { signature, items, ...body } = r, key = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: publicKey }, { name: 'Ed25519' }, false, ['verify']);
  const sig = Buffer.from(signature, 'base64url'), ok = m => crypto.subtle.verify('Ed25519', key, sig, new TextEncoder().encode(canonical(m)));
  assert.ok(await ok({ ...body, items: JSON.stringify(items) }));
  assert.ok(!await ok({ ...body, paidCents: body.paidCents + 100, items: JSON.stringify(items) }), 'an edited amount must fail');
  assert.equal(body.paidCents, 200);
});

test('a receipt carries the signed line from closing time, and a later operator fix shows only in its items', () => {
  const s = shift(); freeze(s); const line = JSON.parse(receipt(s).record);
  s.trip.state = 'CLAIMED'; s.trip.preimage = '0x' + '3'.repeat(64); const r = receipt(s);
  assert.deepEqual(JSON.parse(r.record), line); assert.equal(line.tripPaid, false);
  assert.equal(r.items.find(x => x.kind === 'trip').state, 'CLAIMED');
  assert.equal(receipt({ ...shift(), closedAt: undefined }).record, null);
});
