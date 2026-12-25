/* The day on screen: the slot of a meal as Acasă reads it, the picker of the last days, and the name the app uses. */
import { ctx, dayShort, esc, n0 } from '../app.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { ring } from './parts.ts';
import { isPerfect } from './show.ts';
import { dayFuel } from './state.ts';

export interface DaySlot { key: string; i: number; time: string; title: string; tag: string; goal: { kcal: number; p: number; c: number; f: number } | null; mealDone: boolean; mi: number; planned: { name: string; g: number }[];
  /** Smaller than planned, because more was eaten earlier. */
  less: boolean }

const NAME_KEY = 'bn:name';
export const userName = () => { try { return localStorage.getItem(NAME_KEY)?.trim() || ''; } catch { return ''; } };

export function daysAction(el: HTMLElement): boolean {
  const a = el.dataset['fz'];
  if (a === 'name') {
    ctx.open(`<h2>Cum te cheamă?</h2><p class="hint">Numele rămâne doar pe acest telefon.</p><label class="field">Nume<input id="fzName" type="text" maxlength="24" autocomplete="given-name" value="${esc(userName())}"></label><button class="primary wide" data-fz="name-ok">Salvează</button>`, 'Numele');
    return true;
  }
  if (a === 'name-ok') {
    const v = document.querySelector<HTMLInputElement>('#fzName')?.value.trim().slice(0, 24) ?? '';
    try { if (v) localStorage.setItem(NAME_KEY, v); else localStorage.removeItem(NAME_KEY); } catch { /* storage blocked */ }
    ctx.close(); ctx.render(); ctx.toast('Nume salvat.');
    return true;
  }
  return false;
}

/** The last seven days, each a ring closed as far as what was eaten that day; a perfect one is a full disc. */
export function daysSheet(current: string) {
  const s = ctx.get();
  const today = ctx.today();
  const rows = Array.from({ length: 7 }, (_, i) => addDays(today, -i)).map((d, i) => {
    const kcal = totals(dayMeals(s, d)).kcal, target = dayFuel(d).kcal;
    const name = i === 0 ? 'Azi' : i === 1 ? 'Ieri' : dayShort(d);
    return `<button class="row pick-day${d === current ? ' on' : ''}" data-fzday="${d}" aria-pressed="${d === current}">${ring(`pk-${d}`, kcal / (target || 1), isPerfect(d), `<b>${Number(d.slice(8))}</b>`)}<span><b class="cap">${esc(name)}</b><small>${kcal ? `din ${n0(target)} kcal` : 'nimic notat'}</small></span>${kcal ? `<em>${n0(kcal)} kcal</em>` : ''}</button>`;
  }).join('');
  ctx.open(`<h2>Alege ziua</h2><div class="list">${rows}</div>`, 'Alege ziua');
}
