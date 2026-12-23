/* How close to the day's target still counts as on target, and what the user follows (Muscle Ladder ch. 14). Pure. */
import { FAT_SHARE } from './calc.ts';

/** Everything, only calories and protein, or no numbers at all. */
export type Track = 'all' | 'two' | 'none';
export const isTrack = (v: unknown): v is Track => v === 'all' || v === 'two' || v === 'none';

/** The range around each target: a day is a range, not a number. */
export const BAND = { kcal: 100, p: 20, c: 30, f: 10 } as const;
export type BandKey = keyof typeof BAND;

/** Protein over the target is never a miss. */
export const inBand = (k: BandKey, v: number, target: number): boolean => (k === 'p' ? v >= target - BAND.p : Math.abs(v - target) <= BAND[k]);

export const onTarget = (sum: { kcal: number; p: number }, t: { kcal: number; p: number }): boolean =>
  sum.kcal > 0 && inBand('kcal', sum.kcal, t.kcal) && inBand('p', sum.p, t.p);

/** With only calories and protein followed, fat still has to stay between 20 and 35% of the calories: in grams. */
export const fatRange = (kcal: number): [number, number] => [Math.round((kcal * FAT_SHARE.min) / 9), Math.round((kcal * FAT_SHARE.max) / 9)];

/** The rules that replace the numbers (ch. 14), for a cut and for a surplus or a recomp. */
export function rulesFor(cut: boolean): string[] {
  return cut
    ? ['Cântărește-te des și judecă doar media săptămânii.', 'Înlocuiește cele mai calorice alimente din zi cu unele mai ușoare.', '3–5 mese clare, fără ciugulit între ele.', 'Citește eticheta și câte porții are pachetul.', 'Atenție la ulei și la sosuri: acolo se ascund caloriile.', 'Fără băuturi cu zahăr.']
    : ['3–5 mese pe zi, fiecare cu circa 30 g de proteine.', 'Mănâncă destul: dacă media săptămânii nu urcă, adaugă la porții.', 'Nu tăia categorii întregi de alimente.', 'Legume sau fructe la fiecare masă.'];
}
