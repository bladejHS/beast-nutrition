import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateBf } from './auto.ts';
import { ABS, burnSplit, weightAtBf } from './bodynumbers.ts';
import { buildPlan, fiberFor, GAIN, planName, surplusOf, targetFor, weeklyPct, type Gain, type Profile } from './calc.ts';
import { exactCarbs, preMealShares } from './carbs.ts';
import { goalView } from './goal.ts';
import { ateOilyFish, fvPortions, runOf } from './habits.ts';
import { review, type Week } from './review.ts';
import { scenario, strengthBy, strengthOf, weeklyChange } from './scenario.ts';
import { onTarget, fatRange, inBand, rulesFor } from './target.ts';
import { tiers } from './tiers.ts';

const big: Profile = { sex: 'm', age: 30, heightCm: 185, weightKg: 120, bf: 30, activity: 1.4, slow: true, lifts: true };
const plan = (gain?: Gain) => buildPlan(big, { phase: 'maintain', startDate: '2026-12-01', ratePct: 0.7, maintenance: 3000, breaks: null, ...(gain ? { gain } : {}) });

/** `n` finished weeks from Monday 2026-10-05, the averages growing by `pct` % a week. */
const weeks = (n: number, pct: number, from = 100): Week[] => Array.from({ length: n }, (_, i) => ({
  start: new Date(Date.UTC(2026, 9, 5 + i * 7)).toISOString().slice(0, 10), avg: from * (1 + (pct * i) / 100), n: 7,
}));

test('a direction sets the calories of Table 14.2; the cut never carries one', () => {
  assert.equal(plan().macros.kcal, 3000);
  assert.equal(plan('recomp').macros.kcal, 3000);
  assert.ok(Math.abs(plan('lean').macros.kcal - 3000 * 1.075) < 12);
  assert.ok(Math.abs(plan('bulk').macros.kcal - 3000 * 1.15) < 12);
  assert.equal(plan('lean').maintenance, 3000);
  const cut = buildPlan(big, { phase: 'cut', startDate: '2026-12-01', ratePct: 0.7, maintenance: 3000, breaks: null, gain: 'bulk' });
  assert.equal(cut.gain, undefined);
  assert.equal(surplusOf(cut), 0);
  assert.deepEqual([planName(plan()), planName(plan('lean')), planName(cut)], ['Menținere', 'Masă curată', 'Slăbire']);
  assert.ok(targetFor(plan('lean'), '2026-12-02').label.includes('Masă curată'));
});

test('the dashed line of the chart follows the direction', () => {
  assert.equal(weeklyPct(plan()), 0);
  assert.equal(weeklyPct(plan('recomp')), 0);
  const w = weeklyPct(plan('lean')), month = GAIN.lean.month;
  assert.ok(month && w > month[0] / 5 && w < month[1] / 4);
});

test('the refeed days the user picks win over the automatic ones, with the same average', () => {
  const p = buildPlan(big, { phase: 'cut', startDate: '2026-12-01', ratePct: 0.7, maintenance: 3000, breaks: null, refeeds: 1, refeedPick: 2 });
  assert.equal(p.refeeds, 2);
  const week = Array.from({ length: 7 }, (_, i) => targetFor(p, `2026-12-${String(7 + i).padStart(2, '0')}`).kcal);
  // carbs are rounded to 5 g, so the average may sit a few kcal off
  assert.ok(Math.abs(week.reduce((a, b) => a + b, 0) / 7 - p.macros.kcal) <= 25);
  assert.ok((week[5] ?? 0) > (week[0] ?? 0) && (week[6] ?? 0) > (week[0] ?? 0));
  assert.equal(buildPlan(big, { phase: 'cut', startDate: '2026-12-01', ratePct: 0.7, maintenance: 3000, breaks: null, refeeds: 1, refeedPick: 0 }).refeeds, 0);
});

test('a surplus is judged on four finished weeks, against its monthly range', () => {
  const lean = plan('lean');
  assert.equal(review(lean, weeks(3, 0.2), {}).level, 'wait');
  assert.equal(review(lean, weeks(4, 0.18), {}).level, 'good');
  const slow = review(lean, weeks(4, 0), {}), fast = review(lean, weeks(4, 0.6), {});
  assert.deepEqual([slow.level, slow.pct], ['act', 5]);
  assert.deepEqual([fast.level, fast.pct], ['act', -5]);
  const gap = weeks(5, 0.18).filter((_, i) => i !== 2);
  assert.equal(review(lean, gap, {}).level, 'wait');
  // a recomp is held like maintenance
  assert.equal(review(plan('recomp'), weeks(2, 0.1), {}).level, 'good');
});

test('the goal band is quiet while the weight is meant to rise', () => {
  const g = { kg: 90, by: '', from: 120, hold: 90 };
  const up = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, kg: 92, trend: 92 }));
  assert.equal(goalView(g, up, 'maintain', '2026-11-30').state, 'above');
  assert.equal(goalView(g, up, 'maintain', '2026-11-30', 'lean').state, 'band');
  assert.equal(goalView(g, up, 'maintain', '2026-11-30', 'recomp').state, 'above');
});

test('body fat follows the weight both ways', () => {
  assert.equal(estimateBf({ kg: 120, bf: 30 }, 100), 21);
  assert.equal(estimateBf({ kg: 120, bf: 30 }, 120), 30);
  const up = estimateBf({ kg: 100, bf: 20 }, 104);
  assert.ok(up > 20 && up < 22);
});

test('a day is on target inside its range, and extra protein is never a miss', () => {
  const t = { kcal: 2400, p: 220 };
  assert.ok(onTarget({ kcal: 2499, p: 201 }, t));
  assert.ok(onTarget({ kcal: 2301, p: 300 }, t));
  assert.ok(!onTarget({ kcal: 2501, p: 220 }, t));
  assert.ok(!onTarget({ kcal: 2400, p: 199 }, t));
  assert.ok(!onTarget({ kcal: 0, p: 0 }, { kcal: 0, p: 0 }));
  assert.ok(inBand('c', 230, 200) && !inBand('c', 231, 200) && inBand('f', 60, 70) && !inBand('f', 59, 70));
  assert.deepEqual(fatRange(2400), [53, 93]);
  assert.notDeepEqual(rulesFor(true), rulesFor(false));
});

const shelf = (name: string) => ({ 'Mere, crude': 'Fructe', 'Nectarine': 'Fructe', 'Pears, canned, juice pack': 'Fructe', 'Cartofi, cruzi': 'Legume', 'Stafide': 'Fructe', 'Broccoli, crud': 'Legume', 'Suc de portocale': 'Fructe', 'Ketchup': 'Legume' }[name]);

test('portions of fruit and vegetables leave out potatoes, juice and ketchup', () => {
  const day = [{ name: 'Mere, crude', g: 160 }, { name: 'Broccoli, crud', g: 200 }, { name: 'Stafide', g: 30 }, { name: 'Cartofi, cruzi', g: 400 }, { name: 'Suc de portocale', g: 300 }, { name: 'Ketchup', g: 80 }, { name: 'Piept de pui', g: 200 }];
  assert.equal(fvPortions(day, shelf), 5.5);
  assert.equal(fvPortions(day, () => undefined), 0);
  // names that only look like a drink
  assert.equal(fvPortions([{ name: 'Nectarine', g: 80 }, { name: 'Pears, canned, juice pack', g: 80 }], shelf), 2);
});

test('fruit in its own juice counts, starches, powders and jams do not', () => {
  const portions = (name: string, cat = 'Legume') => fvPortions([{ name, g: 80 }], () => cat);
  assert.equal(portions('Ananas în suc propriu, la conservă, scurs', 'Fructe'), 1);
  assert.equal(portions('Țelină fiartă, cu suc de lămâie și sare'), 1);
  assert.equal(portions('Porumbe, crude', 'Fructe'), 1);
  assert.equal(portions('Caisă, uscată', 'Fructe'), 2.7);
  for (const name of ['Porumb dulce, crud', 'Manioc (cassava), fiert', 'Praf de roșii', 'Suc de morcovi', 'Concentrat de lămâie', 'Pastă tartinabilă de legume', 'Jeleu de fructe roșii (Rote Grütze), cu zahăr, la conservă']) assert.equal(portions(name), 0, name);
});

test('oily fish counts from a real portion', () => {
  assert.ok(ateOilyFish([{ name: 'Somon, crud', g: 150 }]));
  assert.ok(ateOilyFish([{ name: 'Păstrăv', g: 60 }]));
  assert.ok(!ateOilyFish([{ name: 'Somon, crud', g: 20 }, { name: 'Cod, crud', g: 200 }, { name: 'Fish oil, salmon', g: 60 }]));
  assert.ok(ateOilyFish([{ name: 'Sardine în ulei', g: 90 }]));
  assert.ok(ateOilyFish([{ name: 'Halibut negru, afumat', g: 100 }]));
  assert.ok(!ateOilyFish([{ name: 'Pollock în ulei (înlocuitor de somon), semiconservă, scurs', g: 100 }, { name: 'Icre de somon, sărate', g: 60 }]));
});

test('a run of kept days is not broken by a day that is not over', () => {
  const kept = new Set(['2026-12-20', '2026-12-21', '2026-12-22']);
  assert.equal(runOf('2026-12-23', (d) => kept.has(d)), 3);
  assert.equal(runOf('2026-12-22', (d) => kept.has(d)), 3);
  assert.equal(runOf('2026-12-25', (d) => kept.has(d)), 0);
});

test('the five scenarios of Table 3.4', () => {
  assert.equal(scenario(0.2, 'up', 0.5)?.n, 1);
  assert.equal(scenario(-0.7, 'flat', -1)?.n, 2);
  assert.equal(scenario(0.1, 'up', -1)?.n, 3);
  assert.equal(scenario(0.9, 'up', 2)?.n, 4);
  assert.equal(scenario(-1.4, 'down', -1)?.n, 5);
  assert.equal(scenario(0, 'flat', 0), null);
  assert.equal(scenario(null, 'up', 0), null);
  assert.equal(scenario(0.2, null, 0), null);
  assert.deepEqual([strengthOf(8, undefined), strengthOf(5, 4), strengthOf(5, 5), strengthOf(6, 8), strengthOf(2, undefined), strengthOf(undefined, 5)], ['up', 'up', 'flat', 'down', 'down', null]);
  assert.deepEqual([4, 1, 0.9, 0, -1.9, -2].map(strengthBy), ['up', 'up', 'flat', 'flat', 'flat', 'down'], 'from the weights lifted in RUNG');
});

test('the weekly change is read over the last four finished weeks', () => {
  assert.equal(weeklyChange(weeks(1, 1)), null);
  assert.ok(Math.abs((weeklyChange(weeks(6, -0.5)) ?? 0) + 0.51) < 0.02);
});

test('a day of calories splits into rest, digestion and movement, and adds up', () => {
  const m = { p: 200, c: 210, f: 70 };
  const b = burnSplit(2650, 2200, m);
  assert.equal(b.bmr + b.tef + b.move, 2650);
  assert.ok(b.tef > 250 && b.tef < 300 && b.move > 140);
  // a maintenance measured under the resting formula still shows some movement
  const low = burnSplit(2250, 2200, m);
  assert.equal(low.bmr + low.tef + low.move, 2250);
  assert.ok(low.move >= 112 && low.bmr < 2200);
});

test('the weight at a body fat agrees with the estimate the app makes on the way there', () => {
  const at = weightAtBf(120, 30, ABS.m.hint);
  assert.ok(at != null && at > 95 && at < 102);
  assert.ok(Math.abs(estimateBf({ kg: 120, bf: 30 }, at ?? 0) - ABS.m.hint) < 0.15);
  assert.equal(weightAtBf(80, 9, 10), null);
});

test('supplement doses follow the training hour, the missing protein and the fish of the week', () => {
  const [one, two, three] = tiers({ kg: 90, train: '18:00', proteinLeft: 60, fishDays: 1 });
  assert.match(one?.items[0]?.dose ?? '', /60 g/);
  assert.match(one?.items[2]?.dose ?? '', /17:00/);
  assert.match(two?.items[0]?.dose ?? '', /^Nu acum/);
  assert.match(three?.items[0]?.dose ?? '', /16:30/);
  const [rest] = tiers({ kg: 80, train: '', proteinLeft: 5, fishDays: 0 });
  assert.match(rest?.items[0]?.dose ?? '', /nu ai nevoie/);
  assert.match(tiers({ kg: 80, train: '00:30', proteinLeft: 0, fishDays: 0 })[2]?.items[0]?.dose ?? '', /23:00/);
});

test('the meal before training stays inside its limits and the day keeps its totals', () => {
  const shares = [0.2, 0.2, 0.4, 0.2], fat = [0.25, 0.25, 0.25, 0.25];
  const held = preMealShares({ c: 300, f: 120 }, 80, 2, shares, fat);
  const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
  assert.ok(300 * (held.shares[2] ?? 0) <= 80.01 && 120 * (held.fatShares[2] ?? 0) <= 25.01);
  assert.ok(Math.abs(sum(held.shares) - 1) < 1e-9 && Math.abs(sum(held.fatShares) - 1) < 1e-9);
  const low = preMealShares({ c: 150, f: 60 }, 100, 1, [0.4, 0.1, 0.5], [0.4, 0.2, 0.4]);
  assert.ok(150 * (low.shares[1] ?? 0) >= 49.9);
  assert.deepEqual(low.fatShares, [0.4, 0.2, 0.4]);
  // training before the first meal, or no training: nothing moves
  assert.deepEqual(preMealShares({ c: 300, f: 120 }, 80, -1, shares, fat), { shares, fatShares: fat });
  assert.deepEqual(preMealShares({ c: 300, f: 120 }, 80, null, shares, fat), { shares, fatShares: fat });
  // a low-carb day is never emptied into one meal
  assert.ok((preMealShares({ c: 60, f: 120 }, 100, 0, [0.5, 0.5], [0.5, 0.5]).shares[0] ?? 1) <= 0.451);
});

test('carbs left over stay in line with the fibre rule', () => {
  const f = fiberFor(exactCarbs({ kcal: 2400, p: 220, c: 0, f: 70 }));
  assert.ok(f.fiberMin > 0 && f.fiberMax >= f.fiberMin);
});
