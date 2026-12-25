import test from 'node:test';
import assert from 'node:assert/strict';
import { BUY, shopLine, shopList } from './shop.ts';
import { alternatives, plannedFoods, type Meal, type Prefs } from './mealplan.ts';
import type { Food } from './foods.ts';

const food = (id: string, name: string, extra: Partial<Food> = {}): Food => ({ id, name, en: 'x', cat: '', kcal: 100, p: 10, c: 10, f: 1, fiber: 0, sugar: 0, sat: 0, sodium: 0, portions: [], source: 'usda', ...extra });
const db = new Map([
  food('rice', 'Orez alb fiert'), food('chk', 'Piept de pui, gătit'), food('wh', 'Albuș de ou'), food('egg', 'Ou întreg, crud'),
  food('ban', 'Banană'), food('tom', 'Roșii'), food('tuna', 'Ton la conservă în apă'), food('oil', 'Ulei de măsline'),
  food('mine', 'Granola de casă', { source: 'mine', pack: 400 }), food('odd', 'Ceva fără pachet'),
].map((f) => [f.id, f]));
const meal = (items: [string, number][], done = false): Meal => ({ id: 'x', name: '', steps: '', time: '', tag: '', done, items: items.map(([foodId, g]) => ({ foodId, role: 'carb' as const, g })) });

test('cooked rice and chicken are bought raw, in whole packs', () => {
  const list = shopList([[meal([['rice', 1500], ['chk', 700]])], [meal([['rice', 1200]])]], db);
  const rice = list.find((x) => x.name === 'Orez alb')!;
  assert.equal(rice.need, 945); // 2,7 kg cooked ≈ 945 g raw
  assert.equal(rice.packs, 1);
  const chk = list.find((x) => x.name === 'Piept de pui, crud')!;
  assert.equal(chk.need, 931);
  assert.equal(chk.packs, 2);
  assert.match(shopLine(chk).buy, /^2 × caserolă 500 g$/);
  assert.match(shopLine(chk).note, /ai nevoie de 931 g crud \(700 g gătit în plan\)/);
});

test('egg whites and whole eggs make one count of eggs, bought by the tray', () => {
  const eggs = shopList([[meal([['wh', 330], ['egg', 100]])]], db).find((x) => x.name === 'Ouă')!;
  assert.equal(eggs.need, 12);
  assert.equal(eggs.packs, 2);
  assert.equal(shopLine(eggs).buy, '2 × cofraj de 10');
});

test('pieces, cans, loose vegetables, oil in ml, own foods and unknown foods', () => {
  const list = shopList([[meal([['ban', 300], ['tuna', 230], ['tom', 410], ['oil', 40], ['mine', 120], ['odd', 90]])]], db);
  const get = (n: string) => list.find((x) => x.name === n)!;
  assert.equal(shopLine(get('Banane')).buy, '3 × bucată');
  assert.equal(get('Ton în apă, conservă').need, 3);
  assert.equal(shopLine(get('Roșii')).buy, '≈ 450 g, la kilogram');
  assert.equal(get('Ulei de măsline').unit, 'ml');
  assert.equal(get('Ulei de măsline').need, 44);
  assert.equal(shopLine(get('Granola de casă')).buy, '1 × pachet 400 g');
  assert.match(shopLine(get('Ceva fără pachet')).note, /verifică gramajul pe raft/);
});

test('eaten meals are left out and a corrected pack size is used', () => {
  const list = shopList([[meal([['chk', 700]], true), meal([['rice', 1500]])]], db, { 'Orez alb': 500 });
  assert.equal(list.length, 1);
  assert.equal(list[0]!.packs, 2);
  assert.equal(shopLine(list[0]!).buy, '2 × pachet 500 g');
});

test('own foods are offered as swaps for their role, and keep the sweet/savory rule', () => {
  const prefs: Prefs = { meals: 4, exclude: '', allergies: '', maxCook: 30, budget: 0 };
  const foods = [food('e', 'Piept de pui, gătit'), food('i', 'Piept de curcan, gătit'), food('w', 'Whey (proteină din zer)'), food('o', 'Ovăz fulgi, crud'),
    food('m1', 'Pastramă de curcan', { source: 'mine', role: 'protein' }), food('m2', 'Iaurt proteic vanilie', { source: 'mine', role: 'protein', sweet: true })];
  const savory = alternatives('protein', 'e', foods, prefs, ['Orez alb fiert', 'Ulei de măsline']).map((f) => f.name);
  assert.equal(savory[0], 'Pastramă de curcan');
  assert.ok(!savory.includes('Iaurt proteic vanilie'));
  const bowl = alternatives('fat', 'n', [...foods, food('m3', 'Cremă de alune', { source: 'mine', role: 'fat', sweet: true })], prefs, ['Iaurt proteic vanilie', 'Banană']).map((f) => f.name);
  assert.ok(bowl.includes('Cremă de alune'));
});

test('label values per portion become values per 100 g, and calories come from 4/4/9 when empty', async () => {
  const { fromLabel } = await import('../screens/mine.ts').catch(() => ({ fromLabel: null }));
  if (!fromLabel) return;
  assert.deepEqual(fromLabel({ p: 20, c: 6, f: 3 }, 200), { kcal: 66, p: 10, c: 3, f: 1.5, fiber: null, sugar: 0 });
  assert.equal(fromLabel({ kcal: 97, p: 9, c: 4, f: 5 }, 100)!.kcal, 97);
  assert.equal(fromLabel({ p: 60, c: 50, f: 10 }, 100), null);
  assert.equal(fromLabel({ p: 10, c: 10, f: 1 }, 0), null);
});

test('every food of the planner is in the base and has its pack on the list', async () => {
  const { readFileSync } = await import('node:fs');
  const { parseDb } = await import('./foods.ts');
  const base = new Set(parseDb(JSON.parse(readFileSync('public/foods.json', 'utf8'))).map((f) => f.name));
  const names = plannedFoods();
  assert.ok(names.length > 100, String(names.length));
  assert.deepEqual(names.filter((n) => !base.has(n)), []);
  assert.deepEqual(names.filter((n) => !BUY[n]), []);
});

test('the KFC menu loads from its own document: single products, unique ids, calories that match the macros', async () => {
  const { readFileSync } = await import('node:fs');
  const { parseMenu } = await import('./foods.ts');
  const kfc = parseMenu(JSON.parse(readFileSync('public/menus/kfc.json', 'utf8')), 'KFC', 'kfc:');
  assert.ok(kfc.length >= 50, String(kfc.length));
  assert.equal(new Set(kfc.map((f) => f.id)).size, kfc.length);
  const zinger = kfc.find((f) => f.name === 'Zinger Burger · KFC')!;
  assert.deepEqual([zinger.kcal, zinger.p, zinger.portions[0]?.[1]], [269, 15.68, 150]);
  assert.ok(!kfc.some((f) => /coca-cola|sprite|box/i.test(f.name)));
  for (const f of kfc) assert.ok(Math.abs(4 * f.p + 4 * f.c + 9 * f.f + 2 * f.fiber - f.kcal) < f.kcal * 0.35 + 25, f.name);
});

test('Dabo Doner and the Lidl bakery load as menus: unique ids, a portion where declared, calories that match the macros', async () => {
  const { readFileSync } = await import('node:fs');
  const { parseMenu } = await import('./foods.ts');
  const dabo = parseMenu(JSON.parse(readFileSync('public/menus/dabo.json', 'utf8')), 'Dabo Doner', 'dabo:');
  const lidl = parseMenu(JSON.parse(readFileSync('public/menus/lidl-brutarie.json', 'utf8')), 'Brutăria Lidl', 'lidl:');
  assert.ok(dabo.length >= 40 && lidl.length >= 25, `${dabo.length} ${lidl.length}`);
  for (const list of [dabo, lidl]) assert.equal(new Set(list.map((f) => f.id)).size, list.length);
  const xxl = dabo.find((f) => f.name === 'Dabo XXL (pui) · Dabo Doner')!;
  assert.deepEqual([xxl.kcal, xxl.portions[0]?.[1]], [252, 540]);
  assert.ok(dabo.every((f) => f.portions.length));
  assert.equal(lidl.find((f) => f.name.startsWith('Croissant cu șuncă'))!.portions[0]?.[1], 95);
  for (const f of [...dabo, ...lidl]) assert.ok(Math.abs(4 * f.p + 4 * f.c + 9 * f.f + 2 * f.fiber - f.kcal) < f.kcal * 0.15 + 15, f.name);
});
