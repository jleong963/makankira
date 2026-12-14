// Exercises the actual production browser shim with a synthetic restaurant menu. All
// assets must come from the local build; no third-party requests are allowed.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';
const root = resolve('build/web');
const types={'.js':'application/javascript','.wasm':'application/wasm','.gz':'application/gzip','.html':'text/html'};
const server=createServer(async(req,res)=>{
  if(req.url==='/menu-smoke'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><script src="/receipt_scan.js"></script>');return;}
  try{const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!path.startsWith(root+'/'))throw Error('invalid path');const bytes=await readFile(path);res.setHeader('Content-Type',types[extname(path)]??'application/octet-stream');res.end(bytes);}catch{res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  const origin=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  const page=await browser.newPage();const external=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/menu-smoke');
  const imageBytes=await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');canvas.width=800;canvas.height=500;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,800,500);ctx.fillStyle='black';ctx.font='32px monospace';
    ['MENU','NASI LEMAK RM 8.50','TEH TARIK 3.00','CHICKEN RICE'].forEach((line,i)=>ctx.fillText(line,26,45+i*65));
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  const text=await page.evaluate(bytes=>window.mkReadReceipt(new Uint8Array(bytes),'en'),imageBytes);
  assert.match(text,/NASI LEMAK RM 8\.50/i);assert.match(text,/TEH TARIK 3\.00/i);assert.match(text,/CHICKEN RICE/i);await page.evaluate(()=>{
    const button=document.createElement('button');
    button.textContent='Capture menu';
    button.onclick=()=>{window.captureResult=window.mkCaptureReceipt('en');};
    document.body.append(button);
  });
  const chooserPromise=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Capture menu'}).click();
  const chooser=await chooserPromise;
  await chooser.setFiles({name:'menu.png',mimeType:'image/png',buffer:Buffer.from(imageBytes)});
  const captured=await page.evaluate(()=>window.captureResult);
  assert.match(captured,/NASI LEMAK RM 8\.50/i);
  assert.match(captured,/CHICKEN RICE/i);
  assert.deepEqual(external,[]);console.log('Local browser OCR recognized synthetic restaurant menu; no third-party requests.');
}finally{if(browser)await browser.close();server.close();}
