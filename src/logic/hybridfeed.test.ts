import test from 'node:test';
import assert from 'node:assert/strict';
import { FEED_KEY, parseFeed } from './hybridfeed.ts';
import { dayPlan, readTraining } from './training.ts';

const feedRow = {
  v: 1, savedAt: 1765600000000,
  feed: {
    v: 1, today: '2026-12-15', start: '2026-12-07',
    days: {
      '2026-12-14': { title: 'Viteză + Jos (șold)', rest: false, sessions: [
        { id: 'mon-am-lower-lifts', name: 'Forță · jos (șold)', kind: 'workout', min: 44, part: 'am' },
        { id: 'mon-pm-c-ana-thr', name: 'Intervale anaerobe · AirBike', kind: 'run', min: 30, part: 'pm' },
      ] },
      '2026-12-15': { title: 'Sus (împins) + Kickboxing', rest: false, sessions: [
        { id: 'tue-am-upper-lifts', name: 'Forță · sus (împins)', kind: 'workout', min: 47, part: 'am' },
        { id: 'tue-pm-f-tech', name: 'Kickboxing · tehnică', kind: 'rounds', focus: 'combo', min: 60, part: 'pm' },
        { id: 'bad' },
      ] },
      '2026-12-20': { title: 'Odihnă', rest: true, sessions: [{ id: 'sun-am-rec', name: 'Refacere ușoară', kind: 'routine', min: 30, part: 'am' }] },
      'not-a-date': { sessions: [] },
    },
    log: { '2026-12-14': [{ block: 'mon-am-lower-lifts', name: 'Forță · jos (șold)', kind: 'workout', min: 20, rpe: 9 }] },
    readiness: { date: '2026-12-15', cns: 80, musc: 70, overall: 75, state: 'BUN' },
    weight: { kg: 130, body: [{ date: '2026-12-14', kg: 130 }, { date: '2026-12-13', kg: 'x' }] },
  },
};

test('HYBRID feed: checked on the way in, foreign or broken parts dropped', () => {
  const f = parseFeed(feedRow);
  assert.ok(f);
  assert.equal(f.days['2026-12-15']!.sessions.length, 2, 'the session without fields is dropped');
  assert.equal(f.days['not-a-date'], undefined);
  assert.deepEqual(f.body, [{ date: '2026-12-14', kg: 130 }]);
  assert.equal(f.readiness?.overall, 75);
  assert.equal(parseFeed({ feed: { today: 'x' } }), null);
  assert.equal(parseFeed(null), null);
});

test('with the feed, NUTRIX rates each date on HYBRID\'s plan for that date and on what was done', () => {
  const store = { getItem: (k: string) => (k === FEED_KEY ? JSON.stringify(feedRow) : null) };
  const t = readTraining(store, '2026-12-15');
  assert.equal(t.linked, true);
  assert.equal(t.week[1]![1]!.id, 'tue-pm-f-tech');
  assert.equal(t.week[6]![0]!.id, 'sun-am-rec');
  const tue = dayPlan(t, '2026-12-15', '2026-12-15', 1);
  assert.equal(tue.rating.demand, 'high', 'lifting and kickboxing on the same day');
  const mon = dayPlan(t, '2026-12-14', '2026-12-15', 0);
  assert.equal(mon.basis, 'actual');
  assert.equal(mon.done[0]!.min, 20);
  assert.equal(mon.done[0]!.name, 'Forță, jos (șold)', 'a name reads as one phrase, whatever joins it in the training app');
  assert.equal(t.week[1]![1]!.name, 'Kickboxing, tehnică');
  assert.equal(t.days!['2026-12-15']![0]!.name, 'Forță, sus (împins)');
});
