# Hourfast

[![CI](https://github.com/timix648/hourfast/actions/workflows/ci.yml/badge.svg)](https://github.com/timix648/hourfast/actions/workflows/ci.yml)

**Casual workers see their shift pay locked in before they leave home. If the firm cancels late, they still get paid for the trip.**

Built on [Fiber](https://www.fiber.world/), CKB's payment channel network, for the "Show Me the Use Case" hackathon. Everything here runs on testnet with test dollars (SUSD) that have no value.

![Try to break it during a real shift: the firm's controls and where the money is on the left, the worker's own screen, live, in a phone on the right.](docs/images/break-live.png)

*Above: a real shift on testnet with our test phone as the worker. The pay was locked in 1.6 s after the firm pressed, and each part reached the phone 17 to 18 s after it ended.*

| | Paid after the shift | Agency or escrow company | **Hourfast** |
|---|---|---|---|
| Before the worker travels | A promise | The company says it has the money | **The pay is locked on Fiber, and the worker's phone shows it** |
| Late cancel | Usually nothing | A claim to chase | **Trip pay is sent by itself** |
| Who can take the pay | The firm, until it pays | The company | **Nobody can spend it early. It goes back to the firm only if the shift is cancelled (late cancels pay the trip), nobody clocks in, or the pay is not collected within 12 hours** |
| Worker's wallet | A bank account | The company's ledger | **A Fiber wallet on their own phone. Pay waits while the phone is off and lands when it is back** |
| Proof afterwards | A payslip, if any | The company's word | **Signed receipts and a record on CKB that a landlord can check** |

## The evidence, in numbers

| | |
|---|---|
| Shifts run on the live site (testnet, real Fiber payments) | **202** checked on 17 Dec (the live count at [/proof](https://hourfast.tech/proof) keeps growing), failures included |
| Payments proven by the worker's own secret | **163** on 17 Dec (112 shift blocks, 51 trip payments), $220.50; [check them yourself](#try-it-2-minutes-with-our-test-phone-5-with-your-own) with `node ops/verify-evidence.mjs` |
| Scenario tests on testnet | **11 of 11** exact to the cent by the firm's own payment records, plus lost phone, firm paying from its own wallet, and speed runs |
| Failure test | **20 of 20** random shifts correct while we killed the payment desk 6 times, the backend 5 times and the phone 7 times |
| Speed (new wallet) | pay locked in within **1.4 s**, a finished part reaches the worker in **10.5 s**, the desk collects in **1 s** |
| Real outside users | **A US warehouse hirer from our interviews** ran a shift with his worker on their own phones: all 3 parts ($24.00) paid. "Knowing the pay is locked in upfront cuts out no-shows and gives both sides peace of mind." (Marcus, the hirer, USA) Workers in Nigeria were paid in full on 6 more shifts. What they found was fixed the same day ([details](docs/PAYMENT-TEST.md#outside-users-17-december-morning)) |
| Interviews | **12 in 3 countries** (Nigeria, UK, US): 7 workers, every one cancelled late at least once and paid nothing; 5 hirers, 3 agreed to a test-money trial (one in writing) |
| Outside Fiber | paid a public 0.11 node we do not run; our SDK change is offered upstream as [pull request #2](https://github.com/joii2020/fiber-lsp-sdk-ts/pull/2), passing the SDK's own 67 tests |
| Automated checks on every push | 18 tests of the engine's money rules against stand-in nodes (late cancel, kept out, no-show, end early, phone off, 12-hour window, time rule, rolling lock, no double pay), plus unit tests, wallet bundle, screens build, mock backend ([CI](https://github.com/timix648/hourfast/actions/workflows/ci.yml)) |

## Try it (2 minutes with our test phone, 5 with your own)

A new wallet takes about two minutes to open the first time; everything after that takes seconds. **No second phone, or short on time?** Press **Use our test phone** (on /break): one of our two test phones, a real Fiber wallet that we run, accepts the shift in seconds and takes its pay like a worker's phone would. In our test the first block was paid 69 seconds after borrowing it, including setting the pay aside and a 30-second block.

**On two screens, as a firm and a worker would use it:** open **https://hourfast.tech/break**, press **Start a test shift**, then **Use our test phone** or accept as the worker yourself. On a computer the worker's own screen shows live in a phone beside the firm controls; on a phone, open the worker link on a second phone or tab. The page walks you through a late cancel, a phone switched off, a worker kept out at the door, losing the phone, paying from your own Fiber wallet, and stopping our services.

The same site also answers at **https://hourfast.144-91-116-230.sslip.io** as a backup, in case a network blocks the main address.

When the shift ends, press **Check the receipt yourself**: the page checks our signature and the secret the phone revealed for each payment, in your browser.

A firm posts real shifts at `/firm/new`, and `/proof` lists every run, failures included.

Check our numbers without trusting us, from a fresh clone:

```sh
git clone https://github.com/timix648/hourfast.git && cd hourfast
node ops/verify-evidence.mjs          # Node 20 or newer, no install needed
```

It should end like this (our run on 17 December; the counts grow with every test):

```text
receipts signed by our pinned key: 202 of 202
payments (shift blocks and trip pay) with a secret matching their hash: 163, worth $220.50
firm record on CKB: 202 shifts, 60 cancelled late, rebuilt from the receipts and matching
record history on CKB: 93 of 93 versions are a prefix of today's log
ALL CHECKS PASSED
```

Any line that does not match prints what differs and the script exits with an error.

## The problem

Someone travels an hour to a one-off shift and it is cancelled on the way. In the UK, a government study of 2,381 people in insecure work found that **44% of the hospitality workers among them** had shifts cancelled with a week's notice or less, and **59% of insecure workers usually get nothing** when it happens, rising to 71% on zero-hours contracts ([Ipsos for the UK government, May 2026](https://assets.publishing.service.gov.uk/media/6a7af526bbafcd1db3b6e3d1/experiences-of-workers-in-insecure-work-research-paper.pdf), pages 6 and 9). In the US, **15% of service workers** had a whole shift cancelled in the past month ([Harvard Shift Project, July 2026](https://shift.hks.harvard.edu/wp-content/uploads/2026/07/fww_factsheet_report_final.pdf), page 2).

Most cancellations are not a week ahead but days or hours: **60% of those whose shifts were cancelled got two days' notice or less** (same report, page 6). Governments are starting to require pay for late cancellations. The UK's Employment Rights Act creates the right, though the amounts, notice period and start date are still to be set in regulations. Some large employers in Oregon, Seattle and Chicago must already pay, but those rules cover big firms, not the small ones we start with. Hourfast makes that payment happen by itself, and shows the worker the money is there before they travel.

Earned-wage apps pay you faster for work you have done. Hourfast shows the money is committed before you go.

## What it does

| Feature | What happens | How Fiber or CKB makes it work |
|---|---|---|
| Pay locked in before travel | The firm locks every block of pay, plus trip pay, before the shift | One hold invoice per block, in SUSD |
| Nobody can take the pay early | The desk holds the money but cannot spend it | Each hold is on a hash made by the worker's phone. Only the phone knows the secret |
| Pay waits while the phone is off | A finished block's pay waits for the phone and lands when it comes back | Hosted LSP keeps the worker's channel online; keys stay on the phone |
| Late cancel pays the trip | Trip pay goes to the worker, everything else back to the firm | Trip pay is its own hold |
| Firm ends the shift early | The current block is paid, later ones go back | Cancel the unused holds |
| Nobody turns up | Everything goes back to the firm | Cancel all holds |
| Worker starts with nothing | No coins, no seed phrase, nothing to buy | We sponsor 1 test dollar and channel reserves. The LSP adds $30 of receiving room |
| A firm record whose history can be checked | The worker sees the firm's history of late cancels, checked on CKB | One CKB cell, unique by Type ID, holds the hash of every closed shift. Every earlier version is on CKB, so rewriting the history shows |
| A work record the worker owns | Shifts worked, no-shows, late cancels suffered, which a worker can show any firm | A cell locked by the worker's own key, holding our signed statement of their history. Nobody can add to it without our signature. It proves pay received, not who the employer was, and a firm should check the date of the last update |
| Receipts that prove payment | Each paid block carries the secret the phone revealed when it took the pay | sha256(secret) equals the block's hash, which only the phone could make true |
| Phone lock | The wallet can be unlocked by the phone's fingerprint, face or PIN | WebAuthn PRF, so no password sits beside the keys |
| Cash out | Test money goes back to us, freeing receiving room | A payment from the worker's hosted wallet |
| Speed (new wallet, phone online) | Pay locked in within 1.4 s; a finished block reaches the worker's wallet in 10.5 s (median of 12); the desk collects from the firm in 1 s. A wallet with 100+ payments takes 71 s (Fiber issue #1834); [details](docs/PAYMENT-TEST.md#speed-15-december) |
| Lost phone | A new phone with the worker's recovery code still collects every block not yet paid | Payment secrets are derived from the code; our server keeps only a sealed list of shifts it cannot open |
| Proof of income | A landlord or lender opens a link and checks the worker's earnings in their own browser, and that the person in front of them holds the worker's key | The work record cell on CKB, our pinned signing key, the payment secrets, and a signed word the reader picks |
| Pay from your own Fiber wallet | A firm sets pay aside from any Fiber node it runs, not ours | The desk's hold invoices are paid over the public network; each hold's real expiry is read from the channel |
| Rosters for a team | An agency books 20 ushers with one post: one invite link per worker, pay locked in for everyone who accepted in one tap, one live view of the whole team | One shift per worker under the same firm key; each worker's pay is locked and paid on their own hashes |
| Works with the public network | Our hub opened a SUSD channel with an outside 0.11 node and paid it | Standard Fiber channels and payments |

## Results

All on CKB testnet with Fiber v0.11.0-rc2. Full records: [docs/PAYMENT-TEST.md](docs/PAYMENT-TEST.md).

| Test | Result |
|---|---|
| Real phone, Android on 5G, page closed mid-shift | Paid after the phone was away 151 s and 96 s |
| Phone off for 10 minutes | Paid 12.6 s after it came back |
| Desk killed after paying the worker, before collecting | Recovered and collected, 2 of 2 |
| Firm offline while the worker is paid | Worker paid; desk collected once the firm was back |
| LSP killed while pay waited for the phone | Paid 8.4 s after the phone came back |
| 20 random shifts while the desk was killed 6 times, the backend 5 times and the phone 7 times | 20 of 20 correct to the cent |
| Two workers at once while 30 simulated readers loaded the site | 8 of 8 shifts correct; 16,067 web requests (not payments), median 4 ms, 95% under 72 ms, no errors |
| Worker's own record | Published from the worker's own key (4 shifts); a firm's check confirmed our signature and the history |
| Evidence check (15 Dec, afternoon) | 88 of 88 receipts valid; 86 payments proven by the phone's own secret (65 shift blocks and 21 trip payments), $106.00; firm record matches CKB, 9 of 9 earlier versions line up |
| Outside Fiber nodes | Our hub opened a $2 SUSD channel with a public 0.11 node it does not run and paid it in 1.26 s. One 0.10.1 bootnode did not accept our open request; we did not find why, and other teams report 0.10.1 opening channels with 0.11 |
| Lost phone | Phone killed after block 1 was paid; a second phone typed the recovery code and collected block 2 (+$2.00). Our server stores only a 149-character sealed box |
| Proof of income | A landlord's browser checked a worker's $4.00 against CKB, and that the person showing it holds the worker's key; a lying server was caught 5 of 5 ways |
| Firm pays from its own Fiber wallet | Full shift paid from a separate node's own payments; a part-paid, cancelled shift gave every hold back |
| Late cancels on the live site | 59 counted on 17 Dec: 49 paid the trip; 5 were cancelled before any pay was locked in, so nothing was locked to pay out (they still count on the firm's record); 3 were not collected because the test phone never came back within the window (the pay went back to the firm, as designed); 1 is still open (a test phone thrown away mid-shift); 1 is from our first long test |
| Outside users, 17 Dec | A US warehouse hirer from our interviews ran a shift with his worker: all 3 parts ($24.00) paid. Workers B0s and Ben were paid in full on four more shifts. Two problems they surfaced were fixed that morning ([details](docs/PAYMENT-TEST.md#outside-users-17-december-morning)) |
| Outside testers, 16 to 17 Dec | A firm and a worker on their own phones in Nigeria ran two shifts: $6.00 and then $7.50 reached the worker's own phone wallet, and the worker cashed out. Three problems they surfaced were fixed that night: the hub's wallet slots filling up, the engine giving up on a closed browser, and the desk's channel being closed by the hub ([details](docs/PAYMENT-TEST.md#second-and-third-outside-runs-16-to-17-december-night)) |
| Tampering with the evidence | Changing an amount, faking a secret, hiding or renaming a late cancel: all caught |

**A finding we fixed.** The long failure test found that after the desk was killed, a payment could fail before its links were back, and the worker's wallet then cancelled the invoice it thought was no longer needed. Failed payments are now retried safely, and the wallet only clears an invoice whose pay was already made or went back. The second run passed 20 of 20.

![Try to break it after the shift: the receipt is checked in the browser, the signature is valid and both parts are proven paid by the phone's own secret.](docs/images/break-receipt.png)

## Late cancels, and who pays

- **When a cancel is late.** The firm picks a cut-off when it posts the shift: 2 hours before the start by default, anywhere from 0 to 24 hours. A cancel before the cut-off returns everything. A cancel after it sends the trip pay to the worker and returns the rest. A worker who arrives and is not let in also gets the trip pay.
- **Trip pay.** The firm chooses it, from $1 up to one block's pay. We suggest half a block. Workers in our interviews asked for more, about two hours' pay, so a firm can set it up to a full block.
- **Who pays us.** The firm pays a 3% fee on the pay it locks in, charged only on what is actually paid out. The worker pays nothing. On three $24 blocks that is $2.16; if the firm cancels late with $6 trip pay, it is $0.18.

  | On a $72 shift | Who keeps the money until it is paid | Cost to the firm |
  |---|---|---|
  | Staffing app | The app | 25% to 40% on top, as a US hirer we interviewed told us: $18 to $29 |
  | Hourfast | Nobody: a hold only the worker's phone can collect | 3% of what is paid out: $2.16 |
  | WhatsApp group, no app | The firm, until it decides to pay | Nothing, and nothing for the worker if it cancels |

  A staffing app also finds the workers; we do not. We are for firms that already have their own people.
- **Who we sell to first.** Staffing agencies and event caterers that book casual workers for one-off shifts. They lose workers who stop accepting their shifts after a wasted trip, and in the UK a new law creates a right to late-cancel pay, with the amount and start date still to be set.

## How it works

![The firm locks pay at the desk on a hash made by the worker's phone. When a block ends the desk pays the worker through the LSP on the same hash. The phone's secret then lets the desk collect from the firm.](docs/images/how-it-works.svg)

One block of pay, step by step:

1. The worker accepts. Their phone makes one secret per block, plus one for trip pay, and shares only the hashes.
2. The firm's node pays the desk a hold invoice on each hash (it expires about 63 h later: up to 6 h before the start, an 8 h shift, the 12 h phone-off window and the 36 h 21 m the desk keeps in hand add up to 62 h 21 m).
3. When a block ends, the desk pays the worker's own invoice on the same hash, through the LSP (limit 31 h 40 m). If the phone is off, the payment waits.
4. The phone signs, takes the pay, and so reveals the secret.
5. The desk uses that secret to settle the firm's hold. It never held a secret of its own, so it could not have taken the money early.

The desk only pays out while at least 36 h 21 m remain on the firm's hold, so it can always collect after paying. These numbers come from reading the Fiber source; see the build document.

## For judges

| What to check | How | Time |
|---|---|---|
| See it work | [/break](https://hourfast.tech/break) with our test phone, on a computer | About 3 minutes |
| Use the app on two phones | [/break](https://hourfast.tech/break), then open the worker link on a second phone | About 5 minutes |
| Check our numbers | `node ops/verify-evidence.mjs` from a fresh clone | 10 seconds |
| A saved copy of the evidence | [docs/evidence/](docs/evidence/) | |
| Every test and its result | [docs/PAYMENT-TEST.md](docs/PAYMENT-TEST.md) | |
| The firm's record on CKB | [An update on the testnet explorer](https://pudge.explorer.nervos.org/transaction/0x5aa97750a13bc21ad6403abdee7e54acab0783058e07e14a848049813a74d3fa) (16 Dec; each update is a new transaction, the latest is in [/api/evidence](https://hourfast.tech/api/evidence)) | |
| The payment engine | [server/engine.mjs](server/engine.mjs): the only code that moves money | |
| The worker's wallet | [wallet/](wallet/): runs in the phone's browser | |

**Real or mocked**

| Real | Mocked or limited |
|---|---|
| Holds, cancels and payments on Fiber testnet, in SUSD | All money is test money |
| Worker keys made and kept on the phone | We run the desk's and the LSP's nodes, and the firm's payroll node. In real use that node belongs to a licensed payroll partner and firms top it up by bank transfer, so they need no crypto. We tested a firm paying from a phone wallet instead: fiber-lsp-sdk 0.1.1 allows one held payment per wallet, and a cancelled hold broke the wallet's channel ([test](docs/PAYMENT-TEST.md)) |
| Pay reaching a phone that was off, on a real Android phone | Quick test plays each hour of a shift as one minute |
| Killing and restarting our own services | The firm's top-up from a bank is a refill between our nodes |
| The firm's record cell on CKB | The door code is weak proof that the worker arrived |
| Interviews: five people who hire, seven workers in three countries; three hirers agreed to a test-money trial | Tax, payslips, identity and wage law |

## Run it yourself

**Screens against the mock backend** (no Fiber needed):

```sh
node mock/server.mjs                  # http://localhost:4600, same routes as the real backend
BLOCK_SECONDS=5 node mock/server.mjs  # shorter blocks while designing
```

**The full system** needs three Fiber nodes on CKB testnet. What we run:

| Part | Where | Notes |
|---|---|---|
| Fiber v0.11.0-rc2 nodes T (LSP), D (desk), E (firm) | `ops/systemd/hourfast-{T,D,E}.service` | T runs with `lsp` enabled and a Biscuit key |
| Backend | `server/api.mjs` on port 4601 | Node 24 (fiber-lsp-sdk needs it) |
| Link keeper and refill | `ops/links.py` | Reconnects nodes after a restart |
| Web server | `ops/nginx-hourfast.conf` | Serves the site, `/api`, and the LSP's RPC and WebSocket |
| Watch | `ops/alert.py` | Telegram alert when something breaks |

Setup in order: `server/setup-network.mjs` writes the contract settings; `server/lsp-keys.mjs` makes the LSP's token key; fund each node from the [CKB faucet](https://faucet.nervos.org/) and the [SUSD faucet](https://susd.truthixify.dev/); open SUSD channels E to D and D to T; then `ops/deploy.sh`. `cd server && npm install` applies our one SDK change through `patch-sdk.mjs`.

**Tests**, run against your own nodes:

```sh
node server/test/e2e.mjs <worker>       # seven shift cases, balances to the cent
node server/test/soak.mjs <worker> 20   # random shifts while killing the desk, backend and phone
node server/test/load.mjs <w1> <w2>     # two workers at once plus 30 simulated readers
```

## API

The screens and the backend agree on these routes. The mock in `mock/server.mjs` answers the same way.

| Call | Does |
|---|---|
| `POST /api/shifts` | Post a shift: title, blocks (1 to 8, at most 8 hours), pay per block, trip pay, start time |
| `POST /api/shifts/:id/accept` | The worker accepts with one hash per block, plus one for trip pay |
| `POST /api/shifts/:id/set-aside` | The firm locks the pay |
| `POST /api/shifts/:id/clock-in` | The worker types the door code |
| `POST /api/shifts/:id/cancel` | Late or early, decided by the time left |
| `POST /api/shifts/:id/end-early` | Pay the current block, return the rest |
| `GET /api/shifts/:id/receipt` | Signed receipt with proof of each payment |
| `GET /api/firms/:id/record` | The firm's closed-shift log and its CKB cell |
| `GET /api/evidence` | Every receipt, for the checker |
| `POST /api/demo/break` | Really stop the desk or the backend |

## Repository

| Path | What is in it |
|---|---|
| `server/` | Backend, payment engine, firm record, receipts, onboarding |
| `wallet/` | The worker's wallet for the browser, the firm-record check, the phone lock |
| `web/` | The screens: home, post a shift, the firm's and the worker's shift, proof, try to break it |
| `mock/` | A mock backend with the same routes, for building screens |
| `ops/` | Deploy, services, web server settings, checker, watch |
| `docs/` | Build plan, test results, interviews, evidence, images |

## Problems we hit

| Problem | What we did |
|---|---|
| A phone on 5G dropped a 40-second request while we sent its test funds | The server answers at once and funds in the background; the wallet repeats failed requests |
| Changing a network setting locked an existing wallet out | Existing wallets keep the settings they were made with |
| Our nodes did not reconnect after a crash, because they use private addresses | `ops/links.py` reconnects them every few seconds |
| Payments only flow from firm to worker, so test dollars piled up at the LSP | A refill sends them back round, standing in for a firm's bank top-up |
| A worker's wallet can receive only as much room as the LSP gave it | Cash out frees room |
| A firm cancels late on a worker who never collects | Uncollected pay goes back after 12 hours, or 30 minutes on demo shifts |

## Limits

- The desk can stall: it cannot spend the pay, but if it stays down too long, the pay goes back to the firm and the worker is unpaid. It restarts by itself and carries on (20 of 20 shifts correct while we killed it 6 times). A firm can set pay aside at most 6 hours before the start. That keeps the full 12-hour phone window and the desk's safety margin inside the firm's 63-hour hold even for the last block of an 8-hour shift.
- The desk and a worker together could collect for work that was not done. The signed log is evidence, not prevention.
- If the phone stays off more than 12 hours after a block ends, that payment fails and goes back to the firm. We tested 10 minutes on our server and 151 seconds on a real phone.
- A lost phone: with the recovery code the worker still collects every block not yet paid (tested on testnet). Money already received in the old phone's channel is not recovered yet: the full wallet backup was 2.2 to 13 MB in our tests, too big to send after each payment.
- "I'm at the door" is the worker's word. Until the trip pay is owed, the firm can answer "Nobody is at the door": the trip pay goes back to the firm and the shift closes as disputed, in the public log of both sides. Nobody judges it; a firm or worker with many disputes shows it to everyone. Proof of where the worker stood (a check-in at the venue) comes before real money.
- A shift's link is its only key until someone accepts it, so open shifts are not listed on /proof; they appear once taken.
- On the test network a worker's wallet can receive $30 before it cashes out, so a shift is capped at $30 of wages and trip pay.
- Paying wages in a token is restricted in many places. Real use needs a licensed payroll partner.
- Twelve interviews so far, in Nigeria, the UK and the US ([docs/INTERVIEWS.md](docs/INTERVIEWS.md)). Workers: seven, in events, bar work, driving, loading, warehouses and plumbing; every one had a shift cancelled late and was paid nothing, and all would choose a firm that sets pay aside first. Hirers: five; a shop owner said no (cash flow), one said yes with conditions, and three said yes to a test-money pilot, one in writing. Two hirers changed from unsure to yes once they heard pay is held only from 6 hours before the start. That is a start, not proof of a market.

## What we learned about the Fiber tools

- **Hosted LSP made this possible.** Keys on the phone, and pay that waits while the phone is off, are the product.
- **The same-hash desk pattern** from the LSP's own tests (`lsp/tests/same_hash.rs`, in CKB) worked in SUSD on testnet.
- **We changed one line in fiber-lsp-sdk 0.1.1** so an invoice can use a secret the app already made. The signer's checks are untouched. See `server/patch-sdk.mjs`. We sent it upstream with a test as [pull request #2](https://github.com/joii2020/fiber-lsp-sdk-ts/pull/2): the SDK's own suite passes with it (67 tests, 0 failures).
- **The SDK allows one open payment or invoice per wallet**, and has no cancel method (we call the tenant RPC directly).
- **The hub's built-in watchtower watches every worker's channel.** We checked: the watchtower reports a status for a test wallet's channel and "watched channel not found" for a made-up one. If the hub has to settle a channel on chain while the phone is off, it pauses for the phone's signature (`submit_watchtower_signature`). The TypeScript SDK does not answer that request yet, and neither does our wallet; that is next.

## Roadmap

1. **January:** a pilot with 3 to 5 event and catering firms, measuring shifts filled, late cancels and how fast pay arrives.
2. **February to March:** a licensed payroll partner, wage-law checks, real money in and out, recovery of money already received, a security review of the desk.
3. **Mainnet**, once Fiber's hosted LSP is ready for it: a real dollar token, the desk run by the payroll partner, firms on their own nodes.
4. **Later 2027:** agencies and venues, workers' records usable across firms, late-cancel pay matched to each country's law.

## Team and credits

Samuel ([timix648](https://github.com/timix648)): payments, wallet and backend. da-b0s: screens, interviews and video.

Thanks to the Fiber team for Hosted LSP and fiber-lsp-sdk (joii2020), to truthixify for SUSD and its faucet, and to quake for the fiber-demo examples.

Test money only. Not for real funds.

## Licence

MIT. See [LICENSE](LICENSE).
