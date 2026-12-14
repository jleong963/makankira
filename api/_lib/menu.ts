/**
 * menu.ts — menu items for a meal session (README Screens 4, 7).
 * Excel import/template are added with the exceljs export work.
 */

import type { Row, InStatement } from '@libsql/client';
import { query, queryOne, execute, batchWrite } from './db.js';
import { newId } from './ids.js';
import { HttpError } from './http.js';
import { optionalIntCents } from './validate.js';

type Input = Record<string, unknown>;
const asStr = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

export async function listMenuItems(mealId: string): Promise<Row[]> {
  return query('SELECT * FROM menu_items WHERE meal_session_id = ? ORDER BY sort_order, created_at', [mealId]);
}

export async function addMenuItem(mealId: string, input: Input): Promise<Row> {
  const name = asStr(input.name);
  if (!name) throw new HttpError(400, 'invalid_request', 'Item name is required');
  const id = newId('item');
  await execute(
    `INSERT INTO menu_items
       (id, meal_session_id, item_code, name, category, description,
        estimated_price_cents, actual_price_cents, image_url, menu_url, available, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      mealId,
      asStr(input.itemCode),
      name,
      asStr(input.category),
      asStr(input.description),
      optionalIntCents(input.estimatedPriceCents, 'estimatedPriceCents'),
      optionalIntCents(input.actualPriceCents, 'actualPriceCents'),
      asStr(input.imageUrl),
      asStr(input.menuUrl),
      input.available === false ? 0 : 1,
      typeof input.sortOrder === 'number' ? input.sortOrder : 0,
    ],
  );
  return (await queryOne('SELECT * FROM menu_items WHERE id = ?', [id]))!;
}

export async function updateMenuItem(mealId: string, id: string, input: Input): Promise<Row> {
  const existing = await queryOne('SELECT id FROM menu_items WHERE id = ? AND meal_session_id = ?', [id, mealId]);
  if (!existing) throw new HttpError(404, 'not_found', 'Menu item not found');

  const sets: string[] = [];
  const args: (string | number | null)[] = [];
  const set = (col: string, val: string | number | null): void => {
    sets.push(`${col} = ?`);
    args.push(val);
  };

  if ('itemCode' in input) set('item_code', asStr(input.itemCode));
  if ('name' in input) {
    const v = asStr(input.name);
    if (!v) throw new HttpError(400, 'invalid_request', 'Item name cannot be empty');
    set('name', v);
  }
  if ('category' in input) set('category', asStr(input.category));
  if ('description' in input) set('description', asStr(input.description));
  if ('estimatedPriceCents' in input) set('estimated_price_cents', optionalIntCents(input.estimatedPriceCents, 'estimatedPriceCents'));
  if ('actualPriceCents' in input) set('actual_price_cents', optionalIntCents(input.actualPriceCents, 'actualPriceCents'));
  if ('imageUrl' in input) set('image_url', asStr(input.imageUrl));
  if ('menuUrl' in input) set('menu_url', asStr(input.menuUrl));
  if ('available' in input) set('available', input.available === false ? 0 : 1);
  if ('sortOrder' in input && typeof input.sortOrder === 'number') set('sort_order', input.sortOrder);

  if (sets.length > 0) {
    sets.push("updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')");
    await execute(`UPDATE menu_items SET ${sets.join(', ')} WHERE id = ?`, [...args, id]);
  }
  return (await queryOne('SELECT * FROM menu_items WHERE id = ?', [id]))!;
}

export async function deleteMenuItem(mealId: string, id: string): Promise<void> {
  const existing = await queryOne('SELECT id FROM menu_items WHERE id = ? AND meal_session_id = ?', [id, mealId]);
  if (!existing) throw new HttpError(404, 'not_found', 'Menu item not found');
  await query('DELETE FROM menu_items WHERE id = ?', [id]);
}

/** Bulk-set actual prices after the meal (Screen 7). */
export async function setActualPrices(
  mealId: string,
  prices: { itemId: string; actualPriceCents: number }[],
): Promise<Row[]> {
  const stmts: InStatement[] = prices.map((p) => ({
    sql: "UPDATE menu_items SET actual_price_cents = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ? AND meal_session_id = ?",
    args: [optionalIntCents(p.actualPriceCents, 'actualPriceCents'), p.itemId, mealId],
  }));
  if (stmts.length > 0) await batchWrite(stmts);
  return listMenuItems(mealId);
}

/** Add reviewed photo suggestions atomically, without changing or duplicating
 * existing items (including previously ordered items). Estimated price only. */
export async function importReviewedPhotoItems(mealId: string, raw: unknown): Promise<{ added: number; skipped: number }> {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 100) {
    throw new HttpError(400, 'invalid_request', 'Select 1 to 100 menu items');
  }
  const items = raw.map((entry) => {
    if (entry == null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new HttpError(400, 'invalid_request', 'Invalid menu item');
    }
    const e = entry as Input;
    const name = typeof e.name === 'string' ? e.name.trim().replace(/\s+/g, ' ') : '';
    if (!name || name.length > 150) throw new HttpError(400, 'invalid_request', 'Item name must be 1 to 150 characters');
    const price = optionalIntCents(e.estimatedPriceCents, 'estimatedPriceCents');
    if (price != null && price > 9999999) throw new HttpError(400, 'invalid_amount', 'Price exceeds maximum');
    return { name, price };
  });
  const results = await batchWrite(items.map(({ name, price }) => ({
    sql: `INSERT INTO menu_items (id, meal_session_id, name, estimated_price_cents, available, sort_order)
          SELECT ?, ?, ?, ?, 1, COALESCE((SELECT MAX(sort_order)+1 FROM menu_items WHERE meal_session_id = ?),0)
          WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE meal_session_id = ? AND lower(trim(name)) = lower(?))`,
    args: [newId('item'), mealId, name, price, mealId, mealId, name],
  })));
  const added = results.reduce((n, result) => n + result.rowsAffected, 0);
  return { added, skipped: items.length - added };
}
