/* The Suplimente tab (2026-12-20): today's short list with ticks, what the meta-analyses found for each supplement,
   and how to choose. From the evidence review of December 2026 (logic/evidence.ts). */
import { ctx, esc } from '../app.ts';
import { dayFuel, latestKg, mealSlots, trainingTime } from './state.ts';
import { caffeineMg, CAFFEINE_DAY_MAX, SUPPLEMENTS } from '../logic/evidence.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { tiers } from '../logic/tiers.ts';
import { bookCard } from './book.ts';
import { fishDaysOf } from './goals.ts';
import { pmSect } from './premium.ts';

type View = 'stack' | 'tiers' | 'studies' | 'rules';
const VIEWS: Array<[View, string]> = [['stack', 'Azi'], ['tiers', 'Niveluri'], ['studies', 'Studii'], ['rules', 'Cum alegi']];
let view: View = 'stack';
/** The view the tab opens on, for the links that lead here from the book. */
export function suplView(v: View): void { view = v; }

const TICKS = 'nutrix:supl-ticks';
function ticks(today: string): Set<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(TICKS) ?? 'null');
    if (raw && typeof raw === 'object' && 'date' in raw && 'ids' in raw && raw.date === today && Array.isArray(raw.ids)) return new Set(raw.ids.filter((x): x is string => typeof x === 'string'));
  } catch { /* a broken entry is an empty day */ }
  return new Set();
}
function saveTicks(today: string, ids: Set<string>) {
  try { localStorage.setItem(TICKS, JSON.stringify({ date: today, ids: [...ids] })); } catch { /* storage full: the tick lives until reload */ }
}


const STACK_IDS = ['creatine', 'caffeine', 'whey'];
/** Ticked today, and how many there are. */
export function suplCount(): [number, number] { const d = ticks(ctx.today()); return [STACK_IDS.filter((x) => d.has(x)).length, STACK_IDS.length]; }

/** The few with strong evidence for someone dieting and lifting; the rest are on the next tab. */
function stackHtml(): string {
  const today = ctx.today();
  const done = ticks(today);
  const kg = latestKg();
  const mg = caffeineMg(kg);
  const rows: Array<{ id: string; time: string; what: string; how: string }> = [
    { id: 'creatine', time: 'Zilnic', what: 'Creatină monohidrat', how: '3–5 g, la orice oră' },
    { id: 'caffeine', time: 'Cu o oră înainte de antrenament', what: 'Cafeină', how: `${mg} mg (3 mg pe kg); nu după-amiaza târziu, ca să nu-ți strice somnul` },
    { id: 'whey', time: 'Când îți lipsește proteina', what: 'Pudră proteică', how: '20–30 g; contează doar totalul zilei' },
  ];
  const count = rows.filter((r) => done.has(r.id)).length;
  return `<section class="card sp-today"><div class="sp-th"><div><h2>Azi</h2><p class="hint">Bifează ce ai luat. Lista se golește la miezul nopții.</p></div><b class="sp-count">${count}<small>/${rows.length}</small></b></div>
    <ol class="sp-tl">${rows.map((r) => `<li class="${done.has(r.id) ? 'on' : ''}"><button class="sp-tick" data-sp-tick="${r.id}" aria-pressed="${done.has(r.id)}" aria-label="${esc(r.what)}: ${done.has(r.id) ? 'luat' : 'neluat'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17l9-10"/></svg></button><div><span class="sp-time">${r.time}</span><b>${r.what}</b><p>${esc(r.how)}</p></div></li>`).join('')}</ol></section>
    <section class="card sp-note"><h2>De ce acestea</h2><p>Creatina și cafeina au cele mai multe dovezi pentru antrenament, iar pudra proteică te ajută să atingi proteina cu calorii puține. Niciuna nu arde grăsime; ce face slăbitul e deficitul.</p><p class="hint">Cafeina: 3–6 mg pe kg; aici e partea de jos (${Math.round(kg)} kg), cel mult ${CAFFEINE_DAY_MAX} mg pe zi în total, cu tot cu cafea. Pornește cu mai puțin dacă ești sensibil.</p></section>`;
}

/** The three tiers of the Muscle Ladder (ch. 14), with the doses for this body, today's training and this week's food. */
function tiersHtml(): string {
  const today = ctx.today();
  const t = dayFuel(today), sum = totals(dayMeals(ctx.get(), today));
  const list = tiers({ kg: latestKg(), train: mealSlots(today).trainingMeal == null ? '' : trainingTime(today), proteinLeft: Math.max(0, t.p - sum.p), fishDays: fishDaysOf(today) });
  return `<p class="sp-intro">Întâi mâncarea și antrenamentul. Suplimentele vin după, în ordinea asta, cu dozele socotite pentru tine și pentru ziua de azi.</p>
    ${list.map((x) => `${pmSect(`Nivelul ${x.n}`, x.title)}<div class="sp-list">${x.items.map((i) => `<article class="sp-item"><header><span class="sp-dot" aria-hidden="true"></span><div><h3>${esc(i.name)}</h3><p>${esc(i.dose)}</p></div></header><p class="sp-tn">${esc(i.note)}</p></article>`).join('')}</div>`).join('')}
    ${bookCard(14, 23, 'Suplimentele, nivel cu nivel', 'supl')}`;
}

/** What the meta-analyses found: mostly that the effects are small or absent. */
function studiesHtml(): string {
  return `<p class="sp-intro">Ce arată meta-analizele până în decembrie 2026. Niciun supliment nu înlocuiește deficitul: cele mai bune dau sub 1–1,5 kg în câteva luni.</p>
    <div class="sp-list">${SUPPLEMENTS.map((x) => `<article class="sp-item"><header><span class="sp-dot" aria-hidden="true"></span><div><h3>${esc(x.name)}</h3><p>${esc(x.effect)}</p></div></header>
    <dl>${x.dose !== '—' ? `<div><dt>Doză</dt><dd>${esc(x.dose)}</dd></div>` : ''}<div><dt>Dovezi</dt><dd>${esc(x.level)}</dd></div></dl></article>`).join('')}</div>`;
}

function rulesHtml(): string {
  const rules: Array<[string, string]> = [
    ['Deficitul face slăbitul', 'Suplimentele fără rețetă dau între 0 și ~1,3 kg în 2–6 luni. Mâncarea, proteina, somnul și pașii contează de zeci de ori mai mult.'],
    ['Întâi ce ajută antrenamentul', 'Creatina, cafeina și pudra proteică au cele mai solide dovezi. Restul, dacă vrei, cu așteptări mici.'],
    ['Cafeina are o limită', `Cel mult ${CAFFEINE_DAY_MAX} mg pe zi, din toate sursele, și nu seara: somnul scurt mută slăbitul de pe grăsime pe mușchi.`],
    ['Citește cifrele, nu reclama', '„Cu 50% mai multă grăsime pierdută” poate însemna 3% față de 2%. Cifrele din reclame la berberină sau „arzătoare” nu vin din meta-analize.'],
    ['Nimic de pe piața gri', '„Peptidele de cercetare” cumpărate online nu au puritatea, sterilitatea sau doza controlate.'],
    ['Întâi medicul', 'Vorbește cu medicul înainte de orice supliment, mai ales cu medicamente sau o boală cronică. La orice efect neplăcut, oprește-l.'],
  ];
  return `<div class="sp-list">${rules.map(([t, b]) => `<article class="sp-item"><header><span class="sp-dot" aria-hidden="true"></span><div><h3>${esc(t)}</h3><p>${esc(b)}</p></div></header></article>`).join('')}</div>`;
}

export function suplHtml(): string {
  const body = { stack: stackHtml, tiers: tiersHtml, studies: studiesHtml, rules: rulesHtml }[view]();
  return `<header class="sp-head"><h1>Suplimente</h1><p>Ce arată studiile până în decembrie 2026.</p></header>
    <nav class="sp-tabs" style="--n:${VIEWS.length}" aria-label="Secțiuni suplimente">${VIEWS.map(([k, l]) => `<button data-sp-view="${k}" class="${k === view ? 'on' : ''}" ${k === view ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>
    <div class="sp-body">${body}</div>
    <p class="sp-legal">Informații generale, nu sfat medical. Cu medicamente sau o boală cronică, întreabă medicul înainte.</p>`;
}

export function suplAction(el: HTMLElement): boolean {
  const d = el.dataset;
  const v = VIEWS.find(([k]) => k === d['spView'])?.[0];
  if (v) { view = v; ctx.render(); scrollTo(0, 0); return true; }
  if (d['spTick']) {
    const today = ctx.today();
    const t = ticks(today);
    if (t.has(d['spTick'])) t.delete(d['spTick']); else t.add(d['spTick']);
    saveTicks(today, t);
    ctx.render();
    return true;
  }
  return false;
}
