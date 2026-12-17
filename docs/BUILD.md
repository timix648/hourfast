# Build plan

*The plan we wrote at the start of the hackathon, kept as a record. Some details changed while building; the [README](../README.md) and the code describe what was built.*

**Hourfast shows casual workers that the pay for a shift is already set aside before they leave home. If the firm cancels late, the worker still gets trip pay.**

The line for judges: earned-wage apps pay you faster for work you did. Hourfast shows the money is committed before you go.

| Item | Decision |
|---|---|
| Team | Samuel (timix648) and da-b0s |
| Event | Nervos Fiber "Show Me the Use Case" product hackathon, on CKBoost |
| Deadline | Friday 18 Dec, 23:59 UTC. That is **Saturday 19 Dec, 00:59 Lagos time** |
| Our own deadline | Full draft submitted Thursday night. Friday is for fixes and the final video |
| Samuel | Fiber nodes, payments, worker wallet, backend, proof page data |
| da-b0s | Every screen, interviews, market write-up, video |
| Meeting point | The API contract in this document. A working mock comes with it, so da-b0s can start now |
| Hardware | None. Phones and laptops only |
| Money | Testnet only. No real money anywhere |

All times below are Lagos time unless marked UTC.

## The one gate

Hourfast is confirmed only if the payment test passes by **Tuesday 15 Dec, 13:00**. The test: pay a worker whose phone is off, through our desk, in test dollars.

| Result | What we do |
|---|---|
| Passes | Build Hourfast as written |
| Works only with the phone on | Build Hourfast, and remove every "phone off" claim |
| Works in CKB but not in test dollars | Build in CKB, show the dollar value beside it, and say so |
| The desk payment itself fails | Stop. Switch to Gavelroom, the fallback in the first dossier |

**Result: passed on Monday night.** We are building Hourfast. The worker was paid after the phone was off for up to 10 minutes, after the desk crashed, after the LSP crashed, and while the firm was offline. Still to test: a real phone browser on a mobile network, and the full 12-hour window. Numbers are in docs/PAYMENT-TEST.md.

da-b0s can now build the screens in full. Nothing is waiting on this test.

# The evidence

Every figure in the first table was read in the original report, not in a search summary. Page numbers are PDF pages.

## What we can say

| Fact | Source and page | How to use it |
|---|---|---|
| **44% of hospitality workers within the UK's insecure-work group had hours or shifts cancelled with seven days' notice or less.** The average across all insecure work is 33%. | Ipsos for the UK government, May 2026, p. 9 | Lead statistic. It is our exact first market |
| **59% typically get no compensation** when a shift is cancelled. On zero hours contracts it is **71%**. | Same report, p. 6 and 8 | The core of the problem |
| 60% of those cancelled on get two days' notice or less. | Same report, p. 6 | Shows how late it happens |
| 25% of insecure workers who faced cancellations get less than one day's notice. | UK government options assessment, 2026, p. 31 and 32 | Why trip pay matters |
| 64% of agency workers surveyed get under 24 hours' notice of cancellations and changes. 36% get under 12 hours. | Association of Labour Providers survey, 2025, cited in the options assessment, p. 17 and 19 | Agency crews are our second market |
| 46% of insecure workers with changed or cancelled shifts say it affected their travel cost. | Options assessment, p. 6 | Supports "for the trip" |
| 15% of US service workers had a shift entirely cancelled in the past month. | Harvard Shift Project factsheet, July 2026, p. 2 | Shows it is not only a UK problem |
| Over half of 2,000 UK variable-hours workers lost money through short-notice or cancelled shifts or wasted costs, £230 a month on average. | Living Wage Foundation, reported 4 Sept 2026 | A money figure per person |
| About 1.2 million people in the UK are on zero hours contracts. The government estimates around 2.4 million could be affected by the new zero hours rights. | Options assessment, p. 4 and 40 | Size of one national market |

**About the main survey.** Ipsos surveyed 2,381 UK workers aged 16 to 64 between October and December 2025, all with insecure work in the past 18 months. It also held interviews.

**A worker's own words**, from a social care worker aged 56 to 64 on a zero hours contract: "You're not paid for your traveling time... and that traveling time can be three hours." (Ipsos report, p. 64.) It is about short-notice schedule changes in social care, not events. Keep that context if we quote it.

## The law is moving our way

- **United Kingdom.** The Employment Rights Act requires short notice payments when shifts are cancelled, moved or cut. The notice period and the amount are still being decided. The government's own analysis assumes it starts in 2027, but no start date is confirmed (options assessment, p. 2, 63 and 68).
- **Netherlands.** On-call workers are owed 100% if cancelled with under four days' notice. This can be reduced to 24 hours by agreement (p. 12).
- **Oregon, Seattle and Chicago.** Some employers must pay 50% of the shift value for cancellations under 24 hours (p. 12). These rules cover large employers only, so they are evidence of the trend, not of our small firms' duties.

**How to say it:** "Governments are starting to require pay for late cancellations. Hourfast makes that payment happen by itself." Do not say Hourfast makes a firm compliant. We have had no legal check.

## Where the evidence disagrees

Two UK surveys give different answers on compensation. We say so before a judge does.

- Ipsos found 59% typically receive nothing.
- An older survey in the same options assessment found 72% received at least some pay, but only 13% received all of it (p. 36 and 37). The government notes this may overstate how many employers pay.
- Both agree on our point: **full pay for a cancelled shift is rare.**

## What we cannot say yet

| Gap | Why | Who closes it |
|---|---|---|
| "Firms will set pay aside early" | Two people asked: one no, one yes with conditions. See docs/INTERVIEWS.md | Samuel has done two. More would help |
| "It fills shifts faster" | Nobody has measured it | Nobody this week. Do not claim it |
| A no-show rate for event staff | Only staffing companies' own blogs | Ask managers. Quote them, not the blogs |
| Figures for Africa, Asia or Latin America | Two searches found none on cancelled casual shifts | da-b0s, interviews. Say plainly that the survey data is UK and US |
| "49% of day labourers were denied pay" | Not on the page it was credited to | Do not use it |

# Interviews that fill the gaps

Seven short talks on Tuesday. da-b0s leads, Samuel helps find people.

**Who:** two people who book casual crew (caterers, event planners, venues, agencies), and five people who do casual shifts. Try to include at least one person in another country.

**Ask first:** "We are building a student hackathon project. Can I write down what you say? I can leave your name out."

## Managers

1. How do you book casual staff today? How far ahead?
2. Think of the last time someone did not turn up. What did it cost you?
3. When did you last cancel staff late? What did you pay them?
4. When do you pay the crew, and how?
5. Would you set the pay aside before the shift if it helped you fill it? What would stop you?
6. Would a 3% fee be fair, too much, or fine?

## Workers

1. What was your last casual shift, and who booked you?
2. When was a shift last cancelled on you? How much notice?
3. Had you already spent money, or set off? How much?
4. Were you paid anything?
5. Two messages offer the same shift at the same pay. One says the pay is already set aside. Does that change which you take?
6. Show the worker screen for five seconds. "What do you think this means?"

**Rules.** Ask about what happened, not only what they would do. Write the exact words. Never improve a quote. Report a "no" as a "no". If both managers refuse flatly, tell Samuel at once, because that changes the decision.

**Record each one** as: date, role, country, notice given, money lost, paid or not, exact quote, permission to quote (yes or no). Keep names and phone numbers out of the repository.

# The product

## Who it is for

- **First customer:** event and catering firms with 10 to 200 casual staff who book people directly in chat groups.
- **User:** the person who travels an hour for a one-off shift and wonders if it will still be there.
- **Not for:** firms already using a staffing app. Instawork, for example, usually pays up to four hours when a business cancels within 24 hours, with exceptions. It also finds the workers. We do neither for them.

## One shift, start to finish

1. The firm posts a shift: 18:00 to 22:30, three blocks of 90 minutes, $24 each. It chooses the trip pay for a late cancel: $10.
2. It shares one link in its usual chat group.
3. The worker opens the link and taps **Accept**. No seed phrase, no coins needed.
4. The firm taps **Set aside**. The shift pay and the trip pay are both locked.
5. The worker sees: **"$72 set aside. If they cancel late, $10 is yours for the trip."**
6. At the door, the worker types the four-digit code the firm shows. The first block starts.
7. Each finished block is paid. If the phone is off, the pay waits for it.
8. The shift ends. Both sides see a plain receipt.

**If the firm cancels early:** everything goes back to the firm. **If it cancels late:** the trip pay is paid and the shift pay goes back. If the worker clocks in, the trip pay goes back to the firm, because the shift pay takes over.

## Rules that never change

- One worker per shift in this version.
- One to eight blocks, at most 8 hours in all. Pay per block is $1 to $100.
- The firm chooses the trip pay: from $1 up to the pay for one block. We suggest half a block (raised from a quarter after round 5: every worker found less too small). Both people we interviewed already pay something small for a same-day cancel.
- The firm pays a 3% fee on top. The worker pays nothing. A $72 shift with $10 trip pay locks $84.46. If the shift goes ahead, the trip pay and its fee go back.
- A block that has started is paid when it ends.
- If nobody clocks in before the first block would end, everything goes back to the firm.
- The firm can end a shift early. The current block is paid and later blocks go back.
- The worker must open the app within **12 hours of the first block ending**. The screen shows that exact time.
- In the demo each block lasts 60 seconds. The screen says so.

# The screens (da-b0s)

Six screens. Build the worker's screens for a phone at 390 pixels wide. Build the firm's screens for a laptop that also works on a phone.

| Screen | Address | What it must do |
|---|---|---|
| Home | / | Say what it is in one sentence, show the cancelled-shift story, and link to the demo |
| Post a shift | /firm/new | Short form, live total with the 3% fee, then the share link |
| Firm's shift | /firm/s/:id | Set pay aside, show the door code, show blocks, cancel with a clear warning |
| Worker's shift | /s/:id | Accept, see the promise, enter the door code, watch pay arrive |
| Proof | /proof | Every test run with its real result, including failures |
| Try to break it | /break | Buttons for a judge: cancel late, phone off, stop our service |

## Words for each state

Use these words. They were chosen to be true.

| State | Worker sees | Firm sees |
|---|---|---|
| PROPOSED | $72 for this shift. Nothing is set aside yet. | Waiting for someone to accept |
| ACCEPTED | Accepted. Waiting for the firm to set your pay aside. Don't travel yet. | Ada accepted. Set aside $84.46 |
| SETTING_ASIDE | Setting your pay aside | Setting the pay aside |
| SET_ASIDE | $72 set aside. If they cancel late, $10 is yours for the trip. Show an "I'm at the door" button from an hour before the start | Pay set aside. Door code 4821 |
| IN_PROGRESS | Block 2 of 3. $24 paid so far. | Ada is here. Block 2 of 3 |
| CANCELLED_LATE | They cancelled. $10, for the trip. | Cancelled late. $10 goes to Ada, the rest comes back |
| CANCELLED_EARLY | They cancelled in time. Nothing is owed. | Cancelled in time. Everything comes back |
| DONE | Finished. $72 paid. | Finished. Receipt ready |
| NO_SHOW | You did not clock in. The pay went back to the firm. | Nobody clocked in. Everything came back to you |
| NOT_FUNDED | Your pay could not be set aside. Don't travel. | We could not set the pay aside. Nothing was taken |

**Block states** in the API: PROPOSED, SET_ASIDE, STARTED, DUE, PAYING, PAID_WORKER, CLAIMED, RETURNED, REVIEW. Show the worker only: waiting, working, on its way, paid, returned. REVIEW shows as "We are checking this payment".

## Design rules

- Run the design-references skill first. Send Samuel **three rough directions before building**. He picks one.
- No boxes around everything, no small caps label above headings, no "How it works" section, no Inter font, no em dashes, no purple gradients.
- One main thing per screen. On the worker's screen that is the amount set aside.
- Never show made-up numbers, fake reviews, a token, points or badges.
- Do not use these words on screen: blockchain, node, channel, invoice, hash, trustless, seamless, instant, revolutionary.
- Always show a small "Test money" label.
- Every screen needs a loading, error and empty state. Every action must work with a keyboard and a screen reader.

# The contract between us

This is what lets us work at the same time. **Neither of us changes it without telling the other.** The starter pack has a mock that behaves exactly like this.

Run the mock with: node mock/server.mjs. It listens on http://localhost:4600. Set BLOCK_SECONDS=5 to make blocks shorter while designing.

| Call | Send | Get back |
|---|---|---|
| POST /api/shifts | firmName, title, place, startsAt, blocks, blockMinutes, payPerBlockCents, tripPayCents, cutoffMinutes, lockMode ("all" or "rolling") | shift, doorCode, inviteUrl |
| GET /api/shifts/:id | nothing | shift |
| POST /api/shifts/:id/accept | workerName, hashes (one per block, plus one last for trip pay), workerLock (optional) | shift |
| POST /api/shifts/:id/set-aside | nothing | shift, then updates |
| POST /api/shifts/:id/arrived | nothing (worker key) | shift. "I'm at the door". If the shift has not started 15 minutes later (60 s on demo shifts), the firm is treated as cancelling late and trip pay is owed |
| POST /api/shifts/:id/clock-in | doorCode | shift |
| POST /api/shifts/:id/cancel | nothing | shift |
| POST /api/shifts/:id/end-early | nothing | shift. The current block is paid, later ones return |
| GET /api/events?shift=:id | nothing | live updates |
| GET /api/firms/:id/record | nothing | the firm's closed-shift log, its counts, and where its record lives on CKB |
| GET /api/proof | nothing | every run |
| GET /api/proof/summary | nothing | counts and timings for the proof page |
| GET /api/shifts/:id/receipt | nothing | signed receipt with proof of each payment |
| GET /api/workers/:lock/record | nothing | the worker's history and our signed statement of it |
| GET /api/evidence | nothing | every receipt, for the "check it yourself" link |
| POST /api/demo/break | what: desk or backend | stops that part for real. Once a minute at most |
| POST /api/demo/:id/phone | online true or false | shift. **Mock only** |

**A shift looks like this:**

```
{
  "id": "sh_1a2b3c4d",
  "firm": { "id": "firm_demo", "name": "Demo Catering" },
  "title": "Waiter", "place": "", "startsAt": "2026-12-17T18:00:00Z",
  "blockMinutes": 90, "cutoffMinutes": 120,
  "payPerBlockCents": 2400, "feeCents": 216, "lockCents": 8446,
  "trip": { "i": 3, "payCents": 1000, "hash": "0x...", "state": "SET_ASIDE" },
  "worker": { "name": "Ada" },
  "state": "SET_ASIDE",
  "blocks": [ { "i": 0, "payCents": 2400, "hash": "0x...", "state": "SET_ASIDE" } ],
  "totals": { "setAsideCents": 7200, "paidCents": 0, "returnedCents": 0 },
  "events": [ { "seq": 1, "kind": "shift_posted", "text": "Shift posted.", "at": "..." } ],
  "mock": true
}
```

**The real backend is live:** https://hourfast.tech. Use it as the API address. Your built app will be served from the same address.

**Rules for both sides**
- Money is always whole cents. Never use decimals.
- Errors come back as { error, message }. The message can be shown to a person.
- On a live update, fetch the shift again. Do not work out the new state in the browser.
- If live updates drop, fetch every 3 seconds.
- If "mock" is true, show a "Demo data" label. The real backend never sends it.
- **Keys.** The real backend returns firmKey when a shift is posted and workerKey when it is accepted. Keep each one on that device. Send it as "Authorization: Bearer KEY" on set-aside, cancel and end-early (firm) and on clock-in (worker). The mock ignores keys, so sending them now is safe.
- Set demoBlockSeconds (5 to 600) when posting to make short blocks on the real backend. Show that on screen.
- openBy is the latest time the worker must open the app. It is empty until the first block's clock is known.
- The pay can be set aside only within 6 hours of the start. The phone prepares only the running block's payment, so the last block may need the whole 12-hour phone window after the shift: 6 + 8 + 12 hours plus the desk's 36 h 21 m fits inside the 63-hour hold. A shift nobody funds closes at its start time (demo shifts after 30 minutes).
- Cancelling inside the cut-off counts as a late cancel even before the pay was set aside. Nothing is owed then, because nothing was locked, but it shows on the firm's record (lateUnfunded).
- lockMode "rolling" locks trip pay and block 1 at set-aside, then each next block while the one before it runs. If the firm has not covered a block when it should start, the shift ends after the last covered block, and the worker is paid for every block worked. Show the worker which blocks are covered.
- Before accept, call wallet.canReceive(shift pay + trip pay). A new wallet can receive $30 in total; if it is full, ask the worker to cash out.
- The wallet import sends its own invoices. Screens never handle them.

## The wallet piece

The worker's keys stay on the phone, so part of the payment code runs inside da-b0s's screens. Samuel supplies it as one import. A fake version with the same shape is in wallet/mock.ts.

| Function | When the screen calls it |
|---|---|
| workerLock() | Before accept. Send it as workerLock, so the shift counts toward the worker's own record |
| publishRecord() | A "Save my work record" button. The worker's own key writes the cell; about a minute |
| checkWorker(lockArgs) | For a firm: checks a worker's record on CKB, including our signature |
| makeHashes(shiftId, count) | When the worker taps Accept. It is immediate. Count is the number of blocks plus one. Send the result to accept |
| join() | Straight after accept, in the background. **The first time takes about two minutes**, so never make the worker wait on it |
| startReceiving(shiftId, workerKey) | After join, when the shift page opens, and when the phone wakes |
| recoveryCode() | Show once after the first accepted shift, ask the worker to write it down |
| restore(code) | "I lost my phone" screen on a new phone. Returns the shifts that may still owe pay; call startReceiving for each |
| set-aside `{ payWith: "own" }` (API) | "Pay from my own Fiber wallet": show `shift.payTheseInvoices` with copy buttons; 30 minutes to pay; within 12 h of the start |
| POST /api/rosters `{...shift fields, slots: 2-20}` | Book a team for one event: returns `roster`, one `firmKey` for all, and an invite link and door code per worker |
| GET /api/rosters/:id | Live counts: accepted, set aside, working, done, cancelled late, paid; one line per worker |
| POST /api/rosters/:id/set-aside, /cancel (firm key) | Set aside for everyone who accepted, or cancel the whole roster |
| POST /api/shifts/:id/test-phone (firm key, demo shift) | "Use our test phone": returns `workerKey` and `doorCode` so the page can play the worker |
| incomeLink() | "Share proof of income" button: a link for a landlord or lender |
| statementLink() | "Statement for my accountant": a CSV of every payment, signed version at /api/workers/:lock/statement |
| proveIncome(word) | The reader says a word; show the returned code (or a QR of it) |
| saveBackup() | Runs by itself; call it again after showing the code if you want |
| onStatus(callback) | To show starting, online, offline or error |
| balanceCents() | To show the total paid |
| checkFirm(firmId) | On the shift offer: "This firm's record on CKB: 9 shifts, 4 cancelled late". It reads CKB directly, not our server |
| roomCents() | To warn when the wallet is nearly full. A new wallet can receive $30 in total |
| cashOut(cents) | A "Cash out (test)" button. It sends the money back to us and frees room |
| stop() | When leaving the page |

Load the real one with: import { createWallet } from 'https://hourfast.tech/wallet/wallet.js'. In the worker app use createWallet({ passkey: true }): a new wallet is then locked with the phone's own fingerprint, face or PIN, and it asks for that each time the app opens. Phones without support fall back to the older device password. Leave passkey off on the judge page, where a desktop may not have a lock.

**When is it safe to put the phone away?** After clocking in, wait until the current block has hasInvoice true, usually under 15 seconds. Show "Getting your pay ready, keep this open", then "You can put your phone away". Before the shift, do the same with trip.hasInvoice. After the first paid block, the next one is prepared the next time the phone is open.

**Two warnings.** Never log what the wallet returns. Never clear the browser's storage for our site, because the worker's keys live there.

# The payment engine (Samuel)

## Who is who

| Part | What it is | Runs where |
|---|---|---|
| E | The firm's Fiber node | Our server |
| D | The desk. Holds the firm's money but cannot spend it | Our server |
| T | The LSP. Keeps the worker's channel online | Our server |
| W | The worker's wallet, with its keys | The worker's phone |
| API | Shift rules, clock, records | Our server |

Money goes E to D, then D to T to W. In production E, D and T would be separate companies. In this build we run all three and we say so.

**Versions, pinned:** Fiber node v0.11.0-rc2, fiber-lsp-sdk 0.1.1. Do not upgrade this week.

## Why the desk cannot take the money

The worker's phone makes one secret per block and shares only its hash. The firm's money is locked against that hash. The desk can collect it only with the secret, and it learns the secret only when the worker has been paid.

**The honest limits:** the desk can stall, so money goes back to the firm and the worker is unpaid. The desk and a worker together could collect for work that was not done. Say both in the README.

## Steps

**Note:** trip pay is one more hold, made and locked the same way as a block, with its own secret.

**Before the shift**
1. W opens one channel with 1 sponsored test dollar and about 450 sponsored CKB. T adds 100 test dollars on its side with accept_channel. Remove SUSD's auto_accept_amount: 0 line first.
2. W makes P0, P1 and P2, saves them encrypted, and shares H0, H1 and H2.
3. D calls new_invoice three times: pay plus fee, SUSD, sha256, hash only, final_expiry_delta 59 h.
4. E calls send_payment three times with tlc_expiry_limit 64 h. Only when all three say Received is the shift SET_ASIDE.
5. W creates its own invoice for block 0: $24, secret P0, expirySeconds 100800, finalTlcExpiryDeltaMs 12 h.

**During the shift**
1. Block 0 ends, or the firm cancels late and the trip pay is owed. D pays W's invoice with trampoline_hops [T] and limit 31 h 40 m.
2. If the phone is off, the payment waits. When the app opens, the wallet signs and settles.
3. D reads the secret from get_payment and calls settle_invoice on the firm's hold. Treat "already paid" as success.
4. W creates the invoice for block 1. Repeat.
5. Blocks that will not happen: D calls cancel_invoice and the firm's money is freed.

## Numbers that must not drift

| Time limit | Value | Why |
|---|---|---|
| Earliest set-aside before the shift | 6 h | Keeps the sum below true |
| Longest shift | 8 h | Same |
| Phone may stay off after D pays | 13 h 19 m guaranteed, promise 12 h | Derived from source. Longest measured so far is 10 minutes |
| Firm's hold really expires | 63 h after it is made | 59 h plus a 4 h step |
| Time left on the firm's hold before D may pay | at least 36 h 21 m | Below this D could pay and fail to collect |

## What can go wrong

| Problem | Result | Who can lose |
|---|---|---|
| Firm cancels early | Everything returned | Nobody |
| Firm cancels late | Trip pay paid, rest returned | Firm: $10 plus fee, as agreed |
| Firm goes offline mid-shift | Blocks still pay | Nobody |
| Worker never arrives | All returned | Firm: an empty shift |
| Firm refuses to give the door code | Nothing starts. We do not solve this | Worker |
| Desk stops before paying | Money goes back to the firm | Worker |
| Desk stops after paying | It must collect on restart | Desk |
| Worker's phone is off past the limit | Payment fails and the channel closes | Worker |
| Worker clears the browser or loses the phone | With the recovery code, unpaid blocks are still collected on a new phone. Money already in the old channel is not recovered | Worker |

## Engine rules

- Save what we are about to do **before** every call. On restart, ask the nodes what is true and carry on.
- A worker can receive only up to the room in the wallet. It starts at $30 for new test wallets. Watch it and add room before it runs out.
- Run the link supervisor, because our nodes do not reconnect by themselves after a crash.
- Never pay a block twice. If a result is unknown, the block goes to REVIEW and waits.
- Only one part of the code may move money.
- Keep a separate process that keeps trying to collect paid blocks and raises an alert.
- Node keys and passwords live in server files outside the repository.

## The CKB record

**Built.** One cell for the firm, made unique with CKB's Type ID, holds the hash of its whole closed-shift log and its counts. The backend updates it at most every two minutes. The worker's wallet rebuilds the log and compares it with the cell, reading CKB directly. Hiding a late cancel or renaming one is caught. Its limit: the firm cannot hide what is already recorded, but a shift that never reached our system is not in it.

# Who does what

## Samuel

| When | Task | Done when |
|---|---|---|
| Mon night | Nodes up on private ports, test funds claimed, test started | Firm's node pays the desk 1 test dollar |
| Tue to 13:00 | Finish the payment test | Pass or fail is written down, with payment hashes |
| Tue afternoon | Add the "use my own secret" option to the SDK | The app's secret settles a payment |
| Tue night | Desk engine with the time rule | Three blocks lock and pay in order from a script |
| Wed morning | **Done early (Monday night).** Real API with the same routes as the mock | da-b0s changes one address and it works |
| Wed afternoon | **Done early.** Real wallet import, early and late cancel | A phone accepts and is paid |
| Wed night | **Done early.** Crash recovery | Desk is stopped after paying, restarts, and collects |
| Thu morning | 50 scripted blocks with faults, proof data | Real numbers on the proof page |
| Thu afternoon | CKB record, if on time | The cell is visible in the explorer |
| Fri | Fixes only. Test the README from a fresh copy | A stranger can run it |

## da-b0s

| When | Task | Done when |
|---|---|---|
| Mon night | Run the mock. Read "The screens" and "The contract" | You have posted, accepted and cancelled a shift |
| Mon night | Message people for the seven interviews | At least four have agreed |
| Tue morning | Three rough directions for the worker's screen | Samuel has picked one |
| Tue | Seven interviews | Notes are in, with permission marked |
| Tue night | Worker's shift page against the mock | All nine states look right on a phone |
| Wed morning | Firm pages and home | A full shift works on the mock |
| Wed afternoon | Switch to the real API and wallet | The first real shift on two devices |
| Wed night | Proof and Try to break it pages | A judge can cancel a shift and see where the money went |
| Thu morning | Three to five people each do a real 30-minute task | Times, problems and quotes are recorded |
| Thu | MARKET.md, then film and rough-cut the video | Samuel has the rough cut on Telegram |
| Fri | Final video, check links on a clean phone | Submitted |

## When we must meet

| Time | What | If it slips |
|---|---|---|
| Tue 13:00 | Go or no-go | Follow the table in "The one gate" |
| Tue 21:00 | Interview results change the pitch if needed | Keep the pitch, remove the unproven claim |
| **Wed 14:00** | **Screens meet the real backend** | Cut the CKB record, then go from three blocks to two |
| Thu 12:00 | No new features | Nothing new goes in after this |
| Thu 22:00 | Full draft submitted | Submit what works and label the rest |
| Fri 19:00 | Final submission | Six hours of slack remain |

**Daily check-in:** 10:00 and 21:00, three lines each: done, next, stuck.

## Who owns which files

| Folder | Owner | Holds |
|---|---|---|
| web/ | da-b0s | All screens |
| docs/ market, interviews, video | da-b0s | Write-ups |
| server/ | Samuel | API and desk engine |
| wallet/ | Samuel | Worker wallet import |
| mock/ | Shared. Agree before changing | Mock backend |

**Git:** work on your own branch, merge small changes often, and write commit messages of one or two sentences. Never commit keys, passwords or interview names.

# How we win

## Against the closest entries

| Entry | What they have | Our answer on camera |
|---|---|---|
| Cair | Pay grows as you work. Real testnet payments, simulated hosted demo | Money locked for this worker and this shift, and paid even when the shift is cancelled |
| Oru | Per-task pay in test dollars, live. Its guide says to keep the worker tab open | Phone switched off, then on, and the pay arrives |
| Blitz | Pays people for quick AI tasks, very deep | One story anyone understands in ten seconds |
| Serio | Freelancer escrow | Hours and cancellations, not milestones and disputes |

Cair says wages are backed before they are earned, through a shared float the employer tops up. So never say "nobody else funds pay in advance". Say "locked for this worker and this shift".

## The Fiber team's tools, each with a job

| Tool | Job | Without it |
|---|---|---|
| Hosted LSP | Keys on the worker's phone, pay waits while it is off | The worker must trust us or stay online |
| Hold invoices | Pay is locked before travel | It is a promise, not money |
| One secret across two payments | The desk cannot spend the pay | The desk is a payroll company |
| SUSD | Pay is in dollars | Pay moves with a coin price |
| CKB cell | The firm's record cannot be quietly edited | A bad firm starts clean each week |

**Give something back:** offer our "use my own secret" change to the SDK's author. Samuel approves the message before it goes out.

## Keeping it free of slop

- No AI feature, chatbot, token, points, NFT or dashboard of invented numbers.
- One flow that survives failure, not ten half-working features.
- Write our own words. The organisers mark down unedited AI text. Use this document for facts, not for copying.
- Put "real or mocked" near the top of the README, not at the bottom.
- Publish failures beside successes.

# Real or mocked

| Real | Mocked or limited |
|---|---|
| Locks, cancels and payments on Fiber testnet | All money is test money |
| Worker's keys on their own phone | We run the firm, desk and LSP nodes |
| Pay arriving after the phone was off, **if the test passes** | Demo blocks last 60 seconds |
| Stopping and restarting the desk | Bank top-up and cash-out |
| Interviews and the small pilot | The door code is weak proof of presence |
| The firm's CKB record, if built | Tax, payslips, identity checks and legal compliance |

# The video

Three minutes. Film on new channels. Send Samuel a rough cut first.

| Time | Picture | Point |
|---|---|---|
| 0:00 to 0:20 | Someone on a bus gets "Sorry, cancelled" | The trip was unpaid |
| 0:20 to 0:30 | 44% and 59%, with the source on screen | It is common and measured |
| 0:30 to 1:00 | Accept a shift. Firm sets aside $72 | The promise is visible before travel |
| 1:00 to 1:25 | Firm cancels late. Phone shows "$10, for the trip" | **The main moment** |
| 1:25 to 2:00 | Normal shift. Phone switched off, block ends, phone on, paid | What other wage apps do not show |
| 2:00 to 2:20 | Our service is stopped and restarted. Every dollar is accounted for | It survives failure |
| 2:20 to 2:40 | Pilot and interview results | Real people |
| 2:40 to 3:00 | Who pays, what is mocked, what comes next | Honest ending |

If the phone-off test fails, remove that part and give the time to the late cancel.

# The business

- **Price:** 3% of wages, paid by the firm. A $72 shift earns us $2.16.
- **Routing cost:** one $24 payment cost $0.12 through our LSP in testing. The fee on it is $0.72, so $0.60 is left.
- **The real cost is tied-up money.** A $72 shift locks $72 from the firm and needs up to $72 ready at the desk and again at the LSP.
- **Example, our own assumptions:** 1,000 workers doing two $72 shifts a week is about $7.5 million in wages and $225,000 in fees a year, before staff and support.
- **First customers:** 25 event and catering firms with about 40 casual staff each gives 1,000 workers. Their job post gains one line: "Pay set aside before you travel."
- **Growth:** workers ask the next firm, "Do you set it aside?"
- **Before real money:** a licensed payroll partner, wage-law checks in each country, phone recovery, and an issued dollar token on mainnet.

# Questions judges will ask

- **Why would a firm do this?** To fill a shift with people who trust it. Then give the interview result, whatever it is.
- **Is this just escrow?** Yes, the pay is held. What is different is that the holder cannot spend it, it releases block by block, and a late cancel pays by itself.
- **Why not a bank or a contract on another chain?** They could do much of it. Here small blocks lock and release without a chain fee each time, wages are not published, and the worker needs no coins.
- **Where is the money?** Locked at the desk, not on the worker's phone. The desk cannot spend it alone, but it can stall.
- **What if the worker leaves early?** The block that started is paid. The next does not start.
- **Is it legal to pay wages this way?** Not in many places today. Production needs a licensed partner.
- **What did you change in the SDK?** One option that lets the app supply its own secret. The safety checks are the same.

# Before we submit

1. Hosted app opens on a phone we have never used.
2. Video plays without signing in.
3. README runs from a fresh copy and lists real against mocked.
4. Target users, problem, market research, user validation, go-to-market and Fiber usage are written in our own words.
5. Roadmap, team names and the AI allowance claim are filled in.
6. Payment hashes and explorer links work.
7. Interview quotes have permission, with no names unless agreed.
8. No keys, passwords or personal details in the repository.
9. Samuel submits with his wallet on CKBoost.

# Sources

Read in the original:
- Experiences of workers in insecure work, Ipsos for the UK Department for Business, May 2026: https://assets.publishing.service.gov.uk/media/6a7af526bbafcd1db3b6e3d1/experiences-of-workers-in-insecure-work-research-paper.pdf
- Right to payment for shifts cancelled, moved or curtailed at short notice, options assessment, 2026: https://assets.publishing.service.gov.uk/media/6a7b3db9114277b327805c31/right-to-payment-for-shifts-cancelled-moved-or-curtailed-at-short-notice-options-assessment.pdf
- How Well is Fair Workweek Working, Harvard Shift Project, July 2026: https://shift.hks.harvard.edu/wp-content/uploads/2026/07/fww_factsheet_report_final.pdf
- Living Wage Foundation survey, news report, 4 September 2026: https://nation.cymru/news/workers-on-variable-hours-contracts-losing-up-to-470-a-month-report/
- Instawork cancellation policy: https://help.instawork.com/en/articles/5858403-what-happens-if-my-shift-is-cancelled-with-under-24-hours-notice
- Cair: https://github.com/topmember-build/cair
- Oru: https://github.com/Obiajulu-gif/oru

The payment design comes from reading the Fiber v0.11.0-rc2 source and its tests. It has now been run by us on testnet with a hosted worker wallet. See docs/PAYMENT-TEST.md. The full technical detail is in the first dossier.
