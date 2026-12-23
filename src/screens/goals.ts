/* What the user keeps in their own hands (2026-12-23, The Muscle Ladder ch. 3 and 14): the process goals of the day on
   Acasă, how closely the numbers are followed (Setări) and the day kept by rules, without numbers. The counting is in
   logic/habits.ts and logic/target.ts. */
import { ctx, esc, n0, n1 } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import { ateOilyFish, FV_GOAL, fvPortions, LOG_GOAL, runOf, type DayHabits } from '../logic/habits.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { BAND, inBand, isTrack, rulesFor, type Track } from '../logic/target.ts';
import { haptic } from './motion.ts';
import { pmSect } from './premium.ts';
import { loadPantry, pantry } from './state.ts';

/** The shelf of each food by its name; built once, when the food base is in. */
let shelves: Map<string, string> | null = null;
function shelfOf(name: string): string | undefined {
  if (!shelves && pantry.foods.length) shelves = new Map(pantry.foods.map((f) => [f.name, f.cat]));
  return shelves?.get(name);
}

const eatenOn = (d: string) => dayMeals(ctx.get(), d).flat();
const marks = (d: string): DayHabits => ctx.get().habits[d] ?? {};
const week = (d: string) => { const mon = mondayOf(d); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); };

/** Portions of fruit and vegetables: from the journal, plus what was added by hand. */
export const portionsOn = (d: string): number => Math.round((fvPortions(eatenOn(d), shelfOf) + (marks(d).fv ?? 0)) * 10) / 10;
/** Days of the week with oily fish, up to and including `d`. */
export const fishDaysOf = (d: string): number => week(d).filter((x) => x <= d && (marks(x).fish || ateOilyFish(eatenOn(x)))).length;
export const okRun = (): number => runOf(ctx.today(), (d) => marks(d).ok === true);

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5 10 17l8.5-9.5"/></svg>';
const ring = (key: string, f: number, done: boolean) => `<span class="pg-r${done ? ' done' : ''}"><svg viewBox="0 0 40 40" aria-hidden="true"><circle class="t" cx="20" cy="20" r="16.5"/><circle class="v" data-ring="pg-${key}" data-to="${Math.max(0, Math.min(1, f)).toFixed(3)}" cx="20" cy="20" r="16.5" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>${TICK}</span>`;

/** The goals of the day, counted from the journal; portions and fish eaten without being written down take one tap. */
export function goalsCard(d: string, t: DayTarget): string {
  const s = ctx.get();
  const today = ctx.today();
  const food = eatenOn(d);
  if (food.length && !pantry.foods.length) void loadPantry().then(() => ctx.render()).catch(() => { /* the portions stay as ticked by hand until the food base loads */ });
  const sum = totals(dayMeals(s, d));
  const m = marks(d);
  const fv = portionsOn(d), fish = fishDaysOf(d);
  const logged = week(d).filter((x) => x <= today && eatenOn(x).length > 0).length;
  const fishToday = m.fish === true || ateOilyFish(food);
  const free = s.track === 'none';
  const rows: { key: string; f: number; done: boolean; title: string; sub: string; act?: string }[] = [
    ...(free ? [] : [{ key: 'p', f: sum.p / (t.p || 1), done: inBand('p', sum.p, t.p), title: 'Proteine', sub: `${n0(sum.p)} din ${n0(t.p)} g` }]),
    { key: 'fv', f: fv / FV_GOAL, done: fv >= FV_GOAL, title: 'Legume și fructe', sub: `${n1(fv).replace(/,0$/, '')} din ${FV_GOAL} porții a câte 80 g`, act: `${(m.fv ?? 0) > 0 ? '<button class="pg-b" data-pg="fv-" aria-label="Scoate o porție">−</button>' : ''}<button class="pg-b" data-pg="fv+" aria-label="Adaugă o porție">+</button>` },
    ...(free ? [] : [{ key: 'log', f: logged / LOG_GOAL, done: logged >= LOG_GOAL, title: 'Mâncarea notată', sub: `${logged} din ${LOG_GOAL} zile săptămâna asta` }]),
    { key: 'fish', f: fish, done: fish > 0, title: 'Pește gras', sub: fish ? `${fish === 1 ? 'O dată' : `De ${fish} ori`} săptămâna asta, din 1–2` : 'O dată sau de două ori pe săptămână', act: `<button class="pg-b tick${fishToday ? ' on' : ''}" data-pg="fish" aria-pressed="${fishToday}" aria-label="Pește gras azi">${TICK}</button>` },
  ];
  const done = rows.filter((r) => r.done).length;
  return `<section class="card pg" aria-label="Obiectivele zilei"><div class="pg-h"><div><h2>Ce depinde de tine</h2><p class="hint">${free ? 'Atinge când ai mâncat.' : 'Se numără singure din ce notezi.'} Pe astea le controlezi, cântarul doar urmează.</p></div><b>${done}<small>/${rows.length}</small></b></div>
    <ul>${rows.map((r) => `<li class="${r.done ? 'done' : ''}">${ring(r.key, r.f, r.done)}<span><b>${r.title}</b><small>${r.sub}</small></span>${r.act ? `<span class="pg-a">${r.act}</span>` : ''}</li>`).join('')}</ul></section>`;
}

/** Without numbers: the rules of the book and one tick at the end of the day. */
export function rulesCard(d: string): string {
  const s = ctx.get();
  if (s.track !== 'none') return '';
  const ok = marks(d).ok === true;
  return `<section class="card pg-rules${ok ? ' ok' : ''}"><h2>Regulile zilei</h2><ol>${rulesFor(s.plan?.phase === 'cut').map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
    <button class="${ok ? 'ghost' : 'primary'} wide" data-pg="ok" aria-pressed="${ok}">${ok ? 'Bifat. Atinge ca să schimbi' : 'Azi m-am ținut de ele'}</button></section>`;
}

const TRACKS: Record<Track, { name: string; text: string }> = {
  all: { name: 'Tot', text: `Calorii și toți macronutrienții. Ziua e la țintă într-un interval: ±${BAND.kcal} kcal, proteine cel mult ${BAND.p} g sub, carbohidrați ±${BAND.c} g, grăsimi ±${BAND.f} g.` },
  two: { name: 'Kcal și proteine', text: 'Doar caloriile și proteina. Carbohidrații și grăsimile se împart cum vrei, cât timp grăsimea rămâne între 20 și 35% din calorii.' },
  none: { name: 'Fără numărat', text: 'Regulile din carte în locul cifrelor și o bifă pe zi. Cântărește-te mai departe: media săptămânii spune dacă merge. Dacă nu ai notat niciodată mâncarea, fă întâi câteva săptămâni cu cifre, ca să știi ce e în farfurie.' },
};
const ORDER: Track[] = ['all', 'two', 'none'];

export function trackCard(): string {
  const cur = ctx.get().track;
  return `${pmSect('Cât de exact urmărești')}<section class="card trk"><div class="seg small">${ORDER.map((k) => `<button data-track="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${TRACKS[k].name}</button>`).join('')}</div><p class="hint">${TRACKS[cur].text}</p></section>`;
}

function setMark(d: string, next: DayHabits) {
  const s = ctx.get();
  s.habits = { ...s.habits, [d]: { ...marks(d), ...next } };
  ctx.commit(); ctx.render();
}

/** `d`: the day on screen, given by today.ts. */
export function goalsAction(el: HTMLElement, d: string): boolean {
  const s = ctx.get();
  const track = el.dataset['track'];
  if (isTrack(track)) {
    if (track !== s.track) { s.track = track; ctx.commit(); ctx.render(); }
    return true;
  }
  const m = marks(d);
  switch (el.dataset['pg']) {
    case 'fv+': haptic('light'); setMark(d, { fv: (m.fv ?? 0) + 1 }); return true;
    case 'fv-': setMark(d, { fv: Math.max(0, (m.fv ?? 0) - 1) }); return true;
    case 'fish':
      // fish found in the journal cannot be unticked here: the food itself says it
      if (ateOilyFish(eatenOn(d))) { ctx.toast('Peștele e deja în jurnalul zilei.'); return true; }
      haptic(m.fish ? 'light' : 'success'); setMark(d, { fish: !m.fish }); return true;
    case 'ok': haptic(m.ok ? 'light' : 'success'); setMark(d, { ok: !m.ok }); return true;
    default: return false;
  }
}
