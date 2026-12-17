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

## Real phone, second try

After the fixes, the phone ran two one-minute shifts on 5G. Each time the page was closed while block one was paid out. The pay waited 151 seconds and 96 seconds for the phone, then arrived.

## Running it like a service (Monday night)

- Everything Hourfast runs now has its own locked-down account. It cannot read the server's other projects, keys or web certificates, and cannot change its own code or web pages. All seven shift tests passed again under it.
- Every part restarts by itself, also after a reboot.
- `POST /api/demo/break` kills the desk node or the backend for real. The desk came back in about 5 seconds and the link keeper reconnected it.
- Payments only go from firm to worker, so test dollars pile up at the LSP. A refill sends them back round to the firm every minute. It stands in for a firm's bank top-up, and is listed as mocked.
- Cash out: a worker sent $20 back in 23 seconds, the first payment made *by* a hosted wallet, and gained $20 of room.
- A wallet keeps the settings it was created with. An early version broke an existing wallet when we changed a setting.

## The firm's record on CKB

First published 15 December with 9 closed shifts and 4 late cancels: transaction 0x14f5fea436d9ce1f67ea47104972c17a518c6884d82d1cfeef9a50c0f3a53ec8 on CKB testnet. An independent check rebuilt the log and matched the cell. Dropping the late cancels from the log, or renaming one as finished, was caught both times.

## Long test with random failures, first run (15 December)

20 random shifts (full, late cancel, early cancel, no-show, ended early) while the test randomly killed the desk, the backend and the worker's phone.

- **Money was never paid twice or to the wrong side.**
- **One real bug, now fixed.** Right after the desk was killed, its first payment of trip pay failed because its links were not back yet. The backend marked it for review. The worker's wallet then saw an open invoice it thought was no longer needed and cancelled it, so that $1 could not be paid. Now: a failed payment is retried safely, because nothing reached the worker, and the wallet only clears an invoice whose block went back or was already paid. That one test payment stays marked for review on the proof page, and the firm's $1.03 was returned.
- The rest of the failures were the test's own measuring: the refill topped up the firm during checks, and the wallet's balance was read while its channel was busy after a restart. Both fixed in the test.
- The firm's record on CKB stopped updating once, because of how the CKB library picks coins. Fixed. It now holds 29 shifts.

## Long test, second run after the fixes

20 random shifts in 28 minutes: 8 full, 3 ended early, 5 late cancels, 3 early cancels, 1 no-show. The test killed the desk 6 times, the backend 5 times and the worker's phone mid-shift 7 times. **All 20 passed to the cent**, nothing went to review, and the firm's record on CKB updated after every few shifts (49 shifts by the end).

## Evidence anyone can check against our pinned key

`GET /api/evidence` exports every closed shift as a signed receipt. Each paid block carries the secret the worker's phone revealed when it took the pay, and sha256 of that secret equals the block's hash. Only the phone could make that true, so it proves payment without trusting us. `node ops/verify-evidence.mjs` checks every signature, every payment proof, and the firm's record cell read straight from CKB.

On 15 December: 49 receipts signed correctly, 53 paid blocks proven ($59.00), and the firm's record on CKB matched. Changing an amount, or swapping in a fake secret, was caught. A copy is saved in docs/evidence/.

## Judge page and phone lock (15 December)

- **Judge page** (/judge.html): one screen plays the firm and the worker on live testnet. Run in Chrome: a shift paid while the phone was switched off for 45 seconds, a late cancel that paid the trip money, both receipts checked in the browser (signature valid, each payment proven by the phone's secret), the firm's record checked on CKB, and the desk killed from the page.
- **Phone lock:** with createWallet({ passkey: true }) the wallet is unlocked by the phone's fingerprint, face or PIN, using WebAuthn PRF, instead of a password stored beside the keys. Tested with Chrome's simulated phone authenticator: the wallet opened and reopened with the lock, and stayed locked when the fingerprint was refused. Not yet tried on a real phone. Phones without support fall back to the older device password.

## Load and abuse (15 December)

- Two workers ran shifts at the same time while 30 simulated judges read the site for 6 minutes. 8 of 8 shifts were paid correctly, checked against signed receipts. The 30 readers made 16,067 web requests (not payments): median 4 ms, 95% under 72 ms, slowest 948 ms, no errors.
- One address sending 80 requests at once: 49 answered and 31 were refused by the web server's per-visitor limit, as intended.
- Posting more than 10 shifts an hour from one address is refused. The demo firm keeps at most $80 set aside at once. Shifts nobody sets aside close after 30 minutes. Pay a worker never collects goes back to the firm after 12 hours, or 10 minutes on demo shifts.
- A watch checks every 2 minutes and messages the owner on Telegram when a part stops, the firm or desk runs low, a payment needs review, or test dollars for new wallets run low.

## Independent review (15 December)

We asked five independent AI reviewers to attack the entry. One could read the code. Confirmed problems and what we did:

| Finding | Fix |
|---|---|
| A firm could set the pay aside, let the worker travel, then withhold the door code. The worker got nothing and was recorded as a no-show | "I'm at the door" button. If the shift has not started 15 minutes later (60 s on demo shifts), it counts as a late cancel and trip pay is paid |
| Cancelling inside the cut-off before setting the pay aside was recorded as "cancelled in time" | It is now a late cancel on the firm's record, with nothing owed because nothing was locked |
| Real shifts could never be funded: pay could only be set aside 6 hours ahead, but unfunded shifts closed 30 minutes after posting | Pay can be set aside up to 18 hours ahead, which still fits the time rule. Unfunded real shifts close at their start time |
| Nothing checked that a new wallet ($30 of room) could receive a bigger shift | The wallet checks its room before accepting |
| The evidence checker trusted the key inside the evidence file: a forged file with 1,000 fake payments passed | The key is pinned in the repository. A forged file now fails |
| The firm record on CKB could be rewritten by whoever runs the backend, and the check would not notice | The checker rebuilds the firm's log from the receipts and walks every earlier version of the cell on CKB. All 32 versions so far are a prefix of today's log |
| The public summary did not account for every late cancel | It now splits them: 22 late cancels = 19 trip pay paid + 2 not collected by the worker (our own fake-worker abuse test) + 1 marked for review |
| The judge page made judges wait two minutes before accepting | Accepting and setting the pay aside no longer wait for the wallet |
| Some claims went too far | Reworded: the UK start date is not confirmed, the US rules cover large employers, the 44% is within the insecure-work group, and "keys never leave" became "the keys that can move your money stay on the phone" |

## Firm record history

On 15 December our own test runs started a second copy of the backend that shared the live service's firm-record settings. It wrote 12 updates built from test data into the public record cell (Type ID args 0x739037d454e0da00...). Our evidence checker flagged them: 36 of 48 versions lined up with the real log and 12 did not. We cannot edit CKB, so we left that cell as it is. The live record continues in a new cell (Type ID args 0x687c783dd4bf05d9..., first published in transaction 0x7166520d4219e37d5672868beadaaf06b6c4d1fc555420d00ee8d12d10e9ac4b with 80 shifts), and only the live service can now write the record. We count this as the checker doing its job: a record that had been rewritten was caught.

## Rolling lock and new cases (15 December)

| Case | Firm | Worker |
|---|---|---|
| Worker at the door, kept out | -$1.03 | +$1.00 trip pay |
| Firm cancels late before setting pay aside | $0 | $0, recorded against the firm |
| Rolling lock: $2 locked at the start instead of $7, then a full three-block shift | -$6.18 | +$6.00 |
| Rolling lock, late cancel | -$1.03 | +$1.00 |

Payments to our oldest test wallet slowed from 2 to 10 seconds to about 35 seconds after more than 100 payments, which matches Fiber issue #1834 (hosted signing slows as a channel's history grows). Judges get fresh wallets. A measured curve is still to do.

## Outside Fiber nodes (15 December)

Our hub node T joined the public testnet network. Its map showed 73 nodes: 27 on 0.11 like ours and 37 on 0.10.1, including both bootnodes.

| Outside node | Version | Result |
|---|---|---|
| fibernuts-susd | 0.11.0-rc2 | 500 CKB channel ready; 1 CKB payment in 1.17 s (hash 0x566448d3...3731) |
| 03a5d9005650... (accepts SUSD from $1) | 0.11.0-rc2 | $2 SUSD channel ready in 120 s; $0.01 SUSD payment in 1.26 s (hash 0xd93ac8d0...49ab) |
| fiber-testnet-bootnode-sgp | 0.10.1 | Open request dropped by the node |
| susd-pudge-hub | 0.11.0-rc2 | Did not answer the open request in 4 minutes; we cancelled it |
| fibernuts-susd, SUSD | 0.11.0-rc2 | Did not accept; it has no SUSD auto-accept amount |

So Hourfast's hub can pay any 0.11 node it has a channel with, in SUSD. Older 0.10 nodes cannot open channels with it.

## Lost phone (15 December)

Payment secrets now come from a recovery code (160 bits, 8 groups of 4), not from random numbers. The wallet keeps a sealed list of its shifts on our server, under a name made from the code. Only the code opens it.

| Step | Result |
|---|---|
| Phone A accepts a 2-block shift, backs up | Saved at 6 s |
| Block 1 paid to phone A, then phone A is killed | 67 s; block 2 still unpaid |
| Phone B types A's code | Shift found and secrets rebuilt at 69 s |
| Block 2 | Paid to phone B, +$2.00, both blocks CLAIMED at 172 s |
| What our server holds | A 149-character sealed box; the code is not in it |

Not covered: money already received in phone A's channel. The SDK can export the whole wallet (exportBackup), but the export was 2.2 MB for a newer test wallet and 13 MB for one with 100+ payments, because it carries the full channel history. That is the same growth behind issue #1834. Test: `server/test/recover.mjs`.

## Proof of income (15 December)

A worker sends a link (`/income.html?w=<their CKB lock>`). The reader's browser checks five things: the record cell is locked by the worker's key, our signature on it is valid against the key pinned in the page, the shift list hashes to the head in the cell, every paid block's secret hashes to its payment hash, and, if asked, the person showing it signed the reader's word with the worker's key.

| Test on the live site, worker ben | Result |
|---|---|
| Real record | $4.00 proven: $2.00 for 2 blocks of work, $2.00 trip pay for 2 late cancels |
| Right key signs the reader's word | Yes |
| Wrong word, or another worker's key | Refused, both |
| Server inflates a shift in the list | Caught: history does not match the record |
| Server drops a shift | Caught |
| Server fakes a secret or edits an amount in a receipt | Caught: receipt signature invalid |
| Server swaps in a different signing key | Caught: not the pinned key |

Limit: Hourfast and the worker together could invent shifts, because we sign the receipts. The proof stops anyone else from faking or editing income, not collusion with us.

## Firm pays from its own Fiber wallet (15 December)

`set-aside` with `payWith: "own"` gives the firm the desk's hold invoices to pay from any Fiber node it runs. Our demo firm node is not used. Node T stood in for the firm's wallet.

| Case | Result |
|---|---|
| Full 2-block shift | The firm's wallet paid both block holds (Success); the trip hold came back (Failed at the payer); worker +$4.00 |
| Firm pays one of three holds, then cancels | That hold came back; nothing else was paid; shift closed with every item returned |

The time rule now reads each hold's real expiry from the desk's channel instead of assuming 63 hours. An outside wallet picks its own time limit, so a hold that would end too soon is sent back at once. For our own firm node the real expiry read 63.0 hours, the same as the old assumption. An own-wallet firm must set pay aside within 12 hours of the start (59 h minimum on the hold, minus an 8 h shift, minus the 36 h 21 m the desk keeps). Test: `server/test/own-wallet.mjs`.

**Regression after this change (worker ada): 11 of 11 exact by the firm node's own payment records** (618, 103, 0, 0, 0, 206, 412, 103, 0, 618, 103 cents). Two cases first read wrong by balance, because other settlements and the refill loop moved the firm's balance during the check. The suite now judges by payment records and pauses the refill loop.

## Hardening (15 December)

- **Rate limits survive a restart.** Post, backup and "stop a service" limits are kept in the database. Tested on a copy of the live data: the 11th post from one address got 429, still 429 after a restart, while another address got 200.
- **Settling a payment stuck in review.** `ops/review.mjs` lists them and settles one, through a route that answers only on the server itself and only with the operator token (both checked: an outside address and a missing token were refused). It acts only on what the nodes' records show. Tested on the one item in review (sh_198bb733, trip pay): hold Cancelled, payment to the worker Failed, firm payment Failed, so it can be marked returned. The live item is left as it is.
- **Published history cannot change.** Each closed shift's line in the firm and worker records is now frozen when it closes. After settling the review item on the copy, the firm record was identical (88 shifts, same hash). `verify-evidence` on the live site after this change: all checks passed, 9 of 9 record versions match.
- **Dependency warning removed.** The vulnerable `ws` copy inside `ethers` is replaced by our `ws` 8.23.2. Left: 4 low warnings from `elliptic`, which has no fixed version.
- **Credential timeouts under load.** With the host busy, the hub once answered a wallet with "credential rejected". The wallet now restarts its client by itself when that happens, and the test phone retries. Not forced in a test yet: UNCONFIRMED that the browser restart recovers mid-shift.

## After the judge simulation (15 December)

- **The set-aside window is now 12 hours, not 18.** The hold lasts 63 hours and the desk pays only while 36 h 21 m remain. At 18 hours before an 8-hour shift, the desk had only 39 minutes after the last block to pay it before the money went back. At 12 hours it has 6 h 39 m.
- **Receipts now carry `startedAt`,** the real clock-in time. Demo shifts start when the worker enters the door code, often before the planned `startsAt`, so 20 of 37 finished shifts looked as if they closed before they started.
- **The one item in review was settled** with `ops/review.mjs` as returned: the desk's hold was cancelled and the firm's payment had failed, so the firm already had the money; the worker was not paid. `verify-evidence` afterwards: 91 of 91 receipts, 12 of 12 record versions match.
- **Counted plainly:** 86 payments proven are 65 shift blocks and 21 trip payments. Of 25 late cancels, 21 paid the trip, 3 were not collected because the test phone never came back in time, and 1 is the settled item.

## New address and the login timeouts (15 December)

- **The site now answers at https://hourfast.tech** (HTTPS, `www` redirects to it). The old address stays as a backup for wallets made there. A full shift on the new address: $4 paid, no errors.
- **Why wallets were sometimes "rejected": our own setting.** The hub T ran at the lowest CPU priority (nice 15, CPU weight 10), chosen to stay out of the way of other work on the server. Its check of each wallet's login runs under a short time limit inside fnn, so when the server was busy the check overran and came back as "credential rejected". T now runs at normal priority, still capped at half a CPU core. With the server at a load average near 8, a full shift on the new address then went through with no rejections.
- **The wallet now keeps trying** if it is still rejected, shows "Reconnecting" instead of the error, and stops trying if the worker switched it off on purpose.

## The phone window, corrected (15 December)

A timing test showed that the phone prepares a payment only for the block that is running (the wallet can hold one open invoice at a time). So if the phone goes off before the last block starts, that block's payment can only be prepared when the phone returns. The desk then still needs 36 h 21 m on the firm's 63-hour hold. With pay set aside 12 hours ahead of an 8-hour shift, the phone had to return within 6 h 39 m, not the 12 hours we promise. Pay can now be set aside at most **6 hours** before the start (6 + 8 + 12 hours + 36 h 21 m fits inside 63 hours), and a firm's own wallet is refused if its hold cannot cover the same.

## Speed (15 December)

`server/test/speed.mjs`: two-block demo shifts with the worker's phone online the whole time, times taken from the engine's own event log. Two test wallets: one new, one that has taken over 100 payments.

| Step | New wallet (12 blocks) | Wallet with 100+ payments, 3.2 MB (12 blocks) |
|---|---|---|
| Firm sets pay aside (all holds received) | median 1.4 s, worst 1.7 s | median 1.7 s, worst 2.6 s |
| Desk sends pay, worker's wallet has it | median 9.5 s, worst 17 s | median 30 s, worst 44 s |
| Block ends, worker's wallet has it | median 10.5 s, worst 19 s | median 71 s, worst 87 s |
| Worker paid, desk collects from the firm | median 1.0 s | median 1.0 s |

On the new wallet the time per payment grew from 6.9 s to about 10 s within its first 12 payments (6.9, 7.0, 7.8, 7.8, 9.0, 10.4, 10.0, 9.4, 17.0, 9.9, 11.1, 9.5). This is Fiber issue #1834: hosted signing slows as a channel's history grows. On the older wallet the second block also waits for the first block's invoice to clear, because a hosted wallet can have only one open invoice.

**Why we are slower than entries that settle in milliseconds:** their worker or seller runs a node, or the platform holds the keys. Ours keeps the keys on the worker's phone and signs through the hosted LSP, which takes several round trips per payment. That is the price of a wallet the worker owns and of pay that waits while the phone is off. Seconds are fine for shift pay; the growth with history is what matters, and it is upstream's to fix.

## Test phones for judges and the watchtower (16 December)

- **Two test phones** (`judge1`, `judge2`): real hosted-LSP wallets run by our server, lent to a judge for a fresh demo shift. Borrowing on the live site: accepted in 3 s; the first block paid 49 s after the start with 30-second blocks; the full two-block shift settled in 83 s. On the judge page in a browser, the first block was paid 69 s after pressing the button; on /break (60-second blocks), 94 s. A phone cashes itself out when its room falls below $10, and is free again when its shift ends. At most 6 borrows per hour per address.
- **The hub's built-in watchtower watches every worker's channel.** For a test wallet's channel, `get_watchtower_signing_status` returns `NoSignatureRequired`; for a made-up channel it returns "watched channel not found". If the hub must settle on chain while the phone is off, it waits for the phone's signature; our wallet does not answer that request yet.

## Rosters (16 December)

A 3-worker roster on the live site: two slots taken by our test phones, the third left open. One "set aside" call set aside both accepted shifts; one "cancel" call cancelled all three late. Both workers got their $1 trip pay; the open slot cost nothing; a wrong firm key was refused (403). A first run found a test phone stuck holding a payment for 8 minutes after a login timeout; test phones now work in fresh 90-second rounds, and the rerun paid both in time.

## What we learned
- Our nodes do not reconnect by themselves after a crash, because they use private addresses. `ops/links.py` does it. The first desk-crash claim could not complete until they were reconnected.
- A worker with $100 of receiving room can earn $100 in total before the wallet needs more room. The engine must watch this and add room.
- Routing one $24 payment through the LSP cost $0.12, not the $0.07 we had assumed. The 3% fee on $24 is $0.72, so $0.60 is left.
- While the firm is offline the desk cannot finish collecting. It collects when the firm returns, and there is a time limit for that.

## Not tested yet
- The 12-hour window. Ten minutes is the longest we have waited.
- Many workers at once, and the time rule close to its limit.

## Long shifts and automatic set-aside (16 December)

- **Eight blocks.** A shift can now have up to 8 blocks, at most 8 hours in all (for example 4 blocks of 120 minutes), so a normal working day fits. Live test sh_71acabfc: 8 blocks of $1 with our test phone, all 8 paid and collected, $8.00, shift DONE.
- **Automatic set-aside.** A firm can tick "set the pay aside for me" when it posts, or later. The server sets it aside by itself as soon as the 6-hour window opens, so a busy firm cannot forget, and the worker's screen says when it will happen. Live test sh_540fe56a: posted with the option on, accepted by our test phone, set aside with no firm action.

## Always-on test phones (16 December, evening)

The test phones used to start a new process for every borrow, and each new process needed 15 to 45 s before its channel could receive. They now run all the time (`worker.mjs <phone> serve`), so a judge borrows a phone that is already connected. Two fresh wallets (`judge3`, `judge4`) replaced `judge1` and `judge2`, which had slowed down after about 30 payments each (they stay as spares).

| | Owed to paid, late cancel |
|---|---|
| Before (90 s rounds) | 43 to 70 s |
| 5-minute rounds | 20 to 24 s |
| Always on, fresh wallets | 6.6, 7.5, 8.3, 8.3, 10.3, 10.3, 11.0 s |

A worked 2-block shift: blocks paid 10.0 s and 12.3 s after they ended. If the hub refuses a phone's login (it happens under load), the phone restarts itself at once and picks up the same shift; one such case was caught and fixed during these tests.

## Answering "I'm at the door" (16 December)

Live test: a worker said they were at the door; the firm pressed "Nobody is at the door"; the shift closed as DISPUTED and all $2 + $1 went back to the firm. Disputing was refused before the worker said they had arrived, and without the firm's key. A disputed shift counts as neither a late cancel nor a no-show, but its line in the firm's public log says DISPUTED. The evidence check passed afterwards (161 of 161 receipts, firm record on CKB matching). Open shifts are no longer listed on /api/proof, so nobody can find one to take it first.

## Safari engine (16 December)

WebKit (the engine inside Safari), Playwright 1.59.1, emulating an iPhone 15 screen, in Microsoft's Playwright container. The home page, post-a-shift and /break render with nothing off the screen. On the judge page the browser made its own worker wallet (not our test phone), accepted a shift, the firm set the pay aside and cancelled late, and the $1.00 trip pay arrived in that wallet; the receipt's Ed25519 signature and the payment secret were checked in the browser, with no script errors. The pay took 118 s because the wallet was still finishing its first-time setup; it waited and then landed, as designed. A real iPhone has not been tried yet.

## Can a firm pay from a phone wallet? (16 December, tested)

We tried a firm paying the desk's hold from a hosted-LSP phone wallet (fiber-lsp-sdk 0.1.1), the same kind of wallet workers use, on a spare test phone:

- **The hold itself works.** The phone wallet paid a $1 hold invoice; the desk saw it as Received while the phone was off.
- **Only one at a time.** While that payment was held, the wallet would not start a second one (the SDK allows one open payment per wallet). A shift needs a hold for each block plus trip pay.
- **A cancelled hold broke the wallet.** The desk cancelled the hold while the phone was off. When the phone came back, its signer refused the channel update: "TLC removed without a locally authorized resolution". That wallet can no longer use its channel. Returning unused pay to the firm is a cancel, so this is the common path, not an edge case.

So firms keep two ways to pay: our payroll node (in real use, funded by the firm's bank transfer to a licensed payroll partner, so the firm needs no crypto) or their own Fiber node. Workers keep their own phone wallet. Both SDK findings are worth raising upstream.

## First outside test (16 December, evening)

A firm and a worker on their own phones in Nigeria ran a 4-part demo shift ("Emergency Leak Repair", $8 + $1 trip pay). The firm posted with a job description and contact, the worker accepted in their browser with no sign-up, the pay locked in by itself, and the worker clocked in with the door code. Parts 1 to 3 ($6.00) reached the worker's own phone wallet; part 4 ($2.00) went back to the firm.

What went wrong, and what changed:
- **The worker's wallet took about 6 minutes to open.** Our hub kept its spare CKB in one cell, so it funded new worker channels one at a time, and an automated test had just opened about 10 wallets. The hub now has its CKB in 9 separate cells, so several workers can open wallets at once.
- **Part 4 was returned.** A phone prepares one payment at a time; part 3 waited while the phone was closed, and part 4 passed the 10-minute demo window. Demo shifts now wait 30 minutes for the phone (real shifts: 12 hours, unchanged).
- **Screens:** the firm's headline kept naming the first part after the work time was over, and the worker's line said "Paid at 11:28" before the pay could arrive. Both now say what is happening. The worker screen now says the pay goes to a wallet made on their phone that only their phone can spend, and shows its total as it grows.

## Second and third outside runs (16 to 17 December, night)

Three more problems found by real use, all fixed the same night:

- **The hub filled up.** Fiber's hosted LSP keeps a runtime for every wallet that has connected, up to 64, and a phone that closes without saying goodbye keeps its slot. It reached 64 of 64, so new wallets stalled. We freed 38 slots held by abandoned or day-old wallets, and the server now does this every 5 minutes once 40 are in use (`server/hubslots.mjs`). The hub refuses to free a wallet with pay on its way, and any request from a wallet restarts it, so this is safe.
- **The engine gave up on a closed browser.** A payment to an unreachable phone fails with a routing error; the engine counted every one-second check as an attempt and sent the block to review after 30 seconds. It now counts only real retries, at most once a minute, for as long as the firm's hold allows. New engine test: a phone unreachable for an hour is still paid when it returns (17 of 17 pass).
- **The desk lost its link to the hub, and the hub force-closed their channel** (23:43 UTC), which stopped every payout for 13 minutes. We opened a new desk-to-hub channel (150 + 100 test dollars) and the stuck pay landed within a minute. The server now checks every minute that the desk is connected to the hub and the firm node, and reconnects it if not. The closed channel's money returns to the desk on chain.

Also from these runs: a new worker's wallet now starts as soon as they open the shift link, not when they accept, and the worker screen says pay waits if the page is closed.

Checks that passed after the fixes: a shift with the browser closed mid-shift (paid when it reopened), a team of 2 (both paid), and a 1-hour shift with real times (paid 10 s after the hour). The worker in Nigeria was paid all 3 parts of a second shift ($7.50) and pressed Cash out.

## Outside users, 17 December (morning)

Real people on their own phones, no help from us during the shift:

| Shift | Firm | Worker | Result |
|---|---|---|---|
| sh_87e3beb4, sh_e4873380, sh_6d8fc23b | Metro Logistics (van unloading) | B0s | All 3 parts paid each time ($6.90, $6.90, $7.50) |
| sh_59b6c74d | Metro Logistics | Ben, a new worker | All 3 parts paid ($6.00); his wallet opened about 3.5 minutes after he opened the link |
| sh_305b8628 | Midwest Logistics Hub, a US warehouse hirer from our interviews | Joe | All 3 parts paid ($24.00): locked in 6 s after accepting, every part paid |

What they surfaced, and what changed the same morning:
- **A frozen tab held the wallet.** Fiber's wallet SDK lets one tab use a wallet at a time, and a phone can freeze a background tab while it holds it; a new tab then waited for ever on "Opening your wallet". A new tab now takes the wallet over and older tabs say so, and a wallet that takes over 20 s to open says another tab may hold it.
- **A quick-test no-show after one minute.** The hirer's first try (sh_daee60e6) set the start to the minute it was posted; the worker accepted, the pay locked in, and one minute later, before he could get the door code, the shift was a no-show and the pay went back. Quick tests now give the worker 5 minutes after the start or lock-in to clock in (real shifts: one part, unchanged). New engine test, 18 of 18 pass.
