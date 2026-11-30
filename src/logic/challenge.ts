/* Provocări „0” (2026-11-30, the user: "challenge 0 Sugar pentru 7/14/21/28 de zile și încă unul la fel pentru
   fast-food și încă unul pentru junk food"). Zero means zero: one day given in ends the round, a new one starts when
   the user wants. Each day is answered by the user (clean / gave in); a day nobody answered stays open, it never counts
   as clean by itself. */
import { addDays } from './review.ts';

export type ChalKind = 'sugar' | 'fastfood' | 'junk';
export const CHAL_KINDS: ChalKind[] = ['sugar', 'fastfood', 'junk'];
export const CHAL_LENGTHS = [7, 14, 21, 28] as const;
export type Mark = 'clean' | 'slip';

export interface Chal {
  id: string;
  kind: ChalKind;
  /** 7, 14, 21 or 28. */
  days: number;
  /** First day of the round. */
  start: string;
  marks: Record<string, Mark>;
  /** Set when the round is over: all days clean, a day given in, or stopped by the user. */
  result?: 'won' | 'lost' | 'stopped';
  end?: string;
}

export const CHAL_INFO: Record<ChalKind, { name: string; what: string; no: string[]; ok: string[] }> = {
  sugar: {
    name: '0 Zahăr', what: 'zahăr adăugat',
    no: ['Zahăr în cafea sau ceai, miere, siropuri', 'Dulciuri, ciocolată, prăjituri, înghețată', 'Sucuri, ice tea, energizante cu zahăr, nectaruri', 'Cereale îndulcite, batoane, iaurturi cu zahăr', 'Sosuri dulci: ketchup, barbecue, sweet chili'],
    ok: ['Fructe întregi', 'Lapte, iaurt și brânză simple', 'Îndulcitori fără calorii, dacă îi folosești deja'],
  },
  fastfood: {
    name: '0 Fast-food', what: 'fast-food',
    no: ['Lanțurile: McDonald’s, KFC, Burger King, Subway, Domino’s și altele', 'Shaorma, kebab, burgeri și pizza comandate', 'Mâncare de la benzinărie sau de la chioșc', 'Livrări de fast-food (Glovo, Bolt Food, Tazz)'],
    ok: ['Mâncare gătită acasă', 'Restaurant cu mâncare gătită, ales după plan', 'Mesele din cutie pentru tură'],
  },
  junk: {
    name: '0 Junk food', what: 'junk food',
    no: ['Chipsuri, nachos, popcorn cu unt, covrigei sărați', 'Dulciuri și snacks-uri ambalate, napolitane, biscuiți', 'Prăjeli: cartofi prăjiți, șnițele, gogoși', 'Mezeluri procesate, crenvurști, pateu', 'Produse de patiserie: corn, merdenea, pateu cu brânză'],
    ok: ['Mâncare din ingrediente simple', 'Gustări din plan: fructe, iaurt, nuci în porția din plan'],
  },
};

const diff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 864e5);

export interface ChalView {
  /** The round's dates, day 1 first. */
  dates: string[];
  /** 1-based day of the round today (capped at the length). */
  day: number;
  clean: number;
  /** Past days of the round with no answer yet, oldest first. */
  open: string[];
  todayMark: Mark | null;
  /** The day the round was lost on, if any. */
  slipDay: string | null;
  done: boolean;
}

export function chalView(c: Chal, today: string): ChalView {
  const dates = Array.from({ length: c.days }, (_, i) => addDays(c.start, i));
  const upto = c.end ?? today;
  const day = Math.max(1, Math.min(c.days, diff(c.start, upto) + 1));
  const clean = dates.filter((d) => c.marks[d] === 'clean').length;
  const open = dates.filter((d) => d < today && d <= upto && !c.marks[d]);
  const slipDay = dates.find((d) => c.marks[d] === 'slip') ?? null;
  return { dates, day, clean, open, todayMark: c.marks[today] ?? null, slipDay, done: !!c.result };
}

/** The round that is running for a kind, if any. */
export const activeChal = (list: Chal[], kind: ChalKind) => list.find((c) => c.kind === kind && !c.result) ?? null;

export function startChal(list: Chal[], kind: ChalKind, days: number, today: string): Chal {
  if (!(CHAL_LENGTHS as readonly number[]).includes(days)) throw new Error('Alege 7, 14, 21 sau 28 de zile.');
  const old = activeChal(list, kind);
  if (old) { old.result = 'stopped'; old.end = today; }
  const c: Chal = { id: `ch${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, kind, days, start: today, marks: {} };
  list.push(c);
  return c;
}

/** Answers a day. A day given in ends the round; the last day clean wins it. */
export function markChal(c: Chal, date: string, mark: Mark, today: string): void {
  if (c.result || date > today || date < c.start || diff(c.start, date) >= c.days) return;
  c.marks[date] = mark;
  if (mark === 'slip') { c.result = 'lost'; c.end = date; return; }
  if (chalView(c, today).clean === c.days) { c.result = 'won'; c.end = date; }
}

/** Undo of the last answer (a wrong tap): the round reopens if it was closed by that answer. */
export function unmarkChal(c: Chal, date: string): void {
  delete c.marks[date];
  if (c.result === 'won' || (c.result === 'lost' && c.end === date)) { delete c.result; delete c.end; }
}

/** Longest round won and the number of rounds won, for a kind. */
export function chalBest(list: Chal[], kind: ChalKind): { best: number; wins: number } {
  const won = list.filter((c) => c.kind === kind && c.result === 'won');
  return { best: won.reduce((m, c) => Math.max(m, c.days), 0), wins: won.length };
}
