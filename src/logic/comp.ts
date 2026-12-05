/* The competition (2026-12-05). The user's test, ~April 2027, two days:
   Day 1, separate events: 1000 m, 50 m, 70 push-ups, 60 sit-ups, 60 squats (unbroken), standing long jump, dead hang 90 s,
   one sparring round. Day 2, one continuous circuit for time (~30–45 min): Row 1500 m, rope climb, push-ups, pull-ups, curls,
   dips, squats, sit-ups, bench 50 kg, bench jumps, 1000 m Assault Bike.

   What the books say for events like these, read for this (impartial: the books decide, not the app's habits):
   • Burke & Deakin, Clinical Sports Nutrition, ch. 6, 12, 13, 14, 16; SCAN handbook ch. 2, 6, 7, 11; Jeukendrup & Gleeson ch. 6, 11;
     Clark ch. 7, 9.
   • Events under 90 min do not need carbohydrate loading (Burke ch. 12, SCAN ch. 2): a high-carbohydrate day before is enough,
     as in tournaments; the energy restriction stops before competition (Burke ch. 6: no aggressive deficit in the lead-up).
   • Fat makes room for carbohydrate on those days, but stays at 20% of energy or more (SCAN ch. 4).
   • Pre-event meal 1–4 g/kg carbohydrate 1–4 h before, low fat, low fibre, familiar (SCAN ch. 2, Burke ch. 12).
   • Under 30 min: no fuel needed during, start hydrated, rehydrate between sessions; 30–60 min: mouth rinse or a little
     carbohydrate (Burke ch. 13).
   • Caffeine 1–3 mg/kg about 60 min before; no extra benefit above that, no withdrawal needed (Burke ch. 16).
   • Beta-alanine 3.2–6.4 g/day in doses of 0.4–1.6 g for 4–10 weeks for efforts of 1–4 min (Jeukendrup ch. 11).
   • Sodium bicarbonate 0.2–0.3 g/kg 1–3 h before; the main side effect is gastrointestinal distress (Burke ch. 16).
   • Nitrate 6–8 mmol (~500 ml beetroot juice) 2–3 h before (Jeukendrup ch. 11); benefits smaller in well-trained athletes.
   • Recovery between the two days: carbohydrate and 0.3 g/kg protein soon after, a normal high-carbohydrate dinner, protein
     before sleep, 1.25–1.5 L of fluid with sodium per kg lost (SCAN ch. 6, Burke ch. 14).
   Doses per kg are given on the lean-adjusted mass (lean mass ÷ 0.85) for a body over 25% fat: per-kg doses were set on
   lean athletes, and total mass would overdose caffeine and bicarbonate. That choice is this app's, said on screen. */
import type { DayTarget, Plan } from './calc.ts';
import { addDays } from './review.ts';

export interface Comp { date: string }
export type CompPhase = 'gen' | 'spec' | 'taper' | 'day1' | 'day2';

const gap = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** Where `date` sits before the competition. Null when there is none, or it is over. */
export function compPhase(comp: Comp | null | undefined, date: string): { phase: CompPhase; daysTo: number } | null {
  if (!comp?.date) return null;
  const daysTo = gap(date, comp.date);
  if (daysTo < -1) return null;
  if (daysTo === 0) return { phase: 'day1', daysTo };
  if (daysTo === -1) return { phase: 'day2', daysTo };
  if (daysTo <= 10) return { phase: 'taper', daysTo };
  return { phase: Math.ceil(daysTo / 7) <= 8 ? 'spec' : 'gen', daysTo };
}

/** Mass the per-kg doses are taken on: lean mass ÷ 0.85 (what the body weighs at 15% fat), never more than the real mass. */
export const doseKg = (kg: number, bf: number) => Math.round(Math.min(kg, (kg * (1 - bf / 100)) / 0.85));

/**
 * The day's target in the competition window, or null outside it. From 10 days before to the second day: maintenance
 * calories, the protein of a non-deficit day; on the day before and both days fat drops to 22% of energy so the
 * carbohydrate rises (never under 20%: SCAN ch. 4).
 */
export function compTarget(plan: Plan, comp: Comp | null | undefined, date: string, base: DayTarget): DayTarget | null {
  const cp = compPhase(comp, date); if (!cp || (cp.phase !== 'taper' && cp.phase !== 'day1' && cp.phase !== 'day2')) return null;
  const kcal = Math.max(base.kcal, plan.maintenance);
  const p = Math.max(base.p, plan.proteinNoDeficit);
  const high = cp.phase !== 'taper' || cp.daysTo === 1;
  const f = Math.round((kcal * (high ? 0.22 : 0.27)) / 9 / 5) * 5;
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  const k = p * 4 + c * 4 + f * 9;
  return { ...base, kcal: k, p, c, f, fiberMin: high ? Math.round(k / 160) : Math.round(k / 100), fiberMax: Math.round((k / 1000) * 15) };
}

export interface CompStep { when: string; title: string; text: string; src: string }

/** The plan from now to the second day, worded for the screen. `kg`, `bf`: today's body; `glp1`: on semaglutide. */
export function compGuide(comp: Comp, today: string, kg: number, bf: number, glp1: boolean): CompStep[] {
  const m = doseKg(kg, bf);
  const r = (x: number, s = 5) => Math.round(x / s) * s;
  const d = (n: number) => addDays(comp.date, n);
  const out: CompStep[] = [];
  const ba = d(-70);
  out.push({ when: ba > today ? `de pe ${ba}` : 'de acum', title: 'Beta-alanină (opțional, cel mai util supliment pentru probele de 1–6 min)',
    text: `3,2–6,4 g pe zi, în doze de 0,8–1,6 g cu mesele (dozele mari dau furnicături inofensive), cel puțin 4 și ideal 8–10 săptămâni înainte: Row 1500 m, 1000 m și circuitul sunt exact eforturile la care ajută. Produs testat de terți (Informed Sport / NSF).`, src: 'Jeukendrup cap. 11, AIS grupa A' });
  out.push({ when: d(-10) > today ? `din ${d(-10)}` : 'acum', title: 'Fără deficit în ultimele 10 zile',
    text: 'Caloriile urcă la menținere, proteina rămâne. Slăbitul se oprește aici: în tapering, energia completă ajută refacerea și performanța mai mult decât un kilogram în minus. Aplicația face asta singură.', src: 'Burke cap. 6 și 12' });
  out.push({ when: d(-1), title: 'Ziua dinainte: carbohidrați mai mulți, fibre mai puține',
    text: `Grăsimile scad la ~22% din calorii ca să facă loc carbohidraților; mese familiare, fără mâncare nouă, fibre și legume crude puține seara. Încărcarea clasică (10–12 g/kg) nu e necesară: probele durează sub 90 de minute. Bea până urina e deschisă la culoare.`, src: 'Burke cap. 12, SCAN cap. 2' });
  out.push({ when: `${comp.date}, cu 3–4 h înainte`, title: 'Ziua 1: masa de dinainte',
    text: `~${r(m * 2)}–${r(m * 3)} g carbohidrați (2–3 g/kg), proteină moderată, grăsimi și fibre puține: de exemplu orez sau paste cu pui, pâine cu miere, banană. Plus 5–7 ml/kg de apă (~${r(m * 6, 50)} ml) cu 4 h înainte.`, src: 'SCAN cap. 2 și 6, Burke cap. 12' });
  out.push({ when: 'cu ~60 min înainte de prima probă', title: 'Cafeină (doar dacă ai încercat-o la antrenament)',
    text: `${r(m * 1.5, 10)}–${r(Math.min(m * 3, 300), 10)} mg (1,5–3 mg/kg). Peste 3 mg/kg nu crește efectul, doar riscul de tremur și puls mare. Nu e nevoie să renunți la cafea înainte.`, src: 'Burke cap. 16' });
  out.push({ when: 'între probe (ziua 1)', title: 'Între probe: apă și puțini carbohidrați',
    text: 'Probele sunt scurte: nu ai nevoie de mâncare în timpul lor, doar să pornești hidratat. Între ele, câteva guri de apă sau băutură sportivă și, dacă pauza e de peste 1 oră, 20–40 g carbohidrați ușori (banană, batoane, gel).', src: 'Burke cap. 13' });
  out.push({ when: 'seara după ziua 1', title: 'Refacerea pentru ziua 2',
    text: `Imediat după: ~${r(m * 1)} g carbohidrați și ~${r(m * 0.3)} g proteină (0,3 g/kg). Cina obișnuită, bogată în carbohidrați; ~${r(m * 0.4)} g proteină (cazeină, brânză de vaci) înainte de somn. Câte 1,25–1,5 L de lichid cu sare pentru fiecare kg pierdut în timpul zilei. Somn cât mai lung.`, src: 'Burke cap. 14, SCAN cap. 3 și 6' });
  out.push({ when: `${d(1)}, cu 3 h înainte`, title: 'Ziua 2: masa de dinainte și circuitul',
    text: `Aceeași masă ca în ziua 1 (~${r(m * 2)} g carbohidrați). Circuitul durează ~30–45 min: o băutură sportivă sau clătirea gurii cu ea ajută dacă trece de 30 de minute; altfel apa ajunge. Cafeina, ca în ziua 1.`, src: 'Burke cap. 13 și 16' });
  out.push({ when: 'doar dacă ai testat-o de 2–3 ori la antrenament', title: glp1 ? 'Bicarbonatul de sodiu: nu în cazul tău' : 'Bicarbonat de sodiu (opțional, riscant)',
    text: glp1 ? `Ar ajuta la Row 1500 m și la 1000 m, dar doza (~${r(m * 0.2)} g, 0,2 g/kg) dă des greață, crampe și diaree, iar semaglutida încetinește deja stomacul. Plus ~${Math.round(m * 0.2 * 0.27)} g de sodiu. Nu se merită pentru tine.`
      : `0,2–0,3 g/kg (~${r(m * 0.2)}–${r(m * 0.3)} g) cu o masă cu carbohidrați, 2–3 h înainte, în capsule. Efectul principal advers e la stomac: niciodată pentru prima dată la concurs.`, src: 'Burke cap. 16' });
  out.push({ when: 'opțional, cu 2–3 h înainte', title: 'Suc de sfeclă (nitrat)',
    text: '~500 ml de suc natural sau 70 ml concentrat (6–8 mmol nitrat). Poate ajuta la Row și la 1000 m; efectul e mai mic la sportivii foarte antrenați. Testat întâi la antrenament.', src: 'Jeukendrup cap. 11' });
  return out;
}
