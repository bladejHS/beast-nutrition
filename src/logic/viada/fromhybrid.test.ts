import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../hybridfeed.ts';
import { powerToWeight, withHybrid } from './fromhybrid.ts';

const row = (extra: Record<string, unknown>) => ({ savedAt: 1, feed: { today: '2026-12-14', days: {}, ...extra } });

test('HYBRID event and heat fill only empty answers; watts per kilo now and at the goal weight', () => {
  const f = parseFeed(row({ event: { date: '2027-03-01', name: 'Selecție', type: 'selection' }, heat: { start: '2026-12-10', day: 5, active: true }, ftp: [{ machine: 'row', name: 'Rower', w: 201 }, { machine: 'x', w: 'bad' }] }));
  assert.ok(f);
  const L = withHybrid({}, f, '2026-12-14');
  assert.equal(L.answers['eventDate'], '2027-03-01');
  assert.equal(L.answers['eventType'], 'tactical');
  assert.equal(L.answers['eventMode'], 'event');
  assert.equal(L.answers['hotTraining'], true);
  assert.equal(L.from.length, 2);
  const own = withHybrid({ eventDate: '2027-05-01', eventType: 'ultra' }, f, '2026-12-14');
  assert.equal(own.answers['eventDate'], '2027-05-01', 'the athlete\'s own date wins');
  assert.equal(withHybrid({}, f, '2027-03-02').answers['eventDate'], undefined, 'a past event is ignored');
  assert.deepEqual(powerToWeight(f, 134, 110), [{ name: 'Rower', w: 201, wkg: 1.5, wkgGoal: 1.83 }]);
  assert.deepEqual(powerToWeight(null, 134, 110), []);
  const old = parseFeed(row({}));
  assert.ok(old);
  assert.equal(old.event, null); assert.equal(old.heat, null); assert.deepEqual(old.ftp, []);
});
