/* The goals that are the user's to keep (Muscle Ladder ch. 3, "process, not outcome", and ch. 14): five portions of
   fruit and vegetables a day, oily fish once or twice a week, the food written down six days of seven. They are counted
   from the journal; what was eaten without being written down is added by hand. Pure. */
import { fold } from './foods.ts';
import { addDays } from './review.ts';

/** One day's ticks: `fv` portions added by hand, `ok` the day kept by the rules when nothing is counted. */
export interface DayHabits { fv?: number; fish?: boolean; ok?: boolean }

export const FV_GOAL = 5;
export const LOG_GOAL = 6;
/** One portion: 80 g fresh or 30 g dried, so five make the 400 g a day of the WHO. */
const FRESH_G = 80, DRIED_G = 30;

/** Starches, juices and spreads from the fruit and vegetable shelves of the database: food, but not one of the five. */
const NOT_FV = /cartof|potato|porumb\b|\bcorn\b|succotash|manioc|cassava|yuca|\btaro\b|\byams?\b|plantain|fufu|ketchup|catsup|juice(?! pack)|\bsuc\b|\bnectar\b|smoothie|masline|olive|candied|chips|flour|powder|\bpraf\b|faina|relish|cranberry sauce|filling|jeleu|concentrat|tartinabil|\bsos de fructe/;
/** Fruit in its own juice, or vegetables boiled with a little lemon juice, are still fruit and vegetables. */
const WITH_JUICE = /\b(?:in|cu) suc\b/g;
const DRIED = /uscat|dried|stafide|raisin|curmale|\bdates?\b|\bprunes?\b/;
const OILY = /somon|\bsalmon\b|macrou|mackerel|hering|herring|sardin|pastrav|trout|hamsii|anchov|sprot|\beel\b|anghila|halibut negru|ton proaspat|tuna, fresh/;

interface Eaten { name: string; g: number }

/** Portions of fruit and vegetables in a day's food; `catOf` gives the shelf of a food by its name. */
export function fvPortions(food: Eaten[], catOf: (name: string) => string | undefined): number {
  let n = 0;
  for (const e of food) {
    const cat = catOf(e.name);
    if (cat !== 'Legume' && cat !== 'Fructe') continue;
    const name = fold(e.name).replace(WITH_JUICE, '');
    if (NOT_FV.test(name)) continue;
    n += e.g / (DRIED.test(name) && !/^prune,? crude/.test(name) ? DRIED_G : FRESH_G);
  }
  return Math.round(n * 10) / 10;
}

/** A real portion of oily fish that day, not the flakes in a salad. */
export const ateOilyFish = (food: Eaten[]): boolean => food.some((e) => e.g >= 50 && OILY.test(fold(e.name)) && !/oil,|ulei de peste|inlocuitor|^icre|crema de branza/.test(fold(e.name)));

/** Days in a row that pass, up to today; today only adds to the run, it never breaks it. */
export function runOf(today: string, pass: (d: string) => boolean): number {
  let d = pass(today) ? today : addDays(today, -1), n = 0;
  while (n < 1000 && pass(d)) { n++; d = addDays(d, -1); }
  return n;
}
