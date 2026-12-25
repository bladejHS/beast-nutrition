/* Keeps the menus in line with their days (2026-12-23; the rules are in logic/mealauto.ts, the meals in fuel.ts), and makes
   the ones ahead for who turned that on in Plan alimentar, under Preferințe. After each render, once the screen is quiet,
   the days are looked at one at a time so nothing freezes, then all of them are saved at once. */
import { ctx } from '../app.ts';
import { tidy, type Made } from '../logic/mealauto.ts';
import type { Meal } from '../logic/mealplan.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { firstSync } from './account.ts';
import { menuDays, settleDay } from './fuel.ts';
import { loadPantry, menu } from './state.ts';

let timer = 0;
let running = false;

/** Acasă and the meal plan are the screens that show the meals. */
const SHOWN = '#app .hm, #app .mplan';
const wait = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });
const later = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(() => { void run(); }, ms); };

const edited = (form: HTMLFormElement) => [...form.elements].some((e) =>
  e instanceof HTMLInputElement ? (e.type === 'checkbox' || e.type === 'radio' ? e.checked !== e.defaultChecked : e.value !== e.defaultValue)
    : e instanceof HTMLSelectElement && [...e.options].some((o) => o.selected !== o.defaultSelected));
/** A sheet and a drag work on the meals they started with, and a redraw would empty a form being filled in. */
const busy = () => !!document.querySelector('#sheet.on, .mealc.lift') || document.activeElement instanceof HTMLInputElement
  || [...document.querySelectorAll<HTMLFormElement>('#app form')].some(edited);

const ready = () => { const s = ctx.get(); return !!s.plan && !!s.profile && !document.hidden; };

/** After every render: cheap when nothing changed, because each day keeps what it was made for. */
export function autoMenu() {
  if (running || menu.failed || !ready()) return;
  later(700);
}

addEventListener('online', () => { menu.failed = false; autoMenu(); });

async function run() {
  if (running || !ready()) return;
  if (busy()) { later(2000); return; }
  running = true;
  let again = false;
  try {
    // newer data from the cloud come first: what is changed here must not count as newer than they are
    await Promise.race([firstSync(), wait(8000)]);
    if (menuDays().length) await loadPantry();
    again = !(await settle());
  } catch (e) {
    // the food list did not load: tried again when the internet is back or at the next opening, not in a loop
    menu.failed = true;
    console.warn('Meniul nu s-a putut face singur:', e);
    if (!busy() && document.querySelector(SHOWN)) ctx.render();
  } finally { running = false; }
  if (again) later(1500);
}

/** False when something was changed by hand meanwhile: what was worked out is dropped and tried again. */
async function settle(): Promise<boolean> {
  const s = ctx.get(), today = ctx.today();
  const plan: Record<string, Meal[]> = { ...s.fuel.plan }, made: Record<string, Made> = {};
  const seen = JSON.stringify([s.fuel.plan, s.fuel.prefs, s.fuel.shifts]);
  const fresh: string[] = [];
  let changed = false;
  for (const d of menuDays()) {
    const next = settleDay(d, plan);
    if (!next) continue;
    changed ||= next.list !== plan[d];
    plan[d] = next.list; made[d] = next.made;
    if (next.fresh) fresh.push(d);
    await wait(16);
  }
  if (ctx.get() !== s || ctx.today() !== today || busy() || JSON.stringify([s.fuel.plan, s.fuel.prefs, s.fuel.shifts]) !== seen) return false;
  const trimmed = tidy({ plan, made: s.fuel.made, shopTicks: s.fuel.shopTicks }, today);
  if (!Object.keys(made).length && !trimmed) return true;
  s.fuel.plan = plan;
  Object.assign(s.fuel.made, made);
  ctx.commit();
  if (!changed) return true;
  if (document.querySelector(SHOWN)) ctx.render();
  if (fresh.length && !document.querySelector('#toast.on')) announce(fresh, today);
  return true;
}

function announce(days: string[], today: string) {
  const sunday = addDays(mondayOf(today), 6);
  const now = days.some((d) => d <= sunday), next = days.some((d) => d > sunday);
  const text = now && next ? 'Meniul e gata până duminica viitoare, cu lista de cumpărături.'
    : next ? 'Meniul de săptămâna viitoare e gata, cu lista de cumpărături.'
      : days.length === 1 && days[0] === today ? 'Meniul de azi e gata.' : 'Meniul e gata până duminică, cu lista de cumpărături.';
  ctx.toast(text, () => {
    const f = ctx.get().fuel;
    // left empty, not missing: a missing day would be made again
    for (const d of days) if (!f.plan[d]?.some((m) => m.done)) f.plan[d] = [];
    ctx.commit(); ctx.render();
    ctx.toast('Am golit zilele. Meniul automat îl oprești din Plan alimentar, la Preferințe.');
  });
}
