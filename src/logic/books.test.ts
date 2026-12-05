import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookAudit, metSyndrome, proteinPerMeal, type LoggedDay } from './books.ts';
import { bookStack, type Supp } from './wellness.ts';

const m = (kcal: number, p: number, f = kcal * 0.3 / 9, fiber = 10) => ({ kcal, p, f, fiber });
const week = (meals: ReturnType<typeof m>[]): LoggedDay[] => Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-0${i + 1}`, meals }));

test('protein per meal is 0.3 g/kg, between 20 and 40 g', () => {
  assert.equal(proteinPerMeal(134), 40);
  assert.equal(proteinPerMeal(80), 24);
  assert.equal(proteinPerMeal(50), 20);
});

test('thin data says nothing', () => {
  assert.deepEqual(bookAudit(week([m(600, 40), m(700, 45)]).slice(0, 3), 134), []);
});

test('an even day with protein in every meal passes', () => {
  const out = bookAudit(week([m(650, 45), m(700, 45), m(650, 45), m(500, 40)]), 134);
  assert.deepEqual(out.map((x) => x.id), ['ok']);
});

test('a big dinner after a small day is flagged', () => {
  const out = bookAudit(week([m(300, 25), m(500, 40), m(1400, 80)]), 134);
  assert.ok(out.some((x) => x.id === 'backload'));
  assert.ok(out.some((x) => x.id === 'protein-spread'));
});

test('low fat and low fibre are flagged', () => {
  const lean = (kcal: number) => m(kcal, 45, (kcal * 0.12) / 9, 4);
  const out = bookAudit(week([lean(650), lean(700), lean(650), lean(500)]), 134);
  assert.ok(out.some((x) => x.id === 'fat-low'));
  assert.ok(out.some((x) => x.id === 'fibre-low'));
});

test('metabolic syndrome counts what is known', () => {
  assert.equal(metSyndrome({ waist: 120 }), null);
  const r = metSyndrome({ waist: 120, tg: 180, hdl: 38, glucose: 95 })!;
  assert.equal(r.count, 3);
  assert.equal(r.of, 4);
});

const supp = (product: string, ingredient: string, mgPerDay: number): Supp => ({ id: product, product, brand: '', ingredient, serving: '', mgPerDay, time: '', freq: 'zilnic', start: '', notes: '' });

test('the supplement check knows the books', () => {
  const out = bookStack([supp('Fat burner X', 'Sinefrină', 20), supp('Fier', 'Fier', 30), supp('C', 'Vitamina C', 2000), supp('Creatină', 'Creatină', 5000)]);
  assert.equal(out.filter((x) => x.level === 'warn').length, 3);
  assert.ok(out.some((x) => /testate de terți/.test(x.text)));
  assert.deepEqual(bookStack([supp('Creatină', 'Creatină', 5000)]).map((x) => x.level), ['info']);
  const more = bookStack([supp('Mg', 'Magneziu', 500), supp('L-carnitină', 'Carnitină', 2000), supp('Ibuprofen', 'Ibuprofen', 800)]);
  assert.equal(more.filter((x) => x.level === 'warn').length, 2);
  assert.ok(more.some((x) => /fără efect dovedit/.test(x.text)));
});

test('energy availability and carbohydrate per kg are flagged from the books, with lean-adjusted mass', () => {
  const day = (kcal: number) => [m(kcal * 0.3, 50, (kcal * 0.3 * 0.22) / 9), m(kcal * 0.3, 50, (kcal * 0.3 * 0.22) / 9), m(kcal * 0.4, 60, (kcal * 0.4 * 0.22) / 9)];
  const wk = (kcal: number, ex: number): LoggedDay[] => Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-0${i + 1}`, meals: day(kcal), ex }));
  const low = bookAudit(wk(2400, 800), 134, { bf: 32, cycling: false });
  assert.ok(low.some((x) => x.id === 'ea-low'));
  const fed = bookAudit(wk(3600, 300), 134, { bf: 32, cycling: true });
  assert.ok(!fed.some((x) => x.id === 'ea-low'));
  assert.ok(!fed.some((x) => x.id === 'carb-low'));
});
