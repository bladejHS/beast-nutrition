/* The supplements guide (2026-12-14, the user: "ceva separat de motorul Viada, un tab special jos, ușor de folosit, citit
   și cu stil"). Plain reading data: what Viada's book names, and what position stands back outside the book. The engine's
   own supplement logic (logic/viada/supps.ts) stays untouched. */

export type SuplSource = 'book' | 'study';
export type SuplWhen = 'daily' | 'pre' | 'during' | 'meal' | 'labs';

export interface SuplItem {
  id: string;
  name: string;
  source: SuplSource;
  cite: string;
  role: string;
  dose: string;
  when: string;
  slot: SuplWhen;
  /** For the personal stack: worth taking for a hybrid athlete without a medical reason against it. */
  core: boolean;
  caution: string;
}

export const SUPL: SuplItem[] = [
  { id: 'carbs', name: 'Carbohidrați rapizi', source: 'book', cite: 'Viada p. 304–305, Tabelul 7.1', role: 'Dextroză, maltodextrină, ciclodextrină sau geluri: combustibil care se digeră ușor în timpul efortului. Ajunge una dintre ele.', dose: 'Cât cere Tabelul 7.1 pentru sesiune (planul NUTRIX o calculează).', when: 'Înainte, în timpul și după sesiunile grele sau lungi.', slot: 'during', core: false, caution: 'Diabet tratat cu insulină: doar cu medicul.' },
  { id: 'protein', name: 'Proteină pudră', source: 'book', cite: 'Viada p. 304–305', role: 'Zer sau ou: partea de proteină din jurul sesiunii, când nu ai poftă de mâncare.', dose: 'Partea de proteină din Tabelul 7.1; restul din mese.', when: 'În jurul antrenamentului.', slot: 'meal', core: false, caution: 'Mâncarea normală e la fel de bună. Zerul nu, la alergie la lapte.' },
  { id: 'iso', name: 'Băutura izotonică', source: 'book', cite: 'Viada p. 299–304', role: 'Apă, sare, potasiu și puțin zahăr: lichidele intră mai repede și sodiul nu scade.', dose: 'După durata sesiunii: vezi Băutura de efort.', when: 'Înainte și în timpul efortului.', slot: 'during', core: true, caution: 'Tensiune mare, inimă, rinichi sau medicamente care rețin potasiul: întreabă medicul.' },
  { id: 'omega', name: 'Omega-3', source: 'book', cite: 'Viada p. 59–60', role: 'Grăsimi esențiale. Ținta e 1–2 g pe zi din pește gras, nuci, uleiuri.', dose: '1–2 g pe zi în total, din mâncare. Capsule doar fără pește în meniu.', when: 'Cu o masă.', slot: 'meal', core: false, caution: 'Anticoagulante: doze mari doar cu medicul.' },
  { id: 'bcaa', name: 'BCAA', source: 'book', cite: 'Viada p. 56', role: 'Cartea le pomenește doar în metabolism și nu le recomandă. Proteina totală le acoperă.', dose: 'Nu e nevoie.', when: '—', slot: 'labs', core: false, caution: 'Bani dați pe nimic peste proteina din plan.' },
  { id: 'creatine', name: 'Creatină monohidrat', source: 'study', cite: 'ISSN, Kreider 2017', role: 'Forță, putere, sprinturi repetate, masă musculară. Cel mai studiat supliment sportiv.', dose: '3–5 g pe zi, în fiecare zi, fără încărcare.', when: 'Oricând în zi, la ce oră îți e comod.', slot: 'daily', core: true, caution: 'Boală de rinichi: nu.' },
  { id: 'caffeine', name: 'Cafeină', source: 'study', cite: 'ISSN, Guest 2021; EFSA 2015', role: 'Efortul pare mai ușor, la forță și la cardio.', dose: '3–6 mg pe kg; cel mult 400 mg pe zi în total.', when: 'Cu ~60 de minute înainte de sesiunile importante. Nu seara.', slot: 'pre', core: true, caution: 'Aritmii, tensiune necontrolată, anxietate, somn slab: nu.' },
  { id: 'beta', name: 'Beta-alanină', source: 'study', cite: 'ISSN, Trexler 2015', role: 'Eforturi intense de 1–4 minute: intervale, runde.', dose: '4–6 g pe zi, în doze mici.', when: 'La mese, zilnic; efectul vine după 2–4 săptămâni.', slot: 'meal', core: false, caution: 'Furnicăturile pe piele sunt inofensive.' },
  { id: 'beet', name: 'Suc de sfeclă (nitrați)', source: 'study', cite: 'IOC, Maughan 2018', role: 'Cardio mai economic la sesiunile lungi.', dose: '~6–8 mmol nitrat (un shot concentrat).', when: 'Cu 2–3 ore înainte de cardio lung.', slot: 'pre', core: false, caution: 'Nu cu nitroglicerină, sildenafil sau tadalafil.' },
  { id: 'vitd', name: 'Vitamina D', source: 'study', cite: 'IOC, Maughan 2018', role: 'Doar dacă analizele arată deficit.', dose: 'O stabilește medicul din analize.', when: '—', slot: 'labs', core: false, caution: 'Fără analize, nu în doze mari.' },
  { id: 'iron', name: 'Fier', source: 'study', cite: 'IOC, Maughan 2018', role: 'Doar la feritină scăzută.', dose: 'O stabilește medicul din analize.', when: '—', slot: 'labs', core: false, caution: 'Excesul de fier e periculos; cafeaua și calciul îi scad absorbția.' },
];

/** Caffeine for the session: 3 mg/kg, rounded to 25 mg, never over 300 mg in one go so the day stays under 400. */
export const caffeineMg = (kg: number) => Math.min(300, Math.round((kg * 3) / 25) * 25);

export type Session = 'short' | 'long' | 'ultra';
export const SESSION_LABEL: Record<Session, string> = { short: 'Sub 1 oră', long: '1–2,5 ore', ultra: 'Peste 2,5 ore' };

export interface DrinkStep { at: string; ml: string }

/** Viada p. 302–303: how much isotonic drink, by how long the work lasts. */
export function drinkPlan(kind: Session, minutes: number, sweaty: boolean): DrinkStep[] {
  const per10 = sweaty ? 150 : 100;
  const during = Math.round((minutes / 10) * per10 / 50) * 50;
  if (kind === 'ultra') return [
    { at: 'Cu 90 de minute înainte', ml: '800 ml' },
    { at: 'Cu 30 de minute înainte', ml: '400 ml' },
    { at: 'În timpul efortului', ml: '750 ml pe oră' },
  ];
  const steps: DrinkStep[] = kind === 'long' ? [{ at: 'Cu 30 de minute înainte', ml: '400 ml' }] : [];
  steps.push({ at: `Chiar înainte și în timpul efortului, ${per10} ml la 10 minute`, ml: `${during} ml` });
  return steps;
}

export const RECIPES = {
  supl: ['1 litru de apă', '2 g sare', '2 g citrat trisodic', '1,5 g clorură de potasiu', '14 g dextroză', 'aromă fără calorii, după gust'],
  kitchen: ['1 litru de apă', '3 g sare (cam ½ linguriță)', 'zeama de la 3–4 lămâi', '15 g miere'],
};
