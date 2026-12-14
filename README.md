# Hourfast starter

1. Read docs/Hourfast-Build-Document.docx. da-b0s: start with "The screens" and "The contract between us".
2. Run `node mock/server.mjs` (Node 20 or newer). It listens on http://localhost:4600.
3. Use `wallet/mock.ts` until the real wallet import is ready.
4. Put the app in `web/`.

`BLOCK_SECONDS=5 node mock/server.mjs` makes shift blocks shorter while you design.

Live test site: https://hourfast.144-91-116-230.sslip.io (test money only). The real backend is in `server/`, the worker wallet in `wallet/`, and results in `docs/PAYMENT-TEST.md`.

Running it: `ops/deploy.sh` copies the app to /opt/hourfast. Services are in `ops/systemd/`. Data and keys live in /var/lib/hourfast, outside the repository.
