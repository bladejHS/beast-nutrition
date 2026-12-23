/* The liquid (2026-12-23): on Acasă the calories left are a level that goes down as you eat. It swings once when the
   screen opens or when something is logged, the way a glass does when it is set down, and then it stands still. With
   "Lichidul urmează telefonul" on (Setări) it stays level while the phone leans. */
import { still } from './motion.ts';

interface Pool {
  /** The level asked for; `to` is where the surface rests for it, clear of the text. */
  level: number;
  /** Where the surface is now, how fast it moves and where it settles: 0 empty, 1 full. */
  at: number; speed: number; to: number;
  /** Height of the swing in px when it began, and the seconds since. */
  swing: number; t: number;
  lean: number;
}
const pools = new Map<string, Pool>();
let leanTo = 0, frame = 0, last = 0;

const STEPS = 44;
/** The full level stops under the bar, the empty one leaves a trace: there is always a glass to look at. */
const LOW = 0.02, HIGH = 0.86;

export const glassHtml = (key: string, level: number, cls = ''): string => `<div class="liq ${cls}" data-liq="${key}" data-level="${Math.max(0, Math.min(1, level)).toFixed(4)}" aria-hidden="true"><svg preserveAspectRatio="none">
  <defs><linearGradient id="lq-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a2340"/><stop offset=".3" stop-color="#6d1931"/><stop offset=".68" stop-color="#33101c"/><stop offset="1" stop-color="#15080c"/></linearGradient></defs>
  <path class="lq-b"/><path class="lq-f" fill="url(#lq-${key})"/><path class="lq-r" fill="none"/></svg></div>`;

/** Height of the surface over its level at x (0–1), in px. The two waves are the two slowest a glass has. */
function wave(p: Pool, x: number, shift: number): number {
  const a = p.swing * Math.exp(-2.5 * p.t);
  return a * Math.cos(Math.PI * x + shift) * Math.cos(7.2 * p.t + shift)
    + a * 0.42 * Math.cos(2 * Math.PI * x + shift * 2) * Math.cos(10.8 * p.t)
    + 2.2 * Math.sin(5.1 * x + 0.8 + shift * 3)
    + p.lean * (x - 0.5) * 2;
}

const heightOf = (level: number, h: number) => h * (1 - (LOW + level * (HIGH - LOW)));

/** Where `el` stands inside `box`, by its layout: an entrance still on its way does not count. */
function topIn(el: HTMLElement, box: HTMLElement): number {
  let y = 0;
  for (let at: Element | null = el; at instanceof HTMLElement && at !== box; at = at.offsetParent) y += at.offsetTop;
  return y;
}

/** The surface never strikes through a line of small text (`data-dry`): it rests in the space next to it. */
function rest(el: HTMLElement): number {
  const level = Number(el.dataset['level']), box = el.parentElement, h = el.clientHeight;
  if (!box || !h) return level;
  const dry: { from: number; to: number }[] = [];
  for (const x of [...box.querySelectorAll<HTMLElement>('[data-dry]')].map((e) => { const top = topIn(e, box); return { from: top - 3, to: top + e.offsetHeight + 12 }; }).sort((a, b) => a.from - b.from)) {
    const before = dry.at(-1);
    if (before && x.from < before.to + 6) before.to = Math.max(before.to, x.to); else dry.push(x);
  }
  let y = heightOf(level, h);
  const hit = dry.find((x) => y > x.from && y < x.to);
  if (hit) {
    // nothing to see above the top row, nor under the lower edge
    const up = hit.from > h * 0.2, down = hit.to < h - 5;
    if (up || down) y = up && (!down || y - hit.from < hit.to - y) ? hit.from : hit.to;
  }
  el.dataset['y'] = y.toFixed(1);
  return (1 - y / h - LOW) / (HIGH - LOW);
}

function paint(el: HTMLElement, p: Pool) {
  const svg = el.querySelector('svg');
  const w = el.clientWidth, h = el.clientHeight;
  if (!svg || !w || !h) return;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const y = heightOf(p.at, h);
  const edge = (shift: number, up: number) => Array.from({ length: STEPS + 1 }, (_, i) => `${((i / STEPS) * w).toFixed(1)} ${(y - up - wave(p, i / STEPS, shift)).toFixed(2)}`).join('L');
  const front = edge(0, 0);
  svg.querySelector('.lq-b')?.setAttribute('d', `M${edge(0.55, 6)}L${w} ${h}L0 ${h}Z`);
  svg.querySelector('.lq-f')?.setAttribute('d', `M${front}L${w} ${h}L0 ${h}Z`);
  svg.querySelector('.lq-r')?.setAttribute('d', `M${front}`);
}

const calm = (p: Pool) => Math.abs(p.to - p.at) < 0.0004 && Math.abs(p.speed) < 0.001 && p.swing * Math.exp(-2.5 * p.t) < 0.15 && Math.abs(leanTo - p.lean) < 0.15;

function tick(now: number) {
  const dt = Math.min(0.034, (now - last) / 1000 || 0.016);
  last = now;
  let moving = false;
  document.querySelectorAll<HTMLElement>('[data-liq]').forEach((el) => {
    const p = pools.get(el.dataset['liq'] ?? '');
    if (!p) return;
    p.t += dt;
    p.speed += ((p.to - p.at) * 46 - p.speed * 11.5) * dt;
    p.at += p.speed * dt;
    p.lean += (leanTo - p.lean) * Math.min(1, dt * 7);
    if (calm(p)) { p.at = p.to; p.speed = 0; p.swing = 0; p.lean = leanTo; } else moving = true;
    paint(el, p);
  });
  frame = moving ? requestAnimationFrame(tick) : 0;
}
function start() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

/** After a render: the liquid goes on from where it was. `fresh`: the screen has just been opened. */
export function glassBind(root: ParentNode, fresh: boolean) {
  root.querySelectorAll<HTMLElement>('[data-liq]').forEach((el) => {
    const key = el.dataset['liq'] ?? '', level = Number(el.dataset['level']), to = rest(el);
    const had = pools.get(key);
    if (still()) { const p = { level, at: to, speed: 0, to, swing: 0, t: 0, lean: 0 }; pools.set(key, p); paint(el, p); return; }
    const p = had ?? { level, at: Math.max(0, to - 0.12), speed: 0, to, swing: 0, t: 0, lean: 0 };
    const change = Math.abs(level - p.level);
    if (!had || fresh || change > 0.001) { p.swing = Math.min(20, 9 + change * 70); p.t = 0; if (fresh && had) p.speed = 0.35; }
    p.level = level;
    p.to = to;
    pools.set(key, p);
    paint(el, p);
    start();
  });
}

/** The opening hands its own liquid over: Acasă starts at the height the splash left it. */
export function glassFrom(key: string, at: number) {
  pools.set(key, { level: at, at, speed: 0, to: at, swing: 0, t: 0, lean: 0 });
}

/** The phone leans: `gamma` in degrees, null when the option is off. */
export function glassLean(gamma: number | null) {
  leanTo = gamma == null ? 0 : Math.max(-26, Math.min(26, -Math.tan((Math.max(-50, Math.min(50, gamma)) * Math.PI) / 180) * 34));
  if (!still() && document.querySelector('[data-liq]')) start();
}

/** The phone is turned or the letters arrive: the text has moved, so the surface finds its place again, without a swing. */
function settle() {
  document.querySelectorAll<HTMLElement>('[data-liq]').forEach((el) => {
    const p = pools.get(el.dataset['liq'] ?? '');
    if (!p) return;
    p.to = rest(el);
    if (!frame) p.at = p.to;
    paint(el, p);
  });
}
addEventListener('resize', settle);
document.fonts.addEventListener('loadingdone', settle);
