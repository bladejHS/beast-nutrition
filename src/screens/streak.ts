/* The streak calendar (2026-11-28, the user: "un calendar cu zile streak sus în dreapta, dar vreau să apăs eu pe
   iconiță ca să văd calendarul"). A month of round days: full for a perfect one (on target by the ranges of
   logic/target.ts), paler for one with food written down, only its outline for one without. */
import { ctx, de, esc } from '../app.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals } from '../logic/store.ts';
import { BAND } from '../logic/target.ts';
import { pager } from './parts.ts';
import { doseCal, type CalDay } from './pepviz.ts';
import { isPerfect } from './show.ts';

type Mark = 'perfect' | 'logged' | 'missed' | 'future' | 'today';

const logged = (d: string) => dayMeals(ctx.get(), d).some((m) => m.length > 0);

/** Days in a row with food logged, up to today; today only adds once something is written, it never breaks it. */
export function logStreak(): number {
  let d = ctx.today();
  if (!logged(d)) d = addDays(d, -1);
  let n = 0;
  while (n < 1000 && logged(d)) { n++; d = addDays(d, -1); }
  return n;
}

/** The longest run of logged days ever. */
export function bestStreak(): number {
  const days = Object.keys(ctx.get().days).filter(logged).sort();
  let best = 0, run = 0, prev = '';
  for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}

let month = '';
const monthOf = (d: string) => d.slice(0, 7);
const shiftMonth = (m: string, k: number) => { const [y = 0, mo = 1] = m.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1 + k, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`; };

function sheet() {
  const today = ctx.today();
  const first = `${month}-01`;
  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const days: string[] = [];
  for (let d = first; monthOf(d) === month; d = addDays(d, 1)) days.push(d);
  const mark = (d: string): Mark => d > today ? 'future' : isPerfect(d) ? 'perfect' : logged(d) ? 'logged' : d === today ? 'today' : 'missed';
  const marks = days.map((d) => [d, mark(d)] as const);
  const count = (k: Mark) => marks.filter(([, m]) => m === k).length;
  const title = new Date(`${first}T12:00:00`).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
  const n = logStreak();
  const SAYS: Record<Mark, string> = { perfect: ', zi perfectă', logged: ', notată', missed: ', nenotată', future: '', today: ', azi' };
  const LOOK: Record<Mark, string> = { perfect: 'on', logged: 'kept', missed: 'miss', future: 'fut', today: '' };
  const cells: CalDay[] = [
    ...Array.from({ length: lead }, () => ({ label: '', cls: '' })),
    ...marks.map(([d, m]) => ({ label: String(Number(d.slice(8))), cls: `${LOOK[m]}${d === today ? ' now' : ''}`, title: `${new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })}${SAYS[m]}` })),
  ];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, k) => cells.slice(k * 7, k * 7 + 7));
  ctx.open(`<h2>Zilele tale</h2>
    <div class="stats three"><div><b>${n}</b><span>${n === 1 ? 'zi' : `${de(n)}zile`} la rând</span></div><div><b>${bestStreak()}</b><span>cea mai lungă serie</span></div><div><b>${count('perfect')}</b><span>perfecte luna asta</span></div></div>
    ${pager(`<span class="cap">${esc(title)}</span>`, '', 'data-stk="prev" aria-label="Luna anterioară"', `data-stk="next" aria-label="Luna următoare" ${month >= monthOf(today) ? 'disabled' : ''}`)}
    ${doseCal(weeks, { name: `${title}: ${count('perfect') === 1 ? 'o zi perfectă' : `${count('perfect')} ${de(count('perfect'))}zile perfecte`} și ${count('logged')} notate` })}
    <p class="key"><span><i class="k-on"></i>perfectă</span><span><i class="k-kept"></i>notată</span><span><i class="k-miss"></i>nenotată</span></p>
    <p class="hint">Seria crește cu fiecare zi în care notezi ce mănânci. Perfectă înseamnă caloriile la ±${BAND.kcal} kcal de țintă și proteina cel mult ${BAND.p} g sub ea; fără numărat, ziua bifată de tine.</p>`, 'Calendarul zilelor');
}

export function streakAction(el: HTMLElement): boolean {
  const a = el.dataset['stk'];
  if (!a) return false;
  if (a === 'open') month = monthOf(ctx.today());
  if (a === 'prev') month = shiftMonth(month, -1);
  if (a === 'next') month = shiftMonth(month, 1);
  sheet();
  return true;
}
