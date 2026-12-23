import test from 'node:test';
import assert from 'node:assert/strict';
import { FEED_KEY } from './hybridfeed.ts';
import { feedSleep, feedStrength, trainingApp } from './source.ts';
import { dayPlan, readTraining } from './training.ts';

const MON = '2027-01-11', TUE = '2027-01-12', WED = '2027-01-13';
const feed = {
  v: 1, today: TUE, start: '2027-01-04',
  days: {
    [MON]: { title: 'Upper', rest: false, easy: false, sessions: [{ id: 'mon-lift-UP1', name: 'Upper 1', kind: 'workout', min: 60 }] },
    [TUE]: { title: 'Lower', rest: false, easy: false, sessions: [{ id: 'tue-lower-LO1', name: 'Jos 1', kind: 'workout', min: 55 }] },
    [WED]: { title: 'Cardio', rest: false, easy: true, sessions: [{ id: 'wed-c-z2', name: 'Cardio ușor · Bicicletă', kind: 'run', min: 35 }] },
  },
  log: { [MON]: [{ block: 'mon-lift-UP1', name: 'Upper 1', kind: 'workout', min: 58, rpe: 8 }] },
  sleep: { [MON]: 7.5, [TUE]: 'x' },
};
const store = (row: unknown) => ({ getItem: (k: string) => (k === FEED_KEY && row ? JSON.stringify(row) : null) });
const rung = store({ savedAt: 1, app: 'rung', feed });

test('the feed says which app it came from', () => {
  assert.equal(trainingApp(rung), 'RUNG');
  assert.equal(trainingApp(store({ savedAt: 1, feed })), 'HYBRID');
  assert.equal(trainingApp(store(null)), null);
});

test('RUNG\'s days and log rate the food days: a long leg day is high, easy cardio is not', () => {
  const t = readTraining(rung, TUE);
  assert.equal(t.linked, true);
  assert.equal(dayPlan(t, TUE, TUE, 1).rating.demand, 'high');
  assert.equal(dayPlan(t, WED, TUE, 2).rating.demand, 'low');
  const mon = dayPlan(t, MON, TUE, 0);
  assert.equal(mon.basis, 'actual');
  assert.equal(mon.rating.demand, 'moderate');
});

test('strength comes from what was lifted in RUNG, while it is recent', () => {
  const lifted = (strength: unknown, today: unknown = TUE) => store({ savedAt: 1, app: 'rung', feed: { ...feed, today, strength } });
  assert.equal(feedStrength(lifted(2.3), TUE), 2.3);
  assert.equal(feedStrength(lifted(-3), '2027-01-26'), -3);
  assert.equal(feedStrength(lifted(2.3), '2027-01-27'), null, 'nothing sent for over two weeks');
  for (const none of [rung, lifted(null), lifted('2'), lifted(2, null), store(null)]) assert.equal(feedStrength(none, TUE), null);
});

test('nights noted in RUNG reach the recovery screen', () => {
  assert.deepEqual(feedSleep(rung), { [MON]: 7.5 });
  assert.deepEqual(readTraining(rung, TUE).sleep, { [MON]: 7.5 });
});
