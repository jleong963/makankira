// Copy pinned OCR runtime and language weights into the same-origin web build.
// These are lazy-loaded only when the organizer scans an image.
import { mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const dest = 'web/receipt-ocr';
mkdirSync(join(dest,'core'), { recursive:true });
mkdirSync(join(dest,'lang'), { recursive:true });
for (const name of ['tesseract.min.js','worker.min.js','tesseract.min.js.LICENSE.txt','worker.min.js.LICENSE.txt'])
  copyFileSync(join('node_modules/tesseract.js/dist',name),join(dest,name));
for (const name of readdirSync('node_modules/tesseract.js-core')) {
  if (/^tesseract-core.*(?:\.wasm|\.wasm\.js)$/.test(name)||name==='LICENSE') copyFileSync(join('node_modules/tesseract.js-core',name),join(dest,'core',name));
}
for(const lang of ['eng','msa','chi_sim']) copyFileSync(`node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,join(dest,'lang',`${lang}.traineddata.gz`));
console.log('Prepared same-origin receipt OCR assets.');
