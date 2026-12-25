/* One frame of the opening: all that stands on the canvas at the second `t` (film.ts says when and where). */
import { BOWL, COLOUR, sheet, type Art, type Colour, type Pen } from './art.ts';
import { AT, cameraAt, clamp, inGroup, inOut, mix, out, over, span, type Camera, type Facts, type Group, type Spot, type Stage } from './film.ts';
import { dice } from './food.ts';

const TURN = 2 * Math.PI, INK = '18, 10, 28', WHOLE: Group = { by: 1, dx: 0, dy: 0 };
/** The rings that leave the scale: how late each, and how strong. */
const WAVES: [late: number, power: number][] = [[0.03, 0.9], [0.15, 0.6], [0.3, 0.4]];
/** A line of light: wide faint strokes under a bright core. A thick one takes more of them, or their edges are seen. */
const THIN: [width: number, alpha: number][] = [[7.5, 0.09], [3.2, 0.24], [1, 0.95]];
const THICK: [width: number, alpha: number][] = [[8.4, 0.03], [6.4, 0.045], [4.6, 0.065], [3.2, 0.1], [2, 0.18], [1, 0.95]];
const strokes = (wide: number) => (wide < 4 ? THIN : THICK);

const FLOOR = { x: 504, y: 1257, flat: 0.492 };
interface Hoop { r: number; wide: number; from: number; long: number; colour: Colour; power: number; spin: number; late: number }
const HOOPS: Hoop[] = [
  { r: 246, wide: 3, from: 2.2, long: 1.9, colour: 'violet', power: 0.8, spin: -0.5, late: 0 },
  { r: 246, wide: 3, from: 5.4, long: 1.7, colour: 'violet', power: 0.8, spin: -0.5, late: 0 },
  { r: 305, wide: 2.4, from: 0, long: TURN, colour: 'violet', power: 0.5, spin: 0, late: 0.06 },
  { r: 336, wide: 27, from: 2.95, long: 0.62, colour: 'ice', power: 0.5, spin: 0.32, late: 0.1 },
  { r: 336, wide: 27, from: 5.95, long: 1.1, colour: 'violet', power: 0.55, spin: 0.32, late: 0.1 },
  { r: 340, wide: 9, from: 6.1, long: 0.8, colour: 'pink', power: 0.8, spin: 0.32, late: 0.12 },
  { r: 356, wide: 8, from: 1.05, long: 1.15, colour: 'pink', power: 0.95, spin: 0.32, late: 0.14 },
  { r: 384, wide: 2.6, from: 0, long: TURN, colour: 'violet', power: 0.6, spin: 0, late: 0.16 },
  { r: 436, wide: 2, from: 0.5, long: 2.1, colour: 'violet', power: 0.42, spin: -0.22, late: 0.22 },
  { r: 436, wide: 2, from: 3.7, long: 1.9, colour: 'violet', power: 0.42, spin: -0.22, late: 0.22 },
];
interface Orbit { x: number; y: number; rx: number; ry: number; tilt: number; colour: Colour; wide: number; from: number; speed: number; tail: number; late: number }
const ORBITS: Orbit[] = [
  { x: 504, y: 1066, rx: 402, ry: 192, tilt: -0.05, colour: 'pink', wide: 5, from: 2.4, speed: 3.1, tail: 4.4, late: 0 },
  { x: 504, y: 1084, rx: 382, ry: 212, tilt: 0.085, colour: 'cyan', wide: 3, from: 0.2, speed: -2.5, tail: 4, late: 0.2 },
];
interface Macro { word: string; colour: Colour; x: number; y: number; way: [Spot, Spot, Spot] }
const RING = 80;
const macro = (word: string, colour: Colour, x: number, y: number, from: Spot, bend: number): Macro => ({ word, colour, x, y, way: [from, { x: bend, y }, { x: x - RING - 9, y }] });
/** Protein from the salmon, carbs from the quinoa, fat from the avocado. */
const MACROS = [
  macro('Proteine', 'rose', 988, 742, { x: 566, y: 978 }, 812),
  macro('Carbo', 'gold', 1078, 934, { x: 742, y: 1006 }, 858),
  macro('Grăsimi', 'green', 1022, 1126, { x: 676, y: 1160 }, 742),
];
const HELIX = { a: { x: 1560, y: 1070 }, b: { x: 600, y: 1952 }, r: 134, turns: 1.8, wide: 27, steps: 92 };
type Way = [x: number, y: number, z: number];
interface Molecule { x: number; y: number; r: number; arm: number; arms: Way[]; spin: number; late: number }
const PYRAMID: Way[] = [[0.58, 0.58, 0.58], [-0.58, -0.58, 0.58], [-0.58, 0.58, -0.58], [0.58, -0.58, -0.58]];
const MOLECULES: Molecule[] = [
  { x: 1188, y: 1316, r: 27, arm: 88, arms: PYRAMID, spin: 0.9, late: 0.1 },
  { x: 838, y: 1592, r: 24, arm: 78, arms: PYRAMID.slice(1), spin: -0.8, late: 0.3 },
  { x: 1268, y: 1856, r: 27, arm: 86, arms: PYRAMID, spin: 0.7, late: 0.45 },
];
const VIALS = [{ x: 916, y: 1446, late: 0.14 }, { x: 1058, y: 1418, late: 0.27 }];
const NEEDLE = { x: 906, y: 1899 };
const CHART = { left: 100, from: 137, to: 725, top: 1918, base: 2310, high: 383 };
const SCALE = { x: 402, y: 2170, pads: [[672, 2212], [495, 2292], [672, 2288], [850, 2285], [672, 2375]] };
const GLASS = [[409, 2294], [432, 2275], [640, 2183], [672, 2177], [704, 2183], [918, 2275], [940, 2292], [926, 2308], [714, 2423], [672, 2431], [636, 2423], [424, 2318]];
/** The wall of the bowl: how far it goes to each side at each height, from the rim down. */
const WALL = [[1031, 333], [1060, 331], [1097, 322], [1126, 311], [1145, 304], [1166, 293], [1185, 283], [1200, 272], [1226, 252], [1250, 225], [1267, 203], [1285, 172], [1301, 138], [1312, 112]];

const wallAt = (y: number): number => {
  const i = WALL.findIndex(([at = 0]) => at > y);
  if (i < 1) return i ? 112 : 333;
  const [y1 = 0, w1 = 0] = WALL[i] ?? [], [y0 = 0, w0 = 0] = WALL[i - 1] ?? [];
  return mix(w0, w1, (y - y0) / (y1 - y0));
};
/** A level cut through the bowl, 0 at its foot and 1 at the rim. */
const cut = (h: number) => { const y = mix(1310, 1031, h); return { y, rx: wallAt(y), ry: mix(24, 191, h ** 0.85) }; };

/** A smooth line through some points, as many short ones. */
function smooth(points: Spot[], each = 14): Spot[] {
  const line = points.slice(1).flatMap((b, i) => {
    const a = points[i] ?? b, before = points[i - 1] ?? a, after = points[i + 2] ?? b;
    return Array.from({ length: each }, (_, j) => {
      const k = j / each, h = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * k + (2 * p - 5 * q + 4 * r - s) * k * k + (3 * q - p - 3 * r + s) * k ** 3);
      return { x: h(before.x, a.x, b.x, after.x), y: h(before.y, a.y, b.y, after.y) };
    });
  });
  const end = points.at(-1);
  return end ? [...line, end] : line;
}
const along = (line: Spot[], k: number): Spot => {
  const at = clamp(k) * (line.length - 1), a = line[Math.floor(at)], b = line[Math.ceil(at)];
  return a && b ? { x: mix(a.x, b.x, at % 1), y: mix(a.y, b.y, at % 1) } : { x: 0, y: 0 };
};
/** A bend from `a` to `c`, drawn towards `b`. */
const curve = (a: Spot, b: Spot, c: Spot, k: number): Spot => ({ x: mix(mix(a.x, b.x, k), mix(b.x, c.x, k), k), y: mix(mix(a.y, b.y, k), mix(b.y, c.y, k), k) });
const polyline = (points: Spot[]) => { const p = new Path2D(); points.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y))); return p; };
const ticks = (n: number, r0: number, r1: number) => {
  const p = new Path2D();
  for (let i = 0; i < n; i++) { const a = (i / n) * TURN; p.moveTo(r0 * Math.cos(a), r0 * Math.sin(a)); p.lineTo(r1 * Math.cos(a), r1 * Math.sin(a)); }
  return p;
};
/** Up at once and gone slowly. */
const flash = (t: number, at: number, long: number) => (t < at ? 0 : Math.max(0, 1 - (t - at) / long) ** 2);

export const nameAt = (s: Stage, t: number) => mix(s.name.from, s.name.to, inOut(span(t, 0.36, 1.1)));
/** How much of the name is written, from its left edge. */
export const written = (t: number) => span(t, AT.write, AT.fall);
/** It goes when the camera leaves the bowl, and the spark lights it again over the whole picture. */
export const nameSeen = (t: number) => (t < AT.name ? 1 - span(t, AT.leave, AT.leave + 0.3) : span(t, AT.name, AT.name + 0.12));

export function makeScene(pen: Pen, art: Art, facts: Facts, stage: Stage, density: number) {
  const W = pen.canvas.width, H = pen.canvas.height, tall = stage.rest.y * 2;
  const nameHalf = (stage.name.size * 2.523) / 2;
  let cam: Camera = cameraAt(stage, 0);
  /** The place where the spark falls and all begins. */
  const origin = inGroup(stage.bowl, FLOOR);

  const place = (depth: number) => {
    const z = cam.zoom ** depth * stage.unit * density, a = cam.roll * depth;
    return { c: Math.cos(a) * z, s: Math.sin(a) * z, x: mix(stage.rest.x, cam.x, depth), y: mix(stage.rest.y, cam.y, depth) };
  };
  /** What follows is drawn in the picture's units, where the group stands; a depth over 1 is nearer than the bowl, under
   *  1 behind it. */
  function layer(depth: number, g: Group = WHOLE) {
    const { c, s, x, y } = place(depth);
    pen.setTransform(c, s, -s, c, W / 2 - x * c + y * s, H / 2 - x * s - y * c);
    pen.transform(g.by, 0, 0, g.by, g.dx, g.dy);
  }
  function onScreen(p: Spot, depth = 1): Spot {
    const { c, s, x, y } = place(depth);
    return { x: W / 2 + (p.x - x) * c - (p.y - y) * s, y: H / 2 + (p.x - x) * s + (p.y - y) * c };
  }
  const flat = () => pen.setTransform(1, 0, 0, 1, 0, 0);
  const add = () => { pen.globalCompositeOperation = 'lighter'; };
  const paint = () => { pen.globalCompositeOperation = 'source-over'; pen.globalAlpha = 1; };
  function shine(colour: Colour, x: number, y: number, r: number, alpha: number, squash = 1) {
    if (alpha <= 0.004) return;
    pen.globalAlpha = Math.min(1, alpha);
    pen.drawImage(art.glow[colour], x - r, y - r * squash, r * 2, r * 2 * squash);
  }
  function neon(path: Path2D, colour: Colour, wide: number, alpha: number) {
    if (alpha <= 0.01) return;
    pen.strokeStyle = `rgb(${COLOUR[colour]})`;
    for (const [w, a] of strokes(wide)) { pen.lineWidth = wide * w; pen.globalAlpha = Math.min(1, a * alpha); pen.stroke(path); }
  }

  // ---- the sky
  const roll = dice(5);
  const starColour = (k: number): Colour => (k < 0.66 ? 'violet' : k < 0.83 ? 'pink' : 'ice');
  interface Star extends Spot { depth: number; size: number; beat: number; colour: Colour }
  const stars: Star[] = Array.from({ length: 92 }, () => ({ x: mix(-450, 1900, roll()), y: mix(-300, tall + 300, roll()), depth: mix(0.3, 0.9, roll()), size: mix(4, 15, roll() ** 4), beat: roll() * TURN, colour: starColour(roll()) }));
  const dust: Star[] = Array.from({ length: 16 }, () => ({ x: mix(-100, 1550, roll()), y: mix(300, tall, roll()), depth: mix(1.25, 1.7, roll()), size: mix(16, 44, roll()), beat: roll() * TURN, colour: 'violet' }));
  const grain = pen.createPattern(art.grain, 'repeat');
  function sky(t: number) {
    flat(); paint();
    pen.fillStyle = `rgb(${INK})`; pen.fillRect(0, 0, W, H);
    const lit = out(span(t, AT.open - 0.06, AT.open + 1.15), 2.4);
    if (!lit) return;
    const k = Math.max(W / art.sky.width, H / art.sky.height) * cam.zoom ** 0.24 * (1.14 + 0.16 * (1 - lit)), w = art.sky.width * k, h = art.sky.height * k, move = 0.17 * stage.unit * density;
    pen.drawImage(art.sky, (W - w) / 2 - (cam.x - stage.rest.x) * move, (H - h) / 2 - (cam.y - stage.rest.y) * move, w, h);
    add();
    layer(0.8, stage.bowl); shine('violet', 504, 1080, 760, 0.2 * lit); layer(0.8, stage.lab); shine('violet', 1090, 1640, 640, 0.2 * lit); layer(0.8, stage.floor); shine('pink', 560, 2300, 560, 0.1 * lit);
    if (grain) {
      const roll = dice(Math.round(t * 1000)), dx = roll() * 180, dy = roll() * 180;
      flat(); paint(); pen.translate(-dx, -dy); pen.fillStyle = grain; pen.fillRect(0, 0, W + 180, H + 180);
    }
    if (lit < 1) {
      // it opens from the place where the spark falls
      const at = onScreen(origin), r = lit * Math.hypot(W, H) * 1.5 + 1, g = pen.createRadialGradient(at.x, at.y, r * 0.3, at.x, at.y, r);
      g.addColorStop(0, `rgba(${INK}, 0)`); g.addColorStop(1, `rgb(${INK})`);
      flat(); paint(); pen.fillStyle = g; pen.fillRect(0, 0, W, H);
    }
  }
  function starry(t: number, of: Star[], power: number) {
    const born = span(t, AT.open, AT.open + 0.5);
    if (!born) return;
    flat(); add();
    const from = onScreen(origin), spread = mix(0.1, 1, out(span(t, AT.open, AT.open + 1.5), 4));
    for (const s of of) {
      const p = onScreen(s, s.depth), r = s.size * stage.unit * density * cam.zoom ** s.depth;
      const x = mix(from.x, p.x, spread), y = mix(from.y, p.y, spread);
      if (x < -r || x > W + r || y < -r || y > H + r) continue;
      shine(s.colour, x, y, r, born * power * (0.62 + 0.38 * Math.sin(s.beat + t * 2.1)));
    }
  }

  // ---- the floor under the bowl
  const inner = ticks(84, 268, 281), outer = ticks(132, 398, 413);
  const teeth: [path: Path2D, turn: number, alpha: number][] = [[inner, 0.35, 0.6], [outer, -0.16, 0.42]];
  const pins: [x: number, y: number, dx: number, dy: number][] = [[-388, 0, -56, 0], [388, 0, 56, 0], [0, 388, 0, 92]];
  const shocks: [at: number, power: number][] = [[AT.open, 1], [AT.salmon, 0.9], [AT.avocado, 0.6]];
  function platform(t: number) {
    const born = span(t, AT.open, AT.open + 0.3);
    if (!born) return;
    add(); layer(1, stage.bowl); pen.translate(FLOOR.x, FLOOR.y); pen.scale(1, FLOOR.flat);
    pen.lineCap = 'butt';
    shine('violet', 0, 0, 520 * out(born), 0.42 + 0.5 * flash(t, AT.open, 0.9));
    for (const h of HOOPS) {
      const k = span(t, AT.open + h.late, AT.open + h.late + 0.6);
      if (!k) continue;
      const a = h.from + h.spin * (t + 7 * out(span(t, AT.open, AT.open + 2.2), 4)), p = new Path2D();
      p.arc(0, 0, h.r * over(k, 1.2), a, a + h.long * inOut(k));
      if (h.wide > 20) { pen.strokeStyle = `rgb(${COLOUR[h.colour]})`; pen.lineWidth = h.wide; pen.globalAlpha = h.power * k; pen.stroke(p); } else neon(p, h.colour, h.wide, h.power * k);
    }
    const grown = out(span(t, AT.open + 0.12, AT.open + 0.8)), size = mix(0.4, 1, grown);
    pen.strokeStyle = `rgb(${COLOUR.violet})`; pen.lineWidth = 2.4;
    for (const [path, turn, alpha] of teeth) { pen.save(); pen.scale(size, size); pen.rotate(turn * (t + 5 * grown)); pen.globalAlpha = alpha * grown; pen.stroke(path); pen.restore(); }
    const pinned = out(span(t, AT.open + 0.45, AT.open + 0.85));
    for (const [x, y, dx, dy] of pins) { const end = { x: x + dx * pinned, y: y + dy * pinned }; neon(polyline([{ x, y }, end]), 'violet', 3, 0.7 * pinned); shine('ice', end.x, end.y, 26, pinned); }
    for (const [at, power] of shocks) {
      const k = (t - at) / 0.75;
      if (k <= 0 || k >= 1) continue;
      const p = new Path2D(); p.arc(0, 0, mix(120, 760, out(k)), 0, TURN);
      neon(p, 'ice', mix(9, 1, k), power * (1 - k) ** 1.6);
    }
  }
  /** The half behind the bowl, or the one in front of it. */
  function orbits(t: number, front: boolean) {
    add(); pen.lineCap = 'butt';
    for (const o of ORBITS) {
      const k = span(t, AT.food - 0.25 + o.late, AT.food + 0.5 + o.late);
      if (!k) continue;
      layer(1, stage.bowl); pen.translate(o.x, o.y); pen.rotate(o.tilt);
      const head = o.from + o.speed * (t - AT.food), tail = o.tail * out(k), steps = 40, way = -Math.sign(o.speed);
      pen.strokeStyle = `rgb(${COLOUR[o.colour]})`;
      for (let i = 0; i < steps; i++) {
        const a = head + way * tail * (i / steps), b = head + way * tail * ((i + 1) / steps);
        if (Math.sin((a + b) / 2) > 0 !== front) continue;
        const power = (1 - i / steps) ** 1.5 * k, p = new Path2D();
        p.ellipse(0, 0, o.rx, o.ry, 0, a, b, way < 0);
        for (const [w, alpha] of THIN) { pen.lineWidth = o.wide * w * mix(0.55, 1, power); pen.globalAlpha = alpha * power; pen.stroke(p); }
      }
      if (Math.sin(head) > 0 === front) { const x = o.rx * Math.cos(head), y = o.ry * Math.sin(head); shine(o.colour, x, y, 60, k); shine('ice', x, y, 24, k); }
    }
  }
  function dial(t: number) {
    const k = span(t, AT.bowl + 0.35, AT.bowl + 0.95);
    if (!k) return;
    add(); layer(0.94, stage.bowl); pen.translate(236, 846); pen.lineCap = 'butt';
    const s = over(k, 1.3), turn = t * 0.5 + 4 * out(k), ring = (r: number, a: number, long: number) => { const p = new Path2D(); p.arc(0, 0, r, a, a + long); return p; };
    pen.scale(s, s);
    neon(ring(66, turn, 4.4), 'violet', 2.4, 0.6 * k); neon(ring(102, -turn * 0.6, 5.2), 'violet', 2, 0.5 * k);
    pen.strokeStyle = `rgb(${COLOUR.violet})`; pen.lineWidth = 15; pen.globalAlpha = 0.62 * k; pen.stroke(ring(86, -turn, 1.5));
    pen.strokeStyle = `rgb(${COLOUR.cyan})`; pen.globalAlpha = 0.5 * k; pen.stroke(ring(86, -turn + 2.5, 1.1));
    pen.strokeStyle = `rgb(${COLOUR.violet})`; pen.globalAlpha = 0.6 * k;
    pen.save(); pen.scale(0.2, 0.2); pen.lineWidth = 9; pen.rotate(turn * 0.4); pen.stroke(inner); pen.restore();
    neon(polyline([{ x: -19, y: 0 }, { x: 19, y: 0 }]), 'ice', 2.4, 0.8 * k); neon(polyline([{ x: 0, y: -19 }, { x: 0, y: 19 }]), 'ice', 2.4, 0.8 * k);
  }

  // ---- the bowl and what falls into it
  const landed = Math.max(...art.pieces.map((p) => p.fall.lands));
  const dip = (t: number) => art.pieces.reduce((sum, p) => { const u = t - p.fall.lands; return p.fall.heavy && u > 0 ? sum + p.fall.heavy * 15 * Math.exp(-9 * u) * Math.sin(24 * u) : sum; }, 0);
  function hoop(h: number, half: 'back' | 'front' | 'all', colour: Colour, wide: number, alpha: number) {
    const { y, rx, ry } = cut(h), p = new Path2D();
    p.ellipse(504, y, rx, ry, 0, half === 'back' ? Math.PI : 0, half === 'front' ? Math.PI : TURN);
    neon(p, colour, wide, alpha);
  }
  function food(t: number) {
    for (const p of art.pieces) {
      const f = p.fall, u = (t - f.lands + f.takes) / f.takes, since = t - f.lands, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      if (u <= 0) continue;
      const pose = (v: number) => {
        const left = 1 - clamp(v), sway = f.floats ? left : 0, down = f.floats ? out(clamp(v), 2) : clamp(v) ** 2, far = f.floats ? 620 : 980;
        const hop = since > 0 && !f.floats ? Math.abs(Math.sin(since * 21)) * Math.exp(-13 * since) * (f.heavy ? 9 : 16) : 0;
        return { x: cx + f.aside * left + Math.sin(v * 7) * 46 * sway, y: cy - far * (1 - down) - hop, turn: f.turn * left + Math.sin(v * 6) * 0.4 * sway, size: 1 + f.near * left };
      };
      if (u < 1 && f.heavy) { paint(); pen.globalAlpha = 0.75 * u ** 3; pen.drawImage(art.shade, cx - p.w * 0.6, cy - p.h * 0.3, p.w * 1.2, p.h * 0.95); }
      paint();
      const at = pose(u), way = u < 1 && !f.floats ? 150 * u : 0;
      const put = (up: number, tall: number, alpha: number) => {
        pen.save();
        pen.globalAlpha = alpha;
        pen.translate(at.x, at.y - up); pen.scale(1, tall); pen.rotate(at.turn); pen.scale(at.size, at.size);
        pen.drawImage(art.atlas, p.from.x, p.from.y, p.w, p.h, -p.w / 2, -p.h / 2, p.w, p.h);
        pen.restore();
      };
      // drawn out along its way first, as a camera would see it: at 60 frames a second a fall this fast flickers without it
      if (way > 12) put(way / 2, 1 + way / p.h, 0.4);
      put(0, 1, f.floats ? span(u, 0, 0.25) : 1);
    }
  }
  const crumbs = Array.from({ length: 26 }, (_, i) => { const a = -Math.PI * (0.08 + 0.84 * roll()); return { at: i % 2 ? AT.avocado : AT.salmon, x: mix(330, 690, roll()), y: mix(1020, 1130, roll()), dx: Math.cos(a) * mix(160, 420, roll()), dy: Math.sin(a) * mix(420, 900, roll()), r: mix(3, 7, roll()), colour: roll() < 0.7 ? '#e2c79a' : '#8f3b4a' }; });
  function spill(t: number) {
    paint();
    for (const c of crumbs) {
      const u = t - c.at;
      if (u <= 0 || u > 0.62) continue;
      pen.globalAlpha = 1 - span(u, 0.42, 0.62); pen.fillStyle = c.colour;
      pen.beginPath(); pen.arc(c.x + c.dx * u, c.y + c.dy * u + 1500 * u * u, c.r, 0, TURN); pen.fill();
    }
  }
  function bowl(t: number) {
    const printed = inOut(span(t, AT.bowl, AT.bowl + 0.62)), drawn = span(t, AT.bowl - 0.2, AT.bowl + 0.3);
    if (!drawn) return;
    const lower = { ...stage.bowl, dy: stage.bowl.dy + dip(t) }, solid = span(t, landed + 0.02, landed + 0.24);
    layer(1, lower); paint();
    if (printed > 0 && printed < 1) {
      // printed from the foot up: what is under the level cut through it, and the inside seen through that cut
      const { y, rx, ry } = cut(printed);
      pen.save(); pen.beginPath(); pen.ellipse(504, y, rx + 6, ry, 0, Math.PI, TURN); pen.lineTo(900, y); pen.lineTo(900, 1400); pen.lineTo(100, 1400); pen.lineTo(100, y); pen.closePath(); pen.clip();
      pen.drawImage(art.empty, BOWL.x, BOWL.y); pen.restore();
    } else if (printed === 1) {
      if (solid < 1) { pen.drawImage(art.empty, BOWL.x, BOWL.y); pen.globalAlpha = span(t, AT.food + 0.26, AT.food + 0.66); pen.drawImage(art.bed, BOWL.x, BOWL.y); food(t); paint(); }
      if (solid > 0) { pen.globalAlpha = solid; pen.drawImage(art.full, BOWL.x, BOWL.y); }
      spill(t);
    }
    add(); pen.lineCap = 'butt';
    const gone = 1 - span(t, AT.bowl + 0.5, AT.bowl + 1);
    if (gone) for (let i = 0; i <= 6; i++) { const h = i / 6; hoop(h, 'all', 'violet', 1.8, 0.7 * span(drawn, h * 0.6, h * 0.6 + 0.4) * (1 - span(printed, h - 0.05, h + 0.25)) * gone); }
    if (printed > 0 && printed < 1) { const c = cut(printed); hoop(printed, 'back', 'pink', 2.6, 0.55); hoop(printed, 'front', 'ice', 4.6, 1); shine('pink', 504, c.y + c.ry, 260, 0.4, 0.3); }
    // the rim keeps the light of the last cut for a moment, and takes it again at each heavy landing
    const rim = Math.max(flash(t, AT.bowl + 0.62, 0.7), 0.8 * flash(t, AT.salmon, 0.5), 0.6 * flash(t, AT.avocado, 0.5));
    hoop(1, 'all', 'ice', 3.4, rim);
  }

  // ---- the macros of the day
  function macros(t: number) {
    layer(1.02, stage.bowl);
    MACROS.forEach((m, i) => {
      const at = AT.macros + i * 0.13, way = inOut(span(t, at, at + 0.34)), k = span(t, at + 0.24, at + 0.95);
      if (!way) return;
      add(); pen.lineCap = 'round'; pen.lineJoin = 'round';
      const [a, b, c] = m.way, first = Math.hypot(b.x - a.x, b.y - a.y), second = Math.hypot(c.x - b.x, c.y - b.y), done = way * (first + second);
      const tip = done < first ? { x: mix(a.x, b.x, done / first), y: mix(a.y, b.y, done / first) } : { x: mix(b.x, c.x, (done - first) / second), y: mix(b.y, c.y, (done - first) / second) };
      neon(polyline(done < first ? [a, tip] : [a, b, tip]), m.colour, 2.8, 0.85);
      shine(m.colour, a.x, a.y, 44, 0.9); shine('ice', a.x, a.y, 17 + 9 * flash(t, at, 0.5), 1);
      if (way < 1) shine('ice', tip.x, tip.y, 26, 1);
      if (!k) return;
      const share = facts.shares[i] ?? 0, full = out(k, 3), ring = new Path2D(), arc = new Path2D(), size = over(span(k, 0, 0.55), 1.7), end = -Math.PI / 2 + (share / 100) * full * TURN;
      ring.arc(0, 0, RING, 0, TURN); arc.arc(0, 0, RING, -Math.PI / 2, end);
      pen.save(); pen.translate(m.x, m.y); pen.scale(size, size);
      paint(); pen.fillStyle = `rgba(${INK}, .5)`; pen.beginPath(); pen.arc(0, 0, RING, 0, TURN); pen.fill();
      add(); pen.strokeStyle = `rgb(${COLOUR[m.colour]})`; pen.lineWidth = 11; pen.globalAlpha = 0.2; pen.stroke(ring);
      neon(arc, m.colour, 11, 1); shine(m.colour, RING * Math.cos(end), RING * Math.sin(end), 40, 0.9);
      paint(); pen.fillStyle = '#efedf4'; pen.textAlign = 'center'; pen.textBaseline = 'alphabetic'; pen.font = '600 50px Geist, system-ui, sans-serif';
      pen.fillText(`${Math.round(share * full)}%`, 1, 18);
      pen.restore();
      const word = out(span(k, 0.2, 0.7));
      pen.globalAlpha = word; pen.textAlign = 'left'; pen.fillStyle = '#efedf4'; pen.font = '500 50px Geist, system-ui, sans-serif';
      pen.fillText(m.word, m.x + RING + 26 - 24 * (1 - word), m.y + 17);
    });
  }

  // ---- the DNA, the molecules, the vials and the syringe
  const axis = { x: HELIX.b.x - HELIX.a.x, y: HELIX.b.y - HELIX.a.y }, long = Math.hypot(axis.x, axis.y), side = { x: -axis.y / long, y: axis.x / long };
  function helix(t: number) {
    const shown = out(span(t, AT.leave - 0.1, AT.lab + 0.75), 2) * 1.12;
    if (!shown) return;
    layer(0.96, stage.lab); paint(); pen.lineCap = 'round';
    const turn = t * 1.5, wave = span(t, AT.leave + 0.15, AT.lab + 0.8) * 1.2;
    const at = (u: number, strand: number) => {
      const a = u * HELIX.turns * TURN + turn + strand * 2.5, near = Math.sin(a), r = HELIX.r * Math.cos(a) * (1 + 0.07 * near);
      return { x: HELIX.a.x + axis.x * u + side.x * r, y: HELIX.a.y + axis.y * u + side.y * r, near };
    };
    // the strokes are gathered by depth, so a strand of ninety pieces costs a few of them
    const levels = 10, tubes = Array.from({ length: levels }, () => new Path2D()), n = HELIX.steps;
    for (const strand of [0, 1]) for (let i = 0; i < n && i / n <= shown; i++) {
      const p = at(i / n, strand), q = at((i + 1) / n, strand), path = tubes[Math.min(levels - 1, Math.floor(((p.near + q.near) / 4 + 0.5) * levels))];
      path?.moveTo(p.x, p.y); path?.lineTo(q.x, q.y);
    }
    const first = new Path2D(), second = new Path2D(), edge = new Path2D();
    for (let i = 1; i < 34 && i / 34 <= shown - 0.05; i++) {
      const p = at(i / 34, 0), q = at(i / 34, 1);
      if (Math.hypot(p.x - q.x, p.y - q.y) < 46) continue;
      const bar = (path: Path2D, from: number, to: number) => {
        const x0 = mix(p.x, q.x, from), y0 = mix(p.y, q.y, from), x1 = mix(p.x, q.x, to), y1 = mix(p.y, q.y, to);
        path.moveTo(x0, y0); path.lineTo(x1, y1); edge.moveTo(x0 - 2, y0 - 4); edge.lineTo(x1 - 2, y1 - 4);
      };
      bar(first, 0.13, 0.47); bar(second, 0.55, 0.88);
    }
    const stroke = (path: Path2D, colour: string, wide: number, alpha = 1) => { pen.strokeStyle = colour; pen.lineWidth = wide; pen.globalAlpha = alpha; pen.stroke(path); };
    const tone = (near: number, dark: Way, bright: Way) => `rgb(${dark.map((d, c) => Math.round(mix(d, bright[c] ?? d, near))).join(', ')})`;
    // the half behind, the bars, the half in front; in each half the outlines first, so its pieces join without rings
    const half = (from: number) => {
      const some = tubes.slice(from, from + levels / 2).map((path, i) => { const near = (from + i) / (levels - 1); return { path, near, wide: HELIX.wide * mix(0.72, 1.16, near) }; });
      for (const s of some) stroke(s.path, tone(s.near, [22, 18, 58], [44, 32, 112]), s.wide);
      for (const s of some) stroke(s.path, tone(s.near, [44, 42, 116], [112, 84, 214]), s.wide * 0.72);
      for (const s of some) { pen.save(); pen.translate(-s.wide * 0.12, -s.wide * 0.16); stroke(s.path, tone(s.near, [64, 66, 158], [158, 128, 248]), s.wide * 0.36); pen.restore(); }
      for (const s of some) { pen.save(); pen.translate(-s.wide * 0.18, -s.wide * 0.24); stroke(s.path, tone(s.near, [110, 120, 210], [230, 216, 255]), s.wide * 0.1, mix(0.25, 0.8, s.near)); pen.restore(); }
    };
    half(0);
    for (const bars of [first, second]) { stroke(bars, 'rgb(28, 22, 70)', 17); stroke(bars, bars === first ? 'rgb(104, 78, 206)' : 'rgb(66, 92, 190)', 12); }
    stroke(edge, 'rgb(196, 178, 255)', 2.6, 0.5);
    half(levels / 2);
    // its lower end goes into the dark, as in the picture
    pen.globalAlpha = 0.8 * span(shown, 0.86, 1.06); pen.drawImage(art.shade, HELIX.b.x - 190, HELIX.b.y - 190, 360, 360);
    add();
    // the spark lights the strands on its way down
    if (wave > 0 && wave < 1.2) for (const strand of [0, 1]) for (let i = -3; i <= 3; i++) { const u = wave + i * 0.022; if (u > 0 && u < 1) { const p = at(u, strand); shine(strand ? 'cyan' : 'pink', p.x, p.y, 92, 0.42 * (1 - Math.abs(i) / 4)); } }
    for (const u of [0.13, 0.36, 0.57, 0.83]) if (u < shown) { const p = at(u, u > 0.4 ? 1 : 0); shine('pink', p.x, p.y, 70, 0.3 + 0.2 * p.near); }
  }
  function molecules(t: number) {
    for (const m of MOLECULES) {
      const k = span(t, AT.lab + m.late, AT.lab + m.late + 0.6), size = over(k, 1.6);
      if (!k) continue;
      layer(1.05, stage.lab); paint(); pen.translate(m.x, m.y); pen.scale(size, size); pen.lineCap = 'butt';
      const a = t * m.spin + m.late * 9, b = 0.5 + 0.35 * Math.sin(t * 0.8 + m.late * 7);
      const ends = m.arms.map(([x, y, z]) => { const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = z * Math.cos(a) - x * Math.sin(a); return { x: x1 * m.arm, y: (y * Math.cos(b) - z1 * Math.sin(b)) * m.arm, z: z1 * Math.cos(b) + y * Math.sin(b) }; });
      const ball = (x: number, y: number, r: number) => pen.drawImage(art.ball, x - r, y - r, r * 2, r * 2);
      const arm = (e: { x: number; y: number; z: number }) => {
        const rod = polyline([{ x: 0, y: 0 }, e]);
        pen.strokeStyle = 'rgb(60, 48, 140)'; pen.lineWidth = 9; pen.stroke(rod); pen.strokeStyle = 'rgb(172, 150, 246)'; pen.lineWidth = 4; pen.stroke(rod);
        ball(e.x, e.y, m.r * 0.64 * (1 + 0.16 * e.z));
      };
      ends.filter((e) => e.z < 0).forEach(arm); ball(0, 0, m.r); ends.filter((e) => e.z >= 0).forEach(arm);
    }
  }
  const work = sheet(560, 360);
  /** A band of light crosses a glass thing, only where the thing is. */
  function gleam(img: HTMLImageElement, x: number, y: number, k: number, alpha: number) {
    if (k <= 0 || k >= 1) return;
    const p = work.pen, at = mix(-0.3, 1.3, k) * (img.width + img.height * 0.4), g = p.createLinearGradient(at - 70, 0, at + 70, 50);
    p.globalCompositeOperation = 'source-over'; p.clearRect(0, 0, 560, 360); p.drawImage(img, 0, 0); p.globalCompositeOperation = 'source-in';
    g.addColorStop(0, 'rgba(255, 246, 255, 0)'); g.addColorStop(0.5, 'rgba(255, 246, 255, .9)'); g.addColorStop(1, 'rgba(255, 246, 255, 0)');
    p.fillStyle = g; p.fillRect(0, 0, 560, 360);
    add(); pen.globalAlpha = alpha; pen.drawImage(work.canvas, 0, 0, img.width, img.height, x, y, img.width, img.height); paint();
  }
  function vials(t: number) {
    for (const i of [1, 0]) {
      const v = VIALS[i], img = art.vials.at(i), below = art.mirrors.at(i), k = v ? span(t, AT.lab + v.late, AT.lab + v.late + 0.62) : 0;
      if (!v || !img || !below || !k) continue;
      const lift = (1 - over(k, 1.25)) * 330, seen = span(k, 0, 0.3), cx = v.x + img.width / 2, foot = v.y + img.height;
      layer(1, stage.lab); add(); shine('violet', cx, v.y + img.height * 0.6, 260, 0.34 * seen + 0.4 * flash(t, AT.lab + 0.62 + i * 0.1, 0.8));
      paint(); pen.globalAlpha = seen * clamp(1 - Math.abs(lift) / 90); pen.drawImage(below, v.x, foot - 6);
      pen.globalAlpha = seen; pen.save(); pen.translate(cx, foot + lift); pen.rotate((1 - out(k)) * (i ? 0.22 : -0.22)); pen.drawImage(img, -img.width / 2, -img.height); pen.restore();
      gleam(img, v.x, v.y, span(t, AT.lab + 0.72 + i * 0.12, AT.lab + 1.22 + i * 0.12), 0.8); gleam(img, v.x, v.y, span(t, AT.name + i * 0.05, AT.name + 0.5 + i * 0.05), 0.7);
    }
  }
  function syringe(t: number) {
    const k = span(t, AT.lab + 0.2, AT.lab + 0.86);
    if (!k) return;
    // it comes along its own axis
    const far = (1 - out(k, 4)) * 820, x = 900 + far * 0.887, y = 1640 - far * 0.462;
    layer(1.03, stage.lab); paint(); pen.globalAlpha = span(k, 0, 0.12);
    pen.drawImage(art.syringe, x, y);
    gleam(art.syringe, x, y, span(t, AT.lab + 0.6, AT.lab + 1.05), 0.7);
    const grows = span(t, AT.drip - 0.24, AT.drip);
    if (grows && t < AT.drip) { add(); shine('ice', NEEDLE.x, NEEDLE.y + 4 * grows, 26 * grows, 1); shine('violet', NEEDLE.x, NEEDLE.y, 80 * grows, 0.8); }
  }
  /** Where it lands on the glass: straight under the needle, wherever the two groups stand. */
  const needle = inGroup(stage.lab, NEEDLE), splash = { x: (needle.x - stage.floor.dx) / stage.floor.by, y: 2288 };
  function drop(t: number) {
    if (t < AT.drip || t > AT.land) return;
    const k = (t - AT.drip) / (AT.land - AT.drip), to = inGroup(stage.floor, splash).y, x = needle.x, y = mix(needle.y, to, k * k);
    layer(1); add(); pen.lineCap = 'round';
    neon(polyline([{ x, y: mix(needle.y, to, Math.max(0, k - 0.22) ** 2) }, { x, y }]), 'ice', 5, 0.8); shine('ice', x, y, 30, 1); shine('violet', x, y, 110, 0.7);
  }

  // ---- the weight: the chart and the scale
  const points = facts.line.map((p) => ({ x: mix(CHART.from, CHART.to, p.x), y: CHART.base - CHART.high * p.y })), line = smooth(points, 18);
  const drawn = (t: number) => inOut(span(t, AT.chart, AT.rise));
  function chart(t: number) {
    const shown = span(t, AT.drip - 0.3, AT.land), k = drawn(t);
    if (!shown) return;
    layer(1, stage.floor); add(); pen.lineCap = 'butt';
    const grid = new Path2D();
    for (let i = 1; i <= 6; i++) { const x = CHART.left + i * 95; grid.moveTo(x, CHART.base); grid.lineTo(x, mix(CHART.base, CHART.top + 70, out(span(shown, i * 0.06, 0.6 + i * 0.06)))); }
    for (let i = 1; i <= 4; i++) { const y = CHART.base - i * 88; grid.moveTo(CHART.left, y); grid.lineTo(mix(CHART.left, 700, out(span(shown, i * 0.08, 0.65 + i * 0.08))), y); }
    pen.strokeStyle = `rgb(${COLOUR.violet})`; pen.lineWidth = 1.6; pen.globalAlpha = 0.2 * shown; pen.stroke(grid);
    neon(polyline([{ x: CHART.left, y: mix(CHART.base, CHART.top, out(shown)) }, { x: CHART.left, y: CHART.base }, { x: mix(CHART.left, 742, out(shown)), y: CHART.base }]), 'violet', 2.6, 0.75 * shown);
    if (!k) return;
    const tip = along(line, k), part = [...line.slice(0, Math.max(1, Math.round(k * (line.length - 1)))), tip], trace = polyline(part);
    const across = pen.createLinearGradient(CHART.from, 0, CHART.to, 0), down = pen.createLinearGradient(0, CHART.top, 0, CHART.base);
    across.addColorStop(0, `rgb(${COLOUR.violet})`); across.addColorStop(0.55, `rgb(${COLOUR.cyan})`); across.addColorStop(1, `rgb(${COLOUR.pink})`);
    down.addColorStop(0, `rgba(${COLOUR.pink}, .5)`); down.addColorStop(0.5, `rgba(${COLOUR.violet}, .26)`); down.addColorStop(1, `rgba(${COLOUR.violet}, 0)`);
    pen.globalAlpha = 0.8; pen.fillStyle = down; pen.fill(polyline([{ x: CHART.from, y: CHART.base }, ...part, { x: tip.x, y: CHART.base }]));
    pen.strokeStyle = across; pen.lineJoin = 'round';
    for (const [w, a] of THICK) { pen.lineWidth = 5 * w; pen.globalAlpha = a; pen.stroke(trace); }
    for (const p of points) { const pop = span((k - (p.x - CHART.from) / (CHART.to - CHART.from)) * 6, 0, 1); if (pop) { shine('violet', p.x, p.y, 58 * over(pop, 2), 0.8); shine('ice', p.x, p.y, 23 * over(pop, 2.4), 1); } }
  }
  function scale(t: number) {
    const k = span(t, AT.lab + 0.34, AT.land - 0.12);
    if (!k) return;
    const on = span(t, AT.land + 0.04, AT.land + 0.18);
    layer(1, { ...stage.floor, dy: stage.floor.dy + (1 - out(k)) * 240 }); add(); shine('violet', 672, 2330, 420, 0.3 * k + 0.35 * flash(t, AT.land, 0.9), 0.55);
    // the drop shakes the floor around the scale too
    pen.lineCap = 'butt';
    for (const [late, power] of WAVES) {
      const u = (t - AT.land - late) / 1.15, r = mix(250, 1080, out(clamp(u), 2)), p = new Path2D();
      if (u <= 0 || u >= 1) continue;
      p.ellipse(672, 2322, r, r * 0.47, 0, 0, TURN); neon(p, late ? 'violet' : 'ice', mix(8, 1, u), power * span(u, 0, 0.12) * (1 - u) ** 1.5);
    }
    paint(); pen.globalAlpha = span(k, 0, 0.4); pen.drawImage(art.scale, SCALE.x, SCALE.y);
    gleam(art.scale, SCALE.x, SCALE.y, span(t, AT.name + 0.05, AT.name + 0.6), 0.45);
    if (t < AT.land) return;
    pen.save(); pen.beginPath(); GLASS.forEach(([x = 0, y = 0], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.closePath(); pen.clip(); add(); pen.lineCap = 'butt';
    for (const late of [0, 0.1, 0.22]) {
      const u = (t - AT.land - late) / 0.85, r = mix(10, 660, out(clamp(u), 2)), p = new Path2D();
      if (u <= 0 || u >= 1) continue;
      p.ellipse(splash.x, splash.y, r, r * 0.47, 0, 0, TURN); neon(p, late ? 'violet' : 'ice', mix(7, 1.5, u), (1 - u) * (late ? 0.7 : 1));
    }
    shine('ice', splash.x, splash.y, 150, flash(t, AT.land, 0.35), 0.5);
    pen.restore();
    add(); SCALE.pads.forEach(([x = 0, y = 0], i) => shine('violet', x, y, 92, 0.75 * flash(t, AT.land + 0.12 + i * 0.05, 0.9) + 0.14 * on, 0.5));
    // the figures lie on the glass, so they take its slant
    const text = ((facts.weight ?? 0) * out(span(t, AT.land + 0.06, AT.rise))).toFixed(1).replace('.', ',');
    pen.save(); pen.transform(0.936, 0.352, -0.878, 0.479, 716, 2232.5); pen.textAlign = 'center'; pen.textBaseline = 'alphabetic'; pen.font = '600 27px Geist, system-ui, sans-serif';
    pen.fillStyle = `rgb(${COLOUR.ice})`; pen.globalAlpha = on; pen.fillText(text, 45, -9); pen.globalAlpha = 0.5 * on; pen.fillText(text, 45, -9); pen.restore();
    shine('violet', 773, 2239, 90, 0.4 * on, 0.6);
  }

  // ---- the spark
  const lead = smooth([inGroup(stage.bowl, { x: 896, y: 1030 }), inGroup(stage.bowl, { x: 1130, y: 1060 }), ...[[1400, 1190], [1290, 1400], [1130, 1530], [994, 1740]].map(([x = 0, y = 0]) => inGroup(stage.lab, { x, y }))], 16);
  const named = (t: number, x: number): Spot => ({ x: (stage.width / 2 + x) * density, y: (nameAt(stage, t) - stage.name.size * 0.3) * density });
  interface Step { from: number; to: number; at: (k: number, t: number) => Spot }
  const STEPS: Step[] = [
    { from: AT.write, to: AT.fall, at: (k, t) => { const p = named(t, mix(-nameHalf - 16, nameHalf + 8, k)); return { x: p.x, y: p.y - Math.sin(k * Math.PI * 2.5) * 9 * density }; } },
    { from: AT.fall, to: AT.open, at: (k, t) => { const a = named(t, nameHalf + 8), c = onScreen(origin); return curve(a, { x: a.x + 46 * density, y: mix(a.y, c.y, 0.3) }, c, k ** 1.5); } },
    { from: AT.leave, to: AT.lab + 0.66, at: (k) => onScreen(along(lead, inOut(k) * 0.4 + k * 0.6)) },
    { from: AT.chart, to: AT.rise, at: (_, t) => onScreen(inGroup(stage.floor, along(line, drawn(t)))) },
    { from: AT.rise, to: AT.name, at: (k, t) => { const a = onScreen(inGroup(stage.floor, along(line, 1))), c = named(t, 0); return curve(a, { x: W * 1.02, y: mix(a.y, c.y, 0.45) }, c, k ** 1.35); } },
  ];
  function spark(t: number) {
    const step = STEPS.find((s) => t >= s.from && t < s.to);
    if (!step) return;
    flat(); add(); pen.lineCap = 'butt';
    const at = (time: number) => step.at(span(time, step.from, step.to), time), head = at(t);
    let before = head;
    for (let i = 1; i <= 18; i++) {
      const time = t - i * 0.011;
      if (time < step.from) break;
      const p = at(time), left = 1 - i / 19, piece = polyline([before, p]);
      for (const [w, a] of THICK) { pen.strokeStyle = `rgb(${COLOUR[w > 1 ? 'pink' : 'ice']})`; pen.lineWidth = 3.4 * density * w * left; pen.globalAlpha = a * left ** 1.4; pen.stroke(piece); }
      before = p;
    }
    shine('pink', head.x, head.y, 46 * density, 0.75); shine('ice', head.x, head.y, 15 * density, 1); shine('ice', head.x, head.y, 90 * density, 0.35, 0.07);
  }
  /** The light behind the name, and the flash where the spark falls. */
  function light(t: number) {
    flat(); add();
    const p = named(t, 0), born = flash(t, AT.open, 0.55), end = flash(t, AT.name, 0.7);
    shine('violet', p.x, p.y, nameHalf * 1.7 * density, 0.13 * written(t) * nameSeen(t) + 0.5 * end, 0.5); shine('ice', p.x, p.y, nameHalf * 2.4 * density, 0.85 * end, 0.12);
    if (!born) return;
    const f = onScreen(origin);
    shine('ice', f.x, f.y, 150 * density, born); shine('pink', f.x, f.y, W * 0.75, born * 0.7, 0.34); shine('ice', f.x, f.y, W * 0.9, born * 0.8, 0.03);
  }

  return {
    draw(t: number) {
      cam = cameraAt(stage, t);
      sky(t); starry(t, stars, 0.85);
      helix(t); molecules(t); vials(t); syringe(t);
      chart(t); scale(t); drop(t);
      dial(t); platform(t); orbits(t, false); bowl(t); orbits(t, true); macros(t);
      starry(t, dust, 0.16); light(t); spark(t);
      flat(); paint();
    },
  };
}

