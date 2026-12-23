/* The food review of December 2026 that the user brought in (2026-12-21): which foods sold in Romania have real
   evidence behind them, what they cost, and what blocks them. Only the parts that fit a cut were kept: its sample
   day and carb loading are written for 70–80 kg athletes performing, not for someone losing fat, so the plan's own
   calories and macros stay as they are. */
import type { Demand } from './training.ts';

/** CIO 2018: 5–9 mmol (310–560 mg) 2–3 h before; ~400 mg is the review's working dose. */
export const NITRATE_MG = 400;
/** Under 90 minutes before, the nitrate has not yet turned into nitrite. */
export const NITRATE_LEAD_MIN = 150;

export interface NitrateFood { name: string; mgPer100: number; note: string }

/** Median nitrate per 100 g raw. Boiling loses up to half, so the grams are for raw or steamed. */
export const NITRATE_FOODS: NitrateFood[] = [
  { name: 'Rucola', mgPer100: 314, note: 'crudă, în salată' },
  { name: 'Sfeclă roșie', mgPer100: 180, note: 'crudă, rasă, sau la abur' },
  { name: 'Mangold', mgPer100: 179, note: 'la abur' },
  { name: 'Ridiche albă', mgPer100: 142, note: 'crudă' },
];

/** Grams of a food for the dose, to the nearest 10 g. */
export const nitrateGrams = (mgPer100: number, mg = NITRATE_MG) => Math.round(((mg / mgPer100) * 100) / 10) * 10;

const toMin = (hhmm: string) => { const [h = 0, m = 0] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHhmm = (min: number) => { const x = ((min % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

export interface FoodTip { title: string; body: string }

/** The nitrate only pays off in hard efforts of 12–40 minutes, so it is suggested on high-demand days alone. */
export function nitrateTip(demand: Demand | null, start: string): FoodTip | null {
  if (demand !== 'high' || !/^\d{1,2}:\d{2}$/.test(start)) return null;
  const beet = NITRATE_FOODS[1]!, rocket = NITRATE_FOODS[0]!;
  return {
    title: `Sfeclă sau rucola la ${toHhmm(toMin(start) - NITRATE_LEAD_MIN)}`,
    body: `Antrenament greu la ${start}: ${nitrateGrams(beet.mgPer100)} g sfeclă roșie crudă sau la abur ori ${nitrateGrams(rocket.mgPer100)} g rucola, cu 2–3 ore înainte, dau cam ${NITRATE_MG} mg nitrați (în studii, cu 3–\u20605% mai mult la eforturi intermitente de 12–\u206040 min). Nu fierbe sfecla și nu folosi apă de gură antiseptică în următoarele 2 ore: oprește efectul.`,
  };
}

export interface FoodRule { title: string; body: string; certainty: string }

/** The review's rules that hold whatever the calories; one is shown each day, all of them in Plan. */
export const FOOD_RULES: FoodRule[] = [
  { title: 'Fierul: cafeaua și ceaiul departe de masă', body: 'Cafeaua scade absorbția fierului din plante cu până la 64%, ceaiul cu 41–95%, lactatele cu cam 20%. Bea-le la 1–2 ore de mesele cu linte, fasole, ovăz sau hrișcă.', certainty: 'Ridicată' },
  { title: 'Vitamina C lângă leguminoase', body: 'Ardei gras crud, varză murată sau o lingură de cătină lângă linte sau hrișcă cresc absorbția fierului de aproape 3 ori. Puțină carne în aceeași masă o crește și ea cu 100–180%.', certainty: 'Ridicată' },
  { title: 'Pește gras mic, de 2–3 ori pe săptămână', body: 'Macrou, hering, sardine sau păstrăv curcubeu: omega-3 EPA+DHA, vitamina D, seleniu și mercur foarte puțin. Evită peștele-spadă și tonul mare. Păstrăvul de crescătorie e la fel de bun ca cel sălbatic.', certainty: 'Ridicată' },
  { title: 'Fără doze mari de antioxidanți după sală', body: 'Vitamina C sau E în doze mari imediat după antrenament poate frâna adaptarea mușchilor. Fructele și legumele în porții normale sunt în regulă; pastilele, nu în perioadele de construcție.', certainty: 'Moderată' },
  { title: 'Ficatul de vită, o dată pe săptămână', body: '100 g acoperă de peste 20 de ori necesarul de B12 și mult cupru și fier, dar are foarte multă vitamina A. O porție pe săptămână, nu zilnic. Inima de vită sau de porc are de 8 ori mai mult CoQ10 decât pieptul de pui.', certainty: 'Moderată' },
  { title: 'Creatina: din plic, nu din carne', body: 'Pentru 3 g pe zi ți-ar trebui cam 750 g de vită sau 300–460 g de hering zilnic. 3–5 g de creatină monohidrat costă mult mai puțin.', certainty: 'Ridicată' },
  { title: 'Murăturile vii stau la frigider', body: 'Doar varza murată și murăturile în saramură, nepasteurizate, de la raftul frigorific, au culturi vii. Cele în oțet sau ținute la temperatura camerei, nu. Atenție la sare dacă ai tensiunea mare.', certainty: 'Moderată' },
  { title: 'Chefirul pentru intestin', body: 'Un pahar de chefir natural (250 ml, 9 g proteine, 140 kcal) a crescut diversitatea florei intestinale într-un studiu pe sportive. Alege varianta neîndulcită.', certainty: 'Scăzută–moderată' },
  { title: 'Miere doar de la stupine cunoscute', body: 'Un sfert din mierea controlată în România a fost neconformă, iar testele de acasă nu prind siropurile. Evită borcanele cu „amestec de miere din state membre și nemembre UE”.', certainty: 'Ridicată' },
  { title: 'Nuci și semințe la rece și uscat', body: 'Căldura și umezeala favorizează aflatoxinele. Ține nucile, semințele și cerealele în recipiente închise, la rece. Inul brun se macină chiar înainte de masă.', certainty: 'Ridicată' },
  { title: 'Superalimentele de import nu bat baza', body: 'Quinoa costă de 8 ori mai mult decât orezul pe 100 g carbohidrați, chia de 4 ori mai mult decât inul pe omega-3. Spirulina, maca, goji și chlorella nu au dovezi pentru performanță.', certainty: 'Ridicată' },
];

/** The same rule all day, a different one each day: the date's day count picks it. */
export function ruleOfDay(date: string): FoodRule {
  const days = Math.floor(Date.parse(`${date}T12:00:00Z`) / 86_400_000);
  return FOOD_RULES[((days % FOOD_RULES.length) + FOOD_RULES.length) % FOOD_RULES.length]!;
}

export interface CheapFood { name: string; cost: string; note: string }

/** Romanian prices of November–December 2026, per 30 g of protein. */
export const CHEAP_PROTEIN: CheapFood[] = [
  { name: 'Soia boabe', cost: '1,50 lei', note: 'cea mai ieftină proteină completă' },
  { name: 'Piept de pui', cost: '2,33–3,72 lei', note: 'reperul zilnic' },
  { name: 'Linte verde', cost: '3,50 lei', note: 'cu vitamina C, pentru fier' },
  { name: 'Ouă', cost: '4,79 lei', note: 'colină, aminoacizi compleți' },
  { name: 'Brânză de vaci', cost: '6,16 lei', note: 'cazeină, bună seara' },
  { name: 'Vită slabă', cost: '6,62 lei', note: 'fier hem, zinc, B12' },
  { name: 'Quinoa', cost: '9,79 lei', note: 'scumpă pentru ce dă' },
];

/** Per 100 g of carbohydrate. */
export const CHEAP_CARBS: CheapFood[] = [
  { name: 'Orez alb', cost: '0,89 lei', note: 'variază cu cartofi și ovăz, pentru arsen' },
  { name: 'Cartofi', cost: '2,16 lei', note: 'sățioși' },
  { name: 'Fulgi de ovăz', cost: '2,83 lei', note: 'cu fibre' },
  { name: 'Hrișcă', cost: '3,24 lei', note: 'fără gluten' },
  { name: 'Quinoa', cost: '7,19 lei', note: 'de 8 ori orezul' },
];
