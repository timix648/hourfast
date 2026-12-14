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

## What we learned
- Our nodes do not reconnect by themselves after a crash, because they use private addresses. `ops/links.py` does it. The first desk-crash claim could not complete until they were reconnected.
- A worker with $100 of receiving room can earn $100 in total before the wallet needs more room. The engine must watch this and add room.
- Routing one $24 payment through the LSP cost $0.12, not the $0.07 we had assumed. The 3% fee on $24 is $0.72, so $0.60 is left.
- While the firm is offline the desk cannot finish collecting. It collects when the firm returns, and there is a time limit for that.

## Not tested yet
- A real phone in a browser over a mobile network.
- The 12-hour window. Ten minutes is the longest we have waited.
- Many workers at once, and the time rule close to its limit.
