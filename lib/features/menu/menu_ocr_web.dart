import 'dart:js_interop';
import 'dart:typed_data';

@JS('mkReadMenu')
external JSPromise<JSString> _read(JSUint8Array bytes, JSString language);
@JS('mkCaptureMenu')
external JSPromise<JSString> _capture(JSString language);
Future<String> readMenuImage(Uint8List bytes, String language) async =>
    (await _read(bytes.toJS, language.toJS).toDart).toDart;
Future<String> captureMenuImage(String language) async =>
    (await _capture(language.toJS).toDart).toDart;
