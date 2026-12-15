/**
 * files.ts — uploads to Vercel Blob with metadata in uploaded_files (README
 * Section 9, Screens 3/4). Bytes live in Blob; only URL + metadata in Turso.
 */

import type { Row } from '@libsql/client';
import { put, del, get } from '@vercel/blob';
import { getVercelOidcTokenSync } from '@vercel/oidc';
import { queryOne, execute, query } from './db.js';
import { newId } from './ids.js';
import { envOptional } from './env.js';
import { HttpError } from './http.js';

const FILE_KINDS = ['duitnow_qr', 'menu_image', 'menu_excel', 'export_excel', 'export_csv', 'other'];
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

export function validateFileKind(kind: unknown): string {
  if (typeof kind === 'string' && FILE_KINDS.includes(kind)) return kind;
  throw new HttpError(400, 'invalid_file_kind', `fileKind must be one of ${FILE_KINDS.join(', ')}`);
}

/** QR and menu images must be PNG/JPG/JPEG/WebP (README Section 11). */
export function assertUploadType(kind: string, contentType: string): void {
  if ((kind === 'duitnow_qr' || kind === 'menu_image') && !IMAGE_TYPES.includes(contentType.toLowerCase())) {
    throw new HttpError(400, 'invalid_file_type', 'Image must be PNG, JPG, JPEG, or WebP');
  }
}

// Explicit private store configuration. No fallback to the old public store
// for writes. OIDC is preferred on Vercel; a dedicated token is for local tooling.
export async function privateBlobOptions(): Promise<{ storeId?: string; oidcToken?: string; token?: string }> {
  const storeId = envOptional('PRIVATE_BLOB_STORE_ID');
  const token = envOptional('PRIVATE_BLOB_READ_WRITE_TOKEN');
  if (storeId) {
    try {
      return { storeId, oidcToken: getVercelOidcTokenSync() };
    } catch {
      throw new HttpError(503, 'storage_not_configured', 'Private Blob OIDC authorization is unavailable');
    }
  }
  if (token) return { token };
  throw new HttpError(503, 'storage_not_configured', 'Private file storage is not configured');
}

function blobAccess(url: string): 'private' | 'public' {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.port || u.username || u.password || u.search || u.hash) {
    throw new HttpError(502, 'invalid_storage_url', 'Invalid file storage reference');
  }
  if (/^[a-z0-9]+\.private\.blob\.vercel-storage\.com$/i.test(u.hostname)) return 'private';
  if (/^[a-z0-9]+\.public\.blob\.vercel-storage\.com$/i.test(u.hostname)) return 'public';
  throw new HttpError(502, 'invalid_storage_url', 'Invalid file storage reference');
}

export function contentUrl(id: string): string {
  return '/api/files/' + encodeURIComponent(id) + '/content';
}

const MAX_FILE_SIZE = 4 * 1024 * 1024;
export async function readStoredFile(row: Row): Promise<Buffer> {
  const url = String(row.blob_url);
  if (blobAccess(url) === 'private') {
    const result = await get(url, { access: 'private', ...await privateBlobOptions() });
    if (!result || result.statusCode !== 200) throw new HttpError(404, 'not_found', 'File not found');
    if (result.blob.size > MAX_FILE_SIZE) throw new HttpError(413, 'file_too_large', 'File too large');
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  }
  // Legacy public objects remain readable via the authorized endpoint during
  // migration. The operator must retire verified original objects separately.
  const resp = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!resp.ok) throw new HttpError(404, 'not_found', 'File not found');
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (!resp.body) throw new HttpError(404, 'not_found', 'File not found');
  const reader = resp.body.getReader();
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > MAX_FILE_SIZE) throw new HttpError(413, 'file_too_large', 'File too large');
      chunks.push(part.value);
    }
  } finally { await reader.cancel(); }
  return Buffer.concat(chunks);
}

async function removeStoredBlob(url: string): Promise<void> {
  if (blobAccess(url) === 'private') await del(url, await privateBlobOptions());
  else {
    const token = envOptional('BLOB_READ_WRITE_TOKEN');
    if (!token) throw new Error('Legacy Blob credentials missing');
    await del(url, { token });
  }
}

export async function uploadFile(args: {
  userId: string;
  mealId: string | null;
  fileKind: string;
  filename: string;
  contentType: string;
  data: Buffer;
}): Promise<Row> {
  const kind = validateFileKind(args.fileKind);
  assertUploadType(kind, args.contentType);
  if (args.data.length > MAX_FILE_SIZE) throw new HttpError(413, 'file_too_large', 'File too large');
  if (['duitnow_qr', 'menu_image'].includes(kind) &&
      !safeInlineType({file_kind: kind, content_type: args.contentType}, args.data)) {
    throw new HttpError(415, 'invalid_file_type', 'Invalid image');
  }
  if ((kind === 'menu_excel' || kind === 'menu_image') && !args.mealId) {
    throw new HttpError(400, 'invalid_request', 'A meal is required for menu uploads');
  }

  const safe = (args.filename || 'upload').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const pathname = `${args.mealId ?? args.userId}/${kind}-${newId('file')}-${safe}`;

  let blob: Awaited<ReturnType<typeof put>>;
  try {
    blob = await put(pathname, args.data, {
      access: 'private',
      contentType: args.contentType,
      ...await privateBlobOptions(),
    });
    if (blobAccess(blob.url) !== 'private') throw new HttpError(502, 'storage_upload_failed', 'Private storage required');
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(502, 'storage_upload_failed', 'File storage rejected the upload');
  }

  const id = newId('file');
  try {
    await execute(
    `INSERT INTO uploaded_files
       (id, owner_user_id, meal_session_id, file_kind, blob_url, blob_pathname, content_type, size_bytes, original_filename)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, args.userId, args.mealId, kind, blob.url, blob.pathname, args.contentType, args.data.length, args.filename],
  );
  } catch (err) {
    try { await del(blob.url, await privateBlobOptions()); } catch { /* orphan stays private */ }
    throw err;
  }
  return (await queryOne('SELECT * FROM uploaded_files WHERE id = ?', [id]))!;
}

/** A meal's menu-reference images, oldest first (README Screens 3/4). */
export async function listMenuImages(mealId: string): Promise<Row[]> {
  return query(
    "SELECT uf.* FROM uploaded_files uf JOIN meal_sessions ms ON ms.id = uf.meal_session_id WHERE uf.meal_session_id = ? AND uf.file_kind = 'menu_image' AND uf.owner_user_id = ms.owner_user_id ORDER BY uf.created_at, uf.id",
    [mealId],
  );
}

export async function getFile(userId: string, fileId: string): Promise<Row> {
  const row = await queryOne('SELECT * FROM uploaded_files WHERE id = ? AND owner_user_id = ?', [fileId, userId]);
  if (!row) throw new HttpError(404, 'not_found', 'File not found');
  return row;
}

/** Owner, joined member of the owning meal for menu images, or a joined
 * member of a meal with a valid organizer-owned QR payment method. */
export async function getReadableFile(userId: string, fileId: string): Promise<Row> {
  const row = await queryOne(`SELECT uf.* FROM uploaded_files uf WHERE uf.id = ? AND (
    uf.owner_user_id = ? OR
    (uf.file_kind = 'menu_image' AND EXISTS (
      SELECT 1 FROM meal_sessions ms JOIN meal_participants mp ON mp.meal_session_id = ms.id
      WHERE ms.id = uf.meal_session_id AND ms.owner_user_id = uf.owner_user_id AND mp.user_id = ?
    )) OR
    (uf.file_kind = 'duitnow_qr' AND EXISTS (
      SELECT 1 FROM payment_methods pm JOIN meal_sessions ms ON ms.id = pm.meal_session_id
      JOIN meal_participants mp ON mp.meal_session_id = ms.id
      WHERE pm.qr_image_file_id = uf.id AND pm.method_type = 'duitnow_qr'
        AND ms.owner_user_id = uf.owner_user_id
        AND (uf.meal_session_id IS NULL OR uf.meal_session_id = ms.id) AND mp.user_id = ?
    ))
  )`, [fileId, userId, userId, userId]);
  if (!row) throw new HttpError(404, 'not_found', 'File not found');
  return row;
}

export function safeInlineType(row: Record<string, unknown>, data: Buffer): string | null {
  if (!['duitnow_qr', 'menu_image'].includes(String(row.file_kind))) return null;
  const type = String(row.content_type ?? '').toLowerCase();
  if (type === 'image/png' && data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (['image/jpeg','image/jpg'].includes(type) && data[0] === 255 && data[1] === 216 && data[2] === 255) return 'image/jpeg';
  if (type === 'image/webp' && data.subarray(0,4).toString() === 'RIFF' && data.subarray(8,12).toString() === 'WEBP') return type;
  return null;
}

export async function deleteFile(userId: string, fileId: string): Promise<void> {
  const row = await getFile(userId, fileId);
  try {
    await removeStoredBlob(String(row.blob_url));
  } catch {
    // Blob may already be gone; remove the row regardless.
  }
  await query('DELETE FROM uploaded_files WHERE id = ?', [fileId]);
}

/**
 * Delete a file (blob + row) by id, ignoring ownership — for internal cleanup
 * when the last thing referencing it is removed (e.g. a DuitNow-QR payment
 * method). No-op if the file is already gone; blob/storage errors are swallowed
 * so cleanup never blocks the caller.
 */
export async function deleteFileById(fileId: string): Promise<void> {
  const row = await queryOne('SELECT blob_url FROM uploaded_files WHERE id = ?', [fileId]);
  if (!row) return;
  try {
    await removeStoredBlob(String(row.blob_url));
  } catch {
    // Blob already gone or storage not configured — drop the row anyway.
  }
  await query('DELETE FROM uploaded_files WHERE id = ?', [fileId]);
}
