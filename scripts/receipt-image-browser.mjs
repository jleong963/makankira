// Fictional receipts rendered in Chromium and scanned using production-local
// assets. Run npm run prepare:ocr, then node --import tsx scripts/receipt-image-browser.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';
import { parseReceipt, validateReceipt } from '../api/_lib/receipt.ts';
const root=resolve(process.env.OCR_TEST_ROOT || 'web');
const types={'.js':'application/javascript','.wasm':'application/wasm','.gz':'application/gzip','.html':'text/html'};
const server=createServer(async(req,res)=>{
  if(req.url==='/receipt-image-test'){res.setHeader('Content-Type','text/html');return res.end('<script src="/receipt_scan.js"></script>');}
  try {
    const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
    if(!path.startsWith(root+'/'))throw Error('invalid path');
    res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');
    res.end(await readFile(path));
  }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const items=[
  {id:'1',name:'Grilled Chicken Rice',qty:2,code:null,participants:['A','B']},
  {id:'2',name:'Lemon Tea',qty:1,code:null,participants:['B']},
];
const variants=[
  {name:'Desktop browser invoice',design:'desktop',total:3280,rows:[
    'RIVER CAFE   DIGITAL RECEIPT','ITEM                 QTY     UNIT    TOTAL',
    'GRILLED CHICKEN RICE   2     12.00    24.00','LEMON TEA              1      5.00     5.00',
    'SUBTOTAL                            29.00','SERVICE CHARGE                       2.90',
    'SST                                  1.74','DISCOUNT                            -0.80',
    'ROUNDING                            -0.04','TOTAL DUE                           32.80',
  ],charges:[174,290,80,-4]},
  {name:'Mobile app receipt screenshot',design:'mobile',total:3074,rows:[
    'Cedar Cafe','Your order','Grilled Chicken Rice x2      24.00 RM',
    'Lemon Tea x1                    5.00 RM','Subtotal                       29.00 RM',
    'SST                             1.74 RM','Amount payable                 30.74 RM',
  ],charges:[174,0,0,0]},
  {name:'Dark mode digital receipt screenshot',design:'dark',total:3074,rows:[
    'CEDAR CAFE','2 GRILLED CHICKEN RICE 24.00','LEMON TEA 5.00',
    'SUBTOTAL 29.00','SST 1.74','AMOUNT PAYABLE 30.74',
  ],charges:[174,0,0,0]},
  {name:'Narrow thermal receipt',design:'thermal',total:3260,rows:[
    '            RIVER CAFE','QTY DESCRIPTION UNIT TOTAL','2 GRILLED CHICKEN',
    '  RICE          12.00 24.00','LEMON TEA              5.00','SUBTOTAL              29.00',
    'SST                    1.74','SERVICE CHARGE         2.90','DISCOUNT              -1.00',
    'ROUNDING              -0.04','GRAND TOTAL           32.60',
  ],charges:[174,290,100,-4]},
  {name:'Camera-like uneven lighting and skew JPEG',design:'camera',total:3074,rows:[
    '            CEDAR CAFE','2 GRILLED CHICKEN RICE 24.00','LEMON TEA              5.00',
    'SUBTOTAL              29.00','SST                    1.74','TOTAL DUE             30.74',
  ],charges:[174,0,0,0]},
  {name:'Handheld JPEG with finger on blank margin and mild crease',design:'handheld',total:3074,rows:[
    '            CEDAR CAFE','2 GRILLED CHICKEN RICE 24.00','LEMON TEA              5.00',
    'SUBTOTAL              29.00','SST                    1.74','TOTAL DUE             30.74',
  ],charges:[174,0,0,0]},
  {name:'Mixed Chinese / English mobile receipt',design:'chinese',locale:'zh',total:3260,rows:[
    'CEDAR CAFE    餐厅','2 鸡饭              24.00','红茶              5.00','小计               29.00',
    '服务费              2.90','SST                1.74','折扣               -1.00',
    'ROUNDING            -0.04','总计               32.60',
  ],charges:[174,290,100,-4]},
  {name:'Malay language restaurant receipt',design:'mobile',locale:'ms',total:3074,orderedNames:['Ayam Panggang','Teh Ais'],rows:[
    'RESTORAN POKOK','2 AYAM PANGGANG    24.00','TEH AIS              5.00','SUBTOTAL             29.00','SST                   1.74','JUMLAH               30.74',
  ],charges:[174,0,0,0]},
  {name:'Straight handheld receipt with shadow and visible margin',design:'straight',total:3074,rows:[
    '            CEDAR CAFE','2 GRILLED CHICKEN RICE 24.00','LEMON TEA              5.00',
    'SUBTOTAL              29.00','SST                    1.74','TOTAL DUE             30.74',
  ],charges:[174,0,0,0]},
  {name:'Mildly perspective-distorted printed receipt',design:'perspective',total:3074,rows:[
    '            CEDAR CAFE','2 GRILLED CHICKEN RICE 24.00','LEMON TEA              5.00',
    'SUBTOTAL              29.00','SST                    1.74','TOTAL DUE             30.74',
  ],charges:[174,0,0,0]},
  {name:'Handheld JPEG with a thumb covering the item price',design:'occluded',reject:true,rows:[
    '            CEDAR CAFE','2 GRILLED CHICKEN RICE 24.00','LEMON TEA              5.00',
    'SUBTOTAL              29.00','SST                    1.74','TOTAL DUE             30.74',
  ]},
  {name:'Unreadable cropped and blurred thumbnail',design:'unreadable',reject:true,rows:[
    '            CEDAR CAFE','2 GRILLED CHICKEN RICE 24.00','LEMON TEA              5.00',
    'SUBTOTAL              29.00','SST                    1.74','TOTAL DUE             30.74',
  ]},
];
let browser;
try {
  const origin=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  const page=await browser.newPage(),external=[];
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  await page.goto(origin+'/receipt-image-test');
  let failures=0;
  for(const variant of variants){
    const ocr=await page.evaluate(async({rows,design,locale})=>{
      const mobile=design==='mobile'||design==='chinese', desktop=design==='desktop';
      const paper=document.createElement('canvas');
      paper.width=desktop?1100:mobile?720:630;
      paper.height=rows.length*(desktop?49:42)+106;
      const p=paper.getContext('2d');
      p.fillStyle=design==='dark'?'#171b22':desktop?'#f3f5f8':'#fff';p.fillRect(0,0,paper.width,paper.height);
      if(desktop){
        p.fillStyle='#203a58';p.fillRect(0,0,paper.width,56);
        p.fillStyle='#fff';p.fillRect(22,56,paper.width-44,paper.height-78);
      }
      if(mobile){p.fillStyle='#eff7fa';p.fillRect(0,0,paper.width,82);}
      const spacing=desktop?49:42;
      rows.forEach((row,i)=>{
        p.fillStyle=design==='dark' || i===0&&desktop?'white':'#212124';
        p.font=(i===0||i===rows.length-1?'bold ':'')+(desktop?29:design==='chinese'?33:mobile?27:28)+(design==='chinese'?'px "Noto Sans CJK SC",sans-serif':'px monospace');
        p.fillText(row,desktop?42:28,(desktop?39:49)+i*spacing);
      });
      let scan=paper;
      if(design==='camera'||design==='handheld'||design==='straight'||design==='perspective'||design==='occluded'||design==='unreadable'){
        const bad=design==='unreadable', held=design==='handheld'||design==='straight'||design==='occluded';
        scan=document.createElement('canvas');
        scan.width=bad?135:820;scan.height=bad?108:paper.height+145;
        const ctx=scan.getContext('2d');
        ctx.fillStyle='#645649';ctx.fillRect(0,0,scan.width,scan.height);
        ctx.translate(scan.width/2,scan.height/2);ctx.rotate((design==='straight'?0:held?-8:7)*Math.PI/180);
        if(bad){ctx.filter='blur(1.8px)';ctx.scale(.24,.24);}
        else{ctx.filter='blur(0.6px)';ctx.transform(1,-.025,.025,1,0,0);}
        if(design==='perspective'){
          // A small trapezoidal change in width, as when the paper is
          // photographed from an angle instead of perfectly head-on.
          for(let y=0;y<paper.height;y+=2){
            const width=paper.width*(.92+.10*y/paper.height);
            ctx.drawImage(paper,0,y,paper.width,Math.min(2,paper.height-y),-width/2,y-paper.height/2,width,Math.min(2,paper.height-y));
          }
        }else ctx.drawImage(paper,-paper.width/2,-paper.height/2);
        const shadow=ctx.createLinearGradient(-paper.width/2,-paper.height/2,paper.width/2,paper.height/2);
        shadow.addColorStop(0,'rgba(53,30,7,0.42)');shadow.addColorStop(.75,'rgba(80,56,23,0.04)');
        ctx.fillStyle=shadow;ctx.fillRect(-paper.width/2,-paper.height/2,paper.width,paper.height);
        if(held){
          const crease=ctx.createLinearGradient(0,-7,0,8);
          crease.addColorStop(0,'transparent');crease.addColorStop(.5,'rgba(35,25,22,.14)');crease.addColorStop(1,'transparent');
          ctx.fillStyle=crease;ctx.fillRect(-paper.width/2,-7,paper.width,15);
          // In the readable case the thumb only covers the blank right margin.
          ctx.fillStyle='#b37a58';ctx.beginPath();ctx.ellipse(design==='occluded'?90:paper.width/2+14,design==='occluded'?-91:58,design==='occluded'?122:52,27,-.20,0,2*Math.PI);ctx.fill();
        }
      }
      const blob=await new Promise(r=>scan.toBlob(r,['camera','handheld','straight','perspective','occluded','unreadable'].includes(design)?'image/jpeg':'image/png',.72));
      return window.mkReadReceipt(new Uint8Array(await blob.arrayBuffer()),locale||'en');
    },variant);
    try{
      const names=variant.orderedNames||(variant.design==='chinese'?['鸡饭','红茶']:null);
      const ordered=names?items.map((item,i)=>({...item,name:names[i]})):items;
      const draft=parseReceipt(ocr,ordered);
      if(variant.reject)assert.throws(()=>validateReceipt(draft,ordered));
      else{
        assert.deepEqual(draft.lines.map(({itemId,qty,totalCents})=>[itemId,qty,totalCents]),[['1',2,2400],['2',1,500]]);
        assert.deepEqual([draft.taxCents,draft.serviceCents,draft.discountCents,draft.roundingCents],variant.charges);
        assert.equal(validateReceipt(draft,ordered).total,variant.total);
      }
      console.log(`PASS: ${variant.name}`);
    }catch(e){failures++;console.error(`FAIL: ${variant.name}`,JSON.stringify(ocr),e.message);}
  }
  assert.deepEqual(external,[]);
  assert.equal(failures,0);
}finally{if(browser)await browser.close();server.close();}
