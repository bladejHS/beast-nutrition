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
  const cp = compPhase(comp, date); if (!cp) return null;
  // 2026-12-06, full reading: ease the deficit 2–4 weeks out (Burke ch. 6; Jeukendrup ch. 15: 3–6 weeks; rapid loss near a
  // competition costs repeated-sprint power, mood and immunity): from 28 days to 11 days before, half the deficit
  if (cp.phase === 'spec' && cp.daysTo <= 28) {
    if (base.kcal >= plan.maintenance) return null;
    const kcal = Math.round((base.kcal + (plan.maintenance - base.kcal) / 2) / 10) * 10;
    const c = Math.max(0, Math.round((kcal - base.p * 4 - base.f * 9) / 4));
    const k = base.p * 4 + c * 4 + base.f * 9;
    return { ...base, kcal: k, c, fiberMin: Math.round((k / 1000) * 14), fiberMax: Math.max(Math.round((k / 1000) * 14), Math.round(c * 0.2)) };
  }
  if (cp.phase !== 'taper' && cp.phase !== 'day1' && cp.phase !== 'day2') return null;
  const kcal = Math.max(base.kcal, plan.maintenance);
  const p = Math.max(base.p, plan.proteinNoDeficit);
  const high = cp.phase !== 'taper' || cp.daysTo === 1;
  // taper days 25% fat; the day before and the two days 22%: more carbohydrate, but a moderate rise, not a load (events under
  // 90 min; glycogen holds ~3 g of water per g and day 1 is body-weight tests: Burke ch. 12, Jeukendrup ch. 6, Benardot)
  const f = Math.round((kcal * (high ? 0.22 : 0.25)) / 9 / 5) * 5;
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  const k = p * 4 + c * 4 + f * 9;
  return { ...base, kcal: k, p, c, f, fiberMin: high ? Math.round(k / 160) : Math.round(k / 100), fiberMax: Math.round((k / 1000) * 15) };
}

export interface CompStep { when: string; title: string; text: string; src: string }

/** The plan from now to the second day, worded for the screen. `kg`, `bf`: today's body; `glp1`: on semaglutide.
 *  2026-12-06: rebuilt after reading Burke & Deakin, Jeukendrup & Gleeson, Kreider and Benardot in full; each step keeps the
 *  books that say it. Where they disagree, the majority (and the safer side for this user) wins. */
export function compGuide(comp: Comp, today: string, kg: number, bf: number, glp1: boolean): CompStep[] {
  const m = doseKg(kg, bf);
  const r = (x: number, s = 5) => Math.round(x / s) * s;
  const d = (n: number) => addDays(comp.date, n);
  const from = (n: number) => (d(n) > today ? `din ${d(n)}` : 'de acum');
  const out: CompStep[] = [];
  out.push({ when: from(-70), title: 'Beta-alanină (opțional, cel mai util supliment pentru probele de 1–6 min)',
    text: `3,2–6,4 g pe zi, în doze mici de 0,8–1,6 g cu mesele (dozele mari dau furnicături inofensive), 4–10 săptămâni înainte; după, 1,2 g pe zi o menține. Ajută la 1000 m, Row 1500 m, Assault Bike, circuit și runda de box; nu la sprint, sărituri sau o serie de forță. Produs testat de terți (Informed Sport / NSF).`, src: 'Jeukendrup cap. 11, Burke cap. 16, Kreider' });
  out.push({ when: from(-70), title: 'Repetă mâncarea de concurs la antrenament',
    text: 'La simulări și la antrenamentele grele mănânci exact ce vei mânca la concurs: aceeași masă, aceeași gustare, aceeași băutură, la aceleași ore. Nimic nou în ziua concursului; stomacul se obișnuiește în câteva săptămâni.', src: 'Burke cap. 13, Jeukendrup cap. 17, Benardot, Kreider' });
  out.push({ when: from(-28), title: 'Deficitul scade la jumătate',
    text: 'Cu 4 săptămâni înainte, aplicația înjumătățește singură deficitul: slăbitul rapid aproape de concurs scade puterea la eforturi repetate, imunitatea și starea. O răceală de 2+ zile în ultimele 6 săptămâni costă performanță: somn, mâini spălate, fără slăbit forțat.', src: 'Burke cap. 6 și 22, Jeukendrup cap. 13 și 15' });
  out.push({ when: from(-10), title: 'Fără deficit în ultimele 10 zile',
    text: 'Caloriile urcă la menținere, proteina rămâne. Antrenamentul scade (tapering), deci nu mânca peste menținere. Nu te cântări în zilele cu mulți carbohidrați: glicogenul reține apă (~3 g la fiecare gram), cântarul urcă fără grăsime.', src: 'Burke cap. 6 și 12, Benardot, Jeukendrup cap. 6' });
  out.push({ when: d(-1), title: 'Ziua dinainte: mai mulți carbohidrați, puține fibre, fără efort care distruge mușchiul',
    text: `Grăsimile scad la ~22% din calorii ca să urce carbohidrații (~6 g/kg). Încărcarea clasică de 10–12 g/kg nu e necesară (probele durează sub 90 de minute) și ar adăuga 1–2 kg de apă la probele cu greutatea corpului. Fibre puține, fără varză, broccoli sau fasole; mâncare cunoscută. Opțional, 2–3 zile de mâncare săracă în fibre scot încă 0,3–0,7 kg. Fără sărituri sau excentrice grele.`, src: 'Burke cap. 12, Jeukendrup cap. 6 și 17, Benardot' });
  out.push({ when: `${comp.date}, cu ${glp1 ? '4' : '3–4'} h înainte`, title: 'Ziua 1: masa de dinainte',
    text: `~${r(m * 2)}–${r(m * 3)} g carbohidrați (2–3 g/kg), proteină moderată, grăsimi și fibre puține (orez sau paste cu pui, pâine cu miere, banană).${glp1 ? ' Semaglutida încetinește stomacul: mănâncă mai devreme și alege și variante lichide (shake de ovăz și lapte, smoothie).' : ''} Termină de mâncat cu cel puțin 1,5–2 h înainte de prima probă. Evită carbohidrații cu 30–60 de minute înainte (pot da o scădere a glicemiei la start); dacă vrei ceva, un gel sau o banană cu 10–15 minute înainte sau la încălzire.`, src: 'SCAN cap. 2, Burke cap. 12, Jeukendrup cap. 6, Benardot' });
  out.push({ when: 'cu 4 h și la start', title: 'Hidratarea',
    text: `~${r(m * 6, 50)} ml (5–7 ml/kg) cu ~4 h înainte, încă ${r(m * 4, 50)} ml dacă urina e închisă la culoare, apoi 300–400 ml la start. Pierderea de apă din timpul zilei să rămână sub 2% din greutate: peste atât scad forța, viteza și mai ales eforturile de 30 s – 2 min. Nu bea mai mult decât transpiri.`, src: 'Burke cap. 13, Jeukendrup cap. 9, Kreider, Benardot' });
  out.push({ when: 'cu ~60 min înainte de 1000 m', title: 'Cafeină (doar dacă ai încercat-o la antrenament)',
    text: `${r(m * 1.5, 10)}–${r(Math.min(m * 3, 300), 10)} mg (1,5–3 mg/kg), dintr-o sursă cu doză cunoscută (tabletă sau gumă; cafeaua variază de la 25 la 200 mg pe ceașcă). Ajută la 1000 m, la runda de box și la circuit; nu ajută la sprint sau la săritură. Peste 3 mg/kg nu crește efectul. Fără cafeină seara, între cele două zile.`, src: 'Burke cap. 16, Jeukendrup cap. 11' });
  out.push({ when: 'între probe (ziua 1)', title: 'Între probe: apă, puțini carbohidrați, pauze',
    text: 'Câteva guri de apă sau băutură sportivă de 6–8% între probe, nu cu mai puțin de 15 minute înainte de următoarea. La pauze de peste 1 oră, 20–40 g carbohidrați ușori. Nimic gras, cu lactoză, fibre sau carbogazos. Între două eforturi maximale scurte (sprint, săritură), cel puțin 2–4 minute de pauză refac energia rapidă.', src: 'Burke cap. 13, Benardot, Jeukendrup cap. 5 și 9' });
  out.push({ when: 'seara după ziua 1', title: 'Refacerea pentru ziua 2',
    text: `În primele 4 h după ultima probă: ~${r(m * 1)} g carbohidrați pe oră, în porții mici, cu ~${r(m * 0.3)} g proteină (0,3 g/kg) imediat. Cina bogată în carbohidrați, proteină la 3–4 h, ~${r(Math.min(40, m * 0.4))} g proteină înainte de somn. 1,25–1,5 L de lichid cu sare pentru fiecare kg pierdut. Fără alcool. Vișinele (suc de vișine) sunt în regulă aici.`, src: 'Burke cap. 14, Jeukendrup cap. 9 și 17, Kreider' });
  out.push({ when: `${d(1)}, cu 3–4 h înainte`, title: 'Ziua 2: masa de dinainte și circuitul',
    text: `Aceeași masă ca în ziua 1 (~${r(m * 2)} g carbohidrați), aceeași hidratare. Circuitul durează ~30–45 min: clătirea gurii cu băutură sportivă 5–10 s ajută fără calorii; băutura propriu-zisă doar dacă trece de ~45 min. Cafeina, ca în ziua 1.`, src: 'Burke cap. 13 și 16, Jeukendrup cap. 6' });
  out.push({ when: 'doar dacă ai testat-o de 2–3 ori la antrenament', title: glp1 ? 'Bicarbonatul de sodiu: nu în cazul tău' : 'Bicarbonat de sodiu (opțional, riscant)',
    text: glp1 ? `Ar ajuta la Row 1500 m și la 1000 m, dar doza (~${r(m * 0.2)} g) dă des greață și diaree, întârzie refacerea glicogenului pentru ziua 2, iar semaglutida încetinește deja stomacul. Plus ~${Math.round(m * 0.2 * 0.27)} g de sodiu. Nu se merită.`
      : `0,2–0,3 g/kg (~${r(m * 0.2)}–${r(m * 0.3)} g) în capsule, cu o masă cu carbohidrați, începând cu 2–2,5 h înainte. Nu în ziua 1: întârzie refacerea glicogenului pentru ziua 2. Niciodată pentru prima dată la concurs.`, src: 'Burke cap. 16, Jeukendrup cap. 3 și 11' });
  out.push({ when: 'opțional: 3–6 zile înainte și cu 2–3 h înainte', title: 'Suc de sfeclă (nitrat)',
    text: '~8 mmol de nitrat: ~500 ml de suc natural sau 2 shoturi concentrate (~140 ml); câteva zile la rând ajută mai mult decât o singură doză. Fără apă de gură antibacteriană sau gumă în ziua aceea (opresc efectul). Poate ajuta la Row și la 1000 m.', src: 'Burke cap. 16, Jeukendrup cap. 11' });
  out.push({ when: 'oricând înainte', title: 'Bolnav sau cu febră',
    text: 'Nu concura cu febră sau cu o infecție generală: riscul crește, iar performanța scade 2–4 zile după ce trec simptomele. Fără antiinflamatoare „preventiv” înainte: irită stomacul și cresc riscul de dezechilibru de sodiu.', src: 'Jeukendrup cap. 13, Burke cap. 22, Benardot' });
  return out;
}
