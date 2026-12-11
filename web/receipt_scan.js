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
  window.mkReadReceipt=(bytes,locale)=>recognize(new Blob([bytes]),locale);
  window.mkCaptureReceipt=(locale)=>new Promise((resolve,reject)=>{
    const input=document.createElement('input');input.type='file';input.accept='image/*';input.setAttribute('capture','environment');input.style.display='none';document.body.append(input);
    input.addEventListener('change',async()=>{const file=input.files?.[0];input.remove();if(!file){resolve('');return;}try{resolve(await recognize(file,locale));}catch(e){reject(e);}}, {once:true});
    input.addEventListener('cancel',()=>{input.remove();resolve('');},{once:true});input.click();
  });
})();
