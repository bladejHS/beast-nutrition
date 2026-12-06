import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Profile } from './calc.ts';
import { checkSafety, flagText, proteinFloor, proteinRedLine, rateCap, rateTarget } from './safety.ts';

const me: Profile = { sex: 'm', age: 23, heightCm: 200, weightKg: 134, bf: 32, activity: 1.5, lifts: true } as Profile;

test('the protein floor is the number every denominator agrees on', () => {
  // obese: protein = height in cm = 200 g (Pyramid p. 90); the floor is the low end 2.2 of 2.4 → ~185 g
  const floor = proteinFloor(me, 105);
  assert.equal(floor, 185);
  // RP ch. 3: never under 0.5 g/lb
  assert.equal(proteinRedLine(me), 145);
  assert.equal(proteinFloor(me), 185);
});

test('the rate cap is 1% a week, from the books', () => {
  // RP ch. 9 and Pyramid p. 197: 0.5–1% for every body; the aim is the middle
  assert.equal(rateCap(32), 1);
  assert.equal(rateCap(10), 1);
  assert.equal(rateTarget(32), 0.75);
});

test('nothing is flagged when the week is in order', () => {
  const flags = checkSafety({ profile: me, goalKg: 105, proteinG: 215, ratePct: -0.9, kcal: 2600, kcalFloor: 1500 });
  assert.deepEqual(flags, []);
});

test('protein under the red line comes before anything else', () => {
  const flags = checkSafety({ profile: me, goalKg: 105, proteinG: 120, ratePct: -1.6, kcal: 2600, kcalFloor: 1500 });
  assert.equal(flags[0]!.id, 'protein-red');
  assert.equal(flags[0]!.level, 'stop');
  assert.ok(flags.some((f) => f.id === 'too-fast'));
  assert.match(flagText(flags[0]!).body, /0,5 g\/lb/);
});

test('losing faster than the cap asks for more food, not less', () => {
  const [f] = checkSafety({ profile: me, goalKg: 105, proteinG: 215, ratePct: -1.5, kcal: 2600, kcalFloor: 1500 });
  assert.equal(f!.id, 'too-fast');
  assert.match(flagText(f!).body, /Se adaugă mâncare/);
});

test('a stalled week is information, and the calorie floor is a stop', () => {
  const flags = checkSafety({ profile: me, goalKg: 105, proteinG: 215, ratePct: -0.1, kcal: 1400, kcalFloor: 1500 });
  assert.equal(flags[0]!.id, 'kcal-floor');
  assert.ok(flags.some((f) => f.id === 'too-slow' && f.level === 'info'));
});

test('a week with no food logged says nothing about protein', () => {
  const flags = checkSafety({ profile: me, goalKg: 105, proteinG: null, ratePct: -0.9, kcal: 2600, kcalFloor: 1500 });
  assert.equal(flags.length, 0);
});
