import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, type Plan, type Profile } from './calc.ts';
import { dayBand, dayTarget, DEFAULT_FACTORS, exactCarbs, mealCarbShares, reconcile, weekFuel } from './carbs.ts';
import { cycleWeek, freeze, mendAverages, targetOn, type CycleIn } from './cycle.ts';
import { generateDay, macros, mealOptions, regenerate, type Meal, type Prefs } from './mealplan.ts';
import { entryFrom, relog, totals, type Entry, type Snap } from './store.ts';
import { classify, CARB_LABEL, DEFAULT_RULES, nextSession, picks, type Session, type Training } from './training.ts';
import { OLD_WEEK as FALLBACK_WEEK } from './oldweek.testdata.ts';

const man: Profile = { sex: 'm', age: 30, heightCm: 180, weightKg: 100, bf: 20, activity: 1.55, lifts: true };
const plan: Plan = buildPlan(man, { phase: 'cut', startDate: '2026-11-02', ratePct: 0.6, maintenance: 2800, breaks: null });
const week: Training = { linked: true, week: FALLBACK_WEEK, log: {}, sleep: {} };
const MONDAY = '2026-11-02';
const input = (o: Partial<CycleIn> = {}): CycleIn => ({ plan, sex: 'm', cycling: true, factors: DEFAULT_FACTORS, rules: DEFAULT_RULES, overrides: {}, snap: {}, today: MONDAY, training: week, ...o });

const thu = (id: string): Session => FALLBACK_WEEK[3]!.find((s) => s.id === id)!;
const thursday = (feet: Session, main: Session): Session[] => [feet, thu('thu-shadow'), thu('thu-power'), main];
const rope: Session = thu('thu-rope');
const ladder: Session = { ...rope, name: 'Agility Ladder', focus: 'ladder', alt: { other: 'Jumping Rope' } };
const bag: Session = thu('thu-bag');
const row = (name: string, min: number): Session => ({ id: 'thu-bag', name: 'Machine Row', kind: 'row', min, alt: { other: 'Heavy Bag Training', detail: name } });

test('Thursday counts only the picked alternatives, with the workload of the rowing challenge', () => {
  assert.equal(classify(thursday(rope, bag)).demand, 'high');
  assert.equal(classify(thursday(ladder, bag)).demand, 'high');
  assert.equal(classify(thursday(rope, row('Challenge A: 1.000 m', 5))).demand, 'moderate');
  assert.equal(classify(thursday(ladder, row('Challenge D: 250 m × 8', 14))).demand, 'moderate');
  assert.equal(classify(thursday(rope, row('Challenge C: 10.000 m', 45))).demand, 'high');
  const all = classify([rope, ladder, thu('thu-shadow'), thu('thu-power'), bag, row('Challenge C: 10.000 m', 45)]);
  assert.ok(classify(thursday(rope, bag)).load < all.load, 'all alternatives together would overstate the day');
  assert.deepEqual(picks(thursday(ladder, row('Challenge B: 5.000 m', 22))), ['Agility Ladder, nu Jumping Rope', 'Shadow Kickboxing, nu Technical Sparring / Pads', 'Machine Row (Challenge B: 5.000 m), nu Heavy Bag Training']);
});

test('the boxing days keep their structure: Monday and Thursday are high, the light boxing of Tuesday and Friday is not', () => {
  assert.deepEqual([0, 1, 3, 4].map((i) => classify(FALLBACK_WEEK[i]!).demand), ['high', 'moderate', 'high', 'moderate']);
  assert.match(classify(FALLBACK_WEEK[0]!).reason, /box și forță/);
});

test('leg intervals on the round timer are not boxing, so legs and lunges are not a box-and-strength day', () => {
  const legs = classify([{ name: 'Wall Sit', kind: 'rounds', focus: 'legs', min: 19 }, { name: 'Lunges', kind: 'workout', min: 15 }]);
  assert.equal(legs.demand, 'moderate');
  assert.doesNotMatch(legs.reason, /box/);
});

test('Knee Armor and Kick Armor count as prehab: they neither make a strength day nor push a day to HIGH', () => {
  const tue = FALLBACK_WEEK[1]!;
  assert.ok(tue.some((s) => s.name === 'Knee Armor'));
  assert.equal(classify(tue).demand, 'moderate');
  assert.equal(classify([{ id: 'mon-bag', name: 'Heavy Bag Training', kind: 'rounds', focus: 'move', min: 10 }, { id: 'kick-fri', name: 'Kick Armor', kind: 'workout', min: 10 }]).demand, 'low');
  assert.deepEqual(FALLBACK_WEEK.map((d) => classify(d).demand), ['high', 'moderate', 'rest', 'high', 'moderate', 'high', 'low']);
});

test('demand follows the sessions, not the weekday', () => {
  const swapped: Training = { ...week, week: [FALLBACK_WEEK[2]!, FALLBACK_WEEK[1]!, FALLBACK_WEEK[0]!, ...FALLBACK_WEEK.slice(3)] };
  const { days } = cycleWeek(input({ training: swapped }), MONDAY);
  assert.deepEqual([days[0]!.demand, days[2]!.demand], ['rest', 'high']);
  assert.ok(days[2]!.c > days[0]!.c);
});

test('protein, fat and the weekly energy stay those of the plan, and only carbs move', () => {
  const { days } = cycleWeek(input(), MONDAY);
  const r = reconcile(plan, days);
  assert.equal(r.kcalFuel, r.kcalPlan);
  assert.equal(r.carbsFuel, r.carbsPlan);
  assert.ok(r.proteinSame && r.fatSame);
  for (const d of days) assert.equal(d.kcal, d.p * 4 + d.c * 4 + d.f * 9);
  assert.equal(new Set(days.map((d) => d.c)).size > 1, true);
});

test('a rest week is no deficit: all days rated the same give back the plan', () => {
  const none: Training = { ...week, week: FALLBACK_WEEK.map(() => []) };
  const { days } = cycleWeek(input({ training: none }), MONDAY);
  for (const d of days) assert.equal(d.c, dayTarget(plan, d.date).c);
});

test('an override changes the day and rebalances only the days ahead', () => {
  const { snaps: snap } = freeze(input({ today: '2026-11-04' }));
  const before = cycleWeek(input({ today: '2026-11-04', snap }), MONDAY).days;
  const x = input({ today: '2026-11-04', snap, overrides: { '2026-11-06': 'rest' } });
  const after = cycleWeek(x, MONDAY).days;
  assert.equal(after[4]!.demand, 'rest');
  assert.ok(after[4]!.c < before[4]!.c);
  assert.equal(after[0]!.c, before[0]!.c);
  assert.equal(after[1]!.c, before[1]!.c);
  assert.equal(reconcile(plan, after).carbsFuel, reconcile(plan, after).carbsPlan);
});

test('a completed day keeps its target whatever changes afterwards', () => {
  const monday = input();
  const snaps = freeze(monday).snaps;
  const frozen = snaps[MONDAY]!;
  const later: CycleIn = { ...monday, today: '2026-11-03', snap: snaps };
  const original = targetOn(later, MONDAY);
  assert.deepEqual([original.c, original.kcal], [frozen.c, frozen.kcal]);
  const lighter: Training = { ...week, week: [[], ...FALLBACK_WEEK.slice(1)] };
  for (const x of [{ ...later, training: lighter }, { ...later, overrides: { [MONDAY]: 'rest' as const } }, { ...later, cycling: false }, { ...later, factors: { high: 2, moderate: 1, low: 0.5, rest: 0.3 } }]) {
    const t = targetOn(x, MONDAY);
    assert.deepEqual([t.c, t.kcal, t.p, t.f], [frozen.c, frozen.kcal, frozen.p, frozen.f]);
  }
  const r = reconcile(plan, cycleWeek({ ...later, training: lighter }, MONDAY).days);
  assert.equal(r.carbsFuel, r.carbsPlan);
});

test('the snapshot records the class really used, and an existing one is not rewritten', () => {
  const x = input({ overrides: { [MONDAY]: 'rest' } });
  assert.equal(freeze(x).snaps[MONDAY]!.demand, 'rest');
  const old: Snap = { c: 111, kcal: 1, p: 1, f: 1, demand: 'low', reason: '' };
  const next = freeze(input({ today: '2026-11-03', snap: { [MONDAY]: old } }));
  assert.equal(next.snaps[MONDAY], undefined);
  assert.ok(next.snaps['2026-11-03']);
});

test('the signature of the days ahead notices a changed Thursday', () => {
  const light: Training = { ...week, week: FALLBACK_WEEK.map((d, i) => (i === 3 ? thursday(rope, row('Challenge A: 1.000 m', 5)) : d)) };
  assert.notEqual(freeze(input()).sig, freeze(input({ training: light })).sig);
});

test('the next session skips what the log shows as done', () => {
  const planned = FALLBACK_WEEK[0]!;
  assert.equal(nextSession({ planned, done: [] })!.id, 'mon-shadow');
  assert.equal(nextSession({ planned, done: [{ block: 'mon-shadow', name: '', kind: '', min: 1 }] })!.id, 'mon-bag');
  assert.equal(CARB_LABEL.low, 'Lower carb');
});

const mk = (id: string, name: string, kcal: number, p: number, c: number, f: number, fiber = 0) => ({ id, name, en: `en ${name}`, cat: '', kcal, p, c, f, fiber, sugar: 0, sat: 0, sodium: 0, portions: [], source: 'usda' as const });
const pantry = [
  mk('a', 'Whey (proteină din zer)', 352, 78, 6, 1.6), mk('b', 'Ovăz fulgi, crud', 379, 13, 68, 6.5, 10), mk('c', 'Nuci', 654, 15, 14, 65, 7), mk('d', 'Afine', 57, 0.7, 14.5, 0.3, 2.4),
  mk('e', 'Piept de pui, crud', 120, 22.5, 0, 2.6), mk('f', 'Orez alb crud', 365, 7.1, 80, 0.7), mk('g', 'Ulei de măsline', 884, 0, 0, 100), mk('h', 'Broccoli crud', 34, 2.8, 6.6, 0.4, 3.3),
  mk('i', 'Piept de curcan, crud', 114, 23.7, 0.1, 1.5), mk('j', 'Cartofi cruzi', 77, 2, 17.5, 0.1, 2.2), mk('k', 'Salată verde', 15, 1.4, 2.9, 0.2, 1.3), mk('l', 'Somon crud', 208, 20.4, 0, 13.4), mk('m', 'Cartofi cruzi', 77, 2, 17.5, 0.1, 1.8),
];
const db = new Map(pantry.map((f) => [f.id, f]));
const prefs: Prefs = { meals: 4, exclude: '', allergies: '', maxCook: 60, budget: 0 };
const times = ['08:00', '12:00', '16:00', '20:00'];

test('the planner receives each day\'s own target: a high day gets more carbs than a low one', () => {
  const { days } = cycleWeek(input(), MONDAY);
  const hi = days.find((d) => d.demand === 'high')!;
  const lo = days.find((d) => d.demand === 'low')!;
  const total = (d: typeof hi) => macros(generateDay(d, mealCarbShares(4, 2, d.demand), times, [], pantry, prefs, 1).flatMap((m) => m.items), db);
  const a = total(hi), b = total(lo);
  assert.ok(a.c > b.c + 20, `${a.c} vs ${b.c}`);
  assert.ok(Math.abs(a.c - hi.c) <= hi.c * 0.08, `high ${a.c} of ${hi.c}`);
  assert.ok(Math.abs(b.c - lo.c) <= lo.c * 0.08, `low ${b.c} of ${lo.c}`);
});

const dayGoal = { p: 180, c: 220, f: 60 };
const even = [0.25, 0.25, 0.25, 0.25];

test('regenerating never touches a logged meal and shares out only what is left', () => {
  const first = generateDay(dayGoal, even, times, [], pantry, prefs, 1);
  first[0]!.done = true;
  const before = JSON.stringify(first[0]);
  const fresh = regenerate(first, { ...dayGoal, c: 300 }, even, times, [], pantry, prefs, 5);
  assert.equal(JSON.stringify(fresh.find((m) => m.done)), before);
  assert.equal(fresh.length, 4);
  assert.equal(fresh.filter((m) => m.done).length, 1);
  const sum = macros(fresh.flatMap((m) => m.items), db);
  assert.ok(Math.abs(sum.c - 300) <= 300 * 0.1, `c ${sum.c}`);
  assert.equal(new Set(fresh.map((m) => m.name)).size, 4);
});

test('with every meal logged nothing is regenerated', () => {
  const all: Meal[] = generateDay(dayGoal, even, times, [], pantry, prefs, 1).map((m) => ({ ...m, done: true }));
  assert.equal(JSON.stringify(regenerate(all, { ...dayGoal, c: 400 }, even, times, [], pantry, prefs, 3)), JSON.stringify(all));
});

test('options for a meal are sized to the same macros and keep the exclusions', () => {
  const goal = { p: 45, c: 80, f: 12 };
  const list = mealOptions(goal, pantry, prefs, '16:00', 'Înainte de antrenament', 1, 'Pui cu orez și legume');
  assert.ok(list.length >= 2);
  assert.ok(list.every((m) => m.name !== 'Pui cu orez și legume' && m.tag === 'Înainte de antrenament' && m.time === '16:00'));
  const best = macros(list[0]!.items, db);
  assert.ok(Math.abs(best.p - goal.p) < 8 && Math.abs(best.c - goal.c) < 12, JSON.stringify(best));
  const safe = mealOptions(goal, pantry, { ...prefs, allergies: 'somon, curcan' }, '16:00', '', 1);
  assert.ok(safe.flatMap((m) => m.items).every((i) => i.foodId !== 'l' && i.foodId !== 'i'));
});

test('changing a logged meal changes the journal and what remains, and leaves the other entries', () => {
  const other: Entry = entryFrom(pantry[3]!, 100);
  const a = entryFrom(pantry[4]!, 200);
  const base: Entry[][] = [[other], [], [], [], []];
  const logged = relog(base, 'meal-1', [a], 1, false)!;
  assert.equal(logged[1]![0]!.from, 'meal-1');
  assert.equal(base[1]!.length, 0, 'the input is not mutated');
  const smaller = relog(logged, 'meal-1', [entryFrom(pantry[4]!, 100)], 0, true)!;
  assert.equal(smaller[1]!.length, 1, 'stays in its slot');
  assert.equal(totals(smaller).kcal, totals(logged).kcal - Math.round(pantry[4]!.kcal));
  assert.equal(smaller[0]![0], other);
  const gone = relog(smaller, 'meal-1', [], 0, true)!;
  assert.equal(gone.flat().length, 1);
  assert.equal(relog(base, 'older-meal', [a], 0, true), null, 'a meal logged without a link is not guessed at');
});

const WEEK = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'];
const SUNDAY = WEEK[6]!;
const planAt = (maintenance: number) => buildPlan(man, { phase: 'cut', startDate: '2026-10-26', ratePct: 0.6, maintenance, breaks: null });
/** Lives the days up to `until` one by one, freezing each, as the app does when it is opened. */
function live(until: string, base: Partial<CycleIn>): Record<string, Snap> {
  const snap: Record<string, Snap> = {};
  for (const today of WEEK.filter((d) => d <= until)) Object.assign(snap, freeze(input({ ...base, today, snap })).snaps);
  return snap;
}
const inBand = (d: { c: number; planC: number }) => d.c >= d.planC * dayBand(DEFAULT_FACTORS).lo - 1 && d.c <= d.planC * dayBand(DEFAULT_FACTORS).hi + 1;

test('raising the plan on Sunday does not pour the week into Sunday', () => {
  const low = planAt(2300), mid = planAt(2800);
  const snap = live(WEEK[5]!, { plan: low });
  const days = cycleWeek(input({ plan: mid, today: SUNDAY, snap }), MONDAY).days;
  assert.ok(days[6]!.c < 400, `Sunday ${days[6]!.c}`);
  assert.ok(inBand(days[6]!));
  assert.deepEqual(days.slice(0, 6).map((d) => d.c), WEEK.slice(0, 6).map((d) => snap[d]!.c), 'finished days stay');
});

test('lowering the plan on Sunday never gives a negative or starvation day', () => {
  const mid = planAt(2800), low = planAt(2300);
  const snap = live(WEEK[5]!, { plan: mid });
  const sunday = cycleWeek(input({ plan: low, today: SUNDAY, snap }), MONDAY).days[6]!;
  assert.ok(sunday.c > 80 && sunday.kcal >= 1500, JSON.stringify(sunday));
  assert.ok(inBand(sunday));
});

test('finished days keep their own macros in the calendar after a plan change', () => {
  const low = planAt(2300), mid = planAt(2800);
  const snap = live(MONDAY, { plan: low });
  const monday = cycleWeek(input({ plan: mid, today: '2026-11-03', snap }), MONDAY).days[0]!;
  assert.deepEqual([monday.c, monday.kcal, monday.p, monday.f], [snap[MONDAY]!.c, snap[MONDAY]!.kcal, snap[MONDAY]!.p, snap[MONDAY]!.f]);
});

test('the week reconciles with the plan in force on each day, also across a plan change', () => {
  const low = planAt(2300), mid = planAt(2800);
  const snap = live(WEEK[3]!, { plan: low });
  const r = reconcile(mid, cycleWeek(input({ plan: mid, today: WEEK[4]!, snap }), MONDAY).days);
  assert.equal(r.carbsFuel, r.carbsPlan);
  assert.equal(r.kcalFuel, r.kcalPlan);
});

test('snapshots saved before this rule are not paid back, so the current week heals at once', () => {
  const mid = planAt(2800);
  const old: Record<string, Snap> = {};
  for (const d of WEEK.slice(0, 6)) old[d] = { c: 150, kcal: 1780, p: 185, f: 50, demand: 'low', reason: '' };
  const sunday = cycleWeek(input({ plan: mid, today: SUNDAY, snap: old }), MONDAY).days[6]!;
  assert.equal(sunday.c, exactCarbs(mid.macros));
});

test('an ordinary week lived day by day stays on plan and inside the band', () => {
  const snap = live(SUNDAY, {});
  const days = cycleWeek(input({ today: '2026-11-09', snap }), MONDAY).days;
  const r = reconcile(plan, days);
  assert.equal(r.carbsFuel, r.carbsPlan);
  assert.equal(r.kcalFuel, r.kcalPlan);
  assert.ok(days.every(inBand), days.map((d) => d.c).join(' '));
});

/** Every session of the week done as it was planned. */
const allDone: Training['log'] = Object.fromEntries(WEEK.map((d, i) => [d, FALLBACK_WEEK[i]!.map((s) => ({ block: s.id, name: s.name, kind: s.kind, min: s.min }))]));

test('a day the app was not opened on gets the target it would have shown', () => {
  const base = { training: { ...week, log: allDone } };
  const full = live(SUNDAY, base);
  for (let mask = 0; mask < 64; mask++) {
    const snap: Record<string, Snap> = {};
    for (const [i, today] of WEEK.entries()) if (i === 6 || mask & (1 << i)) Object.assign(snap, freeze(input({ ...base, today, snap })).snaps);
    for (const [i, d] of WEEK.entries()) {
      assert.deepEqual([snap[d]!.c, snap[d]!.b, snap[d]!.kcal, snap[d]!.demand], [full[d]!.c, full[d]!.b, full[d]!.kcal, full[d]!.demand], `${mask} ${d}`);
      assert.equal(snap[d]!.late === true, i < 6 && !(mask & (1 << i)));
    }
  }
});

test('a missed day is a recovery day, with fewer carbs than the moderate ones, and the week stays on plan', () => {
  const snap = freeze(input({ today: '2026-11-04' })).snaps;
  const { days } = cycleWeek(input({ today: '2026-11-04', snap }), MONDAY);
  assert.deepEqual([days[0]!.demand, days[1]!.demand], ['rest', 'rest']);
  const moderate = days.filter((d) => d.demand === 'moderate').map((d) => d.c);
  assert.ok(moderate.length > 0 && Math.max(days[0]!.c, days[1]!.c) < Math.min(...moderate), days.map((d) => `${d.demand} ${d.c}`).join(', '));
  const r = reconcile(plan, days);
  assert.equal(r.carbsFuel, r.carbsPlan);
});

test('training that arrives later gives a missed day its real class, and never touches a day that was opened', () => {
  const tuesday = freeze(input({ today: WEEK[1]! })).snaps;
  assert.equal(tuesday[MONDAY]!.demand, 'rest');
  const arrived = { ...week, log: allDone };
  const again = freeze(input({ today: WEEK[1]!, snap: tuesday, training: arrived })).snaps;
  assert.equal(again[MONDAY]!.demand, 'high');
  assert.ok(again[MONDAY]!.c > again[MONDAY]!.b!);
  const after = { ...tuesday, ...again };
  assert.equal(freeze(input({ today: WEEK[2]!, snap: after, training: arrived })).snaps[MONDAY], undefined, 'settled');
  assert.equal(freeze(input({ today: WEEK[2]!, snap: after, training: { ...week, days: { [WEEK[1]!]: [] } } })).snaps[MONDAY], undefined, 'a log that no longer goes that far back changes nothing');
  const waiting = freeze(input({ today: WEEK[1]!, training: { ...week, sent: MONDAY } })).snaps;
  assert.equal(waiting[MONDAY]!.demand, 'high', 'until the log of Monday is sent, Monday is what was planned');
  assert.equal(freeze(input({ today: WEEK[1]!, snap: waiting, training: { ...week, sent: WEEK[1]! } })).snaps[MONDAY]!.demand, 'rest');
  const opened = freeze(input()).snaps;
  assert.equal(freeze(input({ today: WEEK[1]!, snap: opened, training: { ...week, log: { [MONDAY]: [{ name: 'Mers', kind: 'walk', min: 20 }] } } })).snaps[MONDAY], undefined);
});

test('what came before the plan is not paid back by it', () => {
  const wednesday = WEEK[2]!;
  const fresh = buildPlan(man, { phase: 'cut', startDate: wednesday, ratePct: 0.6, maintenance: 2800, breaks: null });
  const x = input({ plan: fresh, today: wednesday });
  const { days } = cycleWeek(x, MONDAY);
  const open = days.slice(2);
  assert.equal(open.reduce((a, d) => a + d.c, 0), open.reduce((a, d) => a + d.planC, 0));
  assert.deepEqual(Object.keys(freeze(x).snaps), [wednesday]);
});

test('after weeks away the days of this plan get their targets, and a later plan does not change them', () => {
  const old = buildPlan(man, { phase: 'cut', startDate: '2026-11-04', ratePct: 0.6, maintenance: 2800, breaks: null });
  const { snaps } = freeze(input({ plan: old, today: '2026-11-20' }));
  assert.deepEqual(Object.keys(snaps).sort(), Array.from({ length: 17 }, (_, i) => `2026-11-${String(4 + i).padStart(2, '0')}`));
  const next = buildPlan(man, { phase: 'cut', startDate: '2026-11-20', ratePct: 0.6, maintenance: 2300, breaks: null });
  const later = input({ plan: next, today: '2026-11-20', snap: snaps });
  assert.equal(targetOn(later, '2026-11-10').c, snaps['2026-11-10']!.c);
  assert.deepEqual(Object.keys(freeze(later).snaps), ['2026-11-20']);
});

test('days saved with the average under any class are put right once, and the days left do not move', () => {
  const today = WEEK[4]!, real = live(WEEK[3]!, {});
  const average = dayTarget(plan, WEEK[2]!);
  assert.equal(real[WEEK[2]!]!.demand, 'rest');
  const snap = { ...real, [WEEK[2]!]: { ...real[WEEK[2]!]!, c: average.c, b: average.c, kcal: average.kcal } };
  const x = input({ today, snap }), fixed = mendAverages(x);
  assert.deepEqual(Object.keys(fixed), [WEEK[2]!]);
  const day = fixed[WEEK[2]!]!;
  assert.equal(day.c, real[WEEK[2]!]!.c);
  assert.equal(day.kcal, day.p * 4 + day.c * 4 + day.f * 9);
  assert.equal(day.b, undefined);
  const ahead = (s: Record<string, Snap>) => cycleWeek({ ...x, snap: s }, MONDAY).days.slice(4).map((d) => d.c);
  assert.deepEqual(ahead({ ...snap, ...fixed }), ahead(snap));
  assert.deepEqual(mendAverages({ ...x, snap: { ...snap, ...fixed } }), {});
  assert.deepEqual(mendAverages(input({ today, snap: real })), {}, 'days saved right stay as they are');
});

test('the refeed week of a woman goes by her own calorie floor', () => {
  const woman: Profile = { sex: 'f', age: 40, heightCm: 158, weightKg: 62, bf: 36, activity: 1.35, lifts: true };
  const hers = buildPlan(woman, { phase: 'cut', startDate: MONDAY, ratePct: 1, maintenance: 1600, breaks: null, refeeds: 2 });
  const { days } = cycleWeek(input({ plan: hers, sex: 'f' }), MONDAY);
  assert.ok(Math.min(...days.map((d) => d.kcal)) < 1500 && days.every((d) => d.kcal >= 1190), days.map((d) => d.kcal).join(' '));
  assert.ok(days[6]!.kcal > days[0]!.kcal);
});

test('no open day leaves its band, and what does not fit stays unplaced instead of landing on one day', () => {
  const huge = { [WEEK[0]!]: { c: 900, base: 265 }, [WEEK[1]!]: { c: 900, base: 265 } };
  const under = weekFuel(plan, MONDAY, () => 'moderate', DEFAULT_FACTORS, 'm', huge);
  assert.ok(under.slice(2).every(inBand), under.map((d) => d.c).join(' '));
  assert.ok(reconcile(plan, under).carbsFuel > reconcile(plan, under).carbsPlan);
  const tiny = { [WEEK[0]!]: { c: 0, base: 265 }, [WEEK[1]!]: { c: 0, base: 265 } };
  assert.ok(weekFuel(plan, MONDAY, () => 'moderate', DEFAULT_FACTORS, 'm', tiny).slice(2).every(inBand));
});

test('overrides changing every day, with the plan edited on the way, never give a silly day', () => {
  const levels = ['high', 'moderate', 'low', 'rest'] as const;
  for (let seed = 1; seed < 400; seed++) {
    let n = seed;
    const pick = (m: number) => { n = (n * 7919 + 13) % 104729; return n % m; };
    const snap: Record<string, Snap> = {};
    const plans = [planAt(2300), planAt(2800), planAt(3300)];
    for (const today of WEEK) {
      const x = input({ plan: plans[pick(3)]!, today, snap, overrides: Object.fromEntries(WEEK.map((d) => [d, levels[pick(4)]!])) });
      for (const d of cycleWeek(x, MONDAY).days.filter((y) => !y.fixed)) assert.ok(d.c > 0 && d.kcal >= 1500 && inBand(d), `${seed} ${today} ${d.date} ${d.c} of ${d.planC}`);
      Object.assign(snap, freeze(x).snaps);
    }
  }
});

test('manual week: the user picks LOW / MEDIUM / HIGH per weekday, the week keeps its carbs (the user, 2026-11-21)', () => {
  const pattern = ['high', 'low', 'moderate', 'high', 'low', 'moderate', 'low'] as const;
  const x = input({ manual: true, pattern: [...pattern], prefuel: false });
  const { days, plans } = cycleWeek(x, MONDAY);
  assert.deepEqual(days.map((d) => d.demand), [...pattern]);
  assert.match(plans[MONDAY]!.rating.reason, /Ales de tine/);
  const hi = days.filter((d) => d.demand === 'high').map((d) => d.c), lo = days.filter((d) => d.demand === 'low').map((d) => d.c);
  assert.ok(Math.min(...hi) > Math.max(...lo));
  assert.equal(days.reduce((a, d) => a + d.c, 0), days.reduce((a, d) => a + d.planC, 0));
  // a dated change still wins over the weekly pick
  assert.equal(cycleWeek(input({ manual: true, pattern: [...pattern], overrides: { [MONDAY]: 'low' } }), MONDAY).days[0]!.demand, 'low');
});
