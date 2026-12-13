import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:makankira/api/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:makankira/features/settings/locale_controller.dart';
import 'package:makankira/features/settings/notifications_screen.dart';
import 'package:makankira/l10n/app_localizations.dart';

void main() {
  testWidgets('unavailable push is disabled with Home Screen guidance', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          locale: Locale('en'),
          home: NotificationsScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final button = find.widgetWithText(
      FilledButton,
      'Enable notifications on this device',
    );
    expect(button, findsOneWidget);
    expect(tester.widget<FilledButton>(button).onPressed, isNull);
    expect(find.textContaining('Add to Home Screen'), findsOneWidget);
    expect(
      find.textContaining('when email delivery is configured'),
      findsOneWidget,
    );
    expect(find.textContaining('Null check operator'), findsNothing);
  });
  testWidgets(
    'enabled browser saves subscription and shows success only after API response',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final subscription = <String, dynamic>{
        'endpoint': 'https://web.push.apple.com/test',
        'p256dh': 'key',
        'auth': 'auth',
      };
      Map<String, dynamic>? sent;
      final api = ApiClient(
        client: MockClient((request) async {
          expect(request.method, 'POST');
          expect(request.url.path, endsWith('/me/push-subscriptions'));
          sent = jsonDecode(request.body) as Map<String, dynamic>;
          return http.Response('{}', 201);
        }),
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            prepareWebPushProvider.overrideWithValue(() async => true),
            subscribeWebPushProvider.overrideWithValue(
              () async => subscription,
            ),
            apiClientProvider.overrideWithValue(api),
          ],
          child: const MaterialApp(
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            locale: Locale('en'),
            home: NotificationsScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final button = find.widgetWithText(
        FilledButton,
        'Enable notifications on this device',
      );
      expect(tester.widget<FilledButton>(button).onPressed, isNotNull);
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(sent, subscription);
      expect(find.text('Notifications enabled on this device'), findsOneWidget);
    },
  );

  testWidgets('denied permission shows friendly message without an API write', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    var writes = 0;
    final api = ApiClient(
      client: MockClient((_) async {
        writes++;
        return http.Response('{}', 500);
      }),
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          prepareWebPushProvider.overrideWithValue(() async => true),
          subscribeWebPushProvider.overrideWithValue(() async => null),
          apiClientProvider.overrideWithValue(api),
        ],
        child: const MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          locale: Locale('en'),
          home: NotificationsScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(
      find.widgetWithText(FilledButton, 'Enable notifications on this device'),
    );
    await tester.pumpAndSettle();
    expect(writes, 0);
    expect(find.text("Couldn't enable notifications here."), findsOneWidget);
    expect(find.text('Notifications enabled on this device'), findsNothing);
  });
}
