/**
 * Controlled copy/retirement of legacy public uploads. Run after the access
 * guards and private-write deployment. Default is inventory only; no raw file
 * URLs, names, contents or credentials are written to logs.
 */
import type { Row } from '@libsql/client';
import { createHash } from 'node:crypto';
import { get, put, del } from '@vercel/blob';
import { query, queryOne, batchWrite, execute } from './db.js';
import { privateBlobOptions, readStoredFile } from './files.js';
import { HttpError } from './http.js';

const digest = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const isPublic = (url: string) => /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//i.test(url);
const isPrivate = (url: string) => /^https:\/\/[a-z0-9]+\.private\.blob\.vercel-storage\.com\//i.test(url);

interface MigrationStore {
  read(row: Row): Promise<Buffer>;
  copy(path: string, data: Buffer, contentType: string): Promise<{ url: string; pathname: string; bytes: Buffer }>;
  retire(url: string): Promise<void>;
}

async function actualStore(): Promise<MigrationStore> {
  const options = await privateBlobOptions();
  return {
    read: readStoredFile,
    async copy(pathname, data, contentType) {
      let blob = await get(pathname, { access: 'private', ...options });
      if (!blob) {
        const uploaded = await put(pathname, data, { access: 'private', ...options, addRandomSuffix: false, contentType });
        blob = await get(uploaded.url, { access: 'private', ...options });
      }
      if (!blob || blob.statusCode !== 200) throw new Error('Private copy unavailable');
      return { url: blob.blob.url, pathname: blob.blob.pathname, bytes: Buffer.from(await new Response(blob.stream).arrayBuffer()) };
    },
    async retire(old) {
      const token = process.env.BLOB_READ_WRITE_TOKEN;
      const legacyStoreId = process.env.LEGACY_BLOB_STORE_ID;
      if (legacyStoreId && process.env.VERCEL_OIDC_TOKEN) await del(old, { storeId: legacyStoreId });
      else if (token && !process.env.VERCEL_OIDC_TOKEN) await del(old, { token });
      else throw new Error('Explicit legacy store credentials required');
      const check = await fetch(old, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (![403,404,410].includes(check.status)) throw new Error('Old public URL not yet confirmed inaccessible; retry after cache expiry');
    },
  };
}

export async function runPrivateBlobMigration(mode: string, storage?: MigrationStore, maxCopies = Number.POSITIVE_INFINITY, skipUnavailable = false) {
  if (!['--inventory','--copy','--retire'].includes(mode)) throw new Error('Unknown mode');
  const rows = await query('SELECT * FROM uploaded_files');
  const legacy = rows.filter(r => isPublic(String(r.blob_url)));
  const invalid = rows.filter(r => !isPublic(String(r.blob_url)) && !isPrivate(String(r.blob_url)));
  const pending = await query('SELECT * FROM private_blob_migration WHERE retired_at IS NULL');
  console.log(JSON.stringify({mode, publicFiles: legacy.length, distinctPublicUrls: new Set(legacy.map(r => String(r.blob_url))).size, unknownReferences: invalid.length, pendingRetirement: pending.length}));
  if (mode === '--inventory') return;
  if (invalid.length) throw new Error('Unknown storage references: review before migration');
  const store = storage ?? await actualStore();
  if (mode === '--copy') {
    let copied = 0;
    let unavailable = 0;
    for (const row of legacy) {
      if (copied >= maxCopies) break;
      const id = String(row.id);
      if (!/^file_[a-z0-9]+$/i.test(id)) throw new Error('Unexpected file ID; review separately');
      const old = String(row.blob_url);
      let data: Buffer;
      try {
        data = await store.read(row);
      } catch (error) {
        // Preserve the original reference for later recovery. Only an explicit
        // unreachable-source result can be skipped; all other errors stop.
        if (skipUnavailable && error instanceof HttpError && error.status === 404) {
          unavailable++;
          continue;
        }
        throw error;
      }
      const sha = digest(data);
      const pathname = 'legacy-migration/' + id + '-' + sha;
      // A deterministic path permits retry if upload succeeded but DB update failed.
      const blob = await store.copy(pathname, data, String(row.content_type ?? 'application/octet-stream'));
      if (!isPrivate(blob.url) || digest(blob.bytes) !== sha) {
        throw new Error('Private copy verification failed; original retained');
      }
      const results = await batchWrite([
        { sql: 'UPDATE uploaded_files SET blob_url=?, blob_pathname=? WHERE id=? AND blob_url=?',
          args: [blob.url, blob.pathname, id, old] },
        { sql: 'INSERT OR IGNORE INTO private_blob_migration(file_id,old_url,private_url,sha256) SELECT id,?,?,? FROM uploaded_files WHERE id=? AND blob_url=?',
          args: [old, blob.url, sha, id, blob.url] },
      ]);
      if (results[0]?.rowsAffected !== 1) throw new Error('Concurrent file update; original retained');
      copied++;
    }
    const result = {copied, originalsRetained: copied, remaining: legacy.length - copied, ...(skipUnavailable ? { unavailable } : {})};
    console.log(JSON.stringify(result));
    return result;
  }
  // Retirement is deliberately separate and must be explicitly approved after
  // the private-file and role-based production smoke tests pass.
  if (legacy.length) throw new Error('Public references still present; complete copying first');
  let retired = 0;
  for (const entry of pending) {
    const old = String(entry.old_url);
    const replacement = await queryOne('SELECT * FROM uploaded_files WHERE id=? AND blob_url=?', [String(entry.file_id), String(entry.private_url)]);
    if (!replacement || !isPublic(old) || !isPrivate(String(entry.private_url))) throw new Error('Migration record needs review');
    if (await queryOne('SELECT id FROM uploaded_files WHERE blob_url=?', [old])) throw new Error('Old object still referenced');
    if (digest(await store.read(replacement)) !== String(entry.sha256)) throw new Error('Private copy changed; not retiring original');
    await store.retire(old);
    await execute("UPDATE private_blob_migration SET retired_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE file_id=?", [String(entry.file_id)]);
    retired++;
  }
  console.log(JSON.stringify({retired}));
}
