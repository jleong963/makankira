import { createECDH, randomBytes } from 'node:crypto';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import type { Row } from '@libsql/client';
import { setupTestDb } from './testdb.js';
import { upsertUser } from './auth.js';
import { addSubscription, listSubscriptions, removeSubscription } from './push.js';

const key = () => { const e = createECDH('prime256v1'); return e.generateKeys().toString('base64url'); };
const auth = () => randomBytes(16).toString('base64url');
let dbFile: string;
let user: Row;

before(async () => {
  dbFile = await setupTestDb();
  user = await upsertUser({ provider: 'google', providerUserId: 'push-user', displayName: 'U' });
});
after(() => {
  try {
    rmSync(dbFile, { force: true });
  } catch {
    /* ignore */
  }
});

test('subscriptions add, upsert by endpoint, and remove', async () => {
  const sub = await addSubscription(String(user.id), {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    p256dh: key(),
    auth: auth(),
    userAgent: 'Chrome',
  });
  assert.equal((await listSubscriptions(String(user.id))).length, 1);

  // Re-subscribing the same endpoint updates in place (no duplicate).
  await addSubscription(String(user.id), { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: key(), auth: auth() });
  assert.equal((await listSubscriptions(String(user.id))).length, 1);

  await removeSubscription(String(user.id), String(sub.id));
  assert.equal((await listSubscriptions(String(user.id))).length, 0);
});

test('rejects untrusted endpoints and malformed keys', async () => {
  for (const endpoint of ['http://fcm.googleapis.com/x','https://127.0.0.1/x','https://fcm.googleapis.com.evil.invalid/x','https://fcm.googleapis.com@evil.invalid/x','https://fcm.googleapis.com:8443/x']) {
    await assert.rejects(() => addSubscription(String(user.id), { endpoint, p256dh: key(), auth: auth() }), /Valid browser push/);
  }
  await assert.rejects(() => addSubscription(String(user.id), { endpoint: 'https://web.push.apple.com/example', p256dh: 'bad', auth: 'bad' }), /Valid browser push/);
});
