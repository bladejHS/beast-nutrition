/* HydrationEngine (2026-12-11). The book's volumes (p. 301) are the reference; the athlete's own sweat rate, when
   measured, caps them so nobody drinks more than they lose (rebound hyponatremia, pp. 301–302). Sodium and potassium
   recipes (p. 304) are shown as references and blocked where a condition or a drug makes them unsafe. Visible salt
   marks are never used to estimate sweat sodium. */
import { EXT, type Trace } from './kb.ts';
import type { SessionDemand } from './demand.ts';
import { bool, num, str, type Answers } from './profile.ts';

export interface SweatTrial { pre: number; post: number; fluidL: number; urineL: number; hours: number }

/** Litres per hour, from weights before and after, fluid drunk and urine passed. Null for a trial that cannot be right. */
export function sweatRateOf(t: SweatTrial): number | null {
  if (!(t.hours > 0) || !(t.pre > 0) || !(t.post > 0)) return null;
  const loss = t.pre - t.post + t.fluidL - t.urineL;
  const rate = loss / t.hours;
  return rate > 0 && rate < 5 ? Math.round(rate * 100) / 100 : null;
}

export interface SessionFluid { sessionId: string; name: string; min: number; before90: number; before30: number; duringMl: number; perHour: number; capped: boolean; note: string }

export interface HydrationPlan {
  dailyBaseL: number;
  sweatLh: number | null;
  measured: boolean;
  heat: boolean;
  sessions: SessionFluid[];
  recipesAllowed: { supplement: boolean; kitchen: boolean; why: string[] };
  provisional: boolean;
  measurementSteps: string[];
  traces: Trace[];
}

export const MEASUREMENT_STEPS = [
  'Urinează, apoi cântărește-te fără haine chiar înainte de sesiune.',
  'Antrenează-te normal, minimum 45–60 de minute. Notează exact cât bei (ml).',
  'Dacă urinezi în timpul sesiunii, estimează sau măsoară cât.',
  'Șterge-te de transpirație și cântărește-te din nou fără haine, imediat după.',
  'Rata = (greutatea dinainte − cea de după + litrii băuți − urina) ÷ ore. Repetă la căldură și la frig: rata se schimbă.',
];

export function hydrationPlan(a: Answers, sessions: SessionDemand[], tests: SweatTrial[], kg: number | null = null): HydrationPlan {
  const traces: Trace[] = [];
  const rates = tests.map(sweatRateOf).filter((x): x is number => x != null);
  const sweatLh = rates.length ? Math.round((rates.reduce((t, x) => t + x, 0) / rates.length) * 100) / 100 : null;
  const heat = bool(a, 'hotTraining') === true || (num(a, 'ambientC') ?? 20) >= 28;
  const heavy = str(a, 'sweatIntensity') === 'heavy';
  const female = a['sex'] === 'f';
  const dailyBaseL = female ? 2.0 : 2.5;
  traces.push({ id: 'water-base', text: `Bază zilnică: ~${String(dailyBaseL).replace('.', ',')} L apă totală (din băuturi și mâncare), plus ce pierzi la antrenament.`, data: [female ? 'femeie' : 'bărbat'], rule: 'aport total de apă de referință', provenance: 'EVIDENCE_EXTENSION', source: EXT.water });
  const out: SessionFluid[] = sessions.filter((s) => s.discipline !== 'mobility' && s.min >= 15).map((s) => {
    const extreme = heat && s.min > 60;
    // a test or selection day takes the full protocol whatever its length (Table 7.1 peak row, pp. 301 and 306)
    const comp = s.peri === 'E_PEAK';
    const long = s.min > 150 || extreme || comp;
    const per10 = heavy ? 150 : 100;
    let during = long ? Math.round((750 * s.min) / 60) : Math.round((per10 * s.min) / 10);
    const before90 = long ? 800 : 0;
    const before30 = s.min > 60 ? 400 : 0;
    // never plan to drink more than is lost: measured sweat caps the during part
    let capped = false;
    if (sweatLh != null) {
      const loss = Math.round(sweatLh * 1000 * (s.min / 60));
      if (during > loss) { during = loss; capped = true; }
    }
    const perHour = Math.round((during / s.min) * 60);
    return { sessionId: s.id, name: s.name, min: s.min, before90, before30, duringMl: during, perHour, capped, note: comp ? 'Ziua testului: protocolul complet, 800 ml cu 90 de minute înainte, 400 ml cu 30 de minute înainte, 750 ml pe oră în timpul efortului.' : long ? 'Protocolul complet: peste 2,5 ore sau peste o oră la căldură extremă.' : s.min > 60 ? 'Peste o oră: și 400 ml cu 30 de minute înainte.' : `Sub o oră: ${per10} ml la 10 minute, înainte și/sau în timpul sesiunii.` };
  });
  traces.push({ id: 'water-sessions', text: 'Lichidele din jurul sesiunilor urmează volumele din carte, cu soluție izotonică.', data: [heavy ? 'transpirație abundentă: 150 ml la 10 min' : '100 ml la 10 min', heat ? 'antrenament la căldură' : 'temperatură obișnuită'], rule: '<1 h: 100–150 ml/10 min; >1 h: +400 ml cu 30 min înainte; >2,5 h sau >1 h la căldură extremă: 800 ml la 90 min, 400 ml la 30 min, 750 ml/h', provenance: 'BOOK_DIRECT', kb: ['hyd-guidelines', 'hyd-isotonic'] });
  if (sweatLh != null) traces.push({ id: 'water-sweat', text: `Rata ta de transpirație: ${String(sweatLh).replace('.', ',')} L pe oră${out.some((x) => x.capped) ? '; unde cartea ar da mai mult, aportul s-a oprit la cât pierzi' : ''}.`, data: [`${rates.length} măsurători`], rule: 'nu se bea peste pierderi (hiponatremie)', provenance: 'PERSONALIZED_RESULT', kb: ['hyd-overdrinking'], source: EXT.sweat });
  else traces.push({ id: 'water-provisional', text: 'Fără o rată de transpirație măsurată, strategia e provizorie și conservatoare: volumele din carte, fără nimic în plus. Măsoară rata la următoarele sesiuni.', data: [], rule: 'fără date reale, fără extrapolări', provenance: 'VIADA_DERIVED', kb: ['hyd-guidelines', 'hyd-overdrinking'] });
  if (heat && kg != null && kg >= 100) traces.push({ id: 'water-heat-large', text: 'La căldură, refacerea lichidelor după sesiune e prioritatea: un sportiv mare are nevoie de mai multă hidratare pe kilogram ca să fie refăcut pentru următoarea expunere. Bei treptat după sesiune până urina revine deschisă la culoare.', data: [`${Math.round(kg)} kg`, 'antrenament la căldură'], rule: 'sportivii mari depind mai mult de hidratare la căldură', provenance: 'BOOK_DIRECT', kb: ['hyb-thermo'] });
  const max = out.reduce((m, x) => Math.max(m, x.perHour), 0);
  if (max > 800) traces.push({ id: 'water-absorb', text: 'Peste ~800 ml pe oră nu se mai absoarbe mai mult (p. 301).', data: [`plan maxim ${max} ml/h`], rule: 'absorbția maximă ~780–800 ml/h', provenance: 'BOOK_DIRECT', kb: ['hyd-max-rate'] });
  const health = `${str(a, 'meds') ?? ''} ${str(a, 'conditions') ?? ''} ${str(a, 'contraindications') ?? ''}`.toLowerCase();
  const why: string[] = [];
  const kidney = /rinich|renal|kidney|dializ/.test(health);
  const heart = /inim|card|hipertens|tensiun|blood pressure|insuficien/.test(health);
  const kSparing = /spironolact|eplerenon|amilorid|triamteren|lisinopril|enalapril|perindopril|ramipril|captopril|losartan|valsartan|candesartan|irbesartan|telmisartan|olmesartan/.test(health);
  if (kidney) why.push('afecțiune renală: fără rețete cu sare sau potasiu adăugate fără medic');
  if (heart) why.push('tensiune sau inimă: sarea adăugată se discută cu medicul');
  if (kSparing) why.push('medicament care reține potasiul: fără clorură de potasiu');
  const recipesAllowed = { supplement: !kidney && !heart && !kSparing, kitchen: !kidney && !heart, why };
  if (why.length) traces.push({ id: 'water-safety', text: 'Rețetele izotonice din carte sunt blocate pentru tine până la o evaluare medicală.', data: why, rule: 'sodiu și potasiu doar fără contraindicații', provenance: 'VIADA_DERIVED', kb: ['hyd-recipes', 'gi-water-sodium'] });
  return { dailyBaseL, sweatLh, measured: sweatLh != null, heat, sessions: out, recipesAllowed, provisional: sweatLh == null, measurementSteps: MEASUREMENT_STEPS, traces };
}
