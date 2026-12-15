// One-off: gives the firm's record key 1000 test CKB from the sponsor. node fund-firm.mjs
import { ccc } from '@ckb-ccc/core'; import { wallet } from './wallet-key.mjs';
const s = await wallet('sponsor'), f = await wallet('firm'), tx = ccc.Transaction.from({ outputs: [{ lock: ccc.Script.from({ codeHash: f.lock.code_hash, hashType: f.lock.hash_type, args: f.lock.args }), capacity: ccc.fixedPointFrom(1000) }] });
await tx.completeInputsByCapacity(s.signer); await tx.completeFeeBy(s.signer, 1500); console.log(f.address, await s.signer.sendTransaction(tx));
