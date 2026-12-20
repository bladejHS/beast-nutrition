import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, type Profile } from './calc.ts';
import { DEFAULT_FACTORS, weekFuel } from './carbs.ts';
import { glp1WaterL, habitNotes, waistRisk } from './evidence.ts';
import { caffeineMg } from './supl-guide.ts';
import type { Demand } from './training.ts';

const man: Profile = { sex: 'm', age: 23, heightCm: 200, weightKg: 134, bf: 32, activity: 1.55, lifts: true };

test('waist: WHO/IDF cut-offs and half the height', () => {
  assert.equal(waistRisk('m', 90, 200)?.level, 'ok');
  assert.equal(waistRisk('m', 96, 200)?.level, 'raised');
  assert.equal(waistRisk('m', 120, 200)?.level, 'high');
  assert.equal(waistRisk('m', 120, 200)?.whtr, 0.6);
  assert.equal(waistRisk('f', 82, 170)?.level, 'raised');
  // under the sex cut-off but past half the height still counts
  assert.equal(waistRisk('f', 79, 155)?.level, 'raised');
  assert.equal(waistRisk('m', 0, 200), null);
});

test('habits: sleep under 7 h and steps under 8000 give advice, good weeks give none', () => {
  assert.equal(habitNotes({ sleepH: 7.5, steps: 9000 }).length, 0);
  assert.equal(habitNotes({ sleepH: 6 }).length, 1);
  assert.equal(habitNotes({ steps: 4000 }).length, 1);
  assert.equal(habitNotes(undefined).length, 0);
});

test('caffeine: 3 mg per kg, never past 400 mg', () => {
  assert.equal(caffeineMg(80), 250);
  assert.equal(caffeineMg(134), 400);
  assert.equal(caffeineMg(160), 400);
});

test('GLP-1 water: 35 ml per kg', () => {
  assert.equal(glp1WaterL(134), 4.7);
});

test('carb cycling in a cut: no day goes over maintenance', () => {
  // a small deficit leaves little room above the plan, so the HIGH factor alone would cross maintenance
  const plan = buildPlan(man, { phase: 'cut', startDate: '2026-11-02', ratePct: 0.4, carbShare: 0.6, maintenance: 3200, highDays: [], breaks: null, pace: 'c' });
  const demand = (d: string): Demand => (d.endsWith('02') || d.endsWith('05') ? 'high' : 'rest');
  const days = weekFuel(plan, '2026-11-02', demand, { ...DEFAULT_FACTORS, high: 3 }, 'm');
  assert.ok(days.every((d) => d.kcal <= plan.maintenance), days.map((d) => d.kcal).join(','));
  assert.ok(days.some((d) => d.demand === 'high' && d.kcal > plan.macros.kcal));
});
