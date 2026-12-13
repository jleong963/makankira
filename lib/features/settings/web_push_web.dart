import 'dart:js_interop';
import 'package:web/web.dart' as web;

/// Web Push public key, compiled in via --dart-define-from-file (safe to ship).
const vapidPublicKey = String.fromEnvironment('VAPID_PUBLIC_KEY');

@JS('mkPrepareWebPush')
external JSPromise<JSBoolean> _prepare(JSString key);

@JS('mkSubscribeWebPush')
external JSPromise<JSObject?> _subscribe(JSString key);

/// Prepares an active worker without requesting permission.
Future<bool> prepareWebPush() async {
  try {
    return (await _prepare(vapidPublicKey.toJS).toDart).toDart;
  } catch (_) {
    return false;
  }
}

/// Invoked immediately on the user's tap. Returns null when unavailable/denied.
Future<Map<String, dynamic>?> subscribeWebPush() async {
  try {
    final decoded = (await _subscribe(vapidPublicKey.toJS).toDart)?.dartify();
    return decoded is Map ? decoded.cast<String, dynamic>() : null;
  } catch (_) {
    return null;
  }
}

/// Fires the real system notification the organizer sees at the reminder time,
/// using the permission already granted via [subscribeWebPush] (it never
/// prompts). Returns true if shown, or false when notifications aren't permitted
/// or available. In that case the caller falls back to an in-app banner. Clicking it focuses the app and, best-effort,
/// opens [routePath] via the hash router.
bool showLocalNotification(String title, String body, [String? routePath]) {
  try {
    if (web.Notification.permission != 'granted') return false;
    final n = web.Notification(
      title,
      web.NotificationOptions(
        body: body,
        icon: 'icons/Icon-192.png',
        badge: 'icons/Icon-192.png',
      ),
    );
    n.onclick = (web.Event _) {
      try {
        web.window.focus();
        if (routePath != null) web.window.location.hash = routePath;
        n.close();
      } catch (_) {
        // best-effort — a missed focus/navigation is harmless
      }
    }.toJS;
    return true;
  } catch (_) {
    return false;
  }
}
