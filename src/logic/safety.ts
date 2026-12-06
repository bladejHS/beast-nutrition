/* The rails of the automatic coaching: what must never happen whatever the maths says. Since 2026-12-06 every number
   here comes from the books (Desktoppex nutrix): The Muscle & Strength Pyramid: Nutrition (Helms) and The Renaissance
   Diet 2.0 (Israetel). */
import { proteinG, RATE_MAX, RATE_MIN, type Profile } from './calc.ts';

/** The protein the day must not fall below: the low end of the books' deficit range (Pyramid p. 89: 2.2 of 2.2–2.6
 *  g/kg; with obesity the height-in-cm rule, p. 90). `goalKg` is kept for callers; the books do not use it. */
export function proteinFloor(p: Profile, _goalKg?: number): number {
  return Math.round((proteinG(p, true) * (2.2 / 2.4)) / 5) * 5;
}

/** Under this, the day is a problem whatever else happened: RP ch. 3 puts the range at 0.5–1.5 g/lb, so 0.5 g/lb (1.1 g/kg). */
export const proteinRedLine = (p: Profile): number => Math.round((1.1 * p.weightKg) / 5) * 5;

/** The fastest weekly loss, % of body mass: RP ch. 9 and Pyramid p. 197 both say 1%. */
export function rateCap(_bf: number): number {
  return RATE_MAX;
}

/** The rate to aim for: the middle of the books' 0.5–1% (Pyramid p. 194: ~0.75%). */
export const rateTarget = (_bf: number) => Math.round(((RATE_MIN + RATE_MAX) / 2) * 100) / 100;

export type Flag =
  | { id: 'protein-low'; level: 'warn'; got: number; need: number }
  | { id: 'protein-red'; level: 'stop'; got: number; need: number }
  | { id: 'too-fast'; level: 'warn'; rate: number; cap: number }
  | { id: 'too-slow'; level: 'info'; rate: number; target: number }
  | { id: 'kcal-floor'; level: 'stop'; kcal: number; floor: number };

export interface Check {
  profile: Profile;
  goalKg?: number;
  /** Mean protein actually eaten over the window, grams a day; null when too little was logged. */
  proteinG: number | null;
  /** Weekly change of the trend, in % of body mass: negative when losing. */
  ratePct: number | null;
  kcal: number;
  kcalFloor: number;
}

/**
 * Everything that is off, worst first. Nothing here is advice about food; it is the list of limits the automatic
 * coaching must respect before it is allowed to change anything.
 */
export function checkSafety(x: Check): Flag[] {
  const out: Flag[] = [];
  const floor = proteinFloor(x.profile, x.goalKg);
  const red = proteinRedLine(x.profile);
  if (x.proteinG != null) {
    if (x.proteinG < red) out.push({ id: 'protein-red', level: 'stop', got: Math.round(x.proteinG), need: red });
    else if (x.proteinG < floor * 0.9) out.push({ id: 'protein-low', level: 'warn', got: Math.round(x.proteinG), need: floor });
  }
  if (x.kcal < x.kcalFloor) out.push({ id: 'kcal-floor', level: 'stop', kcal: Math.round(x.kcal), floor: x.kcalFloor });
  if (x.ratePct != null) {
    const cap = rateCap(x.profile.bf);
    const loss = -x.ratePct;
    if (loss > cap) out.push({ id: 'too-fast', level: 'warn', rate: Math.round(loss * 100) / 100, cap });
    else if (loss >= 0 && loss < RATE_MIN) out.push({ id: 'too-slow', level: 'info', rate: Math.round(loss * 100) / 100, target: rateTarget(x.profile.bf) });
  }
  const order = { stop: 0, warn: 1, info: 2 } as const;
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** What each flag means, in the app's voice. */
export function flagText(f: Flag): { title: string; body: string } {
  switch (f.id) {
    case 'protein-red':
      return {
        title: 'Proteina e periculos de mică',
        body: `${f.got} g pe zi, sub minimul de ${f.need} g. Renaissance Diet (cap. 3) nu coboară sub 0,5 g/lb. Proteina e cel mai important macronutrient pentru compoziție: pune-o în fiecare masă.`,
      };
    case 'protein-low':
      return {
        title: 'Proteina sub țintă',
        body: `${f.got} g pe zi față de ${f.need} g. În deficit Pyramid cere 2,2–2,6 g/kg (la obezitate, grame = înălțimea în cm).`,
      };
    case 'too-fast':
      return {
        title: 'Slăbești prea repede',
        body: `${f.rate}% pe săptămână, peste limita de ${f.cap}% din cărți (Renaissance Diet cap. 9, Pyramid p. 197). Se adaugă mâncare, nu se taie.`,
      };
    case 'too-slow':
      return {
        title: 'Aproape nimic nu s-a mișcat',
        body: `${f.rate}% pe săptămână față de ${f.target}% propuse. O săptămână nu înseamnă platou; cărțile cer 2–3 săptămâni de medii.`,
      };
    case 'kcal-floor':
      return {
        title: 'Sub limita de calorii',
        body: `${f.kcal} kcal, sub minimul din cărți de ${f.floor} kcal (proteine + grăsimi 0,5 g/kg + carbohidrați 1 g/kg, Pyramid p. 92). Nu se mai taie nimic: urmează menținerea (Renaissance Diet cap. 9).`,
      };
  }
}
