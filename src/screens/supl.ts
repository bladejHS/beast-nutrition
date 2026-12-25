/* The Suplimente tab (2026-12-20): today's short list with ticks, what the meta-analyses found for each supplement,
   and how to choose. From the evidence review of December 2026 (logic/evidence.ts). */
import { ctx, esc } from '../app.ts';
import { dayFuel, latestKg, mealSlots, trainingTime } from './state.ts';
import { caffeineMg, CAFFEINE_DAY_MAX, SUPPLEMENTS } from '../logic/evidence.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { tiers } from '../logic/tiers.ts';
import { bookCard } from './book.ts';
import { fishDaysOf } from './goals.ts';
import { ic, type IconName } from './icons.ts';
import { haptic } from './motion.ts';
import { ring, sect } from './parts.ts';

type View = 'stack' | 'tiers' | 'studies' | 'rules';
const VIEWS: Array<[View, string]> = [['stack', 'Azi'], ['tiers', 'Niveluri'], ['studies', 'Studii'], ['rules', 'Cum alegi']];
let view: View = 'stack';
/** The view the tab opens on, for the links that lead here from the book. */
export function suplView(v: View): void { view = v; }

/** Until 2026-12-26 the ticks lived here, for one day, out of the backup and of the weekly report. */
const TICKS = 'nutrix:supl-ticks';
function oldTicks(today: string): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(TICKS) ?? 'null');
    if (raw && typeof raw === 'object' && 'date' in raw && 'ids' in raw && raw.date === today && Array.isArray(raw.ids)) return raw.ids.filter((x): x is string => typeof x === 'string');
  } catch { /* a broken entry is an empty day */ }
  return [];
}
/** The same things on the user's own list (Setări): a tick on either counts on both. */
const SAME: Record<string, RegExp> = { creatine: /creatin/i, caffeine: /cafein|caffein/i, whey: /\bzer\b|whey|pudr[ăa] prote|prote[a-zăîâ]* (din )?(pudr|zer)/i };
const own = (id: string) => ctx.get().supps.filter((x) => SAME[id]?.test(`${x.ingredient} ${x.product}`)).map((x) => x.id);
function ticks(today: string): Set<string> {
  const log = [...(ctx.get().suppLog[today] ?? []), ...oldTicks(today)];
  return new Set(STACK_IDS.filter((id) => log.includes(id) || own(id).some((x) => log.includes(x))));
}
function saveTick(today: string, id: string, on: boolean) {
  const s = ctx.get(), both = [id, ...own(id)], log = [...(s.suppLog[today] ?? []), ...oldTicks(today)].filter((x) => !both.includes(x));
  s.suppLog[today] = on ? [...log, ...both] : log;
  try { localStorage.removeItem(TICKS); } catch { /* storage blocked */ }
  ctx.commit();
}

const STACK_IDS = ['creatine', 'caffeine', 'whey'];
/** Ticked by the last tap: only its tick lands, not every one at every redraw. */
let justTaken = '';
/** Ticked today, and how many there are. */
export function suplCount(): [number, number] { const d = ticks(ctx.today()); return [STACK_IDS.filter((x) => d.has(x)).length, STACK_IDS.length]; }

/** The few with strong evidence for someone dieting and lifting; the rest are on the next tab. */
function stackHtml(): string {
  const today = ctx.today();
  const done = ticks(today);
  const kg = latestKg();
  const mg = caffeineMg(kg);
  const rows: Array<{ id: string; art: IconName; time: string; what: string; how: string }> = [
    { id: 'creatine', art: 'scoop', time: 'Zilnic', what: 'Creatină monohidrat', how: '3–5 g, la orice oră' },
    { id: 'caffeine', art: 'coffee', time: 'Cu o oră înainte de antrenament', what: 'Cafeină', how: `${mg} mg (3 mg pe kg); nu după-amiaza târziu, ca să nu-ți strice somnul` },
    { id: 'whey', art: 'shaker', time: 'Când îți lipsește proteina', what: 'Pudră proteică', how: '20–30 g; contează doar totalul zilei' },
  ];
  const mark = (id: string, art: IconName) => { const on = done.has(id); return `<span class="pl${on && id === justTaken ? ' just' : ''}">${ring(`sp-${id}`, 0, on, ic(art))}${on ? `<i class="ok">${ic('check')}</i>` : ''}</span>`; };
  return `<div class="takes">${rows.map((r) => `<button data-sp-tick="${r.id}" aria-pressed="${done.has(r.id)}">${mark(r.id, r.art)}<span><b>${r.what}</b><small>${esc(r.how)}</small><small>${r.time}</small></span></button>`).join('')}</div>
    <p class="hint">Atinge ce ai luat. Lista se golește la miezul nopții.</p>
    <section class="card"><h2>De ce acestea</h2><p>Creatina și cafeina au cele mai multe dovezi pentru antrenament, iar pudra proteică te ajută să atingi proteina cu calorii puține. Niciuna nu arde grăsime; ce face slăbitul e deficitul.</p><p class="hint">Cafeina: 3–6 mg pe kg. Aici e partea de jos, pentru ${Math.round(kg)} kg, cel mult ${CAFFEINE_DAY_MAX} mg pe zi în total, cu tot cu cafea. Pornește cu mai puțin dacă ești sensibil.</p></section>`;
}

const low = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const note = (title: string, lead: string, text = '') => `<li><h3>${esc(title)}</h3><p>${esc(lead)}</p>${text ? `<p class="hint">${esc(text)}</p>` : ''}</li>`;

/** The three tiers of the Muscle Ladder (ch. 14), with the doses for this body, today's training and this week's food. */
function tiersHtml(): string {
  const today = ctx.today();
  const t = dayFuel(today), sum = totals(dayMeals(ctx.get(), today));
  const list = tiers({ kg: latestKg(), train: mealSlots(today).trainingMeal == null ? '' : trainingTime(today), proteinLeft: Math.max(0, t.p - sum.p), fishDays: fishDaysOf(today) });
  return `<p class="hint">Întâi mâncarea și antrenamentul. Suplimentele vin după, în ordinea asta, cu dozele socotite pentru tine și pentru ziua de azi.</p>
    ${list.map((x) => `${sect(`Nivelul ${x.n}`, x.title)}<ul class="notes">${x.items.map((i) => note(i.name, i.dose, i.note)).join('')}</ul>`).join('')}
    ${bookCard(14, 23, 'Suplimentele, nivel cu nivel', 'supl')}`;
}

/** What the meta-analyses found: mostly that the effects are small or absent. */
function studiesHtml(): string {
  return `<p class="hint">Ce arată meta-analizele până în decembrie 2026. Niciun supliment nu înlocuiește deficitul: cele mai bune dau sub 1–1,5 kg în câteva luni.</p>
    <ul class="notes">${SUPPLEMENTS.map((x) => note(x.name, x.effect, `${x.dose !== '—' ? `Doză: ${low(x.dose).replace(/\.$/, '')}. ` : ''}Dovezi: ${low(x.level)}.`)).join('')}</ul>`;
}

function rulesHtml(): string {
  const rules: Array<[string, string]> = [
    ['Deficitul face slăbitul', 'Suplimentele fără rețetă dau între 0 și cam 1,3 kg în 2–6 luni. Mâncarea, proteina, somnul și pașii contează de zeci de ori mai mult.'],
    ['Întâi ce ajută antrenamentul', 'Creatina, cafeina și pudra proteică au cele mai solide dovezi. Restul, dacă vrei, cu așteptări mici.'],
    ['Cafeina are o limită', `Cel mult ${CAFFEINE_DAY_MAX} mg pe zi, din toate sursele, și nu seara: somnul scurt mută slăbitul de pe grăsime pe mușchi.`],
    ['Citește cifrele, nu reclama', '„Cu 50% mai multă grăsime pierdută” poate însemna 3% față de 2%. Cifrele din reclame la berberină sau „arzătoare” nu vin din meta-analize.'],
    ['Nimic de pe piața gri', '„Peptidele de cercetare” cumpărate online nu au puritatea, sterilitatea sau doza controlate.'],
    ['Întâi medicul', 'Vorbește cu medicul înainte de orice supliment, mai ales cu medicamente sau o boală cronică. La orice efect neplăcut, oprește-l.'],
  ];
  return `<ul class="notes">${rules.map(([t, b]) => note(t, b)).join('')}</ul>`;
}

export function suplHtml(): string {
  const body = { stack: stackHtml, tiers: tiersHtml, studies: studiesHtml, rules: rulesHtml }[view]();
  return `<nav class="seg" aria-label="Secțiuni suplimente">${VIEWS.map(([k, l]) => `<button data-sp-view="${k}" class="${k === view ? 'on' : ''}" ${k === view ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>
    ${body}
    <p class="sp-legal">Informații generale, nu sfat medical. Cu medicamente sau o boală cronică, întreabă medicul înainte.</p>`;
}

export function suplAction(el: HTMLElement): boolean {
  const d = el.dataset;
  const v = VIEWS.find(([k]) => k === d['spView'])?.[0];
  if (v) { view = v; ctx.render(); return true; }
  if (d['spTick']) {
    const today = ctx.today();
    const id = d['spTick'], on = !ticks(today).has(id);
    if (on) justTaken = id;
    haptic(on ? 'success' : 'light');
    saveTick(today, id, on);
    ctx.render();
    justTaken = '';
    return true;
  }
  return false;
}
