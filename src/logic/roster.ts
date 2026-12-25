/* The work roster (2026-11-28, the user: "să îți încarc planificarea și în dreptul cu Beteringhe să îmi ia turele și
   să le bage în aplicație automat"). The roster is a printed month: one row per person, one column per day, a code
   in each cell, and after the last day the first days of the next month. This file turns that row into the app's
   shifts. The reading of the photo is in screens/roster.ts; everything here is pure and tested. */
import type { Shift } from './shift.ts';

/** What the codes on the roster mean, as the app's shifts. Unknown codes are left alone, never guessed. */
export const CODES: Record<string, Shift> = {
  '1': 'morning', '2': 'afternoon', '3': 'night',
  // 12-hour day and night; 8 is the 8-hour day, 08:00–16:00 (the user, 2026-11-28)
  Z: 'morning', N: 'night', '8': 'day',
  // off, holiday (CO), study or special leave (COS); CM is a day off too (the user)
  L: 'off', CO: 'off', COS: 'off', CM: 'off', LIBER: 'off',
};
export const CODE_NAME: Record<string, string> = { L: 'liber', CO: 'concediu', COS: 'concediu', CM: 'concediu medical', Z: 'zi (12 h)', N: 'noapte (12 h)', '8': 'tura de 8 (08–16)' };

/** A cell as written: upper case, no spaces, the letter O read for a zero fixed in pure numbers. */
export function cleanCode(raw: string): string {
  const t = raw.trim().toUpperCase().replace(/\s+/g, '').replace(/^Ș|^Ş/, 'S');
  return /^[0-9O]+$/.test(t) ? t.replace(/O/g, '0') : t;
}
export const kindOf = (code: string): Shift | null => CODES[cleanCode(code)] ?? null;

/** Codes typed by hand: "CM CM 1 8 1 2 L …", separated by spaces, commas or new lines. */
export const splitCodes = (text: string): string[] => text.split(/[\s,;]+/).map(cleanCode).filter(Boolean);

const pad = (n: number) => String(n).padStart(2, '0');
export const daysIn = (month: string) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y!, m!, 0)).getUTCDate(); };
export const nextMonth = (month: string) => { const [y, m] = month.split('-').map(Number); return m === 12 ? `${y! + 1}-01` : `${y}-${pad(m! + 1)}`; };

export interface RosterDay { date: string; code: string; kind: Shift | null }

/** The month's codes, day 1 first, then the days of the next month the sheet runs on to. */
export function rosterDays(month: string, codes: string[], after: string[] = []): RosterDay[] {
  const n = daysIn(month);
  const out: RosterDay[] = codes.slice(0, n).map((c, i) => ({ date: `${month}-${pad(i + 1)}`, code: cleanCode(c), kind: kindOf(c) }));
  const next = nextMonth(month);
  after.slice(0, 7).forEach((c, i) => out.push({ date: `${next}-${pad(i + 1)}`, code: cleanCode(c), kind: kindOf(c) }));
  return out.filter((d) => d.code);
}

/** Romanian weekday initials as rosters print them: L M M J V S D (Monday first). */
const INITIAL = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

/**
 * Which month the sheet is, from the initials over days 1, 2, 3 (e.g. "M M J"), among the months around today.
 * The one the user chose first (February and March can start on the same day), then the current month, the next one and
 * the previous one; null when none fits or fewer than two initials were read.
 */
export function guessMonth(today: string, initials: string[], chosen?: string): string | null {
  const t = today.slice(0, 7);
  const [y, m] = t.split('-').map(Number);
  const prev = m === 1 ? `${y! - 1}-12` : `${y}-${pad(m! - 1)}`;
  const want = initials.map((x) => x.trim().toUpperCase()[0] ?? '').slice(0, 7);
  if (want.filter(Boolean).length < 2) return null;
  for (const month of [...(chosen ? [chosen] : []), t, nextMonth(t), prev]) {
    if (want.every((w, i) => !w || INITIAL[weekday(`${month}-${pad(i + 1)}`)] === w)) return month;
  }
  return null;
}

// ---- Claude reads the photo -----------------------------------------------------------------------------------
export const ROSTER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['found', 'name', 'codes', 'after', 'initials'],
  properties: {
    found: { type: 'boolean' },
    name: { type: 'string' },
    codes: { type: 'array', items: { type: 'string' } },
    after: { type: 'array', items: { type: 'string' } },
    initials: { type: 'array', items: { type: 'string' } },
  },
} as const;

export const rosterSystem = (who: string) => `You read a work roster (planificare) photographed from paper. It may be rotated by 90 degrees; read it in whatever orientation makes the text upright.
The table has one row per person (a number, a rank such as AG or ASP, then the name) and one column per day of the month: a header row with the day numbers 1, 2, 3 … and a row of weekday initials (L M M J V S D). After the last day of the month the sheet continues with a few days of the next month, numbered again from 1.
Find the ONE row whose name contains "${who}" (ignore case and diacritics). Read its cells left to right, exactly as printed: digits (1, 2, 3, 8), letters (L, Z, N) or codes (CO, COS, CM). Keep an empty cell as "".
codes: the cells under day 1 to the last day of the month, in order, one string per day.
after: the cells under the next month's days that follow (often 1, 2, 3), in order.
initials: the weekday initials printed over days 1 to 7 of the month.
name: the full name as printed on that row. found: false if no row matches; then return empty arrays.
Read cell by cell along that single row; do not take values from the rows above or below it.`;

/** The model's answer, cleaned; null when it found no row. */
export function cleanRosterAnswer(raw: unknown): { name: string; codes: string[]; after: string[]; initials: string[] } | null {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  if (o['found'] !== true) return null;
  const list = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]).map((x) => cleanCode(String(x ?? ''))) : []);
  const codes = list('codes');
  if (codes.length < 28) return null;
  return { name: String(o['name'] ?? '').trim().slice(0, 80), codes: codes.slice(0, 31), after: list('after').slice(0, 7), initials: list('initials').slice(0, 7) };
}
