/* The evidence review of December 2026 that the user brought in (2026-12-20): carb cycling, the strongest fat-loss
   levers and how to measure them. The plan's own rules are in calc.ts, review.ts and auto.ts; this file holds the rest:
   sleep hours, steps, the waist against height, a planned free meal, how far the scale moves on glycogen, and the
   supplements and medicines studied. Pure data and rules, so the thresholds can be tested. */
import type { Sex } from './calc.ts';
import { de } from './words.ts';

/** ISSN: 3–6 mg/kg for performance, the usual ceiling 400 mg a day. */
export const CAFFEINE_DAY_MAX = 400;

/** Nedeltcheva 2010: same scale loss at 5.5 h as at 8.5 h in bed, but 55% less of it fat. */
export const SLEEP_MIN_H = 7;
/** Careau/Pontzer 2021: 28–49% of exercise calories come back as less movement; a step floor protects NEAT. */
export const STEPS_MIN = 8000;

export type WaistLevel = 'ok' | 'raised' | 'high';

export interface WaistRisk { whtr: number; level: WaistLevel; text: string }

/** WHO/IDF cut-offs for Europeans (men 94/102 cm, women 80/88 cm) and the waist-to-height ratio under 0.5. */
export function waistRisk(sex: Sex, waistCm: number, heightCm: number): WaistRisk | null {
  if (!(waistCm > 40 && heightCm > 100)) return null;
  const whtr = Math.round((waistCm / heightCm) * 100) / 100;
  const [raised, high] = sex === 'm' ? [94, 102] : [80, 88];
  const level: WaistLevel = waistCm >= high ? 'high' : waistCm >= raised || whtr >= 0.5 ? 'raised' : 'ok';
  const goal = Math.min(raised, Math.floor(heightCm / 2));
  const text = level === 'ok'
    ? `Talia e sub jumătate din înălțime: riscul legat de grăsimea de pe abdomen e mic.`
    : `Ținta pentru sănătate: talia sub ${goal} cm, adică sub jumătate din înălțime și sub pragul OMS de ${raised} cm. Fiecare centimetru pierdut acolo contează mai mult decât kilogramele de pe cântar.`;
  return { whtr, level, text };
}

/** What the week's sleep and steps say, as advice; neither stops a weekly decision. */
export function habitNotes(c: { sleepH?: number; steps?: number } | undefined): string[] {
  const out: string[] = [];
  if (c?.sleepH != null && c.sleepH < SLEEP_MIN_H) {
    out.push(`Dormi în medie ${String(c.sleepH).replace('.', ',')} ore. Sub 7 ore, același deficit topește mai puțină grăsime și mai mult mușchi (într-un studiu: 55% mai puțină grăsime la 5,5 ore în pat față de 8,5). Ținta: 7–9 ore.`);
  }
  if (c?.steps != null && c.steps < STEPS_MIN) {
    out.push(`Ai în medie ${c.steps.toLocaleString('ro-RO')} ${de(c.steps)}pași pe zi. În dietă corpul mișcă mai puțin fără să observi; 8.000–10.000 de pași pe zi țin cheltuiala sus fără să obosească antrenamentul.`);
  }
  return out;
}

/** A day full of carbs puts 3–4 g of water next to each gram of glycogen stored: weigh-ins wait 3–4 days to mean anything. */
export const GLYCOGEN_WAIT_DAYS = 4;

/** Tsang, Trexler et al. 2025: a planned free meal cut dropout from 36.8% to 15.7%; a typical one is 1000–1500 kcal. */
export const FREE_MEAL_KCAL: [number, number] = [1000, 1500];

export interface Lever { name: string; effect: string; certainty: string }

/** The review's ranking by how much fat each lever moves. Medicines lead it, but only with a doctor. */
export const LEVERS: Lever[] = [
  { name: 'Deficit ținut, 0,5–1% pe săptămână, din alimente puțin procesate', effect: 'Mâncarea ultraprocesată face să mănânci cu 370–500 kcal pe zi mai mult fără să-ți dai seama. Contează densitatea calorică și cât de repede se mănâncă: mâncarea care se mestecă mult taie singură din calorii.', certainty: 'Moderată–ridicată' },
  { name: 'Proteină multă și antrenament de forță', effect: 'Păstrează sau chiar crește masa slabă în deficit. Proteina arde 20–30% din propriile calorii la digestie, față de 5–10% la carbohidrați și 0–3% la grăsimi.', certainty: 'Ridicată' },
  { name: 'Somn de 7–9 ore', effect: 'La aceeași scădere pe cântar, somnul scurt a mutat pierderea de pe grăsime pe mușchi. Somnul recuperat în weekend nu repară tot.', certainty: 'Moderată' },
  { name: 'Pași și mișcare zilnică', effect: '8.000–10.000 de pași pe zi opresc compensarea: corpul ia înapoi 28–49% din caloriile arse la sport prin mai puțină mișcare. HIIT nu topește mai multă grăsime decât cardio-ul ușor; câștigă doar timp.', certainty: 'Ridicată' },
  { name: 'Unelte de aderență: pauze de dietă, carb cycling, post, masă liberă planificată', effect: 'La același deficit, același rezultat ca dieta continuă. Folosește-le dacă te ajută să ții dieta, nu ca să arzi mai mult.', certainty: 'Moderată' },
  { name: 'Suplimente fără rețetă', effect: 'Între 0 și cam 1,3 kg în 2–6 luni. Nu înlocuiesc deficitul.', certainty: 'Scăzută–moderată' },
];

export interface Method { name: string; error: string; use: string }

/** Body-composition methods against the 4-compartment model. */
export const METHODS: Method[] = [
  { name: 'Talia și raportul talie/înălțime', error: 'Indicator indirect, dar robust', use: 'Cel mai bun semn pentru grăsimea de pe abdomen. Mereu în același loc: la buric, de 3 ori, media.' },
  { name: 'Cântarul, media pe săptămână', error: 'Fluctuații de 1–2 kg din apă', use: 'Dimineața, în aceleași condiții. După o zi cu mulți carbohidrați sau o pauză de dietă, așteaptă 3–4 zile.' },
  { name: 'DEXA', error: '±1–3%', use: 'O dată la 3–6 luni. Vede apa din glicogen ca masă slabă.' },
  { name: 'Metoda benzii (US Navy)', error: '±3,5–6 puncte', use: 'Gratuită, bună pentru tendință; subestimează grăsimea la obezitate.' },
  { name: 'Cântar cu impedanță (BIA)', error: '±5–10%', use: 'Nu te baza pe procentul de grăsime afișat: urmează apa, nu grăsimea. Folosește-l doar pentru greutate.' },
];

export interface ExtraSupl { name: string; effect: string; dose: string; level: string }

/** Caffeine for the session: 3 mg per kg, to the nearest 25 mg, never past 400 mg a day. */
export const caffeineMg = (kg: number) => Math.min(CAFFEINE_DAY_MAX, Math.round((kg * 3) / 25) * 25);

/** The review's supplement table, with the meta-analysis numbers. */
export const SUPPLEMENTS: ExtraSupl[] = [
  { name: 'Pudră proteică (zer, cazeină, vegetală)', effect: 'Indirect, dar puternic: te ajută să atingi proteina zilei cu calorii puține și ține de foame.', dose: '20–30 g pe porție, când îți lipsește proteina.', level: 'Ridicată, ca sprijin' },
  { name: 'Creatină monohidrat', effect: 'Nu arde grăsime; ține forța și mușchii în deficit. Apa pe care o trage în mușchi strică citirea pe cântarele cu impedanță și la DEXA.', dose: '3–5 g pe zi.', level: 'Ridicată, pentru antrenament' },
  { name: 'Extract de ceai verde (catechine, EGCG)', effect: '−0,65 kg și −1,1 cm talie în medie (20 de studii, 3–24 săptămâni).', dose: '400–500 mg EGCG pe zi, cu mâncare.', level: 'Moderată, efect mic' },
  { name: 'Extract de cafea verde', effect: '−1,3 kg în medie, în studii scurte și mici.', dose: 'Cum scrie pe produs; studiile au sub 12 săptămâni.', level: 'Moderată, efect mic' },
  { name: 'CLA', effect: '−0,7 kg greutate în 15 studii; relevanța e incertă.', dose: '—', level: 'Scăzută–moderată' },
  { name: 'Cafeina, pentru slăbit', effect: 'Singură nu scade semnificativ greutatea. Ajută la antrenament (3–6 mg pe kg).', dose: `Cel mult ${CAFFEINE_DAY_MAX} mg pe zi; nu seara, ca să nu strice somnul.`, level: 'Ridicată ca stimulent' },
  { name: 'Fibre solubile (psyllium, glucomanan, guar)', effect: 'Meta-analizele nu găsesc scădere în greutate. Sunt bune pentru digestie, nu pentru slăbit.', dose: '3–10 g, cu multă apă.', level: 'Scăzută pe slăbire' },
  { name: 'Berberină', effect: 'Datele bune lipsesc; cifrele circulă mai ales în reclame.', dose: '—', level: 'Scăzută' },
  { name: '„Peptide de cercetare” (AOD-9604, MOTS-c)', effect: 'AOD-9604 nu a slăbit pe nimeni într-un studiu pe 536 de oameni; MOTS-c nu are date la om. Puritatea și doza nu sunt controlate.', dose: 'Nu.', level: 'Fără dovezi' },
];

export interface Drug { name: string; how: string; loss: string; status: string }

/** Incretin medicines as of 7 December 2026, intention-to-treat where given. */
export const DRUGS: Drug[] = [
  { name: 'Liraglutidă 3 mg (Saxenda)', how: 'injecție zilnică', loss: '−8%', status: 'Aprobată' },
  { name: 'Semaglutidă 2,4 mg (Wegovy)', how: 'injecție săptămânală', loss: '−14,9% în 68 săpt.', status: 'Aprobată; protecție cardiovasculară dovedită' },
  { name: 'Semaglutidă orală 25 mg', how: 'tabletă zilnică, pe stomacul gol', loss: '−13,6% în 64 săpt.', status: 'Aprobată în SUA și UE' },
  { name: 'Semaglutidă 7,2 mg', how: 'injecție săptămânală', loss: '−18,7 până la −20,7% în 72 săpt.', status: 'Aprobată în UE și SUA (2026)' },
  { name: 'Orforglipron 36 mg', how: 'tabletă zilnică, fără reguli de masă', loss: '−11,2% în 72 săpt.', status: 'Aprobat în SUA; aviz pozitiv EMA (oct. 2026)' },
  { name: 'Tirzepatidă 15 mg (Mounjaro)', how: 'injecție săptămânală', loss: '−20,9% în 72 săpt.', status: 'Aprobată; poate scădea efectul anticoncepționalelor' },
  { name: 'CagriSema', how: 'injecție săptămânală', loss: '−20,4% în 68 săpt.', status: 'Neaprobat' },
  { name: 'Retatrutidă', how: 'injecție săptămânală', loss: '−25 până la −28% în 80 săpt.', status: 'Neaprobată; cererea e plănuită pentru 2027' },
];

/** Daily water on a GLP-1 medicine: at least 35 ml per kg. */
export const glp1WaterL = (kg: number) => Math.round((kg * 35) / 100) / 10;
