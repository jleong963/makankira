import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Row } from '@libsql/client';
import {
  createSessionToken,
  verifySessionToken,
  buildSessionCookie,
  buildClearCookie,
  setSessionCookie, clearSessionCookie,
} from './auth.js';
import { toUser } from './serializers.js';

process.env.SESSION_SECRET = 'unit-test-secret-unit-test-secret-123456';
process.env.APP_PROFILE = 'local';

test('session token round-trips the user id', async () => {
  const token = await createSessionToken('user_abc');
  assert.equal(await verifySessionToken(token), 'user_abc');
});

test('tampered or garbage tokens verify to null', async () => {
  assert.equal(await verifySessionToken('not-a-jwt'), null);
  const token = await createSessionToken('user_abc');
  assert.equal(await verifySessionToken(token + 'x'), null);
});

test('session cookie is HttpOnly + SameSite=Lax; clear cookie expires it', () => {
  const cookie = buildSessionCookie('tok');
  assert.match(cookie, /mk_session=tok/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Max-Age=\d+/);
  assert.doesNotMatch(cookie, /Secure/); // local profile
  assert.match(buildClearCookie(), /Max-Age=0/);
});

test('production cookie uses the __Host- prefix and Secure', () => {
  process.env.APP_PROFILE = 'production';
  const cookie = buildSessionCookie('tok');
  assert.match(cookie, /__Host-mk_session=tok/);
  assert.match(cookie, /Secure/);
  process.env.APP_PROFILE = 'local';
});

test('toUser maps fields and never leaks provider_user_id', () => {
  const row = {
    id: 'user_1',
    auth_provider: 'google',
    provider_user_id: 'g-secret-123',
    email: 'a@b.com',
    display_name: 'Ann',
    mobile_number: '60123456789',
    photo_url: null,
    preferred_language: 'en',
    created_at: 't0',
    updated_at: 't1',
  } as unknown as Row;
  const dto = toUser(row);
  assert.equal(dto.id, 'user_1');
  assert.equal(dto.displayName, 'Ann');
  assert.equal(dto.mobileNumber, '60123456789');
  assert.equal(dto.photoUrl, null);
  assert.equal('providerUserId' in dto, false);
  assert.equal('provider_user_id' in dto, false);
});

test('hosted production always uses Secure host-only session cookie, even without APP_PROFILE', () => {
  const oldProfile=process.env.APP_PROFILE;
  const oldVercel=process.env.VERCEL_ENV;
  try {
    delete process.env.APP_PROFILE;
    process.env.VERCEL_ENV='production';
    assert.match(buildSessionCookie('fixture'),/^__Host-mk_session=fixture;/);
    assert.match(buildSessionCookie('fixture'),/Secure/);
    process.env.APP_PROFILE='local';
    assert.match(buildSessionCookie('fixture'),/^__Host-mk_session=fixture;/);
    let header: string | string[] = '';
    const res = {setHeader(_key:string, value:string|string[]) { header=value; }} as unknown as import('@vercel/node').VercelResponse;
    setSessionCookie(res, 'fixture');
    assert.deepEqual(header, [buildSessionCookie('fixture'), 'mk_session=; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=0']);
    clearSessionCookie(res);
    assert.deepEqual(header, [buildClearCookie(), 'mk_session=; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=0']);
  } finally {
    if(oldProfile===undefined) delete process.env.APP_PROFILE; else process.env.APP_PROFILE=oldProfile;
    if(oldVercel===undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV=oldVercel;
  }
});
