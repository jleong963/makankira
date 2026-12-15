/** Local operator entry point; public-copy runtime uses the shared fixed copy function. */
import { pathToFileURL } from 'node:url';
import { db } from '../api/_lib/db.js';
import { runPrivateBlobMigration } from '../api/_lib/privateBlobMigration.js';
export { runPrivateBlobMigration };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runPrivateBlobMigration(process.argv[2] ?? '--inventory')
    .catch(() => { console.error('Blob migration stopped; inspect the failing step safely before retrying.'); process.exitCode=1; })
    .finally(() => { try { db().close(); } catch { /* no connection */ } });
}
