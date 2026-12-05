/* The Carb Cycling tab (2026-11-15, the user: "când activez opțiunea carb cycling apare un tab nou jos, cu o iconiță
   cu ciclare și o pâine", and a table with each day and what kind of carb cycling day it is). Only there while the
   cycling is on. The numbers are the same week the rest of the app uses (state.ts fuelWeek). */
import { ctx, dayLong, dayShort, esc, n0 } from '../app.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { CARB_LABEL, PROGRAM_WHY, type Demand } from '../logic/training.ts';
import { compGuide, compPhase, doseKg } from '../logic/comp.ts';
import { demandTag, head } from './parts.ts';
import { dayFuel, freshFuel, fuelWeek, fx, latestKg } from './state.ts';
import { carbWave, fuelBars, pmHero, pmIn, pmSect, pmStats } from './premium.ts';


const ORDER: Demand[] = ['high', 'moderate', 'low', 'rest'];
/** What the user picks from (2026-11-21: "tu doar dă-mi macronutrienții pentru low, medium, high"). */
const PICK: [Demand, string][] = [['low', 'LOW'], ['moderate', 'MEDIUM'], ['high', 'HIGH']];
const WEEK = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];

/** Macros of each kind of day this week. A kind the week does not use is shown at the rate the week pays the others. */
function levels(days: { demand: Demand; c: number; p: number; f: number; planC: number; fixed: boolean }[]) {
  const f = ctx.get().fuel.factors;
  const open = days.filter((d) => !d.fixed);
  const ref = open.length ? open : days;
  const k = ref.reduce((a, d) => a + d.c, 0) / Math.max(1, ref.reduce((a, d) => a + d.planC * f[d.demand], 0));
  const p = days[0]!.p, fat = days[0]!.f, planC = Math.round(ref.reduce((a, d) => a + d.planC, 0) / ref.length);
  return PICK.map(([lv, name]) => {
    const real = open.filter((d) => d.demand === lv);
    const c = real.length ? Math.round(real.reduce((a, d) => a + d.c, 0) / real.length) : Math.round(planC * f[lv] * k);
    return { lv, name, c, p, f: fat, kcal: p * 4 + c * 4 + fat * 9, used: days.some((d) => d.demand === lv) };
  });
}

/** Manual from the first pick: the other days start from what the app had given them this week. */
export function pickDay(i: number, v: Demand) {
  const s = ctx.get();
  if (s.fuel.mode !== 'manual') {
    const { days } = fuelWeek(mondayOf(ctx.today()));
    s.fuel.pattern = days.map((d) => (d.demand === 'rest' ? 'low' : d.demand));
    s.fuel.mode = 'manual';
  }
  s.fuel.pattern = [...(s.fuel.pattern ?? Array(7).fill(null))];
  s.fuel.pattern[i] = v;
  s.fuel.sig = '';
  ctx.commit(); ctx.render();
}

/** The columns grow once per visit; later redraws show them standing. */
let ran = false;

const PHASE_NAME = { gen: 'pregătire generală', spec: 'pregătire specifică (ultimele 8 săptămâni)', taper: 'tapering: fără deficit', day1: 'ziua 1 a concursului', day2: 'ziua 2 a concursului' } as const;
/** The training the carbs follow (APEX, as in HYBRID) and the competition date, which changes both the week and the food. */
export function programSwitch(): string {
  const s = ctx.get(); const today = ctx.today(); const comp = s.fuel.comp; const cp = compPhase(comp, today);
  const t = comp ? dayFuel(comp.date) : null;
  const kg = latestKg(); const m = doseKg(kg, s.profile!.bf);
  return `<section class="card prog"><h2>Antrenamentul: APEX</h2>
  <p class="hint">${esc(PROGRAM_WHY.apex)}</p>
  <h3>Concursul</h3>
  <div class="row"><input class="in" type="date" id="compDate" value="${esc(comp?.date ?? '')}" aria-label="Data concursului (ziua 1)"><button class="btn sm pri" data-cyc="comp">${comp ? 'Actualizează' : 'Setează'}</button>${comp ? '<button class="btn sm" data-cyc="compdel">Șterge</button>' : ''}</div>
  ${comp && cp ? `<p class="hint">Acum: <b>${PHASE_NAME[cp.phase]}</b>${cp.daysTo > 0 ? `, ${cp.daysTo} zile până la ziua 1` : ''}. Aceeași dată ca în HYBRID: aplicațiile nu-și văd datele, o setezi în amândouă.${t ? ` În zilele concursului: ${n0(t.kcal)} kcal, ${n0(t.c)} g carbohidrați (${(t.c / m).toFixed(1).replace('.', ',')} g/kg ajustat), ${n0(t.p)} g proteină, ${n0(t.f)} g grăsimi.` : ''}</p>
  <details class="mt8"><summary>Planul de nutriție pentru concurs</summary><ol class="steps">${compGuide(comp, today, kg, s.profile!.bf, !!s.glp1?.on).map((x) => `<li><b>${esc(x.title)}</b><small>${esc(x.when)}</small><p>${esc(x.text)}</p><small class="hint">${esc(x.src)}</small></li>`).join('')}</ol>
  <p class="hint">Dozele pe kg sunt calculate pe ${m} kg: masa ta slabă ÷ 0,85 (cât ai cântări la 15% grăsime). Cărțile le-au stabilit pe sportivi slabi; pe masa totală, cafeina și bicarbonatul ar ieși supradozate. Alegerea asta e a aplicației.</p></details>`
    : comp ? '<p class="hint">Concursul a trecut. Șterge data sau pune-o pe cel următor.</p>' : '<p class="hint">Cu data setată, carbohidrații urmează săptămâna de pregătire pentru concurs, deficitul se oprește cu 10 zile înainte, iar ziua dinainte și cele două zile primesc mai mulți carbohidrați. Primești și planul de masă, cafeină și suplimente din cărți.</p>'}
  </section>`;
}

export function cycleTabHtml(): string {
  const today = ctx.today();
  // the next seven days from today, across the week boundary: each day keeps the numbers of its own week
  const a = fuelWeek(mondayOf(today)), b = fuelWeek(addDays(mondayOf(today), 7));
  const plans = { ...a.plans, ...b.plans };
  const days = [...a.days, ...b.days].filter((d) => d.date >= today).slice(0, 7);
  const what = (d: string) => {
    const p = plans[d];
    const names = (p?.planned ?? []).filter((x) => x.min >= 10).map((x) => x.name);
    return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '') : 'Odihnă';
  };
  const avg = Math.round(days.reduce((a, d) => a + d.c, 0) / 7);
  const count = ORDER.map((k) => [k, days.filter((d) => d.demand === k).length] as const).filter(([, n]) => n);
  const rows = days.map((d) => `<tr class="${d.date === today ? 'now' : ''}${d.date < today ? ' past' : ''}">
      <td><b class="cap">${d.date === today ? 'Azi' : esc(dayShort(d.date))}</b><small>${esc(dayLong(d.date).split(', ')[1] ?? '')}</small></td>
      <td>${demandTag(d.demand)}${d.prefuel ? '<small class="pre">urcat: mâine e HIGH</small>' : ''}<small>${esc(what(d.date))}</small></td>
      <td class="n"><b>${n0(d.c)}</b><small>g carbo</small></td>
      <td class="n"><b>${n0(d.kcal)}</b><small>kcal</small></td></tr>`).join('');
  const s = ctx.get(), manual = s.fuel.mode === 'manual';
  const week = fuelWeek(mondayOf(today));
  const lv = levels(week.days);
  /** Monday = 0, so a date lines up with the week template the user edits. */
  const weekdayOf = (d: string) => (new Date(`${d}T12:00:00`).getDay() + 6) % 7;
  /** What the picker shows for an upcoming day: the user's own class in manual mode, otherwise the class the app
      gave that very day — the same one the wave and the table show, so the screen reads as one. */
  const mine = (d: { date: string; demand: Demand }) =>
    manual ? s.fuel.pattern?.[weekdayOf(d.date)] ?? 'moderate' : d.demand === 'rest' ? 'low' : d.demand;
  const today7 = days.map((d) => ({ label: d.date === today ? 'AZI' : dayShort(d.date).slice(0, 2).toUpperCase(), c: d.c, kind: d.demand, today: d.date === today }));
  const hi = days.reduce((a, d) => (d.c > a.c ? d : a), days[0]!);
  const html = `${head('cycle', 'Carb cycling', manual ? 'Tu alegi zilele. Aplicația îți dă macronutrienții fiecărui tip de zi.' : 'Carbohidrații urmează antrenamentul. Proteinele și grăsimile rămân la fel în fiecare zi.')}
  <div class="pm${pmIn()}">
  ${programSwitch()}
  ${pmHero({ eyebrow: `Azi, ${CARB_LABEL[days[0]!.demand].toLowerCase()}: ${n0(days[0]!.c)} g carbohidrați`, title: 'Valul săptămânii', sub: 'Punctul plin e azi. Culoarea fiecărui punct arată tipul zilei.', art: carbWave(today7), tall: true })}
  ${pmStats([[String(days[0]!.c), 'g carbo azi'], [String(avg), 'media pe zi'], [hi.date === today ? 'AZI' : dayShort(hi.date).slice(0, 3).toUpperCase(), 'ziua cea mai mare'], [String(count.find(([k]) => k === 'high')?.[1] ?? 0), 'zile HIGH']])}
  ${(() => {
    // the one warning an automatic coach must give before a big day: the scale goes up on water, not on fat, and a
    // user who does not expect it cuts calories in response to glycogen (ICECAP: +0,6 kg after a week at maintenance)
    const i = days.findIndex((d) => d.demand === 'high');
    if (i < 0 || i > 2) return '';
    const when = i === 0 ? 'Azi' : i === 1 ? 'Mâine' : `Poimâine, ${dayLong(days[i]!.date).split(', ')[0]},`;
    return `<p class="hint pad">${when} e zi HIGH: ${n0(days[i]!.c)} g de carbohidrați. A doua zi cântarul urcă de obicei cu 0,5–1,5 kg și se așază în 2–4 zile. E apă legată de glicogen, nu grăsime; nu tăia nimic pentru ea.</p>`;
  })()}
  ${pmSect('Macronutrienți pe tip de zi')}
  <section class="card">
    ${fuelBars(lv.map((x) => ({ name: x.name, kind: x.lv, c: x.c, kcal: x.kcal, used: x.used })))}
    <p class="hint">În fiecare zi la fel: ${n0(lv[0]!.p)} g proteine, ${n0(lv[0]!.f)} g grăsimi. Se mută doar carbohidrații, iar săptămâna are exact caloriile planului, așa că valorile se reechilibrează după câte zile HIGH, MEDIUM și LOW alegi.</p>
  </section>
  <section class="card"><h2>Zilele tale</h2>
    ${days.map((d) => { const i = weekdayOf(d.date); const cur = mine(d); return `<div class="pick-row${d.date === today ? ' now' : ''}"><span>${d.date === today ? 'Azi' : esc(WEEK[i]!)}</span><div class="seg small">${PICK.map(([v, l]) => `<button data-cyc="day" data-i="${i}" data-v="${v}" class="${cur === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>`; }).join('')}
    <p class="hint">Aceleași șapte zile ca sus, în aceeași ordine. ${manual ? 'Alegerea ta se aplică în fiecare săptămână în ziua aceea, de azi înainte; zilele trecute rămân cum au fost.' : 'Acum alege aplicația, după antrenamente. Cum atingi o zi, treci pe alegerea ta.'}</p>
    ${manual ? '<button class="ghost wide" data-cyc="auto">Lasă aplicația să aleagă după antrenamente</button>' : ''}
  </section>
  ${pmSect('Valul, în mișcare')}
  <div class="hero-stage" aria-hidden="true"><canvas class="hero-cv" data-kind="carbs" data-j="${esc(JSON.stringify({ c: days.map((d) => d.c), d: days.map((d) => (d.date === today ? 'AZI' : dayShort(d.date).slice(0, 2).toUpperCase())), t: days.map((d) => d.demand), now: 0, intro: !ran }))}"></canvas></div>
  ${pmSect('Următoarele 7 zile')}
  <section class="card cyc-card"><table class="cyc-t">
    <thead><tr><th>Ziua</th><th>Tipul zilei</th><th class="n">Carbo</th><th class="n">Calorii</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p class="hint">În fiecare zi: ${n0(days[0]!.p)} g proteine, ${n0(days[0]!.f)} g grăsimi. Media carbohidraților: ${avg} g pe zi. Fiecare săptămână, de luni până duminică, are exact carbohidrații și caloriile planului. ${count.map(([k, n]) => `${n} ${k === 'high' ? 'HIGH' : k === 'moderate' ? 'MODERATE' : k === 'low' ? 'LOWER' : 'RECOVERY'}`).join(', ')}.</p>
  </section>
  ${pmSect('Cum se face corect')}
  <section class="card">
    <p><b>Carbohidrații după efort.</b> Cele mai multe în zilele cu sesiuni grele (Lower Body, Upper + Power, alergarea lungă), mai puține în zilele cu efort mediu, cele mai puține în zilele de recuperare (mers, mobilitate). Principiul „fuel for the work required”: mănânci carbohidrați pentru munca pe care o ai de făcut.</p>
    <p><b>Săptămâna rămâne aceeași.</b> Carb cycling-ul doar mută carbohidrații între zile. Slăbitul vine din deficitul săptămânii, nu din ciclare: meta-analiza lui Gejl și Nybo (2021, 9 studii) nu a găsit niciun avantaj pentru compoziția corporală, iar un studiu din 2026 pe 30 de femei cu obezitate a dat aceeași pierdere de grăsime ca mâncatul egal în fiecare zi. Ce câștigi e calitatea sesiunilor grele și o zi mai ușor de dus.</p>
    <p><b>Proteinele la fel, zilnic.</b> Țin masa musculară în deficit; nu se ciclează.</p>
    <p><b>Ziua dinaintea unei zile HIGH urcă puțin</b>, ca să intri în antrenamentul greu cu glicogenul refăcut.</p>
    <p><b>În ziua de antrenament</b>, carbohidrații se adună în masa dinainte și în cea de după.</p>
    <button class="ghost wide" data-tab="fuel" data-sub="carbs">Calendar, factori și setări</button>
  </section></div>`;
  ran = true;
  return html;
}

export function cycleAction(el: HTMLElement): boolean {
  const a = el.dataset['cyc'];
  if (a == null) return false;
  if (a === 'day') pickDay(Number(el.dataset['i']), el.dataset['v'] as Demand);
  if (a === 'comp' || a === 'compdel') { const s = ctx.get(); const v = (document.getElementById('compDate') as HTMLInputElement | null)?.value ?? ''; if (a === 'comp' && (!v || v < ctx.today())) { ctx.toast('Alege o dată din viitor.'); return true; } s.fuel.comp = a === 'comp' ? { date: v } : null; s.fuel.sig = ''; fx.recalc = true; freshFuel(); ctx.commit(); ctx.render(); ctx.toast(a === 'comp' ? 'Concurs setat: antrenamentul și mâncarea s-au adaptat.' : 'Concursul a fost șters.'); return true; }
  if (a === 'auto') { const s = ctx.get(); s.fuel.mode = 'auto'; s.fuel.sig = ''; ctx.commit(); ctx.render(); }
  return true;
}
