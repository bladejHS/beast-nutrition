import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayLine, depths, hoursShown, lightAt, nightAt, rgb, sunHeight, sunHours, type Rgb } from './horizon.ts';

test('the day runs from left to right, with the clock between its meals', () => {
  const line = dayLine(['08:00', '11:35', '15:10', '19:30']);
  const at = ['08:00', '11:35', '15:10', '19:30'].map(line.at);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  assert.ok(at[0]! > 0.05 && at[3]! < 0.95);
  assert.ok(line.now(13 * 60) > at[1]! && line.now(13 * 60) < at[2]!);
  assert.equal(line.now(8 * 60), at[0]);
});

test('before the first meal and after the last the clock waits at the edge', () => {
  const line = dayLine(['08:00', '19:30']);
  assert.equal(line.now(2 * 60), line.now(5 * 60));
  assert.ok(line.now(2 * 60) < line.at('08:00'));
  assert.ok(line.now(23 * 60 + 50) > line.at('19:30'));
});

test('a night shift keeps its order past midnight', () => {
  const line = dayLine(['13:30', '17:05', '20:40', '00:20']);
  assert.ok(line.at('00:20') > line.at('20:40'));
  assert.ok(line.now(14 * 60) > line.at('13:30') && line.now(14 * 60) < line.at('17:05'));
});

test('one meal, or none, still has a day around it', () => {
  assert.ok(dayLine([]).at('08:00') < 0.5);
  assert.ok(dayLine(['12:00']).now(18 * 60) > 0.5);
});

test('two hours too close: the next meal keeps its label', () => {
  assert.deepEqual(hoursShown([0.1, 0.4, 0.7], 1, 0.12), [true, true, true]);
  assert.deepEqual(hoursShown([0.1, 0.4, 0.46], 2, 0.12), [true, false, true]);
  assert.deepEqual(hoursShown([0.1, 0.4, 0.46], -1, 0.12), [true, true, false]);
});

test('sunrise and sunset are close to the real ones', () => {
  const dec = sunHours(355, false), jun = sunHours(172, true);
  assert.ok(Math.abs(dec.rise - (7 * 60 + 50)) < 20 && Math.abs(dec.set - (16 * 60 + 38)) < 20);
  assert.ok(Math.abs(jun.rise - (5 * 60 + 31)) < 20 && Math.abs(jun.set - (21 * 60 + 3)) < 20);
  assert.ok(sunHeight(12 * 60 + 15, dec) > 0.99 && sunHeight(dec.rise, dec) < 0.01);
});

const lum = (c: Rgb) => { const [r = 0, g = 0, b = 0] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: Rgb, b: Rgb) => { const [hi = 0, lo = 0] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test('the grey text reads on the sky and on the water at every minute of the year', () => {
  const dust: Rgb = [198, 192, 210];
  for (const day of [1, 80, 172, 265, 355]) for (const summer of [false, true]) for (let min = 0; min < 1440; min += 5) {
    const l = lightAt(min, sunHours(day, summer));
    for (const c of [l.top, l.mid, l.low, l.sea]) assert.ok(contrast(dust, c) >= 4.5, `ziua ${day}, minutul ${min}: ${contrast(dust, c).toFixed(2)}`);
  }
});

test('the stars wait for the dark, on both sides of midnight', () => {
  const sun = sunHours(355, false);
  assert.equal(nightAt(12 * 60, sun), 0);
  assert.equal(nightAt(sun.set, sun), 0);
  assert.equal(nightAt(23 * 60, sun), 1);
  assert.equal(nightAt(2 * 60, sun), 1);
  assert.ok(nightAt(sun.set + 70, sun) > 0 && nightAt(sun.set + 70, sun) < 1);
});

test('the water goes from its surface down into the page', () => {
  const d = depths([92, 61, 146], [18, 10, 28]);
  assert.deepEqual(d[0], [92, 61, 146]);
  assert.deepEqual(d[3], [18, 10, 28]);
  assert.equal(rgb([92.4, 61, 146]), 'rgb(92, 61, 146)');
  assert.equal(rgb([1, 2, 3], 0.4), 'rgba(1, 2, 3, 0.4)');
});
