/* Carb Cycling: nutrient timing, what the logs show, and the settings. */
import { ctx, dayShort, de, esc, n0, nb } from '../app.ts';
import { dayBand, PRE_MEAL } from '../logic/carbs.ts';
import { byClass, insights, MIN_RATINGS, plannedVsActual, type DayRow, type Rated } from '../logic/insights.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { TOLERANCE_LABEL, waterBefore, type Timing, type Tolerance } from '../logic/timing.ts';
import { CARB_LABEL, DEFAULT_RULES, DEFAULT_WEIGHTS, DEMAND_LABEL, HYBRID_KEYS, WEIGHT_LABEL } from '../logic/training.ts';
import { cv } from './carbs.ts';
import { weekCheck } from './carbweek.ts';
import { ic } from './icons.ts';
import { comma, demandTag, LEVELS, listRow, longDay, lvl, shortDate, switchRow } from './parts.ts';
import { dextrinDay, fuelWeek, latestKg, mealSlots, timingFor, training, trainingTime } from './state.ts';

const macroLine = (x: { p: number; c: number; f: number }) => `${nb(x.c, 'g')} carbo, ${nb(x.p, 'g')} proteine, ${nb(x.f, 'g')} grăsimi`;

function preCard(t: Timing, date: string) {
  const p = t.pre;
  const ref = ctx.get().plan?.proteinKg ?? latestKg();
  if (!p) return '<li><h2>Înainte</h2><p>Antrenamentul vine înaintea primei mese, așa că prima masă a zilei devine masa de după. Dacă sesiunea e grea, o gustare ușoară cu carbohidrați ajută.</p></li>';
  return `<li><h2>Înainte</h2><p class="when"><b>${p.mealTime}</b>cu ${p.gapMin} min înainte, ideal ${p.idealGap}</p>
    <p>${macroLine(p)}. ${esc(p.note)}</p>
    ${p.snackTime ? `<p class="hint">Gustare la ${p.snackTime}, cam ${p.snackC} g carbo.</p>` : ''}
    <div class="btns"><button class="ghost" data-f="topt" data-d="${date}" data-v="pre">Variante de masă</button><button class="ghost" data-f="topt" data-d="${date}" data-v="snack">Variantă ușoară</button></div>
    <details class="sub"><summary>Limitele pentru tine</summary><p class="hint">${n0(PRE_MEAL.carbs[0] * ref)}–${n0(PRE_MEAL.carbs[1] * ref)} g de carbohidrați, cel puțin ${n0(PRE_MEAL.protein * ref)} g de proteine, sub ${PRE_MEAL.fatMax} g de grăsimi, cu ${PRE_MEAL.hours[0]}–${PRE_MEAL.hours[1]} ore înainte.</p>
    <p class="hint">Dacă urina e închisă la culoare: ${waterBefore(latestKg()).map((x) => n0(x)).join('–')} ml în cele 4 ore dinainte. Altfel, bea după sete.</p></details></li>`;
}

/** The ON/OFF of the day's intra-workout dextrin (2026-11-21, the user: "un buton de ON/OFF la dextrina intra-workout
 *  iar macronutrienții să fie stabiliți în funcție de asta"). Empty when the day has no session for it. */
export function dextrinSwitch(date: string, asRow = false) {
  const { on, dx } = dextrinDay(date);
  if (!dx) return '';
  const c = Math.round(dx.g * 0.95);
  if (asRow) return switchRow(`data-f="dxon" data-d="${date}" data-v="${on ? '0' : '1'}"`, on, 'Dextrină la antrenament', on ? `${nb(dx.g, 'g')} în ${nb(n0(dx.ml), 'ml')} apă. Carbohidrații ei ies din mese.` : `${dx.needed ? 'Oprită' : 'Opțională azi'}. Mută ${nb(c, 'g')} de carbo din mese în băutură.`, ic('shaker'));
  return `<div class="dx">${switchRow(`data-f="dxon" data-d="${date}" data-v="${on ? '0' : '1'}"`, on, 'Dextrină în timpul antrenamentului', dx.needed ? '' : 'Opțională la sesiunea asta')}
    <p class="hint">${on ? `${dx.g} g în ${n0(dx.ml)} ml apă = ${c} g carbo. Mesele primesc cu ${c} g carbohidrați mai puțin, ca ziua să rămână pe țintă.` : `Toți carbohidrații zilei sunt în mese. Pornită, ${c} g trec în băutura din antrenament.`}</p></div>`;
}

/** The cyclic dextrin drink for this session, with one tap to log it in the day (it counts in the day's carbs). */
export function dextrinHtml(date: string, compact = false) {
  const { on, dx: d } = dextrinDay(date);
  if (!d) return '';
  if (!on) return dextrinSwitch(date);
  const logged = dayMeals(ctx.get(), date).flat().some((e) => e.name.startsWith('Dextrină ciclică'));
  return `${dextrinSwitch(date)}<div class="dx-n"><p class="big"><b>${d.g}</b>g dextrină ciclică</p><p class="hint">În ${n0(d.ml)} ml apă: ${Math.round(d.g * 0.95)} g carbo${d.needed ? '' : ', opțional'}.</p>
    ${compact ? '' : `<p>${esc(d.text)}</p>`}
    ${logged ? '<p class="hint">Notată azi.</p>' : `<button class="ghost wide" data-dx="${d.g}" data-d="${date}">Adaugă ${d.g} g în ziua ${date === ctx.today() ? 'de azi' : 'aceea'}</button>`}</div>`;
}

function intraCard(t: Timing, date: string) {
  const i = t.intra;
  return `<li><h2>În timpul efortului</h2><p class="when"><b>${t.start}–${t.end}</b>${i.minutes} min solicitante</p>
    <p>${esc(i.text)}${i.total ? ` Maximum ${i.total} g în total, din ținta de carbohidrați a zilei: cel mult o treime din ea, ca să rămână și pentru mese.` : ''}</p>
    ${dextrinHtml(date)}
    <details class="sub"><summary>Sursa</summary><p class="hint">Thomas, Erdman și Burke, 2016 (ACSM, Academy of Nutrition and Dietetics, Dietitians of Canada).</p></details></li>`;
}

function postCard(t: Timing, date: string) {
  const p = t.post;
  if (!p) return '<li><h2>După</h2><p>Nu mai urmează nicio masă azi. Dacă te-ai antrenat târziu, păstrează o parte din carbohidrați și proteină pentru după sesiune.</p></li>';
  return `<li><h2>După</h2><p class="when"><b>${p.mealTime}</b>${p.afterMin >= 0 ? `la ${p.afterMin} min după final` : 'înainte să termini: mut-o după antrenament'}</p>
    <p>${macroLine(p)}. ${esc(p.note)}</p>
    <p class="hint">${p.litres != null ? `La rata ta de transpirație pierzi cam ${comma(p.litres, 1)} L în sesiunea asta.` : 'Bea după sete. Rata de transpirație, măsurată la Hidratare, îți arată cât pierzi.'}</p>
    <div class="btns"><button class="ghost" data-f="topt" data-d="${date}" data-v="post">Variante de masă</button></div></li>`;
}

export function timingView() {
  const s = ctx.get();
  const today = ctx.today();
  const monday = mondayOf(today);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  if (!dates.includes(cv.tday)) cv.tday = today;
  const date = cv.tday;
  const t = timingFor(date);
  const { days } = fuelWeek(monday);
  const dem = (d: string) => days.find((x) => x.date === d)?.demand ?? 'moderate';
  const sl = mealSlots(date);
  return `<div class="dayrow">${dates.map((d) => `<button data-f="tday" data-v="${d}" class="${d === date ? 'on' : ''}" aria-pressed="${d === date}" aria-label="${esc(longDay(d))}"><small>${esc(dayShort(d))}</small><b>${Number(d.slice(8))}</b>${lvl(dem(d))}</button>`).join('')}</div>
  <p class="hint"><span class="cap">${esc(longDay(date))}</span>. Gramele ies din ținta zilei.</p>
  ${t.hasSession && sl.trainingMeal != null ? `<ol class="tline">${preCard(t, date)}${s.fuel.intra ? intraCard(t, date) : ''}${postCard(t, date)}</ol>`
    : `<section class="card"><h2>Fără masă specială</h2><p>${dem(date) === 'rest' ? 'Zi de recuperare' : 'Efort ușor'}: nu ai nevoie de o masă specială. Proteina rămâne ca în plan, iar carbohidrații se împart egal pe mese.</p>${t.hasSession ? `<p class="hint">${esc(t.intra.text)}</p>` : ''}</section>`}
  <button class="ghost wide" data-f="sub" data-v="meals">Deschide planul de mese</button>`;
}

/** The days the user rated, with the class they had; one whose class was not kept says nothing about any. */
export const ratedDays = (): Rated[] => { const f = ctx.get().fuel; return Object.entries(f.feedback).flatMap(([date, fb]) => { const demand = f.snap[date]?.demand; return demand ? [{ date, fb, demand }] : []; }); };

/** Past days, newest week first, from what was saved. */
function pastWeeks(n: number): { monday: string; rows: DayRow[] }[] {
  const s = ctx.get();
  const today = ctx.today();
  const t = training();
  const first = mondayOf(today);
  return Array.from({ length: n }, (_, k) => {
    const monday = addDays(first, -7 * k);
    const { days, plans } = fuelWeek(monday, t);
    const rows = days.filter((d) => d.date < today).map((d) => {
      const p = plans[d.date]!;
      const sum = totals(dayMeals(s, d.date));
      return { date: d.date, demand: d.demand, planned: s.fuel.snap[d.date]?.planned ?? p.plannedRating.demand, targetC: d.c, eatenC: Math.round(sum.c), targetKcal: d.kcal, eatenKcal: Math.round(sum.kcal), sessionsDone: p.done.length, sessionsPlanned: p.planned.filter((x) => x.min > 0).length, known: p.known };
    });
    return { monday, rows };
  });
}

export function insightsView() {
  const s = ctx.get();
  const today = ctx.today();
  const weeks = pastWeeks(9);
  const rows = weeks.flatMap((w) => w.rows);
  const rated = ratedDays();
  const list = insights(rated, s.fuel.factors);
  const need = Math.max(0, MIN_RATINGS - rated.length);
  const candidate = [today, ...rows.map((r) => r.date).reverse()].slice(0, 4).find((d) => !s.fuel.feedback[d] && (fuelWeek(mondayOf(d)).plans[d]?.done.length ?? 0) > 0);
  const pva = plannedVsActual(rows);
  const logged = rows.filter((r) => r.eatenKcal > 0);
  return `${candidate ? `<div class="list">${listRow(`data-f="dd" data-v="${candidate}"`, `Cum a mers ${longDay(candidate)}?`, 'Notează energia și recuperarea.')}</div>` : ''}
  ${list.map((x) => `<section class="card"><h2>${esc(x.title)}</h2><p>${esc(x.body)}</p>${x.action ? `<button class="ghost wide" data-f="acc" data-v="${x.id}">${esc(x.actionLabel ?? '')}</button><p class="hint">Se schimbă doar dacă accepți, și doar pentru zilele următoare.</p>` : ''}</section>`).join('')}
  ${!list.length ? `<section class="card"><p>${need ? `Mai ai nevoie de ${need} ${need === 1 ? 'evaluare' : 'evaluări'} până apar tipare. Una singură nu schimbă nimic.` : 'Niciun tipar clar în evaluările de până acum.'}</p></section>` : ''}
  <p class="hint">Tiparele arată ce se repetă în notele tale, nu ce le provoacă.</p>
  <section class="card"><h2>Carbohidrați pe clase</h2>${logged.length ? `${byClass(rows).filter((c) => c.days).map((c) => `<div class="line"><span>${CARB_LABEL[c.demand]}, ${c.days === 1 ? 'o zi' : `${c.days} ${de(c.days)}zile`}</span><b>${c.eatenC} din ${nb(c.targetC, 'g')}</b><em>${c.fit}%</em></div>`).join('')}<p class="hint">Mâncat față de țintă, în medie. Procentul arată zilele la ±15% de țintă.</p>` : '<p class="hint">Apare după ce notezi mâncarea câteva zile.</p>'}</section>
  <section class="card"><h2>Planificat și realizat</h2>${pva.days ? `<div class="line"><span>Sesiuni făcute din planificate</span><b>${pva.sessionsDone} din ${pva.sessionsPlanned}</b></div><div class="line"><span>Zile care au ieșit în clasa planificată</span><b>${pva.sameClass} din ${pva.days}</b></div><p class="hint">Dacă diferă des, verifică planul sau ajustează pragurile. Clasificarea nu se schimbă singură.</p>` : '<p class="hint">Încă nu există zile încheiate.</p>'}</section>
  <section class="card"><h2>Istoric</h2>
  ${weeks.filter((w) => w.rows.some((r) => r.eatenKcal > 0 || r.sessionsDone > 0)).map((w) => { const ate = w.rows.filter((r) => r.eatenKcal > 0); return `<details class="sub"><summary><b>${shortDate(w.monday)} – ${shortDate(addDays(w.monday, 6))}</b><small>${ate.length} ${ate.length === 1 ? 'zi notată' : 'zile notate'}</small></summary>${w.rows.map((r) => `<button class="row" data-f="dd" data-v="${r.date}"><span><b class="cap">${esc(dayShort(r.date))} ${Number(r.date.slice(8))}</b><small>${demandTag(r.demand)}</small></span><em>${r.eatenKcal ? `${n0(r.eatenC)} din ` : ''}${nb(r.targetC, 'g')}</em></button>`).join('')}</details>`; }).join('') || '<p class="hint">Apare după prima zi încheiată.</p>'}</section>`;
}

export function configView() {
  const s = ctx.get();
  const f = s.fuel;
  const today = ctx.today();
  const monday = mondayOf(today);
  const { days } = fuelWeek(monday);
  const { r } = weekCheck(days);
  const band = dayBand(f.factors);
  const active = Object.entries(f.overrides).filter(([d]) => d >= today).sort();
  const sw = (id: string, on: boolean, label: string, hint = '') => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
  return `<section class="card"><p>Carb cycling e mereu pornit: caloriile săptămânii rămân ${n0(r.kcalPlan)} kcal și se mută doar carbohidrații. Slăbitul vine din caloriile săptămânii: o meta-analiză pe 9 studii nu a găsit niciun avantaj al ciclării pentru compoziția corporală. Ce câștigi e calitatea antrenamentelor grele și o zi mai ușor de dus.</p></section>
  <section class="card"><h2>Clasificare</h2><div class="seg"><button data-f="cmode" data-v="auto" class="${f.mode === 'auto' ? 'on' : ''}">Automată</button><button data-f="cmode" data-v="manual" class="${f.mode === 'manual' ? 'on' : ''}">Manuală</button></div>
    <p class="hint">${f.mode === 'auto' ? 'Din antrenamentele reale. O zi o poți schimba oricând din detaliile ei.' : 'Doar clasele alese de tine. O zi neclasificată rămâne pe Moderate.'}</p>
    ${sw('csync', f.sync, 'Sincronizare automată cu antrenamentele', 'Oprită, rămâne ultimul plan citit din RUNG sau HYBRID.')}
    <h3>Sensibilitate</h3><div class="seg">${[[0.85, 'Scăzută'], [1, 'Normală'], [1.15, 'Ridicată']].map(([v, l]) => `<button data-f="sens" data-v="${v}" class="${f.sensitivity === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="grid2"><label class="field">High de la<input type="text" inputmode="numeric" data-limit="high" value="${f.limits.high}"></label><label class="field">Moderate de la<input type="text" inputmode="numeric" data-limit="moderate" value="${f.limits.moderate}"></label></div>
    <p class="hint">Forța din RUNG se cântărește după minute. În planul HYBRID, pragul, intervalele, sparring-ul și sprinturile cântăresc mai mult decât Zona 2; o zi de picioare e High singură, iar lupte și forță în aceeași zi tot High.</p></section>
  <details class="card"><summary><b>Intensități pe tip de sesiune</b></summary><p class="hint">Încărcarea = minute × intensitate. Valorile sunt ale aplicației.</p>
    <div class="grid2">${HYBRID_KEYS.map((k) => `<label class="field">${WEIGHT_LABEL[k]}<input type="text" inputmode="decimal" data-weight="${k}" value="${String(f.weights[k] ?? DEFAULT_WEIGHTS[k]).replace('.', ',')}"></label>`).join('')}</div></details>
  <section class="card"><h2>Distribuție</h2>${sw('cpre', f.prefuel, 'Urcă ziua dinaintea unei zile High', 'O zi Low sau Recovery urcă la jumătatea drumului spre Moderate, ca sesiunea grea să nu înceapă cu rezerve mici, dar rămâne mai ușoară decât una Moderate.')}<p class="hint">Cât primește fiecare tip de zi, înainte de reechilibrarea săptămânii. Nicio zi nu iese din intervalul ${comma(band.lo)}–${comma(band.hi)} × carbohidrații din plan.</p>
    <div class="grid2">${LEVELS.map((k) => `<label class="field">${DEMAND_LABEL[k]}<input type="text" inputmode="decimal" data-factor="${k}" value="${String(f.factors[k]).replace('.', ',')}"></label>`).join('')}</div></section>
  <section class="card"><h2>Timing</h2>
    <label class="field">Ora obișnuită de antrenament<input type="time" id="thour" value="${f.trainingHour}"></label><p class="hint">Zilele pe care ai pus o tură (Mese, Tura) folosesc orele turei.</p>
    <details class="sub"><summary>Altă oră pe zile</summary><div class="grid2">${Array.from({ length: 7 }, (_, i) => { const d = addDays(monday, i); return `<label class="field cap">${esc(dayShort(d))}<input type="time" data-time="${i}" value="${trainingTime(d)}"></label>`; }).join('')}</div></details>
    <h3>Toleranță digestivă</h3><div class="seg">${(['low', 'normal', 'high'] as Tolerance[]).map((v) => `<button data-f="tol" data-v="${v}" class="${f.tolerance === v ? 'on' : ''}">${TOLERANCE_LABEL[v]}</button>`).join('')}</div>
    <label class="field">Minute între masă și antrenament (0 = după toleranță)<input type="text" inputmode="numeric" id="pregap" value="${f.preGap}"></label>
    ${sw('cintra', f.intra, 'Arată recomandările din timpul efortului')}
    ${sw('cdex', f.dextrin, 'Dextrină ciclică pornită implicit în zilele cu efort lung', 'Fiecare zi are și comutatorul ei, la Mese și la antrenament. Pornită, mesele primesc mai puțini carbohidrați, cât are băutura.')}
    <button class="ghost wide" data-f="sub" data-v="meals">Preferințe în planul de mese</button></section>
  <section class="card"><h2>Zile schimbate manual</h2>${active.length ? active.map(([d, v]) => `<div class="line"><span class="cap">${esc(longDay(d))}</span><b>${CARB_LABEL[v]}</b><button class="xs" data-f="ov" data-d="${d}" data-v="" aria-label="Revino la automat">${ic('close')}</button></div>`).join('') : '<p class="hint">Niciuna. O zi se schimbă din detaliile ei, în calendar.</p>'}</section>
  <section class="card"><h2>Verificare</h2>
    <div class="line"><span>Calorii, plan și distribuție</span><b>${n0(r.kcalPlan)} și ${n0(r.kcalFuel)}</b></div>
    <div class="line"><span>Carbohidrați, plan și distribuție</span><b>${n0(r.carbsPlan)} și ${nb(n0(r.carbsFuel), 'g')}</b></div>
    <div class="line"><span>Proteină și grăsimi</span><b>${r.proteinSame && r.fatSame ? 'neschimbate' : 'diferă'}</b></div></section>
  <button class="ghost wide" data-f="crst">Revino la regulile inițiale</button>
  <p class="hint pad">Regulile de aici sunt ale aplicației. Caloriile și proteinele le stabilește planul. Implicit: High de la ${DEFAULT_RULES.limits.high}, Moderate de la ${DEFAULT_RULES.limits.moderate}.</p>`;
}
