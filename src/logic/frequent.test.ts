import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frequentFoods, remember } from './frequent.ts';
import type { Food } from './foods.ts';
import type { Entry } from './store.ts';

const food = (id: string, name: string) => ({ id, name, cat: '', kcal: 100, p: 10, c: 10, f: 1, fiber: 0 }) as unknown as Food;
const e = (name: string, extra: Partial<Entry> = {}) => ({ id: `x${Math.random()}`, name, g: 100, kcal: 1, p: 1, c: 1, f: 1, fiber: 0, ...extra }) as Entry;

test('the foods added most often come first, planned meals and imports left out', () => {
  const foods = [food('a', 'Ou'), food('b', 'Skyr'), food('c', 'Orez')];
  const days = {
    '2026-11-28': [[e('Ou'), e('Skyr')], [e('Orez', { from: 'plan' })]],
    '2026-11-29': [[e('Ou'), e('Skyr')], [e('Orez', { from: 'plan' }), e('Orez', { id: 'mfp:1' })]],
    '2026-11-30': [[e('Ou')], [e('Orez')]],
    '2026-06-01': [[e('Orez'), e('Orez'), e('Orez'), e('Orez')]],
  };
  const top = frequentFoods(days, foods, '2026-12-01');
  assert.deepEqual(top.map((t) => [t.food.id, t.n]), [['a', 3], ['b', 2]]);
});

test('a frequent food stays in the recent list', () => {
  const recent = Array.from({ length: 60 }, (_, i) => food(`f${i}`, `F${i}`));
  const out = remember(recent, food('new', 'Nou'), new Set(['F59']));
  assert.equal(out[0]!.id, 'new');
  assert.ok(out.some((f) => f.id === 'f59'));
  assert.ok(!remember(recent, food('new', 'Nou')).some((f) => f.id === 'f59'));
});
