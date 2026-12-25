/* The circumference chart (weekly or monthly, with its record) and the achievements on Rapoarte: the last weeks day by
   day, the ones on target lit, and the personal records. Everything is read from what the user wrote down; a record is
   called new only in its first 7 days. */
import { ctx, n1, signed } from '../app.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { dayFuel } from './state.ts';
import { dish, shortDate } from './parts.ts';
import { bestStreak, logStreak } from './streak.ts';
import { isPerfect } from './show.ts';
import { lineChart } from './chart.ts';

type Part = 'waist' | 'hips' | 'chest' | 'arm' | 'thigh';
const PARTS: { key: Part; label: string; low: boolean }[] = [
  { key: 'waist', label: 'Talie', low: true }, { key: 'hips', label: 'Șolduri', low: true }, { key: 'thigh', label: 'Coapsă', low: true },
  { key: 'chest', label: 'Piept', low: false }, { key: 'arm', label: 'Braț', low: false },
];

let part: Part = 'waist';
let per: 'w' | 'm' = 'w';

/** One value per date: the measurements, plus the waist and the hips written in the weekly check-ins. */
function series(p: Part): [string, number][] {
  const s = ctx.get();
  const by = new Map<string, number>();
  if (p === 'waist' || p === 'hips') {
    // the hips written among the measurements are copied in the check-in of that week (body.ts): one point, not two
    const own = new Set(s.measures.filter((m) => m[p]).map((m) => mondayOf(addDays(m.date, -3))));
    for (const [week, c] of Object.entries(s.checkins)) { const v = c[p]; if (v && !own.has(week)) by.set(week, v); }
  }
  for (const m of s.measures) { const v = m[p]; if (v) by.set(m.date, v); }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
/** Weekly: the last value of each week; monthly: the mean of each month. */
function grouped(pts: [string, number][]): { d: string; v: number }[] {
  const g = new Map<string, number[]>();
  for (const [d, v] of pts) { const k = per === 'w' ? mondayOf(d) : d.slice(0, 7); g.set(k, [...(g.get(k) ?? []), v]); }
  return [...g.entries()].map(([k, vs]) => ({ d: per === 'w' ? k : `${k}-01`, v: per === 'w' ? vs.at(-1) ?? 0 : vs.reduce((a, b) => a + b, 0) / vs.length }));
}

export function measureChart() {
  const raw = series(part);
  const pts = grouped(raw).slice(-12);
  const cur = PARTS.find((x) => x.key === part), low = cur?.low ?? true;
  const first = raw[0], last = raw.at(-1);
  const tabs = `<div class="seg">${PARTS.map((x) => `<button data-mz="${x.key}" class="${part === x.key ? 'on' : ''}" aria-pressed="${part === x.key}">${x.label}</button>`).join('')}</div>`;
  if (!first || !last || pts.length < 2) return `${tabs}<p class="hint">${raw.length ? 'Graficul apare de la a doua măsurătoare.' : 'Nicio măsurătoare încă. O notezi mai jos, iar talia și șoldurile și din check-in.'}</p>`;
  const vals = raw.map((r) => r[1]), best = low ? Math.min(...vals) : Math.max(...vals);
  const record = last[1] === best && raw.length > 1 && vals.filter((v) => v === best).length === 1;
  const diff = last[1] - first[1];
  return `${tabs}
    <p class="big"><b data-count="mz-${part}" data-fmt="1" data-from="${first[1].toFixed(1)}" data-to="${last[1].toFixed(1)}">${n1(last[1])}</b>cm</p>
    <p class="hint">${signed(diff)} cm din ${shortDate(first[0])}.${record ? ` ${low ? 'Cea mai mică' : 'Cea mai mare'} valoare de până acum${last[0] >= addDays(ctx.today(), -7) ? ', nouă' : ''}.` : ''}</p>
    ${lineChart({ key: `mz-${part}`, name: cur?.label ?? '', unit: 'cm', points: pts.map((p) => ({ ...p, ...(p.v === best ? { note: 'record' } : {}) })), marks: true, span: 2 })}
    <div class="seg"><button data-mzp="w" class="${per === 'w' ? 'on' : ''}" aria-pressed="${per === 'w'}">Pe săptămână</button><button data-mzp="m" class="${per === 'm' ? 'on' : ''}" aria-pressed="${per === 'm'}">Pe lună</button></div>`;
}

export function measureAction(el: HTMLElement): boolean {
  const d = el.dataset, next = PARTS.find((x) => x.key === d['mz']);
  if (next) { part = next.key; ctx.render(); return true; }
  if (d['mzp']) { per = d['mzp'] === 'm' ? 'm' : 'w'; ctx.render(); return true; }
  return false;
}

/* ---- achievements ---- */
const onTarget = (d: string) => { if (ctx.get().track === 'none') return isPerfect(d); const sum = totals(dayMeals(ctx.get(), d)), t = dayFuel(d); return sum.kcal > 0 && Math.abs(sum.kcal - t.kcal) <= t.kcal * 0.1 && sum.p >= t.p * 0.9; };
/** Monday to Sunday: on target, not, or still ahead. */
const weekDays = (mon: string) => Array.from({ length: 7 }, (_, i) => { const d = addDays(mon, i); return onTarget(d) ? 'hit' : d >= ctx.today() ? 'to' : ''; });

export function winsCard() {
  const s = ctx.get();
  const today = ctx.today();
  const mon = mondayOf(today);
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(mon, (i - 5) * 7)).map((w) => { const days = weekDays(w); return { w, days, n: days.filter((x) => x === 'hit').length }; });
  const streak = logStreak(), best = bestStreak();
  const pts = weightTrend(s.weights, trendAlpha(s.plan?.phase ?? 'cut'));
  const low = pts.length ? pts.reduce((a, b) => (b.trend < a.trend ? b : a)) : null;
  const top = Math.max(0, ...weeks.map((x) => x.n));
  const recent = (d: string) => d >= addDays(today, -7);
  const waist = series('waist'), slim = waist.length > 1 ? waist.reduce((a, b) => (b[1] < a[1] ? b : a)) : null;
  const fresh = (on: boolean, text: string) => (on ? `Nou, ${text}` : `${text.charAt(0).toUpperCase()}${text.slice(1)}`);
  return `<section class="card"><h2>Zile pe țintă</h2>
    <div class="weeks6 chart-box">${weeks.map((x, i) => `<div style="--k:${i}"><p aria-hidden="true">${x.days.map((c, k) => `<i class="${c}" style="--j:${k}"></i>`).join('')}</p><b>${x.n}</b><small>${i === 5 ? 'acum' : shortDate(x.w)}</small></div>`).join('')}</div>
    <p class="hint">Fiecare coloană e o săptămână, de luni până duminică. Aprinse sunt zilele ${s.track === 'none' ? 'bifate ca ținute' : 'cu caloriile la ±10% și proteinele peste 90% din țintă'}.</p></section>
  <section class="card"><h2>Recorduri</h2><div class="recs">
    ${dish('Zile notate la rând', best > streak ? `Cea mai lungă serie: ${best}` : streak > 1 ? 'Cea mai lungă de până acum' : streak ? 'Prima zi din serie' : 'Pornește cu prima masă notată', String(streak), 'data-stk="open"')}
    ${low ? dish('Cea mai mică greutate', fresh(recent(low.date) && pts.length > 7, `tendința din ${shortDate(low.date)}`), `${n1(low.trend)} kg`) : ''}
    ${top ? dish('Cea mai bună săptămână', fresh(weeks.at(-1)?.n === top, 'din ultimele 6'), `${top} din 7 zile`) : ''}
    ${slim ? dish('Cea mai mică talie', fresh(recent(slim[0]), `din ${shortDate(slim[0])}`), `${n1(slim[1])} cm`) : ''}</div></section>`;
}
