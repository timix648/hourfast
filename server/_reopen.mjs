// One-off: reopen the desk (D) to hub (T) channel after the hub force-closed it.
import { rpc, UDT } from './nodes.mjs';
const S = d => '0x' + (BigInt(Math.round(d * 100)) * 1000000n).toString(16), sleep = ms => new Promise(r => setTimeout(r, ms));
const T = (await rpc('T', 'node_info', {})).pubkey;
try { console.log('connect', await rpc('D', 'connect_peer', { pubkey: T, address: '/ip4/127.0.0.1/tcp/18328' })); } catch (e) { console.log('connect', e.message.slice(0, 120)); }
await sleep(3000);
let r;
for (const amt of [150, 100, 60, 30]) {
  try { r = await rpc('D', 'open_channel', { pubkey: T, funding_amount: S(amt), public: true, funding_udt_type_script: UDT }); console.log('open', amt, JSON.stringify(r)); break; }
  catch (e) { console.log('open', amt, 'failed', e.message.slice(0, 160)); }
}
if (!r) process.exit(1);
await sleep(5000);
try { console.log('accept', JSON.stringify(await rpc('T', 'accept_channel', { temporary_channel_id: r.temporary_channel_id, funding_amount: S(100) }))); } catch (e) { console.log('accept', e.message.slice(0, 200)); }
for (let i = 0; i < 40; i++) {
  const c = (await rpc('D', 'list_channels', { pubkey: T })).channels.map(x => x.state.state_name);
  console.log(new Date().toISOString().slice(11, 19), c.join(','));
  if (c.includes('ChannelReady')) break; await sleep(10000);
}
