/* The opening as a film (2026-12-25, the user: "mai spectaculoasă și mai animată", made from a picture of their own).
   One spark goes through it: it writes the name, opens the floor under the bowl, runs along the DNA to the vials, falls
   from the needle on the scale, draws the weight and lights the name for good. The camera follows it without a cut and
   ends on the whole picture.
   Every frame is a function of the second alone, so any moment can be drawn and looked at on its own.
   Lengths are the picture's own pixels, 1449 across. */

export interface Spot { x: number; y: number }

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const out = (x: number, power = 3) => 1 - (1 - x) ** power;
export const inOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);
/** Goes a little past its place and comes back. */
export const over = (x: number, s = 1.5) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;

/** When each thing happens, in seconds. */
export const AT = {
  write: 0.04, fall: 0.48, open: 0.66,
  bowl: 0.86, food: 1.36, salmon: 2.2, avocado: 2.38,
  macros: 2.58, leave: 2.95, lab: 3.12,
  drip: 3.88, land: 4.06, chart: 4.34, rise: 4.96, name: 5.32,
  end: 5.95,
};
/** The moment the still version shows: everything in its place. */
export const REST = 5.9;

const PICTURE = { w: 1449, h: 2576 };

export interface Stage {
  width: number; height: number;
  /** Screen pixels to one of the picture's, with the camera at rest. */
  unit: number;
  /** The middle of the picture on this screen. */
  rest: Spot;
  /** An iPhone is taller than the picture: each group takes its share of the extra room, lower down and larger. */
  bowl: Group; lab: Group; floor: Group;
  name: { size: number; from: number; to: number };
}
/** Where a part of the picture stands: `by` times larger, then moved. */
export interface Group { by: number; dx: number; dy: number }
export const inGroup = (g: Group, p: Spot): Spot => ({ x: p.x * g.by + g.dx, y: p.y * g.by + g.dy });

export function stageFor(width: number, height: number, top = 0): Stage {
  const unit = Math.min(width / PICTURE.w, height / PICTURE.h), tall = Math.max(0, height / unit - PICTURE.h);
  const size = Math.min(width * 0.24, 112), room = Math.min(1, tall / 560);
  const group = (x: number, y: number, more: number, down: number): Group => { const by = 1 + more * room; return { by, dx: x * (1 - by), dy: y * (1 - by) + down * tall }; };
  return {
    width, height, unit,
    rest: { x: PICTURE.w / 2, y: (PICTURE.h + tall) / 2 },
    bowl: group(470, 1085, 0.1, 0.28), lab: group(1449, 1650, 0.07, 0.52), floor: group(100, 2310, 0.17, 0.82),
    name: { size, from: height / 2 + size * 0.29, to: Math.max(top, 12) + size * 1.02 },
  };
}

export interface Camera extends Spot { zoom: number; roll: number }

type Key = [at: number, x: number, y: number, zoom: number, roll: number];
/** Where the camera looks: close on the bowl, back for the macros, down along the DNA, over the scale, then all of it. */
function path(s: Stage): Key[] {
  const to = (at: number, g: Group, x: number, y: number, zoom: number, roll: number): Key => { const p = inGroup(g, { x, y }); return [at, p.x, p.y, zoom / g.by, roll]; };
  return [
    to(0, s.bowl, 504, 1015, 1.6, 0),
    to(0.76, s.bowl, 504, 1011, 1.66, 0),
    to(1.55, s.bowl, 498, 990, 1.86, -0.012),
    to(2.46, s.bowl, 512, 998, 1.98, 0.014),
    to(3.08, s.bowl, 742, 1015, 1.27, 0.002),
    to(3.84, s.lab, 1070, 1652, 1.86, -0.022),
    to(4.46, s.floor, 520, 2062, 1.62, 0.012),
    to(4.84, s.floor, 526, 2050, 1.56, 0.008),
    [5.6, s.rest.x, s.rest.y, 1, 0],
  ];
}

export function cameraAt(s: Stage, t: number): Camera {
  const keys = path(s), i = keys.findIndex((k) => k[0] > t) - 1, a = keys[i], b = keys[i + 1];
  if (!a || !b) return { ...s.rest, zoom: 1, roll: 0 };
  const before = keys[i - 1], after = keys[i + 2], long = b[0] - a[0], k = clamp((t - a[0]) / long);
  // one smooth curve through all the points: the speed at each is that of the way from the one before to the one after
  const along = (of: (key: Key) => number) => {
    const slope = (p: Key | undefined, q: Key | undefined) => (p && q ? (0.9 * (of(q) - of(p))) / (q[0] - p[0]) : 0);
    const from = slope(before, b) * long, to = slope(a, after) * long, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * of(a) + (k3 - 2 * k2 + k) * from + (3 * k2 - 2 * k3) * of(b) + (k3 - k2) * to;
  };
  return { x: along((q) => q[1]), y: along((q) => q[2]), zoom: Math.exp(along((q) => Math.log(q[3]))), roll: along((q) => q[4]) };
}

/** What the picture says about the person: the day's macros as shares of its calories, the last weight and its line. */
export interface Facts { shares: [protein: number, carbs: number, fat: number]; weight: number | null; line: Spot[] }

/** The line the picture itself has, for when there are not enough weighings: across and up, 0 to 1. */
const DRAWN: Spot[] = [[0, 0.17], [0.17, 0.37], [0.33, 0.31], [0.54, 0.62], [0.74, 0.58], [1, 1]].map(([x = 0, y = 0]) => ({ x, y }));

export function factsFrom(target: { p: number; c: number; f: number } | null, weights: Record<string, number>): Facts {
  const kcal = target ? [target.p * 4, target.c * 4, target.f * 9] : [], sum = kcal.reduce((a, b) => a + b, 0);
  const [p = 40, c = 30] = sum > 0 ? kcal.map((x) => Math.round((x / sum) * 100)) : [];
  const days = Object.keys(weights).sort().slice(-7).map((d) => ({ at: Date.parse(d), kg: weights[d] ?? 0 })).filter((d) => d.kg > 0 && !Number.isNaN(d.at));
  const first = days[0], last = days.at(-1);
  const facts: Facts = { shares: [p, c, 100 - p - c], weight: last?.kg ?? null, line: DRAWN };
  if (first && last && days.length >= 4) {
    // the lower part of the chart is behind the scale; under a kilogram and a half the days would look like mountains
    const kgs = days.map((d) => d.kg), high = Math.max(...kgs), low = Math.min(...kgs), room = Math.max(1.5, high - low), middle = (high + low) / 2;
    facts.line = days.map((d) => ({ x: (d.at - first.at) / (last.at - first.at), y: 0.7 + 0.56 * ((d.kg - middle) / room) }));
  }
  return facts;
}
