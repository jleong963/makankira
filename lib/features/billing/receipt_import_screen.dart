import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../api/api_client.dart';
import '../../shared/formatters.dart';
import 'receipt_ocr.dart';

/// The review is deliberately separate from the bill form. No receipt image is
/// uploaded; extracted text is sent only to the app's own deterministic parser.
class ReceiptImportScreen extends ConsumerStatefulWidget {
  const ReceiptImportScreen({super.key, required this.mealId});
  final String mealId;
  @override
  ConsumerState<ReceiptImportScreen> createState() => _ReceiptImportScreenState();
}

String receiptText(BuildContext context, String en, String ms, String zh) {
  final language = Localizations.localeOf(context).languageCode;
  return language == 'ms' ? ms : language == 'zh' ? zh : en;
}

class _Line {
  _Line({required this.name, required this.itemId, required String quantity, required String amount, this.score = 0})
      : qty = TextEditingController(text: quantity), total = TextEditingController(text: amount);
  final String name;
  String? itemId;
  final double score;
  final TextEditingController qty, total;
  void dispose() { qty.dispose(); total.dispose(); }
}

class _ReceiptImportScreenState extends ConsumerState<ReceiptImportScreen> {
  final _text = TextEditingController();
  final _tax = TextEditingController(), _service = TextEditingController(), _discount = TextEditingController(), _rounding = TextEditingController(), _grandTotal = TextEditingController();
  List<Map<String,dynamic>> _items = [];
  List<_Line> _lines = [];
  List<String> _warnings = [];
  String? _error;
  bool _busy = false, _reviewed = false, _hasPreview = false;
  String tr(String en,String ms,String zh)=>receiptText(context,en,ms,zh);
  @override
  void dispose() {
    for(final c in [_text,_tax,_service,_discount,_rounding,_grandTotal]) {c.dispose();}
    for(final l in _lines) {l.dispose();}
    super.dispose();
  }
  void _invalidate() => setState(() { _reviewed=false; _error=null; });
  Future<void> _scan({required bool camera}) async {
    final locale=Localizations.localeOf(context).languageCode;
    setState((){_busy=true;_error=null;});
    try {
      String text;
      if(camera){text=await captureReceiptImage(locale).timeout(const Duration(minutes:3));}
      else {
        final picked=await FilePicker.pickFiles(type:FileType.image,withData:true);
        if(picked==null||picked.files.isEmpty)return;
        final bytes=picked.files.single.bytes;
        if(bytes==null)throw StateError('Could not read image.');
        if(bytes.length>15*1024*1024)throw StateError('Receipt image exceeds 15 MB.');
        text=await readReceiptImage(bytes,locale).timeout(const Duration(minutes:3));
      }
      if(!mounted||text.trim().isEmpty)return;
      _text.text=text;
      await _parse();
    }catch(e){if(mounted)setState(()=>_error='$e');}
    finally{if(mounted)setState(()=>_busy=false);}
  }
  Future<void> _parse() async {
    if(_text.text.trim().isEmpty)return;
    setState((){_busy=true;_error=null;_reviewed=false;_hasPreview=false;});
    try{
      final d=await ref.read(apiClientProvider).postJson('/meals/${widget.mealId}/receipt/preview',body:{'text':_text.text});
      if(!mounted)return;
      final items=(d['items'] as List).cast<Map<String,dynamic>>();
      final lines=(d['lines'] as List).cast<Map<String,dynamic>>().map((x)=>_Line(name:x['name'] as String,itemId:x['itemId'] as String?,quantity:'${x['qty']}',amount:centsToInput((x['totalCents'] as num).toInt()),score:(x['score'] as num).toDouble())).toList();
      for(final l in _lines){l.dispose();}
      setState((){
        _items=items;_lines=lines;_warnings=(d['warnings'] as List).cast<String>();
        _tax.text=centsToInput((d['taxCents'] as num).toInt());_service.text=centsToInput((d['serviceCents'] as num).toInt());_discount.text=centsToInput((d['discountCents'] as num).toInt());
        _rounding.text=((d['roundingCents'] as num).toInt()/100).toStringAsFixed(2);_grandTotal.text=centsToInput((d['totalCents'] as num?)?.toInt());
        _hasPreview=true;
      });
    }catch(e){if(mounted)setState(()=>_error='$e');}
    finally{if(mounted)setState(()=>_busy=false);}
  }
  int? _money(TextEditingController c, {bool mustEnter = false}) {
    final text=c.text.trim();
    if(text.isEmpty)return mustEnter?null:0;
    if(!RegExp(r'^\d+(?:\.\d{1,2})?$').hasMatch(text))return null;
    return parseRMToCents(text);
  }
  int? get _roundingAmount {final text=_rounding.text.trim();if(!RegExp(r'^-?\d+(?:\.\d{1,2})?$').hasMatch(text))return null;final v=double.tryParse(text);if(v==null||!v.isFinite)return null;return (v*100).round();}
  int get _subtotal=>_lines.fold(0,(n,l)=>n+(_money(l.total)??0));
  int? get _difference {
    final amounts=[_money(_tax),_money(_service),_money(_discount),_roundingAmount,_money(_grandTotal, mustEnter:true)];
    if(amounts.any((v)=>v==null))return null;
    return _subtotal+amounts[0]!+amounts[1]!-amounts[2]!+amounts[3]!-amounts[4]!;
  }
  Map<String,int> get _quantities {
    final result=<String,int>{};for(final l in _lines){if(l.itemId!=null)result.update(l.itemId!, (v)=>v+(int.tryParse(l.qty.text)??0),ifAbsent:()=>int.tryParse(l.qty.text)??0);}return result;
  }
  bool get _canApply {
    if(!_hasPreview||_lines.isEmpty||!_reviewed||_difference!=0||_roundingAmount==null||_roundingAmount!.abs()>5)return false;
    final units=<String,int>{};
    for(final l in _lines){final qty=int.tryParse(l.qty.text);final total=_money(l.total);if(l.itemId==null||qty==null||qty<1||total==null||total<0||l.total.text.trim().isEmpty||total%qty!=0)return false;final unit=total~/qty;if(units[l.itemId]!=null&&units[l.itemId]!=unit)return false;units[l.itemId!]=unit;}
    final quantities=_quantities;
    return _items.isNotEmpty&&_items.every((i)=>quantities[i['id']]==i['qty']);
  }
  Future<void> _apply() async {
    if(!_canApply)return;
    setState((){_busy=true;_error=null;});
    try{
      final r=await ref.read(apiClientProvider).postJson('/meals/${widget.mealId}/receipt/apply',body:{
        'lines':_lines.map((l)=>{'itemId':l.itemId,'qty':int.parse(l.qty.text),'totalCents':_money(l.total)}).toList(),
        'taxCents':_money(_tax),'serviceCents':_money(_service),'discountCents':_money(_discount),'roundingCents':_roundingAmount,'totalCents':_money(_grandTotal, mustEnter:true),
      });
      if(mounted)Navigator.pop(context,r);
    }catch(e){if(mounted)setState(()=>_error='$e');}
    finally{if(mounted)setState(()=>_busy=false);}
  }
  Widget _amount(TextEditingController c,String label,{bool signed=false})=>TextField(controller:c,enabled:!_busy,onChanged:(_)=>_invalidate(),decoration:InputDecoration(labelText:label),keyboardType:TextInputType.numberWithOptions(decimal:true,signed:signed));
  @override
  Widget build(BuildContext context){
    final theme=Theme.of(context);final qtys=_quantities;
    return Scaffold(appBar:AppBar(title:Text(tr('Scan receipt','Imbas resit','扫描收据'))),body:Center(child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:760),child:ListView(padding:const EdgeInsets.all(16),children:[
      Text(tr('Take or upload a clear receipt photo. Recognition happens on this device. Review all amounts before applying.','Ambil atau muat naik foto resit yang jelas. Pengecaman berlaku pada peranti ini. Semak semua amaun sebelum memohon.','拍摄或上传清晰收据照片。文字识别在本设备进行。应用前请核对所有金额。')),
      const SizedBox(height:12),Wrap(spacing:10,runSpacing:8,children:[
        FilledButton.icon(onPressed:_busy?null:()=>_scan(camera:true),icon:const Icon(Icons.photo_camera_outlined),label:Text(tr('Take photo','Ambil foto','拍照'))),
        OutlinedButton.icon(onPressed:_busy?null:()=>_scan(camera:false),icon:const Icon(Icons.upload_file),label:Text(tr('Upload photo','Muat naik foto','上传照片'))),
      ]),if(_busy)const LinearProgressIndicator(),
      const SizedBox(height:16),TextField(controller:_text,enabled:!_busy,minLines:4,maxLines:10,onChanged:(_)=>setState((){_hasPreview=false;_reviewed=false;}),decoration:InputDecoration(labelText:tr('Receipt text (editable)','Teks resit (boleh disunting)','收据文字（可编辑）'),hintText:'2 CHIKEN TERYAKI 30.00\nSERVICE CHARGE 3.00\nTOTAL 33.00',border:const OutlineInputBorder())),
      const SizedBox(height:8),OutlinedButton.icon(onPressed:_busy?null:_parse,icon:const Icon(Icons.fact_check_outlined),label:Text(tr('Match receipt items','Padankan item resit','匹配收据项目'))),
      if(_hasPreview)...[
        const SizedBox(height:12),Text(tr('Review matches','Semak padanan','检查匹配'),style:theme.textTheme.titleLarge),
        Text(tr('Choose the correct ordered item for every line. Quantity is the number ordered; amount is the full receipt-line amount.','Pilih item pesanan yang betul untuk setiap baris. Kuantiti ialah bilangan pesanan; amaun ialah jumlah baris resit.','逐行选择正确的已点餐品。数量为点餐数量，金额为收据该行总额。')),
        for(final w in _warnings)ListTile(dense:true,leading:Icon(Icons.warning_amber,color:theme.colorScheme.tertiary),title:Text(w)),
        for(final l in _lines)Card(key:ObjectKey(l),child:Padding(padding:const EdgeInsets.all(12),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
          Row(children:[Expanded(child:Text(l.name,style:theme.textTheme.titleSmall)),IconButton(onPressed:_busy?null:(){setState((){_lines.remove(l);_reviewed=false;});l.dispose();},icon:const Icon(Icons.delete_outline),tooltip:tr('Remove line','Buang baris','删除行'))]),
          DropdownButtonFormField<String>(initialValue:l.itemId,isExpanded:true,decoration:InputDecoration(labelText:tr('Ordered item','Item pesanan','已点餐品')),items:[for(final i in _items)DropdownMenuItem(value:i['id'] as String,child:Text('${i['name']} ×${i['qty']}',overflow:TextOverflow.ellipsis))],onChanged:_busy?null:(v){setState((){l.itemId=v;_reviewed=false;});}),
          if(l.itemId!=null && l.score>0 && l.score<1) Text(tr('Check suggested match','Semak padanan cadangan','核对建议匹配'),style:theme.textTheme.bodySmall),
          if(l.itemId!=null)Text((_items.firstWhere((i)=>i['id']==l.itemId)['participants'] as List).join(', '),style:theme.textTheme.bodySmall),
          Row(children:[Expanded(child:TextField(controller:l.qty,enabled:!_busy,onChanged:(_)=>_invalidate(),decoration:InputDecoration(labelText:tr('Quantity','Kuantiti','数量')),keyboardType:TextInputType.number)),const SizedBox(width:10),Expanded(child:_amount(l.total,tr('Line total (RM)','Jumlah baris (RM)','行总额 (RM)')))]),
        ]))),
        OutlinedButton.icon(onPressed:_busy?null:(){setState((){_lines.add(_Line(name:tr('New line','Baris baharu','新行'),itemId:null,quantity:'1',amount:''));_reviewed=false;});},icon:const Icon(Icons.add),label:Text(tr('Add missing line','Tambah baris yang tiada','添加缺失行'))),
        const SizedBox(height:8),Text(tr('Order quantity check','Semakan kuantiti','数量核对'),style:theme.textTheme.titleMedium),
        for(final i in _items)ListTile(dense:true,leading:Icon(qtys[i['id']]==i['qty']?Icons.check_circle_outline:Icons.warning_amber),title:Text('${i['name']}'),subtitle:Text((i['participants'] as List).join(', ')),trailing:Text('${qtys[i['id']]??0}/${i['qty']}')),
        const SizedBox(height:12),Text(tr('Receipt totals','Jumlah resit','收据总额'),style:theme.textTheme.titleLarge),
        Text('${tr('Item subtotal','Subjumlah item','餐品小计')}: ${formatRM(_subtotal)}'),
        Row(children:[Expanded(child:_amount(_tax,tr('Tax (RM)','Cukai (RM)','税额 (RM)'))),const SizedBox(width:10),Expanded(child:_amount(_service,tr('Service (RM)','Caj servis (RM)','服务费 (RM)')))]),
        Row(children:[Expanded(child:_amount(_discount,tr('Discount (RM)','Diskaun (RM)','折扣 (RM)'))),const SizedBox(width:10),Expanded(child:_amount(_rounding,tr('Rounding (RM)','Pembundaran (RM)','舍入 (RM)'),signed:true))]),
        _amount(_grandTotal,tr('Printed grand total (RM)','Jumlah akhir pada resit (RM)','收据最终总额 (RM)')),
        const SizedBox(height:8),Text(_difference==0?tr('Totals reconcile.','Jumlah sepadan.','总额一致。'):'${tr('Difference','Perbezaan','差额')}: ${_difference==null?'—':formatRM(_difference!)}',style:TextStyle(color:_difference==0?theme.colorScheme.primary:theme.colorScheme.error)),
        CheckboxListTile(value:_reviewed,onChanged:_busy?null:(v)=>setState(()=>_reviewed=v??false),title:Text(tr('I checked the receipt, all matches and charges.','Saya telah menyemak resit, semua padanan dan caj.','我已核对收据、匹配项和费用。')),controlAffinity:ListTileControlAffinity.leading),
        FilledButton(onPressed:_busy||!_canApply?null:_apply,child:Text(tr('Apply receipt & calculate','Guna resit & kira','应用收据并计算'))),
        if(!_canApply)Text(tr('All ordered quantities and the final total must match. Different unit prices for the same item require separate menu items. Finalize orders before applying.','Kuantiti pesanan dan jumlah akhir mesti sepadan. Harga seunit berbeza memerlukan item menu berasingan. Muktamadkan pesanan sebelum memohon.','订单数量与最终总额必须一致。同一餐品如有不同单价，请使用独立菜单项。应用前请先确认订单。'),style:theme.textTheme.bodySmall),
      ],
      if(_error!=null)Padding(padding:const EdgeInsets.all(8),child:Text(_error!,style:TextStyle(color:theme.colorScheme.error))),
    ]))));
  }
}
