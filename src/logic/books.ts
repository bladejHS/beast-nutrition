/* What the sports-nutrition books add on top of Norton (2026-12-05, the user: "citește fiecare cuvânt din aceste
   cărți ... implementează-le în NUTRIX fără să existe conflict, totul automatizat").

   Read for this: Clark, Sports Nutrition Guidebook; SCAN/Karpinski & Rosenbloom, Sports Nutrition: A Handbook for
   Professionals; Jeukendrup & Gleeson, Sport Nutrition; Burke & Deakin, Clinical Sports Nutrition; Kreider,
   Exercise & Sport Nutrition; Benardot, Advanced Sports Nutrition; Ryan, Sports Nutrition for Endurance Athletes.

   Norton's plan (calc.ts, review.ts) still decides the numbers. This file only reads what was actually eaten and says
   where the day's shape breaks a rule every one of those books agrees on. Nothing here changes a target by itself:
   it is a weekly audit, worded as what to do next, and it stays quiet on thin data. */

export interface MealTotal { kcal: number; p: number; f: number; fiber: number }
export interface LoggedDay { date: string; meals: MealTotal[] }

export interface BookNote {
  id: 'ok' | 'backload' | 'breakfast' | 'protein-spread' | 'fat-low' | 'fibre-low';
  level: 'watch' | 'good';
  title: string;
  body: string;
  /** Which books say it, short. */
  src: string;
}

/** Days with this much logged count; fewer and the audit says nothing. */
export const MIN_DAYS = 4;

/** Protein that makes a meal count for muscle: 0.25–0.3 g/kg (SCAN ch. 3, Burke ch. 4), never asked above 40 g. */
export const proteinPerMeal = (kg: number) => Math.round(Math.min(40, Math.max(20, 0.3 * kg)));

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const ro = (v: number) => String(Math.round(v));

/**
 * The week's audit. `days`: the last days with food logged, each as its meals in order; days logged under half the
 * target should already be left out, so a forgotten dinner does not read as back-loading.
 */
export function bookAudit(days: LoggedDay[], kg: number): BookNote[] {
  const full = days.filter((d) => d.meals.filter((m) => m.kcal > 0).length >= 2);
  if (full.length < MIN_DAYS) return [];
  const out: BookNote[] = [];
  const day = (d: LoggedDay) => d.meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, f: a.f + m.f, fiber: a.fiber + m.fiber }), { kcal: 0, p: 0, f: 0, fiber: 0 });

  // 1. Back-loading: the day's biggest share at the end, after hours in a deficit (Clark ch. 2 and 15, Benardot ch. 6:
  //    within-day deficits over ~400 kcal cost muscle and add fat at the same total).
  const lastShare = avg(full.map((d) => { const eaten = d.meals.filter((m) => m.kcal > 0); return eaten.at(-1)!.kcal / day(d).kcal; }));
  const firstShare = avg(full.map((d) => { const eaten = d.meals.filter((m) => m.kcal > 0); return eaten[0]!.kcal / day(d).kcal; }));
  if (lastShare > 0.4) {
    out.push({ id: 'backload', level: 'watch', title: 'Mănânci mult seara', src: 'Clark, Benardot',
      body: `În medie, ultima masă are ${ro(lastShare * 100)}% din calorii. Cărțile cer ziua împărțită în părți apropiate, ca să nu stai ore în deficit și să recuperezi seara: mută 150–250 kcal din ultima masă în cea de dimineață sau de prânz. Totalul rămâne același.` });
  } else if (firstShare < 0.15) {
    out.push({ id: 'breakfast', level: 'watch', title: 'Prima masă e prea mică', src: 'Clark, Benardot',
      body: `Prima masă are în medie doar ${ro(firstShare * 100)}% din calorii. Pofta de dulce de după-amiază vine de obicei din ce n-ai mâncat dimineața: fă prima masă de cel puțin un sfert din zi, cu proteină.` });
  }

  // 2. Protein spread: 0.25–0.3 g/kg in at least three meals beats the same grams in one dinner (SCAN ch. 3,
  //    Jeukendrup ch. 8, Burke ch. 4, Kreider ch. 4).
  const need = proteinPerMeal(kg);
  const hits = avg(full.map((d) => d.meals.filter((m) => m.p >= need * 0.9).length));
  if (hits < 2.5) {
    out.push({ id: 'protein-spread', level: 'watch', title: 'Proteina e strânsă în prea puține mese', src: 'SCAN, Jeukendrup, Burke',
      body: `Doar ${String(Math.round(hits * 10) / 10).replace('.', ',')} mese pe zi au cel puțin ${need} g de proteină. Pentru mușchi contează să ai ${need} g în 3–4 mese, la 3–5 ore distanță, nu totalul strâns la cină.` });
  }

  // 3. Fat under 20% of the calories: every book puts the floor there (SCAN ch. 4, Kreider ch. 6, Jeukendrup).
  const fatPct = avg(full.map((d) => { const t = day(d); return t.kcal ? (t.f * 9) / t.kcal : 0; }));
  if (fatPct > 0 && fatPct < 0.2) {
    out.push({ id: 'fat-low', level: 'watch', title: 'Prea puține grăsimi', src: 'SCAN, Kreider, Jeukendrup',
      body: `Grăsimile au doar ${ro(fatPct * 100)}% din calorii. Sub 20% scad hormonii și absorbția vitaminelor A, D, E, K: adaugă pește gras, nuci, ulei de măsline sau avocado până la cel puțin 20%.` });
  }

  // 4. Fibre: 25–35 g a day (Clark, SCAN ch. 2, Jeukendrup ch. 1).
  const fibre = avg(full.map((d) => day(d).fiber));
  if (fibre > 0 && fibre < 25) {
    out.push({ id: 'fibre-low', level: 'watch', title: 'Fibre puține', src: 'Clark, SCAN, Jeukendrup',
      body: `În medie ${ro(fibre)} g de fibre pe zi, sub minimul de 25 g. Legume la fiecare masă, fructe, leguminoase și cereale integrale țin de foame mai mult la aceleași calorii.` });
  }

  if (!out.length) {
    out.push({ id: 'ok', level: 'good', title: 'Ziua arată cum cer cărțile', src: 'toate',
      body: `Mesele sunt împărțite echilibrat, proteina ajunge în cel puțin trei mese, grăsimile trec de 20% și fibrele de 25 g. Nimic de schimbat.` });
  }
  return out;
}

/* Metabolic syndrome (SCAN ch. 10): three or more of waist over 102 cm, triglycerides 150 mg/dL or more, HDL under 40,
   fasting glucose 100 or more, blood pressure 130/85 or more. The app has no blood pressure, so it counts the four it
   can see and says so. */
export interface MetS { count: number; of: number; parts: string[] }
export function metSyndrome(x: { waist?: number | null; tg?: number | null; hdl?: number | null; glucose?: number | null }): MetS | null {
  const parts: string[] = [];
  let of = 0;
  if (x.waist != null) { of++; if (x.waist > 102) parts.push(`talie ${x.waist} cm`); }
  if (x.tg != null) { of++; if (x.tg >= 150) parts.push(`trigliceride ${x.tg}`); }
  if (x.hdl != null) { of++; if (x.hdl < 40) parts.push(`HDL ${x.hdl}`); }
  if (x.glucose != null) { of++; if (x.glucose >= 100) parts.push(`glicemie ${x.glucose}`); }
  return of >= 2 ? { count: parts.length, of, parts } : null;
}
