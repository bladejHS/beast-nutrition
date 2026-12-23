/* 2026-12-13, the FALCO brief: the circumference chart (weekly or monthly, with records) and the achievements on
   Rapoarte: the streak, the weekly goals and the personal records. Everything is read from what the user wrote down;
   a record is gold only when it was set in the last 7 days, and nothing moves for long (no confetti). */
import { ctx, n1 } from '../app.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { dayFuel } from './state.ts';
import { shortDate } from './parts.ts';
import { bestStreak, logStreak } from './streak.ts';
import { isPerfect } from './show.ts';

type Part = 'waist' | 'hips' | 'chest' | 'arm' | 'thigh';
const PARTS: [Part, string, boolean][] = [['waist', 'Talie', true], ['hips', 'Șolduri', true], ['thigh', 'Coapsă', true], ['chest', 'Piept', false], ['arm', 'Braț', false]];

let part: Part = 'waist';
let per: 'w' | 'm' = 'w';

/** One value per date: the measurements, plus the waist written in the weekly check-ins. */
function series(p: Part): [string, number][] {
  const s = ctx.get();
  const by = new Map<string, number>();
  if (p === 'waist') for (const [week, c] of Object.entries(s.checkins)) if (c.waist) by.set(week, c.waist);
  for (const m of s.measures) { const v = m[p]; if (v) by.set(m.date, v); }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
/** Weekly: the last value of each week; monthly: the mean of each month. */
function grouped(pts: [string, number][]): [string, number][] {
  const g = new Map<string, number[]>();
  for (const [d, v] of pts) { const k = per === 'w' ? mondayOf(d) : d.slice(0, 7); (g.get(k) ?? g.set(k, []).get(k)!).push(v); }
  return [...g.entries()].map(([k, vs]) => [per === 'w' ? k : `${k}-01`, per === 'w' ? vs.at(-1)! : vs.reduce((a, b) => a + b, 0) / vs.length]);
}

export function measureChart() {
  const raw = series(part);
  const pts = grouped(raw).slice(-12);
  const lowerBetter = PARTS.find((x) => x[0] === part)![2];
  const tabs = `<div class="seg small mz-parts">${PARTS.map(([k, l]) => `<button data-mz="${k}" class="${part === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const perSeg = `<div class="seg small"><button data-mzp="w" class="${per === 'w' ? 'on' : ''}">Pe săptămână</button><button data-mzp="m" class="${per === 'm' ? 'on' : ''}">Pe lună</button></div>`;
  if (pts.length < 2) return `${tabs}<p class="hint pad">${raw.length ? 'Graficul apare de la a doua măsurătoare.' : 'Nicio măsurătoare încă. O notezi mai jos, iar talia și din check-in.'}</p>`;
  const vals = pts.map((p) => p[1]);
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = Math.max(0.5, (hi - lo) * 0.15);
  const W = 358, H = 150, L = 10, R = 54, T = 14, B = 22;
  const x = (i: number) => L + (i / (pts.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * (H - T - B);
  const best = lowerBetter ? Math.min(...raw.map((r) => r[1])) : Math.max(...raw.map((r) => r[1]));
  const last = raw.at(-1)!;
  const isPr = last[1] === best && raw.filter((r) => r[1] === best).length === 1 && raw.length > 1;
  const fresh = isPr && last[0] >= addDays(ctx.today(), -7);
  const diff = last[1] - raw[0]![1];
  const end = pts.at(-1)!;
  return `${tabs}${perSeg}
    <div class="mz-head"><p class="big"><b>${n1(last[1])}</b> cm</p><span class="mz-diff ${(lowerBetter ? diff < 0 : diff > 0) ? 'good' : ''}">${diff > 0 ? '+' : diff < 0 ? '−' : ''}${n1(Math.abs(diff))} cm de la ${shortDate(raw[0]![0])}</span>${isPr ? `<span class="mz-pr${fresh ? ' fresh' : ''}">Record</span>` : ''}</div>
    <svg viewBox="0 0 ${W} ${H}" class="chart mz-chart" role="img" aria-label="${PARTS.find((p) => p[0] === part)![1]}: de la ${n1(pts[0]![1])} la ${n1(end[1])} cm">
      <line class="ax" x1="${L}" x2="${W - R}" y1="${H - B + 4}" y2="${H - B + 4}"/>
      <polyline pathLength="1" points="${pts.map((p, i) => `${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ')}"/>
      ${pts.map((p, i) => `<circle class="${p[1] === best ? 'pr' : ''}" cx="${x(i).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="${p[1] === best ? 4.5 : 2.6}" style="--i:${i}"/>`).join('')}
      <text class="end" x="${W - 1}" y="${(y(end[1]) + 5).toFixed(1)}" text-anchor="end">${n1(end[1])}</text>
      <text x="${L}" y="${H - 4}">${shortDate(pts[0]![0])}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${shortDate(end[0])}</text></svg>`;
}

export function measureAction(el: HTMLElement): boolean {
  const d = el.dataset;
  if (d['mz']) { part = d['mz'] as Part; ctx.render(); return true; }
  if (d['mzp']) { per = d['mzp'] === 'm' ? 'm' : 'w'; ctx.render(); return true; }
  return false;
}

/* ── achievements ── */
const onTarget = (d: string) => { if (ctx.get().track === 'none') return isPerfect(d); const sum = totals(dayMeals(ctx.get(), d)), t = dayFuel(d); return sum.kcal > 0 && Math.abs(sum.kcal - t.kcal) <= t.kcal * 0.1 && sum.p >= t.p * 0.9; };
function weekHits(mon: string) { let n = 0; for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if (d > ctx.today()) break; if (onTarget(d)) n++; } return n; }

export function winsCard() {
  const s = ctx.get();
  const today = ctx.today();
  const mon = mondayOf(today);
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(mon, (i - 5) * 7)).map((w) => ({ w, n: weekHits(w) }));
  const streak = logStreak(), best = bestStreak();
  const pts = weightTrend(s.weights, trendAlpha(s.plan?.phase ?? 'cut'));
  const low = pts.length ? pts.reduce((a, b) => (b.trend < a.trend ? b : a)) : null;
  const weekRecord = Math.max(0, ...weeks.map((x) => x.n));
  const recent = (d: string) => d >= addDays(today, -7);
  const waist = series('waist'); const wLow = waist.length > 1 ? waist.reduce((a, b) => (b[1] < a[1] ? b : a)) : null;
  const records: [string, string, string, boolean][] = [
    ['Cea mai mică greutate', low ? `${n1(low.trend)} kg` : '–', low ? `tendința, ${shortDate(low.date)}` : 'după prima cântărire', !!low && recent(low.date) && pts.length > 7],
    ['Cea mai lungă serie', `${best} ${best === 1 ? 'zi' : 'zile'}`, 'zile la rând cu mesele notate', best > 1 && streak === best],
    ['Cea mai bună săptămână', `${weekRecord} din 7`, 'zile pe țintă, din ultimele 6 săptămâni', weekRecord > 0 && weeks.at(-1)!.n === weekRecord],
    ['Talia cea mai mică', wLow ? `${n1(wLow[1])} cm` : '–', wLow ? shortDate(wLow[0]) : 'după două măsurători', !!wLow && recent(wLow[0])],
  ];
  return `<section class="card wins">
    <div class="wn-row">
      <div class="wn-streak${streak >= 7 ? ' gold' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.7 3.6 6 6.4 6 12a6 6 0 0 1-12 0c0-2.5 1.1-4.2 2.6-5.5.3 1.5 1.1 2.4 2.1 2.9C10.6 9.3 11 5.8 12 2.5Z"/></svg><b data-count="wn-streak" data-to="${streak}">${streak}</b><small>${streak === 1 ? 'zi la rând' : 'zile la rând'}</small></div>
      <div class="wn-weeks"><small>Obiective săptămânale · zile pe țintă</small><div class="wn-bars">${weeks.map((x, i) => `<span class="${x.n >= 5 ? 'won' : ''}${i === 5 ? ' now' : ''}" style="--h:${x.n / 7};--i:${i}"><i></i><em>${x.n}</em></span>`).join('')}</div><small class="wn-note">Auriu de la 5 zile din 7 ${s.track === 'none' ? 'bifate ținute' : '(kcal ±10%, proteine ≥ 90%)'}.</small></div>
    </div>
    <div class="wn-recs">${records.map(([t, v, sub, fresh], i) => `<div class="wn-rec${fresh ? ' fresh' : ''}" style="--i:${i}"><small>${t}</small><b>${v}</b><span>${fresh ? 'Nou, săptămâna asta' : sub}</span></div>`).join('')}</div>
  </section>`;
}
