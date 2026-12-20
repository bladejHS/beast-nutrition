/* The Suplimente tab (2026-12-20, chapter 15 of "Fat Loss Forever"): today's short list with ticks, the whole chapter
   grouped by what each supplement is for, and the chapter's frame for choosing. Reads logic/supl-guide.ts only. */
import { ctx, esc } from '../app.ts';
import { caffeineMg, KIND_LABEL, SUPL, type SuplItem, type SuplKind } from '../logic/supl-guide.ts';
import { latestKg } from './state.ts';
import { EXTRA_SUPL } from '../logic/evidence.ts';

type View = 'stack' | 'book' | 'studies' | 'rules';
const VIEWS: Array<[View, string]> = [['stack', 'Azi'], ['book', 'Din carte'], ['studies', 'Din studii'], ['rules', 'Cum alegi']];
let view: View = 'stack';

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

const KINDS: SuplKind[] = ['body', 'fatloss', 'recovery', 'health'];

/** The chapter's best-supported few for someone dieting and lifting: the rest are optional and on the next tab. */
function stackHtml(): string {
  const today = ctx.today();
  const done = ticks(today);
  const kg = latestKg();
  const mg = caffeineMg(kg);
  const rows: Array<{ id: string; time: string; what: string; how: string }> = [
    { id: 'multi', time: 'Micul dejun', what: 'Multivitamină', how: 'una, cu fier și vitamina D la doza zilnică întreagă' },
    { id: 'vitd', time: 'Cu o masă', what: 'Vitamina D', how: '1000–3000 UI' },
    { id: 'creatine', time: 'Zilnic', what: 'Creatină monohidrat', how: '3–5 g, la orice oră' },
    { id: 'caffeine', time: 'Cu o oră înainte de antrenament', what: 'Cafeină', how: `${mg} mg (3 mg pe kg); pauză o săptămână în pauza de dietă` },
    { id: 'omega3', time: 'Cu mesele', what: 'Ulei de pește', how: 'EPA și DHA, dintr-un produs concentrat' },
    { id: 'whey', time: 'Când îți lipsește proteina', what: 'Proteină din zer', how: '20–40 g; contează doar totalul zilei' },
    { id: 'melatonin', time: 'Seara, dacă dormi prost', what: 'Melatonină', how: '3–5 mg, cu 30–60 de minute înainte de somn' },
  ];
  const count = rows.filter((r) => done.has(r.id)).length;
  return `<section class="card sp-today"><div class="sp-th"><div><h2>Azi</h2><p class="hint">Bifează ce ai luat. Lista se golește la miezul nopții.</p></div><b class="sp-count">${count}<small>/${rows.length}</small></b></div>
    <ol class="sp-tl">${rows.map((r) => `<li class="${done.has(r.id) ? 'on' : ''}"><button class="sp-tick" data-sp-tick="${r.id}" aria-pressed="${done.has(r.id)}" aria-label="${esc(r.what)}: ${done.has(r.id) ? 'luat' : 'neluat'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17l9-10"/></svg></button><div><span class="sp-time">${r.time}</span><b>${r.what}</b><p>${esc(r.how)}</p></div></li>`).join('')}</ol></section>
    <section class="card sp-note"><h2>De ce acestea</h2><p>Creatina, cafeina și zerul au cele mai multe dovezi pentru forță și pentru mușchii păstrați în dietă. Vitamina D, multivitamina și uleiul de pește acoperă ce lipsește ușor când caloriile sunt puține. Restul capitolului e opțional, pe tabul Din carte.</p><p class="hint">Cafeina: cartea dă 3–6 mg pe kg; aici e partea de jos (${Math.round(kg)} kg), cel mult 400 mg pe zi în total, cu tot cu cafea. Pornește cu mai puțin dacă ești sensibil.</p></section>`;
}

function itemHtml(x: SuplItem): string {
  return `<article class="sp-item">
    <header><span class="sp-dot" aria-hidden="true"></span><div><h3>${esc(x.name)}</h3><p>${esc(x.role)}</p></div></header>
    <dl><div><dt>Doză</dt><dd>${esc(x.dose)}</dd></div><div><dt>Când</dt><dd>${esc(x.when)}</dd></div>${x.caution !== '—' ? `<div class="warn"><dt>Atenție</dt><dd>${esc(x.caution)}</dd></div>` : ''}</dl></article>`;
}

function bookHtml(): string {
  return `<p class="sp-intro">Toate suplimentele din capitolul 15, cu dozele din carte. Niciunul nu e obligatoriu.</p>
    ${KINDS.map((k) => `<h2 class="sp-group">${esc(KIND_LABEL[k])}</h2><div class="sp-list">${SUPL.filter((x) => x.kind === k).map(itemHtml).join('')}</div>`).join('')}`;
}

/** What the meta-analyses of 2026 add to the chapter: mostly that the effects are small or absent. */
function studiesHtml(): string {
  return `<p class="sp-intro">Ce arată meta-analizele până în decembrie 2026. Niciun supliment nu înlocuiește deficitul: cele mai bune dau sub 1–1,5 kg în câteva luni.</p>
    <div class="sp-list">${EXTRA_SUPL.map((x) => `<article class="sp-item"><header><span class="sp-dot" aria-hidden="true"></span><div><h3>${esc(x.name)}</h3><p>${esc(x.effect)}</p></div></header>
    <dl>${x.dose !== '—' ? `<div><dt>Doză</dt><dd>${esc(x.dose)}</dd></div>` : ''}<div><dt>Dovezi</dt><dd>${esc(x.level)}</dd></div></dl></article>`).join('')}</div>`;
}

function rulesHtml(): string {
  const rules: Array<[string, string]> = [
    ['Nu ai nevoie de niciunul', 'Chiar numele spune că sunt un supliment, nu o necesitate. Dieta, antrenamentul și răbdarea fac rezultatul.'],
    ['Diferențele sunt mici', 'Și cele mai bune suplimente schimbă puțin compoziția corpului. Studiile nu leagă suplimentele de slăbitul pe termen lung.'],
    ['Cine cheltuie cel mai mult obține cel mai puțin', 'Nu pentru că toate ar fi inutile, ci pentru că cei care cumpără mult caută scurtături în locul soluțiilor de durată.'],
    ['Citește cifrele, nu reclama', '„Cu 50% mai multă grăsime pierdută” poate însemna 3% față de 2%, o diferență care nici nu e semnificativă.'],
    ['Bugetul decide', 'Cu bani puțini, alege doar ce are multe studii în spate: creatina, cafeina, zerul.'],
    ['Întâi medicul', 'Vorbește cu medicul înainte de orice supliment. La orice efect neplăcut, oprește-l imediat. Suplimentele nu sunt verificate ca medicamentele.'],
  ];
  return `<div class="sp-list">${rules.map(([t, b]) => `<article class="sp-item"><header><span class="sp-dot" aria-hidden="true"></span><div><h3>${esc(t)}</h3><p>${esc(b)}</p></div></header></article>`).join('')}</div>`;
}

export function suplHtml(): string {
  const body = view === 'stack' ? stackHtml() : view === 'book' ? bookHtml() : view === 'studies' ? studiesHtml() : rulesHtml();
  return `<header class="sp-head"><h1>Suplimente</h1><p>Capitolul 15 din Fat Loss Forever și meta-analizele din 2026.</p></header>
    <nav class="sp-tabs" style="--n:${VIEWS.length}" aria-label="Secțiuni suplimente">${VIEWS.map(([k, l]) => `<button data-sp-view="${k}" class="${k === view ? 'on' : ''}" ${k === view ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>
    <div class="sp-body">${body}</div>
    <p class="sp-legal">Informații generale, nu sfat medical. Autorii cărții nu sunt medici. Cu medicamente sau o boală cronică, întreabă medicul înainte.</p>`;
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
