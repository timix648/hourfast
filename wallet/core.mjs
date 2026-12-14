// What the worker's phone does. Shared by the browser wallet and the test phone. The phone makes every secret.
export const wanted = s => { // the one payment the phone should be ready to receive now
  const ok = b => ['SET_ASIDE', 'STARTED', 'DUE', 'PAYING'].includes(b.state);
  if (['SET_ASIDE', 'CANCELLED_LATE'].includes(s.state)) return ok(s.trip) ? s.trip : null;
  if (['IN_PROGRESS', 'DONE'].includes(s.state)) return s.blocks.find(ok) ?? null;
  return null;
};
export const finished = s => ['DONE', 'NO_SHOW', 'CANCELLED_EARLY', 'CANCELLED_LATE', 'NOT_FUNDED'].includes(s.state) && ![...s.blocks, s.trip].some(b => ['DUE', 'PAYING'].includes(b.state));
export async function step({ client, shift, secret, send, log = () => {} }) {
  const want = wanted(shift), open = (await client.listPayments()).filter(p => p.direction === 'incoming' && !p.complete), mine = want && open.find(p => p.paymentHash === want.hash);
  if (mine) { if (!want.hasInvoice && mine.invoice) await send(want.i, mine.invoice); return; }
  if (open.length) { // an invoice we no longer need would block the next one, so clear it. Never touch one that money has reached.
    for (const p of open) if (p.paymentHash && (p.status === 'Open' || p.status === 'Creating')) { await client.run(r => client.rpc(r, 'cancel_invoice', { payment_hash: p.paymentHash })).catch(e => log('clear', e.message)); log('cleared an unused invoice'); }
    return;
  }
  if (!want || want.hasInvoice) return;
  const ch = (await client.listChannels()).find(c => c.ready && !c.closed); if (!ch) return;
  const r = await client.createInvoice({ channelId: ch.channelId, amount: BigInt(want.payCents) * 1000000n, expirySeconds: 100800, finalTlcExpiryDeltaMs: 43200000, hashAlgorithm: 'sha256', preimage: secret(want.i) });
  await send(want.i, r.invoice); log('ready to receive', want.trip ? 'trip pay' : 'block ' + (want.i + 1));
}
