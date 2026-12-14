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

import { paceAtGoal } from './fromhybrid.ts';
import { hydrationPlan } from './hydration.ts';
import type { SessionDemand } from './demand.ts';

test('pace at the goal weight, the test-day fluids and the heat refill for a heavy athlete', () => {
  const f = parseFeed(row({ run: { thrKmh: 10 } }));
  assert.deepEqual(paceAtGoal(f, 134, 110), { now: '6:00', goal: '4:56' });
  assert.equal(paceAtGoal(parseFeed(row({})), 134, 110), null);
  const s: SessionDemand = { id: 'sat-am-evt-thr', name: 'Test Day · Selecție', min: 90, day: 5, discipline: 'run', intensity: 'max', importance: 'essential', rpe: null, suggested: false, stressor: 'HILC', energetic: true, psychological: true, kcal: 900, peri: 'E_PEAK', pm: false };
  const H = hydrationPlan({ hotTraining: true }, [s], [], 134);
  assert.equal(H.sessions[0]!.before90, 800); assert.equal(H.sessions[0]!.before30, 400);
  assert.ok(H.traces.some((t) => t.id === 'water-heat-large'));
  assert.ok(!hydrationPlan({}, [s], [], 80).traces.some((t) => t.id === 'water-heat-large'));
});
