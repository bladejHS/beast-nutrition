import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ownDishes, prepFor, THE } from './prep.ts';
import { plannedFoods } from './mealplan.ts';

/** Every food the plan's templates can put on a plate (read from mealplan.ts, where they are not exported). */
function templateFoods(): string[] {
  const src = readFileSync(new URL('./mealplan.ts', import.meta.url), 'utf8');
  const out = new Set<string>();
  for (const m of src.matchAll(/(?:protein|carb|fat|veg): \[([^\]]*)\]/g)) for (const n of m[1]!.matchAll(/'([^']+)'/g)) out.add(n[1]!);
  return [...out];
}

test('every food of the plan has a way to cook it', () => {
  const foods = templateFoods();
  assert.ok(foods.length > 40);
  const missing = foods.filter((f) => /^$|cum faci de obicei/.test(prepFor('x', [{ name: f, g: 100 }]).steps.join('')));
  assert.deepEqual(missing, []);
});

test('the steps start with what takes longest and end at the plate', () => {
  const p = prepFor('Pui cu orez și legume', [{ name: 'Piept de pui, crud', g: 180 }, { name: 'Orez alb crud', g: 80 }, { name: 'Broccoli crud', g: 150 }, { name: 'Ulei de măsline', g: 9 }]);
  assert.match(p.steps[0]!, /orez/i);
  assert.match(p.steps[0]!, /130 ml/);
  assert.match(p.steps[1]!, /Pieptul de pui \(180 g\)/);
  assert.match(p.steps.at(-1)!, /Asamblează/);
  assert.match(p.steps.join(' '), /două lingurițe|2 lingurițe/);
  assert.ok(p.min >= 20);
});

test('boiled potatoes and eggs when the dish says so', () => {
  const p = prepFor('Ouă cu cartofi și salată', [{ name: 'Cartofi cruzi', g: 250 }, { name: 'Ou întreg, crud', g: 110 }]);
  assert.match(p.steps.join(' '), /apă rece cu sare/);
  assert.match(p.steps.join(' '), /9 minute/);
});

/** The names of the plan's dishes, and the ones eaten cold from a box. */
const SOURCE = readFileSync(new URL('./mealplan.ts', import.meta.url), 'utf8');
const dishes = [...SOURCE.matchAll(/\{ name: '([^']+)',([^\n]*)/g)].map((m) => ({ name: m[1] ?? '', box: /portable: true/.test(m[2] ?? '') }));

test('the dishes with their own words are still on the menu, and every box for work is one of them', () => {
  const names = dishes.map((d) => d.name), own = ownDishes();
  assert.ok(names.length > 50 && own.length > 25);
  assert.deepEqual(own.filter((n) => !names.includes(n)), []);
  assert.deepEqual(dishes.filter((d) => d.box && !own.includes(d.name)).map((d) => d.name), []);
});

test('every food of the plan can be said with its article', () => {
  const first = plannedFoods().filter((n) => !/^Ou\b/.test(n)).map((n) => (n === 'Albuș de ou' ? 'albușuri' : n === 'Ovăz fulgi, crud' ? 'fulgi' : n.toLowerCase().split(/[ ,]/)[0] ?? ''));
  assert.deepEqual([...new Set(first)].filter((w) => !THE[w]), []);
});

test('what is ready to eat is not cooked, and noodles are not rice', () => {
  const said = (name: string) => prepFor('x', [{ name, g: 100 }]).steps.join(' ');
  for (const ready of ['Piept de curcan feliat', 'Somon afumat', 'Pastramă de vită', 'Rondele de orez expandat', 'Fasole neagră fiartă', 'Mozzarella light', 'Iaurt grecesc 2%']) assert.doesNotMatch(said(ready), /tigaie|cuptor|clocot/, ready);
  assert.match(said('Tăiței de orez, cruzi'), /^Tăițeii de orez .*8 minute în apă fierbinte/);
  assert.match(said('Varză de Bruxelles'), /tăiată în două/);
  assert.match(said('Ceapă verde'), /crudă/);
  assert.match(said('Carne de vițel, crudă'), /^Carnea de vițel/);
});

test('foods cooked alike share one step, and a pinch of oil is not divided', () => {
  const p = prepFor('Curcan cu salată', [{ name: 'Piept de curcan, crud', g: 160 }, { name: 'Ulei de măsline', g: 3 }, { name: 'Salată verde', g: 150 }, { name: 'Roșii', g: 150 }]);
  assert.equal(p.steps.filter((s) => /zeamă de lămâie sau oțet/.test(s)).length, 1);
  assert.match(p.steps.join(' '), /Salata verde și roșiile \(300 g\)/);
  assert.match(p.steps.join(' '), /Uleiul \(3 g, adică jumătate de linguriță\).*îl pui la final, crud/);
  assert.doesNotMatch(p.steps.join(' '), /o parte la gătit|Pornește întâi/);
});

test("the user's own food gets a step too", () => {
  assert.deepEqual(prepFor('Cârnați de curcan cu salată', [{ name: 'Cârnați de curcan', g: 150 }]).steps, ['Cârnați de curcan (150 g): cum scrie pe ambalaj sau cum faci de obicei.']);
});

test('a dish says how it comes together, only with the foods it has', () => {
  const wrap = (fat: boolean) => prepFor('Wrap rece cu pui și legume', [
    { name: 'Piept de pui, crud', g: 120, role: 'protein' }, { name: 'Lipie tortilla', g: 80, role: 'carb' }, ...(fat ? [{ name: 'Avocado', g: 30, role: 'fat' } as const] : []), { name: 'Roșii', g: 150, role: 'veg' }], 'Wrap rece cu pui și legume');
  assert.match(wrap(true).steps.at(-1) ?? '', /piept de pui, avocado \(30 g\) și roșii \(150 g\), cu carnea feliată rece\. O pui în lipie tortilla \(80 g\)/);
  assert.match(wrap(false).steps.at(-1) ?? '', /piept de pui și roșii \(150 g\)/);
  assert.equal(wrap(false).steps.length, 2, 'the tomatoes stay raw');
  const shake = prepFor('Shake de whey cu banană și ovăz', [{ name: 'Whey (proteină din zer)', g: 40, role: 'protein' }, { name: 'Ovăz fulgi, crud', g: 30, role: 'carb' }, { name: 'Banană', g: 150, role: 'veg' }], 'Shake de whey cu banană și ovăz');
  assert.equal(shake.min, 0, 'oats shaken with water are not cooked');
  assert.doesNotMatch(shake.steps.join(' '), /Fierbe/);
  const swapped = prepFor('Omletă cu pui și legume', [{ name: 'Piept de pui, crud', g: 150, role: 'protein' }, { name: 'Spanac crud', g: 150, role: 'veg' }], 'Omletă cu pâine și legume');
  assert.doesNotMatch(swapped.steps.join(' '), /Bate/, 'a chicken breast is not beaten like eggs');
  assert.match(swapped.steps.join(' '), /Pieptul de pui \(150 g\)/);
});

test('peanut butter is not taken for nuts', () => {
  assert.match(prepFor('Pâine cu unt de arahide', [{ name: 'Unt de arahide', g: 26 }]).steps.join(' '), /Untul de arahide \(26 g\)/);
});
