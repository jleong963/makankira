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
  // One menu may contain separate language rows and all three translations
  // in the same item. Run first so asset requests prove all models loaded.
  const models=new Set();
  page.on('request',r=>{
    const name=new URL(r.url()).pathname.match(/\/lang\/(eng|msa|chi_sim)\.traineddata\.gz$/);
    if(name)models.add(name[1]);
  });
  const mixed=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=1200;c.height=700;const x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#111';
    x.font='42px "Noto Sans CJK SC", sans-serif';
    [['鸡饭 Nasi Ayam Chicken Rice','RM 12.50'],['Teh Tarik','RM 3.50'],
      ['红茶','RM 10.90'],['Mushroom Soup','RM 7.90'],['白饭 Rice','']].forEach(([name,price],i)=>{
      x.font='42px "Noto Sans CJK SC", sans-serif';x.fillText(name,50,90+i*125);
      x.font='36px Arial, sans-serif';if(price)x.fillText(price,880,90+i*125);
    });
    const b=await new Promise(r=>c.toBlob(r,'image/png'));
    return JSON.parse(await window.mkReadMenu(new Uint8Array(await b.arrayBuffer()),'mixed'));
  });
  console.log('Three-language menu:',mixed.text);
  assert.deepEqual([...models].sort(),['chi_sim','eng','msa']);
  const mixedLines=mixed.text.replace(/(\p{Script=Han})\s+(?=\p{Script=Han})/gu,'$1').split('\n').map(l=>l.trim());
  assert.equal(mixedLines.length,5);
  assert.match(mixedLines[0],/^鸡饭\s*Nasi Ayam Chicken Rice.*12\.50$/i);
  assert.match(mixedLines[1],/^Teh Tarik.*3\.50$/i);
  assert.match(mixedLines[2],/^红茶.*10\.90$/);
  assert.match(mixedLines[3],/^Mushroom Soup.*7\.90$/i);
  assert.match(mixedLines[4],/^白饭\s*Rice$/i);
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
  // Desktop site: four cards with compact titles/prices, browser chrome,
  // unrelated text, decorative photos and a cropped next row.
  const desktop=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=1920;c.height=1030;const x=c.getContext('2d');
    x.fillStyle='#f6f0ea';x.fillRect(0,0,c.width,c.height);
    x.fillStyle='#dae5f2';x.fillRect(0,0,1920,72);
    x.fillStyle='#202020';x.font='16px sans-serif';x.fillText('Home     About us     Rewards     Contact     Search',80,46);
    x.font='bold 48px sans-serif';x.fillText('Small Plates',70,170);
    const dishes=[['Crispy Tofu','Crispy tofu with herb dressing','8.5'],['Baked Fish','Fillet with butter and lemon','19.9'],
      ['Curry Bowl','Fragrant curry with steamed rice','12'],['Mango Cake','Fresh mango and cream','7.9']];
    for(const [i,[title,desc,price]] of dishes.entries()){
      const left=70+i*450;
      for(let j=0;j<9;j++){x.fillStyle=['#df8e39','#92582b','#b4bb7e','#c4a09e'][((i+j)%4)];x.fillRect(left+j*44,220+j%3*25,44,400-j%3*25);}
      x.fillStyle='#161616';x.font='bold 22px sans-serif';x.fillText(title,left,650);
      x.font='16px sans-serif';x.fillText(desc,left,690);x.fillText('Cooked fresh on order',left,714);
      x.font='17px sans-serif';x.fillText('RM '+price,left,750);
    }
    const scan=async canvas=>{const b=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.88));return JSON.parse(await window.mkReadMenu(new Uint8Array(await b.arrayBuffer()),'en'));};
    const direct=await scan(c);
    const reduced=document.createElement('canvas');reduced.width=1280;reduced.height=687;
    reduced.getContext('2d').drawImage(c,0,0,1280,687);
    return {direct,reduced:await scan(reduced)};
  });
  const expected=[['Crispy Tofu',8.5],['Baked Fish',19.9],['Curry Bowl',12],['Mango Cake',7.9]];
  function assertCardResults(result,complete=true) {
    const lines=result.text.split('\n');
    assert.equal(lines.length,expected.length);
    for(const [name,price] of expected){
      const line=lines.find(l=>l.toLowerCase().startsWith(name.toLowerCase()));assert.ok(line,name);
      const found=line.match(/ RM (\d+(?:[.,]\d+)?)$/i);
      if(complete)assert.ok(found,'Missing price for '+name);
      if(found)assert.equal(Number(found[1].replace(',','.')),price,name);
    }
    assert.doesNotMatch(result.text,/Rewards|Contact|Cooked fresh/i);
  }
  console.log('Desktop multi-card screenshot:',desktop.direct.text);
  assertCardResults(desktop.direct);
  console.log('Reduced desktop screenshot:',desktop.reduced.text);
  assertCardResults(desktop.reduced,false);

  // An independently designed mobile-app screenshot: vertically stacked cards
  // with title, short description and standalone price.
  const app=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=480;c.height=1100;const x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,480,1100);x.fillStyle='#23262c';x.fillRect(0,0,480,75);
    x.fillStyle='#fff';x.font='20px sans-serif';x.fillText('Order online',22,46);
    for(const [i,[name,desc,price]] of [['Grilled Salmon','Lemon and greens','25.90'],['Chicken Wrap','Lettuce and tomato','11.50']].entries()){
      const top=95+i*460;
      x.fillStyle='#e3c8a0';x.fillRect(25,top,430,280);x.fillStyle='#111';x.font='bold 29px sans-serif';x.fillText(name,25,top+323);
      x.font='18px sans-serif';x.fillText(desc,25,top+358);x.font='23px sans-serif';x.fillText('RM '+price,25,top+396);
    }
    x.fillStyle='#23262c';x.fillRect(0,1030,480,70);x.fillStyle='#fff';x.font='17px sans-serif';x.fillText('Home      Menu      Cart      Profile',20,1070);
    const b=await new Promise(r=>c.toBlob(r,'image/png'));return JSON.parse(await window.mkReadMenu(new Uint8Array(await b.arrayBuffer()),'en'));
  });
  console.log('Mobile-app screenshot:',app.text);
  assert.match(app.text,/Grilled Salmon.*25\.90/i);assert.match(app.text,/Chicken Wrap.*11\.50/i);
  assert.doesNotMatch(app.text,/Cart|Profile|Order online|Lemon and greens/i);

  // Simulated physical photo of a printed menu, with visible table/background,
  // slight rotation, shaded illumination, and no obstructed printed text.
  const physical=await page.evaluate(async()=>{
    const paper=document.createElement('canvas');paper.width=650;paper.height=780;
    const p=paper.getContext('2d');p.fillStyle='#ede6d6';p.fillRect(0,0,650,780);p.fillStyle='#242424';p.font='bold 40px sans-serif';p.fillText('CAFE MENU',45,80);
    p.font='28px sans-serif';[['Hainan Rice','RM 7.80'],['Fish Noodles','RM 11.20'],['Soy Milk','RM 3.50'],['Egg Tart','RM 4.00']].forEach(([a,b],i)=>{p.fillText(a,45,190+i*135);p.fillText(b,420,190+i*135);});
    const c=document.createElement('canvas');c.width=930;c.height=980;const x=c.getContext('2d');x.fillStyle='#67554b';x.fillRect(0,0,930,980);
    x.save();x.translate(460,480);x.rotate(-.045);x.drawImage(paper,-325,-390);x.restore();
    const shade=x.createLinearGradient(0,0,930,980);shade.addColorStop(0,'rgba(0,0,0,.14)');shade.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=shade;x.fillRect(0,0,930,980);
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.78));return JSON.parse(await window.mkReadMenu(new Uint8Array(await b.arrayBuffer()),'en'));
  });
  console.log('Photographed printed menu:',physical.text);
  assert.match(physical.text,/Hainan Rice.*7\.80/i);assert.match(physical.text,/Fish Noodles.*11\.20/i);assert.match(physical.text,/Soy Milk.*3\.50/i);assert.match(physical.text,/Egg Tart.*4\.00/i);
  // Lamination/plastic protection: diffuse overhead light over legible
  // print, then a clipped specular highlight that actually hides one price.
  const glossy=await page.evaluate(async()=>{
    const paper=document.createElement('canvas');paper.width=780;paper.height=800;
    const p=paper.getContext('2d');p.fillStyle='#e9e0ca';p.fillRect(0,0,780,800);p.fillStyle='#242424';p.font='bold 40px sans-serif';p.fillText('LUNCH MENU',45,90);
    p.font='32px sans-serif';[['Roast Chicken','RM 18.50'],['Tomato Soup','RM 6.90'],['Iced Coffee','RM 5.50'],['Apple Pie','RM 9.00']].forEach(([a,b],i)=>{p.fillText(a,50,230+i*140);p.fillText(b,540,230+i*140);});
    const scan=async clipped=>{
      const c=document.createElement('canvas');c.width=940;c.height=960;const x=c.getContext('2d');
      x.fillStyle='#62564c';x.fillRect(0,0,940,960);x.save();x.translate(470,480);x.rotate(-.035);x.drawImage(paper,-390,-400);
      // Broad translucent glare stripe leaves the print visible at its centre.
      const glow=x.createLinearGradient(-190,0,170,0);glow.addColorStop(0,'rgba(255,255,255,0)');glow.addColorStop(.52,'rgba(255,255,255,.48)');glow.addColorStop(1,'rgba(255,255,255,0)');
      x.fillStyle=glow;x.fillRect(-190,-400,360,800);
      const priceGlow=x.createLinearGradient(95,0,370,0);priceGlow.addColorStop(0,'rgba(255,255,255,0)');priceGlow.addColorStop(.5,'rgba(255,255,255,.42)');priceGlow.addColorStop(1,'rgba(255,255,255,0)');
      x.fillStyle=priceGlow;x.fillRect(95,-400,275,800);

      if(clipped){
        // Saturation removes the entire ink area of the soup price, not its
        // title. A blank estimate is the expected safe result.
        x.fillStyle='#fff';x.fillRect(140,-68,230,55);
      }
      x.restore();
      const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));return JSON.parse(await window.mkReadMenu(new Uint8Array(await b.arrayBuffer()),'en'));
    };return {legible:await scan(false),clipped:await scan(true)};
  });
  console.log('Glossy menu with reflection:',glossy.legible.text);
  assert.match(glossy.legible.text,/Roast Chicken.*18\.50/i);assert.match(glossy.legible.text,/Tomato Soup.*6\.90/i);assert.match(glossy.legible.text,/Iced Coffee.*5\.50/i);assert.match(glossy.legible.text,/Apple Pie.*9\.00/i);
  console.log('Glossy menu with obscured price:',glossy.clipped.text);
  assert.match(glossy.clipped.text,/Roast Chicken.*18\.50/i);
  assert.match(glossy.clipped.text,/Tomato Soup\s*(?:\n|$)/i);
  assert.doesNotMatch(glossy.clipped.text,/Tomato Soup[^\n]*\d/);
  assert.match(glossy.clipped.text,/Iced Coffee.*5\.50/i);assert.match(glossy.clipped.text,/Apple Pie.*9\.00/i);
  // Mixed-script and multilingual menus using explicit language selection.
  for(const [locale,rows] of [['ms',[['Ayam Panggang','RM 14.50'],['Teh Ais','RM 3.50'],['Nasi Goreng','']]],
    ['zh',[['鸡饭 Chicken Rice','RM 12.50'],['红茶 Black Tea','RM 4.50']]]]){
    const multilingual=await page.evaluate(async({locale,rows})=>{
      const c=document.createElement('canvas');c.width=1000;c.height=520;const x=c.getContext('2d');
      x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#111';
      x.font='32px "Noto Sans CJK SC", sans-serif';
      rows.forEach(([name,price],i)=>{x.fillText(name,50,100+i*100);if(price)x.fillText(price,610,100+i*100);});
      const b=await new Promise(r=>c.toBlob(r,'image/png'));return JSON.parse(await window.mkReadMenu(new Uint8Array(await b.arrayBuffer()),locale));
    },{locale,rows});
    console.log('Multilingual menu '+locale+':',multilingual.text);
    if(locale==='ms'){assert.match(multilingual.text,/Ayam Panggang.*14\.50/i);assert.match(multilingual.text,/Teh Ais.*3\.50/i);assert.match(multilingual.text,/Nasi Goreng/i);}
    else {assert.match(multilingual.text,/Chicken Rice.*12\.50/i);assert.match(multilingual.text,/Black Tea.*4\.50/i);assert.match(multilingual.text,/\p{Script=Han}/u);}
  }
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
