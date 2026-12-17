# Hourfast

[![CI](https://github.com/timix648/hourfast/actions/workflows/ci.yml/badge.svg)](https://github.com/timix648/hourfast/actions/workflows/ci.yml)

**Casual workers see their shift pay locked in before they leave home. If the firm cancels late, they still get paid for the trip.**

Built on [Fiber](https://www.fiber.world/), CKB's payment channel network, for the "Show Me the Use Case" hackathon. It runs on testnet with test dollars (SUSD).

**Demo video (2:50):** https://youtu.be/jkcZMqQ19es
**Live site:** https://hourfast.tech (backup address: https://hourfast.144-91-116-230.sslip.io)

![Try to break it during a real shift: the firm's controls and where the money is on the left, the worker's own screen, live, in a phone on the right.](docs/images/break-live.png)

## The problem and who it is for

Waiters, event staff, warehouse pickers and day labourers often pay to travel to a one-off shift, then get a message on the way: cancelled, don't come. They lose the fare and the day and get nothing. In a UK government study, **59% of insecure workers usually get nothing** when a shift is cancelled, and 60% of those cancelled got two days' notice or less ([Ipsos for the UK government, May 2026](https://assets.publishing.service.gov.uk/media/6a7af526bbafcd1db3b6e3d1/experiences-of-workers-in-insecure-work-research-paper.pdf), pages 6 and 9). In the US, **15% of service workers** had a whole shift cancelled in the past month ([Harvard Shift Project, July 2026](https://shift.hks.harvard.edu/wp-content/uploads/2026/07/fww_factsheet_report_final.pdf), page 2).

We interviewed **12 people in Nigeria, the UK and the US** ([docs/INTERVIEWS.md](docs/INTERVIEWS.md)). All 7 workers had been cancelled on late and paid nothing, and all would pick a firm whose pay is locked in first. Of 5 hirers, 3 agreed to a test-money trial.

**Customers:** staffing agencies and event caterers that already have their own casual workers and book them by WhatsApp. **Revenue:** the firm pays 3%, only on pay actually paid out; the worker pays nothing. A staffing app charges 25 to 40%, though it also finds the workers, which we do not.

## Test it on a computer (about 3 minutes)

1. Open **https://hourfast.tech/break** in a desktop browser and press **Start a test shift**.
2. Press **Use our test phone**. One of our two always-on test phones (a real Fiber wallet that we run) accepts the shift. Its screen shows live in a phone beside the firm's controls.
3. Press **Be the firm: lock in the pay**. The pay is held on Fiber in about 2 seconds, against a secret only that phone knows.
4. Press **The worker arrives and enters the code** and watch each part reach the phone a minute apart (in a quick test, each hour of the shift lasts one minute). Or try to break it: **Cancel late** (trip pay arrives by itself), **Keep them out**, or **Crash our payment server** / **Crash our website server**, which really stop them.
5. When the shift ends, press **Check the receipt yourself**. Your browser checks our signature and the secret the phone revealed for each payment.

To be the worker yourself instead, open the worker link in a second browser window or on a phone and accept. That also lets you **switch the phone off** mid-shift and watch the pay wait for it. A new wallet takes about two minutes to open the first time, then everything takes seconds.

Other pages: `/firm/new` posts a real shift, `/firm` lists a firm's shifts, `/my-wallet` is the worker's wallet and cash out, `/proof` lists every shift ever run, failures included.

## What Fiber does here

One block of pay, step by step ([diagram](docs/images/how-it-works.svg)):

1. The worker accepts. Their phone makes one secret per block of pay, plus one for trip pay, and shares only the hashes.
2. The firm's node pays our payment desk a **hold invoice** on each hash. The desk now holds the money but cannot spend it.
3. When a block ends, the desk pays the worker's own invoice on the same hash, through our **Hosted LSP** hub. If the phone is off, the payment waits.
4. The phone takes the pay and so reveals the secret.
5. The desk uses that secret to collect from the firm's hold. A late cancel pays the trip-pay hold the same way and cancels the rest; unused holds go back to the firm.

| Fiber or CKB part | What it gives the product |
|---|---|
| Hold invoices on the phone's hash | Pay that is locked before travel and that nobody can take early |
| Hosted LSP and fiber-lsp-sdk | A wallet made by the phone's browser, with no app, account or seed phrase; keys stay on the phone; pay waits while the phone is off |
| Small, fast payments | A shift is paid in parts, each within seconds of ending |
| A CKB cell, unique by Type ID | The firm's record of late cancels, whose full history anyone can check |

The engine that moves money is [server/engine.mjs](server/engine.mjs); the worker's wallet is in [wallet/](wallet/).

## What works now

All on CKB testnet with Fiber v0.11.0-rc2. Every test and its result: [docs/PAYMENT-TEST.md](docs/PAYMENT-TEST.md).

| | |
|---|---|
| Shifts on the live site | **234** with signed receipts on 17 Dec, failures included |
| Payments proven by the worker's own secret | **211**, worth $330.80 |
| Real outside users | A US warehouse hirer from our interviews ran a shift with his worker on their own phones: all 3 parts ($24.00) paid. "Knowing the pay is locked in upfront cuts out no-shows and gives both sides peace of mind." (Marcus, USA). Workers in Nigeria were paid in full on 6 more shifts |
| Failure test | 20 of 20 random shifts correct to the cent while we killed the desk 6 times, the backend 5 times and the phone 7 times |
| Phone off | Paid 12.6 s after a phone came back from 10 minutes off; on a real Android phone on 5G, paid after 151 s away with the page closed |
| Speed, new wallet | Pay locked in within 1.4 s; a finished part reaches the worker in about 10 s |
| Lost phone | A second phone with the recovery code collected the pay not yet received |
| Firm pays from its own Fiber node | Tested with a separate node over the public network |
| Outside Fiber | Our hub paid a public 0.11 node we do not run. Our one-line SDK change is [pull request #2](https://github.com/joii2020/fiber-lsp-sdk-ts/pull/2) upstream, passing the SDK's 67 tests |

Check our numbers without trusting us, from a fresh clone (Node 20 or newer, no install):

```sh
git clone https://github.com/timix648/hourfast.git && cd hourfast
node ops/verify-evidence.mjs
```

Our run on 17 December ended:

```text
receipts signed by our pinned key: 234 of 234
payments (shift blocks and trip pay) with a secret matching their hash: 211, worth $330.80
firm record on CKB: 234 shifts, 69 cancelled late, rebuilt from the receipts and matching
record history on CKB: 123 of 123 versions are a prefix of today's log
ALL CHECKS PASSED
```

The counts grow with every shift. Any mismatch prints what differs and exits with an error.

## Real, mocked and limited

| Real | Mocked or limited |
|---|---|
| Hold invoices, cancels and payments on Fiber testnet | The money is test dollars (SUSD) |
| Worker wallets made and kept in the phone's browser | We run the desk, the hub and the firm's payroll node. In real use that node belongs to a licensed payroll partner that firms top up by bank transfer; here the top-up is a refill between our nodes |
| The firm's record cell on CKB, and receipts checked in the browser | "Quick test" plays each hour of a shift as one minute |
| Killing and restarting our services mid-shift | "FDA Logistics" in the video and the test shifts are made-up firms |
| | The door code is weak proof that the worker arrived. "I'm at the door" is the worker's word; a firm can dispute it, and the dispute shows on both public records |

Limits:

- A worker's test wallet can receive $30 before it cashes out, so a shift is capped at $30.
- If the phone stays off more than 12 hours after a block ends, that block goes back to the firm.
- The desk cannot spend the pay, but if it stays down too long, the pay goes back to the firm. It restarts by itself.
- fiber-lsp-sdk 0.1.1 allows one open payment per wallet, so a firm cannot yet pay from a phone wallet.
- Wallets with 100+ payments slow down (Fiber issue #1834).
- Money already received on a lost phone is not recovered yet.
- Paying wages in a token is restricted in many places; real use needs a licensed payroll partner.

## Since Quest 2

- Real users on their own phones in Nigeria and the US, and the fixes they led to: hub wallet slots, retries for a closed browser, a guard that reconnects the desk's channel, a warning for a wallet open in another tab.
- Two always-on test phones, so a judge can run a whole shift in minutes.
- Teams (one post, many workers), automatic lock-in, shifts up to 8 hours, job details and a private contact, disputes ("Nobody is at the door"), a worker wallet page with cash out, a firm's shift list, and moving a firm to another device.
- Pay is locked at most 6 hours before the start, so the worker's 12-hour window always fits inside the firm's hold.
- Correction: in Quest 2 we said the SDK had no watchtower. The hub's built-in watchtower already watches every worker's channel; answering its signing request from the phone is still to do.
- Our SDK change is now an upstream pull request.

## What's next

1. **January:** a pilot with 3 to 5 event and catering firms, measuring shifts filled, late cancels and how fast pay arrives.
2. **February to March:** a licensed payroll partner, wage-law checks, recovery of money already received, answering watchtower requests from the phone, a security review of the desk.
3. **Mainnet**, once the hosted LSP is ready: a dollar stablecoin, the desk run by the payroll partner.

## Run it yourself

**Screens with the mock backend**, no Fiber needed:

```sh
node mock/server.mjs                      # http://localhost:4600, same routes as the real backend
cd web && npm ci && npm run dev:mock      # the screens, against the mock
```

**Tests** (Node 24):

```sh
cd server && npm ci && npm test           # 6 unit tests and 18 engine tests of the money rules
```

**The full system** needs three Fiber v0.11.0-rc2 nodes on CKB testnet: T (the hub, with `lsp` enabled), D (the desk) and E (the firm's payroll node).

1. `node server/setup-network.mjs` writes the contract settings; `node server/lsp-keys.mjs` makes the hub's token key.
2. Fund each node from the [CKB faucet](https://faucet.nervos.org/) and the [SUSD faucet](https://susd.truthixify.dev/), then open SUSD channels E to D and D to T.
3. `cd server && npm ci` (this also applies our one SDK change through `patch-sdk.mjs`), then `ops/deploy.sh`.

Services and web server settings are in [ops/systemd/](ops/systemd/) and [ops/nginx-hourfast.conf](ops/nginx-hourfast.conf). Tests against your own nodes: `node server/test/e2e.mjs <worker>` (seven shift cases) and `node server/test/soak.mjs <worker> 20` (random shifts while killing services).

## Repository

| Path | What is in it |
|---|---|
| `server/` | Backend, payment engine, firm record, receipts, wallet onboarding, tests |
| `wallet/` | The worker's wallet for the browser, the record check, the phone lock |
| `web/` | The screens ([routes](web/README.md)) |
| `mock/` | A mock backend with the same routes |
| `ops/` | Deploy, services, the evidence checker, `check-income.mjs` (a lender checks a worker's income) |
| `docs/` | [Test results](docs/PAYMENT-TEST.md), [interviews](docs/INTERVIEWS.md), [market](docs/MARKET.md), [build plan](docs/BUILD.md), a saved copy of the [evidence](docs/evidence/) |

## Team and credits

Samuel ([timix648](https://github.com/timix648)): payments, wallet and backend. da-b0s: screens, interviews and video.

Thanks to the Fiber team for Hosted LSP and fiber-lsp-sdk (joii2020), to truthixify for SUSD and its faucet, and to quake for the fiber-demo examples.

MIT licence. Test money only.
