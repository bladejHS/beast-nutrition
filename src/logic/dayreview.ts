/* The day's food told back in the evening, after The Muscle Ladder: what went well, what did not and what to do about it.
   Each line is a fact from the journal, the book's rule for it in the app's own words, and the section it comes from. A day
   is judged by the book's ranges (chapter 14) and weighed against the week, which is what decides (chapter 3). Pure. */
import { FAT_SHARE, weekday, type DayTarget, type Macros } from './calc.ts';
import { fold } from './foods.ts';
import { FV_GOAL, LOG_GOAL } from './habits.ts';
import { BAND, fatRange, inBand, type Track } from './target.ts';

/** Where the book says it: chapter, section, pages. */
export type Source = readonly [chapter: number, section: number, pages: string];
export const BOOK = {
  recover: [2, 11, '40-41'], process: [3, 5, '64-66'], scale: [3, 8, '75-77'], trend: [3, 11, '84-85'], cooking: [3, 15, '88-90'], flexible: [3, 17, '91-94'],
  bodyWater: [14, 1, '494-495'], refeed: [14, 8, '506-507'], protein: [14, 9, '508-509'], fat: [14, 10, '510'], fibre: [14, 12, '511-512'], exact: [14, 13, '513-514'],
  rules: [14, 14, '515-517'], water: [14, 15, '517-518'], alcohol: [14, 16, '518-519'], greens: [14, 17, '519-520'], meals: [14, 18, '520-521'],
  before: [14, 19, '522-524'], during: [14, 20, '524-525'], after: [14, 21, '525-526'],
} satisfies Record<string, Source>;

/** How far an amount got: protein, carbs, fat or water, '' for anything else; 1 is the amount the book asks for. */
export interface Meter { of: 'p' | 'c' | 'f' | 'w' | ''; level: number }
/** `meter`: null on a line with no amount in it, or with nothing of it. */
export interface Say { id: string; fact: string; rule: string; from: Source; meter: Meter | null }
/** Something to do, with its number; '' when it has none. */
export interface Aim { id: string; fact: string; value: string; rule: string; from: Source }
/** `clean`: nothing went wrong and nothing is left to eat today either. */
export interface DayReview { title: string; held: Say[]; gave: Say[]; clean: boolean; next: Aim[] }

type Grams = Pick<Macros, 'p' | 'c' | 'f'>;

export interface DayFacts {
  date: string;
  /** Behind us, or so late that what is missing stays missing. Before that, it can still be eaten. */
  closed: boolean;
  /** The day after, seen from now: "mâine", "azi", or '' when that one is behind as well. */
  after: 'mâine' | 'azi' | '';
  track: Track;
  cut: boolean;
  /** Kept by the rules, on a day without numbers. */
  kept: boolean;
  target: DayTarget;
  sum: Macros & { fiber: number };
  /** The weight the grams around training are counted on. */
  kg: number;
  /** Meals in the plan of the next day, and its targets. */
  meals: number;
  coming: Macros;
  /** Portions of fruit and vegetables; null until the food base is in. */
  portions: number | null;
  fish: { today: boolean; week: number };
  /** Alcoholic drinks, counted as the book does: 14 g of alcohol each. */
  drinks: number;
  water: { ml: number; target: number };
  /** Eaten in the hours before a hard session and at the first meal after it; null when the day has nothing to say there. */
  before: Grams | null;
  post: Grams | null;
  /** Calories of the drink taken during training that the meals left room for and the journal still lacks. */
  drink: number;
  /** The next hard session, as "de mâine" or "de joi"; '' when none is known. */
  training: string;
  /** The week so far, this day included: days gone, days with food written down, their mean and what the plan gave them. */
  week: { gone: number; logged: number; eaten: number; planned: number };
  /** Weigh-ins of the last seven days. */
  weighed: number;
}

const MOST = 3;
const PORTION = 'De culori diferite. O porție are 80 g: o roșie mică, jumătate de măr, o mână de fructe de pădure.';
/** Grams of alcohol in a drink, and its calories per gram. */
const DRINK_G = 14, ALCOHOL_KCAL = 7;
const SPIRITS = /\balcoholic\b|\bbere\b|\bvin\b|\bbeer\b|\bwine\b|palinca|tuica|rachiu|vodca|vodka|whisk|\brom\b|\brum\b|\bgin\b|lichior|liqueur|tequila|coniac|cognac|brandy|sampanie|prosecco|aperol|cidru|\bcider\b|martini|mojito/;
const DRY = /fara alcool|non-?alcoholic|0[.,]0/;

/** Alcoholic drinks in a day's food: the calories of a drink that its protein, carbs and fat do not explain. */
export function drinksIn(food: (Macros & { name: string })[]): number {
  const grams = food.reduce((sum, e) => {
    const name = fold(e.name);
    return SPIRITS.test(name) && !DRY.test(name) ? sum + Math.max(0, e.kcal - e.p * 4 - e.c * 4 - e.f * 9) / ALCOHOL_KCAL : sum;
  }, 0);
  return Math.round(grams / DRINK_G);
}

const num = (v: number) => Math.round(v).toLocaleString('ro-RO');
const dec = (v: number) => v.toLocaleString('ro-RO', { maximumFractionDigits: 1 });
/** The unit never leaves its number. */
const g = (v: number) => `${num(v)} g`;
const kcal = (v: number) => `${num(v)} kcal`;
const litres = (ml: number) => `${dec(Math.round(ml / 100) / 10)} l`;
const five = (v: number) => Math.round(v / 5) * 5;
const upTo = (v: number) => Math.ceil(v / 5) * 5;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "7 zile", "20 de zile". */
const many = (n: number, one: string, some: string) => (n === 1 ? one : `${dec(n)} ${n !== 0 && (n % 100 === 0 || n % 100 > 19) ? 'de ' : ''}${some}`);

/** The grams of the book around a session: carbs 0.5–1 g/kg (at least 15) and protein 0.3 g/kg before it, 0.3–0.4 after. */
export const dosesFor = (kg: number) => ({ carbs: [Math.max(15, five(kg * 0.5)), five(kg)] as const, protein: five(kg * 0.3), after: upTo(kg * 0.4), fat: 25 });

export function reviewDay(f: DayFacts): DayReview {
  const held: Say[] = [], gave: Say[] = [], next: Aim[] = [];
  const say = (to: Say[], id: string, fact: string, rule: string, from: Source, of: Meter['of'] = '', level = 0) => { to.push({ id, fact, rule, from, meter: level > 0 && Number.isFinite(level) ? { of, level } : null }); };
  const aim = (id: string, fact: string, value: string, rule: string, from: Source) => { next.push({ id, fact, value, rule, from }); };

  const { sum, target: t, week, before, post } = f, ate = sum.kcal > 0, counted = f.track !== 'none' && ate;
  const off = Math.round(sum.kcal - t.kcal), lack = Math.round(t.p - sum.p);
  /** Short mostly because the drink was not written down, with room for all of it; `gap` is what is left once it is. */
  const sip = off < -BAND.kcal && f.drink >= -off / 2 && off + f.drink <= BAND.kcal, gap = sip ? off + f.drink : off;
  const kcalOk = inBand('kcal', sum.kcal, t.kcal), proteinOk = inBand('p', sum.p, t.p);
  /** A journal this empty says that the day was not written down, not that it went wrong. */
  const half = counted && f.closed && sum.kcal < t.kcal * 0.5;
  const judged = counted && !half;
  const mean = week.logged ? Math.round(week.eaten / week.logged) : 0, plan = week.logged ? Math.round(week.planned / week.logged) : 0;
  const dose = dosesFor(f.kg), [fatLo, fatHi] = fatRange(t.kcal);
  // the share of the day as it would stand with the drink written down
  const fatPct = Math.round(((sum.f * 9) / (sum.kcal + (sip ? f.drink : 0) || 1)) * 100);
  const fibreLow = sum.fiber < t.fiberMin * 0.6, fibreOk = sum.fiber >= t.fiberMin * 0.9 && sum.fiber <= t.fiberMax + 10, fibreHigh = sum.fiber > t.fiberMax + 20;
  const fibres = `${t.fiberMin === t.fiberMax ? '' : `${t.fiberMin}–`}${g(t.fiberMax)}`;
  const portions = f.portions, greensOk = portions != null && portions >= FV_GOAL, greensLow = portions != null && !greensOk;
  const carbsOk = !!before && before.c >= dose.carbs[0] - 10, beforeOk = carbsOk && before.f <= dose.fat + 5, postOk = !!post && post.p >= dose.protein - 5;

  // ---- what went well
  if (f.track === 'none' && f.kept) say(held, 'kept', 'Te-ai ținut de reguli', 'Fără cifre, ele fac toată treaba. Restul îl spune cântarul, pe săptămâni.', BOOK.rules);
  if (judged && kcalOk && t.kind === 'refeed') say(held, 'refeed', 'Refeed-ul, la țintă', `${kcal(sum.kcal)}: mai mult într-o zi, aceeași medie pe săptămână. Îți dă energie la sală.`, BOOK.refeed, '', sum.kcal / t.kcal);
  else if (judged && kcalOk && proteinOk) {
    const all = f.track === 'all' && inBand('c', sum.c, t.c) && inBand('f', sum.f, t.f);
    say(held, 'target', all ? 'Calorii și toți macronutrienții, la țintă' : 'Calorii și proteine, la țintă', `${kcal(sum.kcal)} și ${g(sum.p)} de proteine. Cartea lasă ±${kcal(BAND.kcal)} și ±${g(BAND.p)}: nu trebuie la gram.`, BOOK.exact, '', sum.kcal / t.kcal);
  } else if (judged && kcalOk) say(held, 'kcal', 'Calorii la țintă', `${kcal(sum.kcal)}, cu ținta ${num(t.kcal)}. Cartea lasă ±${kcal(BAND.kcal)}.`, BOOK.exact, '', sum.kcal / t.kcal);
  if (judged && proteinOk && (!kcalOk || t.kind === 'refeed')) say(held, 'protein', `${g(sum.p)} de proteine`, `Ținta e ${g(t.p)}. Contează totalul zilei, nu în câte mese l-ai împărțit.`, BOOK.meals, 'p', sum.p / t.p);
  if (judged && beforeOk && postOk) say(held, 'around', 'Mesele din jurul antrenamentului, la locul lor', `${g(before.c)} de carbohidrați înainte și ${g(post.p)} de proteine după.`, BOOK.before, 'c', before.c / dose.carbs[0]);
  else if (judged && beforeOk) say(held, 'before', `${g(before.c)} de carbohidrați înainte de antrenament`, 'Destui cât să nu ți se facă foame până la ultima serie.', BOOK.before, 'c', before.c / dose.carbs[0]);
  else if (judged && postOk) say(held, 'after', `${g(post.p)} de proteine după antrenament`, 'Ajunge o masă normală: graba de după antrenament e mult exagerată.', BOOK.after, 'p', post.p / dose.protein);
  if (greensOk) say(held, 'greens', `${dec(portions)} porții de legume și fructe`, 'Cartea cere cel puțin cinci pe zi, de culori diferite.', BOOK.greens, '', portions / FV_GOAL);
  const weekOk = week.logged > 1 && Math.abs(mean - plan) <= BAND.kcal;
  if (judged && !kcalOk && weekOk && (f.closed || off > 0)) say(held, 'week', 'Media săptămânii e tot la țintă', `${kcal(mean)} pe zi, cu planul la ${num(plan)}. Ea decide, nu o singură zi.`, BOOK.trend, '', mean / plan);
  if (judged && fibreOk) say(held, 'fibre', `${g(sum.fiber)} de fibre`, `Ținta e ${fibres}, după carbohidrații zilei. Țin de foame.`, BOOK.fibre, '', sum.fiber / t.fiberMin);
  if (f.fish.today) say(held, 'fish', 'Pește gras', 'O dată sau de două ori pe săptămână ajunge.', BOOK.greens);
  if (week.logged >= LOG_GOAL) say(held, 'log', `Mâncarea notată ${week.logged} zile din 7`, 'Cartea cere șase din șapte. E partea care ține doar de tine.', BOOK.process, '', week.logged / LOG_GOAL);
  else if (week.gone > 2 && week.logged === week.gone && ate) say(held, 'log', `Toate cele ${week.gone} zile ale săptămânii, notate`, 'Cartea cere șase din șapte. E partea care ține doar de tine.', BOOK.process);
  if (f.water.ml >= f.water.target * 0.9 && f.water.target > 0) say(held, 'water', `${litres(f.water.ml)} de apă`, 'Destulă cât forța să nu scadă la antrenament.', BOOK.water, 'w', f.water.ml / f.water.target);
  if (f.weighed > 2) say(held, 'weighed', `${f.weighed} cântăriri în 7 zile`, 'Destule ca media săptămânii să spună adevărul.', BOOK.scale);
  if (!held.length && ate) say(held, 'some', 'Ziua e în jurnal', 'Mâncarea notată e un obiectiv care ține doar de tine, oricum a ieșit ziua.', BOOK.process);

  // ---- what did not
  if (half) say(gave, 'half', `Doar ${kcal(sum.kcal)} în jurnal`, 'Dacă ai mâncat mai mult, completează ziua. Dacă atât a fost, e prea puțin ca să te refaci.', BOOK.recover, '', sum.kcal / t.kcal);
  if (judged && off > BAND.kcal) say(gave, 'over', `${kcal(off)} peste țintă`, week.logged > 1 && mean - plan > BAND.kcal ? `Media săptămânii a urcat la ${kcal(mean)} pe zi, cu planul la ${num(plan)}.` : 'O zi nu strică nimic: contează linia pe săptămâni.', BOOK.trend, '', sum.kcal / t.kcal);
  if (judged && f.closed && sip) say(gave, 'drink', 'Băutura de la antrenament, nenotată', `Mesele i-au lăsat loc: ${kcal(f.drink)}. Cartea o pune la antrenamentele de peste 60–90 de minute.`, BOOK.during);
  if (judged && f.closed && gap < -BAND.kcal) say(gave, 'under', `${kcal(-gap)} sub țintă${sip ? ', și cu ea' : ''}`, f.cut ? 'Deficitul e deja scos din țintă. Unul mai mare îți ia din refacere.' : 'Antrenamentul consumă, iar refacerea are nevoie de ele.', BOOK.recover, '', sum.kcal / t.kcal);
  if (judged && f.closed && !proteinOk) say(gave, 'protein', `Au lipsit ${g(lack)} de proteine`, `${f.cut ? 'Pe slăbire cartea cere 1,8–2,7' : 'Cartea cere 1,6–2,2'} g pe kg. Mijlocul intervalului ajunge.`, BOOK.protein, 'p', sum.p / t.p);
  if (f.drinks > 2) say(gave, 'drinks', `Cam ${many(f.drinks, 'o băutură alcoolică', 'băuturi alcoolice')}`, '7 kcal pe gram, somn mai prost și mai puțină reținere la mâncare.', BOOK.alcohol, '', f.drinks / 2);
  if (judged && before && !carbsOk) say(gave, 'before', before.c + before.p + before.f < 1 ? 'Masa dinainte de antrenament, nenotată' : `Doar ${g(before.c)} de carbohidrați înainte de antrenament`, `Cartea pune ${dose.carbs[0]}–${g(dose.carbs[1])} de carbohidrați, cu 1–3 ore înainte. Fără ei ți se face foame.`, BOOK.before, 'c', before.c / dose.carbs[0]);
  else if (judged && before && !beforeOk) say(gave, 'heavy', `${g(before.f)} de grăsimi înainte de antrenament`, `Cartea le ține sub 20–${g(dose.fat)} la masa aceea.`, BOOK.before, 'f', before.f / dose.fat);
  // while there is still room, the share of what was eaten so far says nothing: the grams of the whole day do
  const fatHigh = f.closed ? fatPct > FAT_SHARE.max * 100 + 1 : sum.f > fatHi + 2, fatLow = fatPct < FAT_SHARE.min * 100 - 1;
  if (judged && (fatHigh || (fatLow && f.closed))) say(gave, 'fat', `Grăsimile au fost ${fatPct}% din calorii`, fatHigh ? 'Locul lor e între 20 și 35%.' : 'Sub 20% au de suferit hormonii și energia.', BOOK.fat, 'f', fatPct / (fatHigh ? FAT_SHARE.max * 100 : FAT_SHARE.min * 100));
  if (f.closed && !half && greensLow && (ate || portions > 0)) say(gave, 'greens', portions ? `${dec(portions)} din ${FV_GOAL} porții de legume și fructe` : 'Nicio porție de legume sau fructe', judged && fibreLow ? `Și doar ${g(sum.fiber)} de fibre, din ${t.fiberMin}. Și ele țin de foame.` : 'Cartea cere cel puțin cinci pe zi, de culori diferite.', BOOK.greens, '', portions / FV_GOAL);
  else if (judged && f.closed && fibreLow) say(gave, 'fibre', `${g(sum.fiber)} de fibre, cu ținta ${g(t.fiberMin)}`, 'Țin de foame, iar pe termen lung ajută inima.', BOOK.fibre, '', sum.fiber / t.fiberMin);
  if (judged && fibreHigh) say(gave, 'bloat', `${g(sum.fiber)} de fibre, cu ținta ${g(t.fiberMax)}`, 'Prea multe înseamnă balonare.', BOOK.fibre, '', sum.fiber / t.fiberMax);
  if (judged && f.closed && post && !postOk) say(gave, 'after', post.p < 1 ? 'Masa de după antrenament, nenotată' : `Doar ${g(post.p)} de proteine după antrenament`, `Cartea pune ${dose.protein}–${g(dose.after)} de proteine la masa de după.`, BOOK.after, 'p', post.p / dose.protein);
  if (f.closed && f.water.ml > 0 && f.water.ml < f.water.target * 0.6) say(gave, 'water', `${litres(f.water.ml)} de apă din ${litres(f.water.target)}`, 'Cu 3% mai puțină apă în corp, forța scade.', BOOK.water, 'w', f.water.ml / f.water.target);
  if (f.closed && !ate && f.track !== 'none') say(gave, 'empty', 'Nimic în jurnal', 'Mâncarea notată e un obiectiv care ține doar de tine.', BOOK.process);
  else if (f.track !== 'none' && week.gone - week.logged > 1) say(gave, 'log', `${many(week.gone - week.logged, 'O zi nenotată', 'zile nenotate')} săptămâna asta`, 'Cartea cere șase din șapte. Restul rămâne pe ghicite.', BOOK.process, '', week.logged / LOG_GOAL);

  // ---- what to do next: first the ways out of what was just said
  const told = new Set(gave.slice(0, MOST).map((s) => s.id)), day = f.after ? capital(f.after) : 'A doua zi';
  const share = Math.round(f.coming.p / Math.max(1, f.meals));
  if (counted && !f.closed) {
    if (sip) aim('drink', 'Băutura de la antrenament', kcal(f.drink), 'Mesele i-au lăsat loc. Cartea o pune la antrenamentele de peste 60–90 de minute.', BOOK.during);
    if (gap < -BAND.kcal) aim('room', gap < -400 ? 'Încă o masă, azi' : 'Încă o gustare, azi', kcal(-gap), lack > 20 ? `Începe cu proteinele: îți lipsesc ${g(lack)}.` : f.cut ? 'Nu rămâne sub țintă dinadins: deficitul e deja socotit.' : 'Antrenamentul consumă, iar refacerea are nevoie de ele.', BOOK.recover);
    else if (lack > 20) aim('room', 'Proteine, încă azi', g(lack), `Cartea lasă cel mult ${g(BAND.p)} sub țintă. Merg iaurt grecesc, brânză de vaci sau zer.`, BOOK.exact);
    if (greensLow) aim('greens', 'Legume sau fructe, încă azi', many(Math.ceil(FV_GOAL - portions), 'o porție', 'porții'), PORTION, BOOK.greens);
  }
  if (told.has('half')) aim('log', 'Completează ziua', '', 'Scrisă întreagă, intră la cele șase zile din șapte.', BOOK.process);
  if (told.has('drink')) aim('drink', 'Notează băutura, dacă ai băut-o', kcal(f.drink), 'Dacă nu o mai bei, oprește-o din Plan: carbohidrații ei trec în mese.', BOOK.during);
  if (told.has('empty')) aim('log', 'Notează de la prima masă', `${LOG_GOAL} din 7`, 'Atâtea zile cere cartea. Una liberă pe săptămână e în regulă.', BOOK.process);
  if (told.has('over')) {
    aim('back', `${day} revii la plan`, kcal(f.coming.kcal), 'Nu compensa cu mese sărite. Pe termen lung, flexibil merge mai bine decât rigid.', BOOK.flexible);
    if (off > 300) aim('scale', `${day} cântarul poate sări`, '', 'Sarea și carbohidrații țin apă peste noapte. Nu e grăsime.', BOOK.bodyWater);
  }
  if (told.has('under')) aim('eat', `${day} mănânci tot ce e în plan`, kcal(f.coming.kcal), f.cut ? 'Nu mai puțin, ca să grăbești: tăierile mari duc la epuizare.' : 'Toate mesele, nu doar cele mari: refacerea are nevoie de ele.', BOOK.recover);
  if (told.has('protein')) aim('protein', 'Proteine la fiecare masă', g(share), `Împărțite la ${many(f.meals, 'o masă', 'mese')}, ies singure ${g(f.coming.p)} pe zi.`, BOOK.meals);
  if (told.has('drinks')) aim('drinks', 'În zilele în care bei', '1–2 băuturi', 'Cel mult atât. Iar dacă nu bei, nu începe.', BOOK.alcohol);
  if (told.has('before')) aim('before', `Înainte de antrenamentul ${f.training || 'următor'}`, `${dose.carbs[0]}–${g(dose.carbs[1])}`, `Carbohidrați, cu 1–3 ore înainte: orez, cartofi sau fructe. Lângă ei, ${g(dose.protein)} de proteine.`, BOOK.before);
  if (told.has('heavy')) aim('heavy', 'Grăsimi înainte de antrenament', `sub ${g(dose.fat)}`, 'Restul le muți la masa de după, unde nu mai contează.', BOOK.after);
  if (told.has('fat')) {
    if (fatHigh) aim('fat', 'Grăsimi pe zi', `sub ${g(fatHi)}`, 'Măsoară uleiul și sosurile: acolo se ascund cele mai multe.', BOOK.rules);
    else aim('fat', 'Grăsimi pe zi', `peste ${g(fatLo)}`, 'Hormonii au nevoie de ele: ouă, nuci, pește gras sau ulei de măsline.', BOOK.fat);
  }
  if (told.has('greens')) aim('greens', 'Legume sau fructe la fiecare masă', `${FV_GOAL} porții`, PORTION, BOOK.greens);
  if (told.has('fibre')) aim('fibre', 'Fibre pe zi', fibres, 'Din fasole, linte sau cartofi cu coajă, dar nu la masa dinainte de sală.', BOOK.fibre);
  if (told.has('bloat')) aim('fibre', 'Fibre pe zi', `cel mult ${g(t.fiberMax)}`, 'Taie întâi din leguminoase, mai ales înainte de sală.', BOOK.fibre);
  if (told.has('after')) aim('after', 'La masa de după antrenament', `${dose.protein}–${g(dose.after)}`, 'Proteine, fără grabă: 3–6 ore între masa dinainte și cea de după.', BOOK.after);
  if (told.has('water')) aim('water', 'Apă pe zi', litres(f.water.target), 'Bei când ți-e sete, iar culoarea îți spune dacă ajunge: ca limonada, nu ca sucul de mere.', BOOK.water);
  if (told.has('log')) aim('log', 'Notează și zilele grele', `${LOG_GOAL} din 7`, 'Șase din șapte, nu doar cele care ies bine.', BOOK.process);

  // then what the week still asks for
  if (f.after && f.weighed < 2) aim('weigh', `Cântărește-te ${f.after} dimineață`, '', 'De 2–7 ori pe săptămână, ca să compari medii, nu cifre dintr-o zi.', BOOK.scale);
  if (f.after && !f.fish.week && weekday(f.date) > 2 && weekday(f.date) < 6) aim('fish', 'Pește gras până duminică', 'măcar o dată', 'Somon, macrou, sardine sau păstrăv.', BOOK.greens);
  if (f.after === 'mâine' && weekday(f.date) === 5) aim('cooking', 'Mâine e zi de gătit', '', 'Listă, cumpărături și porții etichetate pentru toată săptămâna.', BOOK.cooking);
  if (!next.length) aim('same', f.after ? `${day}, la fel` : 'Zilele la fel, una după alta', '', 'Rezultatul vine din zile ca asta. Restul nu ține de tine.', BOOK.process);

  const title = f.track === 'none' ? (f.kept ? 'Zi ținută' : f.after === 'mâine' ? 'Cum a mers ziua' : 'Zi nebifată')
    : !ate ? 'Zi nenotată' : half ? 'Zi notată pe jumătate'
      : kcalOk && proteinOk ? 'Macro perfect'
        : kcalOk ? (f.closed ? 'Calorii la țintă, proteine puține' : 'Calorii la țintă')
          : off > 0 ? (off > 300 ? 'O zi peste plan' : 'Puțin peste plan')
            : sip && gap >= -BAND.kcal ? 'Mai e de notat'
              : !f.closed ? 'Mai ai loc azi' : gap < -300 ? 'O zi sub plan' : 'Puțin sub plan';
  const open = next.some((a) => a.id === 'room' || a.id === 'drink') || (!f.closed && greensLow);
  return { title, held: held.slice(0, MOST), gave: gave.slice(0, MOST), clean: !gave.length && !open && f.portions != null, next: next.slice(0, MOST) };
}
