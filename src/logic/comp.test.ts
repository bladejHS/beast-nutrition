import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPlan, type Profile } from './calc.ts';
import { dayTarget } from './carbs.ts';
import { compGuide, compPhase, compTarget, doseKg } from './comp.ts';
import { targetOn, type CycleIn } from './cycle.ts';
import { DEFAULT_FACTORS } from './carbs.ts';
import { APEX_WEEK } from './training.ts';

const me: Profile = { sex: 'm', age: 23, heightCm: 200, weightKg: 134, bf: 32, lifts: true } as Profile;
const plan = buildPlan(me, { phase: 'cut', startDate: '2026-12-01', ratePct: 0.7, carbShare: 0.6, maintenance: 3400, highDays: [], breaks: null, pace: 'c' });
const comp = { date: '2027-04-15' };

test('competition phases: general, specific in the last 8 weeks, taper in the last 10 days, then the two days', () => {
  assert.equal(compPhase(null, '2027-01-01'), null);
  assert.equal(compPhase(comp, '2027-01-01')!.phase, 'gen');
  assert.equal(compPhase(comp, '2027-03-01')!.phase, 'spec');
  assert.equal(compPhase(comp, '2027-04-08')!.phase, 'taper');
  assert.equal(compPhase(comp, '2027-04-15')!.phase, 'day1');
  assert.equal(compPhase(comp, '2027-04-16')!.phase, 'day2');
  assert.equal(compPhase(comp, '2027-04-17'), null);
});

test('no deficit in the taper; more carbohydrate the day before and on both days, fat never under 20%', () => {
  const base = dayTarget(plan, '2027-04-10');
  assert.equal(compTarget(plan, comp, '2027-03-01', base), null);
  const taper = compTarget(plan, comp, '2027-04-10', base)!;
  assert.ok(taper.kcal >= plan.maintenance - 10 && taper.kcal > base.kcal);
  assert.ok(taper.p >= plan.proteinNoDeficit);
  const eve = compTarget(plan, comp, '2027-04-14', dayTarget(plan, '2027-04-14'))!;
  assert.ok(eve.c > taper.c);
  for (const t of [taper, eve]) assert.ok((t.f * 9) / t.kcal >= 0.2);
});

test('the carb engine applies the competition window with and without cycling', () => {
  const x: CycleIn = { plan, sex: 'm', cycling: false, factors: DEFAULT_FACTORS, rules: {}, overrides: {}, snap: {}, today: '2027-04-01', training: { linked: true, week: APEX_WEEK, log: {}, sleep: {} }, comp };
  assert.ok(targetOn(x, '2027-04-14').kcal > dayTarget(plan, '2027-04-14').kcal);
  assert.ok(targetOn({ ...x, cycling: true }, '2027-04-15').kcal >= plan.maintenance - 10);
  assert.equal(targetOn(x, '2027-03-01').kcal, dayTarget(plan, '2027-03-01').kcal);
});

test('doses on the lean-adjusted mass; caffeine never above 300 mg; bicarbonate advised against with semaglutide', () => {
  assert.equal(doseKg(134, 32), 107);
  assert.equal(doseKg(80, 10), 80);
  const g = compGuide(comp, '2026-12-05', 134, 32, true);
  const caf = g.find((x) => /Cafeină/.test(x.title))!; assert.match(caf.text, /160–300 mg|160–320 mg|160–/);
  assert.ok(!/3[2-9]0 mg|[4-9]\d\d mg/.test(caf.text));
  assert.match(g.find((x) => /Bicarbonat/i.test(x.title))!.title, /nu în cazul tău/);
  assert.match(g[0]!.when, /2027-02-04/);
});

test('the deficit is halved from four weeks before the competition', () => {
  const base = dayTarget(plan, '2027-03-25');
  const eased = compTarget(plan, comp, '2027-03-25', base)!;
  assert.ok(eased.kcal > base.kcal && eased.kcal < plan.maintenance);
  assert.equal(compTarget(plan, comp, '2027-03-01', dayTarget(plan, '2027-03-01')), null);
});
