/* Receipt image recognition runs entirely in the browser. Only static assets
 * are fetched from this app's origin; no images are uploaded to an OCR service. */
(() => {
  let library;
  const base = new URL('receipt-ocr/', document.baseURI).href;
  function load() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!library) library = new Promise((resolve,reject)=>{
      const tag=document.createElement('script');tag.src=base+'tesseract.min.js';tag.async=true;
      tag.onload=()=>resolve(window.Tesseract);tag.onerror=()=>{tag.remove();library=null;reject(new Error('Local OCR assets could not load'));};document.head.append(tag);
    });
    return library;
  }
  // A narrow receipt's text baselines form bands. Rotate only when the
  // projection is appreciably stronger at a nonzero angle. Work on a small
  // grayscale sample, avoiding the outer area where fingers and paper edges
  // may dominate. This is image geometry, not a guess at any receipt numbers.
  function receiptSkew(canvas) {
    const probe=document.createElement('canvas');
    const scale=Math.min(1,420/Math.max(canvas.width,canvas.height));
    probe.width=Math.max(1,Math.round(canvas.width*scale));
    probe.height=Math.max(1,Math.round(canvas.height*scale));
    if(probe.width<65||probe.height<65)return 0;
    const ctx=probe.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(canvas,0,0,probe.width,probe.height);
    const w=probe.width,h=probe.height,d=ctx.getImageData(0,0,w,h).data;
    const gray=new Uint8Array(w*h);
    for(let i=0;i<gray.length;i++)gray[i]=.299*d[4*i]+.587*d[4*i+1]+.114*d[4*i+2];
    const points=[];
    const xMargin=Math.floor(w*.16),yMargin=Math.floor(h*.10);
    for(let y=yMargin;y<h-yMargin;y++)for(let x=xMargin;x<w-xMargin;x++){
      const k=y*w+x,v=gray[k];
      if(v<165 && (gray[k-3]>Math.max(145,v+43)||gray[k+3]>Math.max(145,v+43)))points.push([x,y]);
    }
    if(points.length<100)return 0;
    function score(angle) {
      const bins=new Uint16Array(h+w+4),s=Math.tan(angle);
      for(const [x,y] of points)bins[Math.round(y-s*x)+w]++;
      let sharpness=0;
      for(const n of bins)sharpness+=n*n;
      return sharpness;
    }
    const zero=score(0);
    let best=zero,angle=0;
    for(let degrees=-12;degrees<=12;degrees+=.5){
      const a=degrees*Math.PI/180,v=score(a);
      if(v>best){best=v;angle=a;}
    }
    return best>zero*1.18&&Math.abs(angle)>=1.5*Math.PI/180?angle:0;
  }
  async function receiptImage(blob){
    // Reuse the bounded browser image decoder. Receipt and menu segmentation
    // are independent; no additional model, download or server is involved.
    const canvas=await menuCanvas(blob,2300);
    const angle=receiptSkew(canvas);
    if(!angle)return canvas;
    return normalizePaper(deskew(canvas,angle));
  }
  function normalizePaper(corrected){
    // Estimate the local paper brightness at a coarser resolution than a
    // character. Lift uneven shadows, and suppress dark non-paper regions.
    const ctx=corrected.getContext('2d',{willReadFrequently:true});
    const paper=document.createElement('canvas');
    const sample=Math.min(1,90/Math.max(corrected.width,corrected.height));
    paper.width=Math.max(1,Math.round(corrected.width*sample));
    paper.height=Math.max(1,Math.round(corrected.height*sample));
    const p=paper.getContext('2d',{willReadFrequently:true});
    p.drawImage(corrected,0,0,paper.width,paper.height);
    const coarse=p.getImageData(0,0,paper.width,paper.height).data;
    const gray=(data,i)=>.299*data[i]+.587*data[i+1]+.114*data[i+2];
    // Use a small explicit blur: older Safari lacks CanvasRenderingContext2D.filter.
    const background=new Uint8Array(paper.width*paper.height);
    for(let y=0;y<paper.height;y++)for(let x=0;x<paper.width;x++){
      let sum=0,count=0;
      for(let fy=Math.max(0,y-3);fy<=Math.min(paper.height-1,y+3);fy++)
        for(let fx=Math.max(0,x-3);fx<=Math.min(paper.width-1,x+3);fx++){
          sum+=gray(coarse,4*(fy*paper.width+fx));count++;
        }
      background[y*paper.width+x]=sum/count;
    }
    const image=ctx.getImageData(0,0,corrected.width,corrected.height);
    const d=image.data;
    for(let y=0;y<corrected.height;y++)for(let x=0;x<corrected.width;x++){
      const i=4*(y*corrected.width+x);
      const bx=Math.min(paper.width-1,Math.floor(x*paper.width/corrected.width));
      const by=Math.min(paper.height-1,Math.floor(y*paper.height/corrected.height));
      const v=gray(d,i), bg=background[by*paper.width+bx];
      const diff=bg-v;
      const shade=bg<135||diff<18?255:Math.max(0,255-(diff-18)*2.9);
      d[i]=d[i+1]=d[i+2]=shade;
    }
    ctx.putImageData(image,0,0);
    return corrected;
  }
  async function recognize(blob, locale) {
    if(blob.size>15*1024*1024)throw new Error('Receipt image exceeds 15 MB');
    const t=await load();
    const lang=locale==='zh'?['chi_sim','eng']:locale==='ms'?['eng','msa']:['eng'];
    let worker;
    try {
      worker=await t.createWorker(lang,1,{workerPath:base+'worker.min.js',corePath:base+'core',langPath:base+'lang',gzip:true,workerBlobURL:false});
      let input=blob;
      try {input=await receiptImage(blob);}catch(_){/* Original bytes may still be readable by OCR. */}
      const result=await worker.recognize(input);return result.data.text;
    } finally { if(worker) await worker.terminate(); }
  }

  // Menu-specific pass retains OCR positions and works independently of receipt
  // text recognition. Upscaling improves small screenshots; a light-background
  // mask suppresses colourful photos/badges before the card-grid pass.
  async function menuCanvas(blob,maxSide=3100) {
    let bitmap, url;
    try {
      if(typeof createImageBitmap==='function')try{bitmap=await createImageBitmap(blob);}catch(_){}
      if(!bitmap){
        url=URL.createObjectURL(blob);
        bitmap=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Could not decode menu image'));img.src=url;});
      }
      const w=bitmap.naturalWidth||bitmap.width,h=bitmap.naturalHeight||bitmap.height;
      if(!w||!h)throw new Error('Empty menu image');
      const scale=Math.min(2,maxSide/Math.max(w,h));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      return canvas;
    } finally {
      if(bitmap&&typeof bitmap.close==='function')bitmap.close();
      if(url)URL.revokeObjectURL(url);
    }
  }
  function lightTextMask(canvas) {
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const data=ctx.getImageData(0,0,canvas.width,canvas.height);
    const d=data.data;let pale=0,samples=0;
    for(let i=0;i<d.length;i+=64){if(d[i]>210&&d[i+1]>210&&d[i+2]>210)pale++;samples++;}
    if(pale/samples<.38)return canvas;
    const mask=document.createElement('canvas');mask.width=canvas.width;mask.height=canvas.height;
    for(let i=0;i<d.length;i+=4){
      const r=d[i],g=d[i+1],b=d[i+2],avg=(r+g+b)/3;
      const shade=Math.max(r,g,b)-Math.min(r,g,b)<60&&avg<175?avg:255;
      d[i]=d[i+1]=d[i+2]=shade;d[i+3]=255;
    }
    mask.getContext('2d').putImageData(data,0,0);return mask;
  }
  function deskew(canvas, angle) {
    const out=document.createElement('canvas');
    const c=Math.cos(angle),s=Math.abs(Math.sin(angle));
    out.width=Math.ceil(canvas.width*c+canvas.height*s);
    out.height=Math.ceil(canvas.height*c+canvas.width*s);
    const ctx=out.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);
    ctx.translate(out.width/2,out.height/2);ctx.rotate(-angle);
    ctx.drawImage(canvas,-canvas.width/2,-canvas.height/2);
    return out;
  }
  async function readCardPrice(canvas,worker,t,region) {
    const x0=Math.floor(region.x0),y0=Math.floor(region.y0);
    const w=Math.min(canvas.width,Math.ceil(region.x1))-x0,h=Math.min(canvas.height,Math.ceil(region.y1))-y0;
    if(w<=0||h<=0)return null;
    const crop=document.createElement('canvas'),scale=Math.min(4,Math.max(1,100/h));
    crop.width=Math.ceil(w*scale)+24;crop.height=Math.ceil(h*scale)+24;
    const ctx=crop.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='#fff';ctx.fillRect(0,0,crop.width,crop.height);
    ctx.drawImage(canvas,x0,y0,w,h,12,12,w*scale,h*scale);
    await worker.setParameters({tessedit_pageseg_mode:t.PSM.SINGLE_LINE});
    const original=await worker.recognize(crop);
    // Stronger local contrast helps narrow, thin screen text; run a second
    // independent segmentation on the crop, restricting to currency/digits.
    const pixels=ctx.getImageData(0,0,crop.width,crop.height),d=pixels.data;
    const originalPixels=new Uint8ClampedArray(d);
    const hist=new Uint32Array(256);
    for(let i=0;i<d.length;i+=4)hist[Math.round(.299*d[i]+.587*d[i+1]+.114*d[i+2])]++;
    let lo=0,hi=255,sum=0;
    for(;lo<255;lo++){sum+=hist[lo];if(sum>=d.length/4*.005)break;}
    sum=0;for(;hi>0;hi--){sum+=hist[hi];if(sum>=d.length/4*.15)break;}
    const contrast=binary=>{
      for(let i=0;i<d.length;i+=4){
        const lum=.299*originalPixels[i]+.587*originalPixels[i+1]+.114*originalPixels[i+2];
        const v=hi-lo<25?lum:binary?(lum<lo+(hi-lo)*.68?0:255):Math.max(0,Math.min(255,(lum-lo)*255/(hi-lo)));
        d[i]=d[i+1]=d[i+2]=v;
      }
      ctx.putImageData(pixels,0,0);
    };
    const parse=r=>{
      const m=r.data.text.trim().match(/^(?:RM|MYR)\s*(\d{1,5}(?:[.,]\d{1,2})?)$/i);
      return m?m[1].replace(',','.'):null;
    };
    const agree=(a,b)=>a!=null&&b!=null&&Number(a)===Number(b);
    const readings=[{price:region.price,confidence:region.confidence},
      {price:parse(original),confidence:original.data.confidence,crop:true}];
    if(region.agreement&&region.price!=null)readings.push({price:region.price,confidence:region.confidence});
    try{
      await worker.setParameters({tessedit_char_whitelist:'RMY0123456789., '});
      contrast(true);
      const enhanced=await worker.recognize(crop);
      readings.push({price:parse(enhanced),confidence:enhanced.data.confidence,crop:true});
      if(!readings.some((a,i)=>a.price!=null&&readings.some((b,j)=>i!==j&&agree(a.price,b.price)&&Math.max(a.confidence,b.confidence)>=50))){
        contrast(false);
        await worker.setParameters({tessedit_pageseg_mode:t.PSM.RAW_LINE});
        const retry=await worker.recognize(crop);
        readings.push({price:parse(retry),confidence:retry.data.confidence,crop:true});
      }
    }finally{await worker.setParameters({tessedit_char_whitelist:''});}
    // Require corroboration when readings disagree. Never let a lost decimal
    // turn, for example, 7.90 into 79. An unsupported price remains blank.
    const valid=readings.filter(r=>r.price!=null);
    const scores=valid.map(r=>({price:r.price,confidence:Math.max(...valid.filter(q=>agree(r.price,q.price)).map(q=>q.confidence)),
      count:valid.filter(q=>agree(r.price,q.price)).length}));
    const hasDecimal=valid.some(r=>r.price.includes('.'));
    const sorted=scores.filter(r=>!hasDecimal||r.price.includes('.')||valid.some(q=>q.price.includes('.')&&agree(r.price,q.price)))
      .sort((a,b)=>b.count-a.count||b.confidence-a.confidence);
    const winner=sorted[0];if(!winner)return null;
    // A decimal dot may vanish in low-resolution text. For a whole-number
    // price require a confidently read isolated crop, not just page OCR.
    if(!hasDecimal&&!winner.price.includes('.')&&!valid.some(r=>r.crop&&r.confidence>=80&&agree(r.price,winner.price)))return null;
    const conflict=sorted.find(r=>!agree(r.price,winner.price));
    if(conflict&&winner.count===conflict.count)return null;
    if(winner.count>=2&&(!conflict||winner.count>conflict.count))return winner.price;
    if(!conflict&&valid.every(r=>agree(r.price,winner.price))&&winner.confidence>=85)return winner.price;
    return null;
  }

  async function scanMenuCanvas(canvas,worker,t,allowDeskew=true){
    await worker.setParameters({tessedit_pageseg_mode:t.PSM.SPARSE_TEXT});
    const sparse=await worker.recognize(lightTextMask(canvas),{},{text:true,blocks:true});
    const cards=window.mkMenuLayout.buildCards(sparse.data.blocks);
    if(cards.cards&&cards.text)return {text:cards.text,raw:sparse.data.text,layout:'cards'};
    const simple=window.mkMenuLayout.buildSingleCards(sparse.data.blocks);
    await worker.setParameters({tessedit_pageseg_mode:t.PSM.AUTO});
    const plain=await worker.recognize(canvas,{},{text:true,blocks:true});
    if(allowDeskew){
      const textAngle=window.mkMenuLayout.estimateSkew(plain.data.blocks);
      if(textAngle)return scanMenuCanvas(deskew(canvas,textAngle),worker,t,false);
      const paperAngle=!simple.cards?receiptSkew(canvas):0;
      if(paperAngle)return scanMenuCanvas(normalizePaper(deskew(canvas,paperAngle)),worker,t,false);
    }
    const aligned=window.mkMenuLayout.findAlignedCards(sparse.data.blocks,plain.data.blocks);
    const regions=aligned.length>=Math.max(2,simple.cards)?aligned.map(region=>{
      // The independent title+description rule may identify a title more
      // reliably than shared horizontal baselines; reuse it in the same card.
      const match=(simple.regions||[]).find(r=>Math.abs(r.x-region.x)<Math.max(8,(region.y1-region.y0)*.7)&&
        Math.abs(r.y0-region.y0)<Math.max(8,(region.y1-region.y0)*.7));
      return match?{...region,name:match.name}:region;
    }):(simple.regions||[]);
    if(regions.length>=2){
      const entries=[];
      // Limit additional recognitions on very large menus. Never invent prices.
      for(const region of regions.slice(0,100)){
        const price=entries.length<24?await readCardPrice(canvas,worker,t,region):
          region.confidence>=85&&region.price?.includes('.')?region.price:null;
        entries.push(region.name+(price==null?'':' RM '+price));
      }
      return {text:entries.join('\n'),raw:plain.data.text,layout:'cards'};
    }
    const positioned=window.mkMenuLayout.positionedText(plain.data.blocks);
    return {text:positioned||plain.data.text,raw:plain.data.text,layout:'list'};
  }
  async function recognizeMenu(blob,locale){
    if(blob.size>15*1024*1024)throw new Error('Menu image exceeds 15 MB');
    const t=await load(), lang=locale==='mixed'?['eng','msa','chi_sim']:
      locale==='zh'?['chi_sim','eng']:locale==='ms'?['eng','msa']:['eng'];
    let worker;
    try {
      worker=await t.createWorker(lang,1,{workerPath:base+'worker.min.js',corePath:base+'core',langPath:base+'lang',gzip:true,workerBlobURL:false});
      const canvas=await menuCanvas(blob);
      return JSON.stringify(await scanMenuCanvas(canvas,worker,t));
    } finally {if(worker)await worker.terminate();}
  }
  window.mkReadMenu=(bytes,locale)=>recognizeMenu(new Blob([bytes]),locale);
  window.mkCaptureMenu=(locale)=>capture(locale,recognizeMenu);
  window.mkReadReceipt=(bytes,locale)=>recognize(new Blob([bytes]),locale);
  function capture(locale, reader){return new Promise((resolve,reject)=>{
    const input=document.createElement('input');input.type='file';input.accept='image/*';input.setAttribute('capture','environment');input.style.display='none';document.body.append(input);
    input.addEventListener('change',async()=>{const file=input.files?.[0];input.remove();if(!file){resolve('');return;}try{resolve(await reader(file,locale));}catch(e){reject(e);}}, {once:true});
    input.addEventListener('cancel',()=>{input.remove();resolve('');},{once:true});input.click();
  });}
  window.mkCaptureReceipt=(locale)=>capture(locale,recognize);
})();
