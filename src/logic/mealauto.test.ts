/* The menu that makes itself, for who turned it on: when a day is made, when only its amounts move, when a dish is replaced,
   and that nothing the user ate, chose or emptied is touched. For the others: that no meal is on a day without being asked
   for. Days are built from the real food database. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDb } from './foods.ts';
import { clearAfter, daysAhead, mealStep, seedOn, tidy, type Basis, type Made, type Shelf } from './mealauto.ts';
import { asPlanned, fitDay, generateDay, isLight, lighten, macros, places, PRE_TAG, reframe, regenerate, tplOf, type Frame, type Grams, type Light, type Meal, type Prefs } from './mealplan.ts';
import { mondayOf } from './review.ts';
import { parseBackup } from './store.ts';

const foods = parseDb(JSON.parse(readFileSync('public/foods.json', 'utf8')));
const db = new Map(foods.map((f) => [f.id, f]));
const prefs: Prefs = { meals: 4, exclude: '', allergies: '', maxCook: 60, budget: 0 };
const POST = 'După antrenament';
const TIMES = ['08:00', '12:00', '16:00', '20:00'];
const day: Grams = { p: 180, c: 260, f: 65 };
const frame = (o: Partial<Frame> = {}): Frame => ({ times: TIMES, tags: ['', '', '', ''], work: [false, false, false, false], shares: [0.25, 0.25, 0.25, 0.25], fatShares: [0.25, 0.25, 0.25, 0.25], ...o });
const make = (seed: number, at = frame(), target = day, p = prefs) => generateDay(target, at.shares, at.times, at.tags, foods, p, seed, { fatShares: at.fatShares, work: at.work });
const sum = (list: Meal[]) => macros(list.flatMap((m) => m.items), db);
const names = (list: Meal[]) => list.map(tplOf);
const near = (list: Meal[], target: Grams, by = 2) => {
  const t = sum(list);
  assert.ok(Math.abs(t.p - target.p) <= by && Math.abs(t.c - target.c) <= by && Math.abs(t.f - target.f) <= by, `${t.p.toFixed(1)}/${t.c.toFixed(1)}/${t.f.toFixed(1)} for ${target.p}/${target.c}/${target.f}`);
};
const at = <T,>(list: T[], i: number): T => { const v = list[i]; assert.ok(v !== undefined); return v; };
const basis = (o: Partial<Basis> = {}): Basis => ({ kcal: 2345, ...day, times: TIMES.join(' '), frame: 'low ---- 0000', prefs: '4|||60', ...o });
const bare = (o: Partial<Meal> = {}): Meal => ({ id: 'm', name: 'Omletă', steps: 'pași', time: '08:00', items: [], done: false, tag: '', ...o });

test('a day is made when it is missing, and stays empty when the user emptied it', () => {
  assert.equal(mealStep(undefined, 0, undefined, basis()), 'make');
  assert.equal(mealStep([], 0, basis(), basis()), null);
  assert.equal(mealStep([], 0, undefined, basis()), null);
});

test('a day already made is left alone until something it was made for changes', () => {
  const list = [bare()];
  assert.equal(mealStep(list, 2345, basis(), basis()), null);
  assert.equal(mealStep(list, 2345, basis(), basis({ kcal: 2360, c: 263 })), null, 'under 25 kcal it is not worth another number');
  assert.equal(mealStep(list, 2345, basis(), basis({ kcal: 2210 })), 'grams');
  assert.equal(mealStep(list, 2345, basis(), basis({ times: '09:00 13:00 17:00 21:00' })), 'grams');
  assert.equal(mealStep(list, 2345, basis(), basis({ frame: 'high --pa 0000' })), 'dishes');
  assert.equal(mealStep(list, 2345, basis(), basis({ prefs: '4|somon||60' })), 'dishes');
});

test('today, once started, only its amounts move; an eaten day does not move at all', () => {
  assert.equal(mealStep([bare()], 2345, basis(), basis({ frame: 'high --pa 0000' }), true), 'grams');
  assert.equal(mealStep([bare({ done: true })], 2345, basis(), basis({ kcal: 1900 })), null);
  assert.equal(mealStep([bare({ done: true }), bare({ snack: true })], 2345, basis(), basis({ kcal: 1900 })), null);
});

test('days made before this feature are kept, and only follow the target when they are far from it', () => {
  const four = TIMES.map((time) => bare({ time }));
  assert.equal(mealStep(four, 2300, undefined, basis()), 'adopt');
  assert.equal(mealStep(four, 2700, undefined, basis()), 'grams');
  assert.equal(mealStep(four.slice(1), 1700, undefined, basis()), 'adopt', 'a meal the user took out is not a target that moved');
});

test('the menu covers the rest of the week and, from Friday, the next one too', () => {
  assert.deepEqual(daysAhead('2026-12-21').length, 7);
  assert.deepEqual(daysAhead('2026-12-24'), ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  assert.equal(daysAhead('2026-12-25').at(-1), '2027-01-03');
  assert.equal(daysAhead('2026-12-27').length, 8);
  assert.equal(daysAhead('2026-12-22', true).at(-1), '2027-01-03', 'next week is on the screen');
});

test('the same day gives the same menu, whatever the hour it is made at', () => {
  for (const d of daysAhead('2026-12-21', true)) assert.ok(seedOn(d) >= 0 && Number.isInteger(seedOn(d)));
  assert.notEqual(seedOn('2026-12-21'), seedOn('2026-12-22'));
  assert.deepEqual(names(make(seedOn('2026-12-23'))), names(make(seedOn('2026-12-23'))));
});

test('more eaten than planned comes out of the carbs and fat ahead, never out of the protein, down to half', () => {
  for (let seed = 1; seed < 25; seed++) {
    const before = make(seed).map((m, i) => (i < 2 ? { ...m, done: true } : m)), open = (m: Meal) => !m.done, ahead = sum(before.slice(2));
    assert.equal(lighten(before, 40, db, open), before, 'a coffee with milk changes nothing');
    assert.equal(lighten(before, -500, db, open), before, 'less eaten than planned adds no food');
    const some = lighten(before, 200, db, open), after = sum(some.slice(2));
    assert.deepEqual(some.slice(0, 2), before.slice(0, 2), 'what was eaten does not move');
    assert.ok(ahead.kcal - after.kcal >= 140 && ahead.kcal - after.kcal <= 260, `seed ${seed}: ${ahead.kcal.toFixed(0)} → ${after.kcal.toFixed(0)}`);
    assert.ok(after.p >= ahead.p * 0.9, `seed ${seed}: protein ${ahead.p.toFixed(0)} → ${after.p.toFixed(0)}`);
    const most = sum(lighten(before, 5000, db, open).slice(2));
    assert.ok(most.p >= ahead.p * 0.85 && most.kcal >= ahead.p * 4 + (ahead.c * 4 + ahead.f * 9) * 0.45, `seed ${seed}: never under half, ${most.kcal.toFixed(0)}`);
    assert.ok(most.kcal < after.kcal);
  }
});

test('a meal made smaller goes back to exactly what was planned, unless the user changed it since', () => {
  const before = make(8), open = (m: Meal) => !m.done, small = lighten(before, 300, db, open);
  const light: Light = Object.fromEntries(small.map((m, i) => [m.id, { from: at(before, i).items, to: m.items }]));
  assert.ok(small.every((m) => isLight(m, light)));
  assert.deepEqual(asPlanned(small, light, open, db), before);
  assert.deepEqual(asPlanned(JSON.parse(JSON.stringify(small)), JSON.parse(JSON.stringify(light)), open, db), before, 'also after it was saved');
  const mine = small.map((m, i) => (i === 1 ? { ...m, items: m.items.slice(1), keep: true } : m));
  assert.equal(isLight(at(mine, 1), light), false);
  assert.deepEqual(at(asPlanned(mine, light, open, db), 1), at(mine, 1));
  const eaten = small.map((m, i) => (i === 0 ? { ...m, done: true } : m));
  assert.deepEqual(at(asPlanned(eaten, light, open, db), 0), at(eaten, 0), 'a smaller meal that was eaten stays what it was');
});

test('a started day follows its target as far as its dishes let it', () => {
  const small = frame({ times: ['13:30', '18:40', '20:40', '00:20'], tags: [PRE_TAG, POST, '', ''], shares: [0.33, 0.33, 0.12, 0.22], fatShares: [0.14, 0.28, 0.29, 0.29], work: [false, false, false, true] });
  for (let seed = 1; seed < 25; seed++) {
    const before = make(seed, small).map((m, i) => (i === 0 ? { ...m, done: true } : m)), ahead = sum(before.slice(2));
    const after = fitDay(before, day, { p: day.p, c: day.c - 40, f: day.f - 22 }, db, (m) => m.time === '18:40', 1);
    assert.ok(after, `seed ${seed}`);
    assert.deepEqual(after.slice(0, 2), before.slice(0, 2));
    assert.ok(sum(after.slice(2)).kcal < ahead.kcal - 100, `seed ${seed}`);
  }
});

test('old days are cleaned without touching the ones eaten or the days ahead', () => {
  const made: Made = basis();
  const shelf: Shelf = {
    plan: { '2026-12-01': [bare()], '2026-12-02': [bare({ done: true })], '2026-12-15': [bare()], '2026-12-24': [bare()] },
    made: { '2026-12-01': made, '2026-12-24': made },
    shopTicks: { '2026-12-14': ['Ouă'], '2026-12-21': ['Orez'], '2026-12-28': ['Pui'] },
  };
  assert.equal(tidy(shelf, '2026-12-23'), true);
  assert.deepEqual(Object.keys(shelf.plan), ['2026-12-02', '2026-12-15', '2026-12-24']);
  assert.equal(at(shelf.plan['2026-12-02'] ?? [], 0).steps, '');
  assert.equal(at(shelf.plan['2026-12-24'] ?? [], 0).steps, 'pași');
  assert.deepEqual(Object.keys(shelf.made), ['2026-12-24']);
  assert.deepEqual(Object.keys(shelf.shopTicks), ['2026-12-21', '2026-12-28']);
  assert.equal(tidy(shelf, '2026-12-23'), false, 'a second pass finds nothing');
});

test('the ticks of the old shopping list stay on this week, and a copy saved before the feature opens', () => {
  const local = new Date(), today = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
  const old = parseBackup(JSON.stringify({ v: 1, days: {}, fuel: { cycling: true, shopDone: ['Ouă', 7, 'Orez'] } }));
  assert.deepEqual(old.fuel.shopTicks, { [mondayOf(today)]: ['Ouă', 'Orez'] });
  assert.ok(!('shopDone' in old.fuel));
  assert.deepEqual(old.fuel.made, {});
  assert.equal(old.fuel.prefs.auto, false, 'the menu waits to be asked for');
  const again = parseBackup(JSON.stringify(old));
  assert.deepEqual(again.fuel.shopTicks, old.fuel.shopTicks);
});

test('the meals the app chose leave the days ahead; the eaten and the chosen ones stay', () => {
  const eaten = bare({ id: 'e', done: true }), mine = bare({ id: 'k', keep: true }), snack = bare({ id: 's', snack: true }), made = basis();
  const shelf = {
    plan: { '2026-12-24': [bare()], '2026-12-25': [bare(), bare()], '2026-12-26': [eaten, bare(), mine, snack], '2026-12-27': [bare(), bare()], '2026-12-28': [], '2026-12-29': [mine] },
    made: { '2026-12-25': made, '2026-12-26': made, '2026-12-27': made, '2026-12-29': made },
  };
  assert.equal(clearAfter('2026-12-25', shelf), true);
  assert.deepEqual(shelf.plan, { '2026-12-24': [bare()], '2026-12-25': [bare(), bare()], '2026-12-26': [eaten, mine, snack], '2026-12-28': [], '2026-12-29': [mine] });
  assert.deepEqual(Object.keys(shelf.made), ['2026-12-25', '2026-12-29'], 'what is left is not a menu any more');
  assert.equal(clearAfter('2026-12-25', shelf), false, 'a second pass finds nothing');
});

test('a save from when the menu made itself loses it once, and what is asked for later stays', () => {
  const save = (fuel: object) => parseBackup(JSON.stringify({ v: 1, days: {}, fuel }));
  const plan = { '2026-12-25': [bare()], '2026-12-26': [bare()], '2026-12-30': [bare({ keep: true }), bare()] };
  for (const prefs of [{ meals: 4 }, { meals: 4, auto: true }]) {
    const s = save({ plan: structuredClone(plan), made: { '2026-12-26': basis() }, prefs });
    assert.deepEqual(Object.keys(s.fuel.plan), ['2026-12-25', '2026-12-30']);
    assert.equal(s.fuel.plan['2026-12-30']?.length, 1);
    assert.deepEqual(s.fuel.made, {});
    assert.equal(s.fuel.prefs.auto, false);
    // the user asks for a menu, and later turns the automatic one on again
    s.fuel.plan['2026-12-27'] = [bare()];
    const next = parseBackup(JSON.stringify(s));
    assert.equal(next.fuel.plan['2026-12-27']?.length, 1);
    next.fuel.prefs.auto = true;
    const later = parseBackup(JSON.stringify(next));
    assert.equal(later.fuel.prefs.auto, true);
    assert.equal(later.fuel.plan['2026-12-27']?.length, 1);
  }
  const off = save({ plan: structuredClone(plan), made: {}, prefs: { meals: 4, auto: false } });
  assert.deepEqual(off.fuel.plan, plan, 'already off: those days were left there on purpose');
});

test('a meal alone on its day stands in the slot of its hour, a whole day in its order', () => {
  const hours = ['11:00', '13:25', '15:50', '18:45'], meal = (id: string, time: string, o: Partial<Meal> = {}) => bare({ id, time, ...o });
  const whole = hours.map((h) => meal(h, h));
  assert.deepEqual(places(whole, hours), [0, 1, 2, 3]);
  assert.deepEqual(places(whole, ['08:00', '12:00', '18:30', '20:00']), [0, 1, 2, 3], 'its hours moved, its order did not');
  assert.deepEqual(places([...whole.slice(0, 2), meal('s', '14:30', { snack: true }), ...whole.slice(2)], hours), [0, 1, 4, 2, 3]);
  assert.deepEqual(places([...whole, meal('moved', '13:00')], hours), [0, 1, 2, 3, 4], 'one more than the day has slots');
  assert.deepEqual(places([meal('a', '15:50')], hours), [2]);
  assert.deepEqual(places([meal('a', '18:30'), meal('b', '11:10')], hours), [3, 0]);
  assert.deepEqual(places([meal('a', '15:50'), meal('b', '15:55')], hours).sort(), [1, 2], 'two of them never share a slot');
  assert.deepEqual(places([meal('s', '16:15', { snack: true }), meal('a', '13:00')], hours), [4, 1], 'a snack is on top of the meals');
  assert.deepEqual(places([meal('a', '15:50'), meal('b', '15:50')], hours, (m) => (m.id === 'a' ? 0 : -1)), [0, 2], 'an eaten one is where the journal has it');
  assert.deepEqual(places([meal('a', '03:10')], ['16:30', '20:00', '23:30', '03:00']), [3], 'a night shift runs past midnight');
  assert.deepEqual(places([], hours), []);
});

test('a target that moved keeps every dish and lands on the new numbers', () => {
  const moves: Grams[] = [{ p: 180, c: 230, f: 62 }, { p: 180, c: 300, f: 70 }, { p: 170, c: 240, f: 60 }, { p: 195, c: 260, f: 65 }];
  for (let seed = 1; seed < 13; seed++) for (const to of moves) {
    const before = make(seed), after = fitDay(before, day, to, db);
    assert.ok(after, `seed ${seed}`);
    assert.deepEqual(names(after), names(before));
    assert.deepEqual(after.map((m) => m.items.map((i) => i.foodId)), before.map((m) => m.items.map((i) => i.foodId)), 'the same shopping');
    near(after, to, 4);
  }
});

test('what was eaten keeps its grams, and the meals ahead take the whole difference', () => {
  const before = make(4).map((m, i) => (i === 0 ? { ...m, done: true } : m));
  const to = { p: 180, c: 235, f: 62 };
  const after = fitDay(before, day, to, db, (m) => m.time === '12:00');
  assert.ok(after);
  assert.deepEqual(at(after, 0), at(before, 0));
  assert.deepEqual(at(after, 1), at(before, 1), 'a meal whose hour has come stays too');
  near(after, to, 4);
});

test('a meal the user took out is not put back in the other ones', () => {
  const three = make(5).slice(1), had = sum(three);
  const to = { p: 180, c: 235, f: 65 };
  const after = fitDay(three, day, to, db);
  assert.ok(after);
  const now = sum(after);
  assert.equal(after.length, 3);
  assert.ok(Math.abs(had.c - 25 - now.c) <= 4 && Math.abs(had.p - now.p) <= 4, `${had.c} → ${now.c}`);
});

test('portions nobody would eat are refused, so the day asks instead of guessing', () => {
  assert.equal(fitDay(make(3), day, { p: 180, c: 900, f: 65 }, db), null);
  assert.equal(fitDay([], day, day, db), null);
  assert.equal(fitDay(make(3).map((m) => ({ ...m, done: true })), day, { p: 150, c: 200, f: 60 }, db), null);
});

test('a day whose hours moved but not its places keeps its dishes', () => {
  const later = frame({ times: ['09:00', '13:00', '17:00', '21:00'] });
  for (let seed = 1; seed < 9; seed++) {
    const before = make(seed), after = reframe(before, day, later, foods, prefs, seed);
    assert.deepEqual(names(after), names(before), `seed ${seed}`);
    assert.deepEqual(after.map((m) => m.time), later.times);
    near(after, day);
  }
});

test('when training moves, the dishes that still suit their place stay and only the others change', () => {
  const evening = frame({ tags: ['', '', PRE_TAG, POST], shares: [0.2, 0.2, 0.3, 0.3], fatShares: [0.3, 0.3, 0.15, 0.25] });
  const noon = frame({ tags: ['', PRE_TAG, POST, ''], shares: [0.2, 0.3, 0.3, 0.2], fatShares: [0.3, 0.15, 0.25, 0.3] });
  let kept = 0, all = 0;
  for (let seed = 1; seed < 13; seed++) {
    const before = make(seed, evening), after = reframe(before, day, noon, foods, prefs, seed);
    assert.equal(after.length, 4);
    assert.deepEqual(after.map((m) => m.tag), noon.tags);
    assert.equal(new Set(names(after)).size, 4, 'no dish twice');
    near(after, day);
    all += 4;
    kept += names(after).filter((n) => names(before).includes(n)).length;
  }
  assert.ok(kept >= all * 0.5, `${kept} of ${all} dishes stayed`);
});

test('a food the user excluded leaves the plan, the other dishes stay', () => {
  for (let seed = 1; seed < 13; seed++) {
    const before = make(seed);
    const word = /^[^ ,(]+/.exec(db.get(at(at(before, 1).items, 0).foodId)?.name ?? '')?.[0] ?? '';
    const p = { ...prefs, exclude: word };
    const has = (m: Meal) => m.items.some((i) => (db.get(i.foodId)?.name ?? '').toLowerCase().includes(word.toLowerCase()));
    const after = reframe(before, day, frame(), foods, p, seed);
    assert.ok(!after.some(has), `${word} is still there, seed ${seed}`);
    const untouched = before.filter((m) => !has(m)).map(tplOf);
    assert.ok(untouched.every((n) => names(after).includes(n)), `seed ${seed}: ${untouched.join(', ')} → ${names(after).join(', ')}`);
    assert.equal(after.length, 4);
  }
});

test('a shift brings box meals only in its own hours, and lets go of them after', () => {
  const shift = frame({ work: [false, true, true, false] });
  for (let seed = 1; seed < 9; seed++) {
    const home = make(seed), work = reframe(home, day, shift, foods, prefs, seed);
    assert.deepEqual(work.map((m) => !!m.work), shift.work, `seed ${seed}`);
    near(work, day);
    assert.equal(tplOf(at(work, 0)), tplOf(at(home, 0)), 'breakfast at home did not change');
    const back = reframe(work, day, frame(), foods, prefs, seed);
    assert.ok(back.every((m) => !m.work), `seed ${seed}`);
    near(back, day);
  }
});

test('eaten and chosen meals stay whatever changes around them', () => {
  const late = frame({ times: ['10:00', '14:00', '18:00', '22:00'], tags: ['', '', PRE_TAG, POST] });
  for (let seed = 1; seed < 9; seed++) {
    const list = make(seed);
    const mine = { ...at(make(seed + 20), 2), id: 'chosen', keep: true };
    const before = [{ ...at(list, 0), done: true }, at(list, 1), mine, at(list, 3)];
    const after = reframe(before, day, late, foods, prefs, seed);
    assert.deepEqual(after.find((m) => m.done), at(before, 0));
    const stayed = after.find((m) => m.id === 'chosen');
    assert.ok(stayed?.keep && tplOf(stayed) === tplOf(mine), `seed ${seed}`);
    assert.equal(after.length, 4);
    near(after, day, 6);
  }
});

test('a meal added on a full day takes the place of the nearest one, never of a chosen one', () => {
  const list = make(6), extra = { ...at(make(30), 1), id: 'moved', time: '12:30', keep: true };
  const after = reframe([...list, extra], day, frame(), foods, prefs, 6);
  assert.equal(after.length, 4);
  assert.ok(after.some((m) => m.id === 'moved'));
  assert.ok(!names(after).includes(tplOf(at(list, 1))) || tplOf(extra) === tplOf(at(list, 1)));
  assert.equal(names(after).filter((n) => names(list).includes(n)).length >= 3, true);
});

test('fewer meals a day keeps the nearest ones and stays on target', () => {
  const three = frame({ times: ['08:00', '14:00', '20:00'], tags: ['', '', ''], work: [false, false, false], shares: [1 / 3, 1 / 3, 1 / 3], fatShares: [1 / 3, 1 / 3, 1 / 3] });
  for (let seed = 1; seed < 9; seed++) {
    const after = reframe(make(seed), day, three, foods, { ...prefs, meals: 3 }, seed);
    assert.equal(after.length, 3);
    near(after, day);
  }
});

test('a day made fresh by reframe is as good as one made by the generator', () => {
  const a = reframe([], day, frame(), foods, prefs, 7), b = regenerate([], day, frame().shares, TIMES, frame().tags, foods, prefs, 7, frame().fatShares);
  assert.deepEqual(names(a), names(b));
  near(a, day);
});
