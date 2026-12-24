import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guessFrom, HEALTHY, levelAt, LEVELS, LIMITS, SIGNS, within, type Sign } from './bodyfat.ts';
import type { Sex } from './calc.ts';
import { bodyFigure } from '../screens/bodyshape.ts';

const SEXES: Sex[] = ['m', 'f'];
const pick = (list: Sign[], bf: number): Sign => {
  const s = list.find((x) => x.bf === bf);
  assert.ok(s, `a sign for ${bf}%`);
  return s;
};

test('the levels are the ones of the video, from the highest down', () => {
  assert.deepEqual(LEVELS.m.map((l) => l.bf), [50, 40, 30, 20, 15, 12, 10, 8, 5]);
  assert.deepEqual(LEVELS.f.map((l) => l.bf), [50, 40, 30, 20, 15, 12, 10]);
});

test('the signs of a question cover the whole range without holes', () => {
  for (const sex of SEXES) for (const list of [SIGNS[sex].belly, SIGNS[sex].limbs]) {
    for (const s of list) assert.ok(s.low <= s.bf && s.bf <= s.high, s.text);
    list.slice(1).forEach((s, i) => assert.equal(s.high, list[i]?.low, s.text));
  }
});

test('two signs that agree give their own level', () => {
  const g = guessFrom(pick(SIGNS.m.belly, 30), pick(SIGNS.m.limbs, 30));
  assert.deepEqual(g, { bf: 30, low: 25, high: 36, apart: null });
});

test('the belly weighs more than the arms, and a disagreement widens the range', () => {
  const g = guessFrom(pick(SIGNS.m.belly, 40), pick(SIGNS.m.limbs, 20));
  assert.equal(g.bf, 33);
  assert.equal(g.apart, 'belly');
  assert.ok(g.low <= 20 && g.high >= 40);
  assert.equal(guessFrom(pick(SIGNS.m.belly, 20), pick(SIGNS.m.limbs, 45)).apart, 'limbs');
});

test('every answer lands inside its own range and inside the limits', () => {
  for (const sex of SEXES) for (const a of SIGNS[sex].belly) for (const b of SIGNS[sex].limbs) {
    const g = guessFrom(a, b);
    assert.ok(g.low <= g.bf && g.bf <= g.high, `${sex} ${a.bf} ${b.bf}`);
    assert.equal(within(sex, g.bf), g.bf);
  }
});

test('the closest level is found, also past the ends', () => {
  assert.equal(levelAt('m', 33).bf, 30);
  assert.equal(levelAt('m', 36).bf, 40);
  assert.equal(levelAt('m', 55).bf, 50);
  assert.equal(levelAt('f', 10).bf, 10);
  assert.equal(within('f', 4), LIMITS.f[0]);
  assert.ok(HEALTHY.m[0] < HEALTHY.m[1]);
});

test('the figure is drawn at every percent, and widens with it', () => {
  for (const sex of SEXES) for (let bf = LIMITS[sex][0]; bf <= LIMITS[sex][1]; bf++) assert.doesNotMatch(bodyFigure(sex, bf, 't'), /NaN|undefined/);
  assert.notEqual(bodyFigure('m', 20, 't'), bodyFigure('m', 21, 't'));
});
