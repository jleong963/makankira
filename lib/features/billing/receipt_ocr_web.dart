import 'dart:js_interop';
import 'dart:typed_data';
@JS('mkReadReceipt')
external JSPromise<JSString> _read(JSUint8Array bytes, JSString language);
@JS('mkCaptureReceipt')
external JSPromise<JSString> _capture(JSString language);
Future<String> readReceiptImage(Uint8List bytes, String language) async => (await _read(bytes.toJS, language.toJS).toDart).toDart;
Future<String> captureReceiptImage(String language) async => (await _capture(language.toJS).toDart).toDart;
