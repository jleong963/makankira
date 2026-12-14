import 'dart:typed_data';

Future<String> readMenuImage(Uint8List bytes, String language) async =>
    throw UnsupportedError('Menu OCR is available on web.');
Future<String> captureMenuImage(String language) async =>
    throw UnsupportedError('Menu camera is available on web.');
