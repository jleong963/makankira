import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertUploadType, validateFileKind } from './files.js';

test('QR/menu images must be PNG/JPG/JPEG/WebP', () => {
  assert.doesNotThrow(() => assertUploadType('duitnow_qr', 'image/png'));
  assert.doesNotThrow(() => assertUploadType('menu_image', 'image/webp'));
  assert.throws(() => assertUploadType('duitnow_qr', 'application/pdf'));
  // non-image kinds are not constrained here
  assert.doesNotThrow(() => assertUploadType('menu_excel', 'application/octet-stream'));
});

test('validateFileKind accepts known kinds and rejects others', () => {
  assert.equal(validateFileKind('menu_image'), 'menu_image');
  assert.throws(() => validateFileKind('bogus'));
});

test('private storage requires dedicated credentials; OIDC uses function request context', async () => {
  const { privateBlobOptions } = await import('./files.js');
  const key = Symbol.for('@vercel/request-context');
  const globals = globalThis as unknown as Record<symbol, unknown>;
  const old = globals[key];
  const prior = Object.fromEntries(['PRIVATE_BLOB_STORE_ID','PRIVATE_BLOB_READ_WRITE_TOKEN','BLOB_READ_WRITE_TOKEN','VERCEL_OIDC_TOKEN'].map(k=>[k,process.env[k]]));
  try {
    for (const k of Object.keys(prior)) delete process.env[k];
    delete globals[key];
    process.env.BLOB_READ_WRITE_TOKEN = 'legacy-public-fixture';
    await assert.rejects(() => privateBlobOptions(),/Private file storage/);
    process.env.PRIVATE_BLOB_STORE_ID = 'store_fixture';
    await assert.rejects(() => privateBlobOptions(),/OIDC authorization/);
    globals[key] = {get: () => ({headers:{'x-vercel-oidc-token':'fixture-runtime-oidc'}})};
    assert.deepEqual(await privateBlobOptions(), {storeId:'store_fixture',oidcToken:'fixture-runtime-oidc'});
  } finally {
    if (old === undefined) delete globals[key]; else globals[key] = old;
    for (const [k,v] of Object.entries(prior)) { if (v === undefined) delete process.env[k]; else process.env[k]=v; }
  }
});
