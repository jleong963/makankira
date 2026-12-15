import 'package:flutter_test/flutter_test.dart';
import 'package:makankira/features/menu/menu_photo_parser.dart';

void main() {
  test('priced and unpriced English, Malay and Chinese items', () {
    final items = parseMenuPhotoText(
      'MENU\nNasi Lemak RM 8.50\nTeh Tarik 3.00\n鸡饭 12.00\nChicken Rice\nMINUMAN\nSet A 2\nSST 6%\nAll prices subject to tax',
    );
    expect(items.map((x) => x.name), [
      'Nasi Lemak',
      'Teh Tarik',
      '鸡饭',
      'Chicken Rice',
      'Set A 2',
    ]);
    expect(items.map((x) => x.priceCents), [850, 300, 1200, null, null]);
  });
  test('currency, wide spacing, dot leaders, no price-only rows', () {
    final items = parseMenuPhotoText(
      'Milo RM 4\nRoti Canai     2\nMee Goreng .... 7.5\nRM 3.50\n4.50\nSoup 8.00    Tea 2.00',
    );
    expect(items.map((x) => x.name), [
      'Milo',
      'Roti Canai',
      'Mee Goreng',
      'Soup',
      'Tea',
    ]);
    expect(items.map((x) => x.priceCents), [400, 200, 750, 800, 200]);
  });
  test('integer sen validation', () {
    expect(menuPriceCents('12.30'), 1230);
    expect(menuPriceCents('0'), 0);
    for (final s in ['', '-2', '3.123', 'NaN', '2e3', '123456', '1,20']) {
      expect(menuPriceCents(s), isNull);
    }
  });
  test('price matrix with size headings and incomplete row does not guess', () {
    final items = parseMenuPhotoText(
      'DRINKS MENU\nItem Small Medium Large\nIced Tea 4.00 5.00 6.00\nCoffee 6.00 8.00',
    );
    expect(items.map((x) => x.name), [
      'Iced Tea (SMALL)',
      'Iced Tea (MEDIUM)',
      'Iced Tea (LARGE)',
      'Coffee (SMALL)',
      'Coffee (MEDIUM)',
      'Coffee (LARGE)',
    ]);
    expect(items.map((x) => x.priceCents), [400, 500, 600, null, null, null]);
  });
  test('standalone price and independent columns, no detached-column guess', () {
    final items = parseMenuPhotoText(
      'CAFE MENU\nLemon Tea\nRM 5.50\nSoup RM 8.00    Cake RM 9.00\nRice 2.00\nFried Rice\nChar Kway Teow\n10.00\n12.00',
    );
    expect(items.map((x) => x.name), [
      'Lemon Tea',
      'Soup',
      'Cake',
      'Rice',
      'Fried Rice',
      'Char Kway Teow',
    ]);
    expect(items.map((x) => x.priceCents), [550, 800, 900, 200, null, null]);
  });
  test('Han OCR spaces are removed without gluing English words', () {
    final items = parseMenuPhotoText(
      '鸡 饭 Chicken Rice RM 12.50\n柠 檬 茶 Lemon Tea RM 4.50',
    );
    expect(items.map((x) => x.name), ['鸡饭 Chicken Rice', '柠檬茶 Lemon Tea']);
    expect(items.map((x) => x.priceCents), [1250, 450]);
  });
  test('one-decimal and explicit whole prices split independent columns', () {
    final items = parseMenuPhotoText(
      'Soup RM 7.9    Cake RM 12    Tea MYR 3.5',
    );
    expect(items.map((x) => x.name), ['Soup', 'Cake', 'Tea']);
    expect(items.map((x) => x.priceCents), [790, 1200, 350]);
  });
  test('three languages in one menu retain names and optional prices', () {
    final items = parseMenuPhotoText(
      '鸡 饭 Nasi Ayam Chicken Rice    RM 12.50\n'
      'Teh Tarik    RM 3.50\n'
      '红茶    RM 10.90\n'
      'Mushroom Soup    RM 7.90\n'
      '白 饭 Rice',
    );
    expect(items.map((x) => x.name), [
      '鸡饭 Nasi Ayam Chicken Rice',
      'Teh Tarik',
      '红茶',
      'Mushroom Soup',
      '白饭 Rice',
    ]);
    expect(items.map((x) => x.priceCents), [1250, 350, 1090, 790, null]);
  });
}
