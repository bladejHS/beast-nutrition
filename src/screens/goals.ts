/* What the user keeps in their own hands (2026-12-23, The Muscle Ladder ch. 3 and 14): the process goals of the day on
   Acasă, how closely the numbers are followed (Setări) and the day kept by rules, without numbers. The counting is in
   logic/habits.ts and logic/target.ts. */
import { ctx, esc, n0, n1 } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import { ateOilyFish, FV_GOAL, fvPortions, LOG_GOAL, runOf, type DayHabits } from '../logic/habits.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { BAND, inBand, isTrack, rulesFor, type Track } from '../logic/target.ts';
import { haptic, still } from './motion.ts';
import { ic, type IconName } from './icons.ts';
import { ring, sect } from './parts.ts';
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

interface Goal { key: string; icon: IconName; f: number; done: boolean; name: string; now: string; title: string; sub: string; act?: string }
/** The goal whose line is open under the four rings; null: the first one still open, one that takes a tap if there is. */
let goalSeen: string | null = null;

/** The goals of the day as four rings, counted from the journal; portions and fish eaten without being written down take
 *  one tap, on the line under them. */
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
  const free = s.track === 'none', when = mondayOf(d) === mondayOf(today) ? 'săptămâna asta' : 'în săptămâna aceea';
  const portions = n1(fv).replace(/,0$/, '');
  const counted = (list: Goal[]) => (free ? [] : list);
  const rows: Goal[] = [
    ...counted([{ key: 'p', icon: 'dish', f: sum.p / (t.p || 1), done: inBand('p', sum.p, t.p), name: 'Proteine', now: `${n0(sum.p)} / ${n0(t.p)} g`, title: 'Proteine', sub: `${n0(sum.p)} din ${n0(t.p)} g, din ce ai notat.` }]),
    { key: 'fv', icon: 'leaf', f: fv / FV_GOAL, done: fv >= FV_GOAL, name: 'Legume', now: `${portions} din ${FV_GOAL}`, title: 'Legume și fructe', sub: `${portions} din ${FV_GOAL} porții a câte 80 g.`, act: `${(m.fv ?? 0) > 0 ? `<button class="step" data-pg="fv-" aria-label="Scoate o porție">${ic('minus')}</button>` : ''}<button class="step" data-pg="fv+" aria-label="Adaugă o porție">${ic('plus')}</button>` },
    ...counted([{ key: 'log', icon: 'edit', f: logged / LOG_GOAL, done: logged >= LOG_GOAL, name: 'Jurnal', now: `${logged} din ${LOG_GOAL}`, title: 'Mâncarea notată', sub: `${logged} din ${LOG_GOAL} zile ${when}.` }]),
    { key: 'fish', icon: 'fish', f: fish, done: fish > 0, name: 'Pește gras', now: fish ? (fish === 1 ? 'o dată' : `de ${fish} ori`) : 'încă nu', title: 'Pește gras', sub: fish ? `${fish === 1 ? 'O dată' : `De ${fish} ori`} ${when}. Ținta e 1–2.` : 'O dată sau de două ori pe săptămână.', act: `<button class="ghost" data-pg="fish" aria-pressed="${fishToday}">${fishToday ? 'Azi, da' : 'Am mâncat'}</button>` },
  ];
  const done = rows.filter((r) => r.done).length, open = rows.filter((r) => !r.done);
  const seen = rows.find((r) => r.key === goalSeen) ?? open.find((r) => r.act) ?? open[0] ?? rows[0];
  return `<section class="four">${sect('Ce depinde de tine', `${done} din ${rows.length}`)}
    <div class="fr-r">${rows.map((r) => `<button class="${r === seen ? 'on' : ''}${r.done ? ' done' : ''}" aria-pressed="${r === seen}" data-pg="see" data-v="${r.key}" aria-label="${r.title}: ${esc(r.sub)}">${ring(`pg-${r.key}`, r.f, r.done, r.done ? '' : ic(r.icon))}<b>${r.name}</b><small>${r.now}</small></button>`).join('')}</div>
    ${seen ? `<div class="fr-l" style="--at:${rows.indexOf(seen)};--of:${rows.length}"><p><b>${seen.title}</b><small>${seen.sub}</small></p>${seen.act ? `<span class="fr-a">${seen.act}</span>` : ''}</div>` : ''}</section>`;
}

/** Another goal is open: the point of the plate slides under its ring and its line comes from its side. */
function openGoal(key: string) {
  const at = () => { const el = document.querySelector<HTMLElement>('.fr-r > .on'); return el ? el.offsetLeft : 0; };
  const was = at();
  goalSeen = key;
  ctx.render();
  const now = at();
  if (still() || was === now) return;
  document.querySelector('.fr-l')?.animate([{ translate: `${was - now}px 0` }, { translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(.16, 1, .3, 1)', pseudoElement: '::before' });
  document.querySelectorAll('.fr-l > *').forEach((x) => x.animate([{ opacity: 0, transform: `translateX(${now > was ? 14 : -14}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16, 1, .3, 1)' }));
}

/** Without numbers: the rules of the book and one tick at the end of the day. */
export function rulesCard(d: string): string {
  const s = ctx.get();
  if (s.track !== 'none') return '';
  const ok = marks(d).ok === true;
  return `<section class="rules">${sect('Regulile zilei')}<ol>${rulesFor(s.plan?.phase === 'cut').map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
    <button class="${ok ? 'ghost' : 'primary'} wide" data-pg="ok" aria-pressed="${ok}">${ok ? `${ic('check')}Zi ținută` : 'Azi m-am ținut de ele'}</button></section>`;
}

const TRACKS: Record<Track, { name: string; text: string }> = {
  all: { name: 'Tot', text: `Calorii și toți macronutrienții. Ziua e la țintă într-un interval: ±${BAND.kcal} kcal, proteine cel mult ${BAND.p} g sub, carbohidrați ±${BAND.c} g, grăsimi ±${BAND.f} g.` },
  two: { name: 'Kcal și proteine', text: 'Doar caloriile și proteina. Carbohidrații și grăsimile se împart cum vrei, cât timp grăsimea rămâne între 20 și 35% din calorii.' },
  none: { name: 'Fără numărat', text: 'Regulile din carte în locul cifrelor și o bifă pe zi. Cântărește-te mai departe: media săptămânii spune dacă merge. Dacă nu ai notat niciodată mâncarea, fă întâi câteva săptămâni cu cifre, ca să știi ce e în farfurie.' },
};
const ORDER: Track[] = ['all', 'two', 'none'];

export function trackCard(): string {
  const cur = ctx.get().track;
  return `${sect('Cât de exact urmărești')}<section><div class="seg">${ORDER.map((k) => `<button data-track="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${TRACKS[k].name}</button>`).join('')}</div><p class="hint">${TRACKS[cur].text}</p></section>`;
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
    case 'see': haptic('light'); openGoal(el.dataset['v'] ?? ''); return true;
    case 'fv+': haptic('light'); goalSeen = 'fv'; setMark(d, { fv: (m.fv ?? 0) + 1 }); return true;
    case 'fv-': goalSeen = 'fv'; setMark(d, { fv: Math.max(0, (m.fv ?? 0) - 1) }); return true;
    case 'fish':
      goalSeen = 'fish';
      // fish found in the journal cannot be unticked here: the food itself says it
      if (ateOilyFish(eatenOn(d))) { ctx.toast('Peștele e deja în jurnalul zilei.'); return true; }
      haptic(m.fish ? 'light' : 'success'); setMark(d, { fish: !m.fish }); return true;
    case 'ok': haptic(m.ok ? 'light' : 'success'); setMark(d, { ok: !m.ok }); return true;
    default: return false;
  }
}
