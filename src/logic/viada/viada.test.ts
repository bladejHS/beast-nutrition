import test from 'node:test';
import assert from 'node:assert/strict';
import { SYS2_WEEK, type Session } from '../training.ts';
import { decide, type DecisionInput } from './decision.ts';
import { analyzeWeek, classifyDay, periCategory, sessionKcal } from './demand.ts';
import { bmr, choosePhase, energyOf, fromAnswers } from './energy.ts';
import { equivalent } from './foodintel.ts';
import { giProfile } from './gi.ts';
import { hydrationPlan, sweatRateOf } from './hydration.ts';
import { searchKb, VIADA_NUTRITION_KNOWLEDGE_BASE } from './kb.ts';
import { proteinFor } from './macros.ts';
import { periFor, TABLE_7_1 } from './peri.ts';
import { bodyOf, completeness, type Answers } from './profile.ts';
import { safetyFlags } from './supps.ts';
import { weeklyReview, type WeeklyInput } from './weekly.ts';

const TODAY = '2026-12-11';
const base: Answers = {
  age: 30, sex: 'm', heightCm: 180, weightKg: 85, dailyActivity: 'light', eventMode: 'permanent', meals: '4',
  'obj.hybrid': '3', medsAnswered: 'no', conditionsAnswered: 'no', sleepH: 7.5, firstMeal: '08:00', trainTime: '17:00', sleepTo: '07:00', sleepFrom: '23:00',
};
const run = (a: Answers, over: Partial<DecisionInput> = {}) => decide({ answers: a, week: SYS2_WEEK, supps: [], gi: [], sweat: [], measured: null, today: TODAY, glp1: false, adjustPct: 0, signal: null, ...over });
const easyWeek: Session[][] = [[{ id: 'a', name: 'Upper Strength', kind: 'workout', min: 60 }], [], [{ id: 'b', name: 'Easy Run (Zone 2)', kind: 'run', min: 40 }], [], [{ id: 'c', name: 'Lower Strength', kind: 'workout', min: 60 }], [], []];

test('knowledge base: every entry has a page and a summary, Table 7.1 is exact, search works', () => {
  for (const e of VIADA_NUTRITION_KNOWLEDGE_BASE) { assert.ok(e.pages && e.principle.length > 20, e.id); }
  assert.deepEqual(TABLE_7_1.map((r) => [r.cat, r.carb, r.protein]), [['S_LIGHT', 0.5, 0.25], ['S_HIGH', 1, 0.25], ['E_LOW_SHORT', 0.5, 0.25], ['E_MID', 1, 0.25], ['E_LONG', 1, 0.5], ['E_PEAK', 1.5, 0.25]]);
  assert.ok(searchKb('omega-3').some((e) => e.id === 'fat-essential'));
  assert.ok(searchKb('p304').length > 0 || searchKb('304').length > 0);
});

test('1. new athlete with no data: nothing is invented, case A asks for the profile', () => {
  const d = run({});
  assert.equal(d.readyForPlan, false);
  assert.equal(d.energyStrategy, null);
  assert.equal(d.macroStrategy, null);
  assert.equal(d.primaryAction.case, 'A');
  assert.ok(d.missingInformation.length >= 5);
});

test('2. complete profile: ready, traced, macros add up, weekly total kept', () => {
  const d = run({ ...base, bfPct: 18, curKcal: 2800, weightPastKg: 85.4, weightPastWeeks: 3 });
  assert.equal(d.readyForPlan, true);
  const m = d.macroStrategy!;
  for (const day of m.days) assert.ok(Math.abs(day.p * 4 + day.c * 4 + day.f * 9 - day.kcal) <= 4, `day ${day.day}`);
  assert.ok(d.traces.some((t) => t.provenance === 'BOOK_DIRECT'));
  assert.ok(d.traces.some((t) => t.provenance === 'EVIDENCE_EXTENSION' && t.source));
  assert.equal(d.energyStrategy!.energy.calibrated, 'answers');
});

test('3. unknown body fat: no body fat is invented, Mifflin is used, BMI ≥ 30 uses an adjusted mass', () => {
  const b = bodyOf({ ...base, bfPct: null, weightKg: 134, heightCm: 200 })!;
  assert.equal(b.bf, null);
  assert.equal(b.refKind, 'adjusted');
  assert.equal(bmr(b).method, 'mifflin');
  const p = proteinFor(b, 'CUT').g;
  assert.ok(p < 2.5 * 134 && p < 2.2 * 134 * 0.8, `protein ${p} not multiplied by the whole weight`);
});

test('4. high training frequency and 5. double days: Sistemul 2 is read as a demanding week', () => {
  const d = run(base);
  const map = d.trainingDemandMap;
  assert.ok(map.sessionsPerWeek >= 10);
  assert.deepEqual(map.doubleDays, [0, 1, 3]);
  assert.ok(d.actions.some((a) => a.case === 'D'));
  const gap = run({ ...base, doubleGapH: 3 });
  assert.ok(gap.trainingDemandMap.shortGaps.length > 0);
});

test('6. long endurance sessions: long day class, Table 7.1 two-hour row, GI practice protocol (case E)', () => {
  const week: Session[][] = [[], [], [], [], [], [{ id: 'long', name: 'Long Run', kind: 'run', min: 160 }], []];
  const d = run(base, { week });
  assert.equal(d.trainingDemandMap.days[5]!.cls, 'long_endurance');
  assert.equal(d.periWorkoutStrategy[0]!.cat, 'E_LONG');
  assert.ok(d.actions.some((a) => a.case === 'E'));
  assert.ok(d.hydrationStrategy.sessions[0]!.before90 === 800, 'over 2.5 h: 800 ml 90 min before');
});

test('7. hybrid competition: the event day takes the peak row, never everyday training', () => {
  assert.equal(periCategory('run', 'hard', 50, true), 'E_PEAK');
  assert.equal(periCategory('run', 'hard', 50, false), 'E_MID');
  const d = run(base);
  assert.ok(d.periWorkoutStrategy.every((p) => p.cat !== 'E_PEAK'));
});

test('8. fat loss: a cut at a body-fat-based rate, critical days keep more calories', () => {
  const a = { ...base, 'obj.hybrid': '2', 'obj.fat_loss': '3', bfPct: 30, weightKg: 110 };
  const d = run(a);
  const ph = d.energyStrategy!.phase;
  assert.equal(ph.phase, 'CUT');
  assert.ok(ph.ratePct <= -0.5 && ph.ratePct >= -1);
  const days = d.macroStrategy!.days;
  const tdee = d.energyStrategy!.energy.tdee;
  const deficit = (i: number) => tdee[i]! - days[i]!.kcal;
  assert.ok(deficit(6) > deficit(0), 'the rest day carries more of the deficit than the double day');
});

test('9. lean bulk: a small surplus for a lean athlete with hypertrophy first', () => {
  const d = run({ ...base, 'obj.hybrid': '1', 'obj.hypertrophy': '3', bfPct: 12, ageStrength: 2 });
  const ph = d.energyStrategy!.phase;
  assert.equal(ph.phase, 'LEAN_BULK');
  assert.ok(ph.dailyDelta > 0 && ph.dailyDelta <= d.energyStrategy!.energy.weeklyTdee / 7 * 0.1 + 1);
});

test('10. GI problems: intra fueling capped, no intra protein, case G', () => {
  const d = run({ ...base, giDuring: 'often' });
  assert.ok(d.gi.problems);
  assert.ok(d.actions.some((a) => a.case === 'G'));
  for (const p of d.periWorkoutStrategy) { assert.ok(p.intra.perHour <= 30); assert.equal(p.intra.protein, 0); }
  const logged = giProfile(base, [{ id: '1', date: TODAY, food: 'gel', grams: 40, carbsG: 25, timingMin: 20, discipline: 'run', durationMin: 60, intensity: 'moderate', fluidMl: 500, symptoms: [], score: 5 }]);
  assert.equal(logged.maxGh, 25);
});

test('11. hydration data: sweat rate measured and caps the plan; 12. without it the plan is provisional', () => {
  assert.equal(sweatRateOf({ pre: 85, post: 84, fluidL: 0.5, urineL: 0, hours: 1 }), 1.5);
  assert.equal(sweatRateOf({ pre: 85, post: 86, fluidL: 0, urineL: 0, hours: 1 }), null);
  const sessions = run(base).trainingDemandMap.days.flatMap((d) => d.sessions);
  const low = hydrationPlan(base, sessions, [{ pre: 85, post: 84.8, fluidL: 0, urineL: 0, hours: 1 }]);
  assert.equal(low.measured, true);
  assert.ok(low.sessions.every((s) => s.perHour <= 200 + 1), 'never more than is lost');
  const none = hydrationPlan(base, sessions, []);
  assert.equal(none.provisional, true);
  assert.ok(run(base).actions.some((a) => a.case === 'F'));
});

test('13. existing supplements are recognised, nothing is added twice', () => {
  const d = run(base, { supps: [{ id: '1', name: 'Creatine', ingredients: 'creatine monohydrate', perServing: '5 g', dose: '5 g', freq: 'zilnic', timing: 'dimineața', weeks: 20, purpose: 'forță', sideEffects: '', tolerance: 'good', maker: '' }] });
  assert.equal(d.supplementStrategy.verdicts.find((v) => v.def.id === 'creatine')!.status, 'taking');
  assert.equal(d.supplementStrategy.verdicts.find((v) => v.def.id === 'bcaa')!.status, 'context_only');
});

test('14. supplement safety flag: the affected items stop and case H leads', () => {
  const a = { ...base, conditionsAnswered: 'yes', conditions: 'boală de rinichi', medsAnswered: 'yes', meds: 'losartan' };
  assert.ok(safetyFlags(a, [], false).some((f) => f.id === 'kidney'));
  const d = run(a);
  assert.equal(d.primaryAction.case, 'H');
  assert.equal(d.supplementStrategy.verdicts.find((v) => v.def.id === 'creatine')!.status, 'blocked');
  assert.equal(d.supplementStrategy.verdicts.find((v) => v.def.id === 'kcl')!.status, 'blocked');
  assert.equal(d.hydrationStrategy.recipesAllowed.supplement, false);
  assert.equal(run({ ...a, 'ack.safety': true }).primaryAction.case === 'H', false);
});

test('15. conflicting objectives: the engine asks, never picks, then follows the answer', () => {
  const a = { ...base, 'obj.fat_loss': '3', eventMode: 'event', eventType: 'ultra', eventDate: '2027-06-01', enduranceBlock: true, bfPct: 25 };
  const d = run(a);
  assert.equal(d.readyForPlan, false);
  assert.equal(d.primaryAction.case, 'B');
  assert.equal(d.energyStrategy!.phase.blocked, true);
  const block = run({ ...a, 'conflict.loss_vs_block': 'block' });
  assert.equal(block.energyStrategy!.phase.phase, 'MAINTENANCE');
  const loss = run({ ...a, 'conflict.loss_vs_block': 'loss' });
  assert.equal(loss.energyStrategy!.phase.phase, 'CUT');
});

test('same weight, different athletes, different protocols', () => {
  const runner = run({ ...base, 'obj.hybrid': '0', 'obj.running': '3', bfPct: 15 }, { week: [[{ id: 'r1', name: 'Threshold Run', kind: 'run', min: 60 }], [{ id: 'r2', name: 'Easy Run', kind: 'run', min: 70 }], [], [{ id: 'r3', name: 'Intervals', kind: 'run', min: 60 }], [], [{ id: 'r4', name: 'Long Run', kind: 'run', min: 130 }], []] });
  const lifter = run({ ...base, 'obj.hybrid': '0', 'obj.max_strength': '3', bfPct: 15 }, { week: easyWeek });
  assert.notDeepEqual(runner.macroStrategy!.days.map((d) => d.c), lifter.macroStrategy!.days.map((d) => d.c));
  assert.ok(runner.macroStrategy!.avg.kcal > lifter.macroStrategy!.avg.kcal);
});

test('demand: day classes, METs net of rest, strength is never a low-carb day by default', () => {
  assert.equal(sessionKcal('strength', 'moderate', 60, 80), Math.round(4 * 80 * 0.7));
  assert.equal(classifyDay([], false).cls, 'rest');
  const map = analyzeWeek(easyWeek, base, 85);
  assert.equal(map.days[0]!.cls, 'strength');
  const d = run({ ...base, bfPct: 18 }, { week: easyWeek });
  assert.ok(d.macroStrategy!.days[0]!.c > d.macroStrategy!.days[1]!.c, 'a strength day gets more carbs than a rest day');
});

test('energy: calibration from answers, bounded; peri from Table 7.1 at reference mass', () => {
  assert.equal(fromAnswers({ curKcal: 2500, weightKg: 84, weightPastKg: 85, weightPastWeeks: 2 }), 2500 + 550);
  const b = bodyOf({ ...base, bfPct: 20 })!;
  const e = energyOf(b, base, analyzeWeek(easyWeek, base, 85), { kcal: 9000, usable: true, logged: 20, span: 20 });
  assert.equal(e.calibration, 1.2);
  const ph = choosePhase(b, base, e, TODAY, true);
  assert.equal(ph.phase, 'MAINTENANCE');
  const s = analyzeWeek(easyWeek, { ...base, 'ses.a.int': 'hard' }, 85).days[0]!.sessions[0]!;
  const p = periFor(s, 85, 68, giProfile(base, []), false)!;
  assert.equal(p.bookCarb, 85);
  assert.equal(p.carb, 68);
});

test('weekly review: no change on thin data or one odd week; two slow weeks move calories', () => {
  const dates = Array.from({ length: 7 }, (_, i) => `2026-12-${String(7 + i).padStart(2, '0')}`);
  const prev = Array.from({ length: 7 }, (_, i) => `2026-11-${String(30 + i > 30 ? i : 30)}`);
  void prev;
  const weights: Record<string, number> = {};
  for (let i = 0; i < 14; i++) { const d = new Date(Date.parse('2026-11-30T12:00:00Z') + i * 864e5).toISOString().slice(0, 10); weights[d] = 100; }
  const x: WeeklyInput = { monday: '2026-12-07', dates, weights, intake: dates.map((d) => ({ date: d, kcal: 2500, p: 180, c: 250, logged: true })), targets: dates.map(() => ({ kcal: 2500, p: 180, c: 250 })), checks: {}, giScores: [], planned: 10, done: 10, phase: 'CUT', targetPct: -0.7, previous: null };
  const one = weeklyReview(x);
  assert.equal(one.adjustPct, 0);
  const two = weeklyReview({ ...x, previous: one });
  assert.equal(two.action, 'calories');
  assert.equal(two.adjustPct, -5);
  const thin = weeklyReview({ ...x, weights: {} });
  assert.equal(thin.action, 'info');
});

test('food intelligence: an equivalent swap keeps the main macro', () => {
  const rice = { id: 'r', name: 'Orez', kcal: 360, p: 7, c: 80, f: 1, fiber: 1 };
  const oats = { id: 'o', name: 'Ovăz', kcal: 380, p: 13, c: 60, f: 7, fiber: 10 };
  const s = equivalent(rice, 100, oats)!;
  assert.ok(Math.abs((s.grams * oats.c) / 100 - 80) <= 3);
});

test('completeness: unknown is an answer, a missing critical field is not', () => {
  const c = completeness({ ...base, bfPct: null });
  assert.equal(c.missingCritical.length, 0);
  assert.ok(completeness({ ...base, age: '' }).missingCritical.some((q) => q.key === 'age'));
});

test('a weight and a date set the deficit: the pace, capped at 25% / 1000 kcal, maintenance once reached', () => {
  const b = bodyOf({ ...base, bfPct: 30 })!;
  const e = energyOf(b, base, analyzeWeek(easyWeek, base, 85), null);
  const avg = e.weeklyTdee / 7;
  const t = { kg: 80, date: '2027-03-01', needPct: 0.5, capped: false, at: 80 };
  const slow = choosePhase(b, base, e, TODAY, false, { ...t, pct: 0.5, why: 'pace' });
  assert.equal(slow.phase, 'CUT');
  assert.equal(slow.dailyDelta, Math.round(-(85 * 0.005 * 7700) / 7));
  const fast = choosePhase(b, base, e, TODAY, false, { ...t, pct: 3, why: 'pace' });
  assert.equal(fast.dailyDelta, Math.round(-Math.min(avg * 0.25, 1000)));
  assert.equal(choosePhase(b, { ...base, 'obj.fat_loss': '3' }, e, TODAY, false, { ...t, pct: 0, why: 'reached' }).phase, 'MAINTENANCE');
  assert.equal(choosePhase(b, base, e, TODAY, true, { ...t, pct: 0.5, why: 'pace' }).phase, 'MAINTENANCE');
});

test('a forced goal keeps the pace the date asks for past the 25% / 1000 kcal cap', () => {
  const b = bodyOf({ ...base, bfPct: 30 })!;
  const e = energyOf(b, base, analyzeWeek(easyWeek, base, 85), null);
  const t = { kg: 80, date: '2027-03-01', needPct: 1.5, capped: false, at: 80 };
  const forced = choosePhase(b, base, e, TODAY, false, { ...t, pct: 1.5, why: 'pace', force: true });
  assert.equal(forced.dailyDelta, Math.round(-(85 * 0.015 * 7700) / 7));
  assert.ok(forced.dailyDelta < -Math.min(e.weeklyTdee / 7 * 0.25, 1000));
});

test('a slow metabolism starts the estimate under the formula and lets the scale take it lower', () => {
  const b = bodyOf({ ...base, bfPct: 30 })!;
  const week = analyzeWeek(easyWeek, base, 85);
  const normal = energyOf(b, base, week, null);
  const slow = energyOf(b, { ...base, metabolism: 'slow' }, week, null);
  const verySlow = energyOf(b, { ...base, metabolism: 'very_slow' }, week, null);
  assert.equal(slow.calibration, 0.9); assert.equal(verySlow.calibration, 0.85);
  assert.ok(verySlow.weeklyTdee < slow.weeklyTdee && slow.weeklyTdee < normal.weeklyTdee);
  assert.ok(verySlow.traces.some((t) => t.id === 'slow-metabolism'));
  const low = { kcal: 1000, usable: true, logged: 20, span: 20 };
  assert.equal(energyOf(b, base, week, low).calibration, 0.8);
  assert.equal(energyOf(b, { ...base, metabolism: 'very_slow' }, week, low).calibration, 0.7);
});

test('maintenance calories the athlete knows replace the estimate, with the days still shaped by training', () => {
  const b = bodyOf({ ...base, bfPct: 30 })!;
  const week = analyzeWeek(easyWeek, base, 85);
  const e = energyOf(b, { ...base, knownTdee: 3100, metabolism: 'very_slow' }, week, { kcal: 2000, usable: true, logged: 20, span: 21 });
  assert.equal(e.calibrated, 'known');
  assert.equal(e.provisional, false);
  assert.ok(Math.abs(e.weeklyTdee / 7 - 3100) < 2);
  assert.ok(Math.max(...e.tdee) > Math.min(...e.tdee));
});
