/* Logging food: search, amount, and back to the search for the next food, so a meal is one sheet, not four. */
import { ctx, esc, n0, n1, nb, parseNum } from '../app.ts';
import { byBarcode, loadFoods, search, searchBranded, searchExact, searchOffDe, searchOffEu, searchOffRo, searchOffWorld, searchUsdaBrands, type Food } from '../logic/foods.ts';
import { dayMeals, entryFrom, MEALS, totals, type Entry } from '../logic/store.ts';
import { dayFuel, mealSlots } from './state.ts';
import { openScanner } from './scanner.ts';
import { openFoodEditor } from './mine.ts';
import { openLabelScan } from './label.ts';
import { openAi } from './ai.ts';
import { frequentFoods, remember } from '../logic/frequent.ts';

let meal = 0;
let logDate = '';
let added: Entry[] = [];
let searchTimer = 0;
let searchRun = 0;
/** What the list under the search shows before anything is typed (2026-12-14, the board's Quick add). */
let view: 'pop' | 'rec' | 'mine' = 'pop';
const shown = new Map<string, Food>();

function foodRow(f: Food, times = 0) {
  shown.set(f.id, f);
  return `<button class="row" data-food="${esc(f.id)}"><span><b>${esc(f.name)}</b><small>${times ? `de ${times} ori · ` : ''}${esc(f.cat)}</small></span><em>${nb(n0(f.kcal), 'kcal')}<small>${nb(n0(f.p), 'g')} proteine</small></em></button>`;
}

/** The grams last eaten of a food, from the journal: a recent food can then go in with one tap. */
function lastGrams(f: Food): number | null {
  const days = ctx.get().days;
  for (const d of Object.keys(days).sort().reverse()) for (const meal of days[d] ?? []) for (const e of [...meal].reverse()) if (e.name === f.name && e.g > 0) return e.g;
  return null;
}

/** A recent food with a one-tap add at the grams last eaten, next to the row that opens the amount. */
function recentRow(f: Food, times = 0) {
  const g = lastGrams(f);
  return g ? `<div class="rrow">${foodRow(f, times)}<button class="qadd" data-qadd="${esc(f.id)}" data-qg="${g}" aria-label="Adaugă ${n0(g)} g ${esc(f.name)}">+ ${n0(g)} g</button></div>` : foodRow(f);
}

/** What is left of the day, in the only two numbers that decide what to pick next. */
function leftLine() {
  const t = dayFuel(logDate);
  const sum = totals(dayMeals(ctx.get(), logDate));
  const kcal = t.kcal - sum.kcal, p = t.p - sum.p;
  return kcal >= 0 ? `Mai ai ${nb(n0(kcal), 'kcal')}${p > 0 ? ` și ${nb(n0(p), 'g')} proteine` : ''} azi.` : `Ești cu ${nb(n0(-kcal), 'kcal')} peste țintă.`;
}

function showRecent() {
  const res = document.querySelector('#res');
  if (!res) return;
  shown.clear();
  document.querySelectorAll<HTMLElement>('[data-lview]').forEach((b) => b.classList.toggle('on', b.dataset['lview'] === view));
  const s = ctx.get();
  const all = [...s.custom, ...s.recent.filter((r) => !s.custom.some((c) => c.id === r.id))];
  if (view === 'mine') {
    res.innerHTML = `<h3>Alimentele mele</h3>${s.custom.map((f) => recentRow(f)).join('') || '<p class="hint pad">Niciun aliment salvat încă. Adaugă-l manual, cu valorile de pe etichetă.</p>'}<button class="ghost wide" data-mine="list">Gestionează alimentele mele</button>`;
    return;
  }
  const top = frequentFoods(s.days, all, ctx.today());
  const rows = view === 'pop' && top.length
    ? `<h3>Adăugate frecvent · ultimele 90 de zile</h3>${top.map((t) => recentRow(t.food, t.n)).join('')}`
    : all.length ? `<h3>Alimente recente</h3>${all.slice(0, 20).map((f) => recentRow(f)).join('')}` : '';
  res.innerHTML = rows ? `<p class="hint">O atingere pe + adaugă porția de data trecută.</p>${rows}` : '<p class="hint pad">Peste 13.000 de alimente și 3,5 milioane de produse de marcă: rafturile din România, Germania, restul Europei și din toate celelalte țări, plus USDA. Poți căuta în română.</p>';
}

/** One search for everything: foods first (instant, from the app's files), then the Romanian shelf and USDA brands,
 *  then Open Food Facts online, which is slower, can fail and only adds to the list. */
async function runSearch(q: string) {
  const res = document.querySelector('#res');
  const run = ++searchRun;
  if (!res) return;
  if (q.trim().length < 2) { showRecent(); return; }
  shown.clear();
  const list = (title: string, foods: Food[] | undefined) => (foods?.length ? `<h3>${title}</h3>${foods.map(foodRow).join('')}` : '');
  let all: Food[] = ctx.get().custom;
  try { all = [...all, ...await loadFoods()]; } catch { /* brands can still answer */ }
  if (run !== searchRun) return;
  // exact words first; a typo is forgiven only after the brands had their say, so "quark" is not Quarter Pounder
  const plain = searchExact(all, q);
  const foods = list('Alimente', plain);
  if (q.trim().length < 3) { res.innerHTML = foods || list('Poate te referi la', search(all, q)) || '<p class="hint pad">Nimic găsit.</p>'; return; }
  res.innerHTML = `${foods}<p class="hint pad">Caut și în produsele de marcă…</p><div class="skel s-row"></div><div class="skel s-row"></div><div class="skel s-row"></div>`;
  const [ro, de, eu, world, usda] = await Promise.all([searchOffRo(q, undefined, 25).catch(() => null), searchOffDe(q, undefined, 25).catch(() => null), searchOffEu(q, undefined, 25).catch(() => null), searchOffWorld(q, undefined, 25).catch(() => null), searchUsdaBrands(q).catch(() => null)]);
  if (run !== searchRun) return;
  const shelves = [ro, de, eu, world, usda];
  const close = shelves.flatMap((x) => x?.near ?? []).slice(0, 25);
  const found = shelves.reduce((a, x) => a + (x?.total ?? 0), 0), brands = shelves.reduce((a, x) => a + (x?.foods.length ?? 0), 0);
  const more = found > brands ? `<p class="hint pad">${found.toLocaleString('ro-RO')} produse de marcă găsite. Adaugă marca sau tipul ca să restrângi.</p>` : '';
  const typo = plain.length || brands || close.length ? [] : search(all, q);
  const local = `${foods}${list('Produse din România', ro?.foods)}${list('Produse din Germania (Lidl, Kaufland)', de?.foods)}${list('Produse din Europa (Carrefour, Auchan, Mega Image…)', eu?.foods)}${list('Produse din restul lumii', world?.foods)}${list('Produse USDA', usda?.foods)}${more}${list('Asemănătoare', close)}${list('Poate te referi la', typo)}`;
  res.innerHTML = `${local}<p class="hint pad">Caut și în Open Food Facts…</p>`;
  const off = await searchBranded(q).catch(() => null);
  if (run !== searchRun) return;
  const seen = new Set([...(ro?.foods ?? []), ...(de?.foods ?? []), ...(eu?.foods ?? []), ...(world?.foods ?? []), ...close].map((f) => f.id));
  const extra = list('Open Food Facts, online', off?.filter((f) => !seen.has(f.id)));
  res.innerHTML = local + extra || '<p class="hint pad">Nimic găsit. Încearcă și în engleză, scanează codul sau introdu valorile manual.</p>';
}

const ICO = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const QI = {
  pop: ICO('<path fill="currentColor" d="M12.5 2c.6 3.6 5.5 6.3 5.5 11.4A6 6 0 0 1 6 13.6c0-2.6 1.2-4.4 2.7-5.8.3 1.6 1.1 2.6 2.2 3.1C10.9 8.1 11.2 4.8 12.5 2z"/>'),
  rec: ICO('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 7v5l3.5 2"/>'),
  mine: ICO('<path fill="currentColor" d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/>'),
  scan: ICO('<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7 8v8M10.5 8v8M13.5 8v8M17 8v8"/>'),
  label: ICO('<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" d="M5 3h10l4 4v14H5z"/><path stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M8.5 10h7M8.5 13.5h7M8.5 17h4"/>'),
  ai: ICO('<path fill="currentColor" d="M10 3l1.8 4.7L16.5 9.5l-4.7 1.8L10 16l-1.8-4.7L3.5 9.5l4.7-1.8zM18 13l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>'),
  search: ICO('<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M15.5 15.5 20 20"/>'),
  plus: ICO('<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 5.5v13M5.5 12h13"/>'),
};

/** The day's meals as chips (the board's Breakfast / Lunch / Dinner): the slots of the day, and any slot with food. */
function mealChips() {
  const sl = mealSlots(logDate);
  const journal = dayMeals(ctx.get(), logDate);
  const last = journal.reduce((a, m, i) => (m.length ? i : a), -1);
  const n = Math.max(sl.times.length, last + 1, meal + 1);
  return Array.from({ length: n }, (_, i) => `<button class="${i === meal ? 'on' : ''}" data-lmeal="${i}">${esc(MEALS[i]!)}${sl.times[i] ? `<small>${esc(sl.times[i]!)}</small>` : ''}</button>`).join('');
}

/** The board's "Today's log": each meal of the day with what it holds; a tap moves the adding to it. */
function dayLog() {
  const journal = dayMeals(ctx.get(), logDate);
  const sl = mealSlots(logDate);
  const n = Math.max(sl.times.length, journal.reduce((a, m, i) => (m.length ? i + 1 : a), 0));
  return Array.from({ length: n }, (_, i) => {
    const list = journal[i] ?? [];
    const k = totals([list]).kcal;
    return `<button class="ka-day${i === meal ? ' on' : ''}" data-lmeal="${i}"><span class="ka-dn">${i + 1}</span><span><b>${esc(MEALS[i]!)}${sl.times[i] ? ` · ${esc(sl.times[i]!)}` : ''}</b><small>${list.length ? esc(list.map((e) => e.name).slice(0, 3).join(', ')) : `Adaugă la ${esc(MEALS[i]!)}`}</small></span><em>${list.length ? nb(n0(k), 'kcal') : ''}</em></button>`;
  }).join('');
}

function searchSheet() {
  const tile = (k: string, ic: string, label: string, attr: string) => `<button class="ka-q${k && view === k ? ' on' : ''}" ${attr}><span>${ic}</span><small>${label}</small></button>`;
  ctx.open(`<div class="kadd"><h2>Adaugă mâncare</h2>
    ${added.length ? `<p class="added"><b>Adăugat:</b> ${added.map((e) => `${esc(e.name)}, ${nb(n0(e.g), 'g')}`).join('; ')}</p>` : ''}
    <div class="ka-search">${QI.search}<label class="sr" for="q">Caută un aliment</label><input id="q" type="search" placeholder="Caută alimente (USDA, România, mărci)…" autocomplete="off" enterkeyhint="search"></div>
    <div class="ka-meals" role="group" aria-label="Masa">${mealChips()}</div>
    <p class="hint" id="left">${leftLine()}</p>
    <h3 class="ka-h">Adăugare rapidă</h3>
    <div class="ka-quick">${tile('pop', QI.pop, 'Populare', 'data-lview="pop"')}${tile('rec', QI.rec, 'Recente', 'data-lview="rec"')}${tile('mine', QI.mine, 'Ale mele', 'data-lview="mine"')}${tile('', QI.scan, 'Cod de bare', 'data-scan')}${tile('', QI.label, 'Etichetă', 'data-label-new')}${tile('', QI.ai, 'Poză cu AI', 'data-ai')}</div>
    <div id="res"></div>
    <button class="primary wide ka-man" data-manual>${QI.plus}Adaugă manual</button>
    <p class="ka-sep"><span>JURNALUL ZILEI</span></p>
    <div class="ka-log">${dayLog()}</div>
    ${added.length ? '<button class="primary wide stick" data-close>Gata</button>' : ''}</div>`, 'Adaugă mâncare');
  showRecent();
  if (matchMedia('(hover: hover)').matches) document.querySelector<HTMLInputElement>('#q')?.focus();
}

export function openAdd(date: string, i: number) {
  logDate = date; meal = i; added = [];
  searchSheet();
}

function perHundred(f: Food) {
  const fiber = f.noFiber ? 'fibre nedeclarate' : f.fiber > 0 ? `fibre ${nb(n1(f.fiber), 'g')}` : '';
  const parts = [fiber, f.sugar > 0 ? `zahăr ${nb(n1(f.sugar), 'g')}` : '', f.sodium > 0 ? `sare ${nb(n1((f.sodium * 2.5) / 1000), 'g')}` : ''].filter(Boolean);
  return `Pe 100 g: ${nb(n0(f.kcal), 'kcal')}${parts.length ? `, ${parts.join(', ')}` : ''}.`;
}

/** Grams or servings, remembered between foods (2026-11-28, the user: "dacă adaug pe porție vreau să trec direct
 *  numărul de porții, nu gramajul"). */
const UNIT_KEY = 'beast-nutrition:by-serving';
const likesServings = () => { try { return localStorage.getItem(UNIT_KEY) !== '0'; } catch { return true; } };
const rememberUnit = (servings: boolean) => { try { localStorage.setItem(UNIT_KEY, servings ? '1' : '0'); } catch { /* storage blocked */ } };
const amt = (v: number) => (Math.round(v * 100) / 100).toLocaleString('ro-RO', { maximumFractionDigits: 2 });

function openQuantity(f: Food) {
  // the food's own serving (its first portion that is not the whole pack), if it has one
  const serving = f.portions.find(([l]) => !/^tot pachetul/i.test(l)) ?? f.portions[0];
  const pg = serving?.[1] ?? 0;
  let servings = pg > 0 && likesServings();
  // 2026-11-29, the user: only grams or servings, no shortcut chips
  ctx.open(`<h2>${esc(f.name)}</h2>${f.en && f.en !== f.name ? `<p class="hint">${esc(f.en)}</p>` : ''}
    ${pg > 0 ? `<div class="seg small q-unit"><button type="button" data-qu="s" class="${servings ? 'on' : ''}">Porții <small>${esc(/\d\s*(g|ml)\b/.test(serving![0]) ? serving![0] : `${serving![0]}, ${n0(pg)} g`)}</small></button><button type="button" data-qu="g" class="${servings ? '' : 'on'}">Grame</button></div>` : ''}
    <div class="amount"><button class="step" data-step="-1" aria-label="Mai puțin">−</button><label><span class="sr" id="qlab">Cantitate</span><input id="g" type="text" inputmode="decimal" autocomplete="off"></label><span class="unit" id="qunit">g</span><button class="step" data-step="1" aria-label="Mai mult">+</button></div>
    <div id="pv" class="preview"></div>
    <p class="hint">${perHundred(f)}</p>
    ${f.allergens ? `<p class="warn">Alergeni: ${esc(f.allergens)}</p>` : ''}
    <button class="primary wide" id="addgo">Adaugă la ${MEALS[meal]}</button>
    <button class="ghost wide" data-back-search>Înapoi la căutare</button>`, esc(f.name));
  const input = document.querySelector<HTMLInputElement>('#g')!;
  /** What the field says, in grams. */
  const grams = () => { const v = parseNum(input.value) || 0; return servings ? v * pg : v; };
  const paint = () => {
    const g = grams();
    const e = entryFrom(f, g);
    document.querySelector('#pv')!.innerHTML = `<b>${n0(e.kcal)}</b><span>kcal</span><span>${nb(n1(e.p), 'g')} proteine</span><span>${nb(n1(e.c), 'g')} carbo</span><span>${nb(n1(e.f), 'g')} grăsimi</span>${servings ? `<span>${nb(n0(g), 'g')}</span>` : ''}`;
  };
  const setUnit = (toServings: boolean, keep = true) => {
    const g = keep ? grams() : 0;
    servings = toServings;
    document.querySelector('#qunit')!.textContent = 'g';
    document.querySelector('#qlab')!.textContent = servings ? 'Număr de porții' : 'Cantitate în grame';
    document.querySelectorAll<HTMLButtonElement>('[data-qu]').forEach((b) => b.classList.toggle('on', (b.dataset['qu'] === 's') === servings));
    if (keep) input.value = servings ? amt(g / pg) : amt(Math.round(g));
    unitWord();
    paint();
  };
  const unitWord = () => { if (servings) document.querySelector('#qunit')!.textContent = (parseNum(input.value) || 0) <= 1 ? 'porție' : 'porții'; };
  // first value: one serving, or 100 g for a generic food
  input.value = servings ? '1' : String(f.source === 'usda' ? 100 : pg || 100);
  setUnit(servings, false);
  input.addEventListener('input', () => { unitWord(); paint(); });
  document.querySelector('.q-unit')?.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-qu]');
    if (!b) return;
    const to = b.dataset['qu'] === 's';
    if (to !== servings) { rememberUnit(to); setUnit(to); }
  });
  document.querySelectorAll<HTMLButtonElement>('.amount [data-step]').forEach((b) => b.addEventListener('click', () => {
    const dir = Number(b.dataset['step']);
    const v = parseNum(input.value) || 0;
    // half a serving at a time, or 10 g
    input.value = servings ? amt(Math.max(0.5, Math.round((v + dir * 0.5) * 2) / 2)) : String(Math.max(5, Math.round(v + dir * 10)));
    unitWord(); paint();
  }));
  document.querySelector('#addgo')!.addEventListener('click', () => {
    const g = Math.round(grams() * 10) / 10;
    if (!(g > 0)) { ctx.toast(servings ? 'Scrie numărul de porții.' : 'Scrie cantitatea în grame.'); return; }
    const s = ctx.get();
    const days = dayMeals(s, logDate).map((m) => [...m]);
    // the serving stays on the entry, so editing it later can speak in servings too (entryedit.ts)
    const entry = { ...entryFrom(f, g), ...(servings ? { pg } : {}) };
    days[meal]!.push(entry);
    s.days[logDate] = days;
    s.recent = remember(s.recent, f, new Set(frequentFoods(s.days, [...s.custom, ...s.recent], logDate, { max: 30 }).map((x) => x.food.name)));
    added.push(entry);
    ctx.commit(); ctx.render();
    searchSheet();
  });
}

/** A food typed in from its label: saved in Alimentele mele (src/screens/mine.ts), then its amount for this meal. */
function openManual(code = '') {
  notFoundCode = code;
  openFoodEditor({ code, then: openQuantity });
}

/** Scan, then the amount; a product no database knows can be saved once, by hand, under its code. */
function openBarcode() {
  openScanner((code) => void (async () => {
    ctx.open(`<h2>Caut produsul</h2><p class="hint">Cod ${code}</p>`, 'Caut produsul');
    let f: Food | null = null, offline = false;
    try { f = await byBarcode(code, ctx.get().custom); } catch { offline = true; }
    if (f) { openQuantity(f); return; }
    notFoundCode = code;
    ctx.open(`<h2>Produs negăsit</h2><p class="hint">${offline ? 'Căutarea are nevoie de internet.' : `Codul ${code} nu este nici pe rafturile din România, Germania, Europa sau restul lumii, nici în USDA, nici în Open Food Facts.`} Îl poți salva tu o singură dată, cu valorile de pe etichetă.</p>
      <button class="primary wide" data-label>Scanează eticheta cu valorile</button>
      <button class="ghost wide" data-manual-code>Scriu valorile eu</button>
      <div class="btns"><button class="ghost" data-scan>Scanează din nou</button><button class="ghost" data-back-search>Înapoi la căutare</button></div>`, 'Produs negăsit');
  })());
}

let notFoundCode = '';

export function logAction(el: HTMLElement): boolean {
  const d = el.dataset;
  if (d['food']) { const f = shown.get(d['food']); if (f) openQuantity(f); return true; }
  if (d['qadd']) {
    const f = shown.get(d['qadd']);
    // 2026-11-29: data-qg, not data-g: the semaglutide screen's handler (glp1.ts) runs first and took every data-g button
    const g = Number(d['qg']);
    if (!f || !(g > 0)) return true;
    const s = ctx.get();
    const before = s.days[logDate];
    const days = dayMeals(s, logDate).map((m) => [...m]);
    const entry = entryFrom(f, g);
    days[meal]!.push(entry);
    s.days[logDate] = days;
    s.recent = remember(s.recent, f, new Set(frequentFoods(s.days, [...s.custom, ...s.recent], logDate, { max: 30 }).map((x) => x.food.name)));
    added.push(entry);
    ctx.commit(); ctx.render(); searchSheet();
    ctx.toast(`${f.name}, ${n0(g)} g, adăugat.`, () => { if (before) s.days[logDate] = before; else delete s.days[logDate]; added = added.filter((e) => e.id !== entry.id); ctx.commit(); ctx.render(); searchSheet(); });
    return true;
  }
  if (d['ai'] != null) {
    // a photo or a description: the foods come back for a check, then go in together, with one undo for all
    openAi({
      meal: MEALS[meal]!,
      back: searchSheet,
      add: (entries) => {
        const s = ctx.get();
        const before = s.days[logDate];
        const days = dayMeals(s, logDate).map((m) => [...m]);
        days[meal]!.push(...entries);
        s.days[logDate] = days;
        added.push(...entries);
        ctx.commit(); ctx.render(); searchSheet();
        const ids = new Set(entries.map((e) => e.id));
        ctx.toast(`${entries.length} ${entries.length === 1 ? 'aliment adăugat' : 'alimente adăugate'}.`, () => { if (before) s.days[logDate] = before; else delete s.days[logDate]; added = added.filter((e) => !ids.has(e.id)); ctx.commit(); ctx.render(); searchSheet(); });
      },
    });
    return true;
  }
  if (d['manual'] != null) { openManual(); return true; }
  if (d['manualCode'] != null) { openManual(notFoundCode); return true; }
  // 2026-11-28: the values read from a photo of the label fill the form; the user checks them and saves
  if (d['label'] != null || d['labelNew'] != null) {
    const code = d['label'] != null ? notFoundCode : '';
    notFoundCode = code;
    openLabelScan(code, (draft) => openFoodEditor({ code, draft: draft ?? undefined, then: openQuantity }));
    return true;
  }
  if (d['scan'] != null) { openBarcode(); return true; }
  if (d['lmeal'] != null) { const q = document.querySelector<HTMLInputElement>('#q')?.value ?? ''; meal = Number(d['lmeal']); searchSheet(); const box = document.querySelector<HTMLInputElement>('#q'); if (box && q) { box.value = q; void runSearch(q); } return true; }
  if (d['lview']) { const v = d['lview']; if (v === 'pop' || v === 'rec' || v === 'mine') view = v; const q = document.querySelector<HTMLInputElement>('#q'); if (q) q.value = ''; searchRun++; showRecent(); return true; }
  if (d['backSearch'] != null) { searchSheet(); return true; }
  return false;
}

export function logInput(t: HTMLInputElement) {
  if (t.id !== 'q') return;
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void runSearch(t.value), 250);
}
