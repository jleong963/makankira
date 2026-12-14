// Browser-real regression: generate several unrelated restaurant designs and
// optionally exercise a private real menu photo supplied by the developer.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright-core';
const root=resolve(process.env.OCR_TEST_ROOT||'build/web');
const types={'.js':'application/javascript','.wasm':'application/wasm','.gz':'application/gzip','.html':'text/html'};
const server=createServer(async(req,res)=>{
  if(req.url==='/menu-test'){
    res.setHeader('Content-Type','text/html');
    return res.end('<script src="/menu_layout.js"></script><script src="/receipt_scan.js"></script>');
  }
  try {
    const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
    if(!path.startsWith(root+'/'))throw Error('invalid path');
    res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');
    res.end(await readFile(path));
  }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}`;
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  const page=await browser.newPage();
  const external=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/menu-test');
  const result=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=960;c.height=540;const x=c.getContext('2d');
    x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';
    x.font='30px sans-serif';x.fillText('CAFE MENU',40,55);
    x.font='24px sans-serif';
    [['Nasi Lemak','RM 8.50'],['Teh Tarik','RM 3.00'],['Chicken Rice',''],['Curry Mee','RM 9.90']].forEach(([a,b],i)=>{x.fillText(a,40,110+i*65);if(b)x.fillText(b,530,110+i*65);});
    const blob=await new Promise(r=>c.toBlob(r,'image/png'));
    return JSON.parse(await window.mkReadMenu(new Uint8Array(await blob.arrayBuffer()),'en'));
  });
  console.log('Plain list:',result.text);
  assert.match(result.text,/Nasi Lemak.*8\.50/i);assert.match(result.text,/Chicken Rice/i);assert.match(result.text,/Curry Mee.*9\.90/i);
  const grid=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=1000;c.height=740;const x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    x.fillStyle='#f5efe9';x.fillRect(30,50,440,630);x.fillRect(530,50,440,630);
    for(const [left,title,desc,vals] of [[50,'Garden Burger','Grilled vegetables and sauce',['12.50','17.00','21.00']],[550,'Sizzling Tofu','Tofu with herbs and rice',['10.00','14.50','19.00']]]){
      x.fillStyle='#caad7c';x.fillRect(left,70,400,220);
      x.fillStyle='#111';x.font='bold 36px sans-serif';x.fillText(title,left,345);
      x.font='21px sans-serif';x.fillText(desc,left,395);
      ['Small','Medium','Large'].forEach((s,i)=>{x.font='20px sans-serif';x.fillText(s,left+i*130,460);x.fillText('RM',left+i*130,500);x.font='28px sans-serif';x.fillText(vals[i],left+i*130,550);});
    }
    const blob=await new Promise(r=>c.toBlob(r,'image/png'));
    return JSON.parse(await window.mkReadMenu(new Uint8Array(await blob.arrayBuffer()),'en'));
  });
  console.log('Independent card grid:',grid.text);
  assert.match(grid.text,/Garden Burger \(SMALL\).*12\.50/i);assert.match(grid.text,/Garden Burger \(LARGE\).*21\.00/i);assert.match(grid.text,/Sizzling Tofu \(MEDIUM\).*14\.50/i);
  const blackboard=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=1000;c.height=540;const x=c.getContext('2d');
    x.fillStyle='#242424';x.fillRect(0,0,c.width,c.height);x.fillStyle='#fff';x.font='26px sans-serif';
    [['Lemon Tea','RM 4.50'],['Mango Juice','RM 7.00'],['Choc Cake','RM 9.90']].forEach(([a,b],i)=>{x.fillText(a,40,90+i*90);x.fillText(b,420,90+i*90);});
    const blob=await new Promise(r=>c.toBlob(r,'image/png'));
    return JSON.parse(await window.mkReadMenu(new Uint8Array(await blob.arrayBuffer()),'en'));
  });
  console.log('Dark board:',blackboard.text);
  assert.match(blackboard.text,/Lemon Tea.*4\.50/i);assert.match(blackboard.text,/Choc Cake.*9\.90/i);
  const single=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=900;c.height=600;const x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    for(const [left,title,desc,price] of [[45,'Beef Ramen','Rich broth with noodles','RM 22.50'],[480,'Tofu Bowl','Steamed rice and tofu','RM 16.90']]){
      x.fillStyle='#efd8bb';x.fillRect(left,60,370,200);x.fillStyle='#111';
      x.font='bold 36px sans-serif';x.fillText(title,left,310);
      x.font='20px sans-serif';x.fillText(desc,left,355);
      x.font='26px sans-serif';x.fillText(price,left,410);
    }
    const blob=await new Promise(r=>c.toBlob(r,'image/png'));
    return JSON.parse(await window.mkReadMenu(new Uint8Array(await blob.arrayBuffer()),'en'));
  });
  console.log('Single price cards:',single.text);
  assert.match(single.text,/Beef Ramen.*22\.50/i);assert.match(single.text,/Tofu Bowl.*16\.90/i);
  if(process.argv[2]){
    const bytes=Array.from(await readFile(process.argv[2]));
    const actual=await page.evaluate(async b=>JSON.parse(await window.mkReadMenu(new Uint8Array(b),'en')),bytes);
    console.log('Real photo:',actual.text);
    // Private live regression, only when the original image is supplied.
    assert.match(actual.text,/Extra Saucy Wings \(4PCS\).*16\.9/i);
    assert.match(actual.text,/Extra Saucy Wings \(6PCS\).*22\.9/i);
    assert.match(actual.text,/Extra Saucy Wings \(12PCS\).*43\.9/i);
    assert.match(actual.text,/PERi-honey Yuzu Wings \(4PCS\).*17\.9/i);
    assert.match(actual.text,/PERi-honey Yuzu Wings \(6PCS\).*23\.9/i);
    assert.match(actual.text,/PERi-honey Yuzu Wings \(12PCS\).*45\.9/i);
    assert.match(actual.text,/PERi-PERi Wings \(12PCS\)(?:\n|$)/i);
    assert.match(actual.text,/Wing Roulette/i);
    assert.doesNotMatch(actual.text,/About Us|Snacks|Search our food/i);
    await page.evaluate(()=>{
      const b=document.createElement('button');b.textContent='Capture menu';b.onclick=()=>window.menuResult=window.mkCaptureMenu('en');document.body.append(b);
    });
    const pending=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Capture menu'}).click();const chooser=await pending;
    await chooser.setFiles({name:'menu.jpg',mimeType:'image/jpeg',buffer:Buffer.from(bytes)});
    const captured=await page.evaluate(async()=>JSON.parse(await window.menuResult));
    assert.equal(captured.text,actual.text);
  }
  assert.deepEqual(external,[]);console.log('Menu browser OCR and layout tests passed; all requests same-origin.');
}finally{if(browser)await browser.close();server.close();}
