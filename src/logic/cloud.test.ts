import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCode, verdict, type SyncInfo } from './cloud.ts';

const TODAY = '2026-12-23';
const info = (x: Partial<SyncInfo> = {}): SyncInfo => ({ modified: 100, pushed: 100, at: 100, day: TODAY, ...x });

test('the copy saved later on another device is taken', () => {
  assert.equal(verdict(200, info(), TODAY), 'take');
  assert.equal(verdict(200, info({ modified: 0, pushed: 0, day: '' }), TODAY), 'take', 'also on a device that never sent anything');
});

test('a change made here after that copy was saved goes to the cloud', () => {
  assert.equal(verdict(100, info({ modified: 300 }), TODAY), 'send');
  assert.equal(verdict(200, info({ modified: 300 }), TODAY), 'send', 'the last change wins');
});

test('nothing moves when both hold the same, except once a day', () => {
  assert.equal(verdict(100, info(), TODAY), 'rest');
  assert.equal(verdict(100, info({ day: '2026-12-22' }), TODAY), 'send');
  assert.equal(verdict(200, info({ day: '2026-12-22' }), TODAY), 'take', 'the first look of the day still takes what is newer');
});

test('an empty cloud gets the copy from here', () => {
  assert.equal(verdict(0, info(), TODAY), 'send');
});

test('a link code is read however it was typed, and nothing else passes for one', () => {
  assert.equal(normalizeCode(' abcd efgh-jkmn pqrs '), 'ABCD-EFGH-JKMN-PQRS');
  for (const bad of ['', 'ABCD', 'ABCD-EFGH-JKMN-PQR0', null, 42]) assert.equal(normalizeCode(bad), null);
});
