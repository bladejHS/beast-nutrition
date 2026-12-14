import test from 'node:test';
import assert from 'node:assert/strict';
import { ownCache, ownWorker } from './update.ts';

test('the forced update leaves the other apps on bladejhs.github.io alone', () => {
  const base = 'https://bladejhs.github.io/beast-nutrition/';
  assert.equal(ownWorker('https://bladejhs.github.io/beast-nutrition/', base), true);
  assert.equal(ownWorker('https://bladejhs.github.io/aquila/', base), false);
  assert.equal(ownWorker('https://bladejhs.github.io/', base), false);
  assert.equal(ownCache('bn-1765700000000-abc'), true);
  assert.equal(ownCache('hybrid-v86'), false);
  assert.equal(ownCache('branded-data', ['branded-data']), false);
});
