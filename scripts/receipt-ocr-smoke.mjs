// Exercises the actual production browser shim with a synthetic receipt. All
// assets must come from the local build; no third-party requests are allowed.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';
const root = resolve('build/web');
const types={'.js':'application/javascript','.wasm':'application/wasm','.gz':'application/gzip','.html':'text/html'};
const server=createServer(async(req,res)=>{
  if(req.url==='/receipt-smoke'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><script src="/receipt_scan.js"></script>');return;}
  try{const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!path.startsWith(root+'/'))throw Error('invalid path');const bytes=await readFile(path);res.setHeader('Content-Type',types[extname(path)]??'application/octet-stream');res.end(bytes);}catch{res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  const origin=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  const page=await browser.newPage();const external=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/receipt-smoke');
  const text=await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');canvas.width=800;canvas.height=500;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,800,500);ctx.fillStyle='black';ctx.font='32px monospace';
    ['MAKAN KIRA TEST RECEIPT','2 CHIKEN TERYAKI 30.00','1 TEA 10.00','SUBTOTAL 40.00','SST 2.40','SERVICE CHARGE 4.00','TOTAL 46.40'].forEach((line,i)=>ctx.fillText(line,26,45+i*65));
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    return window.mkReadReceipt(new Uint8Array(await blob.arrayBuffer()),'en');
  });
  assert.match(text,/CHIKEN TERYAKI/i);assert.match(text,/46\.40/);assert.deepEqual(external,[]);console.log('Local browser OCR recognized synthetic receipt; no third-party requests.');
}finally{if(browser)await browser.close();server.close();}
