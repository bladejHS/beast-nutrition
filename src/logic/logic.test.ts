import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basalKcal, buildPlan, carbMinG, cutSetup, cutTooLong, deficitFactor, fatMinG, isObese, kcalFloor, macrosFor, predictedMaintenance, proteinG, rebuildFromBooks, shiftCarbsFat, targetFor, isBreakWeek, type Plan, type Profile } from './calc.ts';
import { addDays, finishedWeeks, maintenanceFromData, mondayOf, review, type Week } from './review.ts';
import { brandRowToFood, decodeIds, fold, parseDb, search, searchUsdaBrands, usdaBarcode, type BrandRow } from './foods.ts';
import { entryFrom, parseBackup, totals } from './store.ts';

const man: Profile = { sex: 'm', age: 30, heightCm: 184, weightKg: 90, bf: 20, activity: 1.7, lifts: true };
const big: Profile = { sex: 'm', age: 23, heightCm: 200, weightKg: 134, bf: 32, activity: 1.7, lifts: true };

test('Pyramid p. 51–53: 90 kg × 22 ≈ 2000 kcal base, × 1.7 when unsure', () => {
  assert.equal(basalKcal(man), 1980);
  assert.equal(predictedMaintenance(man), 3366);
});

test('RP ch. 11 / Pyramid p. 134: 0.7 kg a week ≈ 5250 kcal a week ≈ 750 a day', () => {
  assert.equal(deficitFactor(), 1100);
  const s = cutSetup(man, 3000, (0.7 / 90) * 100);
  assert.ok(Math.abs(s.deficit - 750) <= 25, String(s.deficit));
});

test('Pyramid p. 89: 2.2–2.6 g/kg in a deficit, 1.6–2.2 outside; with obesity grams = height in cm (p. 90)', () => {
  assert.equal(proteinG(man, true), 215);
  assert.equal(proteinG(man, false), 170);
  assert.ok(isObese(big));
  assert.equal(proteinG(big, true), 200);
  assert.equal(proteinG(big, false), 200);
});

test('Pyramid p. 91–92: fat 20% in a deficit, never under 0.5 g/kg fat or 1 g/kg carbs; the floor is their sum', () => {
  const p = buildPlan(man, { phase: 'cut', startDate: '2026-11-02', ratePct: 0.75, carbShare: 0, maintenance: 3000, highDays: [], breaks: null, pace: 'c' });
  assert.ok(Math.abs(p.macros.f * 9 - p.macros.kcal * 0.2) <= 45);
  assert.equal(fatMinG(big), 70);
  assert.equal(carbMinG(big), 135);
  assert.equal(kcalFloor(big), 200 * 4 + 70 * 9 + 135 * 4);
  const tight = buildPlan(man, { phase: 'cut', startDate: '2026-11-02', ratePct: 1, carbShare: 0, maintenance: 2000, highDays: [], breaks: null, pace: 'c' });
  assert.equal(tight.macros.kcal, kcalFloor(man));
  assert.ok(tight.macros.f >= fatMinG(man) - 5);
});

test('macros add up', () => {
  const m = macrosFor(2242, 190, 0.6);
  assert.deepEqual([m.c, m.f], [220, 65]);
});

const plan = (o: Partial<Parameters<typeof buildPlan>[1]> = {}): Plan => buildPlan(man, {
  phase: 'cut', startDate: '2026-11-02', ratePct: 0.75, carbShare: 0, maintenance: 3000,
  highDays: [], breaks: null, pace: 'c', ...o,
});

test('Pyramid p. 134: one refeed at maintenance, the other 6 days carry the weekly deficit; protein and fat unchanged', () => {
  const p = plan({ highDays: [5] });
  const high = targetFor(p, '2026-11-07'), low = targetFor(p, '2026-11-02');
  assert.equal(high.kcal, 3000);
  assert.equal(high.kind, 'high');
  assert.equal(high.p, low.p);
  assert.equal(high.f, low.f);
  assert.ok(Math.abs(low.kcal * 6 + high.kcal - p.macros.kcal * 7) < 10);
});

test('break weeks run at maintenance on schedule (Pyramid p. 129)', () => {
  const p = plan({ breaks: { on: 4, off: 1 } });
  assert.ok(!isBreakWeek(p, '2026-11-23'));
  assert.ok(isBreakWeek(p, '2026-11-30'));
  assert.equal(targetFor(p, '2026-11-30').kcal, 3000);
});

test('Pyramid p. 105: fibre 14 g / 1000 kcal, at most 20% of the carbohydrate', () => {
  const t = targetFor(plan(), '2026-11-02');
  assert.equal(t.fiberMin, Math.round((t.kcal / 1000) * 14));
  assert.equal(t.fiberMax, Math.max(t.fiberMin, Math.round(t.c * 0.2)));
});

test('RP ch. 11: cutting takes fat first down to its minimum, then carbs; adding goes to carbs; protein never moves', () => {
  const m = { kcal: 2000, p: 200, c: 150, f: 60 };
  const cut = shiftCarbsFat(m, -10, 50);
  assert.equal(cut.p, 200);
  assert.equal(cut.f, 50);
  assert.ok(cut.c < 150);
  const add = shiftCarbsFat(m, 10, 50);
  assert.equal(add.f, 60);
  assert.ok(add.c > 150);
});

test('RP ch. 9: a cut over 12 weeks asks for maintenance of ⅔ its length', () => {
  assert.equal(cutTooLong(plan(), '2026-12-28'), null);
  assert.match(cutTooLong(plan(), '2027-01-26') ?? '', /12 săptămâni/);
});

test('an old Norton plan is rebuilt on the books, keeping phase, start and maintenance', () => {
  const old = { ...plan(), src: undefined, ratePct: 0.4, breaks: { on: 2, off: 1 } };
  const p = rebuildFromBooks(man, old);
  assert.equal(p.ratePct, 0.5);
  assert.deepEqual(p.breaks, { on: 4, off: 1 });
  assert.equal(p.maintenance, 3000);
});

const weeks = (...avgs: number[]): Week[] => avgs.map((avg, i) => ({ start: addDays('2026-11-09', i * 7), avg, n: 7 }));

test('weekly averages need finished weeks with 3 weigh-ins', () => {
  const w = finishedWeeks({ '2026-11-02': 100, '2026-11-03': 101, '2026-11-04': 102, '2026-11-09': 99, '2026-11-16': 90 }, '2026-11-17');
  assert.equal(w.length, 1);
  assert.equal(w[0]!.avg, 101);
  assert.equal(mondayOf('2026-11-08'), '2026-11-02');
});

test('RP ch. 11: one slow week waits; two weeks of averages bring the whole gap off, fat first', () => {
  assert.equal(review(plan(), weeks(90, 89.95), {}).level, 'watch');
  const r = review(plan({ maintenance: 3500 }), weeks(90, 89.95, 89.9), {});
  assert.equal(r.level, 'act');
  assert.ok((r.pct ?? 0) < 0);
  assert.ok(review(plan(), weeks(90, 89.95, 89.9), {}).suggestReverse, 'under the floor of the books: maintenance phase');
});

test('the first week of a cut is ignored (Pyramid p. 197)', () => {
  const p = plan({ startDate: '2026-11-09' });
  // 90 → 88 in the first week would read as "too fast"; without it the trend 88 → 87.4 is on pace
  assert.equal(review(p, weeks(90, 88, 87.4), {}).level, 'good');
});

test('low adherence comes before cutting calories (Pyramid p. 200)', () => {
  const w = weeks(90, 89.95, 89.9);
  const r = review(plan(), w, { [w[0]!.start]: { adherence: 5 }, [w[2]!.start]: { adherence: 6 } });
  assert.equal(r.title, 'Întâi aderența');
  assert.equal(r.pct, undefined);
});

test('on pace there is nothing to change; over 1% adds food back', () => {
  assert.equal(review(plan(), weeks(90, 89.3), {}).level, 'good');
  assert.ok((review(plan(), weeks(90, 88.8), {}).pct ?? 0) > 0);
});

test('RP ch. 11 transition: still losing adds the gap, stable for 3 weeks adds 20%', () => {
  const p = plan({ phase: 'reverse', startDate: '2026-10-01' });
  assert.ok((review(p, weeks(80, 79.6), {}).pct ?? 0) > 0);
  const up = review(p, weeks(80, 80, 80), {});
  assert.equal(up.title, '+20% calorii');
});

test('maintenance from data', () => {
  assert.equal(maintenanceFromData(2100, -0.1, 1100), 1990);
});

const db = parseDb({
  cats: ['Băuturi', 'Lactate'], ro: [[1, 'Lapte 2%']],
  foods: [[1, 'Milk, reduced fat', 1, 50, 3, 5, 2, 0, 5, 1, 40, [], []], [2, 'Milk, chocolate', 1, 80, 3, 10, 2, 1, 9, 1, 60, [], []], [3, 'Coffee, brewed', 0, 1, 0, 0, 0, 0, 0, 0, 2, [], []]],
});

test('Romanian search reaches USDA names and ranks Romanian names first', () => {
  assert.equal(fold('Brânză'), 'branza');
  assert.deepEqual(search(db, 'lapte').map((f) => f.id), ['u1', 'u2']);
  assert.deepEqual(search(db, 'cafea').map((f) => f.id), ['u3']);
  assert.equal(search(db, 'nimic').length, 0);
});

const shards: Record<string, unknown> = {
  'w/ch.json': { chicken: '0,1,2', chips: '4' },
  'w/so.json': { soup: '1,2' },
  'b/456.json': { '123456': 257 },
  'p/0.json': [[10, 'Chicken · A', 100, 20, 1, 2, 1, 0, 0, 50, 85, 0, '1 piece'], [11, 'Chicken Soup · A', 40, 3, 4, 1, null, null, null, null, 240, 1, ''], [12, 'x', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ''], [13, 'Chicken Soup · B', 45, 3, 5, 1, 1, 1, 0, 300, 0, 0, ''], [14, 'Chips', 500, 6, 50, 30, 4, 1, 3, 500, 28, 0, '']],
  'p/1.json': [[20, 'A', 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, ''], [21, 'Barcode food', 200, 10, 20, 5, 2, 1, 1, 90, 30, 0, '']],
};
const fake = async (path: string) => shards[path] ?? null;

test('USDA branded shards: gaps decode, every word must match, Romanian reaches English words', async () => {
  assert.deepEqual(decodeIds('0,1,a'), [0, 1, 11]);
  const both = await searchUsdaBrands('Chicken with soup', fake);
  assert.deepEqual(both.foods.map((f) => f.id).sort(), ['b11', 'b13']);
  assert.equal(both.total, 2);
  assert.deepEqual((await searchUsdaBrands('chi', fake)).foods.map((f) => f.id).sort(), ['b10', 'b11', 'b13', 'b14']);
  assert.ok((await searchUsdaBrands('pui', fake)).foods.some((f) => f.id === 'b10'));
  assert.equal((await searchUsdaBrands('zzz', fake)).total, 0);
});

test('USDA branded rows keep missing label values apart from real zeros', () => {
  const soup = brandRowToFood((shards['p/0.json'] as BrandRow[])[1]!);
  assert.equal(soup.noFiber, true);
  assert.equal(soup.fiber, 0);
  assert.deepEqual(soup.portions, [['1 porție (240 ml)', 240]]);
  assert.equal(brandRowToFood((shards['p/0.json'] as BrandRow[])[0]!).noFiber, undefined);
});

test('a barcode is found with or without leading zeros', async () => {
  assert.equal((await usdaBarcode('00123456', fake))?.id, 'b21');
  assert.equal(await usdaBarcode('999999', fake), null);
});

test('entries are scaled from 100 g and summed', () => {
  const e = entryFrom({ name: 'x', kcal: 155, p: 13, c: 1, f: 11, fiber: 0 }, 200);
  assert.equal(e.kcal, 310);
  assert.equal(totals([[e, e]]).p, 52);
});

test('a backup from another app is refused', () => {
  assert.throws(() => parseBackup('{"a":1}'));
});

import { rpDayMaintenance, rpMaintenance } from './calc.ts';
test('RP table 10.1: 134 kg (295 lb) is the 276–300 lb row; the week averages its days', () => {
  assert.equal(rpDayMaintenance(134, 'rest'), 2700);
  assert.equal(rpDayMaintenance(134, 'high'), 3900);
  assert.equal(rpDayMaintenance(70.3, 'moderate'), 2250);
  assert.equal(rpMaintenance(134, ['high', 'moderate', 'rest', 'high', 'moderate', 'low', 'rest']), Math.round((3900 * 2 + 3500 * 2 + 2700 * 2 + 3100) / 7));
});
