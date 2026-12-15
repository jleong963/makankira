import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { createRequire } from 'node:module';
process.env.APP_PROFILE='production';
process.env.SESSION_SECRET='audit-local-test-key-only-do-not-deploy-32-bytes';
process.env.CRON_SECRET='audit-local-cron-test-secret';
process.env.GOOGLE_OAUTH_CLIENT_ID='audit-local-client';
for(const k of ['BLOB_READ_WRITE_TOKEN','TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','GMAIL_USER','GMAIL_APP_PASSWORD','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','PRIVATE_BLOB_STORE_ID','PRIVATE_BLOB_READ_WRITE_TOKEN','VERCEL_OIDC_TOKEN','BLOB_STORE_ID'])delete process.env[k];
const root='../..';
const {default:handler}=await import('../index.js');
const {setupTestDb}=await import('./testdb.js');
const {createSessionToken,upsertUser}=await import('./auth.js');
const {createMeal, getMeal}=await import('./meals.js');
const {addMenuItem}=await import('./menu.js');
const {joinByToken}=await import('./membership.js');
const {createOrder}=await import('./orders.js');
const {runCalculation}=await import('./calculate.js');
const {queryOne,execute,db}=await import('./db.js');
const require=createRequire(new URL(root+'/package.json',import.meta.url));
const ExcelJS=require('exceljs');
const {SignJWT}=await import('jose');
test('complete backend authorization matrix and file/session regressions', async () => {
const dbFile=await setupTestDb();
const newUser=async (x:string)=>upsertUser({provider:'google',providerUserId:x,displayName:x,email:x+'@example.invalid'});
const owner=await newUser('owner'),member=await newUser('member'),other=await newUser('other'),member2=await newUser('member2');
const [ownerToken,memberToken,otherToken,member2Token]=await Promise.all([owner,member,other,member2].map(x=>createSessionToken(String(x.id))));
const meal=await createMeal(owner,{title:'Fixture A',restaurantName:'Test Cafe'}),otherMeal=await createMeal(other,{title:'Fixture B',restaurantName:'Other Cafe'});
await joinByToken(String(member.id),String(meal.invite_token));await joinByToken(String(member2.id),String(meal.invite_token));
const item=await addMenuItem(String(meal.id),{name:'Test rice',estimatedPriceCents:1000,actualPriceCents:1000});
const foreignItem=await addMenuItem(String(otherMeal.id),{name:'Other rice',estimatedPriceCents:900,actualPriceCents:900});
const order=await createOrder(String(meal.id),{participantName:'Member',participantUserId:String(member.id),mobileNumber:'60123456789',items:[{menuItemId:item.id,quantity:1}]});
await createOrder(String(meal.id),{participantName:'Member2',participantUserId:String(member2.id),mobileNumber:'60198765432',items:[{menuItemId:item.id,quantity:2}]});
const result=(await runCalculation(String(meal.id))).results.find(x=>x.participant_order_id===order.order.id)!;
const call=async(method:string,path:string,token?:string,body:unknown={},extra:Record<string,unknown>={},q:Record<string,unknown>={})=>{
  let output:unknown, status=0;const h:Record<string,unknown>={};
  const res={setHeader:(k:string,v:unknown)=>{h[k]=v;return res},status:(s:number)=>{status=s;return res},json:(v:unknown)=>{output=v;return res},send:(v:unknown)=>{output=v;return res}};
  const req={method,query:{__path:path,...q},headers:{host:'makankira.example.test',...extra},cookies:token?{'__Host-mk_session':token}:{},body};
  await handler(req as never,res as never);
  return {status,body:output as any,headers:h};
};
const routes=[...fs.readFileSync(new URL('../index.ts',import.meta.url),'utf8').matchAll(/route\('([A-Z]+)', '([^']+)'/g)].map(x=>({method:x[1]!,pattern:x[2]!}));
const params:Record<string,string>={mealId:String(meal.id),id:'nonexistent_test_fixture',itemId:String(item.id),orderId:String(order.order.id),resultId:String(result.id),token:'invalid_invite_fixture'};
const concrete=(p:string)=>p.replace(/:(\w+)/g,(_,k)=>params[k]!);
const publicPaths=new Set(['config','auth/login','auth/logout','auth/me','cron/reminders','cron/private-blob-retire']);
const protectedRoutes=routes.filter(r=>!publicPaths.has(r.pattern));
const memberPaths=new Set(['meals/:mealId/member-view','meals/:mealId/my-payment','meals/:mealId/my-order','meals/:mealId/membership']);
const organizers=protectedRoutes.filter(r=>r.pattern.startsWith('meals/:mealId')&&!memberPaths.has(r.pattern));
const members=protectedRoutes.filter(r=>r.pattern.startsWith('meals/:mealId')&&memberPaths.has(r.pattern)&&r.pattern!=='meals/:mealId/membership');
let unauth=0,roleDenied=0,originDenied=0;
try{
 for(const r of protectedRoutes){
  const v=await call(r.method,concrete(r.pattern));
  assert.equal(v.status,401,r.method+' '+r.pattern);unauth++;
  if(r.method!=='GET'){const b=await call(r.method,concrete(r.pattern),ownerToken,{}, {origin:'https://untrusted.example.invalid'});assert.equal(b.status,403,r.pattern);originDenied++;}
 }
 for(const r of organizers)for(const token of [memberToken,otherToken]){
  const v=await call(r.method,concrete(r.pattern),token);
  assert.equal(v.status,403,r.method+' '+r.pattern);roleDenied++;
 }
 for(const r of members){
  const v=await call(r.method,concrete(r.pattern),otherToken);assert.equal(v.status,403,r.pattern);roleDenied++;
 }
 assert.equal((await call('GET','config')).status,200);
 assert.deepEqual((await call('GET','auth/me')).body,{user:null});
 assert.equal((await call('POST','auth/login',undefined,{provider:'google',credential:'not-a-jwt'})).status,401);
 assert.equal((await call('POST','cron/reminders')).status,401);
 assert.equal((await call('POST','cron/private-blob-retire')).status,401);
 assert.equal((await call('POST','cron/private-blob-retire',ownerToken)).status,401);
 assert.equal((await call('POST','cron/private-blob-retire',undefined,{}, {authorization:'Bearer invalid'})).status,401);
 assert.equal((await call('POST','cron/reminders',undefined,{}, {authorization:'Bearer invalid'})).status,401);
 const forged=await new SignJWT({uid:String(owner.id)}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode('wrong-test-secret'));
 const expired=await new SignJWT({uid:String(owner.id)}).setProtectedHeader({alg:'HS256'}).setIssuedAt(1).setExpirationTime(2).sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
 for(const t of [ownerToken+'x',forged,expired,await createSessionToken('not-an-existing-account')])assert.equal((await call('GET','me',t)).status,401);
 assert.equal((await call('GET','me',undefined,{}, {authorization:'Bearer '+ownerToken})).status,401);
 assert.equal((await call('GET','me',ownerToken)).status,200);
 assert.equal((await call('GET','meals/'+meal.id,ownerToken)).status,200);
 const view=await call('GET','meals/'+meal.id+'/member-view',memberToken);
 assert.equal(view.status,200);assert.equal(view.body.myOrder.participantUserId,member.id);assert.ok(!('inviteToken' in view.body.meal));assert.ok(!JSON.stringify(view.body.orders).includes('mobileNumber'));
 const pay=await call('GET','meals/'+meal.id+'/my-payment',memberToken);
 assert.equal(pay.status,200);assert.equal(pay.body.result.participantName,'Member');
 const pay2=await call('GET','meals/'+meal.id+'/my-payment',member2Token);assert.equal(pay2.body.result.participantName,'Member2');
 assert.equal((await call('GET','meals/'+otherMeal.id+'/member-view',memberToken)).status,403);
 assert.equal((await call('GET','meals/'+meal.id+'/menu-items',memberToken)).status,403);
 assert.equal((await call('POST','join/invalid-fixture',otherToken)).status,404);
 // Cross-meal object tampering even when caller owns the path meal.
 assert.equal((await call('PATCH','meals/'+meal.id+'/menu-items/'+foreignItem.id,ownerToken,{name:'wrong'})).status,404);
 const price=await call('PUT','meals/'+meal.id+'/menu-items/prices',ownerToken,{prices:[{itemId:foreignItem.id,actualPriceCents:1}]});
 assert.equal(price.status,200);assert.equal((await queryOne('SELECT actual_price_cents FROM menu_items WHERE id=?',[String(foreignItem.id)]))!.actual_price_cents,900);
 // A participant cannot assign somebody else's linkage, honoree role, or another meal's menu.
 const self=await call('PUT','meals/'+meal.id+'/my-order',memberToken,{participantUserId:member2.id,participantRole:'farewell_honoree',participantName:'Member',mobileNumber:'60123456789',items:[{menuItemId:item.id,quantity:1}]});
 assert.equal(self.status,200);assert.equal(self.body.order.participantUserId,member.id);assert.equal(self.body.order.participantRole,'paying_participant');
 assert.equal((await call('PUT','meals/'+meal.id+'/my-order',memberToken,{items:[{menuItemId:foreignItem.id,quantity:1}]})).status,400);
 console.log('ROUTE MATRIX',JSON.stringify({routes:routes.length,unauthRejected:unauth,roleDenied,originDenied,organizerRoutes:organizers.length,memberRoutes:members.length,authAndPositiveControls:'pass'}));
 // Cross-file object references: only synthetic fixtures and mocked storage.
 const prefix = 'https://fixture.public.blob.vercel-storage.com/';
 const seed=async(id:string,kind:string,url:string)=>execute(
   'INSERT INTO uploaded_files (id,owner_user_id,meal_session_id,file_kind,blob_url,content_type) VALUES (?,?,?,?,?,?)',
   [id,String(owner.id),String(meal.id),kind,url,kind==='menu_excel'?'application/octet-stream':'image/png']);
 await seed('file_victim_fixture_excel','menu_excel',prefix+'fixture.xlsx');
 assert.equal((await call('GET','files/file_victim_fixture_excel',otherToken)).status,404);
 const wb=new ExcelJS.Workbook();const ws=wb.addWorksheet('Menu');ws.addRow(['item_name','estimated_price']);ws.addRow(['PRIVATE_FIXTURE_DISH',12.5]);const bytes=await wb.xlsx.writeBuffer();
 const oldFetch=globalThis.fetch;let fetches=0;
 const privatePrefix = 'https://fixture.private.blob.vercel-storage.com/';
 const png=Buffer.from([137,80,78,71,13,10,26,10]);
 globalThis.fetch=async(input:any, init?: RequestInit)=>{
   fetches++;
   const url=String(input);
   assert.ok(url.startsWith(prefix) || url.startsWith(privatePrefix));
   if (url.startsWith(privatePrefix)) assert.equal(new Headers(init?.headers).get('authorization'),'Bearer vercel_blob_rw_fixture_dummy');
   return new Response(url.endsWith('.xlsx')?bytes:png,{status:200});
 };
 try{
   const imported=await call('POST','meals/'+otherMeal.id+'/menu-items/import',otherToken,{fileId:'file_victim_fixture_excel'});
   assert.equal(imported.status,404);assert.equal(fetches,0);
   assert.equal((await call('GET','files/file_victim_fixture_excel/content',memberToken)).status,404);
   assert.equal(fetches,0);
   const ownImport=await call('POST','meals/'+meal.id+'/menu-items/import',ownerToken,{fileId:'file_victim_fixture_excel'});
   assert.equal(ownImport.status,201);assert.ok(JSON.stringify(ownImport.body).includes('PRIVATE_FIXTURE_DISH'));
   await seed('file_victim_fixture_qr','duitnow_qr',prefix+'qr.png');
   const crossQr=await call('POST','me/payment-methods',otherToken,{methodType:'duitnow_qr',qrImageFileId:'file_victim_fixture_qr'});
   assert.equal(crossQr.status,404);
   // An old corrupted reference cannot cause another user's blob to be deleted.
   await execute("INSERT INTO user_payment_methods (id,user_id,method_type,qr_image_file_id) VALUES ('old_bad_reference',?,'duitnow_qr','file_victim_fixture_qr')",[String(other.id)]);
   assert.equal((await call('DELETE','me/payment-methods/old_bad_reference',otherToken)).status,200);
   assert.ok(await queryOne('SELECT id FROM uploaded_files WHERE id=?',['file_victim_fixture_qr']));
   await seed('file_shared_menu_image','menu_image',prefix+'menu.png');
   assert.equal((await call('GET','files/file_shared_menu_image/content',undefined)).status,401);
   assert.equal((await call('GET','files/file_shared_menu_image/content',otherToken)).status,404);
   const menuView=await call('GET','meals/'+meal.id+'/member-view',memberToken);
   const exposed=menuView.body.menuImages.find((x:any)=>x.id==='file_shared_menu_image');
   assert.equal(exposed.blobUrl,'/api/files/file_shared_menu_image/content');
   assert.ok(!JSON.stringify(menuView.body).includes(prefix));
   assert.equal((await call('POST','me/payment-methods',memberToken,{methodType:'duitnow_qr',qrImageFileId:exposed.id})).status,404);
   assert.equal((await call('POST','meals/'+meal.id+'/payment-methods',ownerToken,{methodType:'duitnow_qr',qrImageFileId:exposed.id})).status,404);
   const img=await call('GET','files/file_shared_menu_image/content',memberToken);
   assert.equal(img.status,200);assert.equal(img.headers['Cache-Control'],'private, no-store');
   assert.equal(img.headers['X-Content-Type-Options'],'nosniff');
   assert.deepEqual(img.body,png);
   // Switch a synthetic object to private storage, preserving its stable file ID.
   await execute('UPDATE uploaded_files SET blob_url=? WHERE id=?',[privatePrefix+'menu.png',String(exposed.id)]);
   process.env.PRIVATE_BLOB_READ_WRITE_TOKEN='vercel_blob_rw_fixture_dummy';
   const beforePrivate = fetches;
   assert.ok(await (await import("./files.js")).getReadableFile(String(member.id),String(exposed.id)));
   assert.equal((await call('GET','files/file_shared_menu_image/content',otherToken)).status,404);
   assert.equal(fetches,beforePrivate);
   // The SDK uses undici's fetch, not global fetch. Disable real network
   // explicitly and verify the private request carries only the synthetic token.
   const undici = createRequire(require.resolve('@vercel/blob'))('undici');
   const oldDispatcher = undici.getGlobalDispatcher();
   const mock = new undici.MockAgent();
   mock.disableNetConnect();
   undici.setGlobalDispatcher(mock);
   try {
     mock.get(privatePrefix.slice(0,-1)).intercept({
       path: '/menu.png', method: 'GET',
       headers: { authorization: 'Bearer vercel_blob_rw_fixture_dummy' },
     }).reply(200,png,{headers:{'content-length':String(png.length),'content-type':'image/png'}});
     const privateImage = await call('GET','files/file_shared_menu_image/content',memberToken);
     assert.equal(privateImage.status,200);
     assert.deepEqual(privateImage.body,png);
     mock.assertNoPendingInterceptors();
   } finally {
     undici.setGlobalDispatcher(oldDispatcher);
     await mock.close();
   }
   delete process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;
   assert.equal((await call('GET','files/file_victim_fixture_qr/content',memberToken)).status,404);
   const pm=await call('POST','meals/'+meal.id+'/payment-methods',ownerToken,{methodType:'duitnow_qr',qrImageFileId:'file_victim_fixture_qr'});
   assert.equal(pm.status,201);
   const requests=await call('GET','meals/'+meal.id+'/payment-requests',ownerToken);
   assert.equal(requests.status,200);
   assert.ok(JSON.stringify(requests.body).includes('/#/joined/'+meal.id));
   assert.ok(!JSON.stringify(requests.body).includes(prefix));
   assert.equal((await call('GET','files/file_victim_fixture_qr/content',memberToken)).status,200);
   assert.equal((await call('GET','files/file_victim_fixture_qr/content',otherToken)).status,404);
   const badUpdate=await call('PATCH','meals/'+meal.id+'/payment-methods/'+pm.body.paymentMethod.id,ownerToken,{qrImageFileId:exposed.id});
   assert.equal(badUpdate.status,404);
   assert.equal((await call('DELETE','meals/'+meal.id+'/membership',memberToken)).status,200);
   assert.equal((await call('GET','files/file_shared_menu_image/content',memberToken)).status,404);
   assert.equal((await call('GET','files/file_victim_fixture_qr/content',memberToken)).status,404);
 } finally {globalThis.fetch=oldFetch; delete process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;}
 const push=await call('POST','me/push-subscriptions',otherToken,{endpoint:'https://example.invalid/arbitrary-endpoint',p256dh:'dummy',auth:'dummy'});
 assert.equal(push.status,400);
 const secondToken=await createSessionToken(String(other.id));
 assert.notEqual(otherToken,secondToken);
 assert.equal((await call('POST','auth/logout',otherToken)).status,200);
 assert.equal((await call('GET','me',otherToken)).status,401);
 assert.equal((await call('GET','me',secondToken)).status,200);
 assert.equal((await call('POST','auth/logout',otherToken)).status,200);
 // Existing sessions without a JTI remain revocable after migration.
 const legacy=await new SignJWT({uid:String(other.id)}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
 assert.equal((await call('GET','me',legacy)).status,200);
 assert.equal((await call('POST','auth/logout',legacy)).status,200);
 assert.equal((await call('GET','me',legacy)).status,401);
}finally{db().close();fs.rmSync(dbFile,{force:true});}
});
