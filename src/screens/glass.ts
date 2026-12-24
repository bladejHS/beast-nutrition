/* The liquid (2026-12-23): on Acasă the calories left are a level that goes down as you eat. It swings once when the
   screen opens or when something is logged, the way a glass does when it is set down, and then it stands still. With
   "Lichidul urmează telefonul" on (Setări) it stays level while the phone leans. A finger on it sends out one ring, and
   what floats on it (`data-ride`) moves with it. */
import { still, whenSeen } from './motion.ts';

interface Pool {
  /** The level asked for; `to` is where the surface rests for it, clear of the text. */
  level: number;
  /** Where the surface is now, how fast it moves and where it settles: 0 empty, 1 full. */
  at: number; speed: number; to: number;
  /** Height of the swing in px when it began, and the seconds since. */
  swing: number; t: number;
  lean: number;
  /** Fingers on the water: where across it (0–1) and the seconds since. */
  rings: { x: number; t: number }[];
  /** Further down the page and not reached yet: it is poured when it is. */
  held: boolean;
}
const pools = new Map<string, Pool>();
let leanTo = 0, frame = 0, last = 0;

const STEPS = 44;
/** The full level stops under the bar, the empty one leaves a trace: there is always a glass to look at. */
const LOW = 0.02, HIGH = 0.86;
/** On Acasă the level moves only inside `data-sea`, an empty stretch of the page: this much stays free over it for the
 *  sun and under it for the hours. */
const SUN_ROOM = 50, HOUR_ROOM = 40;
const RING = { life: 2, speed: 190 };

interface Scene { behind?: string; over?: string }
/** `behind` is drawn before the liquid and `over` on it; the liquid's four colours, top to bottom, are --s0 … --s3. */
export const glassHtml = (key: string, level: number, cls = '', scene: Scene = {}): string => `<div class="liq ${cls}" data-liq="${key}" data-level="${Math.max(0, Math.min(1, level)).toFixed(4)}" aria-hidden="true">${scene.behind ?? ''}<svg preserveAspectRatio="none">
  <defs><linearGradient id="lq-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--s0,#6e41ab)"/><stop offset=".3" style="stop-color:var(--s1,#4f307b)"/><stop offset=".68" style="stop-color:var(--s2,#221635)"/><stop offset="1" style="stop-color:var(--s3,#120a1c)"/></linearGradient></defs>
  <path class="lq-b"/><path class="lq-f" fill="url(#lq-${key})"/><path class="lq-r" fill="none"/></svg>${scene.over ?? ''}</div>`;

/** Height of the surface over its level at x (0–1), in px, on a surface `w` px wide. The two waves are the two slowest
 *  a glass has; a small glass has smaller ones. */
function wave(p: Pool, x: number, shift: number, w: number): number {
  const size = Math.min(1, 0.3 + (w / 390) * 0.7), a = p.swing * size * Math.exp(-2.5 * p.t);
  const ring = p.rings.reduce((sum, r) => {
    const far = Math.abs(x - r.x) * w - r.t * RING.speed;
    return sum - 9 * size * Math.exp(-2.4 * r.t) * Math.exp(-((far / 30) ** 2)) * Math.cos(far / 11);
  }, 0);
  return a * Math.cos(Math.PI * x + shift) * Math.cos(7.2 * p.t + shift)
    + a * 0.42 * Math.cos(2 * Math.PI * x + shift * 2) * Math.cos(10.8 * p.t)
    + 2.2 * size * Math.sin(5.1 * x + 0.8 + shift * 3)
    + p.lean * Math.min(1, w / 390) * (x - 0.5) * 2
    + ring;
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
  const sea = box.querySelector<HTMLElement>('[data-sea]');
  if (sea) {
    const y = topIn(sea, box) + SUN_ROOM + (1 - level) * Math.max(0, sea.offsetHeight - SUN_ROOM - HOUR_ROOM);
    el.dataset['y'] = y.toFixed(1);
    el.style.setProperty('--hz', `${y.toFixed(0)}px`);
    return (1 - y / h - LOW) / (HIGH - LOW);
  }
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
  const edge = (shift: number, up: number) => Array.from({ length: STEPS + 1 }, (_, i) => `${((i / STEPS) * w).toFixed(1)} ${(y - up - wave(p, i / STEPS, shift, w)).toFixed(2)}`).join('L');
  const front = edge(0, 0);
  svg.querySelector('.lq-b')?.setAttribute('d', `M${edge(0.55, 6)}L${w} ${h}L0 ${h}Z`);
  svg.querySelector('.lq-f')?.setAttribute('d', `M${front}L${w} ${h}L0 ${h}Z`);
  svg.querySelector('.lq-r')?.setAttribute('d', `M${front}`);
  // what floats, by its place across the page; `data-calm` keeps to the level and leaves the waves to the others
  const box = el.parentElement, width = box?.clientWidth ?? w, side = (w - width) / 2;
  box?.querySelectorAll<HTMLElement>('[data-ride]').forEach((f) => {
    const x = Number(f.dataset['ride']) * width, up = f.dataset['calm'] == null ? wave(p, (x + side) / w, 0, w) : 0;
    f.style.transform = `translate(${(el.contains(f) ? x + side : x).toFixed(1)}px, ${(y - up).toFixed(2)}px)`;
  });
}

const calm = (p: Pool) => Math.abs(p.to - p.at) < 0.0004 && Math.abs(p.speed) < 0.001 && p.swing * Math.exp(-2.5 * p.t) < 0.15 && Math.abs(leanTo - p.lean) < 0.15 && !p.rings.length;

function tick(now: number) {
  const dt = Math.min(0.034, (now - last) / 1000 || 0.016);
  last = now;
  let moving = false;
  document.querySelectorAll<HTMLElement>('[data-liq]').forEach((el) => {
    const p = pools.get(el.dataset['liq'] ?? '');
    if (!p || p.held) return;
    p.t += dt;
    p.speed += ((p.to - p.at) * 46 - p.speed * 11.5) * dt;
    p.at += p.speed * dt;
    p.lean += (leanTo - p.lean) * Math.min(1, dt * 7);
    p.rings = p.rings.filter((r) => { r.t += dt; return r.t < RING.life; });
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
    if (still()) { const p = { level, at: to, speed: 0, to, swing: 0, t: 0, lean: 0, rings: [], held: false }; pools.set(key, p); paint(el, p); return; }
    const p = had ?? { level, at: Math.max(0, to - 0.12), speed: 0, to, swing: 0, t: 0, lean: 0, rings: [], held: false };
    // a new page every time, so nothing is ever listening twice
    (el.parentElement?.querySelector('[data-sea]') ?? el.closest('button'))?.addEventListener('pointerdown', (ev) => {
      if (!(ev instanceof PointerEvent)) return;
      const box = el.getBoundingClientRect();
      touch(key, (ev.clientX - box.left) / (box.width || 1));
    }, { passive: true });
    const change = Math.abs(level - p.level);
    p.level = level;
    p.to = to;
    p.held = (!had || fresh || p.held) && el.getBoundingClientRect().top > innerHeight;
    if (p.held) { p.at = 0; p.speed = 0; whenSeen(el, () => { p.held = false; p.swing = 14; p.t = 0; start(); }); }
    else if (!had || fresh || change > 0.001) { p.swing = Math.min(20, 9 + change * 70); p.t = 0; if (fresh && had) p.speed = 0.35; }
    pools.set(key, p);
    paint(el, p);
    start();
  });
}

/** A finger on the water: one ring goes out from it. */
function touch(key: string, x: number) {
  const p = pools.get(key);
  if (!p || still()) return;
  p.rings = [...p.rings.slice(-2), { x, t: 0 }];
  start();
}

/** The opening hands its own liquid over: Acasă starts at the height the splash left it. */
export function glassFrom(key: string, at: number) {
  pools.set(key, { level: at, at, speed: 0, to: at, swing: 0, t: 0, lean: 0, rings: [], held: false });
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
    if (!frame && !p.held) p.at = p.to;
    paint(el, p);
  });
}
addEventListener('resize', settle);
document.fonts.addEventListener('loadingdone', settle);
