import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOOD_RULES, nitrateGrams, nitrateTip, ruleOfDay } from './foodsci.ts';

test('nitrate grams for ~400 mg', () => {
  assert.equal(nitrateGrams(314), 130);
  assert.equal(nitrateGrams(180), 220);
});

test('nitrate tip only on hard days, 2.5 h before the session', () => {
  assert.equal(nitrateTip('moderate', '18:00'), null);
  assert.equal(nitrateTip(null, '18:00'), null);
  assert.equal(nitrateTip('high', ''), null);
  assert.match(nitrateTip('high', '18:00')?.title ?? '', /15:30/);
  assert.match(nitrateTip('high', '01:00')?.title ?? '', /22:30/);
});

test('one rule per day, cycling through all of them', () => {
  assert.equal(ruleOfDay('2026-12-21'), ruleOfDay('2026-12-21'));
  const seen = new Set(Array.from({ length: FOOD_RULES.length }, (_, i) => ruleOfDay(`2026-12-${String(i + 1).padStart(2, '0')}`).title));
  assert.equal(seen.size, FOOD_RULES.length);
});
