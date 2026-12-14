import 'package:flutter_test/flutter_test.dart';
import 'package:makankira/features/menu/menu_photo_parser.dart';

void main() {
  test('priced and unpriced English, Malay and Chinese items', () {
    final items = parseMenuPhotoText('MENU\nNasi Lemak RM 8.50\nTeh Tarik 3.00\n鸡饭 12.00\nChicken Rice\nMINUMAN\nSet A 2\nSST 6%\nAll prices subject to tax');
    expect(items.map((x) => x.name), ['Nasi Lemak', 'Teh Tarik', '鸡饭', 'Chicken Rice', 'Set A 2']);
    expect(items.map((x) => x.priceCents), [850,300,1200,null,null]);
  });
  test('currency, wide spacing, dot leaders, no price-only rows', () {
    final items = parseMenuPhotoText('Milo RM 4\nRoti Canai     2\nMee Goreng .... 7.5\nRM 3.50\n4.50\nSoup 8.00    Tea 2.00');
    expect(items.map((x) => x.name), ['Milo','Roti Canai','Mee Goreng','Soup','Tea']);
    expect(items.map((x) => x.priceCents), [400,200,750,800,200]);
  });
  test('integer sen validation', () {
    expect(menuPriceCents('12.30'),1230);
    expect(menuPriceCents('0'),0);
    for(final s in ['', '-2','3.123','NaN','2e3','123456','1,20']) { expect(menuPriceCents(s),isNull); }
  });
}
