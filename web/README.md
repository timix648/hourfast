# Hourfast screens

The screens, in React. They talk to the API on the same address, so a build is served by the same nginx as `/api`.

| Address | Screen |
|---|---|
| `/` | Home |
| `/firm/new` | Post a shift |
| `/firm/s/:id` | Firm's shift |
| `/s/:id` | Worker's shift |
| `/proof` | Every run |
| `/break` | Try to break it |
| `/restore` | Collect pay on a new phone with the recovery code |
| `/my-wallet` | The worker's wallet: balance, history, cash out |
| `/firm/t/:id` | A team booking (one post, many workers) |
| `/firm/move` | Move a firm's keys to another browser |
| `/firm` | A firm's shifts |
| `/receipt/:id` | A shift's receipt, checked in the browser |

## Run it

```
cd web
npm ci
npm run dev        # http://localhost:5173, using the live backend
```

`npm run dev` sends `/api`, `/wallet` and `/lsp` to the live backend. To use another one: `HOURFAST_API=http://127.0.0.1:4601 npm run dev`.

Without the live backend: run `node mock/server.mjs` from the repository root, then `npm run dev:mock`. A pretend wallet stands in for the real one, and "Pretend this phone is off" switches the mock's phone.

`npm run build` writes `dist/`. `ops/deploy.sh` copies it into `/var/www/hourfast`, beside the income and wallet test pages.

## Rules the screens keep

- Money is whole cents. Totals come from the server, except the preview on the post form.
- On a live update the screen fetches the shift again. While the worker waits for a payment to be ready, it also checks every 3 seconds, because that change sends no event.
- Firm and worker keys stay in this browser's storage. The wallet's keys live there too, so nothing here clears it.
