import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../api/api_client.dart';
import '../../l10n/app_localizations.dart';
import 'web_push.dart';
import '../../shared/language_menu.dart';

final prepareWebPushProvider = Provider<Future<bool> Function()>(
  (ref) => prepareWebPush,
);
final subscribeWebPushProvider =
    Provider<Future<Map<String, dynamic>?> Function()>(
      (ref) => subscribeWebPush,
    );

/// Screen 2C — notifications: email reminders note + Web Push opt-in.
class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() =>
      _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  bool _busy = false;
  bool _preparing = true;
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _prepare();
  }

  Future<void> _prepare() async {
    final ready = await ref.read(prepareWebPushProvider)();
    if (!mounted) return;
    setState(() {
      _ready = ready;
      _preparing = false;
    });
  }

  Future<void> _enable() async {
    if (!_ready || _busy) return;
    final l = AppLocalizations.of(context);
    setState(() => _busy = true);
    try {
      final sub = await ref.read(subscribeWebPushProvider)();
      if (!mounted) return;
      if (sub == null) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(l.webPushFailed)));
        return;
      }
      await ref
          .read(apiClientProvider)
          .postJson('/me/push-subscriptions', body: sub);
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l.webPushEnabled)));
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l.webPushFailed)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(l.notifications),
        actions: const [LanguageMenu()],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ListTile(
            leading: const Icon(Icons.email_outlined),
            title: Text(l.emailReminderNote),
          ),
          const SizedBox(height: 8),
          Text(l.webPushNote, style: Theme.of(context).textTheme.bodySmall),
          if (!_preparing && !_ready) ...[
            const SizedBox(height: 8),
            Text(l.webPushFailed, style: Theme.of(context).textTheme.bodySmall),
          ],
          const SizedBox(height: 16),
          FilledButton.icon(
            onPressed: !_ready || _busy ? null : _enable,
            icon: _busy || _preparing
                ? const SizedBox(
                    height: 18,
                    width: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.notifications_active_outlined),
            label: Text(l.enableWebPush),
          ),
        ],
      ),
    );
  }
}
