import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lev, MENUS, near, parseDb, parseMenu, parseTable, search, stem, type Food, type MenuRow } from './foods.ts';
import { searchOffRo, type Loader } from './packs.ts';

// the real Romanian shelf, read from the app's own files
const dir = new URL('../../public/branded/off-ro-2026-12-24/', import.meta.url);
const load: Loader = async (path) => { try { return JSON.parse(readFileSync(new URL(path, dir), 'utf8')); } catch { return null; } };

test('typos: one letter off from 4 letters, two from 8', () => {
  assert.equal(lev('quark', 'qwark'), 1);
  assert.ok(near('qwark', 'quark'));
  assert.ok(near('pilso', 'pilos'));
  assert.ok(near('cascavel', 'cascaval'));
  assert.ok(!near('pui', 'pai'), 'short words stay exact');
  assert.ok(!near('quark', 'quinoa'));
});

test('"quark" also suggests the high-protein dairy, by brand (the user, 2026-11-14)', async () => {
  const r = await searchOffRo('quark', load, 40);
  const names = [...r.foods, ...r.near].map((f) => f.name.toLowerCase());
  assert.ok(r.foods.some((f) => /quark/i.test(f.name)), 'the exact quark products first');
  assert.ok(r.near.length > 0, 'and similar products after them');
  assert.ok(names.some((n) => /skyr/.test(n)), 'skyr is offered');
  assert.ok(names.some((n) => /high protein/.test(n) && /pilos/.test(n)), 'a Pilos high-protein product is offered');
});

test('a brand with a word it never uses still lands on that brand', async () => {
  const r = await searchOffRo('pilos quark', load, 40);
  assert.equal(r.total, 0);
  assert.ok(r.near.some((f) => /pilos/i.test(f.name) && /protein/i.test(f.name)), r.near.map((f) => f.name).join(' | '));
});

test('a typo in a brand still finds it', async () => {
  const r = await searchOffRo('pilso', load, 40);
  assert.ok(r.foods.some((f) => /pilos/i.test(f.name)));
});

test('a typo in the second letter still finds the word', async () => {
  const r = await searchOffRo('qwark', load, 40);
  assert.ok(r.foods.some((f) => /quark/i.test(f.name)));
});

test('the plain food list forgives a typo only when nothing matches as typed', async () => {
  const { search } = await import('./foods.ts');
  const f = (name: string) => ({ id: name, name, en: name, cat: 'x', kcal: 100, p: 1, c: 1, f: 1, fiber: 0, sugar: 0, sat: 0, sodium: 0, portions: [], source: 'usda' }) as never;
  const list = [f('Quarter Pounder'), f('Quaker Oats'), f('Quark')];
  assert.deepEqual(search(list, 'quark').map((x: { name: string }) => x.name), ['Quark']);
  assert.deepEqual(search(list, 'quarck').map((x: { name: string }) => x.name), ['Quark']);
});

test('a word finds its other forms, and a short brand stays itself', () => {
  assert.equal(stem('banane'), stem('banana'));
  assert.equal(stem('tomatoes'), 'tomato');
  assert.equal(stem('milka'), 'milka');
});

const file = (path: string): unknown => JSON.parse(readFileSync(new URL(`../../public/${path}`, import.meta.url), 'utf8'));
const everything: Food[] = [
  ...parseDb(file('foods.json') as Parameters<typeof parseDb>[0]),
  ...parseTable(file('foods-ro.json'), 'home'),
  ...parseTable(file('foods-bls.json'), 'bls'),
  ...MENUS.flatMap((m) => parseMenu(file(m.file) as MenuRow[], m.chain, m.prefix)),
];
const first = (q: string, n = 1) => search(everything, q, n).map((f) => f.name);

test('the food itself comes before the longer words and the dishes made with it', () => {
  assert.deepEqual(first('mar', 2), ['Măr', 'Măr, crud']);
  assert.deepEqual(first('banane'), ['Banană']);
  assert.match(first('oua')[0] ?? '', /^Ou /);
  assert.deepEqual(first('lapte 1.5'), ['Lapte 1,5%']);
  assert.deepEqual(first('unt'), ['Unt']);
});

test('ways of cooking, one or many, and whole shelves are understood as people say them', () => {
  assert.ok(first('cartofi copti', 3).includes('Cartofi la cuptor'));
  assert.ok(first('pui fript', 3).includes('Pui, la grătar'));
  assert.match(first('pulpe de pui la cuptor')[0] ?? '', /pui.*la cuptor/i);
  assert.ok(first('legume la abur', 40).some((n) => /^Sparanghel/.test(n)));
  assert.ok(first('fructe', 40).length === 40);
});

test('Romanian dishes and the restaurants of Romania are found by name', () => {
  assert.ok(first('sarmale', 3).includes('Sarmale cu carne de porc'));
  assert.ok(first('ciorba de burta').includes('Ciorbă de burtă'));
  for (const chain of ['starbucks', 'mesopotamia', 'spartan', 'rompetrol']) assert.ok(first(chain, 5).length === 5, chain);
});

// the German table gives soy flour 108 g of nutrients in 100 g: its protein and fibre were measured apart
test('every new food has its own name and id, values that fit in 100 g and calories that follow from them', () => {
  const added = everything.filter((f) => f.source === 'bls' || f.source === 'home' || /^(sbux|meso|spartan|rompetrol):/.test(f.id));
  assert.ok(added.length > 7000, String(added.length));
  assert.equal(new Set(everything.map((f) => f.id)).size, everything.length);
  const old = new Set(everything.filter((f) => !added.includes(f)).map((f) => f.name));
  assert.equal(new Set(added.map((f) => f.name)).size, added.length);
  assert.deepEqual(added.filter((f) => old.has(f.name)).map((f) => f.name), []);
  assert.deepEqual(added.filter((f) => f.p + f.c + f.f + f.fiber > 103 && f.name !== 'Făină de soia integrală').map((f) => f.name), []);
  // the energy of alcohol, of sweeteners and of organic acids is not in the macros
  const off = added.filter((f) => f.cat !== 'Băuturi' && Math.abs(4 * f.p + 4 * f.c + 9 * f.f + 2 * f.fiber - f.kcal) > Math.max(25, 0.15 * f.kcal));
  assert.ok(off.length < added.length * 0.02, `${off.length}: ${off.slice(0, 20).map((f) => f.name).join('; ')}`);
});
