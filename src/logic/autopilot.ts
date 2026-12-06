/* The pilot (2026-11-22, the user: "Să le aplice singur"): decides and applies the calorie target by itself.
   Since 2026-12-06 its rules are the books' (Desktoppex nutrix):
   - Renaissance Diet 2.0 ch. 11: act on weekly averages over 2–3 weeks; the change is the gap between the wanted and the
     real rate, × 3500 kcal/lb (≈7700 kcal/kg) ÷ 7, applied whole; then wait another 2–3 weeks. Fat is cut first, carbs added first.
   - Pyramid p. 60: a deficit of 500 up to 1000 kcal a day; p. 92: never under the minimum fat and carbohydrate;
     p. 200: changes under 100 kcal (150 above 3000 kcal) are not worth making.
   - Nothing during a diet break (Pyramid p. 129). Everything lands in plan.adjustments with a note, and can be undone. */
import type { Plan, Profile } from './calc.ts';
import { kcalFloor } from './calc.ts';
import { isBreakWeek } from './calc.ts';
import { addDays, mondayOf, type Week } from './review.ts';
import { checkSafety, rateCap, rateTarget, type Flag } from './safety.ts';
import { estimateTdee, expectedRate, KCAL_PER_KG, type IntakeDay, type Tdee } from './tdee.ts';

/** How much of the implied change is passed through: RP ch. 11 applies the whole computed change. */
export const DAMPING = 1;
/** Days between two changes: RP ch. 11, "monitor for another two to three weeks". */
export const MIN_DAYS = 14;
/** The largest single step, as a share of the current target: the books set none, so it is the whole target. */
export const MAX_STEP = 1;
/** Under this many kcal the change is not worth making (Pyramid p. 200). */
export const MIN_STEP_KCAL = 100;
/** The deepest deficit as a share of maintenance: the new books set no percentage, only kcal (below). */
export const MAX_DEFICIT = 1;
/** Pyramid p. 60: cut 500 kcal a day and up to 1000 kcal a day for a fat-loss rate in range. */
export const MAX_DEFICIT_KCAL = 1000;
/** Mifflin–St Jeor, the resting-rate equation the books find closest in obesity (Burke ch. 5: within 10%). */
export const mifflin = (p: Profile, kg = p.weightKg) => Math.round(10 * kg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161));

export type PilotKind = 'wait' | 'hold' | 'cut' | 'raise' | 'stop';

export interface PilotIn {
  plan: Plan;
  profile: Profile;
  goalKg?: number;
  today: string;
  intake: IntakeDay[];
  weights: Record<string, number>;
  weeks: Week[];
  /** Mean protein eaten over the window, grams a day, or null when too little was logged. */
  proteinG: number | null;
  /** The last day the pilot (or the user) changed the plan. */
  lastChange?: string;
  /** The weekly rate the goal's date asks for, % of body mass, already capped (goal.ts goalPace). Without it the
   *  pilot aims for the comfortable rate of this body fat (2026-11-28: the date decides when there is one). */
  ratePct?: number;
  /** How the copy names that aim, e.g. "ca să ajungi la 105 kg până pe 1 martie 2027". */
  aimWhy?: string;
}

export interface PilotOut {
  kind: PilotKind;
  /** The new calorie target, when there is one to apply. */
  kcal?: number;
  /** Change against the current target, kcal. */
  delta?: number;
  title: string;
  body: string;
  /** What goes in plan.adjustments. */
  note?: string;
  /** Percentage change of carbohydrate and fat, the way the rest of the app applies a change. */
  pct?: number;
  tdee: Tdee;
  flags: Flag[];
  /** The weekly rate the new target should produce, % of body mass. */
  rate?: number;
}

const round10 = (v: number) => Math.round(v / 10) * 10;
const pct1 = (v: number) => Math.round(v * 10) / 10;
/** Romanian decimals, and a thin space in the thousands, so the copy reads like the rest of the app. */
const ro = (v: number) => String(v).replace('.', ',');
const kcalRo = (v: number) => Math.round(v).toLocaleString('ro-RO');

/** The deficit that produces the target rate for this body: kcal a day. */
export function wantedDeficit(bodyKg: number, bf: number, ratePct = rateTarget(bf)): number {
  const kgPerWeek = (ratePct / 100) * bodyKg;
  return Math.round((kgPerWeek * KCAL_PER_KG) / 7);
}

/**
 * One decision. Pure: it reads data and returns what should happen, so every rule can be tested without a browser.
 */
export function pilot(x: PilotIn): PilotOut {
  const t = estimateTdee(x.intake, x.weights, x.today);
  const bodyKg = x.weights[Object.keys(x.weights).sort().at(-1) ?? ''] ?? x.profile.weightKg;
  const current = x.plan.macros.kcal;
  const ratePct = x.weeks.length >= 2 ? weeklyRate(x.weeks) : null;
  const flags = checkSafety({
    profile: { ...x.profile, weightKg: bodyKg },
    goalKg: x.goalKg,
    proteinG: x.proteinG,
    ratePct,
    kcal: current,
    kcalFloor: kcalFloor({ ...x.profile, weightKg: bodyKg }),
  });
  const base = { tdee: t, flags };
  const aim = x.ratePct ?? rateTarget(x.profile.bf);
  const aimTxt = `${ro(aim)}% pe săptămână${x.aimWhy ? `, ${x.aimWhy}` : ''}`;

  // 1. the pilot never touches a diet break
  if (isBreakWeek(x.plan, mondayOf(x.today))) {
    return { ...base, kind: 'hold', title: 'Pauză de dietă', body: 'Săptămâna asta e la întreținere. Pilotul nu schimbă nimic până nu trec două săptămâni normale de deficit.' };
  }

  // 2. nor twice in a week
  if (x.lastChange && x.today < addDays(x.lastChange, MIN_DAYS)) {
    const left = Math.max(1, Math.round((Date.parse(`${addDays(x.lastChange, MIN_DAYS)}T12:00:00Z`) - Date.parse(`${x.today}T12:00:00Z`)) / 864e5));
    return { ...base, kind: 'hold', title: 'Ținta e nouă', body: `Ultima schimbare a fost pe ${x.lastChange}. Renaissance Diet (cap. 11) cere 2–3 săptămâni de medii după o schimbare; mai sunt ${left} ${left === 1 ? 'zi' : 'zile'}.` };
  }

  // 3. safety before arithmetic
  const red = flags.find((f) => f.id === 'protein-red');
  if (red) {
    return { ...base, kind: 'stop', title: 'Proteina, înainte de orice', body: `Media e ${red.got} g pe zi, sub minimul de ${red.need} g. Pilotul nu taie nimic cât timp proteina e acolo: întâi ridici proteina, apoi vorbim de calorii.` };
  }
  const fast = flags.find((f) => f.id === 'too-fast');
  if (fast) {
    // RP ch. 11: add back exactly what is over the wanted rate
    const add = Math.max(MIN_STEP_KCAL, round10((((fast.rate - aim) / 100) * bodyKg * KCAL_PER_KG) / 7));
    const kcal = current + add;
    return {
      ...base, kind: 'raise', kcal, delta: add, pct: pct1((add / current) * 100), rate: ratePct ?? undefined,
      title: 'Prea repede: adaug mâncare',
      body: `Ai pierdut ${ro(fast.rate)}% din greutate într-o săptămână, peste limita de ${ro(fast.cap)}% pentru grăsimea ta. Urc ținta cu ${add} kcal, la ${kcalRo(kcal)}.`,
      note: `Pilot: ritm ${fast.rate}%/săpt, peste limită`,
    };
  }

  // 4. without data the pilot waits, it does not guess
  if (!t.usable) {
    return { ...base, kind: 'wait', title: 'Strâng date', body: `Am ${t.logged} zile cu mâncare notată din 21 și ${t.span} zile de cântăriri. Pilotul pornește de la 10 și 10: cărțile decid din medii, nu din zile.` };
  }
  if (x.weeks.length < 2) {
    return { ...base, kind: 'wait', title: 'Strâng date', body: 'Îmi trebuie două săptămâni încheiate, fiecare cu cel puțin 3 cântăriri.' };
  }

  // 5. the arithmetic: where the target should sit at the measured maintenance
  const deep = round10(Math.max(t.kcal * (1 - MAX_DEFICIT), t.kcal - MAX_DEFICIT_KCAL));
  const want = Math.max(t.kcal - wantedDeficit(bodyKg, x.profile.bf, aim), deep);
  const implied = want - current;
  const damped = implied * DAMPING;
  const capped = Math.max(-current * MAX_STEP, Math.min(current * MAX_STEP, damped));
  const floor = kcalFloor({ ...x.profile, weightKg: bodyKg });
  const wanted = round10(current + capped);
  const next = Math.max(floor, wanted);
  const delta = next - current;
  const rate = expectedRate(t, next, bodyKg) ?? undefined;

  // the floor is checked before the step size: a cut that only stops because of the floor is news, not a quiet hold
  if (wanted < floor && capped < 0) {
    return {
      ...base, kind: 'stop', title: 'Nu mai tai calorii',
      body: `Aritmetica ar cere ${kcalRo(wanted)} kcal, sub minimul din cărți de ${kcalRo(floor)} kcal (Pyramid p. 92). Pyramid spune să cobori ritmul; Renaissance Diet: urmează menținerea.`,
    };
  }

  if (Math.abs(delta) < MIN_STEP_KCAL) {
    return {
      ...base, kind: 'hold', rate,
      title: 'Ținta e bună',
      body: `Întreținerea măsurată e ${kcalRo(t.kcal)} kcal, iar ținta de ${kcalRo(current)} kcal duce la ${rate != null ? `${ro(Math.abs(rate))}% pe săptămână` : 'ritmul propus'}. Nu merită mutată.`,
    };
  }
  const up = delta > 0;
  // the rate the body fat allows is not always reachable from the measured maintenance without going under the floor
  const dream = round10(want);
  const reachable = dream >= floor;
  const capped25 = want === deep && deep > t.kcal - wantedDeficit(bodyKg, x.profile.bf, aim);
  return {
    ...base,
    kind: up ? 'raise' : 'cut',
    kcal: next, delta, pct: pct1((delta / current) * 100), rate,
    title: up ? 'Urc ținta' : 'Cobor ținta',
    body: `Întreținerea măsurată e ${kcalRo(t.kcal)} kcal${t.confidence < 0.7 ? ', estimare încă subțire' : ''}.${t.kcal < 1.3 * mifflin(x.profile, bodyKg) ? ` Atenție: e sub 1,3 × metabolismul de repaus (${kcalRo(Math.round(1.3 * mifflin(x.profile, bodyKg)))} kcal), ceea ce la un om activ e de obicei semn că porțiile sunt notate mai mici decât sunt (Burke cap. 2: 20–50% subestimare). Cântărește mâncarea câteva zile; altfel pilotul taie dintr-o întreținere prea mică.` : ''} ${capped25 && reachable
      ? `Ritmul de ${aimTxt} ar cere un deficit de peste ${MAX_DEFICIT_KCAL} kcal pe zi, iar Pyramid (p. 60) nu merge peste 1000 kcal pe zi. Ținta e ${kcalRo(next)} kcal (${up ? '+' : ''}${delta}).`
      : reachable
      ? `Pentru ${aimTxt} ținta e ${kcalRo(next)} kcal (${up ? '+' : ''}${delta}), schimbarea întreagă, cum o face Renaissance Diet (cap. 11).`
      : `Ritmul de ${aimTxt} ar cere mai puțin decât minimul din cărți de ${kcalRo(floor)} kcal, deci, cum spune Pyramid (p. 92), mergem mai încet: cobor, la ${kcalRo(next)} kcal (${delta}), și mergem cât se poate${rate != null ? `, adică vreo ${ro(Math.abs(rate))}% pe săptămână` : ''}.`}`,
    note: `Pilot: întreținere ${t.kcal} kcal, ${up ? '+' : ''}${delta} kcal`,
  };
}

/** The weekly change of the two last finished weeks, in % of body mass; negative when losing. */
export function weeklyRate(weeks: Week[]): number | null {
  const a = weeks.at(-2), b = weeks.at(-1);
  if (!a || !b || addDays(a.start, 7) !== b.start) return null;
  return Math.round(((b.avg - a.avg) / a.avg) * 10000) / 100;
}

/** True when the pilot is allowed to write: it has a target to set and the user turned it on. */
export const willApply = (o: PilotOut, on: boolean): o is PilotOut & { kcal: number; delta: number } =>
  on && (o.kind === 'cut' || o.kind === 'raise') && typeof o.kcal === 'number';

export { rateCap };
