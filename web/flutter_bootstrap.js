{{flutter_js}}
{{flutter_build_config}}

// The root service-worker registration belongs to push_sw.js. Registering
// Flutter's generated offline worker here would replace the push handler on
// subsequent app launches and stop reminders (including for existing devices).
_flutter.loader.load();
