/* The weekly audit from the sports-nutrition books (logic/books.ts), on Corp. It reads the last 14 days that have
   food logged and says nothing until there are enough of them. */
import { ctx, esc } from '../app.ts';
import { bookAudit, type LoggedDay } from '../logic/books.ts';
import { dayMeals, type State } from '../logic/store.ts';
import { addDaysUtc } from '../logic/tdee.ts';
import { latestKg } from './state.ts';

function loggedDays(s: State, today: string, days = 14): LoggedDay[] {
  const out: LoggedDay[] = [];
  for (let i = 1; i <= days; i++) {
    const date = addDaysUtc(today, -i);
    const meals = dayMeals(s, date).map((m) => m.reduce((a, e) => ({ kcal: a.kcal + e.kcal, p: a.p + e.p, f: a.f + e.f, fiber: a.fiber + (e.fiber || 0) }), { kcal: 0, p: 0, f: 0, fiber: 0 }));
    const kcal = meals.reduce((a, m) => a + m.kcal, 0);
    // a half-logged day would read as a small breakfast or a big dinner
    if (!kcal || (s.plan && kcal < s.plan.macros.kcal * 0.6)) continue;
    out.push({ date, meals });
    if (out.length >= 7) break;
  }
  return out;
}

export function booksCard(): string {
  const s = ctx.get();
  if (!s.plan) return '';
  const notes = bookAudit(loggedDays(s, ctx.today()), latestKg());
  if (!notes.length) return `<section class="card"><h2>Ce spun cărțile</h2><p class="hint">Verific forma zilelor (mesele, proteina pe masă, grăsimile, fibrele) după ce ai cel puțin 4 zile notate complet în ultimele două săptămâni.</p></section>`;
  return `<section class="card"><h2>Ce spun cărțile</h2>${notes.map((n) => `<div class="bk${n.level === 'good' ? ' good' : ''}"><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small class="hint">${esc(n.src)}</small></div>`).join('')}
  <p class="hint">Din ultimele 7 zile notate complet. Țintele rămân cele din plan; aici se vede doar cum le-ai împărțit.</p></section>`;
}
