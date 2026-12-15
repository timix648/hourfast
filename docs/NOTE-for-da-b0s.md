# Reply to the screens note (Tue 15 Dec)

Merged into main as `28340b6` and live at https://hourfast.144-91-116-230.sslip.io. All six screens and /restore load on desktop and on a 390 px phone with no errors under the site's content policy. The `invoice_ready` event is kept: `say()` saves the shift too, so nothing was lost by replacing `store.save`.

## Your questions

1. **sh_198bb733 in REVIEW.** That one is from Samuel's first long soak test at 00:36 UTC, before the wallet fix at 00:42 (the old wallet cleared an invoice that was still owed). The firm's $1.03 went back to it; the test phone did not get the $1. Nothing is stuck and it is already counted as "1 review" in docs/PAYMENT-TEST.md. Leave it.
2. **Everything under `firm_demo`.** Fine for the demo. Please label it on screen as the demo firm, shared by everyone trying the site, so the numbers are not read as one real firm.

## "Pay from my own Fiber wallet" on the firm's page

The API is live and the mock matches it.

- **Where:** a second, quieter choice under "Set the pay aside": "Pay from my own Fiber wallet". Only for shifts that lock everything at once (not "one block at a time"), and only within 12 hours of the start. The API answers 400 / 409 with a message otherwise; show that message.
- **Call:** `POST /api/shifts/:id/set-aside` with `{ "payWith": "own" }` and the firm key.
- **Then show, while `shift.state === 'SETTING_ASIDE'`:**
  - one line per entry in `shift.payTheseInvoices`: `item` ("block 1", "trip"), the amount (`cents`), the invoice in a copyable field with a Copy button, and a QR of the invoice;
  - a tick per line when `paid` turns true (it flips a few seconds after their node pays);
  - the deadline from `shift.payBy` (30 minutes after they chose this), as "Pay by 14:57";
  - one plain sentence: "Pay these from your own Fiber node (version 0.11, test dollars). Nothing is taken until the work is done, and unused pay goes back to your wallet."
- **After:** when every line is paid, the shift moves to `SET_ASIDE` as usual. If the time runs out it becomes `NOT_FUNDED` and anything they paid goes back; show the last event's text, because it says why (for example, their wallet gave the payment too short a time limit).
- `shift.payer` is `'own'` or `'demo'` if you want to show who funded it.

## Also new since your branch, if you want screens for them

- **Proof of income:** `wallet.incomeLink()` gives a link to `/income.html?w=...` (a plain page Samuel made). A "Share proof of income" button on the worker side is enough. `wallet.proveIncome(word)` returns a code for the "is this the worker?" check.
- **Recovery code:** you already have /restore. Show `wallet.recoveryCode()` once after the first accepted shift.
