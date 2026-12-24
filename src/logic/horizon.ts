/* The scene Acasă opens on (2026-12-24, the user: "un design mai premium și mai modern … să nu obosească la ochi dar care
   să te surprindă plăcut"): the day runs from left to right over the water, and the sky has the light of the hour. Pure,
   so the light can be checked minute by minute: small text stands on it. */
import { dayBase, onClock } from './shift.ts';

/** Before and after the day the clock waits here, inside the two edges. */
const EDGE = 0.06;
const inside = (x: number) => Math.max(EDGE, Math.min(1 - EDGE, x));

export interface DayLine {
  /** Where an hour of the day stands across the screen, 0–1. */
  at: (time: string) => number;
  /** The same for the clock on the wall, in minutes. */
  now: (min: number) => number;
}

/** From an hour and a half before the first meal to as much after the last. `times` in the day's own order: a night
 *  shift eats past midnight. */
export function dayLine(times: string[]): DayLine {
  const first = times[0] ?? '08:00';
  const base = dayBase(first);
  const clock = (t: string) => onClock(t, base) + base;
  const start = clock(first) - 90;
  const end = Math.max(start + 8 * 60, clock(times.at(-1) ?? first) + 90);
  const share = (min: number) => inside((min - start) / (end - start));
  return { at: (t) => share(clock(t)), now: share };
}

/** Hours too close to their neighbour lose their label, never the next meal's. `gap`: the least room, as a share. */
export function hoursShown(at: number[], next: number, gap: number): boolean[] {
  const out = at.map(() => true);
  at.forEach((x, i) => {
    if (i === next) return;
    const near = at.some((y, k) => k !== i && Math.abs(x - y) < gap && (k === next || (k < i && out[k])));
    if (near) out[i] = false;
  });
  return out;
}

/** Sunrise and sunset in minutes of the local clock, to within a quarter of an hour at 45° north, 25° east. `summer`:
 *  the clock is an hour ahead. */
export function sunHours(dayOfYear: number, summer: boolean): { rise: number; set: number } {
  const light = 60 * (12 + 3.3 * Math.sin((2 * Math.PI * (dayOfYear - 80)) / 365)), noon = 12 * 60 + 15 + (summer ? 60 : 0);
  return { rise: noon - light / 2, set: noon + light / 2 };
}

export type Rgb = readonly [number, number, number];
export interface Light { top: Rgb; mid: Rgb; low: Rgb; sea: Rgb; disc: Rgb }

/** `low` is the sky at the water line and `sea` the water under it: both dark enough for the small grey text. */
const NIGHT: Light = { top: [14, 8, 24], mid: [21, 13, 36], low: [46, 30, 74], sea: [44, 28, 74], disc: [226, 219, 242] };
const DAWN: Light = { top: [21, 12, 36], mid: [41, 24, 62], low: [104, 61, 104], sea: [68, 42, 94], disc: [255, 214, 198] };
const DAY: Light = { top: [24, 15, 44], mid: [43, 28, 75], low: [88, 65, 133], sea: [66, 45, 106], disc: [255, 240, 224] };
const DUSK: Light = { top: [22, 12, 37], mid: [46, 25, 66], low: [111, 62, 92], sea: [70, 41, 91], disc: [255, 204, 156] };
const EVENING: Light = { top: [17, 10, 30], mid: [31, 19, 53], low: [74, 45, 100], sea: [52, 33, 82], disc: [235, 221, 246] };

const blend = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** The light of a minute of the day: night, the red of the morning, the day, the gold of the evening, night again. */
export function lightAt(min: number, sun: { rise: number; set: number }): Light {
  const stops: [number, Light][] = [
    [sun.rise - 80, NIGHT], [sun.rise + 5, DAWN], [sun.rise + 110, DAY], [sun.set - 110, DAY], [sun.set - 5, DUSK], [sun.set + 70, EVENING], [sun.set + 170, NIGHT],
  ];
  const after = stops.findIndex(([t]) => t >= min), to = stops[after], from = stops[after - 1];
  if (!to || !from) return NIGHT;
  const k = (min - from[0]) / (to[0] - from[0]), a = from[1], b = to[1];
  return { top: blend(a.top, b.top, k), mid: blend(a.mid, b.mid, k), low: blend(a.low, b.low, k), sea: blend(a.sea, b.sea, k), disc: blend(a.disc, b.disc, k) };
}

/** How high the sun stands over the water, 0 at sunrise and sunset, 1 at noon; the moon keeps to the middle. */
export function sunHeight(min: number, sun: { rise: number; set: number }): number {
  const k = (min - sun.rise) / (sun.set - sun.rise);
  return k < 0 || k > 1 ? 0.7 : Math.sin(Math.PI * k);
}

/** How much of the night there is, 0–1: the stars come out over an hour, from the last light on. */
export function nightAt(min: number, sun: { rise: number; set: number }): number {
  const dark = Math.max(min - sun.set - 40, sun.rise - 40 - min) / 60;
  return Math.max(0, Math.min(1, dark));
}

/** The four depths of the water, from its surface down to the page. */
export const depths = (sea: Rgb, page: Rgb): Rgb[] => [0, 0.44, 0.84, 1].map((k) => blend(sea, page, k));

export const rgb = (c: Rgb, alpha = 1): string => { const v = c.map((x) => Math.round(x)).join(', '); return alpha < 1 ? `rgba(${v}, ${alpha})` : `rgb(${v})`; };
