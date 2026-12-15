import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;

import '../../api/models.dart';
import 'menu_ocr.dart';
import 'menu_controller.dart';
import 'menu_images_controller.dart';
import 'menu_photo_parser.dart';

String menuScanText(BuildContext context, String en, String ms, String zh) {
  final code = Localizations.localeOf(context).languageCode;
  return code == 'ms'
      ? ms
      : code == 'zh'
      ? zh
      : en;
}

class MenuPhotoImportScreen extends ConsumerStatefulWidget {
  const MenuPhotoImportScreen({super.key, required this.mealId});
  final String mealId;

  @override
  ConsumerState<MenuPhotoImportScreen> createState() =>
      _MenuPhotoImportScreenState();
}

class _DraftItem {
  _DraftItem(MenuPhotoItem item)
    : name = TextEditingController(text: item.name),
      price = TextEditingController(
        text: item.priceCents == null
            ? ''
            : (item.priceCents! / 100).toStringAsFixed(2),
      );
  final TextEditingController name, price;
  void dispose() {
    name.dispose();
    price.dispose();
  }

  bool get valid =>
      name.text.trim().isNotEmpty &&
      name.text.trim().length <= 150 &&
      (price.text.trim().isEmpty || menuPriceCents(price.text) != null);
}

class _MenuPhotoImportScreenState extends ConsumerState<MenuPhotoImportScreen> {
  final _text = TextEditingController();
  final _rows = <_DraftItem>[];
  String? _language;
  bool _busy = false;
  bool _sourceChanged = false;
  String? _error;
  String? _rawScanText;

  String tr(String en, String ms, String zh) =>
      menuScanText(context, en, ms, zh);
  String get _ocrLanguage =>
      _language ?? Localizations.localeOf(context).languageCode;

  @override
  void dispose() {
    _text.dispose();
    for (final row in _rows) {
      row.dispose();
    }
    super.dispose();
  }

  void _parse() {
    for (final row in _rows) {
      row.dispose();
    }
    _rows
      ..clear()
      ..addAll(parseMenuPhotoText(_text.text).map(_DraftItem.new));
    setState(() => _sourceChanged = false);
  }

  Future<void> _scan({bool camera = false, MenuImage? attached}) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      String result;
      if (attached != null) {
        // Only images already attached to this owned meal; OCR stays local.
        final response = await http.get(Uri.base.resolve(attached.url));
        if (response.statusCode != 200)
          throw StateError('Photo is unavailable');
        result = await readMenuImage(response.bodyBytes, _ocrLanguage);
      } else if (camera) {
        result = await captureMenuImage(_ocrLanguage);
      } else {
        final selected = await FilePicker.pickFiles(
          type: FileType.image,
          withData: true,
        );
        if (selected == null || selected.files.isEmpty) return;
        final bytes = selected.files.single.bytes;
        if (bytes == null) throw StateError('Photo could not be opened');
        result = await readMenuImage(bytes, _ocrLanguage);
      }
      if (!mounted) return;
      if (result.trim().isEmpty) {
        setState(
          () => _error = tr(
            'No text found. Try a clearer photo or enter items manually.',
            'Tiada teks ditemui. Cuba foto yang lebih jelas atau masukkan item secara manual.',
            '未识别到文字。请尝试更清晰的照片或手动输入。',
          ),
        );
        return;
      }
      final scan = jsonDecode(result) as Map<String, dynamic>;
      final extracted = scan['text'] as String? ?? '';
      if (extracted.trim().isEmpty) {
        setState(
          () => _error = tr(
            'No menu text found. Try a clearer photo.',
            'Tiada teks menu ditemui. Cuba foto yang lebih jelas.',
            '未识别菜单文字。请尝试更清晰的照片。',
          ),
        );
        return;
      }
      _rawScanText = scan['raw'] as String?;
      _text.text = extracted;
      _parse();
    } catch (_) {
      if (mounted)
        setState(
          () => _error = tr(
            'Could not read this photo. Try a clear JPG or PNG, or type the menu text.',
            'Foto tidak dapat dibaca. Cuba JPG atau PNG yang jelas, atau taip teks menu.',
            '无法读取照片。请尝试清晰的 JPG 或 PNG，或输入菜单文字。',
          ),
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _save() async {
    if (_busy ||
        _sourceChanged ||
        _rows.isEmpty ||
        !_rows.every((r) => r.valid))
      return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await ref.read(menuRepositoryProvider).importPhotoItems(
        widget.mealId,
        [
          for (final row in _rows)
            {
              'name': row.name.text.trim(),
              'estimatedPriceCents': menuPriceCents(row.price.text),
            },
        ],
      );
      if (!mounted) return;
      Navigator.pop(context, result);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final photos =
        ref.watch(menuImagesProvider(widget.mealId)).asData?.value ??
        const <MenuImage>[];
    final existing =
        ref.watch(menuListProvider(widget.mealId)).asData?.value ??
        const <MenuItem>[];
    final existingNames = existing
        .map((i) => i.name.trim().toLowerCase())
        .toSet();
    return Scaffold(
      appBar: AppBar(
        title: Text(tr('Scan menu photo', 'Imbas foto menu', '扫描菜单照片')),
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 760),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                tr(
                  'Take a photo or select a screenshot of a menu. Fill the frame with clear text. Tilt laminated menus away from reflections; crop out browser controls or background if needed. Recognition stays on this device. Review all items and prices before adding them.',
                  'Ambil foto atau pilih tangkapan skrin menu. Pastikan teks jelas dan memenuhi bingkai. Condongkan menu berlamina untuk mengelakkan pantulan cahaya; potong kawalan pelayar atau latar jika perlu. Pengecaman dibuat pada peranti ini. Semak semua item dan harga sebelum menambahnya.',
                  '拍摄菜单或选择菜单截图。请保持文字清晰并充满画面。调整覆膜菜单的拍摄角度以避开反光，必要时裁掉浏览器界面或背景。识别在本设备完成。添加前请核对所有餐品和价格。',
                ),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: ['en', 'ms', 'zh', 'mixed'].contains(_ocrLanguage)
                    ? _ocrLanguage
                    : 'en',
                decoration: InputDecoration(
                  labelText: tr('Menu language', 'Bahasa menu', '菜单语言'),
                ),
                items: const [
                  DropdownMenuItem(value: 'en', child: Text('English')),
                  DropdownMenuItem(
                    value: 'ms',
                    child: Text('Bahasa Melayu + English'),
                  ),
                  DropdownMenuItem(value: 'zh', child: Text('中文（简体）+ English')),
                  DropdownMenuItem(
                    value: 'mixed',
                    child: Text(
                      'EN + BM + 中文（简体）',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ],
                onChanged: _busy
                    ? null
                    : (value) => setState(() => _language = value),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  FilledButton.icon(
                    onPressed: _busy ? null : () => _scan(camera: true),
                    icon: const Icon(Icons.photo_camera_outlined),
                    label: Text(tr('Take photo', 'Ambil foto', '拍照')),
                  ),
                  OutlinedButton.icon(
                    onPressed: _busy ? null : () => _scan(),
                    icon: const Icon(Icons.upload_file),
                    label: Text(tr('Upload photo', 'Muat naik foto', '上传照片')),
                  ),
                ],
              ),
              if (photos.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text(
                  tr(
                    'Or scan an attached menu photo',
                    'Atau imbas foto menu yang dilampirkan',
                    '或扫描已附加的菜单照片',
                  ),
                ),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (var i = 0; i < photos.length; i++)
                      OutlinedButton.icon(
                        onPressed: _busy
                            ? null
                            : () => _scan(attached: photos[i]),
                        icon: const Icon(Icons.image_outlined),
                        label: Text('${tr("Photo", "Foto", "照片")} ${i + 1}'),
                      ),
                  ],
                ),
              ],
              if (_busy)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 12),
                  child: LinearProgressIndicator(),
                ),
              if (_rawScanText != null)
                ExpansionTile(
                  title: Text(
                    tr(
                      'View original OCR text',
                      'Lihat teks OCR asal',
                      '查看原始识别文字',
                    ),
                  ),
                  children: [
                    Padding(
                      padding: const EdgeInsets.all(12),
                      child: SelectableText(_rawScanText!),
                    ),
                  ],
                ),
              const SizedBox(height: 16),
              TextField(
                controller: _text,
                onChanged: (_) => setState(() => _sourceChanged = true),
                enabled: !_busy,
                minLines: 3,
                maxLines: 8,
                decoration: InputDecoration(
                  labelText: tr(
                    'Extracted menu text (editable)',
                    'Teks menu (boleh disunting)',
                    '识别菜单文字（可编辑）',
                  ),
                  hintText: 'Nasi Lemak RM 8.50\nTeh Tarik 3.00\nChicken Rice',
                  border: const OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: _busy ? null : _parse,
                icon: const Icon(Icons.list_alt),
                label: Text(
                  tr(
                    'Extract items from text',
                    'Ekstrak item daripada teks',
                    '从文字提取餐品',
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                tr('Review menu items', 'Semak item menu', '核对菜单餐品'),
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 8),
              Text(
                tr(
                  'Blank prices are allowed, including unreadable prices. Imported prices are estimates only. Existing names will be skipped, not overwritten. Rename size variants before saving.',
                  'Harga yang tidak jelas boleh dikosongkan. Harga import adalah anggaran sahaja. Nama sedia ada dilangkau, bukan ditulis ganti. Namakan semula variasi saiz sebelum menyimpan.',
                  '无法识别的价格可留空。导入价格仅为预估价。已有名称会跳过，不会覆盖。不同规格请先改名再保存。',
                ),
              ),
              const SizedBox(height: 12),
              for (final row in _rows)
                Card(
                  key: ObjectKey(row),
                  margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: row.name,
                                enabled: !_busy,
                                onChanged: (_) => setState(() {}),
                                decoration: InputDecoration(
                                  labelText: tr(
                                    'Item name',
                                    'Nama item',
                                    '餐品名称',
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            IconButton(
                              onPressed: _busy
                                  ? null
                                  : () {
                                      setState(() => _rows.remove(row));
                                      row.dispose();
                                    },
                              icon: const Icon(Icons.delete_outline),
                              tooltip: tr('Remove', 'Buang', '移除'),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        TextField(
                          controller: row.price,
                          enabled: !_busy,
                          onChanged: (_) => setState(() {}),
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: InputDecoration(
                            labelText: tr(
                              'Estimated price (RM, optional)',
                              'Harga anggaran (RM, pilihan)',
                              '预估价格（RM，可选）',
                            ),
                            errorText:
                                row.price.text.trim().isNotEmpty &&
                                    menuPriceCents(row.price.text) == null
                                ? tr(
                                    'Enter a valid price',
                                    'Masukkan harga yang sah',
                                    '请输入有效价格',
                                  )
                                : null,
                          ),
                        ),
                        if (existingNames.contains(
                          row.name.text.trim().toLowerCase(),
                        ))
                          Text(
                            tr(
                              'Already in menu; will be skipped.',
                              'Sudah dalam menu; akan dilangkau.',
                              '菜单已存在，将跳过。',
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              if (_rows.isNotEmpty) const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: _busy || _rows.length >= 100
                    ? null
                    : () => setState(
                        () => _rows.add(
                          _DraftItem(const MenuPhotoItem('', null)),
                        ),
                      ),
                icon: const Icon(Icons.add),
                label: Text(
                  tr('Add missing item', 'Tambah item yang tiada', '添加遗漏餐品'),
                ),
              ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed:
                    _busy ||
                        _sourceChanged ||
                        _rows.isEmpty ||
                        !_rows.every((r) => r.valid)
                    ? null
                    : _save,
                child: Text(
                  tr(
                    'Add reviewed items to menu',
                    'Tambah item disemak ke menu',
                    '将核对餐品添加到菜单',
                  ),
                ),
              ),
              if (_error != null)
                Text(
                  _error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
