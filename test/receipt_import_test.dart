import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:makankira/api/api_client.dart';
import 'package:makankira/features/billing/receipt_import_screen.dart';

void main() {
  testWidgets('receipt review confirms matches, quantities and totals before apply', (tester) async {
    Map<String,dynamic>? applied;
    final api=ApiClient(client:MockClient((request) async {
      if(request.url.path.endsWith('/receipt/preview')) {
        return http.Response(jsonEncode({
          'lines':[{'name':'CHIKEN TERYAKI','qty':2,'totalCents':3000,'itemId':'chicken','score':0.9}],
          'items':[{'id':'chicken','name':'Chicken Teriyaki','qty':2,'participants':['Alice ×1','Bob ×1']}],
          'warnings':[],'taxCents':180,'serviceCents':300,'discountCents':0,'roundingCents':0,'totalCents':3480,
        }),200);
      }
      if(request.url.path.endsWith('/receipt/apply')) {applied=jsonDecode(request.body) as Map<String,dynamic>;return http.Response(jsonEncode({'taxCents':180,'serviceCents':300,'discountCents':0,'roundingCents':0,'totalCents':3480}),200);}
      return http.Response('{}',404);
    }));
    await tester.pumpWidget(ProviderScope(overrides:[apiClientProvider.overrideWithValue(api)],child:const MaterialApp(home:ReceiptImportScreen(mealId:'test'))));
    await tester.enterText(find.byType(TextField).first,'2 CHIKEN TERYAKI 30.00\nTotal 34.80');
    await tester.tap(find.text('Match receipt items'));await tester.pumpAndSettle();
    final check=find.byType(CheckboxListTile);await tester.scrollUntilVisible(check, 220, scrollable:find.byType(Scrollable).first);await tester.pumpAndSettle();
    final button=find.widgetWithText(FilledButton,'Apply receipt & calculate');
    await tester.scrollUntilVisible(button,100,scrollable:find.byType(Scrollable).first);expect(tester.widget<FilledButton>(button).onPressed,isNull);
    await tester.tap(check);await tester.pumpAndSettle();expect(tester.widget<FilledButton>(button).onPressed,isNotNull);
    await tester.tap(button);await tester.pumpAndSettle();expect(applied?['totalCents'],3480);expect((applied?['lines'] as List).first['itemId'],'chicken');
  });
}
