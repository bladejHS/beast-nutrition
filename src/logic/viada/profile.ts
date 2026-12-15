/* The athlete onboarding (2026-12-11): eight stages, conditional questions, answers kept as a flat map so the screen
   can save each field the moment it changes. Nothing here guesses a value the athlete did not give: an unanswered
   field stays missing, and "nu știu" is stored as null, which is an answer. Only the HYBRID "All Rounder" week is
   taken from the app (the user's choice): every other question starts empty. */
import type { Session } from '../training.ts';

export type AnswerValue = string | number | boolean | null;
export type Answers = Record<string, AnswerValue>;

export type ObjectiveKey = 'fat_loss' | 'recomp' | 'muscle_keep' | 'hypertrophy' | 'max_strength' | 'running' | 'sprint' | 'aerobic' | 'combat' | 'tactical' | 'hybrid';
export const OBJECTIVES: { key: ObjectiveKey; label: string }[] = [
  { key: 'fat_loss', label: 'Slăbire (grăsime)' }, { key: 'recomp', label: 'Recompoziție corporală' }, { key: 'muscle_keep', label: 'Păstrarea mușchilor' },
  { key: 'hypertrophy', label: 'Hipertrofie' }, { key: 'max_strength', label: 'Forță maximă' }, { key: 'running', label: 'Performanță la alergare' },
  { key: 'sprint', label: 'Sprint' }, { key: 'aerobic', label: 'Dezvoltare aerobă' }, { key: 'combat', label: 'Sporturi de contact' },
  { key: 'tactical', label: 'Fitness militar / tactic' }, { key: 'hybrid', label: 'Atletism hibrid general' },
];
/** 3 = primary, 2 = secondary, 1 = low, 0 = not a goal. */
export const PRIORITY_LABEL = ['Nu', 'Mică', 'Secundar', 'Principal'];

export type Intensity = 'easy' | 'moderate' | 'hard' | 'max';
export const INTENSITY_LABEL: Record<Intensity, string> = { easy: 'Ușoară', moderate: 'Moderată', hard: 'Intensă', max: 'Maximă / test' };
export type Importance = 'essential' | 'secondary' | 'optional';
export const IMPORTANCE_LABEL: Record<Importance, string> = { essential: 'Esențială', secondary: 'Secundară', optional: 'Opțională' };

export type FieldType = 'num' | 'text' | 'select' | 'scale' | 'bool' | 'date' | 'time';
export interface Question {
  key: string;
  stage: number;
  label: string;
  type: FieldType;
  /** [value, label] pairs for a select. */
  options?: [string, string][];
  unit?: string;
  min?: number;
  max?: number;
  /** "Nu știu" is offered and stored as null. */
  unknown?: boolean;
  /** The plan cannot be built without it. */
  critical?: boolean;
  hint?: string;
  show?: (a: Answers) => boolean;
}

export const STAGES = ['Profil personal', 'Identitate și obiective', 'Antrenament', 'Nutriția de acum', 'Toleranța digestivă', 'Hidratare', 'Refacere', 'Suplimente și sănătate'];

const yesNo: [string, string][] = [['yes', 'Da'], ['no', 'Nu'], ['untested', 'N-am încercat']];
const freq: [string, string][] = [['never', 'Niciodată'], ['sometimes', 'Uneori'], ['often', 'Des']];
const isFemale = (a: Answers) => a['sex'] === 'f';
const event = (a: Answers) => a['eventMode'] === 'event';

export const QUESTIONS: Question[] = [
  // 01 personal
  { key: 'age', stage: 0, label: 'Vârstă', type: 'num', unit: 'ani', min: 14, max: 90, critical: true },
  { key: 'sex', stage: 0, label: 'Sexul folosit pentru estimarea metabolică', type: 'select', options: [['m', 'Bărbat'], ['f', 'Femeie']], critical: true },
  { key: 'heightCm', stage: 0, label: 'Înălțime', type: 'num', unit: 'cm', min: 120, max: 230, critical: true },
  { key: 'weightKg', stage: 0, label: 'Greutatea de acum', type: 'num', unit: 'kg', min: 35, max: 300, critical: true },
  { key: 'weightPastKg', stage: 0, label: 'Greutatea acum 2–4 săptămâni', type: 'num', unit: 'kg', min: 35, max: 300, unknown: true, hint: 'Din cântar, dacă o știi.' },
  { key: 'weightPastWeeks', stage: 0, label: 'Acum câte săptămâni', type: 'num', unit: 'săpt.', min: 1, max: 8, show: (a) => typeof a['weightPastKg'] === 'number' },
  { key: 'bfPct', stage: 0, label: 'Grăsime corporală', type: 'num', unit: '%', min: 3, max: 65, unknown: true, hint: 'Lasă „Nu știu" dacă n-ai o măsurătoare. Nu se ghicește.' },
  { key: 'lbmKg', stage: 0, label: 'Masa slabă', type: 'num', unit: 'kg', min: 25, max: 150, unknown: true, show: (a) => a['bfPct'] === null },
  { key: 'bfMethod', stage: 0, label: 'Cum a fost măsurată compoziția', type: 'select', options: [['dexa', 'DEXA'], ['bia', 'Bioimpedanță (cântar, InBody)'], ['calipers', 'Pliometru'], ['tape', 'Bandă (Navy)'], ['visual', 'Estimare vizuală']], show: (a) => typeof a['bfPct'] === 'number' || typeof a['lbmKg'] === 'number' },
  { key: 'waistCm', stage: 0, label: 'Talie (la buric)', type: 'num', unit: 'cm', min: 50, max: 200, unknown: true },
  { key: 'metabolism', stage: 0, label: 'Cum e metabolismul tău?', type: 'select', options: [['normal', 'Normal'], ['slow', 'Lent: slăbesc greu la caloriile obișnuite'], ['very_slow', 'Foarte lent: slăbesc doar cu mult sub calculul obișnuit']], hint: 'Până când cântarul și jurnalul măsoară necesarul real, calculul pornește mai jos: −10% la lent, −15% la foarte lent.' },
  { key: 'knownTdee', stage: 0, label: 'Caloriile tale de menținere, dacă le știi', type: 'num', unit: 'kcal', min: 1200, max: 7000, unknown: true, hint: 'Media pe zi la care greutatea ta stă pe loc, cu antrenamentele de acum. Dacă o scrii, are prioritate față de calcul și de jurnal.' },
  { key: 'dailyActivity', stage: 0, label: 'Activitatea zilnică în afara antrenamentului', type: 'select', critical: true, options: [['sedentary', 'Mai mult la birou / așezat'], ['light', 'Ușoară: mers, în picioare uneori'], ['active', 'Activă: mult în picioare, pe teren'], ['heavy', 'Grea: muncă fizică toată ziua']] },
  { key: 'occupation', stage: 0, label: 'Ocupația', type: 'text' },
  { key: 'workSchedule', stage: 0, label: 'Programul de lucru', type: 'select', options: [['day', 'Fix, de zi'], ['shifts', 'Ture'], ['night', 'Noapte'], ['flexible', 'Flexibil']] },
  { key: 'sleepFrom', stage: 0, label: 'Te culci de obicei la', type: 'time' },
  { key: 'sleepTo', stage: 0, label: 'Te trezești de obicei la', type: 'time' },
  // 02 identity and objectives (pp. 192–193)
  { key: 'identity', stage: 1, label: 'Ce fel de sportiv vrei să devii?', type: 'text' },
  { key: 'disciplines', stage: 1, label: 'În ce discipline vrei să excelezi?', type: 'text', hint: 'Ex.: forță, alergare 10 km, kickbox.' },
  ...OBJECTIVES.map((o): Question => ({ key: `obj.${o.key}`, stage: 1, label: o.label, type: 'select', options: PRIORITY_LABEL.map((l, i): [string, string] => [String(i), l]) })),
  { key: 'bodyCompImportance', stage: 1, label: 'Cât de importante sunt mărimea și compoziția corpului?', type: 'scale', min: 1, max: 5 },
  { key: 'weightChangeKg', stage: 1, label: 'Câte kg vrei să schimbi (minus = slăbire)', type: 'num', unit: 'kg', min: -100, max: 40, unknown: true },
  { key: 'leanGoal', stage: 1, label: 'Masa musculară', type: 'select', options: [['keep', 'Vreau s-o păstrez'], ['build', 'Vreau s-o cresc'], ['any', 'Nu e o prioritate']] },
  { key: 'timeframeWeeks', stage: 1, label: 'În cât timp vrei să ajungi acolo', type: 'num', unit: 'săpt.', min: 2, max: 260, unknown: true },
  { key: 'eventMode', stage: 1, label: 'Te pregătești pentru un eveniment sau construiești capacități permanente?', type: 'select', critical: true, options: [['event', 'Un eveniment anume'], ['permanent', 'Capacități permanente']] },
  { key: 'eventDate', stage: 1, label: 'Data evenimentului', type: 'date', show: event },
  { key: 'eventType', stage: 1, label: 'Tipul evenimentului', type: 'select', show: event, options: [['hybrid', 'Concurs hibrid'], ['ultra', 'Ultramaraton'], ['marathon', 'Maraton / semimaraton'], ['combat', 'Meci / gală'], ['strength', 'Concurs de forță'], ['tactical', 'Selecție / test fizic'], ['other', 'Altul']] },
  { key: 'enduranceBlock', stage: 1, label: 'Urmează un bloc intens de anduranță (volum mare, ultra)?', type: 'bool', show: event },
  { key: 'massCompromise', stage: 1, label: 'Cât compromis accepți la masa corporală pentru performanță?', type: 'select', options: [['none', 'Deloc'], ['some', 'Puțin'], ['large', 'Mult']] },
  // 03 training (the week comes from HYBRID's All Rounder; per-session questions are built from it, see sessionQuestions)
  { key: 'trainingAgeYears', stage: 2, label: 'De câți ani te antrenezi constant', type: 'num', unit: 'ani', min: 0, max: 50 },
  { key: 'ageStrength', stage: 2, label: 'Experiență la forță', type: 'num', unit: 'ani', min: 0, max: 50 },
  { key: 'ageEndurance', stage: 2, label: 'Experiență la anduranță', type: 'num', unit: 'ani', min: 0, max: 50 },
  { key: 'ageCombat', stage: 2, label: 'Experiență la sporturi de contact', type: 'num', unit: 'ani', min: 0, max: 50 },
  { key: 'toleratedHours', stage: 2, label: 'Câte ore pe săptămână ai dus bine în ultimele 4–8 săptămâni', type: 'num', unit: 'h', min: 0, max: 40, unknown: true },
  { key: 'perfTrend', stage: 2, label: 'Performanțele tale în ultimele săptămâni', type: 'select', options: [['improving', 'Cresc'], ['stable', 'Stagnează'], ['declining', 'Scad']] },
  { key: 'doubleGapH', stage: 2, label: 'Câte ore ai între cele două sesiuni din zilele duble', type: 'num', unit: 'h', min: 0, max: 16, unknown: true },
  { key: 'fatigueSessions', stage: 2, label: 'Ce sesiuni te obosesc cel mai mult', type: 'text' },
  // 04 current nutrition
  { key: 'curKcal', stage: 3, label: 'Calorii pe zi acum', type: 'num', unit: 'kcal', min: 600, max: 8000, unknown: true, hint: 'Nu știi? Atunci motorul nu pretinde că îți știe necesarul.' },
  { key: 'curProtein', stage: 3, label: 'Proteine pe zi acum', type: 'num', unit: 'g', min: 0, max: 500, unknown: true },
  { key: 'curCarbs', stage: 3, label: 'Carbohidrați pe zi acum', type: 'num', unit: 'g', min: 0, max: 1200, unknown: true },
  { key: 'curFat', stage: 3, label: 'Grăsimi pe zi acum', type: 'num', unit: 'g', min: 0, max: 400, unknown: true },
  { key: 'meals', stage: 3, label: 'Câte mese pe zi vrei', type: 'select', critical: true, options: [['3', '3 mese'], ['4', '4 mese']], hint: 'Maximum 4 (regula ta). Băutura din timpul antrenamentului nu se numără.' },
  { key: 'firstMeal', stage: 3, label: 'Prima masă la', type: 'time' },
  { key: 'trainTime', stage: 3, label: 'De obicei te antrenezi la', type: 'time' },
  { key: 'foodLikes', stage: 3, label: 'Mâncăruri preferate', type: 'text' },
  { key: 'foodAvoid', stage: 3, label: 'Alimente pe care le eviți', type: 'text' },
  { key: 'allergies', stage: 3, label: 'Alergii', type: 'text' },
  { key: 'intolerances', stage: 3, label: 'Intoleranțe', type: 'text' },
  { key: 'restrictions', stage: 3, label: 'Restricții (vegetarian, religioase…)', type: 'text' },
  { key: 'budget', stage: 3, label: 'Buget pentru mâncare', type: 'select', options: [['low', 'Mic'], ['mid', 'Mediu'], ['high', 'Mare']] },
  { key: 'cooking', stage: 3, label: 'Cât poți găti', type: 'select', options: [['none', 'Aproape deloc'], ['basic', 'Simplu, 15–30 min'], ['full', 'Fără limită']] },
  { key: 'prep', stage: 3, label: 'Cum preferi să pregătești', type: 'select', options: [['daily', 'Zilnic'], ['batch', 'La pachet, pe mai multe zile']] },
  { key: 'fishPerWeek', stage: 3, label: 'De câte ori pe săptămână mănânci pește gras', type: 'num', min: 0, max: 14, unknown: true },
  { key: 'productsUsed', stage: 3, label: 'Produse sportive folosite acum (pudre, batoane, geluri)', type: 'text' },
  // 05 digestive tolerance (pp. 291–293, 304–306)
  { key: 'giDuring', stage: 4, label: 'Ai disconfort digestiv în efort?', type: 'select', options: freq },
  { key: 'giRunning', stage: 4, label: 'Tolerezi mâncare când alergi?', type: 'select', options: yesNo },
  { key: 'giCycling', stage: 4, label: 'Tolerezi mâncare pe bicicletă / la ergometru?', type: 'select', options: yesNo },
  { key: 'giLongCarbs', stage: 4, label: 'Poți lua carbohidrați în sesiunile lungi?', type: 'select', options: yesNo },
  { key: 'giGels', stage: 4, label: 'Ai folosit geluri energizante?', type: 'bool' },
  { key: 'giDrinks', stage: 4, label: 'Ai folosit băuturi cu carbohidrați?', type: 'bool' },
  { key: 'giLiquidProtein', stage: 4, label: 'Ai luat proteină lichidă în timpul antrenamentului?', type: 'bool' },
  { key: 'giEasyFoods', stage: 4, label: 'Ce alimente digeri ușor', type: 'text' },
  { key: 'giBadFoods', stage: 4, label: 'Ce alimente îți dau balonare sau disconfort', type: 'text' },
  { key: 'giNausea', stage: 4, label: 'Greață sau crampe în efort?', type: 'select', options: freq },
  { key: 'giMaxGh', stage: 4, label: 'Câți carbohidrați poți lua confortabil pe oră de efort', type: 'num', unit: 'g/h', min: 0, max: 120, unknown: true },
  // 06 hydration
  { key: 'waterL', stage: 5, label: 'Cât bei pe zi', type: 'num', unit: 'L', min: 0, max: 10, unknown: true },
  { key: 'sweatIntensity', stage: 5, label: 'Cât de mult transpiri', type: 'select', options: [['low', 'Puțin'], ['moderate', 'Moderat'], ['heavy', 'Abundent']] },
  { key: 'hotTraining', stage: 5, label: 'Te antrenezi la căldură?', type: 'bool' },
  { key: 'ambientC', stage: 5, label: 'Temperatura obișnuită la antrenament', type: 'num', unit: '°C', min: -20, max: 50 },
  { key: 'humidity', stage: 5, label: 'Umiditatea', type: 'select', options: [['low', 'Uscat'], ['mid', 'Normal'], ['high', 'Umed']] },
  { key: 'fluidDuringMlH', stage: 5, label: 'Cât bei pe oră de efort', type: 'num', unit: 'ml/h', min: 0, max: 2000, unknown: true },
  { key: 'electrolytes', stage: 5, label: 'Folosești electroliți?', type: 'bool' },
  { key: 'sodiumMg', stage: 5, label: 'Sodiu pe zi, dacă îl știi', type: 'num', unit: 'mg', min: 0, max: 10000, unknown: true },
  { key: 'dehydrationHistory', stage: 5, label: 'Ai avut deshidratare sau probleme cu electroliții?', type: 'bool' },
  // 07 recovery
  { key: 'sleepH', stage: 6, label: 'Somn pe noapte', type: 'num', unit: 'h', min: 2, max: 14 },
  { key: 'sleepQuality', stage: 6, label: 'Calitatea somnului', type: 'scale', min: 1, max: 5 },
  { key: 'stress', stage: 6, label: 'Stres zilnic', type: 'scale', min: 1, max: 5 },
  { key: 'workload', stage: 6, label: 'Volumul de muncă', type: 'scale', min: 1, max: 5 },
  { key: 'recovery', stage: 6, label: 'Cât de refăcut te simți', type: 'scale', min: 1, max: 5 },
  { key: 'soreness', stage: 6, label: 'Febră musculară', type: 'scale', min: 1, max: 5 },
  { key: 'fatigue', stage: 6, label: 'Oboseală', type: 'scale', min: 1, max: 5 },
  { key: 'appetite', stage: 6, label: 'Apetit', type: 'scale', min: 1, max: 5 },
  { key: 'energy', stage: 6, label: 'Energie pe parcursul zilei', type: 'scale', min: 1, max: 5 },
  { key: 'rhr', stage: 6, label: 'Puls în repaus', type: 'num', unit: 'bpm', min: 30, max: 120, unknown: true },
  { key: 'hrv', stage: 6, label: 'HRV (de pe ceas)', type: 'num', unit: 'ms', min: 5, max: 250, unknown: true, hint: 'Doar informativ: ceasul analizează slab forța (pp. 307–310).' },
  // 08 supplements and health (the supplement list itself is kept apart, see ViadaSupp)
  { key: 'medsAnswered', stage: 7, label: 'Iei medicamente?', type: 'select', critical: true, options: [['no', 'Nu'], ['yes', 'Da']] },
  { key: 'meds', stage: 7, label: 'Ce medicamente', type: 'text', show: (a) => a['medsAnswered'] === 'yes' },
  { key: 'conditionsAnswered', stage: 7, label: 'Ai afecțiuni medicale relevante (inimă, tensiune, rinichi, diabet, tiroidă, digestive)?', type: 'select', critical: true, options: [['no', 'Nu'], ['yes', 'Da']] },
  { key: 'conditions', stage: 7, label: 'Ce afecțiuni', type: 'text', show: (a) => a['conditionsAnswered'] === 'yes' },
  { key: 'contraindications', stage: 7, label: 'Contraindicații știute de la medic', type: 'text' },
  { key: 'labsNote', stage: 7, label: 'Analize relevante (feritină, vitamina D, glicemie…)', type: 'text', hint: 'Rezultatele cu dată stau în Mai mult → Analize.' },
  { key: 'adverse', stage: 7, label: 'Reacții adverse avute la suplimente', type: 'text' },
  { key: 'pregnant', stage: 7, label: 'Ești însărcinată sau alăptezi?', type: 'bool', show: isFemale },
  { key: 'edHistory', stage: 7, label: 'Ai avut o tulburare de alimentație?', type: 'bool' },
];

/** The three questions each training session gets; the defaults are only a suggestion until the athlete confirms. */
export function sessionQuestions(week: Session[][]): Question[] {
  const out: Question[] = [];
  week.forEach((day) => day.forEach((s) => {
    out.push(
      { key: `ses.${s.id}.int`, stage: 2, label: `${s.name}: intensitate`, type: 'select', options: Object.entries(INTENSITY_LABEL) },
      { key: `ses.${s.id}.imp`, stage: 2, label: `${s.name}: importanță`, type: 'select', options: Object.entries(IMPORTANCE_LABEL) },
      { key: `ses.${s.id}.rpe`, stage: 2, label: `${s.name}: RPE obișnuit`, type: 'num', min: 1, max: 10, unknown: true },
    );
  }));
  return out;
}

/** A suggestion from the session's name and kind (shown pre-selected, marked as such). */
export function suggestIntensity(s: Pick<Session, 'name' | 'kind'>): Intensity {
  const n = s.name.toLowerCase();
  if (/sprint|zone 6|max|test|sparring|race|concurs/.test(n)) return 'max';
  if (/threshold|prag|interval|norwegian|power|plyo|emom|amrap|density|hypertrophy|agility/.test(n) || s.kind === 'amrap') return 'hard';
  if (/zone 2|z2|recovery|easy|walk|mobility|core|stretch|sit-up/.test(n) || s.kind === 'routine') return 'easy';
  return 'moderate';
}
export function suggestImportance(s: Pick<Session, 'name' | 'kind'>): Importance {
  const n = s.name.toLowerCase();
  if (s.kind === 'routine' || /sit-up|core|mobility/.test(n)) return 'optional';
  if (/zone 2|z2|recovery|pre-fatigue/.test(n)) return 'secondary';
  return 'essential';
}

export const num = (a: Answers, k: string): number | undefined => { const v = a[k]; return typeof v === 'number' && Number.isFinite(v) ? v : undefined; };
export const str = (a: Answers, k: string): string | undefined => { const v = a[k]; return typeof v === 'string' && v.trim() ? v : undefined; };
export const bool = (a: Answers, k: string): boolean | undefined => { const v = a[k]; return typeof v === 'boolean' ? v : undefined; };
export const answered = (a: Answers, k: string) => Object.prototype.hasOwnProperty.call(a, k) && a[k] !== '' && a[k] !== undefined;

const INTENSITIES: Intensity[] = ['easy', 'moderate', 'hard', 'max'];
const IMPORTANCES: Importance[] = ['essential', 'secondary', 'optional'];
export const isIntensity = (v: unknown): v is Intensity => typeof v === 'string' && INTENSITIES.some((x) => x === v);
export const isImportance = (v: unknown): v is Importance => typeof v === 'string' && IMPORTANCES.some((x) => x === v);
export const isObjective = (v: unknown): v is ObjectiveKey => typeof v === 'string' && OBJECTIVES.some((o) => o.key === v);

export const priority = (a: Answers, k: ObjectiveKey): number => { const v = a[`obj.${k}`]; const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : 0; return Number.isFinite(n) ? n : 0; };

/** Objectives by priority, highest first; ties keep the list's order. */
export const rankedObjectives = (a: Answers): { key: ObjectiveKey; p: number }[] =>
  OBJECTIVES.map((o) => ({ key: o.key, p: priority(a, o.key) })).filter((o) => o.p > 0).sort((x, y) => y.p - x.p);

export const visible = (q: Question, a: Answers) => !q.show || q.show(a);

export interface Completeness { pct: number; missingCritical: Question[]; missingOptional: Question[] }

/** Share of the visible questions answered, and the critical ones still open (plus "no primary objective"). */
export function completeness(a: Answers, extra: Question[] = []): Completeness {
  const qs = [...QUESTIONS, ...extra].filter((q) => visible(q, a));
  const open = qs.filter((q) => !answered(a, q.key));
  const missingCritical = open.filter((q) => q.critical);
  if (!rankedObjectives(a).some((o) => o.p === 3)) missingCritical.push({ key: 'obj.primary', stage: 1, label: 'Un obiectiv principal (prioritate „Principal")', type: 'select', critical: true });
  return { pct: Math.round(((qs.length - open.length) / Math.max(1, qs.length)) * 100), missingCritical, missingOptional: open.filter((q) => !q.critical) };
}

export interface Body { kg: number; heightCm: number; age: number; sex: 'm' | 'f'; bf: number | null; ffm: number | null; bmi: number; refKg: number; refKind: 'ffm' | 'adjusted' | 'body' }

/** Body numbers, and the reference mass protein and carbs are scaled on: lean mass when known, an adjusted weight at
 *  BMI ≥ 30 without it, the scale weight otherwise. Null until the critical body answers exist. */
export function bodyOf(a: Answers): Body | null {
  const kg = num(a, 'weightKg'), heightCm = num(a, 'heightCm'), age = num(a, 'age');
  const sex = a['sex'] === 'm' || a['sex'] === 'f' ? a['sex'] : undefined;
  if (kg == null || heightCm == null || age == null || !sex) return null;
  const bmi = kg / (heightCm / 100) ** 2;
  const bfIn = num(a, 'bfPct'), lbmIn = num(a, 'lbmKg');
  const ffm = bfIn != null ? kg * (1 - bfIn / 100) : lbmIn != null && lbmIn < kg ? lbmIn : null;
  const bf = bfIn ?? (ffm != null ? (1 - ffm / kg) * 100 : null);
  if (ffm != null) return { kg, heightCm, age, sex, bf, ffm, bmi, refKg: ffm, refKind: 'ffm' };
  if (bmi >= 30) { const ibw = 25 * (heightCm / 100) ** 2; return { kg, heightCm, age, sex, bf, ffm, bmi, refKg: ibw + 0.4 * (kg - ibw), refKind: 'adjusted' }; }
  return { kg, heightCm, age, sex, bf, ffm, bmi, refKg: kg, refKind: 'body' };
}

/** High adiposity, from body fat when known, from BMI otherwise. */
export function fatClass(b: Body): 'high' | 'moderate' | 'lean' {
  if (b.bf != null) {
    const [lean, high] = b.sex === 'm' ? [15, 25] : [25, 35];
    return b.bf >= high ? 'high' : b.bf < lean ? 'lean' : 'moderate';
  }
  return b.bmi >= 30 ? 'high' : b.bmi < 25 ? 'lean' : 'moderate';
}

/** One supplement the athlete takes now (stage 08). */
export interface ViadaSupp {
  id: string; name: string; ingredients: string; perServing: string; dose: string; freq: string; timing: string;
  weeks: number | null; purpose: string; sideEffects: string; tolerance: 'good' | 'some' | 'poor' | ''; maker: string;
}
