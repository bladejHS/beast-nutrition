/* Logging food: search, amount, and back to the search for the next food, so a meal is one sheet, not four. */
import { afterRender, ctx, de, esc, inField, n0, n1, nb, parseAmount, parseNum } from '../app.ts';
import { loadFoods, search, searchExact, type Food } from '../logic/foods.ts';
import { frequentFoods, remember } from '../logic/frequent.ts';
import { byBarcode, CHECK, searchBranded, searchOffDe, searchOffEu, searchOffRo, searchOffWorld, searchUsdaBrands, type Found, type Hits } from '../logic/packs.ts';
import { dayMeals, entryFrom, totals, type Entry } from '../logic/store.ts';
import { openAi } from './ai.ts';
import { foodArt } from './foodart.ts';
import { ic, type IconName } from './icons.ts';
import { openLabelScan } from './label.ts';
import { amountAsked, MOST_G } from './entryedit.ts';
import { slotName } from './fuel.ts';
import { openFoodEditor } from './mine.ts';
import { haptic, slideThumbs } from './motion.ts';
import { amountBox, brew, brings, dish } from './parts.ts';
import { openScanner } from './scanner.ts';
import { dayFuel, mealSlots } from './state.ts';

let meal = 0;
let logDate = '';
let added: Entry[] = [];
let searchTimer = 0;
let searchRun = 0;
/** What the list under the search shows before anything is typed (2026-12-14, the board's Quick add). */
type View = 'pop' | 'rec' | 'mine';
const VIEWS: [View, string][] = [['pop', 'Populare'], ['rec', 'Recente'], ['mine', 'Ale mele']];
let view: View = 'pop';
const shown = new Map<string, Food>();

const mealName = (i: number) => slotName(logDate, i);
const toMeal = () => `Adaugă la ${esc(mealName(meal).toLowerCase())}`;

/** What kind of food it is; the shelf it comes from is in the title of the group. */
const kindOf = (f: Food) => `${f.cat.split(' · ')[0] ?? ''}${(f.fl ?? 0) & (CHECK.confirmed | CHECK.read) ? ', verificat cu eticheta' : ''}`;

/** A food the search found; its numbers are for 100 g. */
function foodRow(f: Food) {
  shown.set(f.id, f);
  return `<button class="row" data-food="${esc(f.id)}"><span><b>${esc(f.name)}</b><small>${esc(kindOf(f))}</small></span><em>${nb(n0(f.kcal), 'kcal')}<small>${nb(n0(f.p), 'g')} proteine</small></em></button>`;
}

/** The grams last eaten of a food, from the journal: a recent food can then go in with one tap. */
function lastGrams(f: Food): number | null {
  const days = ctx.get().days;
  for (const d of Object.keys(days).sort().reverse()) for (const list of days[d] ?? []) for (const e of [...list].reverse()) if (e.name === f.name && e.g > 0) return e.g;
  return null;
}

/** A food already eaten: the row opens its amount, the button adds the grams of the last time. */
function knownRow(f: Food, times = 0) {
  const g = lastGrams(f);
  shown.set(f.id, f);
  return `<div class="known"><button class="row" data-food="${esc(f.id)}">${foodArt(f.name, [f.name])}<span><b>${esc(f.name)}</b><small>${times ? `de ${times} ${de(times)}ori, ` : ''}${nb(n0(f.kcal), 'kcal')} la\u00a0100\u00a0g</small></span></button>${g ? `<button class="chip" data-qadd="${esc(f.id)}" data-qg="${g}" aria-label="Adaugă ${n0(g)} g ${esc(f.name)}">${ic('plus')}${nb(n0(g), 'g')}</button>` : ''}</div>`;
}

/** What is left of the day, in the only two numbers that decide what to pick next. */
function leftLine() {
  const t = dayFuel(logDate);
  const sum = totals(dayMeals(ctx.get(), logDate));
  const kcal = t.kcal - sum.kcal, p = t.p - sum.p;
  return kcal >= 0 ? `Mai ai ${nb(n0(kcal), 'kcal')}${p > 0 ? ` și ${nb(n0(p), 'g')} de proteine` : ''} ${logDate === ctx.today() ? 'azi' : 'în ziua aceea'}.` : `Ești cu ${nb(n0(-kcal), 'kcal')} peste țintă.`;
}

/** The chosen button of a switch, without drawing the sheet again: what was typed and the place in the list stay. */
function choose(sel: string, isOn: (b: HTMLElement) => boolean) {
  document.querySelectorAll<HTMLElement>(`#sheet .seg > ${sel}`).forEach((b) => { const on = isOn(b); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const box = document.querySelector('#sheet .sh');
  if (box) slideThumbs(box, false);
}

/** While something is searched, only the results stay under the field. */
const searching = (on: boolean) => document.querySelector('.kadd')?.classList.toggle('busy', on);

function showRecent() {
  const res = document.querySelector('#res');
  if (!res) return;
  searching(false);
  shown.clear();
  const s = ctx.get();
  if (view === 'mine') {
    res.innerHTML = s.custom.length
      ? `<div class="list">${s.custom.map((f) => knownRow(f)).join('')}</div><button class="ghost wide" data-mine="list">Modifică alimentele mele</button>`
      : '<p class="hint">Niciun aliment salvat încă. Apasă Manual și scrie valorile de pe etichetă: îl găsești apoi aici.</p>';
    return;
  }
  const all = [...s.custom, ...s.recent.filter((r) => !s.custom.some((c) => c.id === r.id))];
  const top = view === 'pop' ? frequentFoods(s.days, all, ctx.today()) : [];
  const rows = top.length ? top.map((t) => knownRow(t.food, t.n)) : all.slice(0, 20).map((f) => knownRow(f));
  res.innerHTML = rows.length
    ? `<div class="list">${rows.join('')}</div><p class="hint">${top.length ? 'Cele mai adăugate în ultimele 90 de zile. ' : ''}Butonul din dreapta adaugă porția de data trecută.</p>`
    : '<p class="hint">Peste 21.000 de alimente simple, mâncăruri românești și meniuri de restaurant, plus 3,4 milioane de produse cu cod de bare din toate țările. Caută în română, după nume sau după marcă.</p>';
}

/** How many rows of a group show at once. */
const FIRST = 8;
/** A group of results; what is past the first rows waits behind one tap, so the next groups stay within reach. */
function group(title: string, foods: Food[]): string {
  if (!foods.length) return '';
  const rows = foods.map((f) => foodRow(f));
  const cut = rows.length > FIRST + 2 ? FIRST : rows.length;
  const rest = rows.slice(cut);
  return `<h3>${title}</h3><div class="list">${rows.slice(0, cut).join('')}</div>${rest.length ? `<details class="sub more" data-more="${title}"><summary><b>Încă ${rest.length}</b></summary><div class="list">${rest.join('')}</div></details>` : ''}`;
}

/** One search for everything: foods first (instant, from the app's files), then each shelf of products as it answers,
 *  the Romanian one first, then Open Food Facts online, which is slower, can fail and only adds to the list. */
async function runSearch(q: string) {
  const res = document.querySelector<HTMLElement>('#res');
  const run = ++searchRun;
  if (!res) return;
  if (q.trim().length < 2) { showRecent(); return; }
  searching(true);
  shown.clear();
  const wait = (text: string) => `<p class="hint" role="status">${text}</p>`;
  /** New results only join at the end; a group the user has opened stays open. */
  const paint = (html: string) => {
    const open = new Set([...res.querySelectorAll<HTMLElement>('details[open]')].map((d) => d.dataset['more']));
    res.innerHTML = html;
    res.querySelectorAll<HTMLDetailsElement>('details').forEach((d) => { if (open.has(d.dataset['more'])) d.open = true; });
  };
  let all: Food[] = ctx.get().custom;
  try { all = [...all, ...await loadFoods()]; } catch { /* brands can still answer */ }
  if (run !== searchRun) return;
  // exact words first; a typo is forgiven only after the brands had their say, so "quark" is not Quarter Pounder
  const plain = searchExact(all, q);
  let local = group('Alimente', plain);
  if (q.trim().length < 3) { paint(local || group('Poate te referi la', search(all, q)) || wait('Nimic găsit încă. Mai scrie câteva litere.')); return; }
  const loading = `${wait('Caut și în produsele de marcă…')}<div class="list">${'<div class="skel s-row"></div>'.repeat(3)}</div>`;
  paint(local + loading);
  const quiet = (job: Promise<Hits>) => job.catch(() => null);
  const shelves: [string, Promise<Hits | null>][] = [
    ['Produse din România', quiet(searchOffRo(q, undefined, 25))],
    ['Produse din Germania (Lidl, Kaufland)', quiet(searchOffDe(q, undefined, 25))],
    ['Produse din Europa (Carrefour, Auchan, Mega Image)', quiet(searchOffEu(q, undefined, 25))],
    ['Produse din restul lumii', quiet(searchOffWorld(q, undefined, 25))],
    ['Produse USDA', quiet(searchUsdaBrands(q, undefined, 25))],
  ];
  const misspelt: [string, Food[]][] = [], close: Food[] = [], loose: Food[] = [];
  let found = 0, brands = 0;
  for (const [title, job] of shelves) {
    const hits = await job;
    if (run !== searchRun) return;
    if (!hits) continue;
    (hits.loose ? loose : close).push(...hits.near);
    if (hits.typo) { misspelt.push([title, hits.foods]); continue; }
    found += hits.total;
    brands += hits.foods.length;
    local += group(title, hits.foods);
    paint(local + loading);
  }
  if (found > brands) local += `<p class="hint">${found.toLocaleString('ro-RO')} ${de(found)}produse de marcă găsite. Adaugă marca sau tipul ca să restrângi.</p>`;
  // a word one letter off, or half of what was asked, counts only when nothing matches as typed
  const none = !plain.length && !found;
  if (none) local += misspelt.map(([title, foods]) => group(title, foods)).join('');
  local += group('Asemănătoare', [...close, ...(none ? loose : [])].slice(0, 25));
  if (!local) local = group('Poate te referi la', search(all, q));
  paint(`${local}${wait('Caut și în Open Food Facts…')}`);
  const off = await searchBranded(q).catch(() => null);
  if (run !== searchRun) return;
  paint(local + group('Open Food Facts, online', off?.filter((f) => !shown.has(f.id)) ?? []) || wait('Nimic găsit. Încearcă și în engleză, scanează codul sau introdu valorile manual.'));
}

/** The day's meals: its slots, and any slot that already has food. */
function mealSeg() {
  const sl = mealSlots(logDate);
  const last = dayMeals(ctx.get(), logDate).reduce((a, m, i) => (m.length ? i : a), -1);
  const n = Math.max(sl.times.length, last + 1, meal + 1);
  return `<div class="seg" role="group" aria-label="Masa">${Array.from({ length: n }, (_, i) => `<button class="${i === meal ? 'on' : ''}" aria-pressed="${i === meal}" data-lmeal="${i}">${esc(mealName(i))}${sl.times[i] ? `<small>${esc(sl.times[i] ?? '')}</small>` : ''}</button>`).join('')}</div>`;
}

/** What the day already holds; a tap moves the adding to that meal. */
function dayLog() {
  const rows = dayMeals(ctx.get(), logDate).flatMap((list, i) => (list.length ? [dish(esc(mealName(i)), esc(list.map((e) => e.name).join(', ')), nb(n0(totals([list]).kcal), 'kcal'), `data-lmeal="${i}"`)] : []));
  return rows.length ? `<div class="klog"><h3>${logDate === ctx.today() ? 'Azi până acum' : 'Notat în ziua aceea'}</h3><div class="recs">${rows.join('')}</div></div>` : '';
}

function searchSheet() {
  const way = (icon: IconName, label: string, attr: string) => `<button ${attr}><span>${ic(icon)}</span>${label}</button>`;
  ctx.open(`<div class="kadd"><h2>Adaugă mâncare</h2>
    ${added.length ? `<p class="added">${ic('check')}<span>Adăugat: ${added.map((e) => `${esc(e.name)}, ${nb(n0(e.g), 'g')}`).join('; ')}</span></p>` : ''}
    ${mealSeg()}
    <p class="hint">${leftLine()}</p>
    <div class="find">${ic('search')}<label class="sr" for="q">Caută un aliment</label><input id="q" type="search" placeholder="Caută un aliment sau o marcă" autocomplete="off" enterkeyhint="search"></div>
    <div class="ways">${way('scan', 'Cod de bare', 'data-scan')}${way('label', 'Etichetă', 'data-label-new')}${way('spark', 'Cu AI', 'data-ai')}${way('edit', 'Manual', 'data-manual')}</div>
    <div class="seg">${VIEWS.map(([v, l]) => `<button class="${view === v ? 'on' : ''}" aria-pressed="${view === v}" data-lview="${v}">${l}</button>`).join('')}</div>
    <div id="res"></div>
    ${dayLog()}
    ${added.length ? '<button class="primary wide stick" data-close>Gata</button>' : ''}</div>`, 'Adaugă mâncare');
  showRecent();
  if (matchMedia('(hover: hover)').matches) document.querySelector<HTMLInputElement>('#q')?.focus();
}

export function openAdd(date: string, i: number) {
  logDate = date; meal = i; added = [];
  searchSheet();
}

/** Straight to the scanner, for a meal of a day. */
export function scanInto(date: string, i: number) {
  logDate = date; meal = i; added = [];
  openBarcode();
}

function perHundred(f: Food) {
  const fiber = f.noFiber ? 'fibre nedeclarate' : f.fiber > 0 ? `fibre ${nb(n1(f.fiber), 'g')}` : '';
  const parts = [fiber, f.sugar > 0 ? `zahăr ${nb(n1(f.sugar), 'g')}` : '', f.sodium > 0 ? `sare ${nb(n1((f.sodium * 2.5) / 1000), 'g')}` : ''].filter(Boolean);
  return `La 100 g: ${nb(n0(f.kcal), 'kcal')}${parts.length ? `, ${parts.join(', ')}` : ''}.`;
}

/** Grams or servings, remembered between foods (2026-11-28, the user: "dacă adaug pe porție vreau să trec direct
 *  numărul de porții, nu gramajul"). */
const UNIT_KEY = 'beast-nutrition:by-serving';
const likesServings = () => { try { return localStorage.getItem(UNIT_KEY) !== '0'; } catch { return true; } };
const rememberUnit = (servings: boolean) => { try { localStorage.setItem(UNIT_KEY, servings ? '1' : '0'); } catch { /* storage blocked */ } };

/** Writes foods into the chosen meal; gives back what undoes it. */
function putIn(entries: Entry[]): () => void {
  const s = ctx.get();
  const before = s.days[logDate];
  const days = dayMeals(s, logDate).map((m) => [...m]);
  days[meal]?.push(...entries);
  s.days[logDate] = days;
  added.push(...entries);
  haptic('success');
  const ids = new Set(entries.map((e) => e.id));
  return () => { if (before) s.days[logDate] = before; else delete s.days[logDate]; added = added.filter((e) => !ids.has(e.id)); ctx.commit(); ctx.render(); searchSheet(); };
}

/** Keeps the food in the recent ones, without pushing out those eaten often. */
function keepRecent(f: Food) {
  const s = ctx.get();
  s.recent = remember(s.recent, f, new Set(frequentFoods(s.days, [...s.custom, ...s.recent], logDate, { max: 30 }).map((x) => x.food.name)));
}

/** What is known about a product's numbers, in the words of someone holding the pack. */
function trust(f: Food): string {
  const fl = f.fl ?? 0;
  if (fl & CHECK.odd) return '<p class="warn">Caloriile și macronutrienții din baza de date nu se potrivesc între ele. Compară cu eticheta înainte să adaugi.</p>';
  const said = f.source === 'home' ? 'Rețetă de casă, calculată din ingrediente: a ta poate ieși puțin altfel.'
    : fl & CHECK.confirmed ? 'Valori verificate cu poza etichetei.'
    : fl & CHECK.read ? 'Valori citite de pe poza etichetei.'
    : fl & CHECK.derived ? 'O valoare lipsea și e calculată din calorii.' : '';
  return `${said ? `<p class="hint">${said}</p>` : ''}${fl & CHECK.named ? '<p class="hint">Numele e citit de pe poza ambalajului.</p>' : ''}`;
}

/** The food whose amount is on the sheet. */
let picked: Food | null = null;

/** `weighed`: the grams on the label of a product weighed in the shop. */
function openQuantity(f: Food, weighed = 0) {
  picked = f;
  // the food's own serving (its first portion that is not the whole pack), if it has one
  const serving = f.portions.find(([l]) => !/^tot pachetul/i.test(l)) ?? f.portions[0];
  const pg = serving?.[1] ?? 0;
  const portion = !serving ? '' : /\d\s*(g|ml)\b/.test(serving[0]) ? serving[0] : `${serving[0]}, ${n0(pg)} g`;
  let servings = !weighed && pg > 0 && likesServings();
  const t = dayFuel(logDate), eaten = totals(dayMeals(ctx.get(), logDate)).kcal;
  // 2026-11-29, the user: only grams or servings, no shortcut chips
  ctx.open(`<div class="food">${foodArt(f.name, [f.name], 'big')}<h2>${esc(f.name)}</h2>
    <p class="hint">${f.en && f.en !== f.name ? `${esc(f.en)}. ` : ''}${perHundred(f)}</p>
    ${trust(f)}${weighed ? `<p class="warn">Cod de la cântarul magazinului, ${nb(n0(weighed), 'g')}. Fiecare magazin are codurile lui: verifică dacă produsul și greutatea sunt ale tale.</p>` : ''}
    ${pg > 0 ? `<div class="seg q-unit"><button type="button" data-qu="s" class="${servings ? 'on' : ''}">Porții<small>${esc(portion)}</small></button><button type="button" data-qu="g" class="${servings ? '' : 'on'}">Grame</button></div>` : ''}
    ${amountBox({ less: 'data-step="-1"', more: 'data-step="1"', input: 'id="g"', label: '<span class="sr" id="qlab">Cantitate</span>', unit: '<span class="unit" id="qunit">g</span>' })}
    <div id="pv"></div>
    ${f.allergens ? `<p class="warn">Alergeni: ${esc(f.allergens)}</p>` : ''}
    <button class="primary wide" id="addgo">${toMeal()}</button>
    ${f.code && f.source !== 'mine' ? '<button class="ghost wide" data-fix>Corectează după etichetă</button>' : ''}
    <button class="ghost wide" data-back-search>Înapoi la căutare</button></div>`, esc(f.name));
  const input = document.querySelector<HTMLInputElement>('#g'), pv = document.querySelector<HTMLElement>('#pv');
  const unit = document.querySelector('#qunit'), label = document.querySelector('#qlab');
  if (!input || !pv || !unit || !label) return;
  /** What the field says, in grams. */
  const grams = () => (servings ? (parseNum(input.value) || 0) * pg : parseAmount(input.value) || 0);
  const paint = (first = false) => {
    const g = grams(), e = entryFrom(f, g), left = t.kcal - eaten - e.kcal;
    pv.innerHTML = brings('qty', e, t, `${servings ? `${nb(n0(g), 'g')} în total. ` : ''}${left >= 0 ? `Îți mai rămân ${nb(n0(left), 'kcal')}.` : `Treci cu ${nb(n0(-left), 'kcal')} peste țintă.`}`);
    afterRender(pv, first);
  };
  const unitWord = () => { unit.textContent = !servings ? 'grame' : (parseNum(input.value) || 0) <= 1 ? 'porție' : 'porții'; };
  const setUnit = (toServings: boolean, keep = true) => {
    const g = keep ? grams() : 0;
    servings = toServings;
    label.textContent = servings ? 'Număr de porții' : 'Cantitate în grame';
    choose('[data-qu]', (b) => (b.dataset['qu'] === 's') === servings);
    if (keep) input.value = servings ? inField(g / pg) : inField(g, 0);
    unitWord();
    paint(!keep);
  };
  // first value: one serving, or 100 g for a generic food
  input.value = servings ? '1' : String(weighed || (f.source === 'usda' || f.source === 'bls' ? 100 : pg || 100));
  setUnit(servings, false);
  input.addEventListener('input', () => { unitWord(); paint(); });
  document.querySelector('.q-unit')?.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest<HTMLButtonElement>('[data-qu]') : null;
    if (!b) return;
    const to = b.dataset['qu'] === 's';
    if (to !== servings) { rememberUnit(to); setUnit(to); }
  });
  document.querySelectorAll<HTMLButtonElement>('.amount [data-step]').forEach((b) => b.addEventListener('click', () => {
    const dir = Number(b.dataset['step']);
    // half a serving at a time, or 10 g
    input.value = servings ? inField(Math.max(0.5, Math.round(((parseNum(input.value) || 0) + dir * 0.5) * 2) / 2)) : String(Math.max(5, Math.round((parseAmount(input.value) || 0) + dir * 10)));
    haptic('light');
    unitWord(); paint();
  }));
  document.querySelector('#addgo')?.addEventListener('click', () => {
    const g = Math.round(grams() * 10) / 10;
    if (!(g > 0 && g <= MOST_G)) { ctx.toast(amountAsked(servings, g)); return; }
    // the serving stays on the entry, so editing it later can speak in servings too (entryedit.ts)
    putIn([{ ...entryFrom(f, g), ...(servings ? { pg } : {}) }]);
    keepRecent(f);
    ctx.commit(); ctx.render();
    searchSheet();
  });
}

/** The product whose values are being asked for: its code, and its name when a database knows it. */
let asked = { code: '', name: '' };

/** A food typed in from its label: saved in Alimentele mele (src/screens/mine.ts), then its amount for this meal. */
function openManual(code = '', name = '') {
  asked = { code, name };
  openFoodEditor({ code, name, then: (f) => openQuantity(f) });
}

/** A product with wrong numbers, corrected once from its label: the user's own version is then found first. */
function openFix(f: Food) {
  const serving = f.portions.find(([l]) => !/^tot pachetul/i.test(l))?.[1] ?? null;
  openFoodEditor({
    code: f.code ?? '', then: (x) => openQuantity(x),
    note: 'Sunt valorile din baza de date, la 100 g. Schimbă ce diferă de etichetă și salvează: data viitoare scanarea îți dă varianta ta.',
    draft: { name: f.name, kcal: f.kcal, p: f.p, c: f.c, f: f.f, fiber: f.noFiber ? null : f.fiber, sugar: f.sugar || null, portion: serving },
  });
}

/** No database has the values: the label can give them once, under this code. */
function askValues(code: string, name: string, offline: boolean) {
  asked = { code, name };
  const title = name || 'Produs negăsit';
  const why = name ? 'Codul e cunoscut, dar valorile lui nu le-a scris nimeni încă.'
    : offline ? 'Căutarea are nevoie de internet.' : `Codul ${esc(code)} nu e pe niciun raft din aplicație, nici în USDA, nici în Open Food Facts.`;
  ctx.open(`<h2>${esc(title)}</h2><p>${why} Le pui tu o singură dată, de pe etichetă, și rămân salvate.</p>
      <button class="primary wide" data-label>Scanează eticheta cu valorile</button>
      <button class="ghost wide" data-manual-code>Scriu valorile eu</button>
      <div class="btns"><button class="ghost" data-scan>Scanează din nou</button><button class="ghost" data-back-search>Înapoi la căutare</button></div>`, esc(title));
}

/** Scan, then the amount; a product no database knows can be saved once, by hand, under its code. */
function openBarcode() {
  openScanner((code) => void (async () => {
    ctx.open(`<h2>Caut produsul</h2>${brew(`Codul ${esc(code)}`)}`, 'Caut produsul');
    let found: Found | null = null, offline = false;
    try { found = await byBarcode(code, ctx.get().custom); } catch { offline = true; }
    if (found?.kind === 'food') openQuantity(found.food);
    else if (found?.kind === 'scale') openQuantity(found.food, found.grams);
    else askValues(code, found?.name ?? '', offline);
  })());
}

export function logAction(el: HTMLElement): boolean {
  const d = el.dataset;
  if (d['food']) { const f = shown.get(d['food']); if (f) openQuantity(f); return true; }
  if (d['qadd']) {
    const f = shown.get(d['qadd']);
    // 2026-11-29: data-qg, not data-g: the semaglutide screen's handler (glp1.ts) runs first and took every data-g button
    const g = Number(d['qg']);
    if (!f || !(g > 0)) return true;
    const undo = putIn([entryFrom(f, g)]);
    keepRecent(f);
    ctx.commit(); ctx.render(); searchSheet();
    ctx.toast(`${f.name}, ${n0(g)} g, adăugat.`, undo);
    return true;
  }
  if (d['ai'] != null) {
    // a photo or a description: the foods come back for a check, then go in together, with one undo for all
    openAi({
      meal: mealName(meal),
      back: searchSheet,
      add: (entries) => {
        const undo = putIn(entries);
        ctx.commit(); ctx.render(); searchSheet();
        ctx.toast(`${entries.length} ${entries.length === 1 ? 'aliment adăugat' : 'alimente adăugate'}.`, undo);
      },
    });
    return true;
  }
  if (d['manual'] != null) { openManual(); return true; }
  if (d['manualCode'] != null) { openManual(asked.code, asked.name); return true; }
  if (d['fix'] != null) { if (picked) openFix(picked); return true; }
  // 2026-11-28: the values read from a photo of the label fill the form; the user checks them and saves
  if (d['label'] != null || d['labelNew'] != null) {
    if (d['label'] == null) asked = { code: '', name: '' };
    const { code, name } = asked;
    openLabelScan(code, (draft) => openFoodEditor({ code, name, draft: draft ?? undefined, then: (f) => openQuantity(f) }));
    return true;
  }
  if (d['scan'] != null) { openBarcode(); return true; }
  if (d['lmeal'] != null) { meal = Number(d['lmeal']); choose('[data-lmeal]', (b) => Number(b.dataset['lmeal']) === meal); return true; }
  const next = VIEWS.find(([v]) => v === d['lview'])?.[0];
  if (next) {
    view = next;
    const q = document.querySelector<HTMLInputElement>('#q');
    if (q) q.value = '';
    searchRun++;
    choose('[data-lview]', (b) => b.dataset['lview'] === view);
    showRecent();
    return true;
  }
  if (d['backSearch'] != null) { searchSheet(); return true; }
  return false;
}

export function logInput(t: HTMLInputElement) {
  if (t.id !== 'q') return;
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void runSearch(t.value), 250);
}
