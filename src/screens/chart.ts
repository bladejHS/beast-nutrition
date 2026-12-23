/* The line chart of the app (2026-12-23): one thin line drawn once, the days behind it as small dots, what to reach as a
   dashed line that carries its name, and a finger along it reads each day. The plot is stretched to the screen; its
   words are ordinary text on top, so nothing is squeezed. */
import { esc, n0, n1 } from '../app.ts';
import { chartRange } from '../logic/trend.ts';

export interface ChartPoint {
  /** A day, or a day with its hour ("2026-12-23T08:30"). */
  d: string;
  v: number;
  /** What was measured that day, when the line is a smoothed one. */
  raw?: number;
  /** A reading judged on its own: its dot wears the state's colour, and its words name it. */
  tone?: 'good' | 'warn' | 'bad';
  note?: string;
}

export interface ChartIn {
  key: string;
  /** What it shows, for a screen reader: "Greutatea". */
  name: string;
  unit: string;
  points: ChartPoint[];
  dec?: 0 | 1;
  /** The smallest range the axis may have, so a flat week does not look like a cliff. */
  span?: number;
  /** What to reach, by day; nothing before the day it was set. */
  ref?: { text: string; at: (d: string) => number | null };
  /** The range that counts as good. */
  band?: [number, number];
  /** Every point gets a dot (readings), instead of only the last one. */
  marks?: boolean;
}

interface Spot { x: number; y: number; value: string; when: string }
const spots = new Map<string, Spot[]>();
const time = (d: string) => Date.parse(d.length > 10 ? d : `${d}T12:00:00`);
const dateRo = (d: string) => new Date(time(d)).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }).replace('.', '');

/** Two to four round values inside the range. */
function ticks(lo: number, hi: number): number[] {
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => (hi - lo) / s <= 5) ?? 200;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 10) / 10);
  return out;
}

export function lineChart(o: ChartIn): string {
  const first = o.points[0], last = o.points.at(-1);
  if (!first || !last || o.points.length < 2) return '';
  const show = o.dec === 0 ? n0 : n1;
  const all = o.points.flatMap((p) => (p.raw == null ? [p.v] : [p.v, p.raw])).concat(o.band ?? []);
  const ref = o.points.flatMap((p) => { const v = o.ref?.at(p.d); return v == null ? [] : [{ d: p.d, v }]; });
  const refEnd = ref.length > 1 ? ref.at(-1) : undefined;
  if (refEnd) all.push(ref[0]?.v ?? refEnd.v, refEnd.v);
  let [lo, hi] = chartRange(all, o.span);
  const pad = (hi - lo) * 0.08;
  lo -= pad; hi += pad;
  const from = time(first.d), days = Math.max(1, time(last.d) - from);
  const x = (d: string) => ((time(d) - from) / days) * 100;
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * 100;
  const path = (list: { d: string; v: number }[]) => list.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(2)} ${y(p.v).toFixed(2)}`).join('');
  const line = path(o.points);
  spots.set(o.key, o.points.map((p) => ({
    x: x(p.d), y: y(p.v),
    value: `${show(p.v)} ${o.unit}`,
    when: `${dateRo(p.d)}${p.raw != null && Math.abs(p.raw - p.v) >= 0.05 ? `, cântărit ${show(p.raw)}` : ''}${p.note ? `, ${p.note}` : ''}`,
  })));
  // a label under a line that ends at the bottom needs the room the dates have
  const low = refEnd && y(refEnd.v) > y(last.v) && y(refEnd.v) > 84;
  return `<figure class="lc${low ? ' low' : ''}" role="img" aria-label="${esc(`${o.name}: de la ${show(first.v)} la ${show(last.v)} ${o.unit}, între ${dateRo(first.d)} și ${dateRo(last.d)}`)}">
    <div class="lc-p" data-lc="${esc(o.key)}">
      ${o.band ? `<i class="lc-band" style="top:${y(o.band[1]).toFixed(2)}%;bottom:${(100 - y(o.band[0])).toFixed(2)}%"></i>` : ''}
      ${ticks(lo, hi).map((v) => `<i class="lc-g" style="top:${y(v).toFixed(2)}%"><small>${v.toLocaleString('ro-RO')}</small></i>`).join('')}
      <div class="lc-d"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="lc-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5ece6" stop-opacity=".17"/><stop offset="1" stop-color="#f5ece6" stop-opacity="0"/></linearGradient></defs>
        <path class="lc-a" d="${line}L100 100L0 100Z"/>
        ${o.points.some((p) => p.raw != null) ? `<path class="lc-w" d="${o.points.filter((p) => p.raw != null).map((p) => `M${x(p.d).toFixed(2)} ${y(p.raw ?? p.v).toFixed(2)}h.001`).join('')}"/>` : ''}
        ${refEnd ? `<path class="lc-r" d="${path(ref)}"/>` : ''}
        <path class="lc-l" d="${line}"/></svg></div>
      ${o.marks ? o.points.map((p, i) => `<i class="lc-m${p.tone ? ` t-${p.tone}` : ''}" style="left:${x(p.d).toFixed(2)}%;top:${y(p.v).toFixed(2)}%;--k:${(i / o.points.length).toFixed(2)}"></i>`).join('') : `<i class="lc-e" style="top:${y(last.v).toFixed(2)}%"></i>`}
      ${o.ref && refEnd ? `<small class="lc-t${y(refEnd.v) > y(last.v) ? ' below' : ''}" style="top:${Math.max(6, Math.min(97, y(refEnd.v))).toFixed(2)}%">${esc(o.ref.text)} ${show(refEnd.v)}</small>` : ''}
      <i class="lc-x" aria-hidden="true"></i><i class="lc-o" aria-hidden="true"></i><p class="lc-tip" aria-hidden="true"></p>
    </div>
    <figcaption><small>${dateRo(first.d)}</small><small>${dateRo(last.d)}</small></figcaption></figure>`;
}

// ---- reading it with the finger
let held: HTMLElement | null = null, open: HTMLElement | null = null, off = 0;
function read(box: HTMLElement, clientX: number) {
  const list = spots.get(box.dataset['lc'] ?? '') ?? [];
  const r = box.getBoundingClientRect(), at = ((clientX - r.left) / r.width) * 100;
  const near = list.reduce<Spot | null>((best, s) => (!best || Math.abs(s.x - at) < Math.abs(best.x - at) ? s : best), null);
  const tip = box.querySelector<HTMLElement>('.lc-tip');
  if (!near || !tip) return;
  clearTimeout(off);
  open = box;
  box.classList.add('reading');
  box.style.setProperty('--x', `${near.x}%`);
  box.style.setProperty('--y', `${near.y}%`);
  tip.innerHTML = `<b>${esc(near.value)}</b><small>${esc(near.when)}</small>`;
  // the words stay inside the plot near its edges
  const half = tip.offsetWidth / 2, x = (near.x / 100) * r.width;
  tip.style.left = `${Math.max(half, Math.min(r.width - half, x))}px`;
}
const plotOf = (ev: PointerEvent) => (ev.target instanceof Element ? ev.target.closest<HTMLElement>('.lc-p') : null);
const leave = (wait: number) => { clearTimeout(off); const box = open; off = window.setTimeout(() => { box?.classList.remove('reading'); if (open === box) open = null; }, wait); };
document.addEventListener('pointerdown', (ev) => { held = plotOf(ev); if (held) read(held, ev.clientX); }, { passive: true });
document.addEventListener('pointermove', (ev) => {
  const box = held ?? (ev.pointerType === 'mouse' ? plotOf(ev) : null);
  if (box?.isConnected) read(box, ev.clientX);
  else if (open && !held) leave(0);
}, { passive: true });
document.addEventListener('pointerup', () => { if (held) leave(1400); held = null; });
document.addEventListener('pointercancel', () => { if (held) leave(200); held = null; });
