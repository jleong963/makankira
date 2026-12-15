import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:makankira/app/theme.dart';
import 'package:makankira/features/menu/menu_controller.dart';
import 'package:makankira/features/menu/menu_images_controller.dart';
import 'package:makankira/features/menu/menu_photo_import_screen.dart';

void main() {
  for (final width in [320.0, 390.0]) {
    testWidgets('menu review fields have breathing room at width $width', (
      tester,
    ) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = Size(width, 844);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            menuListProvider('test-meal').overrideWith((ref) async => []),
            menuImagesProvider('test-meal').overrideWith((ref) async => []),
          ],
          child: MaterialApp(
            theme: buildTheme(),
            home: const MenuPhotoImportScreen(mealId: 'test-meal'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final language = find.byType(DropdownButtonFormField<String>);
      expect(tester.state<FormFieldState<String>>(language).value, 'en');
      await tester.tap(language);
      await tester.pumpAndSettle();
      await tester.tap(find.text('EN + BM + 中文（简体）').last);
      await tester.pumpAndSettle();
      expect(tester.state<FormFieldState<String>>(language).value, 'mixed');
      expect(tester.takeException(), isNull);

      Finder field(String label) => find.byWidgetPredicate(
        (widget) =>
            widget is TextField && widget.decoration?.labelText == label,
      );

      final source = field('Extracted menu text (editable)');
      final scrollable = find
          .descendant(
            of: find.byType(ListView),
            matching: find.byType(Scrollable),
          )
          .first;
      await tester.scrollUntilVisible(source, 120, scrollable: scrollable);
      await tester.enterText(source, '鸡 饭 Nasi Ayam Chicken Rice RM 12.50');
      final extract = find.text('Extract items from text');
      await tester.ensureVisible(extract);
      await tester.tap(extract);
      await tester.pumpAndSettle();

      final name = field('Item name');
      final price = field('Estimated price (RM, optional)');
      await tester.scrollUntilVisible(price, 120, scrollable: scrollable);
      await tester.pumpAndSettle();
      expect(name, findsOneWidget);
      expect(
        tester.widget<TextField>(name).controller?.text,
        '鸡饭 Nasi Ayam Chicken Rice',
      );
      expect(
        tester.getRect(price).top - tester.getRect(name).bottom,
        greaterThanOrEqualTo(16),
      );
      expect(tester.widget<TextField>(price).controller?.text, '12.50');

      final save = find.widgetWithText(
        FilledButton,
        'Add reviewed items to menu',
      );
      await tester.scrollUntilVisible(save, 100, scrollable: scrollable);
      final add = find.ancestor(
        of: find.text('Add missing item'),
        matching: find.byWidgetPredicate((widget) => widget is OutlinedButton),
      );
      expect(
        tester.getRect(save).top - tester.getRect(add).bottom,
        greaterThanOrEqualTo(12),
      );
      expect(tester.takeException(), isNull);
    });
  }
}
