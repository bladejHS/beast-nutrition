/* What the earlier sports-nutrition books add (2026-12-05, the user: "citește fiecare cuvânt din aceste
   cărți ... implementează-le în NUTRIX fără să existe conflict, totul automatizat").

   Read for this: Clark, Sports Nutrition Guidebook; SCAN/Karpinski & Rosenbloom, Sports Nutrition: A Handbook for
   Professionals; Jeukendrup & Gleeson, Sport Nutrition; Burke & Deakin, Clinical Sports Nutrition; Kreider,
   Exercise & Sport Nutrition; Benardot, Advanced Sports Nutrition; Ryan, Sports Nutrition for Endurance Athletes.

   Since 2026-12-06 the plan's numbers come from Helms' Pyramid and the Renaissance Diet (calc.ts, review.ts); where
   those two disagree with the older books, they win (fat below). This file only reads what was actually eaten and says
   where the day's shape breaks a rule every one of those books agrees on. Nothing here changes a target by itself:
   it is a weekly audit, worded as what to do next, and it stays quiet on thin data. */

export interface MealTotal { kcal: number; p: number; f: number; fiber: number }
export interface LoggedDay { date: string; meals: MealTotal[]; /** Net exercise energy of the day, kcal above rest, when known. */ ex?: number }
export interface AuditExtra { bf?: number; cycling?: boolean }

export interface BookNote {
  id: 'ok' | 'backload' | 'breakfast' | 'protein-spread' | 'fat-low' | 'fibre-low' | 'ea-low' | 'carb-low';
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
export function bookAudit(days: LoggedDay[], kg: number, extra: AuditExtra = {}): BookNote[] {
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

  // 3. Fat: Pyramid p. 91–92 allows 15–25% of the calories in a deficit, but never under 0.5 g/kg.
  const fatPct = avg(full.map((d) => { const t = day(d); return t.kcal ? (t.f * 9) / t.kcal : 0; }));
  const fatG = avg(full.map((d) => day(d).f));
  if (fatPct > 0 && (fatPct < 0.15 || fatG < 0.5 * kg)) {
    out.push({ id: 'fat-low', level: 'watch', title: 'Prea puține grăsimi', src: 'Helms (Pyramid p. 91–92)',
      body: `Grăsimile au ${ro(fatG)} g, ${ro(fatPct * 100)}% din calorii. Pyramid nu coboară sub 15% și nici sub 0,5 g/kg (${ro(0.5 * kg)} g): adaugă pește gras, nuci, ulei de măsline sau avocado.` });
  }

  // 4. Fibre: 14 g per 1000 kcal, between 25 and 38 g (the DRI for men; Jeukendrup App. C, Benardot, Clark, SCAN ch. 2).
  const fibre = avg(full.map((d) => day(d).fiber));
  const kcalAvg = avg(full.map((d) => day(d).kcal));
  const fibreNeed = Math.round(Math.min(38, Math.max(25, (kcalAvg / 1000) * 14)));
  if (fibre > 0 && fibre < fibreNeed) {
    out.push({ id: 'fibre-low', level: 'watch', title: 'Fibre puține', src: 'Jeukendrup, Benardot, Clark, SCAN',
      body: `În medie ${ro(fibre)} g de fibre pe zi, sub ${fibreNeed} g (14 g la 1000 kcal; 38 g e necesarul unui bărbat tânăr). Legume la fiecare masă, fructe, leguminoase și cereale integrale țin de foame mai mult la aceleași calorii. Crește treptat, în 2–3 săptămâni, și nu în ziua dinaintea unui concurs.` });
  }

  // 5. Energy availability = (intake − exercise) ÷ fat-free mass (Burke ch. 5 and 6, Jeukendrup ch. 16): 45 optimal, 30–45
  //    acceptable for a while when losing weight, under 30 low. The cut-offs come from lean women: a guide, not a verdict.
  if (extra.bf != null && full.every((d) => d.ex != null)) {
    const ffm = kg * (1 - extra.bf / 100);
    const ea = avg(full.map((d) => (day(d).kcal - d.ex!) / ffm));
    if (ea < 30) out.push({ id: 'ea-low', level: 'watch', title: 'Energie disponibilă mică', src: 'Burke, Jeukendrup',
      body: `După antrenament îți rămân ~${ro(ea)} kcal pe kg de masă slabă pe zi. Sub 30, cărțile văd scăderea testosteronului, a tiroidei, a imunității și a construcției de mușchi, și la bărbați. Pragurile vin din studii pe femei slabe, deci e un semnal, nu un diagnostic: dacă ai și oboseală, somn prost, răceli dese sau forța care scade, mănâncă mai mult în zilele grele.` });
  }

  // 6. Carbohydrate per kg of the lean-adjusted mass: 3–5 g/kg for light training or weight loss (SCAN ch. 2, Burke ch. 14,
  //    Jeukendrup ch. 6). In a deficit the books accept less, if the carbohydrate goes to the hard sessions.
  const refKg = extra.bf != null ? Math.min(kg, (kg * (1 - extra.bf / 100)) / 0.85) : kg;
  const cPerKg = avg(full.map((d) => (day(d).kcal - day(d).p * 4 - day(d).f * 9) / 4)) / refKg;
  if (extra.bf != null && cPerKg > 0 && cPerKg < 3) out.push({ id: 'carb-low', level: 'watch', title: 'Carbohidrați puțini pentru antrenament', src: 'SCAN, Burke, Jeukendrup',
    body: `În medie ~${String(Math.round(cPerKg * 10) / 10).replace('.', ',')} g/kg pe zi (pe masa ajustată), sub 3 g/kg. În deficit, cărțile acceptă asta doar dacă zilele grele primesc mai mult: ${extra.cycling ? 'carb cycling-ul o face deja; ține grăsimile spre 20–25% din calorii' : 'pornește carb cycling-ul, ca ziua de picioare și cea de prag să primească mai mult'}. Sub ~130 g pe zi suferă creierul și antrenamentul intens.` });

  if (!out.length) {
    out.push({ id: 'ok', level: 'good', title: 'Ziua arată cum cer cărțile', src: 'toate',
      body: `Mesele sunt împărțite echilibrat, proteina ajunge în cel puțin trei mese, grăsimile sunt peste minim și fibrele ajung. Nimic de schimbat.` });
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
