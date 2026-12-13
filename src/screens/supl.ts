/* The Suplimente tab (2026-12-14): the user's own stack for today with ticks, the book's list, the studies' list, and the
   isotonic drink with its recipe and amounts. Reads logic/supl-guide.ts only; nothing here feeds Motorul Viada. */
import { ctx, esc } from '../app.ts';
import { caffeineMg, drinkPlan, RECIPES, SESSION_LABEL, SUPL, type Session, type SuplItem } from '../logic/supl-guide.ts';
import { latestKg } from './state.ts';

type View = 'stack' | 'book' | 'study' | 'drink';
const VIEWS: Array<[View, string]> = [['stack', 'Al tău'], ['book', 'Din carte'], ['study', 'Din studii'], ['drink', 'Băutura']];
let view: View = 'stack';
let session: Session = 'short';
let minutes = 45;
let sweaty = false;
let recipe: 'supl' | 'kitchen' = 'kitchen';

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

function stackHtml(): string {
  const today = ctx.today();
  const done = ticks(today);
  const kg = latestKg();
  const mg = caffeineMg(kg);
  const rows: Array<{ id: string; time: string; what: string; how: string }> = [
    { id: 'creatine', time: 'Zilnic', what: 'Creatină', how: '5 g, cu apă sau în shake, la orice oră' },
    { id: 'caffeine', time: 'Pre-antrenament', what: 'Cafeină', how: `${mg} mg, cu 60 de minute înainte; doar la sesiunile grele, nu seara` },
    { id: 'iso', time: 'În efort', what: 'Băutura izotonică', how: 'la cardio de peste 45 de minute sau la căldură' },
    { id: 'omega', time: 'Cu masa', what: 'Omega-3', how: 'pește gras de 2 ori pe săptămână; capsule doar fără pește' },
  ];
  const count = rows.filter((r) => done.has(r.id)).length;
  return `<section class="card sp-today"><div class="sp-th"><div><h2>Azi</h2><p class="hint">Bifează ce ai luat. Lista se golește la miezul nopții.</p></div><b class="sp-count">${count}<small>/${rows.length}</small></b></div>
    <ol class="sp-tl">${rows.map((r) => `<li class="${done.has(r.id) ? 'on' : ''}"><button class="sp-tick" data-sp-tick="${r.id}" aria-pressed="${done.has(r.id)}" aria-label="${esc(r.what)}: ${done.has(r.id) ? 'luat' : 'neluat'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17l9-10"/></svg></button><div><span class="sp-time">${r.time}</span><b>${r.what}</b><p>${esc(r.how)}</p></div></li>`).join('')}</ol></section>
    <section class="card sp-note"><h2>De ce asta</h2><p>Creatina și cafeina au cele mai solide dovezi pentru forță și cardio. Restul de care ai nevoie vine din mâncare: proteina, carbohidrații și omega-3 din plan.</p><p class="hint">Cafeina e calculată la 3 mg pe kg (${Math.round(kg)} kg), plafonată la 300 mg pe priză, ca ziua să rămână sub 400 mg.</p></section>`;
}

function itemHtml(x: SuplItem): string {
  return `<article class="sp-item ${x.source}">
    <header><span class="sp-dot" aria-hidden="true"></span><div><h3>${esc(x.name)}</h3><p>${esc(x.role)}</p></div></header>
    <dl><div><dt>Doză</dt><dd>${esc(x.dose)}</dd></div><div><dt>Când</dt><dd>${esc(x.when)}</dd></div><div class="warn"><dt>Atenție</dt><dd>${esc(x.caution)}</dd></div></dl>
    <p class="sp-cite">${esc(x.cite)}</p></article>`;
}

function listHtml(src: 'book' | 'study'): string {
  const intro = src === 'book'
    ? 'Viada nu dă un protocol de suplimente. Ce numește în carte ține de alimentarea din jurul antrenamentului; restul vine din dietă.'
    : 'Nu sunt din carte. Sunt pozițiile oficiale ale ISSN și IOC, cu dozele pentru adulți sănătoși.';
  return `<p class="sp-intro">${intro}</p><div class="sp-list">${SUPL.filter((x) => x.source === src).map(itemHtml).join('')}</div>`;
}

const stepsHtml = (plan: ReturnType<typeof drinkPlan>) => plan.map((p) => `<li><span>${esc(p.at)}</span><b>${esc(p.ml)}</b></li>`).join('');

function drinkHtml(): string {
  const plan = drinkPlan(session, minutes, sweaty);
  return `<section class="card"><h2>Cât bei</h2>
    <div class="seg sp-seg">${(Object.keys(SESSION_LABEL) as Session[]).map((k) => `<button data-sp-sess="${k}" class="${k === session ? 'on' : ''}">${SESSION_LABEL[k]}</button>`).join('')}</div>
    ${session === 'ultra' ? '<p class="hint">Tot așa și la peste o oră de efort pe căldură mare.</p>' : `<label class="sp-range"><span>Durata sesiunii <b>${minutes} min</b></span><input type="range" min="${session === 'short' ? 15 : 60}" max="${session === 'short' ? 60 : 150}" step="5" value="${minutes}" data-sp-min></label>
    <label class="check"><input type="checkbox" data-sp-sweat ${sweaty ? 'checked' : ''}> Transpir mult</label>`}
    <ol class="sp-steps">${stepsHtml(plan)}</ol>
    <p class="hint">Nu bea mult peste atât: prea mult lichid scade sodiul din sânge. Viada p. 302–303.</p></section>
    <section class="card"><h2>Rețeta, la 1 litru</h2>
    <div class="seg sp-seg"><button data-sp-rec="kitchen" class="${recipe === 'kitchen' ? 'on' : ''}">Din bucătărie</button><button data-sp-rec="supl" class="${recipe === 'supl' ? 'on' : ''}">Cu suplimente</button></div>
    <ul class="sp-recipe">${RECIPES[recipe].map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    <p class="hint">${recipe === 'kitchen' ? '3 g de sare par mult, dar sarea are sub jumătate sodiu: e cam 1,3 g de sodiu.' : 'Citratul trisodic se găsește online; are gust acrișor.'} Viada p. 304.</p></section>`;
}

export function suplHtml(): string {
  const body = view === 'stack' ? stackHtml() : view === 'drink' ? drinkHtml() : listHtml(view);
  return `<header class="sp-head"><h1>Suplimente</h1><p>Ce spune Alex Viada și ce susțin studiile.</p></header>
    <nav class="sp-tabs" aria-label="Secțiuni suplimente">${VIEWS.map(([k, l]) => `<button data-sp-view="${k}" class="${k === view ? 'on' : ''}" ${k === view ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>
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
  const s = (Object.keys(SESSION_LABEL) as Session[]).find((k) => k === d['spSess']);
  if (s) { session = s; minutes = s === 'short' ? 45 : 90; ctx.render(); return true; }
  if (d['spRec'] === 'supl' || d['spRec'] === 'kitchen') { recipe = d['spRec']; ctx.render(); return true; }
  return false;
}

export function suplInput(t: HTMLInputElement): boolean {
  if (t.dataset['spMin'] != null) {
    // the slider is not redrawn while the finger is on it: only its number and the amounts change
    minutes = Number(t.value);
    const label = t.closest('.sp-range')?.querySelector('b');
    if (label) label.textContent = `${minutes} min`;
    const steps = document.querySelector('.sp-steps');
    if (steps) steps.innerHTML = stepsHtml(drinkPlan(session, minutes, sweaty));
    return true;
  }
  if (t.dataset['spSweat'] != null) { sweaty = t.checked; ctx.render(); return true; }
  return false;
}
