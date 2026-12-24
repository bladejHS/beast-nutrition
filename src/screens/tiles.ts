/* Water and weight, side by side on Acasă (2026-12-24). The water tile is itself the glass: a tap pours 250 ml in it and
   the level rises where the finger was. The weight tile carries the line of the last month; its end is where you are. */
import { ctx, dayLong, n1 } from '../app.ts';
import { addDays } from '../logic/review.ts';
import { chartRange, trendAlpha, trendChange, weightTrend, type TrendPoint } from '../logic/trend.ts';
import { waterTarget } from '../logic/wellness.ts';
import { waterOn } from './fuel.ts';
import { glassHtml } from './glass.ts';
import { ic } from './icons.ts';
import { latestKg } from './state.ts';

const DAYS = 30;
const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** The smoothed weight of the last month, 100 × 40 units; nothing to draw from fewer than three weigh-ins. One point for
 *  each few days and a soft curve through them: here the line shows the way, the numbers are in Rapoarte. */
function weightLine(points: TrendPoint[], d: string): string {
  const seen = points.filter((p) => dayGap(p.date, d) < DAYS);
  if (seen.length < 3) return '';
  const first = seen[0]?.date ?? d, span = Math.max(1, dayGap(first, d)), step = Math.max(1, Math.floor(seen.length / 7));
  const [lo, hi] = chartRange(seen.map((p) => p.trend), 1.5);
  const at = seen.filter((_, i) => (seen.length - 1 - i) % step === 0).map((p): [number, number] => [(dayGap(first, p.date) / span) * 100, 36 - ((p.trend - lo) / (hi - lo)) * 32]);
  const pt = (i: number): [number, number] => at[Math.max(0, Math.min(at.length - 1, i))] ?? [0, 20];
  const curve = at.slice(1).map(([x, y], i) => { const [ax, ay] = pt(i - 1), [bx, by] = pt(i), [cx, cy] = pt(i + 2); return `C${[bx + (x - ax) / 6, by + (y - ay) / 6, x - (cx - bx) / 6, y - (cy - by) / 6, x, y].map((v) => v.toFixed(2)).join(' ')}`; }).join('');
  const [sx, sy] = at[0] ?? [0, 20], [ex, ey] = at.at(-1) ?? [100, 20], line = `M${sx.toFixed(1)} ${sy.toFixed(1)}${curve}`;
  return `<span class="tl-g" aria-hidden="true"><svg viewBox="0 0 100 40" preserveAspectRatio="none"><defs><linearGradient id="tl-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#824bc9" stop-opacity=".42"/><stop offset="1" stop-color="#824bc9" stop-opacity="0"/></linearGradient></defs><path fill="url(#tl-a)" d="${line}V44H${sx.toFixed(1)}Z"/><path class="l" d="${line}"/></svg><i style="left:${ex.toFixed(1)}%;top:${(ey * 2.5).toFixed(1)}%"></i></span>`;
}

function waterTile(d: string): string {
  const w = waterOn(d), target = waterTarget(latestKg(), ctx.get().waterMlKg), live = d === ctx.today();
  const body = `${glassHtml('water', w / (target || 1), 'wa')}<span class="tl-h">Apă</span><b><span data-count="nk-w" data-fmt="1" data-to="${(w / 1000).toFixed(1)}">${n1(w / 1000)}</span><small> l</small></b><small class="tl-s">din ${n1(target / 1000)} l</small>`;
  return live
    ? `<button class="tl water-t" data-f="drink" data-v="250" aria-label="Apă: ${n1(w / 1000)} din ${n1(target / 1000)} litri. Atinge pentru încă 250 ml">${body}<em>${ic('plus')}250 ml</em></button>`
    : `<div class="tl water-t">${body}</div>`;
}

function weightTile(d: string): string {
  const s = ctx.get(), live = d === ctx.today();
  const past = Object.fromEntries(Object.entries(s.weights).filter(([day]) => day <= d));
  const points = weightTrend(past, trendAlpha(s.plan?.phase ?? 'maintain')), last = points.at(-1);
  const change = trendChange(points), when = last ? (last.date === d ? '' : last.date === addDays(d, -1) ? 'cu o zi înainte' : `pe ${dayLong(last.date).replace(/^\S+ /, '')}`) : '';
  const sub = !last ? 'Prima cântărire pornește linia.' : when ? (live ? `Ultima dată ${when === 'cu o zi înainte' ? 'ieri' : when}` : when) : change == null ? 'Tendința apare după o săptămână.' : Math.abs(change) < 0.05 ? 'la fel ca acum 7 zile' : `${change < 0 ? '−' : '+'}${n1(Math.abs(change))} kg în 7 zile`;
  const body = `<span class="tl-h">Greutate</span><b>${last ? n1(last.kg) : '–'}<small> kg</small></b><small class="tl-s">${sub}</small>${weightLine(points, d)}`;
  return live ? `<button class="tl" data-az="weigh" aria-label="Greutate: ${last ? `${n1(last.kg)} kg` : 'nicio cântărire'}. Atinge ca să te cântărești">${body}</button>` : `<div class="tl">${body}</div>`;
}

export const dayTiles = (d: string): string => `<section class="tiles">${waterTile(d)}${weightTile(d)}</section>`;
