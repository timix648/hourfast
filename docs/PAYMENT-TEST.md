# Payment test results

Run on Monday 14 December 2026 on CKB testnet with Fiber v0.11.0-rc2 and SUSD, a test dollar with no value. All nodes are ours and run on one server. The worker's phone is a separate program holding its own keys. When it is not running, the phone is off.

| Test | Result |
|---|---|
| Desk holds the firm's money, pays on with the same secret, collects | 5 of 5 |
| Cancel before the shift, money returned | 5 of 5, about 0.2 s between our own nodes |
| Desk tries a made-up secret | Refused |
| Worker wallet opens with $100 of receiving room and no money of its own | Worked, 69 s |
| $24 paid while the phone was off for 15 s and 30 s | 2 of 2, landed 5.9 s and 7.3 s after the phone came on |
| Late cancel: three blocks set aside, two returned, first one paid | Worked |
| Desk killed after paying the worker, before collecting | Recovered, 2 of 2 |
| Firm offline while the worker is paid | Worker paid. Desk collected after the firm came back |
| LSP killed while the pay waited for the phone | Paid 8.4 s after the phone came on |
| Phone off for 10 minutes | Paid 12.6 s after the phone came on |

## Whole shifts through the real backend

Run Monday night with `server/test/e2e.mjs`: $1 blocks of 12 seconds. The firm's and worker's balances were compared to the cent. The firm's side includes the 3% fee.

| Case | Firm | Worker |
|---|---|---|
| Full shift of three blocks | -$3.09 | +$3.00 |
| Late cancel | -$1.03 | +$1.00 |
| Early cancel | $0 | $0 |
| Cancel while the pay is being set aside | $0 | $0 |
| Nobody clocks in | $0 | $0 |
| Firm ends the shift early in block one | -$1.03 | +$1.00 |
| Phone off, and our backend killed while the pay waits | -$2.06 | +$2.00 |

## What we learned
- Our nodes do not reconnect by themselves after a crash, because they use private addresses. `ops/links.py` does it. The first desk-crash claim could not complete until they were reconnected.
- A worker with $100 of receiving room can earn $100 in total before the wallet needs more room. The engine must watch this and add room.
- Routing one $24 payment through the LSP cost $0.12, not the $0.07 we had assumed. The 3% fee on $24 is $0.72, so $0.60 is left.
- While the firm is offline the desk cannot finish collecting. It collects when the firm returns, and there is a time limit for that.

## Not tested yet
- A real phone in a browser over a mobile network.
- The 12-hour window. Ten minutes is the longest we have waited.
- Many workers at once, and the time rule close to its limit.
