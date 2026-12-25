/* The Cookbook tab (2026-11-15, the user: "un tab care să se numească Cookbook", the recipes of the two books with
   their preparation and macros, each once, and a button that adds the meal to Azi so it counts in the macros). */
import { foodArt } from './foodart.ts';
import { afterRender, ctx, de, esc, n0, n1, nb, nowTime, parseNum } from '../app.ts';
import { COOK_CAT, RECIPES, type CookCat, type Recipe } from '../data/cookbook.ts';
import { portionOf, shareLabel, suggest } from '../logic/cook.ts';
import { dayBase, onClock } from '../logic/shift.ts';
import { dayMeals, MEALS, totals } from '../logic/store.ts';
import { amountBox, back, brings, dish, pcg, sect } from './parts.ts';
import { ic } from './icons.ts';
import { slideThumbs } from './motion.ts';
import { slotName } from './fuel.ts';
import { dayFuel, mealSlots } from './state.ts';

type Cat = CookCat | 'all';
type Sort = 'az' | 'prot' | 'kcal';
const CATS: [Cat, string][] = [['all', 'Toate'], ['dejun', 'Dejun'], ['pranz', 'Prânz'], ['gustare', 'Gustări'], ['desert', 'Dulci']];
const SORTS: [Sort, string][] = [['az', 'A–Z'], ['prot', 'Mai proteice'], ['kcal', 'Mai ușoare']];
let cat: Cat = 'all';
let sort: Sort = 'az';
let query = '';

/** Without diacritics and case, so "salata" finds "Salată". */
const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Protein per 100 kcal: how much of the day's protein a recipe brings for its calories. */
const density = (r: Recipe) => (r.p * 100) / r.kcal;

function listed(): Recipe[] {
  const q = fold(query.trim());
  const list = RECIPES.filter((r) => (cat === 'all' || r.cat === cat) && (!q || fold(`${r.name} ${r.ing.join(' ')}`).includes(q)));
  if (sort === 'prot') return list.sort((a, b) => density(b) - density(a));
  if (sort === 'kcal') return list.sort((a, b) => a.kcal / Math.max(1, a.pieces) - b.kcal / Math.max(1, b.pieces));
  return list.sort((a, b) => a.name.localeCompare(b.name, 'ro'));
}

const per = (r: Recipe) => (r.pieces > 1 ? `${r.pieces} × ${nb(n0(r.kcal / r.pieces), 'kcal')}` : COOK_CAT[r.cat]);

function rowsHtml() {
  const list = listed();
  return list.length
    ? list.map((r) => `<button class="row recipe" data-cook="${r.id}">${foodArt(r.name, r.ing)}<span><b>${esc(r.name)}</b><small>${per(r)}</small></span><em>${nb(n0(r.kcal), 'kcal')}<small>${nb(n0(r.p), 'g')} proteine</small></em></button>`).join('')
    : '<p class="hint pad">Nicio rețetă găsită. Caută după nume sau după un ingredient: ton, ovăz, cottage.</p>';
}

/** "Ce gătesc acum?" (2026-11-16): the recipe that fits the next meal best, at its portion, plus two more. The meal's
 *  share is what is left of the day over the meals not eaten yet. */
function suggestCard(): string {
  const s = ctx.get(), d = ctx.today();
  const t = dayFuel(d), sum = totals(dayMeals(s, d));
  const slots = Math.max(1, mealSlots(d).times.length || 4);
  const eaten = dayMeals(s, d).slice(0, slots).filter((m) => m.length).length;
  const left = Math.max(1, slots - eaten);
  const kcal = (t.kcal - sum.kcal) / left, p = Math.max(0, t.p - sum.p) / left;
  const day = Math.floor(Date.parse(`${d}T12:00:00Z`) / 864e5);
  const picks = suggest(RECIPES, kcal, p, new Date().getHours(), day);
  const [a, ...more] = picks;
  if (!a) return `<section class="card"><h2>Ce gătesc acum?</h2><p>Ai mâncat caloriile de azi. Dacă ți-e foame, o salată sau legume nu strică nimic.</p></section>`;
  const share = (x: typeof a) => esc(shareLabel(x.r, x.share));
  return `<section class="card"><h2>Ce gătesc acum?</h2>
    <p class="hint">Pentru masa următoare mai ai cam ${nb(n0(kcal), 'kcal')} și ${nb(n0(p), 'g')} de proteine.</p>
    <button class="big-dish" data-cook="${a.r.id}" data-cshare0="${a.share}">${foodArt(a.r.name, a.r.ing, 'big')}
      <b>${esc(a.r.name)}</b><small>${share(a)}, ${nb(n0(a.kcal), 'kcal')}</small>${pcg({ p: a.p, c: a.r.c * a.share, f: a.r.f * a.share })}</button>
    <button class="primary wide" data-cook="${a.r.id}" data-cshare0="${a.share}">Vezi rețeta</button>
    ${more.length ? `<div class="recs">${more.map((x) => dish(esc(x.r.name), `${share(x)}, ${nb(n0(x.p), 'g')} proteine`, nb(n0(x.kcal), 'kcal'), `data-cook="${x.r.id}" data-cshare0="${x.share}"`)).join('')}</div>` : ''}</section>`;
}

export function cookHtml(): string {
  return `${back()}
  ${suggestCard()}
  ${sect('Toate rețetele', `${RECIPES.length}, din Cookbook 1.0 și 2.0`)}
  <div class="find">${ic('search')}<label class="sr" for="cq">Caută o rețetă</label><input id="cq" type="search" placeholder="Caută: pui, ton, ovăz, clătite" value="${esc(query)}" autocomplete="off" enterkeyhint="search"></div>
  <div class="seg">${CATS.map(([k, l]) => `<button data-ccat="${k}" class="${cat === k ? 'on' : ''}" aria-pressed="${cat === k}">${l}</button>`).join('')}</div>
  <div class="chips">${SORTS.map(([k, l]) => `<button data-csort="${k}" class="${sort === k ? 'on' : ''}" aria-pressed="${sort === k}">${l}</button>`).join('')}</div>
  <section class="list" id="cook-list">${rowsHtml()}</section>
  <p class="hint">Macronutrienții sunt cei din cărți, pentru toată rețeta, verificați cu 4/4/9 kcal pe gram. Rețetele marcate „estimat” aveau cifrele ilizibile în PDF și sunt calculate din ingrediente. Produsele de marcă diferă: pentru precizie, cântărește ingredientele crude și notează-le separat.</p>`;
}

/* ---------- One recipe ---------- */

let open: Recipe | null = null;
let share = 1;
let slot = 0;

/** The meal slots Azi shows today, so the recipe lands where the user expects it. */
function slotsToday() {
  const n = Math.max(1, Math.min(MEALS.length, mealSlots(ctx.today()).times.length || 4));
  return MEALS.slice(0, n).map((_, i) => slotName(ctx.today(), i));
}

/** The last meal whose time has come; on a night shift the clock of the day starts with its first meal. */
function nowSlot() {
  const { times } = mealSlots(ctx.today()), base = dayBase(times[0] ?? '08:00'), now = onClock(nowTime(), base);
  return Math.min(times.reduce((at, t, i) => (onClock(t, base) <= now ? i : at), 0), slotsToday().length - 1);
}

function preview(r: Recipe) {
  const e = portionOf(r, share);
  const t = dayFuel(ctx.today());
  const sum = totals(dayMeals(ctx.get(), ctx.today()));
  const left = t.kcal - sum.kcal - e.kcal;
  return brings('cook', e, t, `${esc(shareLabel(r, share).replace(/^./, (x) => x.toUpperCase()))}. ${left >= 0 ? `După ea mai ai ${nb(n0(left), 'kcal')} azi.` : `Cu ea treci ${nb(n0(-left), 'kcal')} peste ținta de azi.`}`);
}

function amountHtml(r: Recipe) {
  if (r.pieces > 1) {
    const n = Math.round(share * r.pieces * 100) / 100;
    return amountBox({ less: 'data-cstep="-1"', more: 'data-cstep="1"', input: `id="cn" value="${String(n).replace('.', ',')}"`, label: '<span class="sr">Bucăți</span>', unit: `<span class="unit">din ${r.pieces} ${de(r.pieces)}bucăți</span>` });
  }
  const opts: [string, number][] = [['¼', 0.25], ['⅓', 1 / 3], ['½', 0.5], ['¾', 0.75], ['Toată', 1]];
  return `<div class="seg">${opts.map(([l, v]) => `<button data-cshare="${v}" class="${Math.abs(v - share) < 0.01 ? 'on' : ''}" aria-pressed="${Math.abs(v - share) < 0.01}">${l}</button>`).join('')}</div>`;
}

function addBox(r: Recipe) {
  const slots = slotsToday();
  return `${amountHtml(r)}
    <div id="cpv">${preview(r)}</div>
    <h3>La ce masă</h3>
    <div class="seg">${slots.map((m, i) => `<button data-cslot="${i}" class="${i === slot ? 'on' : ''}" aria-pressed="${i === slot}">${esc(m)}</button>`).join('')}</div>
    <button class="primary wide" data-cadd>Adaugă la ${esc((slots[slot] ?? 'masă').toLowerCase())}</button>`;
}

/** Only the part that changed is redrawn, so the sheet does not jump back to the top. */
function paintBox(first = false) {
  const box = document.querySelector<HTMLElement>('#cbox'), r = open;
  if (!box || !r) return;
  box.innerHTML = addBox(r);
  afterRender(box, first);
  slideThumbs(box, first);
  const input = box.querySelector<HTMLInputElement>('#cn'), out = box.querySelector<HTMLElement>('#cpv');
  input?.addEventListener('input', () => {
    const v = parseNum(input.value);
    if (v > 0 && out) { share = Math.min(r.pieces * 4, v) / r.pieces; out.innerHTML = preview(r); afterRender(out, false); }
  });
}

function recipeSheet(r: Recipe) {
  const num = (v: number, l: string) => `<div><b>${n0(v)}</b><small>${l}</small></div>`;
  ctx.open(`<div class="rec-h">${foodArt(r.name, r.ing, 'big')}<h2>${esc(r.name)}</h2>
    <p class="hint">${COOK_CAT[r.cat]}, din Cookbook ${r.book} de Nicolas Aesthetics${r.est ? ', cu macronutrienți estimați' : ''}</p></div>
    <div class="mac4">${num(r.kcal, 'kcal')}${num(r.p, 'proteine')}${num(r.c, 'carbo')}${num(r.f, 'grăsimi')}</div>
    <p class="hint">${r.pieces > 1 ? `Toată rețeta, ${r.pieces} ${de(r.pieces)}bucăți. O bucată are ${nb(n0(r.kcal / r.pieces), 'kcal')} și ${nb(n1(r.p / r.pieces), 'g')} proteine.` : 'Pentru toată rețeta, în grame.'} Fibrele nu sunt scrise în carte, așa că nu intră în totalul zilei.</p>
    <h3>Ingrediente</h3><ul class="plain">${r.ing.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3>Cum se face</h3><ol class="steps">${r.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
    <h3>Cât ai mâncat din ea</h3>
    <div id="cbox"></div>`, r.name);
  paintBox(true);
}

function addToday(r: Recipe) {
  if (!(share > 0)) { ctx.toast('Alege cât ai mâncat.'); return; }
  const s = ctx.get(), d = ctx.today();
  const before = s.days[d];
  const days = dayMeals(s, d).map((m) => [...m]);
  const e = portionOf(r, share);
  days[slot]?.push(e);
  s.days[d] = days;
  ctx.commit(); ctx.close(); ctx.render();
  ctx.toast(`${r.name} adăugat la ${slotName(d, slot).toLowerCase()}, ${n0(e.kcal)} kcal.`, () => { if (before) s.days[d] = before; else delete s.days[d]; ctx.commit(); ctx.render(); });
}

function refreshList() {
  const el = document.querySelector('#cook-list');
  if (el) el.innerHTML = rowsHtml();
}

/** The chosen filter, without drawing the screen again: the keyboard and the place in the list stay. */
function choose(el: HTMLElement) {
  el.parentElement?.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', String(b === el)); });
  if (el.parentElement?.parentElement) slideThumbs(el.parentElement.parentElement, false);
  refreshList();
}

export function cookAction(el: HTMLElement): boolean {
  const d = el.dataset;
  if (d['cook']) {
    open = RECIPES.find((r) => r.id === d['cook']) ?? null;
    if (!open) return true;
    share = d['cshare0'] ? Number(d['cshare0']) : open.pieces > 1 ? 1 / open.pieces : 1;
    slot = nowSlot();
    recipeSheet(open);
    return true;
  }
  if (d['ccat']) { cat = CATS.find(([k]) => k === d['ccat'])?.[0] ?? 'all'; choose(el); return true; }
  if (d['csort']) { sort = SORTS.find(([k]) => k === d['csort'])?.[0] ?? 'az'; choose(el); return true; }
  if (!open) return false;
  if (d['cshare']) { share = Number(d['cshare']); paintBox(); return true; }
  if (d['cstep']) { const n = Math.round(share * open.pieces) + Number(d['cstep']); share = Math.max(1, Math.min(open.pieces * 4, n)) / open.pieces; paintBox(); return true; }
  if (d['cslot']) { slot = Number(d['cslot']); paintBox(); return true; }
  if (d['cadd'] != null) { addToday(open); return true; }
  return false;
}

export function cookInput(t: HTMLInputElement) {
  if (t.id !== 'cq') return;
  query = t.value;
  refreshList();
}
