import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DayTarget } from './calc.ts';
import { BOOK, dosesFor, drinksIn, reviewDay, type DayFacts, type DayReview } from './dayreview.ts';

const target: DayTarget = { kcal: 2400, p: 160, c: 260, f: 80, fiberMin: 30, fiberMax: 40, kind: 'normal', label: 'Deficit' };
const good = { kcal: 2380, p: 158, c: 250, f: 82, fiber: 34 };
/** A Wednesday evening in a cut, at 80 kg, with everything where it should be. */
const day = (over: Partial<DayFacts> = {}): DayFacts => ({
  date: '2027-01-06', closed: true, after: 'mâine', track: 'all', cut: true, kept: false, target, sum: good, kg: 80, meals: 4, coming: target,
  portions: 6, fish: { today: false, week: 1 }, drinks: 0, water: { ml: 2800, target: 2800 }, before: { p: 30, c: 60, f: 10 }, post: { p: 40, c: 70, f: 20 }, drink: 0, training: 'de vineri',
  week: { gone: 3, logged: 3, eaten: 7200, planned: 7200 }, weighed: 4, ...over,
});
const ids = (list: { id: string }[]) => list.map((x) => x.id);
const words = (r: DayReview) => [r.title, ...[...r.held, ...r.gave, ...r.next].flatMap((x) => [x.fact, x.rule])].join(' ');

test('a day on target says so once, and has nothing to repair', () => {
  const r = reviewDay(day());
  assert.equal(r.title, 'Macro perfect');
  assert.deepEqual(ids(r.held), ['target', 'around', 'greens']);
  assert.match(r.held[0]?.fact ?? '', /toți macronutrienții/);
  assert.deepEqual(r.gave, []);
  assert.ok(r.clean);
  assert.deepEqual(ids(r.next), ['same']);
});

test('only calories and protein followed: the line does not speak of the rest', () => {
  assert.doesNotMatch(reviewDay(day({ track: 'two' })).held[0]?.fact ?? '', /macronutrienții/);
});

test('a big meal out: the week decides, no skipped meals to make up for it, and the scale may jump', () => {
  const r = reviewDay(day({ sum: { ...good, kcal: 3100, c: 380, f: 105 }, week: { gone: 3, logged: 3, eaten: 7950, planned: 7200 } }));
  assert.equal(r.title, 'O zi peste plan');
  assert.deepEqual(ids(r.gave), ['over']);
  assert.match(r.gave[0]?.rule ?? '', /2\.650.kcal pe zi, cu planul la 2\.400/);
  assert.deepEqual(ids(r.next), ['back', 'scale']);
  assert.match(r.next[0]?.rule ?? '', /Nu compensa cu mese sărite/);
  assert.equal(ids(r.held)[0], 'protein', 'the protein was still there');
});

test('over by a little, with the week still on target, is told as such', () => {
  const r = reviewDay(day({ sum: { ...good, kcal: 2560 }, week: { gone: 3, logged: 3, eaten: 7360, planned: 7200 }, before: null, post: null, portions: null }));
  assert.equal(r.title, 'Puțin peste plan');
  assert.ok(ids(r.held).includes('week'));
  assert.doesNotMatch(words(r), /cântarul/, 'a hundred and sixty calories do not move the scale');
});

test('what is missing in the evening can still be eaten; the day after it is a miss', () => {
  const sum = { kcal: 1900, p: 110, c: 200, f: 70, fiber: 24 };
  const tonight = reviewDay(day({ closed: false, sum, portions: 3 })), later = reviewDay(day({ sum, portions: 3 }));
  assert.equal(tonight.title, 'Mai ai loc azi');
  assert.deepEqual(tonight.gave, []);
  assert.ok(!tonight.clean, 'nothing went wrong yet, but the day is not done either');
  assert.deepEqual(ids(tonight.next), ['room', 'greens']);
  assert.match(tonight.next[0]?.rule ?? '', /îți lipsesc 50.g/);
  assert.equal(later.title, 'O zi sub plan');
  assert.deepEqual(ids(later.gave), ['under', 'protein', 'greens']);
  assert.deepEqual(ids(later.next), ['eat', 'protein', 'greens']);
  assert.match(later.next[1]?.value ?? '', /40.g/, 'the protein of tomorrow, by its meals');
});

test('a day short only by the drink of the training is a day with something left to write down', () => {
  const sum = { ...good, kcal: 2010, c: 158, f: 90 }, tonight = reviewDay(day({ sum, drink: 380, closed: false })), later = reviewDay(day({ sum, drink: 380 }));
  assert.equal(tonight.title, 'Mai e de notat');
  assert.deepEqual(ids(tonight.next), ['drink'], 'no other meal is asked for');
  assert.ok(!tonight.clean);
  assert.equal(later.title, 'Mai e de notat');
  assert.deepEqual(ids(later.gave), ['drink'], 'nor are the fats too high once it is in');
  assert.deepEqual(ids(later.next), ['drink']);
  const less = reviewDay(day({ sum: { ...sum, kcal: 1700 }, drink: 380 }));
  assert.equal(less.title, 'O zi sub plan');
  assert.deepEqual(ids(less.gave).slice(0, 2), ['drink', 'under']);
  assert.match(less.gave[1]?.fact ?? '', /^320.kcal sub țintă, și cu ea$/);
  assert.deepEqual(ids(reviewDay(day({ drink: 380 })).gave), [], 'a day on target without it had no room left for it');
  assert.deepEqual(ids(reviewDay(day({ sum: { ...good, kcal: 2240 }, drink: 380 })).gave), ['under'], 'nor had one that ate most of its place');
  assert.deepEqual(ids(reviewDay(day({ sum: { ...good, kcal: 1500 }, drink: 150 })).gave).slice(0, 1), ['under'], 'a whole meal missing is not about the drink');
});

test('only a day in a cut speaks of the deficit', () => {
  const sum = { ...good, kcal: 1800 };
  for (const closed of [true, false]) {
    assert.match(words(reviewDay(day({ sum, closed }))), /[Dd]eficitul/);
    assert.doesNotMatch(words(reviewDay(day({ sum, closed, cut: false }))), /[Dd]eficit|slăbire|grăbești/);
  }
});

test('while there is room in the day, its fats are weighed against the whole day', () => {
  const sum = { kcal: 1700, p: 120, c: 130, f: 78, fiber: 24 };
  assert.ok(!ids(reviewDay(day({ sum, closed: false })).gave).includes('fat'));
  assert.ok(ids(reviewDay(day({ sum })).gave).includes('fat'), 'at the end of it, against what was eaten');
  assert.ok(ids(reviewDay(day({ sum: { ...sum, f: 98 }, closed: false })).gave).includes('fat'), 'over the grams of the day already');
});

test('every way out has its cause above it', () => {
  const r = reviewDay(day({ sum: { kcal: 2950, p: 100, c: 300, f: 150, fiber: 10 }, portions: 1, drinks: 4, before: { p: 5, c: 10, f: 4 }, post: { p: 0, c: 0, f: 0 }, water: { ml: 900, target: 2800 } }));
  assert.equal(r.gave.length, 3);
  assert.deepEqual(ids(r.gave), ['over', 'protein', 'drinks']);
  assert.deepEqual(ids(r.next), ['back', 'scale', 'protein']);
});

test('the meals around a session follow the grams of the book at that weight', () => {
  assert.deepEqual(dosesFor(80), { carbs: [40, 80], protein: 25, after: 35, fat: 25 });
  assert.equal(dosesFor(25).carbs[0], 15, 'never under 15 g');
  const none = reviewDay(day({ before: { p: 0, c: 0, f: 0 } })), few = reviewDay(day({ before: { p: 20, c: 12, f: 5 } })), fat = reviewDay(day({ before: { p: 30, c: 60, f: 44 } }));
  assert.match(none.gave[0]?.fact ?? '', /Masa dinainte de antrenament, nenotată/);
  assert.match(few.gave[0]?.fact ?? '', /Doar 12.g de carbohidrați/);
  assert.equal(few.next[0]?.value, '40–80 g');
  assert.match(few.next[0]?.fact ?? '', /antrenamentul de vineri/);
  assert.deepEqual(ids(fat.gave), ['heavy']);
  assert.deepEqual(ids(reviewDay(day({ before: null, post: null })).held), ['target', 'greens', 'fibre'], 'a day without a hard session is not judged on it');
});

test('a journal half written is not judged as a day that went wrong', () => {
  const r = reviewDay(day({ sum: { kcal: 700, p: 40, c: 70, f: 25, fiber: 5 }, portions: 1 }));
  assert.equal(r.title, 'Zi notată pe jumătate');
  assert.deepEqual(ids(r.gave), ['half']);
  assert.deepEqual(ids(r.next), ['log']);
});

test('an empty day asks for the journal and says nothing else', () => {
  const r = reviewDay(day({ sum: { kcal: 0, p: 0, c: 0, f: 0, fiber: 0 }, portions: 0, before: { p: 0, c: 0, f: 0 }, post: { p: 0, c: 0, f: 0 }, water: { ml: 0, target: 2800 }, weighed: 0, week: { gone: 3, logged: 0, eaten: 0, planned: 0 } }));
  assert.equal(r.title, 'Zi nenotată');
  assert.deepEqual(r.held, []);
  assert.deepEqual(ids(r.gave), ['empty']);
  assert.deepEqual(ids(r.next), ['log', 'weigh']);
});

test('without numbers the day is judged by its tick, and no gram is named', () => {
  const free = day({ track: 'none', sum: { kcal: 3300, p: 90, c: 400, f: 150, fiber: 12 }, portions: 5 });
  const kept = reviewDay({ ...free, kept: true });
  assert.equal(kept.title, 'Zi ținută');
  assert.deepEqual(ids(kept.held), ['kept', 'greens', 'log']);
  assert.deepEqual(kept.gave, []);
  assert.doesNotMatch(words(kept), /\d\s?g\b|kcal/u);
  assert.equal(reviewDay(free).title, 'Cum a mers ziua');
  assert.equal(reviewDay({ ...free, after: 'azi' }).title, 'Zi nebifată');
});

test('a refeed on its target is a refeed, not a day over the plan', () => {
  const high: DayTarget = { ...target, kcal: 3000, c: 410, kind: 'refeed', label: 'Refeed' };
  const r = reviewDay(day({ target: high, sum: { kcal: 2990, p: 160, c: 405, f: 80, fiber: 45 }, week: { gone: 7, logged: 7, eaten: 16800, planned: 16800 }, date: '2027-01-10' }));
  assert.deepEqual(ids(r.held).slice(0, 2), ['refeed', 'protein']);
  assert.deepEqual(r.gave, []);
});

test('the week asks for fish from Thursday on and for the kitchen on Saturday evening', () => {
  const dry = { today: false, week: 0 };
  assert.ok(!ids(reviewDay(day({ fish: dry })).next).includes('fish'), 'Wednesday: there is time');
  assert.ok(ids(reviewDay(day({ fish: dry, date: '2027-01-07' })).next).includes('fish'));
  assert.ok(!ids(reviewDay(day({ fish: dry, date: '2027-01-10' })).next).includes('fish'), 'Sunday evening is too late');
  assert.ok(ids(reviewDay(day({ date: '2027-01-09' })).next).includes('cooking'));
  assert.ok(!ids(reviewDay(day({ date: '2027-01-09', after: 'azi' })).next).includes('cooking'), 'read on Sunday morning, tomorrow is another day');
});

test('the vegetables are not judged before the food base is in', () => {
  const r = reviewDay(day({ portions: null }));
  assert.deepEqual(r.gave, []);
  assert.ok(!r.clean, 'nothing to repair is said only when everything was looked at');
});

test('the mean of the week is not told while the day can still be eaten', () => {
  const low = day({ sum: { ...good, kcal: 1900 }, week: { gone: 3, logged: 3, eaten: 7180, planned: 7200 }, before: null, post: null, portions: null });
  assert.ok(!ids(reviewDay({ ...low, closed: false }).held).includes('week'));
  assert.ok(ids(reviewDay(low).held).includes('week'));
});

test('alcohol is what the macros of a drink do not explain', () => {
  const beer = { name: 'Bere', kcal: 215, p: 2.5, c: 18, f: 0 };
  assert.equal(drinksIn([beer, beer]), 3);
  assert.equal(drinksIn([{ name: 'Bere fără alcool', kcal: 130, p: 1, c: 25, f: 0 }, { name: 'Oțet de vin roșu', kcal: 3, p: 0, c: 0, f: 0 }, { name: 'Piept de pui', kcal: 330, p: 62, c: 0, f: 7 }]), 0);
  assert.deepEqual(ids(reviewDay(day({ drinks: 2 })).gave), [], 'one or two drinks are inside the rule');
  assert.match(reviewDay(day({ drinks: 5 })).gave[0]?.fact ?? '', /Cam 5 băuturi alcoolice/);
});

test('a line has a bar only when it has an amount to show', () => {
  const r = reviewDay(day({ portions: null, before: null, post: null, water: { ml: 0, target: 2800 }, week: { gone: 1, logged: 1, eaten: 2380, planned: 2400 } }));
  assert.deepEqual(r.held.map((x) => [x.id, x.meter?.of ?? null]), [['target', ''], ['fibre', ''], ['weighed', null]]);
  assert.ok(Math.abs((r.held[0]?.meter?.level ?? 0) - 2380 / 2400) < 1e-9);
  const few = reviewDay(day({ before: { p: 20, c: 12, f: 5 } })), none = reviewDay(day({ before: { p: 0, c: 0, f: 0 } }));
  assert.deepEqual(few.gave[0]?.meter, { of: 'c', level: 0.3 });
  assert.equal(none.gave[0]?.meter, null, 'nothing noted is said in words');
});

test('three lines at most in each part, and every line knows its page', () => {
  const pages = new Set(Object.values(BOOK).map((x) => x.join()));
  const worst = reviewDay(day({ sum: { kcal: 1500, p: 60, c: 90, f: 90, fiber: 6 }, portions: 0, drinks: 6, before: { p: 0, c: 0, f: 0 }, post: { p: 0, c: 0, f: 0 }, water: { ml: 500, target: 2800 }, fish: { today: false, week: 0 }, weighed: 0, week: { gone: 5, logged: 2, eaten: 3000, planned: 4800 } }));
  for (const r of [reviewDay(day()), worst]) for (const part of [r.held, r.gave, r.next]) {
    assert.ok(part.length <= 3);
    for (const line of part) { assert.ok(pages.has(line.from.join())); assert.match(line.rule, /[.!?]$/); assert.doesNotMatch(line.fact, /undefined|NaN/); assert.doesNotMatch(line.rule, /undefined|NaN/); }
  }
});
