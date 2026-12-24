import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeTrail } from './trail.ts';

test('the way back leads to where each screen was left, one step at a time', () => {
  const t = makeTrail();
  t.push({ place: 'Setări', y: 780, tile: '[data-tab="carte"]' });
  t.push({ place: 'Cartea', y: 300, tile: '[data-bk="ch:3"]' });
  assert.deepEqual(t.back('Cartea'), { place: 'Cartea', y: 300, tile: '[data-bk="ch:3"]' });
  assert.equal(t.back('Setări')?.y, 780);
  assert.equal(t.back('Setări'), null);
});

test('a way back that jumps over screens drops them', () => {
  const t = makeTrail();
  t.push({ place: 'Cartea', y: 300, tile: '' });
  t.push({ place: 'Capitolul 14', y: 5200, tile: '' });
  assert.equal(t.back('Cartea')?.y, 300);
  assert.equal(t.back('Capitolul 14'), null);
});

test('a screen that was never left has no step, and the trail starts over', () => {
  const t = makeTrail();
  t.push({ place: 'Rapoarte', y: 900, tile: '' });
  assert.equal(t.back('Setări'), null);
  assert.equal(t.back('Rapoarte'), null);
});

test('a tab clears the trail', () => {
  const t = makeTrail();
  t.push({ place: 'Setări', y: 780, tile: '' });
  t.clear();
  assert.equal(t.back('Setări'), null);
});
