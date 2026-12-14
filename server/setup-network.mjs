import { writeFileSync, readFileSync } from 'node:fs';
const D = '/root/hourfast-nodes/', rpc = async (m, p) => { const r = await (await fetch('https://testnet.ckb.dev/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: m, params: p }) })).json(); if (r.error) throw Error(r.error.message); return r.result; };
const TID = '0x00000000000000000000000000000000000000000000000000545950455f4944';
const byType = async args => { const o = (await rpc('get_cells', [{ script: { code_hash: TID, hash_type: 'type', args }, script_type: 'type' }, 'asc', '0x2'])).objects; if (o.length !== 1) throw Error('cell for ' + args); return { out_point: o[0].out_point, dep_type: 'code' }; };
const auth = { out_point: { tx_hash: '0x12c569a258dd9c5bd99f632bb8314b1263b90921ba31496467580d6b79dd14a7', index: '0x0' }, dep_type: 'code' };
const fund = await byType('0x3cb7c0304fe53f75bb5727e2484d0beae4bd99d979813c6fc97c3cca569f10f6'), susd = await byType('0x44ec8b96663e06cc94c8c468a4d46d7d9af69eaf418f6390c9f11bb763dda0ae');
const g = await rpc('get_block_by_number', ['0x0']), lockDep = { out_point: { tx_hash: g.transactions[1].hash, index: '0x0' }, dep_type: 'dep_group' };
const net = { currency: 'Fibt', fundingLock: { code_hash: '0x6c67887fe201ee0c7853f1682c0b77c0e6214044c156c7558269390a8afa6d7c', hash_type: 'type', args: '0x' }, commitmentLock: { code_hash: '0x740dee83f87c6f309824d8fd3fbdd3c8380ee6fc9acc90b1a748438afcdf81d8', hash_type: 'type', args: '0x' },
  commitmentCellDeps: 3, epochDurationMs: 14400000, minimumShutdownFee: '100000000', fundingCellDeps: [fund, auth, susd, lockDep], minTlcExpiryDeltaMs: 9600000,
  lockDep, lsp: process.argv[2], terms: { local: '100000000', remote: '10000000000' } };
writeFileSync(D + 'network.json', JSON.stringify(net, null, 1));
writeFileSync(D + 'susd.json', JSON.stringify({ code_hash: '0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb', hash_type: 'type', args: '0x6ff0537e5c2510e58ecf8c82766d42e8ff281c993a90189b85178ba6ee19cdc000000000' }));
console.log('funding', fund.out_point.tx_hash.slice(0, 12), 'susd', susd.out_point.tx_hash.slice(0, 12));
