import test from 'node:test';
import assert from 'node:assert/strict';
import { carbAdvice, clearanceH, dayKind, gastric, intraMix, isAnaerobic, isImpact, kidneyHour, liverAt, LIVER_CAP, muscleReady, protocol, statusOf, sugarSplit } from './physio.ts';
import { classify, SYS2_WEEK, FALLBACK_WEEK, ALL_ROUNDER_WEEK } from './training.ts';

test('the fallback week is HYBRID\'s All Rounder: lifting + fighting or leg days are HIGH, Sunday rests', () => {
  assert.equal(FALLBACK_WEEK, ALL_ROUNDER_WEEK);
  assert.deepEqual(ALL_ROUNDER_WEEK.map((d) => classify(d).demand), ['high', 'high', 'high', 'high', 'moderate', 'moderate', 'rest']);
});

test('kind of day: hybrid, strength, endurance, rest', () => {
  assert.deepEqual(SYS2_WEEK.map((d) => dayKind(d)), ['HYBRID', 'HILC', 'LIHC', 'HILC', 'HYBRID', 'HILC', 'REST']);
  assert.ok(isImpact(SYS2_WEEK[0]!), 'agility and plyometrics load the bone');
  assert.ok(!isImpact(SYS2_WEEK[5]!), 'sprints on the AirBike do not');
  assert.ok(isAnaerobic(SYS2_WEEK[2]!) && isAnaerobic(SYS2_WEEK[3]!));
  assert.ok(!isAnaerobic(SYS2_WEEK[1]!));
});

test('glucose against fructose, with the share of carbs that has data', () => {
  const s = sugarSplit([{ c: 60, fru: 10 }, { c: 40, fru: null }]);
  assert.equal(s.c, 100); assert.equal(s.fru, 10); assert.equal(s.glu, 90); assert.equal(s.coverage, 0.6);
});

test('gastric emptying: fat slows the stomach; a fat meal under 3 h before training is flagged, not blocked', () => {
  assert.equal(clearanceH(0, 0), 0.5);
  assert.equal(clearanceH(25, 0), 3);
  assert.equal(clearanceH(80, 20), 4);
  const g = gastric([{ at: 600, c: 50, fru: 0, f: 28, fiber: 4 }], 660, 760);
  assert.ok(g.risk && g.risk.f === 28 && g.risk.beforeMin === 160);
  assert.ok(g.busy && g.leftMin > 0);
  assert.equal(gastric([{ at: 600, c: 50, fru: 0, f: 15, fiber: 0 }], 660, 760).risk, null, '15 g of fat is fine');
  assert.equal(gastric([{ at: 400, c: 50, fru: 0, f: 30, fiber: 0 }], 660, 760).risk, null, 'more than 3 h before');
});

test('liver: half full in the morning, fills with meals, never above its capacity, drains in training', () => {
  const meals = [{ at: 480, c: 120, fru: 30, f: 10, fiber: 5 }, { at: 720, c: 120, fru: 30, f: 10, fiber: 5 }];
  const morning = liverAt([], 420, 420, null);
  const fed = liverAt(meals, 900, 420, null);
  assert.equal(morning, 55);
  assert.ok(fed > morning && fed <= LIVER_CAP);
  const trained = liverAt(meals, 900, 420, { start: 780, min: 60, intensity: 1 });
  assert.ok(trained < fed);
  assert.ok(liverAt(Array.from({ length: 10 }, (_, i) => ({ at: 420 + i * 30, c: 200, fru: 100, f: 0, fiber: 0 })), 1000, 420, null) <= LIVER_CAP);
});

test('muscle readiness follows yesterday, today so far, and what training already used', () => {
  assert.equal(muscleReady({ yesterday: 1, todayGlu: 100, todayDue: 100, usedLoad: 0 }), 100);
  assert.ok(muscleReady({ yesterday: 0.5, todayGlu: 0, todayDue: 100, usedLoad: 0 }) < 40);
  assert.ok(muscleReady({ yesterday: 1, todayGlu: 100, todayDue: 100, usedLoad: 90 }) <= 55);
});

test('kidneys: plain water over 1 L in an hour is an alert, electrolyte drinks do not count', () => {
  const d = (time: string, ml: number, iso = false) => ({ time, ml, iso });
  assert.equal(kidneyHour([d('10:00', 500), d('10:30', 400)], 650).level, 'near');
  assert.equal(kidneyHour([d('10:00', 600), d('10:30', 500)], 650).level, 'over');
  assert.equal(kidneyHour([d('10:00', 600), d('10:30', 500, true)], 650).level, 'ok');
  assert.equal(kidneyHour([d('08:00', 1500)], 650).ml, 0, 'older than an hour');
});

test('intra-workout mix: sodium per litre, glucose by duration, at most 6 % and 1 L an hour', () => {
  const short = intraMix({ minutes: 45, tempC: 20, sweatLh: null, kg: 134 });
  assert.equal(short.glu, 0);
  const long = intraMix({ minutes: 120, tempC: 28, sweatLh: 1.5, kg: 134 });
  assert.equal(long.mlH, 1000);
  assert.equal(long.naL, 900);
  assert.equal(long.gluH, 45);
  assert.ok(long.pct <= 6);
  const hot = intraMix({ minutes: 180, tempC: 30, sweatLh: null, kg: 80 });
  assert.ok(hot.pct <= 6 && hot.mlH <= 1000);
});

test('protocol: Bone Shield in a deficit or on impact days, bicarbonate only on anaerobic days, never protein', () => {
  const base = { kind: 'HYBRID' as const, intraMin: 90, kg: 134, epaDhaMg: 400, ca: 600, p: 900, caRef: 1000, pRef: 700, mix: intraMix({ minutes: 90, tempC: 20, sweatLh: null, kg: 134 }), bicarbOn: false };
  const cut = protocol({ ...base, status: statusOf('cut'), impact: false, anaerobic: false });
  assert.equal(cut.find((x) => x.id === 'bone')!.badge, 'Bone Shield activ');
  assert.ok(!cut.some((x) => x.id === 'bicarb'));
  assert.ok(!cut.find((x) => x.id === 'omega3')!.ok);
  const keep = protocol({ ...base, status: statusOf('maintain'), impact: false, anaerobic: true });
  assert.equal(keep.find((x) => x.id === 'bone')!.badge, undefined);
  assert.ok(keep.some((x) => x.id === 'bicarb'));
  assert.ok(!keep.some((x) => /prote|amino|bcaa|eaa|colagen|whey/i.test(`${x.title} ${x.how}`)));
  assert.match(carbAdvice('LIHC', 90).intra, /glucoză/);
});
