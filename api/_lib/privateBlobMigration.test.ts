import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { setupTestDb } from './testdb.js';
import { db, queryOne, execute } from './db.js';
import { upsertUser } from './auth.js';
import { HttpError } from './http.js';
import { runPrivateBlobMigration } from '../../scripts/migrate-private-blobs.js';

test('verified private migration preserves file IDs and defers old-object retirement', async () => {
  const file = await setupTestDb();
  try {
    const user = await upsertUser({provider:'google',providerUserId:'migration-fixture'});
    const old = 'https://fixture.public.blob.vercel-storage.com/old.png';
    const objects = new Map<string, Buffer>([[old,Buffer.from('synthetic bytes')]]);
    await execute("INSERT INTO uploaded_files (id,owner_user_id,file_kind,blob_url) VALUES ('file_test',?,'duitnow_qr',?)",[String(user.id),old]);
    let copies=0, retired=0;
    const storage = {
      async read(row: { [key:string]: unknown }) { const data=objects.get(String(row.blob_url)); if (!data) throw new Error('missing'); return data; },
      async copy(pathname:string,data:Buffer) {
        copies++;
        const url='https://fixture.private.blob.vercel-storage.com/'+pathname;
        objects.set(url,data);
        return {url,pathname,bytes:data};
      },
      async retire(url:string) { retired++; objects.delete(url); },
    };
    await runPrivateBlobMigration('--inventory',storage);
    assert.equal(copies,0); assert.equal(retired,0);
    await assert.rejects(() => runPrivateBlobMigration('--retire',storage),/Public references/);
    await assert.rejects(() => runPrivateBlobMigration('--copy',{...storage,async copy(pathname,data) {
      const result=await storage.copy(pathname,data);
      return {...result,bytes:Buffer.from('corrupt')};
    }}),/verification failed/);
    assert.equal((await queryOne("SELECT blob_url FROM uploaded_files WHERE id='file_test'"))?.blob_url,old);
    await runPrivateBlobMigration('--copy',storage);
    const row=await queryOne("SELECT * FROM uploaded_files WHERE id='file_test'");
    assert.ok(String(row?.blob_url).includes('.private.blob.'));
    assert.ok(objects.has(old));
    const copiesBefore=copies;
    await runPrivateBlobMigration('--copy',storage);
    assert.equal(copies,copiesBefore);
    const newUrl=String(row?.blob_url);
    const data=objects.get(newUrl)!;
    objects.set(newUrl,Buffer.from('changed'));
    await assert.rejects(() => runPrivateBlobMigration('--retire',storage),/Private copy changed/);
    assert.equal(retired,0);
    objects.set(newUrl,data);
    await runPrivateBlobMigration('--retire',storage);
    assert.equal(retired,1); assert.ok(!objects.has(old)); assert.ok(objects.has(newUrl));
    await runPrivateBlobMigration('--retire',storage);
    assert.equal(retired,1);
  } finally { db().close(); rmSync(file,{force:true}); }
});

test('runtime batch copies at most one legacy file per invocation and keeps originals',async()=>{
  const file=await setupTestDb();
  try {
    const user=await upsertUser({provider:'google',providerUserId:'migration-batch-fixture'});
    const objects=new Map<string,Buffer>();
    for(const id of ['file_batchone','file_batchtwo']){
      const url='https://fixture.public.blob.vercel-storage.com/'+id;
      objects.set(url,Buffer.from(id));
      await execute("INSERT INTO uploaded_files (id,owner_user_id,file_kind,blob_url) VALUES (?,?,'duitnow_qr',?)",[id,String(user.id),url]);
    }
    const store={
      async read(row:{[key:string]:unknown}){const data=objects.get(String(row.blob_url));if(!data)throw new Error('missing');return data;},
      async copy(pathname:string,data:Buffer){const url='https://fixture.private.blob.vercel-storage.com/'+pathname;objects.set(url,data);return {url,pathname,bytes:data};},
      async retire(){assert.fail('copy may never retire originals');}
    };
    assert.deepEqual(await runPrivateBlobMigration('--copy',store,1),{copied:1,originalsRetained:1,remaining:1});
    assert.deepEqual(await runPrivateBlobMigration('--copy',store,1),{copied:1,originalsRetained:1,remaining:0});
    assert.deepEqual(await runPrivateBlobMigration('--copy',store,1),{copied:0,originalsRetained:0,remaining:0});
    assert.equal(objects.size,4);
  } finally {db().close();rmSync(file,{force:true});}
});

test('unavailable legacy sources are preserved while accessible ones are copied and counted', async () => {
  const file=await setupTestDb();
  try {
    const user=await upsertUser({provider:'google',providerUserId:'migration-unavailable-fixture'});
    const missing='https://fixture.public.blob.vercel-storage.com/missing';
    const good='https://fixture.public.blob.vercel-storage.com/available';
    const objects=new Map<string,Buffer>([[good,Buffer.from('synthetic')],]);
    for(const [id,url] of [['file_missing',missing],['file_available',good]]) {
      await execute("INSERT INTO uploaded_files (id,owner_user_id,file_kind,blob_url) VALUES (?,?,'duitnow_qr',?)",[id!,String(user.id),url!]);
    }
    const store={
      async read(row:{[key:string]:unknown}){const data=objects.get(String(row.blob_url));if(!data)throw new HttpError(404,'not_found','Unavailable');return data;},
      async copy(pathname:string,data:Buffer){const url='https://fixture.private.blob.vercel-storage.com/'+pathname;objects.set(url,data);return {url,pathname,bytes:data};},
      async retire(){assert.fail('copy may never retire originals');}
    };
    assert.deepEqual(await runPrivateBlobMigration('--copy',store,1,true),{copied:1, originalsRetained:1,remaining:1,unavailable:1});
    assert.deepEqual(await runPrivateBlobMigration('--copy',store,1,true),{copied:0,originalsRetained:0,remaining:1,unavailable:1});
    assert.equal((await queryOne("SELECT blob_url FROM uploaded_files WHERE id='file_missing'"))?.blob_url,missing);
    assert.ok(objects.has(good));
  } finally {db().close();rmSync(file,{force:true});}
});

test('approved retirement preflights both private copies and preserves unavailable refs',async()=>{
  const {retireApprovedOriginals}=await import('./privateBlobMigration.js');
  const file=await setupTestDb();
  try {
    const user=await upsertUser({provider:'google',providerUserId:'retirement-fixture'});
    const objects=new Map<string,Buffer>();
    const oldUrls=['https://legacy.public.blob.vercel-storage.com/a','https://legacy.public.blob.vercel-storage.com/b'];
    for (let i=0;i<2;i++){
      objects.set(oldUrls[i]!,Buffer.from('test'+i));
      await execute("INSERT INTO uploaded_files (id,owner_user_id,file_kind,blob_url) VALUES (?,?,'duitnow_qr',?)",['file_recover'+i,String(user.id),oldUrls[i]!]);
    }
    await execute("INSERT INTO uploaded_files (id,owner_user_id,file_kind,blob_url) VALUES ('file_unavailable',?,'duitnow_qr','https://legacy.public.blob.vercel-storage.com/missing')",[String(user.id)]);
    let removed=0;
    const store={
      async read(row:{[key:string]:unknown}){const data=objects.get(String(row.blob_url));if(!data)throw new HttpError(404,'not_found','Unavailable');return data;},
      async copy(pathname:string,data:Buffer){const url='https://secure.private.blob.vercel-storage.com/'+pathname;objects.set(url,data);return {url,pathname,bytes:data};},
      async retire(url:string,expectedHash?:string){assert.ok(oldUrls.includes(url));assert.ok(expectedHash);removed++;objects.delete(url);}
    };
    const scope={oldHost:'legacy.public.blob.vercel-storage.com',privateHost:'secure.private.blob.vercel-storage.com',count:2,totalBytes:10};
    await assert.rejects(()=>retireApprovedOriginals(store,scope),/inventory differs/);
    await runPrivateBlobMigration('--copy',store,2,true);
    const row=await queryOne("SELECT blob_url FROM uploaded_files WHERE id='file_recover1'");
    const privateUrl=String(row?.blob_url);
    const original=objects.get(privateUrl)!;
    objects.set(privateUrl,Buffer.from('altered'));
    await assert.rejects(()=>retireApprovedOriginals(store,scope),/Private copy changed/);
    assert.equal(removed,0);
    objects.set(privateUrl,original);
    await execute("INSERT INTO uploaded_files (id,owner_user_id,file_kind,blob_url) VALUES ('file_duplicate',?,'duitnow_qr',?)",[String(user.id),oldUrls[0]!]);
    await assert.rejects(()=>retireApprovedOriginals(store,scope),/public reference still active/);
    assert.equal(removed,0);
    await execute("DELETE FROM uploaded_files WHERE id='file_duplicate'");
    await assert.rejects(()=>retireApprovedOriginals(store,{...scope,totalBytes:11}),/byte total differs/);
    assert.equal(removed,0);
    assert.deepEqual(await retireApprovedOriginals(store,scope),{retired:1,remaining:1,verifiedCopies:2});
    assert.deepEqual(await retireApprovedOriginals(store,scope),{retired:1,remaining:0,verifiedCopies:2});
    assert.deepEqual(await retireApprovedOriginals(store,scope),{retired:0,remaining:0,verifiedCopies:2});
    assert.equal(removed,2);
    assert.ok(objects.has(privateUrl));
    assert.equal((await queryOne("SELECT blob_url FROM uploaded_files WHERE id='file_unavailable'"))?.blob_url,'https://legacy.public.blob.vercel-storage.com/missing');
  } finally {db().close();rmSync(file,{force:true});}
});
