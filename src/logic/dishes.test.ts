/* A dish against its own plate: what it is called, what may take a food's place in it and how it is cooked. Days are made
   from the real food database, with little room and with a lot, at home and at work, and foods left out. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDb } from './foods.ts';
import { asPlanned, fitDay, generateDay, isLight, lighten, mealOptions, retitle, substitute, swaps, tplOf, type Grams, type Light, type Meal, type Prefs } from './mealplan.ts';
import { prepFor } from './prep.ts';

const foods = parseDb(JSON.parse(readFileSync('public/foods.json', 'utf8')));
const db = new Map(foods.map((f) => [f.id, f]));
const prefs = (exclude = ''): Prefs => ({ meals: 4, exclude, allergies: '', maxCook: 60, budget: 0 });
const nameOf = (id: string) => db.get(id)?.name ?? '';
const plate = (m: Meal) => m.items.map((i) => nameOf(i.foodId));
const TIMES = ['08:00', '12:00', '16:00', '20:00'], EVEN = [0.25, 0.25, 0.25, 0.25], PLAIN = ['', '', '', ''];
const make = (day: Grams, seed: number, work = false, exclude = '') => generateDay(day, EVEN, TIMES, PLAIN, foods, prefs(exclude), seed, { work: TIMES.map(() => work) });
const DAYS: Grams[] = [{ p: 160, c: 60, f: 45 }, { p: 170, c: 130, f: 40 }, { p: 150, c: 220, f: 60 }, { p: 180, c: 320, f: 85 }];
const EXCLUDED = ['', 'rosii', 'nuci, migdale', 'telemea', 'banana'];
const many: Meal[] = DAYS.flatMap((day, d) => [false, true].flatMap((work) => EXCLUDED.flatMap((x, e) => [1, 2, 3].flatMap((s) => make(day, d * 40 + e * 7 + s, work, x)))));
/** One dish, from a kitchen that has only its foods. */
const option = (dish: string, kitchen: string[], goal: Grams): Meal => {
  const found = mealOptions(goal, foods.filter((f) => kitchen.includes(f.name)), prefs(), '12:00', '', 1).find((m) => tplOf(m) === dish);
  assert.ok(found, dish);
  return found;
};
const WHEY = 'Whey (proteină din zer)', SKYR = ['Skyr natur', 'Miere', 'Nuci', 'Zmeură'], WRAP = ['Piept de pui, crud', 'Lipie tortilla', 'Avocado', 'Salată verde', 'Roșii'], JERKY = ['Jerky de vită (carne uscată)', 'Banană', 'Migdale', 'Morcovi'];
const at = (m: Meal, food: RegExp): number => { const i = m.items.findIndex((x) => food.test(nameOf(x.foodId))); assert.ok(i >= 0, `${food} in ${m.name}`); return i; };

/** What a title can promise, and what on the plate keeps the promise. */
const PROMISED: [RegExp, RegExp][] = [
  [/telemea/, /telemea/i], [/pesto/, /pesto/i], [/hummus/, /hummus/i], [/tahini/, /tahini/i], [/susan/, /susan/i], [/unt de arahide/, /unt de arahide/i], [/ nuci/, /nuci/i], [/migdale/, /migdale/i], [/ovăz/, /ovăz/i], [/whey/, /whey/i],
  [/roșii/, /roșii/i], [/castraveți/, /castraveți/i], [/rucola/, /rucola/i], [/broccoli/, /broccoli/i], [/varză/, /varză/i], [/fasole/, /fasole/i], [/banană/, /banană/i], [/curmale/, /curmale/i],
  [/cartofi dulci/, /cartofi dulci/i], [/cartofi noi/, /cartofi noi/i], [/orez brun/, /orez brun/i], [/basmati/, /basmati/i], [/Paste|paste/, /paste/i], [/^Pita/, /pita/i], [/^(?:Wrap|Burrito|Quesadilla)/, /lipie tortilla/i], [/^Sandviș/, /pâine|baghetă/i], [/^Shakshuka/, /roșii/i],
];
const honest = (m: Meal, why = '') => {
  const foodsOn = plate(m);
  for (const [said, real] of PROMISED) if (said.test(m.name)) assert.ok(foodsOn.some((f) => real.test(f)), `${m.name} has [${foodsOn.join(', ')}] ${why}`);
};

test('a dish is called by what is on its plate, whatever the day leaves room for', () => {
  assert.ok(many.length > 400);
  for (const m of many) honest(m);
  for (const day of DAYS) for (const s of [5, 6]) {
    const made = make(day, s);
    for (const m of [...lighten(made, 700, db, () => true), ...(fitDay(made, day, { ...day, c: day.c * 0.7, f: day.f * 0.6 }, db, () => false, 1) ?? [])]) honest(m, 'made smaller');
  }
});

test('nuts, cheese or pesto that did not fit are out of the name too, and an omelette is never "with eggs"', () => {
  assert.equal(option('Skyr cu fructe și nuci', SKYR, { p: 35, c: 30, f: 0 }).name, 'Skyr cu fructe');
  assert.equal(option('Sandviș cu mozzarella, roșii și pesto', ['Mozzarella light', 'Pâine integrală', 'Pesto', 'Roșii'], { p: 25, c: 45, f: 3 }).name, 'Sandviș cu mozzarella și roșii');
  assert.equal(option('Rondele de orez cu unt de arahide și whey', [WHEY, 'Rondele de orez expandat', 'Unt de arahide', 'Banană'], { p: 35, c: 40, f: 0 }).name, 'Rondele de orez cu whey');
  assert.equal(option('Pâine cu unt de arahide, banană și whey', [WHEY, 'Pâine integrală', 'Unt de arahide'], { p: 35, c: 40, f: 12 }).name, 'Pâine cu unt de arahide și whey');
  for (const m of many) if (tplOf(m).startsWith('Omletă')) assert.doesNotMatch(m.name, /ouă|ulei/);
});

test('a meal made smaller for the day gets its name back with its amounts', () => {
  const full = option('Skyr cu fructe și nuci', SKYR, { p: 40, c: 30, f: 14 }), day = [full];
  const small: Meal[] = [{ ...full, name: 'Skyr cu fructe', items: full.items.filter((i) => i.role !== 'fat') }];
  const light: Light = { [full.id]: { from: full.items, to: small[0]?.items ?? [] } };
  assert.match(full.name, /și (?:nuci|fistic|migdale)$/);
  assert.ok(small.every((m) => isLight(m, light)));
  assert.deepEqual(asPlanned(small, light, () => true, db), day);
  assert.deepEqual(asPlanned([{ ...full, items: [{ foodId: 'gone', role: 'protein', g: 10 }] }], undefined, () => true, db)[0]?.name, full.name, 'a food that is no longer in the base leaves the name alone');
});

test('potatoes are not called new potatoes, and a food the title already has is not said twice', () => {
  assert.equal(retitle('Păstrăv cu cartofi noi și salată', 'Cartofi noi', 'Cartofi cruzi'), 'Păstrăv cu cartofi și salată');
  assert.equal(retitle('Ton cu orez basmati și legume', 'Orez brun crud', 'Orez basmati crud'), 'Ton cu orez basmati și legume');
  assert.equal(retitle('Shake de whey cu banană și ovăz', 'Ovăz fulgi, crud', 'Banană'), 'Shake de whey cu banană');
});

test('a sandwich stays in bread, and a box for work gets only what is good cold', () => {
  const names = (m: Meal, food: RegExp) => swaps(m, at(m, food), foods, prefs(), db).map((f) => f.name);
  const goal = { p: 35, c: 45, f: 12 };
  const wrap = option('Wrap rece cu pui și legume', WRAP, goal), pack = option('Jerky de vită cu fructe și nuci', JERKY, goal), toast = option('Pâine cu unt de arahide, banană și whey', [WHEY, 'Pâine integrală', 'Unt de arahide', 'Banană'], goal);
  assert.ok(names(wrap, /lipie/i).length >= 4 && names(wrap, /lipie/i).every((n) => /lipie|pâine|baghetă|rondele/i.test(n)));
  assert.ok(names(toast, /pâine/i).some((n) => /secară/.test(n)));
  assert.ok(!names(wrap, /avocado|hummus|ulei/i).includes('Orez alb crud'));
  assert.ok(names(wrap, /salată|roșii|castraveți|ardei/i).every((n) => !/vinete|fasole verde|dovlecei|conopidă/i.test(n)));
  assert.ok(names(pack, /măr|banană/i).every((n) => !/orez|cartofi|miere/i.test(n)), 'a fruit gives way to a fruit');
  assert.deepEqual(names(pack, /jerky/i).filter((n) => /cod|tocată|skyr|iaurt/i.test(n)), []);
  const bread = foods.find((f) => f.name === 'Pâine integrală');
  assert.ok(bread);
  const changed = substitute(wrap, at(wrap, /lipie/i), bread, db);
  assert.match(changed.name, /^Sandviș rece cu /);
  assert.ok(plate(changed).includes('Pâine integrală'));
});

test('swapping one food keeps the side of the dish on the plate', () => {
  const chia = foods.find((f) => f.name === 'Semințe de chia');
  assert.ok(chia);
  const shake = option('Shake de whey cu banană și ovăz', [WHEY, 'Ovăz fulgi, crud', 'Migdale', 'Banană'], { p: 40, c: 40, f: 14 }), fat = shake.items.findIndex((i) => i.role === 'fat');
  assert.ok(fat >= 0);
  const next = substitute(shake, fat, chia, db);
  assert.ok(plate(next).includes('Ovăz fulgi, crud'), next.name);
  honest(next);
});

test('the preparation speaks of the foods on the plate, each step once', () => {
  const seen = new Set<string>();
  for (const m of many) {
    const key = `${m.name}|${plate(m).join()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { steps } = prepFor(m.name, m.items.map((i) => ({ name: nameOf(i.foodId), g: i.g, role: i.role })), tplOf(m)), text = steps.join(' ');
    assert.ok(steps.length > 0, key);
    assert.equal(new Set(steps).size, steps.length, key);
    assert.doesNotMatch(text, /[{}[\]]|undefined|NaN| ,|  /, key);
    for (const s of steps) assert.match(s, /^[A-ZȘȚÎÂĂ].*[.]$/, key);
    for (const [word, food] of [[/miere/i, /miere/i], [/curmale/i, /curmale/i], [/skyr/i, /skyr/i], [/iaurt/i, /iaurt/i], [/avocado/i, /avocado/i], [/uleiul|în ulei/i, /ulei/i], [/telemea/i, /telemea/i], [/(?:^|[ (])ouă|albușuri/i, /^ou|albuș/i], [/orezul/i, /orez/i]] as const) {
      if (word.test(text)) assert.ok(plate(m).some((f) => food.test(f)), `${word} in the preparation of ${key}`);
    }
  }
  assert.ok(seen.size > 80);
});
