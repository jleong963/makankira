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
