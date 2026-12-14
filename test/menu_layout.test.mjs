import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../web/menu_layout.js';
const layout=globalThis.mkMenuLayout;
function line(text,x,y,h=20) {
  let at=x;
  const words=text.split(' ').map(t=>{const w=t.length*h*.56;const b={text:t,confidence:95,bbox:{x0:at,y0:y,x1:at+w,y1:y+h}};at+=w+h*.3;return b;});
  return {text,confidence:95,bbox:{x0:x,y0:y,x1:at,y1:y+h},words};
}
const blocks=lines=>[{paragraphs:[{lines}]}];
function card(x,y,title,description,labels,prices){
  const lines=[line(title,x,y,35),line(description,x,y+48,18)];
  for(let i=0;i<labels.length;i++){
    lines.push(line(labels[i],x+i*100,y+86,17),line('RM',x+i*100,y+115,19));
    if(prices[i]!=null)lines.push(line(prices[i],x+i*100,y+147,20));
  }return lines;
}
test('separates same-row card columns by size sequence and maps exact variants',()=>{
  const r=layout.buildCards(blocks([
    line('Home',5,12,20),line('Search',5,50,20),
    ...card(180,180,'Seafood Pasta','Herb sauce',['S','M','L'],['12.00','14.00','16.00']),
    ...card(630,180,'Grilled Fish','Lemon dressing',['S','M','L'],['18.00','20.00','22.00']),
    line('Contact',15,420,20),
  ]));
  assert.equal(r.cards,2);
  assert.match(r.text,/Seafood Pasta \(M\) RM 14\.00/);
  assert.match(r.text,/Grilled Fish \(L\) RM 22\.00/);
  assert.doesNotMatch(r.text,/Herb sauce|Home|Contact/);
});
test('retains incomplete card variants without inventing price',()=>{
  const r=layout.buildCards(blocks([
    ...card(180,180,'Skewers','Grilled',['3PCS','6PCS','9PCS'],['5.00','10.00','15.00']),
    ...card(180,450,'Dumplings','Steamed',['3PCS','6PCS','9PCS'],[null,null,null]),
  ])); assert.match(r.text,/Dumplings \(9PCS\)(?:\n|$)/);
  assert.doesNotMatch(r.text,/Dumplings.*RM/);
});
test('unrelated standalone currency does not manufacture cards',()=>{
  const r=layout.buildCards(blocks([line('MENU',20,20,30),line('Soup RM 4.00',20,60),line('Rice RM 3.00',20,95)]));
  assert.equal(r.cards,0);
});
test('single-price cards use title, not the smaller description',()=>{
  const r=layout.buildSingleCards(blocks([
    line('Grilled Fish',30,100,32),line('Lemon dressing',30,155,18),line('RM 23.90',30,195,22),
    line('Roast Duck',470,100,32),line('Plum sauce',470,155,18),line('RM 24.90',470,195,22),
  ]));
  assert.equal(r.cards,2);assert.match(r.text,/Grilled Fish RM 23\.90/);assert.match(r.text,/Roast Duck RM 24\.90/);
});
test('merges sparse titles with AUTO price row without browser chrome or descriptions',()=>{
  const sparse=blocks([
    line('Browser tab',5,10,14),line('Search',70,50,14),
    line('Crispy Tofu',30,350,24),line('Baked Fish',390,350,24),line('Curry Bowl',750,350,24),
    line('With garlic sauce',30,380,15),line('With lemon dressing',390,380,15),line('With rice',750,380,15),
    line('RM 8.50',30,425,17),line('RM 19.90',390,425,17),line('RM 12.00',750,425,17),
  ]);
  const merged=line('RM 8.50 RMS.9 RM12.00',30,425,17);
  merged.words[2].bbox.x0=390;merged.words[2].bbox.x1=450;
  merged.words[3].bbox.x0=750;merged.words[3].bbox.x1=825;
  const r=layout.findAlignedCards(sparse,blocks([merged]));
  assert.deepEqual(r.map(x=>x.name),['Crispy Tofu','Baked Fish','Curry Bowl']);
  assert.equal(r[0].price,'8.50');
  assert.equal(r[0].agreement,true);
  assert.equal(r[1].price,null); // ambiguous marker locates a crop only
  assert.equal(r[2].price,'12.00');
  assert.ok(r.every((x,i)=>i===r.length-1||x.x1<r[i+1].x0));
});
test('does not infer card structure for normal inline two-column prices',()=>{
  const rows=blocks([line('Fish RM 8.50',30,100,20),line('Rice RM 3.00',400,100,20)]);
  assert.deepEqual(layout.findAlignedCards(rows,rows),[]);
});
test('small coherent tilt can be estimated, ordinary level text cannot',()=>{
  const tilted=line('Soup with sweet corn and mushrooms',20,100,24);
  for(const w of tilted.words){
    const dy=(w.bbox.x0-20)*.04;
    w.bbox.y0+=dy;w.bbox.y1+=dy;
  }
  assert.ok(Math.abs(layout.estimateSkew(blocks([tilted]))-.04)<.008);
  assert.equal(layout.estimateSkew(blocks([line('Soup with sweet corn and mushrooms',20,100,24)])),0);
});
test('detached OCR price is not assigned to the preceding unrelated item',()=>{
  const r=layout.positionedText(blocks([line('Rice',20,100,20),line('RM 8.90',400,140,20),line('Tea',20,200,20)]));
  assert.doesNotMatch(r,/8\.90/);
  assert.match(r,/Rice/);assert.match(r,/Tea/);
});
