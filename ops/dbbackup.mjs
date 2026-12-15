// Copy the live shift database every 15 minutes into one of 24 hourly slots, so a bad disk write or a mistake loses at most 15 minutes.
// Each copy is written to a temp file and renamed over its slot, so nothing is ever deleted and a half-written copy is never left behind.
import { DatabaseSync } from 'node:sqlite'; import { renameSync, mkdirSync, rmSync } from 'node:fs';
const dir = '/var/lib/hourfast/db-backups', slot = `${dir}/hourfast-${String(new Date().getUTCHours()).padStart(2, '0')}.db`, tmp = slot + '.tmp';
mkdirSync(dir, { recursive: true, mode: 0o700 }); rmSync(tmp, { force: true });
const db = new DatabaseSync('/var/lib/hourfast/hourfast.db', { readOnly: true }); db.exec(`VACUUM INTO '${tmp}'`); db.close();
const n = new DatabaseSync(tmp, { readOnly: true }).prepare('SELECT count(*) n FROM shifts').get().n; renameSync(tmp, slot); console.log('backup', slot, n, 'shifts');
