/* Motion (2026-11-28, the user's "Premium Animation Guidelines", and "să incluzi multe animații" of 2026-12-23): calm,
   quick, and only when something happens. A photo opens like a level going down, a switch slides, a list closes the gap
   a dish leaves, a fold opens at the pace of the eye, a sheet follows the finger, dots run to their number once they
   are reached. Nothing loops and nothing pulses, and "reduce motion" stills all of it. */

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const OUT = 'cubic-bezier(.16, 1, .3, 1)';

// ---- haptics
// Android has navigator.vibrate. iOS Safari (18+) has no API, but toggling a native switch gives its own tick, so a
// hidden one is flipped.
let tick: HTMLLabelElement | null = null;
/** The hidden switch: flipping it must not be taken for the user ticking something. */
export const TICK = 'hx-switch';
export function haptic(kind: 'light' | 'success' = 'light') {
  try {
    if (typeof navigator.vibrate === 'function') { navigator.vibrate(kind === 'success' ? [10, 60, 16] : 8); return; }
    if (!tick) {
      const box = document.createElement('div');
      box.setAttribute('aria-hidden', 'true');
      box.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9px;top:-9px';
      box.innerHTML = `<input type="checkbox" switch id="${TICK}" tabindex="-1"><label for="${TICK}"></label>`;
      document.body.append(box);
      tick = box.querySelector('label');
    }
    tick?.click();
    if (kind === 'success') window.setTimeout(() => tick?.click(), 90);
  } catch { /* no haptics on this device */ }
}

// ---- what comes in when it is reached
/** Runs `play` once an element is on screen: at once for what is already there, on scroll for the rest. */
const waiting = new WeakMap<Element, (() => void)[]>();
let io: IntersectionObserver | null = null;
export function whenSeen(el: Element, play: () => void) {
  io ??= new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io?.unobserve(e.target); const plays = waiting.get(e.target) ?? []; waiting.delete(e.target); plays.forEach((play) => play()); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  waiting.set(el, [...(waiting.get(el) ?? []), play]);
  io.observe(el);
}

/** The blocks whose content draws itself: dots, bars, charts, rows (style.css and screens.css, under `.wait`). */
const BLOCKS = '.card, .list, .thread, .plate, .stats, .facts, .water, .tiles, .shots, .chart-box, .lc, .road, .four, .medals, .drs, .tline, .flow, .glasses, .takes, .notes, .hub, .pics, .mx, .told-p';
/** Blocks that set their own pieces down one by one: they do not also rise as a whole. */
const APART = '.hub, .pics, .told';
/** A screen has just been opened: its first blocks rise in order, and each block draws itself when it is reached. */
export function pageIn(main: HTMLElement | null) {
  if (!main || still()) return;
  const top = [...main.querySelectorAll<HTMLElement>(':scope > *:not(.hero, .hm, .bar), :scope > .pm > *')].filter((el) => !el.classList.contains('pm'));
  let n = 0;
  for (const el of top) {
    if (n > 7 || el.getBoundingClientRect().top > innerHeight) break;
    el.style.setProperty('--i', String(n++));
    if (!el.matches(APART)) el.classList.add('rise');
  }
  main.querySelectorAll<HTMLElement>(BLOCKS).forEach(drawIn);
  read = innerHeight;
}

let read = 0;
/** How far down the open screen has been read (called on scroll). */
export const readTo = () => { read = Math.max(read, scrollY + innerHeight); };
/** The screen was drawn again before its lower part was reached: what is still unread keeps its entrance, and what was
 *  not there before (`data-new`) gets one. Returns the test for the numbers and bars that keep theirs (app.ts afterRender). */
export function drawUnread(main: HTMLElement | null): (el: Element) => boolean {
  if (!main || still()) return () => false;
  const low = [...main.querySelectorAll<HTMLElement>(`${BLOCKS}, [data-count], [data-bar], [data-ring]`)].filter((el) => el.getBoundingClientRect().top + scrollY > read || el.closest('[data-new]') != null);
  for (const el of low) if (el.matches(BLOCKS)) drawIn(el);
  const kept = new Set<Element>(low);
  return (el) => kept.has(el);
}

/** What stays where it is while the content under it changes. */
const STAYS = '.hero, .hm, .seg, .dayrow, .fhead, .pager, .pm-sec';
/** Another view or another day on the same screen: what is under the choice comes in from its side. `anew`: these
 *  blocks have not been seen yet, so they also draw themselves. */
export function viewIn(main: HTMLElement | null, dir: number, anew: boolean) {
  if (!main || still()) return;
  let n = 0;
  for (const el of main.querySelectorAll<HTMLElement>(`:scope > *:not(${STAYS})`)) {
    if (el.getBoundingClientRect().top > innerHeight) break;
    el.animate([{ opacity: 0, transform: `translateX(${dir * 26}px)` }, { opacity: 1, transform: 'none' }], { duration: 360, delay: Math.min(n++, 5) * 35, easing: OUT, fill: 'backwards' });
  }
  if (anew) main.querySelectorAll<HTMLElement>(BLOCKS).forEach((el) => { if (!el.closest('.hero, .hm')) drawIn(el); });
}
/** A block that draws itself as soon as it is on the screen. */
function drawIn(el: HTMLElement) {
  el.classList.add('wait');
  whenSeen(el, () => el.classList.add('seen'));
}
/** Another range or another series in the same card: only the line is drawn again. `control` finds what was tapped. */
export function chartIn(main: HTMLElement | null, control: string) {
  if (still()) return;
  main?.querySelector(control)?.closest('.card, .measures')?.querySelectorAll<HTMLElement>('.lc').forEach(drawIn);
}

// ---- from one screen to the next
/** The level going down: the new photo is uncovered from the top, along a wave that calms as it reaches the bottom. */
function levelFrames(): Keyframe[] {
  const STEPS = 26, N = 28;
  return Array.from({ length: STEPS + 1 }, (_, s) => {
    const t = s / STEPS, e = 1 - Math.pow(1 - t, 2.4), y = -6 + e * 116, a = 5 * (1 - t) + 0.6;
    const edge = Array.from({ length: N + 1 }, (_, i) => { const x = 1 - i / N; return `${(x * 100).toFixed(1)}% ${(y + a * Math.sin(x * 7.5 + t * 9)).toFixed(2)}%`; });
    return { clipPath: `polygon(0% -10%, 100% -10%, ${edge.join(', ')})` };
  });
}

let turn = 0;
/** Changes the screen inside a view transition: the page goes the way the tab was, the photo opens over the old one.
 *  Without one (older phones, reduced motion) the screen simply opens. `tapped`: what was pressed; the picture in it
 *  grows into the photo of the screen it opens. `home`: on the way back, the picture that screen was opened from, asked
 *  for after the paint; the photo goes back into it. */
export function glide(paint: () => void, dir: number, tapped: HTMLElement | null = null, home: () => HTMLElement | null = () => null) {
  if (still() || typeof document.startViewTransition !== 'function' || document.visibilityState !== 'visible') { paint(); return; }
  const root = document.documentElement, mine = ++turn, tile = tapped?.querySelector<HTMLElement>('.bk-ph') ?? null;
  const round = tile ? getComputedStyle(tile).borderRadius : '0px';
  let nest: HTMLElement | null = null;
  root.dataset['way'] = tile ? 'in' : dir > 0 ? 'next' : dir < 0 ? 'prev' : 'in';
  // a photo already scrolled away has nothing to hand over: it would fly in from above
  const photo = () => document.querySelector<HTMLElement>('#app .ph, #app .liq');
  const away = (el: HTMLElement) => el.getBoundingClientRect().bottom < 80;
  const old = photo(), inView = !!old && !away(old);
  if (old && (tile || !inView)) old.style.viewTransitionName = 'none';
  if (tile) tile.style.viewTransitionName = 'photo';
  // the words of the top travel apart from the page: left in it, they would sit under the photo until the very end
  const head = () => document.querySelector<HTMLElement>('#app .hero, #app .hm');
  const was = head();
  if (was) was.style.viewTransitionName = 'head-old';
  let is: HTMLElement | null = null;
  const src = old?.querySelector('img')?.src ?? '';
  let same = false;
  const move = document.startViewTransition(async () => {
    paint();
    // only into the same picture, and only when it is on the screen
    const back = inView ? home() : null, box = back?.getBoundingClientRect();
    if (back && box && back.querySelector('img')?.src === src && box.top > -40 && box.bottom < innerHeight + 40) nest = back;
    const top = photo(), now = nest ?? top, img = now?.querySelector('img') ?? null;
    if (top && (nest || away(top))) top.style.viewTransitionName = 'none';
    if (nest) { nest.style.viewTransitionName = 'photo'; root.dataset['way'] = 'in'; }
    is = head();
    if (is) is.style.viewTransitionName = 'head-new';
    same = !!img && img.src === src;
    // the new photo gets a moment to decode: a dark box that fills in later would spoil the move
    if (img && !img.complete) await Promise.race([img.decode().catch(() => {}), new Promise((r) => { window.setTimeout(r, 160); })]);
  });
  move.ready.then(() => {
    if (mine !== turn || !photo()) return;
    if (nest) {
      root.animate([{ borderRadius: '0px' }, { borderRadius: getComputedStyle(nest).borderRadius }], { duration: 560, pseudoElement: '::view-transition-image-pair(photo)', easing: OUT });
      root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, pseudoElement: '::view-transition-new(photo)', easing: 'linear' });
    } else if (tile) {
      root.animate([{ borderRadius: round }, { borderRadius: '0px' }], { duration: 560, pseudoElement: '::view-transition-image-pair(photo)', easing: OUT });
      root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, pseudoElement: '::view-transition-new(photo)', easing: 'linear' });
    } else if (!same) root.animate(levelFrames(), { duration: 560, pseudoElement: '::view-transition-new(photo)', easing: 'linear' });
  }, () => { /* a second tap skips the first move */ });
  const done = () => { if (is) is.style.viewTransitionName = ''; if (nest) { nest.style.viewTransitionName = ''; unveil(nest.parentElement); } if (mine === turn) delete root.dataset['way']; };
  move.finished.then(done, done);
}
/** The words of a tile were under the photo that came back into it: they return as it lands. */
function unveil(tile: HTMLElement | null) {
  if (!tile?.matches('.pic, .bk-top')) return;
  const to = [{ opacity: 0 }, { opacity: 1 }], how = { duration: 260, easing: 'ease-out' };
  for (const el of tile.querySelectorAll('b, small')) el.animate(to, how);
  tile.animate(to, { ...how, pseudoElement: '::before' });
}

// ---- a list that closes the gap
const places = (root: HTMLElement) => {
  const at = new Map<string, number>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-key]')) {
    const host = el.parentElement?.closest<HTMLElement>('[data-key]');
    at.set(el.dataset['key'] ?? '', el.getBoundingClientRect().top - (host ? host.getBoundingClientRect().top : -scrollY));
  }
  return at;
};
/** Where the keyed blocks stand now; the function it returns, called after the redraw, moves them from there. */
export function keepPlaces(root: HTMLElement): () => void {
  if (still()) return () => {};
  const before = places(root);
  return () => {
    if (!before.size) return;
    const after = places(root);
    for (const el of root.querySelectorAll<HTMLElement>('[data-key]')) {
      const key = el.dataset['key'] ?? '', was = before.get(key), now = after.get(key) ?? 0;
      if (was == null) el.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 60, easing: OUT, fill: 'backwards' });
      else if (Math.abs(was - now) > 1 && Math.abs(was - now) < 1600) el.animate([{ transform: `translateY(${was - now}px)` }, { transform: 'none' }], { duration: 420, easing: OUT });
    }
  };
}

// ---- the switch
const thumbs = new Map<string, { x: number; w: number }>();
/** Every switch gets a thumb that slides from the choice it had to the one it has. */
export function slideThumbs(root: ParentNode, fresh: boolean) {
  turnKnobs(root, fresh);
  const seen = new Map<string, number>();
  root.querySelectorAll<HTMLElement>('.seg, .dayrow').forEach((seg) => {
    const on = seg.querySelector<HTMLElement>(':scope > .on');
    const first = seg.querySelector<HTMLElement>(':scope > button');
    if (!on || !first) return;
    const base = Object.keys(first.dataset).join() + (first.dataset['f'] ?? '') + (first.dataset['k'] ?? '');
    const nth = (seen.get(base) ?? 0) + 1;
    seen.set(base, nth);
    const key = `${base}:${nth}`, to = { x: on.offsetLeft, w: on.offsetWidth }, from = thumbs.get(key);
    thumbs.set(key, to);
    if (still() || fresh || !from || !to.w || (from.x === to.x && from.w === to.w)) return;
    const thumb = document.createElement('i');
    thumb.className = 'thumb';
    thumb.style.width = `${to.w}px`;
    seg.append(thumb);
    seg.classList.add('slid');
    // it stretches a little on the way, as something pushed does
    const mid = Math.max(from.w, to.w) * 1.12, dir = to.x > from.x ? 1 : -1;
    const slide = thumb.animate([
      { transform: `translateX(${from.x}px)`, width: `${from.w}px` },
      { transform: `translateX(${(from.x + to.x) / 2 - (dir > 0 ? 0 : mid - (from.w + to.w) / 2)}px)`, width: `${mid}px`, offset: 0.35 },
      { transform: `translateX(${to.x}px)`, width: `${to.w}px` },
    ], { duration: 380, easing: OUT });
    // the button's own background takes over, so a turned phone cannot leave the thumb behind
    slide.finished.then(() => { thumb.remove(); seg.classList.remove('slid'); }, () => {});
  });
}

// ---- on or off
const knobs = new Map<string, boolean>();
/** A redraw brings the switch already turned: its knob still travels there from where it was. */
function turnKnobs(root: ParentNode, fresh: boolean) {
  root.querySelectorAll<HTMLElement>('.switch').forEach((el) => {
    const box = el.querySelector<HTMLInputElement>(':scope > input'), pill = el.querySelector<HTMLElement>(':scope > i');
    // `data-v` is the value the next tap sets: it turns over with the switch, so it cannot name it
    const key = Object.entries((box ?? el).dataset).filter(([name]) => name !== 'v').flat().join() || (box?.id || box?.name || '');
    const on = box ? box.checked : el.getAttribute('aria-checked') === 'true', was = knobs.get(key);
    knobs.set(key, on);
    if (box) box.addEventListener('change', () => knobs.set(key, box.checked));
    if (still() || fresh || !pill || was == null || was === on) return;
    const css = getComputedStyle(pill), knob = getComputedStyle(pill, '::after');
    const dark = 'rgba(239, 237, 244, .13)', lit = '#7342b4';
    pill.animate([{ backgroundColor: was ? lit : dark }, { backgroundColor: css.backgroundColor }], { duration: 260, easing: 'ease-out' });
    pill.animate([{ translate: was ? '22px 0' : '0 0' }, { translate: knob.translate === 'none' ? '0 0' : knob.translate }], { duration: 420, easing: OUT, pseudoElement: '::after' });
  });
}

// ---- folds
/** Opens or closes a <details> at the pace of the eye instead of at once. */
export function fold(box: HTMLDetailsElement) {
  const head = box.querySelector('summary');
  if (!head || still()) { box.open = !box.open; return; }
  const from = box.offsetHeight, opening = !box.open || box.classList.contains('closing');
  box.getAnimations().forEach((a) => a.cancel());
  box.classList.toggle('closing', !opening);
  if (opening) box.open = true;
  const css = getComputedStyle(box);
  const extra = parseFloat(css.paddingTop) + parseFloat(css.paddingBottom) + box.offsetHeight - box.clientHeight;
  const to = opening ? box.offsetHeight : head.offsetHeight + extra;
  box.style.overflow = 'clip';
  const move = box.animate({ height: [`${from}px`, `${to}px`] }, { duration: opening ? 380 : 260, easing: OUT });
  move.onfinish = () => { box.style.overflow = ''; if (!opening) { box.open = false; box.classList.remove('closing'); } };
  move.oncancel = () => { box.style.overflow = ''; };
}

// ---- sheets
/** What was last pressed: a dish in it carries its plate over to the sheet it opens. */
let pressed: HTMLElement | null = null;
// the tests load this module in Node, where there is no page
if (typeof document !== 'undefined') document.addEventListener('pointerdown', (ev) => { pressed = ev.target instanceof Element ? ev.target.closest<HTMLElement>('button, .row, summary') : null; }, { capture: true, passive: true });

/** The sheet rises from the bottom; the plate that was tapped flies up into its place. */
export function sheetIn(panel: HTMLElement | null) {
  const from = pressed?.isConnected ? pressed.querySelector<SVGElement>('.fa')?.getBoundingClientRect() ?? null : null;
  pressed = null;
  if (!panel || still()) return;
  const plate = panel.querySelector<HTMLElement>('.fa.big');
  const to = plate?.getBoundingClientRect() ?? null;
  panel.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 440, easing: 'cubic-bezier(.2, 1, .3, 1)' });
  // its lines catch up with it, one a little after the other
  [...panel.children].filter((el) => !el.matches('.grab, .x, .fa')).slice(0, 9).forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 70 + i * 36, easing: OUT, fill: 'backwards' }));
  if (!plate || !from || !to || !from.width) return;
  const lift = panel.offsetHeight, dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
  // the panel itself is still on its way up, so its own journey is taken off the plate's
  plate.animate([{ transform: `translate(${dx}px, ${dy - lift}px) scale(${from.width / to.width})` }, { transform: 'none' }], { duration: 440, easing: 'cubic-bezier(.2, 1, .3, 1)' });
}

/** The sheet goes down after it has already left the page: what comes next never waits for it. */
export function sheetOut(sheet: HTMLElement) {
  const panel = sheet.querySelector<HTMLElement>('.sh');
  if (!panel || still()) return;
  const ghost = document.createElement('div');
  ghost.className = 'sheet-out';
  ghost.inert = true;
  const copy = panel.cloneNode(true);
  if (!(copy instanceof HTMLElement)) return;
  copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  ghost.append(copy);
  document.body.append(ghost);
  copy.scrollTop = panel.scrollTop;
  const at = panel.style.transform || 'none';
  copy.style.transform = '';
  copy.animate([{ transform: at }, { transform: 'translateY(100%)' }], { duration: 260, easing: 'cubic-bezier(.5, 0, .9, .6)', fill: 'forwards' }).finished.then(() => ghost.remove(), () => ghost.remove());
}

/** One sheet takes the place of another: the panel grows or shrinks to the new height, its words fade in. */
export function sheetSwap(panel: HTMLElement | null, height: number) {
  if (!panel || still() || !height) return;
  const to = panel.offsetHeight;
  if (Math.abs(to - height) > 2) panel.animate({ height: [`${height}px`, `${to}px`] }, { duration: 320, easing: OUT });
  for (const el of panel.children) if (!el.matches('.grab, .x')) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
}

/** Pulled down by its handle, or by its content once that is at the top, the sheet closes. */
export function dragSheet(sheet: HTMLElement, close: () => void) {
  let panel: HTMLElement | null = null, start = 0, last = 0, speed = 0, at = 0;
  sheet.addEventListener('pointerdown', (ev) => {
    const t = ev.target;
    if (!(t instanceof Element) || t.closest('input, select, textarea, [data-drag], .strip, .ruler')) return;
    const el = t.closest<HTMLElement>('.sh');
    if (!el || (el.scrollTop > 0 && !t.closest('.grab'))) return;
    panel = el; start = last = ev.clientY; at = ev.timeStamp; speed = 0;
  });
  sheet.addEventListener('pointermove', (ev) => {
    if (!panel) return;
    const y = Math.max(0, ev.clientY - start);
    speed = (ev.clientY - last) / Math.max(1, ev.timeStamp - at);
    last = ev.clientY; at = ev.timeStamp;
    if (y < 6) return;
    panel.style.transition = 'none';
    panel.style.transform = `translateY(${y}px)`;
    sheet.style.setProperty('--dim', String(Math.max(0, 1 - y / 460)));
  });
  const end = () => {
    if (!panel) return;
    const y = last - start, held = panel;
    panel = null;
    sheet.style.removeProperty('--dim');
    if (y > 110 || (y > 24 && speed > 0.6)) { close(); return; }
    held.style.transition = ''; held.style.transform = '';
    if (y > 6 && !still()) held.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 320, easing: OUT });
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
}

// ---- a finger across the page
/** What is pushed sideways itself, or needs the whole finger. */
const HOLDS = 'input, textarea, select, .shots, .strip, .medals, .ruler, .lc, .cmp, .bk-scroll, [data-drag], .ro-cal';
/** A sideways swipe turns to the neighbour of what is on screen: the day before or after, the next view of a report. The
 *  page follows the finger a little; let go early, or with nothing on that side, it comes back. */
export function swipeAcross(root: HTMLElement, o: { has: (dir: number) => boolean; go: (dir: number) => void }) {
  let id = -1, x0 = 0, y0 = 0, dx = 0, speed = 0, last = 0, at = 0, moving = false;
  let blocks: HTMLElement[] = [];
  const pull = (x: number) => { for (const el of blocks) { el.style.transform = x ? `translateX(${x.toFixed(1)}px)` : ''; el.style.opacity = x ? String(1 - Math.min(0.55, Math.abs(x) / 150)) : ''; } };
  const drop = () => { id = -1; moving = false; };
  root.addEventListener('pointerdown', (ev) => {
    if (id !== -1 && !moving) drop();
    const t = ev.target;
    // the edges belong to the phone's own way back
    if (ev.pointerType === 'mouse' || !ev.isPrimary || !(t instanceof Element) || t.closest(HOLDS) || ev.clientX < 24 || ev.clientX > innerWidth - 24) return;
    id = ev.pointerId; x0 = last = ev.clientX; y0 = ev.clientY; dx = speed = 0; at = ev.timeStamp; moving = false;
  }, { passive: true });
  root.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== id) return;
    dx = ev.clientX - x0;
    const dy = ev.clientY - y0;
    if (!moving) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { drop(); return; }
      if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      moving = true;
      const main = root.querySelector('main');
      blocks = still() || !main ? [] : [...main.querySelectorAll<HTMLElement>(`:scope > *:not(${STAYS})`)].filter((el) => { const b = el.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; });
    }
    speed = (ev.clientX - last) / Math.max(1, ev.timeStamp - at);
    last = ev.clientX; at = ev.timeStamp;
    const side = dx < 0 ? 1 : -1;
    pull(o.has(side) ? Math.max(-84, Math.min(84, dx * 0.5)) : dx * 0.1);
  }, { passive: true });
  const end = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    const side = dx < 0 ? 1 : -1, turned = moving && ev.type === 'pointerup' && (Math.abs(dx) > 64 || (Math.abs(dx) > 26 && speed * -side > 0.42)) && o.has(side), held = moving;
    drop();
    if (!held) return;
    if (turned) { haptic('light'); o.go(side); pull(0); return; }
    for (const el of blocks) el.animate([{ transform: el.style.transform || 'none', opacity: el.style.opacity || '1' }, { transform: 'none', opacity: 1 }], { duration: 320, easing: OUT });
    pull(0);
  };
  root.addEventListener('pointerup', end, { passive: true });
  root.addEventListener('pointercancel', end, { passive: true });
}

// ---- success
/** Saved, added, logged: these words get the drawn tick and the success haptic. */
const GOOD = /adăug|notat|salvat|e în planul|copiate|aplicat|noua țintă|zi curată|câștigat/i;
export function toastDone(el: HTMLElement, msg: string) {
  if (!GOOD.test(msg)) return;
  el.insertAdjacentHTML('afterbegin', '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><circle pathLength="1" cx="12" cy="12" r="10"/><path pathLength="1" d="m7.4 12.4 3.2 3.2 6-6.6"/></svg>');
  haptic('success');
}
