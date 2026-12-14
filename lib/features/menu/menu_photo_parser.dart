/// Conservative, deterministic menu extraction. Prices are optional estimates;
/// OCR suggestions are never persisted without an organizer's review.
class MenuPhotoItem {
  const MenuPhotoItem(this.name, this.priceCents);
  final String name;
  final int? priceCents;
}

final _price = RegExp(
  r'(?:\bRM\s*|\bMYR\s*|\b)\d{1,5}(?:[.,]\d{1,2})?(?:\s*(?:RM|MYR))?$',
  caseSensitive: false,
);
final _heading = RegExp(
  r'^(?:menu|food menu|drinks menu|mains?|main courses?|appeti[sz]ers?|starters?|desserts?|beverages?|drinks?|rice|noodles|sides?|breakfast|lunch|dinner|makanan|minuman|makanan ringan|pencuci mulut|菜单|主食|饮料|甜品|小吃|套餐)\s*[:：]?$',
  caseSensitive: false,
);
final _nonItem = RegExp(
  r'^(?:[*#]|(?:all prices|prices (?:are|include|exclude)|subject to|service charge|sst\b|tax\b|scan (?:our|the|to)|tel\b|phone\b|www\.|https?:|营业时间|价格以|另加))',
  caseSensitive: false,
);

/// Convert RM amounts exactly to sen without rounding a floating point number.
int? menuPriceCents(String value) {
  final v = value.trim();
  if (!RegExp(r'^\d{1,5}(?:\.\d{1,2})?$').hasMatch(v)) return null;
  final parts = v.split('.');
  return int.parse(parts[0]) * 100 +
      (parts.length == 2 ? int.parse(parts[1].padRight(2, '0')) : 0);
}

List<MenuPhotoItem> parseMenuPhotoText(String text) {
  final items = <MenuPhotoItem>[];
  for (final raw in text.split(RegExp(r'\r?\n'))) {
    // OCR often retains column spacing. Split independently priced columns
    // only where it has actually preserved a wide gap.
    final columns = raw
        .trim()
        .replaceAllMapped(
          RegExp(r'(\d[.,]\d{2})\s{2,}(?=\D)'),
          (m) => '${m[1]}\n',
        )
        .split('\n');
    for (final column in columns) {
      var line = column.trim().replaceAll(RegExp(r'^[•·▪●]\s*'), '');
      if (line.isEmpty || _heading.hasMatch(line) || _nonItem.hasMatch(line))
        continue;
      final match = _price.firstMatch(line);
      int? cents;
      if (match != null && match.start > 0) {
        final token = match.group(0)!;
        final prefix = line.substring(0, match.start);
        // A bare integer might be an item number, size or count. Require
        // currency, decimal notation, or clear column/dot-leader separation.
        if (RegExp(r'RM|MYR|[.,]', caseSensitive: false).hasMatch(token) ||
            RegExp(r'(?:\s{2,}|\.{2,}\s*)$').hasMatch(prefix)) {
          final number = token
              .replaceAll(RegExp(r'RM|MYR|\s', caseSensitive: false), '')
              .replaceAll(',', '.');
          cents = menuPriceCents(number);
          if (cents != null)
            line = prefix.replaceAll(RegExp(r'[\s.·…:：]+$'), '').trim();
        }
      }
      // Drop lines containing only standalone prices, symbols or digits.
      if (!RegExp(r'\p{L}', unicode: true).hasMatch(line) ||
          RegExp(r'^(?:RM|MYR)\s*\d', caseSensitive: false).hasMatch(line) ||
          _heading.hasMatch(line) ||
          _nonItem.hasMatch(line) ||
          line.length > 150)
        continue;
      items.add(MenuPhotoItem(line.replaceAll(RegExp(r'\s+'), ' '), cents));
      if (items.length == 100) return items;
    }
  }
  return items;
}
