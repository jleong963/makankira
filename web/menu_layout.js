/* Local position-aware menu OCR postprocessing. No restaurant-specific rules.
 * A price grid is only trusted when option labels and separate currency markers
 * align spatially. Otherwise leave the OCR text for the normal line parser. */
(() => {
  const median = xs => {const a=[...xs].sort((a,b)=>a-b);if(!a.length)return 1;const m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
  const mid = w => (w.y0+w.y1)/2;
  const height = w => w.y1-w.y0;
  const letters = s => /\p{L}/u.test(s);
  const currency = s => /^(RM|MYR)$/i.test(s);
  const amount = s => /^\d{1,5}(?:[.,]\d{1,2})?$/.test(s) ? s.replace(',','.') : null;
  const option = s => /^(?:\d{1,3}(?:PCS?|PIECES?|PAX|G|ML|OZ)|S|M|L|XL|SMALL|MEDIUM|LARGE|REGULAR|JUMBO|SINGLE|DOUBLE|HALF|WHOLE)$/i.test(s);
  const uncertainOption = s => /^(?:[A-Z0-9]{1,4}(?:PCS?|PIECES?|PAX|G|ML|OZ))$/i.test(s) && !option(s);
  const box = o => ({...o.bbox,text:o.text.trim(),confidence:o.confidence??100});
  const textLine = l => {
    const ws=(l.words||[]).filter(w=>w.text.trim()).map(box);
    if(!ws.length)return null;
    // Use word height rather than a line box spanning a stray image artifact.
    const h=median(ws.map(height));
    return {...box(l),h,words:ws,confidence:median(ws.map(w=>w.confidence))};
  };
  function readLines(blocks) {
    return (blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>(p.lines||[]).map(textLine))).filter(Boolean);
  }
  function rowGroups(words,h) {
    const rows=[];
    for(const w of [...words].sort((a,b)=>mid(a)-mid(b))) {
      let r=rows.find(r=>Math.abs(r.y-mid(w))<=h*.42);
      if(!r){r={y:mid(w),words:[]};rows.push(r);}
      r.words.push(w);r.y=median(r.words.map(mid));
    }
    return rows.map(r=>({...r,words:r.words.sort((a,b)=>a.x0-b.x0)}));
  }
  function subgroup(row,h,words) {
    const groups=[];
    const gaps=row.words.slice(1).map((w,i)=>w.x0-row.words[i].x0);
    const spacing=median(gaps);
    const labelAt=m=>words.filter(w=>(option(w.text)||uncertainOption(w.text))&&nearX(w,m.x0,h)&&mid(w)<mid(m)-h*.6&&mid(m)-mid(w)<h*4).sort((a,b)=>mid(b)-mid(a))[0];
    for(const w of row.words){
      const last=groups.at(-1);
      const label=labelAt(w), first=last&&labelAt(last[0]);
      // Distinct card groups can be on the exact same baseline. Distinguish
      // a repeated size sequence or an unusually wide inter-card gutter.
      const gap=last?w.x0-last.at(-1).x0:0;
      if(!last||gap>Math.max(h*6,spacing*1.55)||(last.length>=2&&label&&first&&label.text.toUpperCase()===first.text.toUpperCase())) groups.push([w]);
      else last.push(w);
    }
    return groups;
  }
  function nearX(w,x,h){return Math.abs(w.x0-x)<=h*.75;}
  function titleLike(l,h) {
    // Reject footer/search text and option or currency rows; no cuisine lexicon.
    return letters(l.text)&&l.confidence>=45&&l.text.length<=110&&l.h>=h
      && !/^(?:[\s\d.,-]+$|(?:RM|MYR)(?:\s|$)|https?:|www\.|\S+\.com(?:\.\w+)?$)/i.test(l.text)
      && !l.words.every(w=>option(w.text)||uncertainOption(w.text)||currency(w.text)||amount(w.text));
  }
  function wrapTitle(lines,last,h) {
    const selected=[last];
    let current=last;
    // Read aligned lines consecutively upwards; a large gap or a significantly
    // different font height separates the title from the preceding card/heading.
    for(let i=lines.indexOf(last)-1;i>=0&&selected.length<6;i--){
      const l=lines[i];
      if(current.y0-l.y1>h*.95||current.y0-l.y1< -h*.55||l.h<last.h*.73||l.h>last.h*1.32)break;
      selected.unshift(l);current=l;
    }
    return {name:selected.map(l=>l.text).join(' ').replace(/\s+/g,' ').trim(),lines:selected,top:selected[0].y0,height:median(selected.map(l=>l.h))};
  }
  function buildCards(blocks) {
    const lines=readLines(blocks);
    const words=lines.flatMap(l=>l.words);
    const h=median(words.filter(w=>w.confidence>=45&&height(w)>1).map(height));
    if(!lines.length||h<1)return {text:'',cards:0};
    const moneyRows=rowGroups(words.filter(w=>currency(w.text)),h);
    const groups=[];
    for(const row of moneyRows)for(const markers of subgroup(row,h,words)){
      if(markers.length<2||markers.length>8)continue;
      const labels=markers.map(m=>words.filter(w=>(option(w.text)||uncertainOption(w.text))&&nearX(w,m.x0,h)&&mid(w)<mid(m)-h*.6&&mid(m)-mid(w)<h*4.5).sort((a,b)=>mid(b)-mid(a))[0]||null);
      if(labels.filter(l=>l&&option(l.text)).length<2||labels.some(l=>!l))continue;
      if(Math.max(...labels.map(mid))-Math.min(...labels.map(mid))>h*.7)continue;
      const x=markers[0].x0, y=Math.min(...labels.map(w=>w.y0));
      // A cropped price marker may be absent. An adjacent clearly visible
      // option in the same option row remains orderable, with no inferred price.
      const extra=words.filter(w=>option(w.text)&&Math.abs(mid(w)-median(labels.map(mid)))<h*.35&&w.x0>markers.at(-1).x0+h*1.5&&w.x0-markers.at(-1).x0<h*5.4&&!row.words.some(m=>nearX(m,w.x0,h))).sort((a,b)=>a.x0-b.x0);
      if(extra.length===1){labels.push(extra[0]);}
      const lastX=labels.at(-1).x0;
      const xMax=lastX+Math.max(h*3,median(markers.slice(1).map((m,i)=>m.x0-markers[i].x0))*.92);
      // The currency row provides a column start; look upwards for the nearest
      // title-sized aligned block. Smaller intervening description lines aren't titles.
      const aligned=lines.filter(l=>nearX(l,x,h)&&l.y1<y+h*.15&&l.y0>y-h*18&&l.x1<xMax+h*.7&&titleLike(l,h*.7)).sort((a,b)=>a.y0-b.y0);
      const labelH=median(labels.map(height));
      const candidates=aligned.filter(l=>l.h>=Math.max(labelH*1.22,h*1.05));
      if(!candidates.length)continue;
      const strongest=Math.max(...candidates.map(l=>l.h));
      const anchor=candidates.filter(l=>l.h>=strongest*.82).at(-1);
      const title=wrapTitle(aligned,anchor,anchor.h);
      if(title.name.length>150||!letters(title.name))continue;
      const prices=markers.map(m=>{
        const candidates=words.filter(w=>amount(w.text)!=null&&nearX(w,m.x0,h)&&mid(w)>mid(m)+h*.45&&mid(w)-mid(m)<h*4.5).sort((a,b)=>mid(a)-mid(b));
        const p=candidates[0];
        return p&&p.confidence>=35?amount(p.text):null;
      });
      // A truncated image may hide the price row; keep variants unpriced.
      while(prices.length<labels.length)prices.push(null);
      groups.push({x,y,title,labels:labels.map(l=>option(l.text)?l.text.toUpperCase():null),rawLabels:labels.map(l=>l.text),prices});
    }
    if(!groups.some(g=>g.prices.filter(p=>p!==null).length>=2))return {text:'',cards:0};
    // Recover a label only from another visibly identical option sequence, not
    // by guessing a number from a restaurant or a price progression.
    for(const g of groups)for(let i=0;i<g.labels.length;i++)if(!g.labels[i]){
      const choices=new Set(groups.filter(other=>other!==g&&other.labels.length===g.labels.length&&other.labels[i]&&g.labels.every((l,j)=>j===i||l===null||l===other.labels[j])).map(o=>o.labels[i]));
      if(choices.size===1)g.labels[i]=[...choices][0];
    }
    const entries=[];
    const used=new Set();
    for(const g of groups.sort((a,b)=>a.title.top-b.title.top||a.x-b.x)){
      for(const l of lines)if(nearX(l,g.x,h)&&l.y0>=g.title.top-h*.2&&l.y0<=g.y+h*.3)used.add(l);
      g.labels.forEach((label,i)=>entries.push({name:`${g.title.name} (${label||`Option ${i+1} - check`})`,price:label?g.prices[i]:null,y:g.title.top,x:g.x}));
    }
    // A neighboring card can be visible while prices are cropped out. Use
    // already established column starts and relative typography, not arbitrary
    // navigation labels. Require a following smaller aligned description line.
    const minTop=Math.min(...groups.map(g=>g.title.top));
    const maxY=Math.max(...groups.map(g=>g.y));
    const knownH=median(groups.map(g=>g.title.height));
    const columns=[];
    for(const g of groups)if(!columns.some(x=>Math.abs(x-g.x)<h*.75))columns.push(g.x);
    // Learn a neighboring card start from matching title typography at the
    // same height as an anchored card. (May have its entire price row cropped.)
    for(const l of lines)if(titleLike(l,knownH*.72)&&l.h<=knownH*1.3&&groups.some(g=>Math.abs(l.y0-g.title.top)<knownH*.65)&&!columns.some(x=>Math.abs(x-l.x0)<h*.75))columns.push(l.x0);
    for(const x of columns){
      const aligned=lines.filter(l=>nearX(l,x,h)&&l.y0>=minTop-knownH*.35&&l.y0<=maxY+h*15&&titleLike(l,h*.7)).sort((a,b)=>a.y0-b.y0);
      const large=aligned.filter(l=>l.h>=knownH*.84&&l.h<=knownH*1.35&&!used.has(l));
      for(const l of large){
        if(used.has(l))continue;
        const forward=[l];
        let p=l;
        for(let j=aligned.indexOf(l)+1;j<aligned.length&&forward.length<6;j++){
          const n=aligned[j];
          if(used.has(n)||n.y0-p.y1>knownH*.95||n.y0-p.y1< -knownH*.55||n.h<knownH*.72||n.h>knownH*1.35)break;
          forward.push(n);p=n;
        }
        forward.forEach(n=>used.add(n));
        const following=aligned[aligned.indexOf(p)+1];
        if(!following||following.h>=knownH*.86||following.y0-p.y1>knownH*3.4)continue;
        const name=forward.map(n=>n.text).join(' ').replace(/\s+/g,' ').trim();
        if(name.length<=150&&letters(name))entries.push({name,price:null,y:l.y0,x});
      }
    }
    const dedup=new Set();
    return {cards:groups.length,text:entries.sort((a,b)=>a.y-b.y||a.x-b.x).filter(e=>{
      const key=e.name.toLowerCase();if(dedup.has(key))return false;dedup.add(key);return true;
    }).map(e=>e.name+(e.price==null?'':` RM ${e.price}`)).join('\n')};
  }
  // Single-price cards: a separate currency+amount line and a title with
  // significantly larger typography than its intervening description. Require
  // two clear cards before choosing this mode instead of the plain text parser.
  function buildSingleCards(blocks) {
    const lines=readLines(blocks);
    const h=median(lines.map(l=>l.h));
    const found=[];
    for(const l of lines){
      const match=l.text.match(/^(?:RM|MYR)\s*(\d{1,5}(?:[.,]\d{1,2})?)$/i);
      if(!match)continue;
      const aligned=lines.filter(a=>nearX(a,l.x0,h)&&a.y1<l.y0&&a.y0>l.y0-h*16&&titleLike(a,h*.65)).sort((a,b)=>a.y0-b.y0);
      if(aligned.length<2)continue;
      const body=aligned.at(-1);
      const candidates=aligned.filter(a=>a!==body&&a.h>=body.h*1.28&&a.h>=h);
      if(!candidates.length)continue;
      const max=Math.max(...candidates.map(a=>a.h));
      const anchor=candidates.filter(a=>a.h>=max*.82).at(-1);
      const title=wrapTitle(aligned,anchor,anchor.h);
      if(title.name.length<=150&&letters(title.name))found.push({name:title.name,price:amount(match[1]),top:title.top,x:l.x0});
    }
    if(found.length<2)return {text:'',cards:0};
    return {cards:found.length,text:found.sort((a,b)=>a.top-b.top||a.x-b.x).map(e=>e.name+' RM '+e.price).join('\n')};
  }
  // Plain menus: combine words that share a baseline, preserving wide gaps
  // between independently priced menu columns.
  function positionedText(blocks) {
    const lines=readLines(blocks);
    const h=median(lines.map(l=>l.h));
    if(!lines.length)return '';
    const rows=rowGroups(lines.flatMap(l=>l.words),h);
    return rows.map(r=>r.words.map((w,i)=>i?(w.x0-r.words[i-1].x1>h*2?'    ':' ')+w.text:w.text).join('')).join('\n');
  }
  globalThis.mkMenuLayout={buildCards,buildSingleCards,positionedText};
})();
