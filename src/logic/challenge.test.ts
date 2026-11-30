import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeChal, chalBest, chalView, markChal, startChal, unmarkChal, type Chal } from './challenge.ts';

test('a round of 7 clean days is won on day 7', () => {
    const list: Chal[] = [];
    const c = startChal(list, 'sugar', 7, '2026-12-01');
    for (let i = 1; i <= 7; i++) markChal(c, `2026-12-0${i}`, 'clean', '2026-12-07');
    assert.equal(c.result, 'won');
    assert.deepEqual(chalBest(list, 'sugar'), { best: 7, wins: 1 });
    assert.equal(activeChal(list, 'sugar'), null);
});

test('one day given in ends the round (zero means zero)', () => {
    const list: Chal[] = [];
    const c = startChal(list, 'fastfood', 14, '2026-12-01');
    markChal(c, '2026-12-01', 'clean', '2026-12-03');
    markChal(c, '2026-12-02', 'slip', '2026-12-03');
    assert.equal(c.result, 'lost');
    assert.equal(chalView(c, '2026-12-03').slipDay, '2026-12-02');
    unmarkChal(c, '2026-12-02');
    assert.equal(c.result, undefined);
});

test('days nobody answered stay open, never clean by themselves', () => {
    const list: Chal[] = [];
    const c = startChal(list, 'junk', 21, '2026-12-01');
    const v = chalView(c, '2026-12-04');
    assert.equal(v.day, 4);
    assert.equal(v.clean, 0);
    assert.deepEqual(v.open, ['2026-12-01', '2026-12-02', '2026-12-03']);
    markChal(c, '2026-12-05', 'clean', '2026-12-04');
    assert.equal(c.marks['2026-12-05'], undefined);
});

test('starting again stops the running round of the same kind', () => {
    const list: Chal[] = [];
    const a = startChal(list, 'sugar', 28, '2026-12-01');
    startChal(list, 'sugar', 7, '2026-12-05');
    assert.equal(a.result, 'stopped');
    assert.equal(activeChal(list, 'sugar')!.days, 7);
    assert.throws(() => startChal(list, 'sugar', 10, '2026-12-05'));
});
