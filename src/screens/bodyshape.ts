/* The body of the body fat guide (2026-12-24): the lean body stays as it is and the fat is the layer around it, so the
   same person is seen from 50% to 5%. The muscle lines come out as the layer thins, at the levels where the video shows
   them. Pure markup, no page needed. */
import type { Sex } from '../logic/calc.ts';

type Point = [x: number, y: number];
type Keys = [bf: number, v: number][];

/** A value read between its keys; outside them it stays at the end one. */
function read(keys: Keys, bf: number): number {
  let [low, from] = keys[0] ?? [0, 0];
  for (const [at, v] of keys) {
    if (bf <= at) return at === low ? v : from + ((v - from) * Math.max(0, bf - low)) / (at - low);
    [low, from] = [at, v];
  }
  return from;
}

/** Points joined by a smooth curve (Catmull-Rom as cubic Béziers). */
function curve(points: Point[]): string {
  const at = (i: number): Point => points[Math.max(0, Math.min(points.length - 1, i))] ?? [0, 0];
  const f = (v: number) => v.toFixed(1);
  return points.slice(1).map((end, i) => {
    const [bx, by] = at(i - 1), [x, y] = at(i), [nx, ny] = at(i + 2), [ex, ey] = end;
    return `C${f(x + (ex - bx) / 6)} ${f(y + (ey - by) / 6)} ${f(ex - (nx - x) / 6)} ${f(ey - (ny - y) / 6)} ${f(ex)} ${f(ey)}`;
  }).join('');
}

const MID = 100;
/** One half of the outline: how far from the middle at each height, for the lean body and for 50%. */
interface Build { trunk: [y: number, lean: number, full: number][]; inner: [y: number, lean: number, full: number][]; belly: Keys; arm: number; shoulder: number }

const BUILD: Record<Sex, Build> = {
  m: {
    shoulder: 45, arm: 1,
    trunk: [[40, 10, 16], [60, 17, 27], [71, 42, 50], [98, 40, 53], [116, 38, 55], [166, 0, 0], [196, 31, 60], [226, 34, 51], [262, 30, 42], [298, 20, 27], [324, 22, 29], [364, 12, 15]],
    inner: [[364, 6, 6], [324, 7, 6], [298, 7, 5], [256, 5, 2], [214, 0.5, 0.5]],
    // the waist passes the chest a little over 30%, as in the video's own chart
    belly: [[5, 27], [10, 28], [15, 30], [20, 33], [30, 43], [40, 55], [50, 67]],
  },
  f: {
    shoulder: 36, arm: 0.84,
    // the fat of a woman's body sits lower, on the hips and the thighs
    trunk: [[40, 8, 12], [60, 13, 21], [72, 33, 41], [98, 31, 43], [114, 31, 46], [160, 0, 0], [198, 35, 62], [226, 36, 58], [262, 30, 46], [298, 19, 27], [324, 20, 28], [364, 11, 14]],
    inner: [[364, 5, 5], [324, 6, 5], [298, 6, 4], [256, 5, 2], [214, 0.5, 0.5]],
    belly: [[10, 23], [15, 24], [20, 26], [30, 31], [40, 41], [50, 54]],
  },
};

const LEAN: Record<Sex, number> = { m: 5, f: 10 };

/** `beside`: the body fat whose belly the arms make room for, so the lean arms stay inside the full ones. */
function outline(sex: Sex, bf: number, beside = bf): { trunk: string; arm: string } {
  const b = BUILD[sex], k = Math.max(0, Math.min(1, (bf - LEAN[sex]) / (50 - LEAN[sex])));
  const belly = read(b.belly, bf);
  const side: Point[] = b.trunk.map(([y, lean, full]) => [lean ? lean + (full - lean) * k : belly, y]);
  const inner: Point[] = b.inner.map(([y, lean, full]) => [lean + (full - lean) * k, y]);
  const half: Point[] = [...side, ...inner];
  const right = half.map(([x, y]): Point => [MID + x, y]), left = [...half].reverse().map(([x, y]): Point => [MID - x, y]);
  const start = left.at(-1) ?? [MID, 40];
  const trunk = `M${start[0].toFixed(1)} ${start[1]}L${right[0]?.[0].toFixed(1)} ${right[0]?.[1]}${curve(right.slice(0, side.length))}L${right[side.length]?.[0].toFixed(1)} ${right[side.length]?.[1]}${curve(right.slice(side.length))}L${left[0]?.[0].toFixed(1)} ${left[0]?.[1]}${curve(left.slice(0, inner.length))}L${left[inner.length]?.[0].toFixed(1)} ${left[inner.length]?.[1]}${curve(left.slice(inner.length))}Z`;
  // the arms hang beside the belly, so a wider belly pushes them out
  const wide = Math.max(0, Math.min(1, (beside - LEAN[sex]) / (50 - LEAN[sex])));
  const w = b.arm * (1 + 0.42 * k), s = b.shoulder + 4 * wide + 2.6 * b.arm * (wide - k), out = Math.max(0, read(b.belly, beside) - 35) * 0.82;
  const arm: Point[] = [
    [s - 7, 72], [s + 5 * w, 78], [s + 10 * w, 94], [s + 12 * w + out * 0.45, 122], [s + 11 * w + out * 0.85, 148], [s + 14 * w + out, 170], [s + 11 * w + out, 200], [s + 13 * w + out, 214], [s + 10 * w + out, 230],
    [s + 5 * w + out, 228], [s + 4 * w + out, 212], [s + 4 * w + out, 200], [s + 1 * w + out, 170], [s - 1 * w + out * 0.85, 148], [s - 4 * w + out * 0.45, 120], [s - 7 * w, 96],
  ];
  const draw = (dir: 1 | -1) => { const p = arm.map(([x, y]): Point => [MID + dir * x, y]); return `M${p[0]?.[0].toFixed(1)} ${p[0]?.[1]}${curve(p)}Z`; };
  return { trunk, arm: `${draw(1)}${draw(-1)}` };
}

/** Lines drawn on both sides at once: `d` is the right half, seen from the front. */
const both = (d: string) => `<path d="${d}"/><path d="${d}" transform="matrix(-1 0 0 1 200 0)"/>`;

/** When each group of lines comes out, from the thinnest layer it still shows through to the one that hides it. */
const SHOWN: Record<Sex, Record<'chest' | 'limbs' | 'abs' | 'low' | 'fibres' | 'fold', Keys>> = {
  m: { chest: [[12, 1], [20, 0.75], [30, 0.4], [40, 0.12]], limbs: [[12, 1], [20, 0.55], [30, 0.28], [38, 0]], abs: [[12, 1], [15, 0.85], [20, 0.34], [25, 0]], low: [[10, 1], [12, 0.45], [16, 0]], fibres: [[5, 1], [8, 0.85], [10, 0.45], [13, 0]], fold: [[34, 0], [40, 0.5], [50, 1]] },
  f: { chest: [[15, 0.7], [25, 0.3], [32, 0]], limbs: [[15, 1], [20, 0.65], [30, 0.2], [36, 0]], abs: [[12, 1], [15, 0.8], [20, 0.45], [27, 0]], low: [[10, 0.8], [13, 0.3], [16, 0]], fibres: [[10, 0.8], [12, 0.55], [15, 0]], fold: [[36, 0], [42, 0.4], [50, 1]] },
};

/** The front of the body at `bf` percent, headed and dressed in shorts, for a box of 200 by 372. `key` tells the
 *  figures of one screen apart. */
export function bodyFigure(sex: Sex, bf: number, key: string): string {
  const fat = outline(sex, bf), lean = outline(sex, LEAN[sex], bf), on = SHOWN[sex];
  const o = (k: keyof typeof on) => `opacity="${read(on[k], bf).toFixed(2)}"`;
  const belly = read(BUILD[sex].belly, bf), w = sex === 'm' ? 1 : 0.84;
  const x = (v: number) => (MID + v * w).toFixed(1);
  const row = (y: number, v: number) => `M${x(1.5)} ${y}Q${x(v * 0.6)} ${y + 2} ${x(v)} ${y - 2}`;
  return `<clipPath id="bf-${key}"><path d="${fat.trunk}"/></clipPath>
    <g class="fat"><ellipse cx="100" cy="25" rx="${(14.4 + Math.max(0, bf - 12) * 0.1).toFixed(1)}" ry="${(18.4 + Math.max(0, bf - 12) * 0.06).toFixed(1)}"/><path d="${fat.arm}"/><path d="${fat.trunk}"/></g>
    <g class="lean" opacity="${read([[14, 0.96], [30, 0.62], [50, 0.34]], bf).toFixed(2)}"><ellipse cx="100" cy="25" rx="14" ry="18"/><path d="${lean.arm}"/><path d="${lean.trunk}"/></g>
    <g class="cuts">
      <g ${o('chest')}>${both(`M${x(2)} 108Q${x(20)} 117 ${x(35)} 101`)}<path d="M100 78V108"/>${both(`M${x(5)} 66Q${x(20)} 70 ${x(38)} 70`)}</g>
      <g ${o('limbs')}>${both(`M${x(36)} 80Q${x(43)} 92 ${x(47)} 106`)}${both(`M${x(44)} 126Q${x(50)} 136 ${x(51)} 146`)}${both('M112 238Q121 264 115 288')}${both('M126 240Q130 262 124 284')}</g>
      <g ${o('abs')}><path d="M100 114V172"/>${both(row(129, 14))}${both(row(145, 14))}${both(`M${x(16)} 118Q${x(19)} 142 ${x(15)} 166`)}</g>
      <g ${o('low')}>${both(row(161, 13))}${both(`M${x(26)} 172Q${x(20)} 184 ${x(12)} 191`)}</g>
      <g class="thin" ${o('fibres')}>${both(`M${x(8)} 88L${x(22)} 92M${x(8)} 94L${x(25)} 97M${x(8)} 100L${x(26)} 102`)}${both(`M${x(25)} 126L${x(31)} 122M${x(24)} 134L${x(30)} 130M${x(23)} 142L${x(28)} 138`)}${both(`M${x(50)} 156Q${x(55)} 168 ${x(53)} 186`)}${both('M117 226L120 252M121 226L124 250')}</g>
      <circle cx="100" cy="${sex === 'm' ? 168 : 164}" r="1.6" opacity=".7"/>
    </g>
    <g class="wear" clip-path="url(#bf-${key})">${sex === 'f' ? '<path d="M20 84Q100 96 180 84V121Q100 128 20 121Z"/>' : ''}<path d="M10 187Q100 ${(190 + Math.max(0, bf - 32) * 0.55).toFixed(1)} 190 187V${sex === 'm' ? 262 : 240}H10Z"/></g>
    <path class="fold" ${o('fold')} d="M${(MID - belly * 0.86).toFixed(1)} 180Q100 ${(188 + belly * 0.2).toFixed(1)} ${(MID + belly * 0.86).toFixed(1)} 180"/>`;
}
