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
      if(title.name.length<=150&&letters(title.name))found.push({name:title.name,price:amount(match[1]),top:title.top,x:l.x0,
        confidence:l.confidence,x0:Math.max(0,l.x0-l.h*.65),y0:Math.max(0,l.y0-l.h*.55),x1:l.x1+l.h*2.4,y1:l.y1+l.h*.55});
    }
    if(found.length<2)return {text:'',cards:0};
    found.sort((a,b)=>a.top-b.top||a.x-b.x);
    return {cards:found.length,regions:found,text:found.map(e=>e.name+' RM '+e.price).join('\n')};
  }
  // Some desktop menus have several cards sharing a baseline. OCR AUTO may
  // merge their price lines and omit one of the titles; SPARSE often gets the
  // titles but misreads the small prices. Keep coordinates from both passes.
  function splitWideLines(blocks) {
    return readLines(blocks).flatMap(l=>{
      const groups=[];
      for(const w of l.words.sort((a,b)=>a.x0-b.x0)){
        const last=groups.at(-1);
        if(!last||w.x0-last.at(-1).x1>l.h*2.2)groups.push([w]);
        else last.push(w);
      }
      return groups.map(words=>({
        text:words.map(w=>w.text).join(' '),words,
        x0:Math.min(...words.map(w=>w.x0)),x1:Math.max(...words.map(w=>w.x1)),
        y0:Math.min(...words.map(w=>w.y0)),y1:Math.max(...words.map(w=>w.y1)),
        h:median(words.map(height)),confidence:median(words.map(w=>w.confidence))
      }));
    });
  }
  // Recognize a price anchor, even when OCR garbled one digit. A malformed
  // token can locate a crop but cannot itself supply a price.
  const anchorPrice = s => /^(?:RM|MYR)\s*[A-Z\d.,]*\d[A-Z\d.,]*$/i.test(s.trim());
  const exactPrice = s => {
    const m=s.trim().match(/^(?:RM|MYR)\s*(\d{1,5}(?:[.,]\d{1,2})?)$/i);
    return m?amount(m[1]):null;
  };
  function findAlignedCards(sparseBlocks,plainBlocks) {
    const sparse=splitWideLines(sparseBlocks),plain=splitWideLines(plainBlocks);
    const anchors=plain.filter(l=>anchorPrice(l.text));
    for(const l of sparse.filter(l=>anchorPrice(l.text))){
      const prior=anchors.find(a=>Math.abs(a.x0-l.x0)<Math.max(a.h,l.h)&&Math.abs(mid(a)-mid(l))<Math.max(a.h,l.h));
      if(!prior)anchors.push(l);
      else if(exactPrice(prior.text)!=null&&exactPrice(l.text)!=null&&Number(exactPrice(prior.text))===Number(exactPrice(l.text)))prior.agreement=true;
      else if(!exactPrice(prior.text)&&exactPrice(l.text)&&l.confidence>prior.confidence)Object.assign(prior,l);
    }
    if(anchors.length<2)return [];
    const h=median(anchors.map(l=>l.h));
    // Repeated, standalone currency rows are strong evidence of cards; avoid
    // grabbing an ordinary item list or unrelated single prices.
    const output=[];
    for(const row of rowGroups(anchors,h)){
      if(row.words.length<2)continue;
      const prices=row.words;
      const priceH=median(prices.map(l=>l.h));
      const candidates=prices.map(p=>[...sparse,...plain].filter(l=>
        Math.abs(l.x0-p.x0)<priceH*1.25&&l.y1<p.y0-priceH*.65&&
        p.y0-l.y1<priceH*13&&l.h>=priceH*.75&&l.confidence>=50&&
        titleLike(l,priceH*.75)&&!anchorPrice(l.text)&&l.text.length<=110
      ));
      let best=[], bestScore=-Infinity;
      for(const seed of candidates.flat()){
        const selected=candidates.map(list=>list.filter(l=>
          Math.abs(mid(l)-mid(seed))<Math.max(priceH,seed.h)*.8&&
          l.h>=seed.h*.72&&l.h<=seed.h*1.4
        ).sort((a,b)=>b.h-a.h||b.confidence-a.confidence)[0]||null);
        const count=selected.filter(Boolean).length;
        if(count<2||count<Math.ceil(prices.length*.6))continue;
        const names=new Set(selected.filter(Boolean).map(l=>l.text.toLowerCase()));
        const score=count*1000+names.size*180+median(selected.filter(Boolean).map(l=>l.h))*12+
          median(selected.filter(Boolean).map(l=>l.confidence));
        if(score>bestScore){best=selected;bestScore=score;}
      }
      if(!best.length)continue;
      for(let i=0;i<best.length;i++)if(best[i]){
        const p=prices[i],title=best[i];
        // Restrict each crop to its own narrow price region, never a neighbor.
        const next=prices[i+1];
        output.push({name:title.text,price:exactPrice(p.text),confidence:p.confidence,agreement:p.agreement===true,
          x0:Math.max(0,p.x0-priceH*.65),y0:Math.max(0,p.y0-priceH*.55),
          x1:Math.min(p.x1+priceH*2.4,next?next.x0-priceH*.5:Infinity),
          y1:p.y1+priceH*.55,top:title.y0,x:title.x0});
      }
    }
    return output;
  }
  // Estimate small rotations from long, coherent OCR text lines. A sparse
  // pair of words is insufficient; reject inconsistent baselines rather than
  // rotating ordinary multi-column or decorative designs.
  function estimateSkew(blocks) {
    const lines=readLines(blocks), estimates=[];
    for(const l of lines){
      const ws=l.words.filter(w=>w.confidence>=40&&height(w)>0).sort((a,b)=>a.x0-b.x0);
      if(ws.length<4)continue;
      const h=median(ws.map(height)), cx=w=>(w.x0+w.x1)/2;
      if(cx(ws.at(-1))-cx(ws[0])<h*14)continue;
      const slopes=[];
      for(let i=0;i<ws.length;i++)for(let j=i+1;j<ws.length;j++){
        const dx=cx(ws[j])-cx(ws[i]);
        if(dx>h*5)slopes.push((mid(ws[j])-mid(ws[i]))/dx);
      }
      if(slopes.length<4)continue;
      const slope=median(slopes);
      const offset=median(ws.map(w=>mid(w)-slope*cx(w)));
      if(median(ws.map(w=>Math.abs(mid(w)-slope*cx(w)-offset)))>h*.23)continue;
      if(Math.abs(slope)<.009||Math.abs(slope)>.15)continue;
      estimates.push(slope);
    }
    if(!estimates.length)return 0;
    const m=median(estimates);
    if(estimates.some(s=>Math.abs(s-m)>.025))return 0;
    return Math.atan(m);
  }
  // Plain menus: combine words that share a baseline, preserving wide gaps
  // between independently priced menu columns.
  function positionedText(blocks) {
    const lines=readLines(blocks);
    const h=median(lines.map(l=>l.h));
    if(!lines.length)return '';
    const rows=rowGroups(lines.flatMap(l=>l.words),h);
    return rows.map((r,i)=>{
      const text=r.words.map((w,j)=>j?(w.x0-r.words[j-1].x1>h*2?'    ':' ')+w.text:w.text).join('');
      if(anchorPrice(text)||/^[\d.,]+$/.test(text.trim())){
        const prior=rows[i-1];
        // A detached amount at the far edge of a tilted/photo layout cannot
        // safely be attributed to the preceding item just by reading order.
        if(!prior||r.y-prior.y>h*4||Math.abs(r.words[0].x0-prior.words[0].x0)>h*1.5)return '';
      }
      return text;
    }).join('\n');
  }
  globalThis.mkMenuLayout={buildCards,buildSingleCards,findAlignedCards,estimateSkew,positionedText};
})();
