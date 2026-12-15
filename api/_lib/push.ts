/**
 * push.ts — Web Push subscriptions per device (README Screen 2C). Used by the
 * reminder cron. Supports compatible browsers and iOS Home Screen web apps.
 */

import { ECDH } from 'node:crypto';
import type { Row } from '@libsql/client';
import { query, queryOne, execute } from './db.js';
import { newId } from './ids.js';
import { HttpError } from './http.js';

const asStr = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

// Browser-controlled push services only. Never send requests to a URL chosen
// by an arbitrary client; check again at delivery for pre-existing subscriptions.
export function validPushEndpoint(endpoint: string): boolean {
  if (endpoint.length > 4096) return false;
  try {
    const u = new URL(endpoint);
    const host = u.hostname;
    return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
      !u.hash && u.pathname !== '/' && (
        host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' ||
        host === 'web.push.apple.com' || host.endsWith('.push.apple.com') ||
        host.endsWith('.notify.windows.com')
      );
  } catch { return false; }
}

export function validPushKeys(p256dh: string, auth: string): boolean {
  if (!/^[A-Za-z0-9_-]{87}$/.test(p256dh) || !/^[A-Za-z0-9_-]{22}$/.test(auth)) return false;
  try {
    const key = Buffer.from(p256dh, 'base64url');
    return key.length === 65 && key[0] === 4 &&
      Buffer.from(auth, 'base64url').length === 16 &&
      !!ECDH.convertKey(key, 'prime256v1');
  } catch { return false; }
}

export async function listSubscriptions(userId: string): Promise<Row[]> {
  return query('SELECT * FROM push_subscriptions WHERE user_id = ?', [userId]);
}

export async function addSubscription(userId: string, input: Record<string, unknown>): Promise<Row> {
  const endpoint = asStr(input.endpoint);
  const p256dh = asStr(input.p256dh);
  const auth = asStr(input.auth);
  if (!endpoint || !p256dh || !auth || !validPushEndpoint(endpoint) || !validPushKeys(p256dh, auth)) {
    throw new HttpError(400, 'invalid_subscription', 'Valid browser push endpoint and keys are required');
  }
  // Upsert on (user_id, endpoint) so re-subscribing the same device is idempotent.
  await execute(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`,
    [newId('push'), userId, endpoint, p256dh, auth, asStr(input.userAgent)],
  );
  return (await queryOne('SELECT * FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [userId, endpoint]))!;
}

export async function removeSubscription(userId: string, id: string): Promise<void> {
  const existing = await queryOne('SELECT id FROM push_subscriptions WHERE id = ? AND user_id = ?', [id, userId]);
  if (!existing) throw new HttpError(404, 'not_found', 'Subscription not found');
  await query('DELETE FROM push_subscriptions WHERE id = ?', [id]);
}
