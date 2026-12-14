import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:makankira/api/api_client.dart';
import 'package:makankira/features/menu/menu_photo_import_screen.dart';

void main() {
  testWidgets(
    'review accepts blank price, allows correction and saves one batch',
    (tester) async {
      tester.view.physicalSize = const Size(1100, 1500);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      Map<String, dynamic>? saved;
      final api = ApiClient(
        client: MockClient((req) async {
          if (req.url.path.endsWith('/menu-images'))
            return http.Response('{"menuImages":[]}', 200);
          if (req.url.path.endsWith('/menu-items'))
            return http.Response(
              '{"menuItems":[{"id":"existing","name":"Nasi Lemak"}]}',
              200,
            );
          if (req.url.path.endsWith('/photo-import')) {
            saved = jsonDecode(req.body) as Map<String, dynamic>;
            return http.Response('{"added":1,"skipped":1}', 201);
          }
          return http.Response('{}', 404);
        }),
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [apiClientProvider.overrideWithValue(api)],
          child: const MaterialApp(home: MenuPhotoImportScreen(mealId: 'test')),
        ),
      );
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byType(TextField).first,
        'Nasi Lemak RM 8.50\nChiken Rice',
      );
      await tester.tap(find.text('Extract items from text'));
      await tester.pumpAndSettle();
      expect(find.text('Already in menu; will be skipped.'), findsOneWidget);
      expect(saved, isNull);
      final fields = find.byType(TextField);
      await tester.enterText(fields.at(3), 'Chicken Rice');
      await tester.enterText(fields.at(4), '-1');
      await tester.pumpAndSettle();
      final button = find.widgetWithText(
        FilledButton,
        'Add reviewed items to menu',
      );
      expect(tester.widget<FilledButton>(button).onPressed, isNull);
      await tester.enterText(fields.at(4), '');
      await tester.pumpAndSettle();
      expect(tester.widget<FilledButton>(button).onPressed, isNotNull);
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(saved?['items'], [
        {'name': 'Nasi Lemak', 'estimatedPriceCents': 850},
        {'name': 'Chicken Rice', 'estimatedPriceCents': null},
      ]);
    },
  );
}
