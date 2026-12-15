/** Production role smoke test, exclusively with uniquely generated test data.
 * No actual user files or meals are read. A manual master workflow supplies
 * the existing DB/session secrets; this never prints tokens, file URLs or IDs.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createSessionToken, upsertUser } from '../api/_lib/auth.js';
import { db, execute, queryOne } from '../api/_lib/db.js';

const base = 'https://makankira.vercel.app/api/';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=', 'base64');
async function request(path: string, method = 'GET', token?: string, body?: unknown, raw = false) {
  const headers: Record<string,string> = { 'content-type': raw ? 'application/octet-stream' : 'application/json' };
  if (token) headers.cookie = '__Host-mk_session=' + token;
  return fetch(base+path,{method,headers,redirect:'error',signal:AbortSignal.timeout(15000),
    ...(body === undefined ? {} : {body:raw ? new Uint8Array(body as Buffer) : JSON.stringify(body)})});
}

async function main() {
  if (process.env.RUN_PRODUCTION_SECURITY_SMOKE !== 'YES' || process.env.APP_PROFILE !== 'production') throw new Error('Manual production smoke approval required');
  assert.equal((await request('files/nonexistent-security-fixture/content')).status,401,'File route requires authentication');
  const users:string[]=[];
  const files:string[]=[];
  let mealId:string|undefined;
  let ownerToken:string|undefined;
  try {
    for(const role of ['owner','member','outsider']) {
      const u=await upsertUser({provider:'google',providerUserId:'security-smoke-'+randomUUID(),displayName:'Security smoke fixture '+role});
      users.push(String(u.id));
    }
    const [owner,member,outsider]=await Promise.all(users.map(createSessionToken));
    ownerToken=owner!;
    const made=await request('meals','POST',owner,{title:'Security smoke fixture',restaurantName:'Synthetic test'});
    assert.equal(made.status,201,'Fixture creation');
    const meal=(await made.json() as {meal:{id:string;inviteToken:string}}).meal;
    mealId=meal.id;
    assert.equal((await request('join/'+meal.inviteToken,'POST',member)).status,200,'Join fixture');
    const upload=await request('files?fileKind=menu_image&mealId='+mealId+'&filename=fixture.png&contentType=image%2Fpng','POST',owner,png,true);
    assert.equal(upload.status,201,'Private image upload');
    const uploaded=await upload.json() as {id:string;url:string};
    files.push(uploaded.id);
    assert.equal(uploaded.url,'/api/files/'+uploaded.id+'/content');
    const row=await queryOne('SELECT blob_url FROM uploaded_files WHERE id=? AND owner_user_id=?',[uploaded.id,users[0]!]);
    assert.ok(row && String(row.blob_url).includes('.private.blob.vercel-storage.com/'));
    const direct=await fetch(String(row.blob_url),{redirect:'error',signal:AbortSignal.timeout(15000)});
    assert.ok([401,403,404].includes(direct.status),'Private object must deny direct unauthenticated read');
    const path='files/'+uploaded.id+'/content';
    for(const t of [owner,member]) {
      const res=await request(path,'GET',t);
      assert.equal(res.status,200,'Authorized read');
      assert.equal(res.headers.get('cache-control'),'private, no-store');
      assert.deepEqual(Buffer.from(await res.arrayBuffer()),png);
    }
    assert.equal((await request(path)).status,401);
    assert.equal((await request(path,'GET',outsider)).status,404);
    assert.equal((await request('me/payment-methods','POST',member,{methodType:'duitnow_qr',qrImageFileId:uploaded.id})).status,404);
    const qr=await request('files?fileKind=duitnow_qr&filename=fixture.png&contentType=image%2Fpng','POST',owner,png,true);
    assert.equal(qr.status,201);
    const qrId=(await qr.json() as {id:string}).id;
    files.push(qrId);
    assert.equal((await request('meals/'+mealId+'/payment-methods','POST',owner,{methodType:'duitnow_qr',qrImageFileId:qrId})).status,201);
    assert.equal((await request('files/'+qrId+'/content','GET',member)).status,200);
    assert.equal((await request('files/'+qrId+'/content','GET',outsider)).status,404);
    assert.equal((await request('meals/'+mealId+'/membership','DELETE',member)).status,200);
    assert.equal((await request(path,'GET',member)).status,404);
    assert.equal((await request('files/'+qrId+'/content','GET',member)).status,404);
    assert.equal((await request('auth/logout','POST',outsider)).status,200);
    assert.equal((await request('me','GET',outsider)).status,401);
    console.log('Production synthetic role, storage and logout smoke passed.');
  } finally {
    // Cleanup only generated fixture identifiers, never real meals or files.
    if(ownerToken && mealId) {
      const res=await request('meals/'+mealId,'DELETE',ownerToken);
      assert.equal(res.status,200,'Synthetic meal cleanup');
    }
    if(ownerToken) for(const id of files) {
      const found=await queryOne('SELECT id FROM uploaded_files WHERE id=? AND owner_user_id=?',[id,users[0]!]);
      if(found) assert.equal((await request('files/'+id,'DELETE',ownerToken)).status,200,'Synthetic file cleanup');
    }
    for(const id of users) await execute("DELETE FROM users WHERE id=? AND provider_user_id LIKE 'security-smoke-%'",[id]);
  }
}
main().catch(e=>{console.error('Production security smoke failed:',e instanceof Error?e.message:'unknown');process.exitCode=1;}).finally(()=>{try{db().close()}catch{}});
