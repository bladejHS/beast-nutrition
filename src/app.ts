/* What the screens share: state access, number formats, and the one motion applied after each render. */
import type { State } from './logic/store.ts';
import { whenSeen } from './screens/motion.ts';

export type Tab = 'azi' | 'mese' | 'cicl' | 'cook' | 'fuel' | 'corp' | 'plan' | 'post' | 'glp1' | 'pept' | 'cjc' | 'chal' | 'supl' | 'rxv' | 'carte';

export const ctx = {
  get: (): State => { throw new Error('not ready'); },
  commit: () => {},
  /** With an action, the toast stays longer and offers it: by default, to take back what was just done. */
  toast: (_: string, _undo?: () => void, _label?: string) => {},
  render: () => {},
  open: (_: string, _label?: string) => {},
  close: () => {},
  today: () => '',
  go: (_: Tab) => {},
  /** True on the first render after a tab or day change: the screen plays its entrance once, never on a redraw. */
  fresh: true,
};

export const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const n0 = (v: number) => Math.round(v).toLocaleString('ro-RO');
export const n1 = (v: number) => v.toLocaleString('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Value and unit never split across lines. */
export const nb = (v: string | number, unit: string) => `${v}&nbsp;${unit}`;
export { de, signed } from './logic/words.ts';
/** A number put in a field that is read back: without the mark between thousands, which reads as a decimal point. */
export const inField = (v: number, digits = 2) => String(Math.round(v * 10 ** digits) / 10 ** digits).replace('.', ',');
/** Reads what a person typed: Romanian phones offer a comma, other keyboards a dot; with both, the last one is the
 *  decimal mark. NaN when it is not a number. */
export const parseNum = (v: unknown) => {
  const t = String(v ?? '').replace(/\s/g, '');
  const whole = t.includes('.') && t.includes(',') ? t.replaceAll(t.lastIndexOf(',') > t.lastIndexOf('.') ? '.' : ',', '') : t;
  return whole === '' ? NaN : Number(whole.replace(',', '.'));
};
/** The same for calories, grams, millilitres and steps, where „1.200” is twelve hundred and never one and a fifth. */
export const parseAmount = (v: unknown) => {
  const t = String(v ?? '').replace(/\s/g, '');
  return parseNum(/^[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replaceAll('.', '') : t);
};
export const dayShort = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'short' }).replace('.', '');
export const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const nowTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const hm = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
export const dayLong = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });

const bars = new Map<string, number>();
const counts = new Map<string, number>();

/** A number that runs from its last value to the new one (data-count, data-to; data-fmt="1" keeps one decimal). Seen for
 *  the first time it starts at 0, or at `data-from`: kilograms and centimetres come from where the user began. */
function countUp(el: HTMLElement, fresh: boolean, calm: boolean) {
  const key = el.dataset['count'] ?? '', to = Number(el.dataset['to']), dec = el.dataset['fmt'] === '1';
  const from = fresh ? Number(el.dataset['from'] ?? 0) : counts.get(key) ?? to;
  counts.set(key, to);
  const show = (v: number) => { el.textContent = dec ? n1(v) : n0(v); };
  if (calm || from === to) { show(to); return; }
  const run = () => {
    const t0 = performance.now(), dur = 700;
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, now - t0) / dur), e = 1 - (1 - k) ** 3;
      show(from + (to - from) * e);
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  show(from);
  if (fresh) whenSeen(el, run); else run();
}

/** How a bar grows (`data-axis`): along its length when it says nothing, upwards, or from its centre. */
const AXIS: Record<string, string> = { y: 'scaleY', xy: 'scale' };

/** Bars, levels and rings move from their last value, so logging food shows what changed. `first`: what is seen for the
 *  first time starts empty and fills once it is on the screen. A piece that has just been added says where it starts
 *  (`data-from`); without it, a key never seen before stands at its value. */
export function afterRender(root: HTMLElement, first: boolean | ((el: Element) => boolean) = ctx.fresh) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isNew = typeof first === 'function' ? first : () => first;
  root.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => countUp(el, isNew(el), calm));
  const moves: { el: HTMLElement | SVGElement; later: boolean; play: () => void }[] = [];
  const from = (el: HTMLElement | SVGElement, key: string, to: number) => { const was = isNew(el) ? 0 : bars.get(key) ?? Number(el.dataset['from'] ?? to); bars.set(key, to); return calm ? to : was; };
  // the first value is put in place without a transition, also when it is the last one: the page may have been measured
  // with the bar still full, and it would run down from there at every redraw
  const start = (el: HTMLElement | SVGElement, was: number, to: number, put: (v: number) => void) => {
    el.style.transition = 'none';
    put(was);
    moves.push({ el, later: was !== to && isNew(el), play: () => { el.style.transition = ''; put(to); } });
  };
  // rings and drawn lines: a shape with pathLength 100 (data-ring, data-to 0–1)
  root.querySelectorAll<SVGElement>('[data-ring]').forEach((el) => {
    const to = Number(el.dataset['to']);
    start(el, from(el, `ring:${el.dataset['ring'] ?? ''}`, to), to, (v) => { el.style.strokeDashoffset = (100 - v * 100).toFixed(2); });
  });
  root.querySelectorAll<HTMLElement>('[data-bar]').forEach((el) => {
    const to = Number(el.dataset['to']), scale = AXIS[el.dataset['axis'] ?? ''] ?? 'scaleX';
    start(el, from(el, el.dataset['bar'] ?? '', to), to, (v) => { el.style.transform = `${scale}(${v})`; });
  });
  if (!moves.length) return;
  void root.offsetWidth;
  for (const { el, later, play } of moves) if (later) whenSeen(el.parentElement ?? el, play); else play();
}
