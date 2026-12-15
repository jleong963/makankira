/**
 * auth.ts — first-party session auth for the Flutter-web SPA.
 *
 * Flow: the client obtains a Google ID token and POSTs it to /api/auth/login.
 * The server VERIFIES it (Google JWKS with issuer + audience checks), upserts
 * the user, and issues a signed session JWT in an HttpOnly cookie. Other
 * endpoints read that cookie.
 *
 * Only Google is supported (README Section 11).
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Row } from '@libsql/client';
import { SignJWT, jwtVerify, createRemoteJWKSet } from 'jose';
import { env, isProduction } from './env.js';
import { createHash, randomUUID } from 'node:crypto';
import { queryOne, batchWrite } from './db.js';
import { newId } from './ids.js';
import { HttpError } from './http.js';

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function sessionSecret(): Uint8Array {
  return new TextEncoder().encode(env('SESSION_SECRET'));
}

// __Host- prefix in production hardens the cookie (requires Secure + Path=/, no Domain).
function cookieName(): string {
  return isProduction() ? '__Host-mk_session' : 'mk_session';
}

// ---- Session token + cookie ----------------------------------------------

export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(sessionSecret());
}

async function verifiedSession(token: string): Promise<{ uid: string; expires: number } | null> {
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ['HS256'], requiredClaims: ['exp', 'uid'] });
    return typeof payload.uid === 'string' && typeof payload.exp === 'number'
      ? { uid: payload.uid, expires: payload.exp } : null;
  } catch {
    return null;
  }
}

export async function verifySessionToken(token: string): Promise<string | null> {
  return (await verifiedSession(token))?.uid ?? null;
}

// Hash the decoded, verified signature (not the raw JWT spelling) so alternate
// base64url representations of a signature cannot bypass logout revocation.
function sessionFingerprint(token: string): string {
  return createHash('sha256').update(Buffer.from(token.split('.')[2]!, 'base64url')).digest('hex');
}

export async function revokeSession(req: VercelRequest): Promise<void> {
  const token = req.cookies?.[cookieName()];
  if (!token) return;
  const session = await verifiedSession(token);
  if (!session) return;
  await batchWrite([
    { sql: 'DELETE FROM revoked_sessions WHERE expires_at <= ?', args: [Math.floor(Date.now() / 1000)] },
    { sql: 'INSERT OR IGNORE INTO revoked_sessions (fingerprint, expires_at) VALUES (?, ?)', args: [sessionFingerprint(token), session.expires] },
  ]);
}

export function buildSessionCookie(token: string): string {
  const parts = [
    `${cookieName()}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isProduction()) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearCookie(): string {
  const parts = [`${cookieName()}=`, 'HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=0'];
  if (isProduction()) parts.push('Secure');
  return parts.join('; ');
}

export function setSessionCookie(res: VercelResponse, token: string): void {
  const cookie = buildSessionCookie(token);
  // Retire the older unprefixed browser cookie when the hosted profile upgrades.
  res.setHeader('Set-Cookie', isProduction()
    ? [cookie, 'mk_session=; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=0']
    : cookie);
}

export function clearSessionCookie(res: VercelResponse): void {
  const cookie = buildClearCookie();
  res.setHeader('Set-Cookie', isProduction()
    ? [cookie, 'mk_session=; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=0']
    : cookie);
}

// ---- Provider verification -----------------------------------------------

export interface VerifiedProfile {
  provider: 'google';
  providerUserId: string;
  email?: string;
  displayName?: string;
  photoUrl?: string;
}

const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

async function verifyGoogle(credential: string): Promise<VerifiedProfile> {
  const clientId = env('GOOGLE_OAUTH_CLIENT_ID');
  let sub: string | undefined;
  let email: unknown;
  let name: unknown;
  let picture: unknown;
  try {
    const { payload } = await jwtVerify(credential, googleJwks, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId,
    });
    sub = payload.sub;
    email = payload.email;
    name = payload.name;
    picture = payload.picture;
  } catch {
    throw new HttpError(401, 'invalid_credential', 'Google credential verification failed');
  }
  if (!sub) throw new HttpError(401, 'invalid_credential', 'Google token missing subject');
  return {
    provider: 'google',
    providerUserId: sub,
    email: typeof email === 'string' ? email : undefined,
    displayName: typeof name === 'string' ? name : undefined,
    photoUrl: typeof picture === 'string' ? picture : undefined,
  };
}

export async function verifyProvider(provider: string, credential: string): Promise<VerifiedProfile> {
  if (!credential) throw new HttpError(400, 'missing_credential', 'credential is required');
  if (provider === 'google') return verifyGoogle(credential);
  throw new HttpError(400, 'unsupported_provider', 'Only google is supported');
}

// ---- User upsert + session lookup ----------------------------------------

/** Create the user on first login; on return logins refresh email/photo but
 *  preserve any display name / mobile the user has since customized. */
export async function upsertUser(p: VerifiedProfile): Promise<Row> {
  const row = await queryOne(
    `INSERT INTO users (id, auth_provider, provider_user_id, email, display_name, photo_url)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (auth_provider, provider_user_id) DO UPDATE SET
       email = excluded.email,
       photo_url = excluded.photo_url,
       updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
     RETURNING *`,
    [newId('user'), p.provider, p.providerUserId, p.email ?? null, p.displayName ?? null, p.photoUrl ?? null],
  );
  if (!row) throw new HttpError(500, 'user_upsert_failed', 'Could not create user');
  return row;
}

export async function getSessionUser(req: VercelRequest): Promise<Row | null> {
  const token = req.cookies?.[cookieName()];
  if (!token) return null;
  const uid = await verifySessionToken(token);
  if (!uid) return null;
  return queryOne('SELECT * FROM users WHERE id = ? AND NOT EXISTS (SELECT 1 FROM revoked_sessions WHERE fingerprint = ?)', [uid, sessionFingerprint(token)]);
}

export async function requireUser(req: VercelRequest): Promise<Row> {
  const user = await getSessionUser(req);
  if (!user) throw new HttpError(401, 'unauthenticated', 'Sign in required');
  return user;
}
