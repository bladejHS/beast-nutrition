import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoCarbShare, bmrMifflin, buildPlan, cutSetup, fatTooLow, fiberFor, macrosFor, predictedMaintenance, proteinG, proteinKgFor, refeedKcal, shiftCarbsFat, stepped, targetFor, isBreakWeek, type Plan, type Profile } from './calc.ts';
import { addDays, believable, commas, finishedWeeks, maintenanceFromData, mondayOf, review, type Week } from './review.ts';
import { midway, signed } from './words.ts';
import { autoRate, autoRefeeds, earlyBreak, estimateBf, leanEnough } from './auto.ts';
import { fold, parseDb, RO_DISHES, search } from './foods.ts';
import { brandRowToFood, decodeIds, searchUsdaBrands, usdaBarcode, type BrandRow } from './packs.ts';
import { entryFrom, migrate, parseBackup, totals } from './store.ts';

const man: Profile = { sex: 'm', age: 30, heightCm: 180, weightKg: 100, bf: 20, activity: 1.65, lifts: true };
const woman: Profile = { sex: 'f', age: 45, heightCm: 165, weightKg: 90, bf: 36, activity: 1.375, lifts: true };

test('Mifflin-St Jeor for a man and a woman', () => {
  assert.equal(bmrMifflin(man), 1980);
  assert.equal(bmrMifflin(woman), 1545);
  assert.equal(predictedMaintenance(man), 3267);
  // a slow metabolism takes the low end of the range of Table 14.1
  assert.equal(predictedMaintenance({ ...man, slow: true }), 2970);
});

test('the deficit is 1100 kcal a day per kg a week, held between 10 and 20% of maintenance (Table 14.2)', () => {
  const s = cutSetup(man, 2800, 0.6);
  assert.equal(s.deficit, 560);
  assert.equal(s.kcal, 2240);
  assert.equal(cutSetup(man, 2800, 1).deficit, 560, 'capped at 20%');
  assert.ok(cutSetup(man, 2800, 1).capped);
  assert.equal(cutSetup(man, 2800, 0.2).deficit, 280, 'at least 10%');
});

test('protein by Table 14.4, on the goal weight when body fat is high', () => {
  assert.equal(proteinG(man, true), 220);
  assert.equal(proteinG(man, false), 190);
  // 90 kg at 36%: 57.6 kg lean is 76.8 kg at 25%
  assert.equal(proteinKgFor(woman), 76.8);
  assert.equal(proteinG(woman, true), 170);
  assert.equal(proteinKgFor(woman, 80), 80);
  const big: Profile = { sex: 'm', age: 23, heightCm: 200, weightKg: 134, bf: 32, activity: 1.35, lifts: true };
  assert.equal(proteinKgFor(big), 107.2);
  assert.equal(proteinKgFor(big, 110), 110);
});

test('fibre follows the carbs (Table 14.6)', () => {
  assert.deepEqual(fiberFor(80), { fiberMin: 20, fiberMax: 20 });
  assert.deepEqual(fiberFor(250), { fiberMin: 30, fiberMax: 40 });
  assert.deepEqual(fiberFor(620), { fiberMin: 60, fiberMax: 70 });
});

test('refeeds keep the week\'s average (Table 14.3)', () => {
  const one = refeedKcal(2000, 2500, 1, 1500);
  assert.equal(one.on, 2750);
  assert.equal(Math.round((6 * one.off + one.on) / 7), 2000);
  const two = refeedKcal(2000, 2500, 2, 1500);
  assert.equal(two.on, 2500);
  assert.equal(two.off, 1800);
  // the other days never go under the floor
  const low = refeedKcal(1600, 2500, 2, 1500);
  assert.equal(low.off, 1500);
  assert.equal(Math.round((5 * low.off + 2 * low.on) / 7), 1600);
  assert.equal(autoRefeeds('m', 30, 2, false), 0);
  assert.equal(autoRefeeds('m', 30, 8, false), 1);
  assert.equal(autoRefeeds('m', 30, 2, true), 1);
  assert.equal(autoRefeeds('m', 13, 2, false), 2);
  const p = buildPlan(man, { phase: 'cut', startDate: '2026-11-02', ratePct: 0.6, maintenance: 2800, breaks: null, refeeds: 1 });
  const week = Array.from({ length: 7 }, (_, i) => targetFor(p, addDays('2026-11-02', i)));
  assert.equal(week[6]!.kind, 'refeed');
  assert.ok(week[6]!.c > week[0]!.c);
  assert.equal(week[6]!.p, week[0]!.p);
  assert.ok(Math.abs(week.reduce((a, t) => a + t.kcal, 0) / 7 - p.macros.kcal) < 3);
});

test('the split keeps fat at 20% of the calories or more', () => {
  assert.equal(autoCarbShare(2800, 185), 0.55);
  const kcal = 1700, p = 220;
  const m = macrosFor(kcal, p, autoCarbShare(kcal, p));
  assert.ok(!fatTooLow(m), JSON.stringify(m));
});

test('the safety floor stops an extreme target', () => {
  const s = cutSetup({ ...woman, weightKg: 60 }, 1300, 1);
  assert.equal(s.kcal, 1200);
  assert.ok(s.floored);
});

const plan = (o: Partial<Parameters<typeof buildPlan>[1]> = {}): Plan => buildPlan(man, {
  phase: 'cut', startDate: '2026-11-02', ratePct: 0.6, maintenance: 2800, breaks: null, ...o,
});

test('break weeks run at maintenance on schedule, and early breaks on their Monday', () => {
  const p = plan({ breaks: { on: 2, off: 1 } });
  assert.ok(!isBreakWeek(p, '2026-11-09'));
  assert.ok(isBreakWeek(p, '2026-11-16'));
  assert.equal(targetFor(p, '2026-11-16').kcal, 2800);
  assert.ok(!isBreakWeek(p, '2026-11-23'));
  const q = plan({ extraBreaks: ['2026-11-30'] });
  assert.ok(isBreakWeek(q, '2026-12-03'));
});

test('a day\'s fibre comes from its carbs', () => {
  const t = targetFor(plan(), '2026-11-02');
  assert.deepEqual([t.fiberMin, t.fiberMax], [fiberFor(t.c).fiberMin, fiberFor(t.c).fiberMax]);
});

test('adjustments touch carbs and fat only', () => {
  const m = shiftCarbsFat({ kcal: 1420, p: 175, c: 100, f: 35 }, -5);
  assert.equal(m.p, 175);
  assert.equal(m.c, 95);
  assert.equal(m.f, 33);
  assert.equal(m.kcal, 1384, '5% off the 720 kcal that are not protein');
  // a note without a step leaves the target alone, even where its rounded grams add up to less
  assert.equal(shiftCarbsFat({ kcal: 1500, p: 160, c: 125, f: 40 }, 0).kcal, 1500);
});

test('the rate follows the body fat, and the body fat follows the scale', () => {
  assert.equal(autoRate('m', 32), 1);
  assert.equal(autoRate('m', 20), 0.75);
  assert.equal(autoRate('m', 12), 0.5);
  assert.equal(autoRate('f', 33), 1);
  // 134 kg at 32%: 42.9 kg of fat; 20 kg lost, three quarters fat, leaves 27.9 kg in 114 kg
  assert.equal(estimateBf({ kg: 134, bf: 32 }, 114), 24.5);
  assert.ok(leanEnough('m', 11) && !leanEnough('m', 13));
});

test('an early break when the check-in shows the diet wearing the user down, not in the first 3 weeks', () => {
  const p = plan({ startDate: '2026-11-02' });
  const no = () => false;
  assert.equal(earlyBreak(p, '2026-12-02', { hunger: 2 }, no), '2026-11-30');
  assert.equal(earlyBreak(p, '2026-12-02', { hunger: 6 }, no), null);
  assert.equal(earlyBreak(p, '2026-11-12', { energy: 2 }, no), null);
  assert.equal(earlyBreak(p, '2026-12-02', { mood: 3 }, (d) => d === '2026-11-16'), null);
});

const weeks = (...avgs: number[]): Week[] => avgs.map((avg, i) => ({ start: addDays('2026-11-02', i * 7), avg, n: 7 }));

test('weekly averages need finished weeks with 3 weigh-ins', () => {
  const w = finishedWeeks({ '2026-11-02': 100, '2026-11-03': 101, '2026-11-04': 102, '2026-11-09': 99, '2026-11-16': 90 }, '2026-11-17');
  assert.equal(w.length, 1);
  assert.equal(w[0]!.avg, 101);
  assert.equal(mondayOf('2026-11-08'), '2026-11-02');
});

test('one slow week is not a plateau, two are, and every step is 5%', () => {
  assert.equal(review(plan(), weeks(100, 99.9), {}).level, 'watch');
  const r = review(plan(), weeks(100, 99.9, 99.8), {});
  assert.equal(r.title, 'Platou real');
  assert.equal(r.pct, -5);
  const p = plan();
  p.adjustments = [{ date: '2026-11-02', pct: -5, note: '', from: 0, to: 0 }];
  assert.equal(review(p, weeks(100, 99.9, 99.8), {}).pct, -5);
});

test('low adherence comes before cutting calories', () => {
  const w = weeks(100, 99.9, 99.8);
  const r = review(plan(), w, { [w[1]!.start]: { adherence: 5 }, [w[2]!.start]: { adherence: 6 } });
  assert.equal(r.title, 'Întâi aderența');
  assert.equal(r.pct, undefined);
});

test('a stall with more eaten than the target asked does not lower the target', () => {
  const w = weeks(100, 99.9, 99.8), at = (a: number, b: number) => ({ [w[1]!.start]: a, [w[2]!.start]: b });
  assert.equal(review(plan(), w, {}, at(14, 8)).pct, undefined);
  assert.match(review(plan(), w, {}, at(14, 8)).body, /cu 11% peste țintă/);
  assert.equal(review(plan(), w, {}, at(2, -6)).pct, -5, 'on target or under it: the target is what has to move');
  assert.equal(review(plan(), w, {}, { [w[2]!.start]: 9 }).pct, undefined, 'one week noted is enough to wait');
  assert.equal(review(plan({ phase: 'maintain' }), weeks(80, 81), {}, { '2026-11-09': 12 }).pct, undefined, 'the same when the weight should hold');
  assert.equal(review(plan(), weeks(100, 98.8, 97.5), {}, { '2026-11-09': 12 }).pct, 5, 'food added for a loss too fast is not held back');
});

test('on pace there is nothing to change; over 1% two weeks in a row slows down', () => {
  assert.equal(review(plan(), weeks(100, 99.5), {}).level, 'good');
  // one fast week is mostly water, so the first one only warns
  assert.equal(review(plan(), weeks(100, 98.5), {}).pct, undefined);
  assert.equal(review(plan(), weeks(100, 98.8, 97.5), {}).pct, 5);
});

test('a stall with a period, bad sleep or high stress is a possible false plateau', () => {
  const w = weeks(100, 99.9, 99.8);
  for (const c of [{ period: true }, { sleep: 3 }, { stress: 2 }]) {
    const r = review(plan(), w, { [w[2]!.start]: c });
    assert.equal(r.title, 'Poate fi un platou fals');
    assert.equal(r.pct, undefined);
  }
});

test('hips going down hold the cut like the waist does', () => {
  const w = weeks(100, 99.9, 99.8);
  const r = review(plan(), w, { [w[1]!.start]: { hips: 110 }, [w[2]!.start]: { hips: 109 } });
  assert.equal(r.pct, undefined);
});

test('maintenance holds within 0.5% and corrects by 5% outside it', () => {
  const p = plan({ phase: 'maintain' });
  assert.equal(review(p, weeks(80, 80.2), {}).level, 'good');
  assert.equal(review(p, weeks(80, 81), {}).pct, -5);
});

test('fat under 20% of the calories is flagged', () => {
  assert.ok(fatTooLow({ kcal: 2000, p: 200, c: 300, f: 40 }));
  assert.ok(!fatTooLow({ kcal: 2000, p: 200, c: 200, f: 60 }));
});

test('a plan from before is rebuilt: a reverse becomes maintenance at its calories, a cut gets the app\'s rate and breaks', () => {
  // a save as JSON, the way it is read: an older plan has no macroRate
  const saved = (o: object): Parameters<typeof migrate>[0] => JSON.parse(JSON.stringify(o));
  const { macroRate: _r, engine: _e, ...before } = plan();
  const d = saved({ v: 1, profile: { ...man, activity: 1.6 }, viada: {}, physio: {}, plan: { ...before, phase: 'reverse', macros: { kcal: 2500, p: 180, c: 250, f: 80 }, pace: 'm', highDays: [] } });
  migrate(d, '2026-12-20');
  assert.ok(!('viada' in d) && !('physio' in d));
  assert.equal(d.profile!.activity, 1.65);
  assert.equal(d.plan!.engine, 'ladder');
  assert.equal(d.plan!.phase, 'maintain');
  assert.equal(d.plan!.maintenance, 2500);
  assert.equal(d.rebuilt, '2026-12-20');
  const cut = saved({ v: 1, profile: { ...man, bf: 30 }, plan: { ...before, ratePct: 0.4 } });
  migrate(cut, '2026-12-20');
  assert.equal(cut.plan!.ratePct, 1);
  assert.equal(cut.plan!.breaks, null);
  assert.equal(cut.plan!.refeeds, 0);
  const fresh: Parameters<typeof migrate>[0] = { v: 1, profile: man, plan: plan() };
  migrate(fresh, '2026-12-20');
  assert.equal(fresh.rebuilt, undefined);
});

test('maintenance from data', () => {
  assert.equal(maintenanceFromData(1770, 0.54), 2364);
  assert.ok(believable(2364, 1900));
  assert.ok(!believable(1700, 1900) && !believable(5200, 1900), 'a journal with holes or slips is not a metabolism');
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

test('joining words like "de" do not hide USDA names; organ meats have Romanian words', () => {
  const organs = parseDb({
    cats: ['Pasăre'], ro: [],
    foods: [[5027, 'Chicken, liver, all classes, raw', 0, 119, 17, 1, 5, 0, 0, 2, 71, [], []], [5023, 'Chicken, gizzard, all classes, raw', 0, 94, 18, 0, 2, 0, 0, 1, 69, [], []]],
  });
  assert.deepEqual(search(organs, 'ficat de pui').map((f) => f.id), ['u5027']);
  assert.deepEqual(search(organs, 'ficatei de pui').map((f) => f.id), ['u5027']);
  assert.deepEqual(search(organs, 'pipote de pui').map((f) => f.id), ['u5023']);
});

test('Romanian foods without a USDA match are found by their Romanian names', () => {
  for (const q of ['jumari', 'mici', 'toba', 'zacusca', 'cozonac']) assert.ok(search(RO_DISHES, q).length > 0, q);
  for (const f of RO_DISHES) assert.ok(Math.abs(f.p * 4 + f.c * 4 + f.f * 9 - f.kcal) / f.kcal < 0.1, f.name);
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

test('decimals get the comma, thousands keep their point', () => {
  assert.equal(commas('Media a trecut de la 104.6 la 103.9 kg.'), 'Media a trecut de la 104,6 la 103,9 kg.');
  assert.equal(commas('Ai pierdut 0.75 kg. Ține și pașii la 8.000–10.000 pe zi.'), 'Ai pierdut 0,75 kg. Ține și pașii la 8.000–10.000 pe zi.');
});

test('steps put back on a new target stop at the floor', () => {
  const steps = [{ date: '2027-01-04', pct: -5, note: '', from: 0, to: 0 }, { date: '2027-01-18', pct: -5, note: '', from: 0, to: 0 }], base = { kcal: 1240, p: 120, c: 100, f: 40 };
  assert.ok(shiftCarbsFat(shiftCarbsFat(base, -5), -5).kcal < 1200, 'both steps would cross it');
  assert.ok(stepped(base, steps, '2027-01-01', 1200).kcal >= 1200);
  assert.deepEqual(stepped({ kcal: 2000, p: 160, c: 200, f: 62 }, steps, '2027-01-10', 1200), shiftCarbsFat({ kcal: 2000, p: 160, c: 200, f: 62 }, -5), 'only the ones since the maintenance was measured');
});

test('a change has the sign of the number on the screen', () => {
  assert.deepEqual([0.04, -0.04, 0, 0.06, -1.25, 12].map((v) => signed(v)), ['0,0', '0,0', '0,0', '+0,1', '−1,3', '+12,0']);
  assert.equal(signed(-0.503, 2), '−0,50');
  assert.equal(signed(-29.6, 0), '−30');
  assert.deepEqual(['Creveți cruzi', 'Șalău, crud', 'MCT', 'ovăz', ''].map(midway), ['creveți cruzi', 'șalău, crud', 'MCT', 'ovăz', '']);
});
