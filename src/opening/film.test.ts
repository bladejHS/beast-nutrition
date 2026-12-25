import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AT, cameraAt, factsFrom, inGroup, REST, stageFor, type Spot } from './film.ts';
import { bed, falls } from './food.ts';

/** Points across and down, and what the phone's clock takes from the top. */
const SCREENS: [name: string, width: number, height: number, top: number][] = [['iPhone 17 Pro Max', 440, 956, 62], ['iPhone 14', 390, 844, 47], ['iPhone SE', 375, 667, 20], ['iPhone SE 1', 320, 568, 20], ['laptop', 1280, 800, 0]];

test('the film goes in order and rests before it ends', () => {
  const steps = Object.values(AT);
  assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
  assert.ok(REST > AT.name + 0.5 && REST <= AT.end);
});

test('at rest the camera shows the whole picture, straight', () => {
  for (const [name, w, h, top] of SCREENS) {
    const stage = stageFor(w, h, top), cam = cameraAt(stage, REST);
    assert.deepEqual([cam.x, cam.y, cam.zoom, cam.roll].map((x) => +x.toFixed(6)), [stage.rest.x, stage.rest.y, 1, 0].map((x) => +x.toFixed(6)), name);
  }
});

test('every part has its place on the screen, under the name', () => {
  for (const [name, w, h, top] of SCREENS) {
    const s = stageFor(w, h, top), at = (p: Spot) => ({ x: (p.x - s.rest.x) * s.unit + w / 2, y: (p.y - s.rest.y) * s.unit + h / 2 });
    const ring = at(inGroup(s.bowl, { x: 988, y: 650 })), word = at(inGroup(s.bowl, { x: 1330, y: 934 })), scale = at(inGroup(s.floor, { x: 672, y: 2434 })), chart = at(inGroup(s.floor, { x: 100, y: 1918 }));
    assert.ok(ring.y > s.name.to + 4, `${name}: the first ring is under the name`);
    assert.ok(word.x < w, `${name}: the longest line of words is on the screen`);
    assert.ok(scale.y < h && chart.x > 0, `${name}: the scale and the chart are on the screen`);
    assert.ok(at(inGroup(s.lab, { x: 906, y: 1899 })).y < scale.y, `${name}: the needle is over the scale`);
    assert.ok(s.name.to - s.name.size * 0.7 > top, `${name}: the name is under the clock`);
  }
});

test('the camera never jumps', () => {
  const s = stageFor(390, 844, 47);
  let last = cameraAt(s, 0);
  for (let t = 1 / 60; t < AT.end; t += 1 / 60) {
    const now = cameraAt(s, t), moved = Math.hypot(now.x - last.x, now.y - last.y) * s.unit * now.zoom;
    assert.ok(moved < 24, `${moved.toFixed(1)} px in a frame at ${t.toFixed(2)} s`);
    assert.ok(Math.abs(Math.log(now.zoom / last.zoom)) < 0.035, `zoom at ${t.toFixed(2)} s`);
    last = now;
  }
});

test('the macros are shares of the calories of the day', () => {
  // 150 g and 250 g at 4 kcal, 80 g at 9: 600, 1000 and 720 of 2320
  assert.deepEqual(factsFrom({ p: 150, c: 250, f: 80 }, {}).shares, [26, 43, 31]);
  assert.deepEqual(factsFrom(null, {}).shares, [40, 30, 30]);
  assert.deepEqual(factsFrom({ p: 0, c: 0, f: 0 }, {}).shares, [40, 30, 30]);
  for (let p = 60; p < 240; p += 7) assert.equal(factsFrom({ p, c: 210, f: 63 }, {}).shares.reduce((a, b) => a + b, 0), 100);
});

test('the scale shows the last weighing, the chart the last seven', () => {
  const none = factsFrom(null, {}), few = factsFrom(null, { '2030-01-02': 70.4, '2030-01-01': 70.9 });
  assert.equal(none.weight, null);
  assert.equal(few.weight, 70.4);
  assert.deepEqual(few.line, none.line);
  const many = factsFrom(null, Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`2030-01-${String(i + 1).padStart(2, '0')}`, 80 - i * 0.3])));
  assert.equal(many.line.length, 7);
  assert.deepEqual([many.line[0]?.x, many.line.at(-1)?.x], [0, 1]);
  assert.ok(many.line.every((p, i, all) => p.y >= 0.42 - 1e-9 && p.y <= 0.98 + 1e-9 && (!i || p.y < (all[i - 1]?.y ?? 0))));
});

test('days within a few hundred grams do not look like mountains', () => {
  const { line } = factsFrom(null, { '2030-01-01': 70.2, '2030-01-02': 70.4, '2030-01-03': 70.1, '2030-01-04': 70.3 }), ys = line.map((p) => p.y);
  assert.ok(Math.max(...ys) - Math.min(...ys) < 0.13);
});

test('the food falls the same way every day and is all in the bowl before the macros', () => {
  const all = falls();
  assert.deepEqual(all, falls());
  assert.ok(all.length > 80);
  for (const f of [...all, ...bed()]) assert.ok(f.lands > AT.food && f.lands < AT.macros);
  assert.deepEqual(all.filter((f) => f.heavy).map((f) => f.lands), [AT.salmon, AT.avocado]);
});
