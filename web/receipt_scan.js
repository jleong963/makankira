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
  async function recognize(blob, locale) {
    if(blob.size>15*1024*1024)throw new Error('Receipt image exceeds 15 MB');
    const t=await load();
    const lang=locale==='zh'?['eng','chi_sim']:locale==='ms'?['eng','msa']:['eng'];
    let worker;
    try {
      worker=await t.createWorker(lang,1,{workerPath:base+'worker.min.js',corePath:base+'core',langPath:base+'lang',gzip:true,workerBlobURL:false});
      const result=await worker.recognize(blob);return result.data.text;
    } finally { if(worker) await worker.terminate(); }
  }

  // Menu-specific pass retains OCR positions and works independently of receipt
  // text recognition. Upscaling improves small screenshots; a light-background
  // mask suppresses colourful photos/badges before the card-grid pass.
  async function menuCanvas(blob) {
    let bitmap, url;
    try {
      if(typeof createImageBitmap==='function')try{bitmap=await createImageBitmap(blob);}catch(_){}
      if(!bitmap){
        url=URL.createObjectURL(blob);
        bitmap=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Could not decode menu image'));img.src=url;});
      }
      const w=bitmap.naturalWidth||bitmap.width,h=bitmap.naturalHeight||bitmap.height;
      if(!w||!h)throw new Error('Empty menu image');
      const scale=Math.min(2,3100/Math.max(w,h));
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
  async function recognizeMenu(blob,locale){
    if(blob.size>15*1024*1024)throw new Error('Menu image exceeds 15 MB');
    const t=await load(), lang=locale==='zh'?['eng','chi_sim']:locale==='ms'?['eng','msa']:['eng'];
    let worker;
    try {
      worker=await t.createWorker(lang,1,{workerPath:base+'worker.min.js',corePath:base+'core',langPath:base+'lang',gzip:true,workerBlobURL:false});
      const canvas=await menuCanvas(blob);
      await worker.setParameters({tessedit_pageseg_mode:t.PSM.SPARSE_TEXT});
      const sparse=await worker.recognize(lightTextMask(canvas),{},{text:true,blocks:true});
      let cards=window.mkMenuLayout.buildCards(sparse.data.blocks);
      if(!cards.cards)cards=window.mkMenuLayout.buildSingleCards(sparse.data.blocks);
      if(cards.cards&&cards.text)return JSON.stringify({text:cards.text,raw:sparse.data.text,layout:'cards'});
      // Simple printed menus and dark/coloured designs use the unchanged image
      // and automatic page segmentation. Never apply the photo mask to these.
      await worker.setParameters({tessedit_pageseg_mode:t.PSM.AUTO});
      const plain=await worker.recognize(canvas,{},{text:true,blocks:true});
      const positioned=window.mkMenuLayout.positionedText(plain.data.blocks);
      return JSON.stringify({text:positioned||plain.data.text,raw:plain.data.text,layout:'list'});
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
