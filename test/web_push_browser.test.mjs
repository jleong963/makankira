import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const script = readFileSync(new URL('../web/web_push.js', import.meta.url), 'utf8');
const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url');
const expected = {endpoint: 'https://web.push.apple.com/test', p256dh: 'public', auth: 'auth', userAgent: 'test browser'};

function browser({ supported = true, registrationFails = false, subscribeFails = false, malformed = false } = {}) {
  let registrations = 0, subscriptions = 0;
  const scope = {
    isSecureContext: true,
    navigator: { userAgent: expected.userAgent, serviceWorker: { async register(path) {
      registrations++;
      assert.equal(path, 'push_sw.js');
      if (registrationFails) throw new Error('registration unavailable');
      return { active: {state: 'activated'}, pushManager: { subscribe(options) {
        subscriptions++;
        assert.equal(options.userVisibleOnly, true);
        assert.equal(options.applicationServerKey.length, 65);
        assert.equal(options.applicationServerKey[0], 4);
        if (subscribeFails) return Promise.reject(new Error('permission denied'));
        return Promise.resolve({ toJSON() { return { endpoint: expected.endpoint, keys: { p256dh: 'public', auth: malformed ? '' : 'auth' } }; } });
      } } };
    } } },
    atob, Uint8Array, setTimeout, clearTimeout,
    ...(supported ? { Notification: function () {}, PushManager: function () {} } : {}),
  };
  scope.window = scope;
  runInNewContext(script, scope);
  return { scope, registrations: () => registrations, subscriptions: () => subscriptions };
}

test('unsupported browser (including ordinary iOS tabs) does not register or prompt', async () => {
  const b = browser({ supported: false });
  assert.equal(await b.scope.mkPrepareWebPush(key), false);
  assert.equal(await b.scope.mkSubscribeWebPush(key), null);
  assert.equal(b.registrations(), 0);
  assert.equal(b.subscriptions(), 0);
});
test('missing or invalid public key does not register or prompt', async () => {
  const b = browser();
  assert.equal(await b.scope.mkPrepareWebPush(''), false);
  assert.equal(await b.scope.mkPrepareWebPush('not-a-key'), false);
  assert.equal(b.registrations(), 0);
});
test('ready Home Screen/browser registers first, then subscribes during the click', async () => {
  const b = browser();
  assert.equal(await b.scope.mkPrepareWebPush(key), true);
  assert.equal(b.subscriptions(), 0);
  const pending = b.scope.mkSubscribeWebPush(key);
  assert.equal(b.subscriptions(), 1, 'subscribe must run synchronously before awaiting anything');
  assert.deepEqual(JSON.parse(JSON.stringify(await pending)), expected);
});
test('registration failure safely prevents subscription', async () => {
  const b = browser({ registrationFails: true });
  assert.equal(await b.scope.mkPrepareWebPush(key), false);
  assert.equal(await b.scope.mkSubscribeWebPush(key), null);
  assert.equal(b.subscriptions(), 0);
});
test('denied permission returns null; malformed subscription does not reach API', async () => {
  for (const flags of [{ subscribeFails: true }, { malformed: true }]) {
    const b = browser(flags);
    assert.equal(await b.scope.mkPrepareWebPush(key), true);
    assert.equal(await b.scope.mkSubscribeWebPush(key), null);
  }
});

test('push worker takes over legacy scope and displays every incoming reminder', async () => {
  const handlers = new Map();
  let skipped = false, shown;
  const self = {
    addEventListener(name, handler) { handlers.set(name, handler); },
    skipWaiting() { skipped = true; return Promise.resolve(); },
    registration: { showNotification(title, options) { shown = { title, body: options.body }; return Promise.resolve(); } },
  };
  const worker = readFileSync(new URL('../web/push_sw.js', import.meta.url), 'utf8');
  runInNewContext(worker, { self });
  handlers.get('install')({ waitUntil() {} });
  assert.equal(skipped, true);
  let displayed;
  handlers.get('push')({ data: { json: () => ({ title: 'Order reminder', body: 'Test meal' }) }, waitUntil(promise) { displayed = promise; } });
  await displayed;
  assert.deepEqual(shown, { title: 'Order reminder', body: 'Test meal' });
});
