/* What is left of the FALCO board (2026-12-13) after the NutriKit Acasă (2026-12-14, screens/kit.ts): the name the
   greeting uses, the meal slot the board reads, and the day picker. */
import { ctx, dayShort, esc, n0 } from '../app.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';

export interface FalcoSlot { key: string; i: number; time: string; title: string; tag: string; goal: { kcal: number; p: number; c: number; f: number } | null; mealDone: boolean; mi: number; planned: string[] }

const NAME_KEY = 'bn:name';
export const userName = () => { try { return localStorage.getItem(NAME_KEY)?.trim() || ''; } catch { return ''; } };

export function fzAction(el: HTMLElement): boolean {
  const a = el.dataset['fz'];
  if (!a) return false;
  if (a === 'name') {
    ctx.open(`<h2>Cum să te salut?</h2><p class="hint">Numele rămâne doar pe acest telefon.</p><input id="fzName" type="text" maxlength="24" value="${esc(userName())}" placeholder="Numele tău"><button class="primary wide" data-fz="name-ok">Salvează</button>`, 'Numele');
    return true;
  }
  if (a === 'name-ok') {
    const v = document.querySelector<HTMLInputElement>('#fzName')?.value.trim().slice(0, 24) ?? '';
    try { if (v) localStorage.setItem(NAME_KEY, v); else localStorage.removeItem(NAME_KEY); } catch { /* storage blocked */ }
    ctx.close(); ctx.render(); ctx.toast('Salvat.');
    return true;
  }
  return false;
}

/** The last seven days, for the summary's picker. */
export function fzDaysSheet(current: string) {
  const today = ctx.today();
  const rows = Array.from({ length: 7 }, (_, i) => addDays(today, -i)).map((d, i) => {
    const sum = totals(dayMeals(ctx.get(), d));
    return `<button class="fz-dayrow${d === current ? ' on' : ''}" data-fzday="${d}"><b>${i === 0 ? 'Astăzi' : i === 1 ? 'Ieri' : esc(dayShort(d))}</b><small>${d.slice(8)}.${d.slice(5, 7)}</small><em>${n0(sum.kcal)} kcal</em></button>`;
  }).join('');
  ctx.open(`<h2>Alege ziua</h2><div class="fz-days-l">${rows}</div>`, 'Alege ziua');
}
