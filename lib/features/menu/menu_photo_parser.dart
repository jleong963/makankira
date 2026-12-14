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
  r'^(?:[\p{L}\s]{1,35} menu|menu|food menu|drinks menu|mains?|main courses?|appeti[sz]ers?|starters?|desserts?|beverages?|drinks?|rice|noodles|sides?|breakfast|lunch|dinner|makanan|minuman|makanan ringan|pencuci mulut|菜单|主食|饮料|甜品|小吃|套餐)\s*[:：]?$',
  caseSensitive: false,
  unicode: true,
);
final _nonItem = RegExp(
  r'^(?:[*#]|(?:about us$|our menu$|search (?:our|the) (?:food )?menu|all prices|prices (?:are|include|exclude)|subject to|service charge|sst\b|tax\b|scan (?:our|the|to)|tel\b|phone\b|www\.|https?:|营业时间|价格以|另加))',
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

final _variantLabel = RegExp(
  r'^(?:S|M|L|XL|SMALL|MEDIUM|LARGE|REGULAR|JUMBO|SINGLE|DOUBLE|HALF|WHOLE|\d{1,3}(?:PCS?|PAX|G|ML|OZ))$',
  caseSensitive: false,
);
final _standalone = RegExp(
  r'^(?:(?:RM|MYR)\s*)?\d{1,5}(?:[.,]\d{1,2})?$',
  caseSensitive: false,
);
bool _clearStandalone(String value) =>
    _standalone.hasMatch(value.trim()) &&
    RegExp(r'RM|MYR|[.,]', caseSensitive: false).hasMatch(value);
int? _standaloneCents(String value) => menuPriceCents(
  value
      .replaceAll(RegExp(r'RM|MYR|\s', caseSensitive: false), '')
      .replaceAll(',', '.'),
);

List<MenuPhotoItem> parseMenuPhotoText(String text) {
  final items = <MenuPhotoItem>[];
  final source = text.split(RegExp(r'\r?\n'));
  List<String> variants = [];
  int? previousUnpriced;
  for (var row = 0; row < source.length; row++) {
    final raw = source[row].trim();
    if (raw.isEmpty) {
      previousUnpriced = null;
      continue;
    }
    final words = raw.split(RegExp(r'\s+'));
    final labels = words.reversed
        .takeWhile((w) => _variantLabel.hasMatch(w))
        .toList()
        .reversed
        .toList();
    // A visible size header (e.g. Small Medium Large) establishes a price
    // matrix. It is not itself an item. No guesses when the row is incomplete.
    if (labels.length >= 2 && labels.toSet().length == labels.length) {
      variants = labels.map((v) => v.toUpperCase()).toList();
      previousUnpriced = null;
      continue;
    }
    if (_clearStandalone(raw)) {
      final next = row + 1 < source.length ? source[row + 1].trim() : '';
      // A standalone price directly below one item is plausible, but a
      // detached column of amounts is ambiguous and must not be assigned.
      if (previousUnpriced != null && !_clearStandalone(next)) {
        final prior = items[previousUnpriced];
        items[previousUnpriced] = MenuPhotoItem(
          prior.name,
          _standaloneCents(raw),
        );
      }
      previousUnpriced = null;
      continue;
    }
    if (_heading.hasMatch(raw) || _nonItem.hasMatch(raw)) {
      variants = [];
      previousUnpriced = null;
      continue;
    }
    if (variants.isNotEmpty) {
      final matches = RegExp(
        r'(?:(?:RM|MYR)\s*)?\d{1,5}(?:[.,]\d{1,2})?(?=\s|$)',
        caseSensitive: false,
      ).allMatches(raw).toList();
      final trailing = <Match>[];
      var end = raw.length;
      for (final m in matches.reversed) {
        if (raw.substring(m.end, end).trim().isNotEmpty) break;
        trailing.insert(0, m);
        end = m.start;
      }
      if (trailing.isNotEmpty && trailing.length <= variants.length) {
        final name = raw.substring(0, trailing.first.start).trim();
        if (name.isNotEmpty && RegExp(r'\p{L}', unicode: true).hasMatch(name)) {
          for (var j = 0; j < variants.length && items.length < 100; j++) {
            // Only exact, complete matrices are mapped by column position.
            final cents = trailing.length == variants.length
                ? _standaloneCents(trailing[j].group(0)!)
                : null;
            items.add(MenuPhotoItem('$name (${variants[j]})', cents));
          }
          previousUnpriced = null;
          if (items.length == 100) return items;
          continue;
        }
      }
      variants = [];
    }
    // OCR often retains column spacing. Split independently priced columns
    // only where it has actually preserved a wide gap.
    final columns = raw
        .replaceAllMapped(
          RegExp(
            r'((?:(?:RM|MYR)\s*\d{1,5}(?:[.,]\d{1,2})?|\d[.,]\d{1,2}))\s{2,}(?=\D)',
            caseSensitive: false,
          ),
          (m) => '${m[1]}\n',
        )
        .split('\n');
    previousUnpriced = null;
    for (final column in columns) {
      var line = column.trim().replaceAll(RegExp(r'^[•·▪●]\s*'), '');
      if (line.isEmpty || _heading.hasMatch(line) || _nonItem.hasMatch(line))
        continue;
      final match = _price.firstMatch(line);
      int? cents;
      if (match != null && match.start > 0) {
        final token = match.group(0)!;
        final prefix = line.substring(0, match.start);
        if (RegExp(r'RM|MYR|[.,]', caseSensitive: false).hasMatch(token) ||
            RegExp(r'(?:\s{2,}|\.{2,}\s*)$').hasMatch(prefix)) {
          cents = _standaloneCents(token);
          if (cents != null)
            line = prefix.replaceAll(RegExp(r'[\s.·…:：]+$'), '').trim();
        }
      }
      if (!RegExp(r'\p{L}', unicode: true).hasMatch(line) ||
          RegExp(r'^(?:RM|MYR)\s*\d', caseSensitive: false).hasMatch(line) ||
          (cents == null && _heading.hasMatch(line)) ||
          _nonItem.hasMatch(line) ||
          line.length > 150)
        continue;
      items.add(
        MenuPhotoItem(
          line
              .replaceAll(RegExp(r'\s+'), ' ')
              .replaceAllMapped(
                RegExp(r'(\p{Script=Han})\s+(?=\p{Script=Han})', unicode: true),
                (m) => m[1]!,
              ),
          cents,
        ),
      );
      if (columns.length == 1 && cents == null)
        previousUnpriced = items.length - 1;
      if (items.length == 100) return items;
    }
  }
  return items;
}
