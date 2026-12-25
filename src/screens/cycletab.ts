/* The Carb Cycling tab (2026-11-15, the user: "când activez opțiunea carb cycling apare un tab nou jos, cu o iconiță
   cu ciclare și o pâine", and a table with each day and what kind of carb cycling day it is). Only there while the
   cycling is on. The numbers are the same week the rest of the app uses (state.ts fuelWeek). */
import { ctx, dayLong, dayShort, esc, n0, nb } from '../app.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { CARB_LABEL, type Demand } from '../logic/training.ts';
import { carbChart, dayRow } from './carbweek.ts';
import { openDay } from './fuel.ts';
import { photoHero } from './hero.ts';
import { sect } from './parts.ts';
import { fuelWeek } from './state.ts';

/** What the user picks from (2026-11-21: "tu doar dă-mi macronutrienții pentru low, medium, high"). */
const PICK: [Demand, string][] = [['low', 'Low'], ['moderate', 'Medium'], ['high', 'High']];
const WEEK = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];

/** Macros of each kind of day this week. A kind the week does not use is shown at the rate the week pays the others. */
function levels(days: { demand: Demand; c: number; p: number; f: number; planC: number; fixed: boolean }[]) {
  const f = ctx.get().fuel.factors;
  const open = days.filter((d) => !d.fixed);
  const ref = open.length ? open : days;
  const k = ref.reduce((a, d) => a + d.c, 0) / Math.max(1, ref.reduce((a, d) => a + d.planC * f[d.demand], 0));
  const p = days[0]?.p ?? 0, fat = days[0]?.f ?? 0, planC = Math.round(ref.reduce((a, d) => a + d.planC, 0) / ref.length);
  const grams = PICK.map(([lv]) => {
    const real = open.filter((d) => d.demand === lv);
    return { real: real.length > 0, c: real.length ? Math.round(real.reduce((a, d) => a + d.c, 0) / real.length) : Math.round(planC * f[lv] * k) };
  });
  // a kind the week does not have never looks bigger than the one above it
  for (let i = grams.length - 2; i >= 0; i--) { const x = grams[i], up = grams[i + 1]; if (x && up && !x.real) x.c = Math.min(x.c, up.c); }
  return PICK.map(([lv, name], i) => {
    const c = grams[i]?.c ?? 0;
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

/** The next seven days from today, across the week boundary: each day keeps the numbers of its own week. */
function ahead() {
  const today = ctx.today();
  const a = fuelWeek(mondayOf(today)), b = fuelWeek(addDays(mondayOf(today), 7));
  return { plans: { ...a.plans, ...b.plans }, days: [...a.days, ...b.days].filter((d) => d.date >= today).slice(0, 7) };
}

export function cycleHero(): string {
  const { days } = ahead(), first = days[0];
  if (!first) return '';
  const top = days.reduce((a, d) => (d.c > a.c ? d : a), first), high = days.filter((d) => d.demand === 'high').length;
  return photoHero({
    photo: 'flatlay', pos: '50% 50%', kicker: `Azi, ${CARB_LABEL[first.demand].toLowerCase()}`, title: 'Carb cycling',
    sub: ctx.get().fuel.mode === 'manual' ? 'Tu alegi zilele, aplicația îți dă macronutrienții.' : 'Carbohidrații urmează antrenamentul.',
    facts: [[`${n0(days.reduce((a, d) => a + d.c, 0) / 7)} g`, 'media pe zi'], [top.date === first.date ? 'Azi' : dayLong(top.date).split(', ')[0]?.replace(/^./, (c) => c.toUpperCase()) ?? '', 'cea mai mare zi'], [String(high), high === 1 ? 'zi High' : 'zile High']],
  });
}

const HOW: [string, string][] = [
  ['Carbohidrații după efort', 'Cele mai multe în zilele cu sesiuni grele (Lower Body, Upper + Power, alergarea lungă), mai puține în zilele cu efort mediu, cele mai puține în zilele de recuperare (mers, mobilitate). Mănânci carbohidrați pentru munca pe care o ai de făcut.'],
  ['Săptămâna rămâne aceeași', 'Carb cycling doar mută carbohidrații între zile. Slăbitul vine din deficitul săptămânii, nu din ciclare: meta-analiza lui Gejl și Nybo (2021, 9 studii) nu a găsit niciun avantaj pentru compoziția corporală, iar un studiu din 2026 pe 30 de femei cu obezitate a dat aceeași pierdere de grăsime ca mâncatul egal în fiecare zi. Ce câștigi e calitatea sesiunilor grele și o zi mai ușor de dus.'],
  ['Ziua High rămâne la mențineri', 'Cea mai mare zi a săptămânii nu trece de caloriile de mențineri; diferența se ia din zilele ușoare, nu se adaugă.'],
  ['Cui îi folosește', 'Celor cu zile foarte diferite: sesiuni grele cu peste 10 seturi pe grupă, două antrenamente pe zi, forță plus anduranță. Dacă te antrenezi cu cel mult 10 seturi pe grupă sau ți se pare greu să ții trei ținte, o singură țintă zilnică dă același rezultat.'],
  ['Cântarul minte după o zi High', 'Apa din glicogen apare ca masă slabă la DEXA și pe cântarele cu impedanță.'],
  ['Proteinele, la fel zilnic', 'Țin masa musculară în deficit; nu se ciclează.'],
  ['Ziua dinaintea unei zile High', 'Urcă puțin, ca să intri în antrenamentul greu cu glicogenul refăcut.'],
  ['În ziua de antrenament', 'Carbohidrații se adună în masa dinainte și în cea de după.'],
];

/** The day read on the chart. */
let pick = '';

export function cycleTabHtml(): string {
  const s = ctx.get(), today = ctx.today(), manual = s.fuel.mode === 'manual';
  const { days, plans } = ahead();
  if (!days.some((d) => d.date === pick)) pick = today;
  const lv = levels(fuelWeek(mondayOf(today)).days);
  const max = Math.max(1, ...lv.map((x) => x.c));
  /** Monday = 0, so a date lines up with the week template the user edits. */
  const weekdayOf = (d: string) => (new Date(`${d}T12:00:00`).getDay() + 6) % 7;
  /** What the picker shows for an upcoming day: the user's own class in manual mode, otherwise the class the app
      gave that very day, the same one the chart and the list show, so the screen reads as one. */
  const mine = (d: { date: string; demand: Demand }) =>
    manual ? s.fuel.pattern?.[weekdayOf(d.date)] ?? 'moderate' : d.demand === 'rest' ? 'low' : d.demand;
  // the one warning an automatic coach must give before a big day: the scale goes up on water, not on fat, and a
  // user who does not expect it cuts calories in response to glycogen (ICECAP: +0,6 kg after a week at maintenance)
  const at = days.findIndex((d) => d.demand === 'high'), big = days[at];
  const when = at === 0 ? 'Azi' : at === 1 ? 'Mâine' : `Poimâine, ${big ? dayLong(big.date).split(', ')[0] : ''},`;
  return `${carbChart(days, pick, 'data-cyc="pick"')}
  ${big && at <= 2 ? `<p class="coach">${when} e zi High: ${n0(big.c)} g de carbohidrați. A doua zi cântarul urcă de obicei cu 1–&NoBreak;2&nbsp;kg, doar apă.</p><p class="hint">Fiecare gram de glicogen ține 3–4 g de apă. Nu e grăsime: nu tăia nimic pentru ea și așteaptă 3–4 zile până judeci cântarul.</p>` : ''}
  ${sect('Trei feluri de zi')}
  <div class="kinds chart-box">${lv.map((x) => `<div class="${x.used || !lv.some((y) => y.used) ? '' : 'off'}"><p><b>${x.c}<small> g</small></b><u style="height:${Math.max(2, Math.round((x.c / max) * 104))}px" data-bar="kind-${x.lv}" data-axis="y" data-to="1"></u></p><h3>${x.name}</h3><small>${nb(n0(x.kcal), 'kcal')}</small></div>`).join('')}</div>
  <p class="hint">Proteinele (${n0(lv[0]?.p ?? 0)} g) și grăsimile (${n0(lv[0]?.f ?? 0)} g) sunt la fel în fiecare zi. Se mută doar carbohidrații, iar săptămâna are exact caloriile planului: valorile se reechilibrează după câte zile din fiecare fel ai.</p>
  ${sect('Următoarele 7 zile')}
  <div class="drs">${days.map((d) => { const p = plans[d.date]; return p ? dayRow(d, p, today, 'data-cyc="open"') : ''; }).join('')}</div>
  ${sect('Alege tu zilele')}
  <p class="hint">${manual ? 'Alegerea ta se aplică în fiecare săptămână în ziua aceea, de azi înainte. Zilele trecute rămân cum au fost.' : 'Acum alege aplicația, după antrenamente. Cum atingi o zi, treci pe alegerea ta.'}</p>
  <div class="pick-rows">${days.map((d) => { const i = weekdayOf(d.date), cur = mine(d); return `<div><span>${d.date === today ? 'Azi' : esc(WEEK[i] ?? dayShort(d.date))}</span><div class="seg">${PICK.map(([v, l]) => `<button data-cyc="day" data-i="${i}" data-v="${v}" class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div></div>`; }).join('')}</div>
  ${manual ? '<button class="ghost wide" data-cyc="auto">Lasă aplicația să aleagă după antrenamente</button>' : ''}
  ${sect('Cum funcționează')}
  <div class="folds">${HOW.map(([t, x]) => `<details class="sub"><summary>${t}</summary><p class="hint">${x}</p></details>`).join('')}</div>
  <button class="ghost wide" data-tab="fuel" data-sub="carbs">Calendar, factori și setări</button>`;
}

export function cycleAction(el: HTMLElement): boolean {
  const a = el.dataset['cyc'];
  if (a == null) return false;
  if (a === 'pick') { pick = el.dataset['v'] ?? ''; ctx.render(); }
  if (a === 'open') openDay(el.dataset['v'] ?? '', 'cicl');
  if (a === 'day') { const v = PICK.find(([k]) => k === el.dataset['v']); if (v) pickDay(Number(el.dataset['i']), v[0]); }
  if (a === 'auto') { const s = ctx.get(); s.fuel.mode = 'auto'; s.fuel.sig = ''; ctx.commit(); ctx.render(); }
  return true;
}
