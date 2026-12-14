/** Receipt import: deterministic text parsing, fuzzy suggestions and an explicit,
 * fully reconciled, organizer-confirmed application. Receipt images stay on device. */
import { query, queryOne, batchWrite } from './db.js';
import { HttpError } from './http.js';
import { newId } from './ids.js';
import type { InStatement } from '@libsql/client';

export interface OrderedItem { id: string; name: string; code: string | null; qty: number; participants: string[] }
export interface ReceiptLine { name: string; qty: number; totalCents: number; itemId: string | null; score: number }
export interface ReceiptCharges { taxCents: number; serviceCents: number; discountCents: number; roundingCents: number; totalCents: number | null }
export interface ReceiptDraft extends ReceiptCharges { lines: ReceiptLine[]; items: OrderedItem[]; warnings: string[]; subtotalCents: number | null }
const aliases: Record<string,string> = {
  chkn:'chicken', chk:'chicken', chic:'chicken', chik:'chicken', chiken:'chicken',
  teri:'teriyaki', tery:'teriyaki', teriy:'teriyaki', teryaki:'teriyaki',
  veg:'vegetable', vege:'vegetable', vegs:'vegetable', veggies:'vegetable',
  frd:'fried', fryd:'fried', prwn:'prawn', prwns:'prawn',
};
const norm = (v: string) => v.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/(\p{Script=Han})\s+(?=\p{Script=Han})/gu, '$1').trim().split(' ').map(t=>Object.hasOwn(aliases,t)?aliases[t]!:t).join(' ');
export function editDistance(a: string, b: string): number {
  const x = [...a], y = [...b]; let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) { const row = [i]; for (let j = 1; j <= y.length; j++) row[j] = Math.min(row[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1)); prev = row; }
  return prev[y.length]!;
}
function tokenSimilarity(a:string,b:string):number {
  if(a===b)return 1;
  if(Math.min(a.length,b.length)>=2&&(a.startsWith(b)||b.startsWith(a)))return .88;
  const consonants=(v:string)=>v.replace(/[aeiou]/g,'');
  const ac=consonants(a),bc=consonants(b);
  if(Math.min(ac.length,bc.length)>=3){
    if(ac===bc)return .89;
    if(ac.startsWith(bc)||bc.startsWith(ac))return .85;
    if(Math.max(ac.length,bc.length)>=4&&editDistance(ac,bc)===1)return .79;
  }
  const edit=1-editDistance(a,b)/Math.max(a.length,b.length);
  return edit;
}
export function similarity(a0: string, b0: string): number {
  const a=norm(a0).slice(0,160),b=norm(b0).slice(0,160);if(!a||!b)return 0;if(a===b)return 1;
  const ac=a.replaceAll(' ',''),bc=b.replaceAll(' ','');
  const edit=1-editDistance(ac,bc)/Math.max(ac.length,bc.length);
  const at=a.split(' '),bt=b.split(' ');
  const initials=(parts:string[])=>parts.map(t=>t[0]).join('');
  if((at.length>=2&&bt.length===1&&b===initials(at))||(bt.length>=2&&at.length===1&&a===initials(bt)))return .86;
  // Symmetric token matching supports full-vs-abbreviated in either direction,
  // including two short forms. Keep all words significant (e.g. chicken vs beef).
  const tokens=at.length===bt.length?at.map((t,i)=>tokenSimilarity(t,bt[i]!)):[];
  const tokenScore=tokens.length && tokens.every(t=>t>=.55)?tokens.reduce((n,t)=>n+t,0)/tokens.length:0;
  return Math.max(edit,tokenScore);
}
function match(name: string, items: OrderedItem[]): { itemId: string | null; score: number } {
  const ranked = items.map(i => ({ id:i.id, score:Math.max(similarity(name,i.name), i.code && norm(i.code) === norm(name) ? 1 : 0) })).sort((a,b)=>b.score-a.score);
  const best = ranked[0]; const second = ranked[1];
  return { itemId: best && best.score >= .72 && (!second || best.score - second.score >= .12) ? best.id : null, score: best?.score ?? 0 };
}
// POS exports may print decimal commas, RM suffixes, and accounting negatives.
// Require two fractional digits, so dates, quantities and item codes aren't prices.
const money = /(?<![\d.,])(?:(?:RM|MYR)\s*)?([-−]?\s*(?:\d{1,3}(?:,\d{3})+\.\d{2}|\d{1,3}(?:\.\d{3})+,\d{2}|\d+[.,]\d{2})(?:[-−])?)(?![\d.,%])/gi;
function amountValue(token: string): number {
  const sign = /[-−]/.test(token) ? -1 : 1;
  const digits = token.replace(/\D/g, '');
  return sign * Number(digits);
}
function finalAmount(line: string): { index: number; value: number } | null {
  const value = [...line.matchAll(money)].at(-1);
  if (!value) return null;
  const rawStart = value.index!;
  const before = line.slice(0, rawStart);
  const after = line.slice(rawStart + value[0].length);
  if (!/^\s*(?:RM|MYR)?\s*(?:[A-Z*'’‘"]|\))?\s*$/i.test(after)) return null;
  const parenthetical = /\(\s*$/.test(before) && /\)\s*$/.test(after);
  const index = parenthetical ? before.lastIndexOf('(') : rawStart;
  return { index, value: amountValue(value[1]!) * (parenthetical && amountValue(value[1]!) > 0 ? -1 : 1) };
}
function stripColumnSeparator(s: string): string {
  return s.trim().replace(/[:=@|\s]+$/, '').trim();
}
type Columns = { trailingQty: boolean; leadingUnit: boolean };
function parseItem(label: string, value: number, columns: Columns, items: OrderedItem[]): ReceiptLine & { inconsistentUnit: boolean } {
  let qty = 1;
  let name = label;
  let inconsistentUnit = false;
  const unit = finalAmount(name);
  const hasUnit = unit != null && unit.index > 0;
  const withoutUnit = hasUnit ? stripColumnSeparator(name.slice(0, unit.index)) : name;
  // First prefer a whole known dish name ("Combo 2" or "2 Eggs").
  // A bare trailing number is quantity only with a column header or arithmetic evidence.
  if (match(withoutUnit, items).score !== 1) {
    const leading = withoutUnit.match(/^(\d+)\s*(?:[xX×]\s*|\s+)(.+)$/);
    const trailingExplicit = withoutUnit.match(/^(.*?)\s+[xX×]\s*(\d+)$/);
    const trailingBare = withoutUnit.match(/^(.*?)\s+(\d+)$/);
    if (leading) {
      qty = Number(leading[1]); name = leading[2]!.trim();
    } else if (trailingExplicit) {
      qty = Number(trailingExplicit[2]); name = trailingExplicit[1]!.trim();
    } else if (trailingBare && (columns.trailingQty ||
        (hasUnit && unit.value * Number(trailingBare[2]) === value &&
          match(trailingBare[1]!, items).itemId != null))) {
      qty = Number(trailingBare[2]); name = trailingBare[1]!.trim();
    }
  }
  if (hasUnit) {
    if (unit.value * qty === value) {
      if (name === label) name = withoutUnit;
    } else {
      inconsistentUnit = true;
      if (name === label) name = withoutUnit;
    }
  } else if (columns.leadingUnit) {
    // A heading explicitly declares that the unit price is before the item.
    const leadingUnit = name.match(/^((?:RM|MYR)?\s*\d+[.,]\d{2})\s+(.+)$/i);
    if (leadingUnit) {
      inconsistentUnit = amountValue(leadingUnit[1]!) * qty !== value;
      name = leadingUnit[2]!;
    }
  }
  const suggestion = match(name, items);
  return {name, qty, totalCents:value, itemId:inconsistentUnit ? null : suggestion.itemId, score:suggestion.score, inconsistentUnit};
}
const receiptMetadata = /^(cash|change|credit card|debit card|card|visa|mastercard|payment|paid|tender|balance|amount paid|tunai|baki|invoice|receipt|date|time|table|tel|terminal|tax id|ref)\b/;
const rateType = (key:string) => /^(sst|gst|vat|tax|service tax|sales tax|cukai)\b/.test(key) || /^(税|稅)/.test(key) ? 'tax' :
  /^(service charge|service chg|service fee|svc charge|svc chg|s charge|sc|caj perkhidmatan)\b/.test(key) || /^(服务费|服務費)/.test(key) ? 'service' : null;
const subtotalLabel = (key:string) => /^(?:sub\s*total|nett? before tax|jumlah kecil)\b/.test(key) || /^(小计|小計)/.test(key);
const grandTotalLabel = (key:string) => /^(?:grand total|net total|nett total|total due|total payable|amount due|amount payable|total|jumlah(?: keseluruhan)?|总计|總計|合计|合計|应付|應付)(?:\s+(?:rm|myr|incl(?:uding|usive)?(?:\s+\d+(?:\s+\d+)?)?(?:\s+(?:sst|gst|vat|tax))?))?$/.test(key);
const totalRank = (key:string) => /^(?:total (?:due|payable)|amount (?:due|payable)|应付|應付)/.test(key) ? 3 :
  /^(?:grand total|nett? total|jumlah keseluruhan)/.test(key) ? 2 : 1;
const summaryLabel = (key:string) => subtotalLabel(key) || grandTotalLabel(key) ||
  /^(total tax|total sst|total gst|tax total|jumlah cukai|total service charge|discount|promo|rebate|diskaun|rounding|round off|pembundaran)\b/.test(key) ||
  rateType(key) != null || /^(税|稅|服务费|服務費|折扣|舍入|四舍五入|四捨五入)/.test(key);
export function parseReceipt(text: string, items: OrderedItem[]): ReceiptDraft {
  const draft: ReceiptDraft = { lines:[], items, warnings:[], taxCents:0, serviceCents:0, discountCents:0, roundingCents:0, totalCents:null, subtotalCents:null };
  let taxTotal: number | null = null; let serviceTotal: number | null = null; let taxInclusive = false;
  const taxRates:number[]=[]; const serviceRates:number[]=[];
  const printedTotals = new Map<number, Set<number>>();
  const pending: string[] = [];
  let blankLines=0;
  const columns: Columns = { trailingQty:false, leadingUnit:false };
  for (const source of text.normalize('NFKC').split(/\r?\n/)) {
    // Boxed receipts and photo edges can be detected as vertical rules.
    const line=source.trim().replace(/^[|│¦©•]+\s*|\s*[|│¦]+$/g,'').trim();
    // Tesseract may insert a paragraph break inside a wrapped dish name.
    // Retain one blank only; the unique-match/arithmetic checks still apply.
    if (!line) { if(++blankLines>1)pending.length=0; continue; }
    blankLines=0;
    if(line.length>500){draft.warnings.push('Long receipt line omitted; check the original.');pending.length=0;continue;}
    const header=norm(line);
    const descriptionIndex=header.search(/\b(?:item|description|product|barang|nama)\b/);
    const qtyIndex=header.search(/\b(?:qty|quantity|kuantiti)\b/);
    if(descriptionIndex>=0 && qtyIndex>=0 && /\b(?:total|amount|amt|jumlah)\b/.test(header)){
      const unitIndex=header.search(/\b(?:unit price|unit|price|harga)\b/);
      columns.trailingQty=qtyIndex>descriptionIndex;
      columns.leadingUnit=unitIndex>=0 && unitIndex<descriptionIndex;
      pending.length=0; continue;
    }
    const rate=line.match(/^(.*?)\s*(\d+(?:[.,]\d+)?)\s*%\s*$/);
    if(rate){
      const kind=rateType(norm(rate[1]!));
      if(kind){const pct=Number(rate[2]!.replace(',', '.'));if(pct>=0&&pct<=100)(kind==='tax'?taxRates:serviceRates).push(pct);pending.length=0;continue;}
    }
    const end=finalAmount(line);
    if(!end){
      if(receiptMetadata.test(header) || !header){pending.length=0;continue;}
      // Only adjacent, non-metadata lines can continue a wrapped item or label.
      if(pending.length===2)pending.shift();
      pending.push(line);
      continue;
    }
    const value=end.value;
    if(!Number.isSafeInteger(value)||Math.abs(value)>100_000_000){draft.warnings.push('Receipt amount is out of range. Check the original.');pending.length=0;continue;}
    let name=stripColumnSeparator(line.slice(0,end.index));
    const preceding=pending.splice(0);
    if(!norm(name) && preceding.length && summaryLabel(norm(preceding.at(-1)!)))name=preceding.pop()!;
    const key=norm(name);
    if(receiptMetadata.test(key))continue;
    if(subtotalLabel(key)){draft.subtotalCents=value;continue;}
    if (/^(?:total tax|total sst|total gst|tax total|jumlah cukai)\b/.test(key)) { taxTotal=Math.abs(value); continue; }
    if (/^(?:sst|gst|vat|tax|service tax|sales tax|cukai|cukai perkhidmatan)\b/.test(key)||/^(税|稅)/.test(key)) { draft.taxCents+=Math.abs(value); if (/incl|inclusive|included/.test(key)) taxInclusive=true; continue; }
    if (/^(?:total service charge)\b/.test(key)) { serviceTotal=Math.abs(value); continue; }
    if (/^(?:service charge|service chg|service fee|svc charge|svc chg|s charge|sc|caj perkhidmatan)\b/.test(key)||/^(服务费|服務費)/.test(key)) { draft.serviceCents+=Math.abs(value); continue; }
    if (/^(?:discount|promo|rebate|diskaun)\b/.test(key)||/^折扣/.test(key)) { draft.discountCents+=Math.abs(value); continue; }
    if (/^(?:rounding|round off|rounding adjustment|pembundaran)\b/.test(key)||/^(舍入|四舍五入|四捨五入)/.test(key)) { draft.roundingCents+=value; continue; }
    if(grandTotalLabel(key)){
      const rank=totalRank(key);
      const values=printedTotals.get(rank)??new Set<number>(); values.add(value); printedTotals.set(rank,values);
      continue;
    }
    let best = parseItem(name,value,columns,items);
    // Only attach unpriced fragments if the combined label has a unique,
    // stronger match. Loose text (headers, modifiers, notes) isn't an item.
    for(let i=preceding.length-1;i>=0;i--){
      if(summaryLabel(norm(preceding[i]!)))break;
      const joined=stripColumnSeparator([...preceding.slice(i),name].join(' '));
      const candidate=parseItem(joined,value,columns,items);
      if(candidate.itemId && candidate.score>=.85 && (!best.itemId || candidate.score>best.score+.08))best=candidate;
    }
    if ((!key && !best.itemId) || best.qty<1 || !Number.isSafeInteger(best.qty) || value<0 || !norm(best.name)) {
      draft.warnings.push(`Check receipt line: ${line}`); continue;
    }
    if(best.inconsistentUnit)draft.warnings.push(`Check unit price and quantity: ${line}`);
    const {inconsistentUnit: _inconsistentUnit, ...receiptLine}=best;
    draft.lines.push(receiptLine);
  }
  if(printedTotals.size){
    const bestTotals=printedTotals.get(Math.max(...printedTotals.keys()))!;
    if(bestTotals.size===1)draft.totalCents=[...bestTotals][0]!;
    else draft.warnings.push('Conflicting printed totals. Enter the final receipt total before applying.');
  }
  if(taxTotal!=null){if(draft.taxCents!==0&&draft.taxCents!==taxTotal)draft.warnings.push('Tax breakdown differs from printed tax total.');draft.taxCents=taxTotal;}
  if(serviceTotal!=null)draft.serviceCents=serviceTotal;
  const base=draft.lines.reduce((n,l)=>n+l.totalCents,0);
  // Only infer a percentage-only amount when the printed grand total uniquely
  // reconciles. Different jurisdictions apply tax to different bases.
  if((taxRates.length||serviceRates.length)&&draft.totalCents!=null){
    const percent=(n:number,rates:number[])=>rates.reduce((v,r)=>v+Math.round(n*r/100),0);
    const serviceChoices=serviceRates.length?[base,base-draft.discountCents].map(n=>draft.serviceCents+percent(n,serviceRates)):[draft.serviceCents];
    const pairs=new Map<string,[number,number]>();
    for(const service of serviceChoices){const taxChoices=taxRates.length?[base,base+service,base-draft.discountCents,base+service-draft.discountCents].map(n=>draft.taxCents+percent(n,taxRates)):[draft.taxCents];for(const tax of taxChoices)if(base+service+tax-draft.discountCents+draft.roundingCents===draft.totalCents)pairs.set(`${tax}/${service}`,[tax,service]);}
    if(pairs.size===1){const [tax,service]=[...pairs.values()][0]!;draft.taxCents=tax;draft.serviceCents=service;draft.warnings.push('Percentage-only charges inferred from the printed total. Verify these amounts.');}
    else draft.warnings.push('Percentage-only charges could not be inferred uniquely. Enter the actual receipt amounts.');
  } else if(taxRates.length||serviceRates.length)draft.warnings.push('Enter the printed grand total and verify percentage-only charges.');
  if(taxInclusive || (draft.taxCents>0 && draft.totalCents===base+draft.serviceCents-draft.discountCents+draft.roundingCents)) {draft.warnings.push('Tax may already be included in item prices. Check the printed total; no extra tax added.');draft.taxCents=0;}
  if(draft.subtotalCents!=null && draft.subtotalCents!==base)draft.warnings.push('Printed subtotal differs from extracted items.');
  if(draft.totalCents==null && printedTotals.size===0)draft.warnings.push('No grand total found. Enter the printed total before applying.');
  if(!draft.lines.length)draft.warnings.push('No receipt items found. Edit the extracted text or enter items manually.');
  return draft;
}

export async function orderedItems(mealId: string): Promise<OrderedItem[]> {
  const rows=await query(`SELECT mi.id, mi.name, mi.item_code, oi.quantity, po.participant_name FROM order_items oi JOIN menu_items mi ON oi.menu_item_id=mi.id JOIN participant_orders po ON oi.participant_order_id=po.id WHERE po.meal_session_id=? AND mi.meal_session_id=? ORDER BY mi.name, po.participant_name`,[mealId,mealId]);
  const grouped=new Map<string,OrderedItem>();
  for(const row of rows){const id=String(row.id);const item=grouped.get(id)??{id,name:String(row.name),code:row.item_code==null?null:String(row.item_code),qty:0,participants:[]};item.qty+=Number(row.quantity);item.participants.push(`${row.participant_name} ×${row.quantity}`);grouped.set(id,item);}
  return [...grouped.values()];
}
function integer(v:unknown,label:string,allowNegative=false):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||Math.abs(v)>100_000_000||(!allowNegative&&v<0))throw new HttpError(400,'receipt_invalid',`Invalid ${label}`);return v;}
export function validateReceipt(input:Record<string,unknown>,items:OrderedItem[]){
  if(!Array.isArray(input.lines)||input.lines.length===0||input.lines.length>500)throw new HttpError(400,'receipt_invalid','Review the receipt items first');
  const grouped=new Map<string,{qty:number;unit:number}>();let subtotal=0;
  for(const raw of input.lines){const l=(raw??{}) as Record<string,unknown>;const item=items.find(i=>i.id===l.itemId);if(!item)throw new HttpError(400,'receipt_unmatched','Match every receipt line to an ordered item');const qty=integer(l.qty,'quantity');const total=integer(l.totalCents,'line total');if(qty<1||total%qty!==0)throw new HttpError(400,'receipt_unit_price','Quantity and line total must yield a whole-sen unit price');const unit=total/qty;const previous=grouped.get(item.id);if(previous&&previous.unit!==unit)throw new HttpError(400,'receipt_price_conflict',`Different prices for ${item.name}; split the order variants before importing`);grouped.set(item.id,{qty:qty+(previous?.qty??0),unit});subtotal+=total;}
  for(const item of items)if(grouped.get(item.id)?.qty!==item.qty)throw new HttpError(400,'receipt_quantity',`Receipt quantity for ${item.name} does not match ordered quantity (${item.qty})`);
  const tax=integer(input.taxCents,'tax');const service=integer(input.serviceCents,'service charge');const discount=integer(input.discountCents,'discount');const rounding=integer(input.roundingCents,'rounding',true);const total=integer(input.totalCents,'grand total');
  if(Math.abs(rounding)>5)throw new HttpError(400,'receipt_rounding','Only a small explicit rounding adjustment (up to 5 sen) is allowed');
  if(subtotal+tax+service-discount+rounding!==total)throw new HttpError(400,'receipt_mismatch','Items and charges must add up exactly to the printed grand total');
  return {grouped,tax,service,discount,rounding,total};
}
export async function applyReceipt(mealId:string,input:Record<string,unknown>){
  const meal=await queryOne('SELECT status FROM meal_sessions WHERE id=?',[mealId]);
  if(!meal||!['finalized','bill_entered','company_claim_applied'].includes(String(meal.status)))throw new HttpError(409,'receipt_locked','Finalize the orders before importing a receipt; payment-requested or closed meals cannot be imported');
  const existing=await queryOne("SELECT id FROM payment_results WHERE meal_session_id=? AND (payment_status!='pending' OR is_manual_override=1) LIMIT 1",[mealId]);
  if(existing)throw new HttpError(409,'receipt_locked','Receipt import cannot replace payment records that have been updated or manually overridden');
  const items=await orderedItems(mealId);const v=validateReceipt(input,items);
  const statements:InStatement[]=[...v.grouped].map(([id,p])=>({sql:"UPDATE menu_items SET actual_price_cents=?,updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=? AND meal_session_id=?",args:[p.unit,id,mealId]}));
  statements.push({sql:`INSERT INTO bill_adjustments(id,meal_session_id,tax_amount_cents,service_charge_amount_cents,discount_amount_cents,rounding_adjustment_cents,final_bill_amount_cents) VALUES(?,?,?,?,?,?,?) ON CONFLICT(meal_session_id) DO UPDATE SET tax_amount_cents=excluded.tax_amount_cents,service_charge_amount_cents=excluded.service_charge_amount_cents,discount_amount_cents=excluded.discount_amount_cents,rounding_adjustment_cents=excluded.rounding_adjustment_cents,final_bill_amount_cents=excluded.final_bill_amount_cents,updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now')`,args:[newId('bill'),mealId,v.tax,v.service,v.discount,v.rounding,v.total]});
  await batchWrite(statements);return {taxCents:v.tax,serviceCents:v.service,discountCents:v.discount,roundingCents:v.rounding,totalCents:v.total};
}
