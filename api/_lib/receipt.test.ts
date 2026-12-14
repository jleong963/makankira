import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import type { Row } from '@libsql/client';
import { setupTestDb } from './testdb.js';
import { applyReceipt, orderedItems, parseReceipt, similarity, validateReceipt, type OrderedItem } from './receipt.js';
import { upsertUser } from './auth.js';
import { createMeal } from './meals.js';
import { addMenuItem } from './menu.js';
import { createOrder } from './orders.js';
import { execute } from './db.js';
import { runCalculation } from './calculate.js';
const items:OrderedItem[]=[{id:'1',name:'Chicken Teriyaki',qty:2,code:null,participants:['Alice ×1','Bob ×1']},{id:'2',name:'Tea',qty:1,code:null,participants:['A ×1']}];
test('bidirectional abbreviated and misspelled names',()=>{
  for(const [a,b] of [['Chiken Teryaki','Chicken Teriyaki'],['Chkn Teri','Chicken Teriyaki'],['Chicken Teriyaki','Chkn Teri'],['Chkn Teri','Chic Tery'],['CT','Chicken Teriyaki'],['Chkn Teri','CT']] as const){assert.ok(similarity(a,b)>=.72,`${a} / ${b}: ${similarity(a,b)}`);assert.equal(similarity(a,b),similarity(b,a));}
  assert.ok(similarity('Beef Teriyaki','Chicken Teriyaki')<.72);
});
test('parse and reconcile multiple tax, service, discount and explicit rounding',()=>{
  const d=parseReceipt('2 CHIKEN TERYAKI 15.00 30.00\nTea 10.00\nSubtotal 40.00\nSST 2.40\nVAT 0.40\nService charge 4.00\nDiscount -1.00\nRounding -0.05\nGrand Total 45.75\nCash 50.00\nChange 4.25',items);
  assert.equal(d.lines.length,2);assert.equal(d.lines[0]?.itemId,'1');assert.equal(d.taxCents,280);assert.equal(d.serviceCents,400);assert.equal(d.discountCents,100);assert.equal(d.roundingCents,-5);assert.equal(validateReceipt({...d},items).total,4575);
});
test('ambiguous same names never auto-match; unmatched quantities and totals rejected',()=>{
  const d=parseReceipt('2 CHKN TERI 30.00\nTea 10.00\nTotal 40.00',[...items,{...items[0]!,id:'3',name:'Chicken Teriyaki'}]);assert.equal(d.lines[0]?.itemId,null);assert.throws(()=>validateReceipt({...d},items),/Match every/);
  const e=parseReceipt('1 Chicken Teriyaki 15.00\nTea 10.00\nTotal 25.00',items);assert.throws(()=>validateReceipt({...e},items),/quantity/);
  const m=parseReceipt('2 Chicken Teriyaki 30.00\nTea 10.00\nTotal 50.00',items);assert.throws(()=>validateReceipt({...m},items),/add up exactly/);
});
test('percentage-only tax and service are inferred from uniquely reconciled total',()=>{
  const d=parseReceipt('2 Chicken Teriyaki 30.00\nTea 10.00\nService charge 10%\nSST 6%\nTotal 46.64',items);assert.equal(d.taxCents,264);assert.equal(d.serviceCents,400);assert.equal(validateReceipt({...d},items).total,4664);
});
test('tax included in printed total is not charged twice',()=>{
  const d=parseReceipt('2 CHKN TERI 30.00\nTea 10.00\nSST included 2.40\nTotal 40.00',items);assert.equal(d.taxCents,0);assert.equal(validateReceipt({...d},items).total,4000);
});
let file:string;let org:Row;
before(async()=>{file=await setupTestDb();org=await upsertUser({provider:'google',providerUserId:'receipt-org',displayName:'Org'});});
after(()=>{try{rmSync(file,{force:true});}catch{}});
test('apply reviewed receipt prices and calculated participant shares; block payment stage', async()=>{
  const meal=await createMeal(org,{title:'Lunch',restaurantName:'R'});const id=String(meal.id);
  const ch=await addMenuItem(id,{name:'Chicken Teriyaki'});const tea=await addMenuItem(id,{name:'Tea'});
  await createOrder(id,{participantName:'Alice',mobileNumber:'0123456788',items:[{menuItemId:ch.id,quantity:1},{menuItemId:tea.id,quantity:1}]});
  await createOrder(id,{participantName:'Bob',mobileNumber:'0123456787',items:[{menuItemId:ch.id,quantity:1}]});
  await execute("UPDATE meal_sessions SET status='finalized' WHERE id=?",[id]);
  const orders=await orderedItems(id);const d=parseReceipt('2 Chkn Teri 30.00\nTea 10.00\nSST 2.40\nService charge 4.00\nTotal 46.40',orders);
  await applyReceipt(id,{...d});const result=await runCalculation(id);assert.equal(result.results.reduce((n,r)=>n+Number(r.total_due_cents),0),4640);assert.equal(Number(result.results.find(r=>r.participant_name==='Alice')?.total_due_cents),2900);assert.equal(Number(result.results.find(r=>r.participant_name==='Bob')?.total_due_cents),1740);
  await execute("UPDATE meal_sessions SET status='payment_requested' WHERE id=?",[id]);await assert.rejects(()=>applyReceipt(id,{...d}),/cannot be imported/);
});

test('wrapped thermal receipt joins only adjacent fragments that match ordered items',()=>{
  const d=parseReceipt([
    'RESTAURANT',
    'QTY DESCRIPTION UNIT PRICE AMOUNT',
    '2 CHICKEN',
    'TERIYAKI @ 15.00 30.00 T',
    'TEA',
    '10.00',
    'SUBTOTAL',
    '40.00',
    'SERVICE CHG 10% RM 4.00',
    'GST 6% RM 2.64',
    'ROUND OFF 0.04-',
    'AMOUNT PAYABLE',
    'RM 46.60',
    'CASH RM 50.00',
    'CHANGE RM 3.40',
  ].join('\n'),items);
  assert.deepEqual(d.lines.map(l=>[l.name,l.qty,l.totalCents,l.itemId]),[['CHICKEN TERIYAKI',2,3000,'1'],['TEA',1,1000,'2']]);
  assert.equal(d.subtotalCents,4000);
  assert.equal(d.roundingCents,-4);
  assert.equal(validateReceipt({...d},items).total,4660);
});

test('item-first POS columns, decimal commas and bracketed discount',()=>{
  const d=parseReceipt([
    'Description Qty Unit Price Amount',
    'Chicken Teriyaki 2 15,00 30,00',
    'Tea 1 10,00 10,00',
    'Jumlah kecil 40,00',
    'Caj perkhidmatan 4,00',
    'Cukai 2,64',
    'Diskaun (1,00)',
    'Pembundaran −0,04',
    'Jumlah keseluruhan 45,60 MYR',
  ].join('\n'),items);
  assert.deepEqual(d.lines.map(l=>[l.itemId,l.qty,l.totalCents]),[['1',2,3000],['2',1,1000]]);
  assert.equal(d.discountCents,100);
  assert.equal(validateReceipt({...d},items).total,4560);
});

test('unit-price-first headings and explicit trailing multipliers',()=>{
  const d=parseReceipt('Qty Unit Price Item Total\n2 15.00 Chicken Teriyaki 30.00\n1 10.00 Tea 10.00\nTotal 40.00',items);
  assert.deepEqual(d.lines.map(l=>[l.itemId,l.qty,l.totalCents]),[['1',2,3000],['2',1,1000]]);
  assert.equal(validateReceipt({...d},items).total,4000);
  const e=parseReceipt('Chicken Teriyaki ×2 @15.00 30.00\nTea x1 10.00\nTotal 40.00',items);
  assert.equal(validateReceipt({...e},items).total,4000);
});

test('does not use ambiguous wrapped labels, mismatched subtotal prices, or orphan amounts',()=>{
  const ambiguous=[...items,{...items[0]!,id:'3'}];
  const d=parseReceipt('2 CHICKEN\nTERIYAKI 30.00\nUnrelated line\n10.00\nTotal 40.00',ambiguous);
  assert.equal(d.lines.length,1);
  assert.equal(d.lines[0]?.itemId,null);
  assert.throws(()=>validateReceipt({...d},ambiguous),/Match every/);
  const e=parseReceipt('2 Chicken Teriyaki 14.00 30.00\nTea 10.00\nTotal 40.00',items);
  assert.equal(e.lines[0]?.itemId,null);
  assert.ok(e.warnings.some(w=>/unit price/.test(w)));
  assert.throws(()=>validateReceipt({...e},items),/Match every/);
});

test('numeric dish names and thousands grouping do not become quantities',()=>{
  const stock = [{...items[0]!,name:'Combo 2',qty:1},{...items[1]!,name:'2 Eggs',qty:1}];
  const d=parseReceipt('Combo 2 1,234.50\n2 Eggs 10.00\nGrand Total 1,244.50',stock);
  assert.deepEqual(d.lines.map(l=>[l.name,l.qty,l.totalCents,l.itemId]),[['Combo 2',1,123450,'1'],['2 Eggs',1,1000,'2']]);
  assert.equal(validateReceipt({...d},stock).total,124450);
});

test('final amount payable is preferred; conflicting same-rank totals require review',()=>{
  const d=parseReceipt('2 Chicken Teriyaki 30.00\nTea 10.00\nTotal 40.02\nAmount payable 40.00',items);
  assert.equal(validateReceipt({...d},items).total,4000);
  const e=parseReceipt('2 Chicken Teriyaki 30.00\nTea 10.00\nTotal 40.00\nTotal 44.00',items);
  assert.equal(e.totalCents,null);
  assert.ok(e.warnings.some(w=>/Conflicting printed totals/.test(w)));
  assert.throws(()=>validateReceipt({...e},items),/grand total/);
});

test('OCR paragraph break inside wrapped receipt name remains matchable',()=>{
  const d=parseReceipt('2 CHICKEN\n\nTERIYAKI 15.00 30.00\n\nTEA 10.00\nGRAND TOTAL 40.00',items);
  assert.deepEqual(d.lines.map(l=>[l.itemId,l.qty,l.totalCents]),[['1',2,3000],['2',1,1000]]);
  assert.equal(validateReceipt({...d},items).total,4000);
});

test('Chinese OCR spaces within names and summary labels are normalized',()=>{
  const stock=[{...items[0]!,name:'鸡饭',qty:2},{...items[1]!,name:'柠檬茶',qty:1}];
  const d=parseReceipt('2 鸡 饭 24.00\n柠檬 茶 5.00\n小 计 29.00\n服务 费 2.90\n税 1.74\n折扣 -1.00\n四 舍 五 入 -0.04\n总 计 32.60',stock);
  assert.deepEqual(d.lines.map(l=>[l.itemId,l.qty,l.totalCents]),[['1',2,2400],['2',1,500]]);
  assert.equal(d.subtotalCents,2900);
  assert.equal(validateReceipt({...d},stock).total,3260);
});

test('camera border specks are ignored without losing leading quantities',()=>{
  const d=parseReceipt('| CAFE\n© 2 Chicken Teriyaki 24.00│\n| Tea 5.00\n| SUBTOTAL 29.00\nSST 1.74\nTOTAL DUE 30.74 ‘',items);
  assert.deepEqual(d.lines.map(l=>[l.itemId,l.qty,l.totalCents]),[['1',2,2400],['2',1,500]]);
  assert.equal(validateReceipt({...d},items).total,3074);
});
