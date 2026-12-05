import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APEX_GEN, APEX_SPEC, APEX_WEEK, classify, FALLBACK_WEEK, weight, weightKey, DEFAULT_WEIGHTS, type Weights } from './training.ts';
import { intraAdvice } from './timing.ts';

test('the Hybrid365 week: strength days HIGH, threshold and long run MODERATE, Sunday recovery', () => {
  assert.deepEqual(FALLBACK_WEEK.map((d) => classify(d).demand), ['high', 'moderate', 'high', 'high', 'high', 'moderate', 'rest']);
  assert.match(classify(FALLBACK_WEEK[3]!).reason, /picioare/, 'Lower Body is the leg day');
});

test('runs weigh by their effort: threshold above long, long above Zone 2, the walk is a walk', () => {
  const s = (id: string) => FALLBACK_WEEK.flat().find((x) => x.id === id)!;
  assert.equal(weightKey(s('tue-thr')), 'thr');
  assert.equal(weightKey(s('sat-long')), 'long');
  assert.equal(weightKey(s('mon-run')), 'run');
  assert.equal(weightKey(s('sun-walk')), 'walk');
  assert.equal(weightKey(s('fri-emom')), 'amrap', 'the Power Finisher is an EMOM, not mobility');
  assert.ok(weight(s('tue-thr')) > weight(s('sat-long')) && weight(s('sat-long')) > weight(s('mon-run')));
});

test('a long run of 90 minutes is a HIGH day and asks for carbs during it', () => {
  const long = { ...FALLBACK_WEEK[5]![0]!, min: 90 };
  assert.equal(classify([long]).demand, 'high');
  assert.equal(intraAdvice([long], 'normal').level, 'advised');
});

test('weights saved before the new run kinds existed fall back to the defaults', () => {
  const { thr: _t, long: _l, ...old } = DEFAULT_WEIGHTS;
  assert.equal(weight(FALLBACK_WEEK[1]![1]!, old as Weights), DEFAULT_WEIGHTS.thr);
});

test('the APEX weeks: both lower days HIGH, Sunday rest; the competition weeks add work and keep Sunday off', () => {
  for (const w of [APEX_WEEK, APEX_GEN, APEX_SPEC]) {
    const d = w.map((x) => classify(x).demand);
    assert.equal(d[6], 'rest');
    assert.ok(['high', 'moderate'].includes(d[2]!), 'the quality run is never a low day');
  }
  const base = APEX_WEEK.map((x) => classify(x).demand);
  assert.equal(base[0], 'high'); assert.equal(base[3], 'high');
  const load = (w: typeof APEX_WEEK) => w.reduce((a, x) => a + classify(x).load, 0);
  assert.ok(load(APEX_GEN) > load(APEX_WEEK), 'the events add work in the general phase');
});
