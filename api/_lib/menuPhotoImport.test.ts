import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { setupTestDb } from './testdb.js';
import { createSessionToken, upsertUser } from './auth.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../index.js';
import { createMeal, getMealForOwner } from './meals.js';
import { joinByToken } from './membership.js';
import { addMenuItem, importReviewedPhotoItems, listMenuItems } from './menu.js';

let dbFile: string;
let mealId: string;
let ownerId: string;
let memberId: string;
before(async () => {
  process.env.SESSION_SECRET = 'isolated-menu-test-secret-not-for-production';
  process.env.APP_PROFILE = 'local';
  dbFile = await setupTestDb();
  const owner = await upsertUser({provider:'google', providerUserId:'photo-owner', displayName:'Organizer'});
  const member = await upsertUser({provider:'google', providerUserId:'photo-member', displayName:'Participant'});
  ownerId = String(owner.id);
  memberId = String(member.id);
  const meal = await createMeal(owner, {title:'Lunch', restaurantName:'Cafe'});
  mealId = String(meal.id);
  await joinByToken(memberId, String(meal.invite_token));
});
after(() => { rmSync(dbFile, {force:true}); });
test('owner guard permits organizer and rejects joined participant', async () => {
  await getMealForOwner(ownerId, mealId);
  await assert.rejects(() => getMealForOwner(memberId, mealId));
});
test('batch import adds optional estimates and skips existing names without touching existing prices', async () => {
  const existing = await addMenuItem(mealId, {name:'Nasi Lemak', estimatedPriceCents:800, actualPriceCents:850});
  const items = [
    {name:' nasi lemak ', estimatedPriceCents:1000},
    {name:'Teh Tarik', estimatedPriceCents:300, actualPriceCents:999},
    {name:'Chicken Rice', estimatedPriceCents:null},
    {name:'teh tarik', estimatedPriceCents:100},
  ];
  assert.deepEqual(await importReviewedPhotoItems(mealId, items), {added:2, skipped:2});
  assert.deepEqual(await importReviewedPhotoItems(mealId, items), {added:0, skipped:4});
  const rows = await listMenuItems(mealId);
  assert.equal(rows.length,3);
  assert.equal(rows.find(x => x.id === existing.id)!.actual_price_cents,850);
  assert.equal(rows.find(x => x.name === 'Nasi Lemak')!.estimated_price_cents,800);
  assert.equal(rows.find(x => x.name === 'Teh Tarik')!.estimated_price_cents,300);
  assert.equal(rows.find(x => x.name === 'Teh Tarik')!.actual_price_cents,null);
  assert.equal(rows.find(x => x.name === 'Chicken Rice')!.estimated_price_cents,null);
});
test('invalid row rejects entire batch before writes', async () => {
  const before = (await listMenuItems(mealId)).length;
  await assert.rejects(() => importReviewedPhotoItems(mealId,[{name:'Good'},{name:'Bad',estimatedPriceCents:-1}]));
  await assert.rejects(() => importReviewedPhotoItems(mealId,[{name:'   '}]));
  await assert.rejects(() => importReviewedPhotoItems(mealId,Array.from({length:101},()=>({name:'Excess'}))));
  assert.equal((await listMenuItems(mealId)).length,before);
});

async function request(method: string, path: string, userId: string | null, body?: unknown) {
  let code = 0;
  let data: any;
  const cookies = userId ? {mk_session: await createSessionToken(userId)} : {};
  const req = { method, query: {__path: path}, headers: {}, cookies, body } as unknown as VercelRequest;
  const res = {
    setHeader() { return this; },
    status(value: number) { code = value; return this; },
    json(value: unknown) { data = value; return this; },
  } as unknown as VercelResponse;
  await handler(req, res);
  return {code, data};
}
test('actual route blocks anonymous and joined participant; imported item appears in participant view', async () => {
  const path = `meals/${mealId}/menu-items/photo-import`;
  const body = {items:[{name:'Satay',estimatedPriceCents:450}]};
  assert.equal((await request('POST', path, null, body)).code,401);
  assert.equal((await request('POST', path, memberId, body)).code,403);
  assert.ok(!(await listMenuItems(mealId)).some(x => x.name === 'Satay'));
  assert.deepEqual(await request('POST', path, ownerId, body), {code:201,data:{added:1,skipped:0}});
  const member = await request('GET', `meals/${mealId}/member-view`, memberId);
  assert.equal(member.code,200);
  assert.ok(member.data.menu.some((x: any) => x.name === 'Satay' && x.estimatedPriceCents === 450));
});
