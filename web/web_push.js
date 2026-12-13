// Register ahead of the click so Safari can subscribe directly from a user gesture.
// No permission prompt or subscription occurs during preparation.
(function () {
  let registration = null;

  function publicKey(value) {
    if (!value) return null;
    try {
      const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
      const bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), c => c.charCodeAt(0));
      return bytes.length === 65 && bytes[0] === 4 ? bytes : null;
    } catch (_) { return null; }
  }

  function supported() {
    return window.isSecureContext && typeof window.Notification === 'function' &&
        typeof window.PushManager === 'function' && !!navigator.serviceWorker;
  }

  function waitForActivation(reg) {
    const worker = reg.installing || reg.waiting || reg.active;
    if (!worker) return Promise.resolve(false);
    if (worker.state === 'activated') return Promise.resolve(true);
    if (worker.state === 'redundant') return Promise.resolve(false);
    return new Promise(resolve => {
      let timeout;
      function finish(ok) {
        clearTimeout(timeout);
        worker.removeEventListener('statechange', changed);
        resolve(ok);
      }
      function changed() {
        if (worker.state === 'activated') finish(true);
        else if (worker.state === 'redundant') finish(false);
      }
      timeout = setTimeout(() => finish(false), 10000);
      worker.addEventListener('statechange', changed);
      changed();
    });
  }

  window.mkPrepareWebPush = async function (key) {
    registration = null;
    try {
      if (!supported() || !publicKey(key)) return false;
      const reg = await navigator.serviceWorker.register('push_sw.js');
      if (!await waitForActivation(reg) || !reg.pushManager) return false;
      registration = reg;
      return true;
    } catch (_) { return false; }
  };

  window.mkSubscribeWebPush = async function (key) {
    try {
      const applicationServerKey = publicKey(key);
      if (!supported() || !registration?.active || !applicationServerKey) return null;
      // subscribe() requests notification permission itself when needed. Do not
      // await registration or a separate permission dialog before this call.
      const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      const json = sub?.toJSON();
      if (![json?.endpoint, json?.keys?.p256dh, json?.keys?.auth].every(value => typeof value === 'string' && value.length > 0)) return null;
      return { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, userAgent: navigator.userAgent };
    } catch (_) { return null; }
  };
}());
