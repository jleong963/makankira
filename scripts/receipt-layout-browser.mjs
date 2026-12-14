// Run with node --import tsx scripts/receipt-layout-browser.mjs.
// Exercises the original browser-local OCR and the revised server parser
// together on independent synthetic receipt designs; never saves a bill.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';
import { parseReceipt, validateReceipt } from '../api/_lib/receipt.ts';
const root=resolve(process.env.OCR_TEST_ROOT||'build/web');
const types={'.js':'application/javascript','.wasm':'application/wasm','.gz':'application/gzip','.html':'text/html'};
const server=createServer(async(req,res)=>{
  if(req.url==='/receipt-test'){res.setHeader('Content-Type','text/html');return res.end('<script src="/receipt_scan.js"></script>');}
  try{const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!path.startsWith(root+'/'))throw Error('invalid path');res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(await readFile(path));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  const origin=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  const page=await browser.newPage();const external=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/receipt-test');
  const read=async rows=>page.evaluate(async rows=>{
    const c=document.createElement('canvas');c.width=980;c.height=rows.length*55+100;const x=c.getContext('2d');
    x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';x.font='27px monospace';
    for(let i=0;i<rows.length;i++)x.fillText(rows[i],30,50+i*55);
    const blob=await new Promise(r=>c.toBlob(r,'image/png'));
    return window.mkReadReceipt(new Uint8Array(await blob.arrayBuffer()),'en');
  },rows);
  const items=[{id:'1',name:'Grilled Chicken Rice',qty:2,code:null,participants:['A','B']},{id:'2',name:'Lemon Tea',qty:1,code:null,participants:['B']}];
  const wrapped=await read(['RESTAURANT BILL','2 GRILLED CHICKEN','RICE       12.00   24.00','LEMON TEA           5.00','SUBTOTAL            29.00','SST                 1.74','SERVICE CHARGE      2.90','DISCOUNT           -1.00','ROUNDING            -0.04','GRAND TOTAL         32.60']);
  console.log('Wrapped receipt:',wrapped);
  const a=parseReceipt(wrapped,items);assert.equal(validateReceipt(a,items).total,3260);
  const itemFirst=await read(['ITEM       QTY    UNIT    TOTAL','GRILLED CHICKEN RICE  2  12.00  24.00','LEMON TEA           1   5.00   5.00','SUBTOTAL                  29.00','SERVICE CHARGE             2.90','SERVICE TAX                1.91','TOTAL DUE                 33.81','CASH                      40.00','CHANGE                     6.19']);
  console.log('Item-first receipt:',itemFirst);
  const b=parseReceipt(itemFirst,items);assert.equal(validateReceipt(b,items).total,3381);
  assert.deepEqual(external,[]);console.log('Two browser OCR receipt formats reconciled exactly.');
}finally{if(browser)await browser.close();server.close();}
