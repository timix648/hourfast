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

Run Monday night with `server/test/e2e.mjs`: $2 blocks of 12 seconds and $1 trip pay. The firm's and worker's balances were compared to the cent. The firm's side includes the 3% fee.

| Case | Firm | Worker |
|---|---|---|
| Full shift of three blocks | -$6.18 | +$6.00 |
| Late cancel, trip pay only | -$1.03 | +$1.00 |
| Early cancel | $0 | $0 |
| Cancel while the pay is being set aside | $0 | $0 |
| Nobody clocks in | $0 | $0 |
| Firm ends the shift early in block one | -$2.06 | +$2.00 |
| Phone killed during block one, and our backend killed while the pay waits | -$4.12 | +$4.00 |

## A browser as the phone

Chrome, sized as a Pixel 7, over the public web address. It ran on our server, so this is not yet a real phone on a mobile network.

- First-time wallet: 125 seconds (40 for test funds, 85 to open the channel).
- Browser closed during block one, reopened 15 seconds after the pay was sent: both blocks paid.
- Late cancel: trip pay arrived and the shift pay went back.

## First real phone, Android on 5G

- **First try failed.** The page loaded and the wallet registered, then the phone's network dropped a 40-second silent request while test funds were being sent. The funds did arrive.
- **Fix:** the server now answers at once and funds in the background, and the wallet repeats any request that fails. The download is about 42% smaller.
- **Checked since** in Chrome on a slowed connection that went offline for 5 seconds, several times, while joining: the wallet opened, the browser was closed mid-shift, and $2 arrived after reopening. A repeat on the real phone is next.

## What we learned
- Our nodes do not reconnect by themselves after a crash, because they use private addresses. `ops/links.py` does it. The first desk-crash claim could not complete until they were reconnected.
- A worker with $100 of receiving room can earn $100 in total before the wallet needs more room. The engine must watch this and add room.
- Routing one $24 payment through the LSP cost $0.12, not the $0.07 we had assumed. The 3% fee on $24 is $0.72, so $0.60 is left.
- While the firm is offline the desk cannot finish collecting. It collects when the firm returns, and there is a time limit for that.

## Not tested yet
- A real phone on a mobile network.
- The 12-hour window. Ten minutes is the longest we have waited.
- Many workers at once, and the time rule close to its limit.
