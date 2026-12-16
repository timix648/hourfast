# Draft for the Fiber team (NOT SENT)

Status: draft only. Samuel reviews and sends it before submission, after updating it with anything new we learn. Target: the fiber-lsp-sdk-ts repository (joii2020), as an issue or pull request, and a short note in the hackathon channel.

## Short message

Hi, we built Hourfast on Hosted LSP (v0.11.0-rc2) with fiber-lsp-sdk 0.1.1: casual workers see their shift pay locked before they travel, and the pay reaches their phone even while it is switched off. It runs on testnet with real phones. Thank you for the SDK. While building, we needed one small change and noticed a few rough edges, written up below with what we did about each. Happy to turn any of it into a pull request.

## 1. Let createInvoice take a secret the app made (the change we needed)

**Sent 16 December 2026 as https://github.com/joii2020/fiber-lsp-sdk-ts/pull/2** (from timix648, with a test; the SDK's suite passes: 67 tests, 0 failures). The rest of this note is still a draft.

Our worker's phone makes the secret for each block of pay and shares only its hash, so a desk can lock the firm's money on that hash before the invoice exists. createInvoice always makes its own random secret, so we added an optional `preimage`. The signer's checks are untouched: it still refuses money on a hash whose secret it does not hold.

```diff
--- a/dist/client.js	2026-12-15 01:25:19.395655348 +0000
+++ b/dist/client.js	2026-12-14 19:18:48.567807471 +0000
@@ -1201,7 +1201,8 @@
             const conflict = this.invoiceChannelConflict(await this.queryChannels(r), options.channelId, opening.terms.udtTypeScript);
             if (conflict)
                 throw new FiberLspError('CONFLICT', conflict);
-            const preimage = randomBytes();
+            const preimage = options.preimage === undefined ? randomBytes() : Uint8Array.from(options.preimage);
+            check(preimage.length === 32, 'INVALID_ARGUMENT', 'Invoice preimage must be 32 bytes');
             const algorithm = options.hashAlgorithm ?? 'ckb_hash';
             const payment = paymentHash(preimage, algorithm);
             const preimageHex = bytesToHex(preimage);
```

The type also needs `preimage?: Uint8Array` in CreateInvoiceOptions.

## 2. Things we hit

- **No cancel in the SDK.** The node lets a tenant call cancel_invoice, and the SDK understands a Cancelled result, but there is no method for it. We call the RPC directly. A cancelInvoice method would help, because one open invoice blocks the wallet.
- **One open payment or invoice per wallet.** Fine for us once we knew, but it is easy to miss. A clear error that names the blocking invoice would help.
- **Changing network settings locks an existing wallet out** ("A tenant cannot change its LSP or network"). We now reuse the stored settings for existing wallets. A note in the guide would save others the surprise.
- **Mobile networks drop long requests.** Our onboarding answered after 40 seconds and a phone on 5G dropped it. Not an SDK bug, but worth a line in the guide: keep registration and funding calls short.
- **Watchtower signing in the TypeScript SDK.** The hub's built-in watchtower watches hosted tenants' channels (we confirmed a watched-channel status for a tenant channel), but the TypeScript SDK has no call for `get_watchtower_signing_status` / `submit_watchtower_signature`, so a wallet built on it cannot answer a settlement request. The Rust SDK has a watchtower module; exposing the same in the TypeScript client would close this.
- **A busy node turns a slow credential check into a permanent lock-out.** On a loaded host, fnn answered tenant calls with "Biscuit authorization timed out" (code -32999). The SDK reads -32999 as "credential rejected", sets `authInvalid`, saves it and pauses the client, so a wallet that is open stays paused until the app calls `setup()` again. Our wallet now restarts the client when it sees the `paused` state, which renews the credential with the same keys. The node returns "Biscuit authorization timed out", so the limit looks like the authoriser's run-time limit; we found no setting for it. On our host the failures stopped once the LSP process ran at normal CPU priority. A distinct error code for a timeout, a setting for the limit, or a retry before marking the credential invalid would avoid it.
- **Hosted payments slow down as a wallet's history grows (#1834), measured.** Phone online, same desk and route: a new wallet took 6.9 s for its first payment and about 10 s by its tenth (6.9, 7.0, 7.8, 7.8, 9.0, 10.4, 10.0, 9.4, 17.0, 9.9, 11.1, 9.5). A wallet with 100+ payments (3.2 MB of state) took a median of 30 s, up to 44 s. Cash out from that wallet took 58 s.
- **Package size of a full backup.** `exportBackup` was 2.2 MB for a newer test wallet and 13 MB for one with 100+ payments, because it carries the whole channel history (the same growth as #1834). Too big to send after every payment, so we back up only what is needed to collect unpaid pay.
- **Nodes on private addresses do not reconnect after a restart** (peer store cannot save an address without a peer id). We run a small reconnect loop.

## 3. What we can share

- Our test results: docs/PAYMENT-TEST.md.
- The desk pattern in SUSD on testnet, which upstream tests cover in CKB only: lsp/tests/same_hash.rs.
