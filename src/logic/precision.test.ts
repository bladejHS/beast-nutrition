/* 2026-11-15, the user: "asigură-te de precizia macronutrienților din planul de masă generat". Every generated day,
   from the real food database, for several targets and 3, 4 or 5 meals, must land within a gram or two of each macro. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDb } from './foods.ts';
import { fitDay, generateDay, lighten, macros, type Meal } from './mealplan.ts';

const foods = parseDb(JSON.parse(readFileSync('public/foods.json', 'utf8')));
const db = new Map(foods.map((f) => [f.id, f]));

test('generated days hit protein, carbs and fat within 2 g, from the real database', () => {
  const days = [{ p: 210, c: 328, f: 60 }, { p: 210, c: 391, f: 60 }, { p: 210, c: 271, f: 70 }, { p: 180, c: 220, f: 60 }, { p: 160, c: 150, f: 55 }];
  for (const day of days) for (const n of [3, 4, 5]) for (let seed = 1; seed < 13; seed++) {
    const times = ['08:00', '11:30', '15:00', '18:30', '21:00'].slice(0, n);
    const meals = generateDay(day, times.map(() => 1 / n), times, [], foods, { meals: 4, exclude: '', allergies: '', maxCook: 60, budget: 0 }, seed);
    const t = macros(meals.flatMap((m) => m.items), db);
    const msg = `${JSON.stringify(day)} ${n} meals, seed ${seed}: ${t.p.toFixed(1)} / ${t.c.toFixed(1)} / ${t.f.toFixed(1)}`;
    assert.ok(Math.abs(t.p - day.p) <= 2 && Math.abs(t.c - day.c) <= 2 && Math.abs(t.f - day.f) <= 2, msg);
    assert.ok(meals.flatMap((m) => m.items).every((i) => i.g >= 0 && Number.isInteger(i.g)), msg);
  }
});

/** What a title promises, and the foods that keep the promise. */
const SAID: [RegExp, RegExp][] = [
  [/orez/i, /orez/i], [/cartofi/i, /cartofi/i], [/paste/i, /paste/i], [/pâine|sandviș/i, /pâine|baghetă/i], [/wrap|burrito|quesadilla|pita/i, /lipie/i], [/bulgur/i, /bulgur/i], [/hrișcă/i, /hrișcă/i],
  [/mămăligă/i, /mălai/i], [/tăiței/i, /tăiței/i], [/ovăz/i, /ovăz/i], [/curmale/i, /curmale/i], [/varză/i, /varză/i], [/broccoli/i, /broccoli/i], [/castraveți/i, /castraveți/i], [/rucola/i, /rucola/i], [/roșii/i, /roșii/i], [/fasole/i, /fasole/i], [/banană/i, /banană/i],
];
const missing = (m: Meal) => SAID.flatMap(([word, food]) => (word.test(m.name) && !m.items.some((it) => food.test(db.get(it.foodId)?.name ?? '')) ? [`${m.name}: ${m.items.map((it) => db.get(it.foodId)?.name).join(', ')}`] : []));

test('a dish has on the plate what its name says, however few carbs the day has (2026-12-25)', () => {
  const prefs = { meals: 4, exclude: '', allergies: '', maxCook: 30, budget: 0 } as const, times = ['08:00', '12:00', '16:00', '20:00'];
  for (const c of [60, 90, 115, 150, 240]) for (let seed = 1; seed < 25; seed++) {
    const day = { p: 170, c, f: 58 }, work = times.map((_, i) => seed % 3 === 0 && i > 0 && i < 3), tags = ['', 'Înainte de antrenament', 'După antrenament', ''];
    const meals = generateDay(day, [0.2, 0.3, 0.3, 0.2], times, tags, foods, prefs, seed, { work });
    assert.deepEqual(meals.flatMap(missing), [], `${c} g, seed ${seed}`);
    assert.ok(Math.abs(macros(meals.flatMap((m) => m.items), db).c - c) <= (c < 100 ? 30 : 8), `${c} g, seed ${seed}: ${macros(meals.flatMap((m) => m.items), db).c.toFixed(0)}`);
    // the same dishes in smaller amounts, or lighter because something else was eaten, keep their side too
    const less = fitDay(meals, day, { p: 170, c: c * 0.75, f: 52 }, db, () => false, 1);
    assert.deepEqual((less ?? []).flatMap(missing), [], `${c} g, seed ${seed}, smaller`);
    assert.deepEqual(lighten(meals, 500, db, () => true).flatMap(missing), [], `${c} g, seed ${seed}, lighter`);
  }
});

test('the meals inside a shift are portable ones, and the day still lands on its macros (2026-11-28)', () => {
  const day = { p: 210, c: 310, f: 65 };
  const times = ['05:30', '09:05', '12:40', '17:00'];
  const work = [false, true, true, false];
  for (let seed = 1; seed < 9; seed++) {
    const meals = generateDay(day, times.map(() => 0.25), times, [], foods, { meals: 4, exclude: '', allergies: '', maxCook: 60, budget: 0 }, seed, { work });
    const t = macros(meals.flatMap((m) => m.items), db);
    assert.ok(Math.abs(t.p - day.p) <= 2 && Math.abs(t.c - day.c) <= 2 && Math.abs(t.f - day.f) <= 2, `seed ${seed}: ${t.p}/${t.c}/${t.f}`);
    assert.deepEqual(meals.map((m) => !!m.work), work, `seed ${seed}`);
    // at home, no box meal
    assert.ok(!/^(Wrap rece|Sandviș|Pita cu pui|Ouă fierte|Burrito rece|Shake de whey|Rondele|Pachet dulce|Jerky)/.test(meals[3]!.name), meals[3]!.name);
  }
});
