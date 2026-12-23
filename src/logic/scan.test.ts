import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCode, Confirm, expandUpcE, sameCode, scaleCode, validGtin } from './scan.ts';
import type { Food } from './foods.ts';
import { brandRowToFood, byBarcode, CHECK, fit, offDeBarcode, offRoBarcode, offRoScale, offToFood, searchOffDe, searchOffRo, titled, wordFiles, type BrandRow } from './packs.ts';

test('the check digit accepts real codes and refuses a wrong digit', () => {
  assert.equal(validGtin('5449000000996'), true); // Coca-Cola, EAN-13
  assert.equal(validGtin('5449000000997'), false);
  assert.equal(validGtin('036000291452'), true); // UPC-A
  assert.equal(validGtin('96385074'), true); // EAN-8
  assert.equal(validGtin('12345'), false);
});

test('UPC-E is written out as UPC-A', () => {
  assert.equal(expandUpcE('04252614'), '042100005264');
  assert.equal(validGtin('042100005264'), true);
  assert.equal(cleanCode('04252614'), '042100005264');
  assert.equal(expandUpcE('5449000000996'), null);
});

test('cleanCode drops spaces and refuses digits that are not a product code', () => {
  assert.equal(cleanCode(' 5449 0000 00996 '), '5449000000996');
  assert.equal(cleanCode('5449000000990'), null);
  assert.equal(cleanCode(''), null);
});

test('a code needs two readings in a row', () => {
  const c = new Confirm();
  assert.equal(c.feed('5449000000996'), null);
  assert.equal(c.feed('036000291452'), null);
  assert.equal(c.feed('036000291452'), '036000291452');
  assert.equal(new Confirm().feed('5449000000990'), null);
});

test('leading zeros do not make a different product', () => {
  assert.equal(sameCode('0036000291452', '036000291452'), true);
  assert.equal(sameCode('5449000000996', '036000291452'), false);
});

test('a product saved by hand is found by its code before any database', async () => {
  const mine: Food = { id: 'm1', name: 'Iaurt de la piață', cat: 'Alimentele mele', kcal: 60, p: 4, c: 5, f: 3, fiber: 0, sugar: 0, sat: 0, sodium: 0, portions: [], source: 'mine', code: '5449000000996' };
  assert.deepEqual(await byBarcode('05449000000996', [mine]), { kind: 'food', food: mine });
});

test('an Open Food Facts product keeps its Romanian name, its serving and its pack', () => {
  const f = offToFood({ code: '5449000000996', product_name: 'Coca-Cola Original Taste', product_name_ro: 'Coca-Cola', brands: 'Coca-Cola, X', nutriments: { 'energy-kcal_100g': 42, carbohydrates_100g: 10.6, sugars_100g: 10.6 }, serving_quantity: 250, serving_quantity_unit: 'ml', product_quantity: 330, product_quantity_unit: 'ml' })!;
  assert.equal(f.name, 'Coca-Cola · Coca-Cola');
  assert.deepEqual(f.portions, [['1 porție (250 ml)', 250], ['tot pachetul (330 ml)', 330]]);
  assert.equal(f.noFiber, true);
  assert.equal(offToFood({ code: '1', product_name: 'Fără valori', nutriments: {} }), null);
});

test('a Romanian shelf row carries its barcode, its serving and its pack, and is found by code before USDA', async () => {
  const row: BrandRow = ['5941234567890', 'Iaurt grecesc · Olympus', 97, 6.4, 3.9, 6, null, 3.9, 4, 50, 150, 0, '', 400];
  const f = brandRowToFood(row);
  assert.equal(f.id, 'o5941234567890');
  assert.equal(f.source, 'off');
  assert.equal(f.code, '5941234567890');
  assert.equal(f.noFiber, true);
  assert.deepEqual(f.portions, [['1 porție (150 g)', 150], ['tot pachetul (400 g)', 400]]);
  const fake = async (path: string) => ({ 'b/890.json': { '5941234567890': 0 }, 'p/0.json': [row] } as Record<string, unknown>)[path] ?? null;
  assert.equal((await offRoBarcode('05941234567890', fake))?.id, 'o5941234567890');
  assert.equal((await searchOffRo('iaurt', async (p) => ({ 'w/ia.json': { iaurt: '0' }, 'p/0.json': [row] } as Record<string, unknown>)[p] ?? null)).foods[0]?.id, 'o5941234567890');
  // the German shelf reads the same layout and says where the product comes from
  assert.equal((await offDeBarcode('05941234567890', fake))?.cat, 'Produs de marcă · Open Food Facts Germania');
  assert.equal((await searchOffDe('iaurt', async (p) => ({ 'w/ia.json': { iaurt: '0' }, 'p/0.json': [row] } as Record<string, unknown>)[p] ?? null)).foods[0]?.cat, 'Produs de marcă · Open Food Facts Germania');
  assert.equal(brandRowToFood(row).cat, 'Produs de marcă · Open Food Facts România');
});

test('a scale code splits into the item of the shop and the grams', () => {
  assert.deepEqual(scaleCode('2412345004564'), { item: '2412345', grams: 456 });
  assert.equal(scaleCode('2412345004565'), null, 'wrong check digit');
  assert.equal(scaleCode('5449000000996'), null);
});

test('a weighed product saved by hand is found at any weight, with the grams on its label', async () => {
  const cheese: Food = { id: 'm2', name: 'Telemea de la raion', cat: 'Alimentele mele', kcal: 270, p: 17, c: 1, f: 22, fiber: 0, sugar: 0, sat: 0, sodium: 0, portions: [], source: 'mine', code: '2412345004564' };
  assert.deepEqual(await byBarcode('2412345012309', [cheese]), { kind: 'scale', food: cheese, grams: 1230 });
});

const shelf: Record<string, unknown> = {
  'meta.json': { cats: ['Iaurt simplu', 'Ciocolată cu lapte'], split: { na: 'cp' }, popular: 0 },
  'w/na/p.json': { napolitane: '1' },
  'w/ia.json': { iaurt: '0' },
  'w/la.json': { lapte: '1,1' },
  'b/456.json': { '123456': 2 },
  'v.json': { '2412345': 0 },
  'p/0.json': [
    ['5941234567890', 'Naturjoghurt mild · Milsani', 64, 3.5, 4.7, 3.5, 0, 4.7, 2.3, 40, 150, 0, '', 500, 8, 1],
    ['5941234567891', 'Alpenmilch · Milka', 539, 6.5, 57, 31, 2, 56, 18, 150, 0, 0, '', 100, 0, 2],
    ['5941234567892', 'Lapte nou · Ferma', 60, 3.2, 4.7, 3.5, null, 4.7, 2.3, 40, 0, 0, '', 0, 1, 0, 'Fresh milk'],
    ['5941234567893', 'Napolitane'],
  ],
};
const load = async (path: string) => shelf[path] ?? null;

test('a product says what it is, in Romanian, and what is known about its values', async () => {
  const yogurt = (await searchOffDe('iaurt', load)).foods[0];
  assert.equal(yogurt?.name, 'Naturjoghurt mild · Milsani');
  assert.equal(yogurt?.cat, 'Iaurt simplu · Open Food Facts Germania');
  assert.equal(yogurt?.fl, CHECK.confirmed);
  const odd = await offRoBarcode('0123456', load);
  assert.equal(odd?.fl, CHECK.odd);
  assert.equal(odd?.en, 'Fresh milk');
});

test('a crowded pair of letters is looked up in its own folder', async () => {
  assert.equal((await searchOffRo('napolitane', load)).foods[0]?.name, 'Alpenmilch · Milka');
});

test('milk goes in front of the chocolate made with it', () => {
  const [, choc, milk] = shelf['p/0.json'] as BrandRow[];
  const kinds = ['Iaurt simplu', 'Ciocolată cu lapte'];
  assert.ok(fit(['lapte'], brandRowToFood(milk!, 'România', kinds)) > fit(['lapte'], brandRowToFood(choc!, 'România', kinds)));
  assert.ok(fit(['lapte'], brandRowToFood(milk!, 'România', kinds)) > fit(['lapte'], { ...brandRowToFood(milk!), name: 'Alt produs', en: 'Alt produs', cat: 'Lapte bătut · x' }) - 6);
});

test('a product known only by name is not a food yet, and a scale code leads to its item', async () => {
  assert.equal(await offRoBarcode('5941234567893', async (p) => (p === 'b/893.json' ? { '5941234567893': 3 } : load(p))), null);
  assert.deepEqual((await offRoScale('2412345004564', load)), { kind: 'scale', food: (await searchOffRo('iaurt', load)).foods[0], grams: 456 });
  assert.equal(await offRoScale('2499999004560', load), null);
});

test('crowded word files are split by the third letter, and typos stay among a few of them', () => {
  const split = { co: 'abcdeilmnoprstuvwxyz' };
  assert.deepEqual(wordFiles('cola', split), ['col']);
  assert.deepEqual(wordFiles('co', split), ['co']);
  assert.deepEqual(wordFiles('iaurt', split), ['ia']);
  const typo = wordFiles('coala', split, true);
  assert.ok(typo.includes('coa') && typo.length <= 14, typo.join());
  assert.ok(wordFiles('qwark', {}, true).includes('qu'));
});

test('a weighed product keeps the grams of its label, and the name on the label wins over the shop number', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
  const none = async () => null;
  const ro = async (path: string): Promise<unknown> => ({
    'meta.json': { cats: [], split: {}, popular: 0 },
    'v.json': { '2412345': 0 },
    'b/564.json': { '2412345004564': 0 },
    'b/309.json': { '2412345012309': 1 },
    'b/504.json': { '2412345013504': 2 },
    'p/0.json': [
      ['2412345004564', 'Salam de vară · Ferma', 330, 20, 1, 27, null, null, null, null, 0, 0, '', 0, 2],
      ['2412345012309', 'salam vara ferma'],
      ['2412345013504', 'elit oase afumate'],
    ],
  }[path] ?? null);
  const from = { ro, de: none, eu: none, world: none, usda: none };
  const grams = async (code: string) => { const r = await byBarcode(code, [], from); return r?.kind === 'scale' ? [r.food.name, r.grams] : r; };
  assert.deepEqual(await grams('2412345004564'), ['Salam de vară · Ferma', 456], 'the very label');
  assert.deepEqual(await grams('2412345012309'), ['Salam de vară · Ferma', 1230], 'another weight, the same name');
  assert.deepEqual(await grams('2412345013504'), { kind: 'name', name: 'Elit oase afumate' }, 'the shop gave the number to something else');
});

test('a name gets its capital, and the brand instead of the company behind it', () => {
  assert.equal(titled('Coca-Cola · Coca-Cola Services Sa/Nv'), 'Coca-Cola');
  assert.equal(titled('fritz-kola Superzero · fritz-kola GmbH'), 'Fritz-kola Superzero');
  assert.equal(titled('Kelloggs corn flakes · Kellogg España S.L'), 'Kelloggs corn flakes');
  assert.equal(titled('Biscuiți Maria · Galletas Gullon S.A'), 'Biscuiți Maria · Galletas Gullon');
  assert.equal(titled('Fusilli · Reifengut GmbH & Co. KG'), 'Fusilli · Reifengut');
  assert.equal(titled('Iaurt grecesc · Inc'), 'Iaurt grecesc');
  assert.equal(titled('Huevos · Huevos Guillen S.L'), 'Huevos · Huevos Guillen');
  assert.equal(titled('FattBar · FattBar Ltd'), 'FattBar');
  assert.equal(titled('șuncă de Praga'), 'Șuncă de Praga');
  // brands that only end like a company stay whole
  assert.equal(titled('Lapte 3,5% · Zuzu'), 'Lapte 3,5% · Zuzu');
  assert.equal(titled('Paste · Pasta Zara'), 'Paste · Pasta Zara');
  assert.equal(titled('Ciocolată · Milka'), 'Ciocolată · Milka');
});
