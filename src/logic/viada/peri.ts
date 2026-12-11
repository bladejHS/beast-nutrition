/* PeriWorkoutEngine (2026-12-11). Table 7.1 (p. 305) exactly as printed, per kilogram per hour of training: the
   strength rows sit in the peri-workout column (before, during and/or after), the endurance rows in the intra-workout
   column. The table is a guideline (p. 305): the athlete's GI tolerance, the day's carbs and the next session adjust
   it. Peak values are for a single competition day only (p. 306), never for training. */
import { EXT, type Trace } from './kb.ts';
import type { PeriCategory, SessionDemand } from './demand.ts';
import type { GiProfile } from './gi.ts';

export interface TableRow { cat: Exclude<PeriCategory, 'NONE'>; type: 'Forță' | 'Anduranță'; intensity: string; column: 'peri' | 'intra'; carb: number; protein: number }

/** Table 7.1, g per kg per hour of training. */
export const TABLE_7_1: TableRow[] = [
  { cat: 'S_LIGHT', type: 'Forță', intensity: 'Ușoară până la moderată', column: 'peri', carb: 0.5, protein: 0.25 },
  { cat: 'S_HIGH', type: 'Forță', intensity: 'Intensitate mare (pauze scurte, superseturi, cărat greutăți)', column: 'peri', carb: 1, protein: 0.25 },
  { cat: 'E_LOW_SHORT', type: 'Anduranță', intensity: 'Ușoară, sub o oră', column: 'intra', carb: 0.5, protein: 0.25 },
  { cat: 'E_MID', type: 'Anduranță', intensity: 'Ușoară 1–2 ore sau moderată–intensă sub o oră', column: 'intra', carb: 1, protein: 0.25 },
  { cat: 'E_LONG', type: 'Anduranță', intensity: 'Două ore sau mai mult', column: 'intra', carb: 1, protein: 0.5 },
  { cat: 'E_PEAK', type: 'Anduranță', intensity: 'Intensitate de vârf (o singură zi de concurs)', column: 'intra', carb: 1.5, protein: 0.25 },
];
export const rowOf = (cat: PeriCategory): TableRow | undefined => TABLE_7_1.find((r) => r.cat === cat);

/** Ceiling for carbs per hour in the gut during exercise: glucose alone ~60 g/h (outside evidence). */
export const ABSORB_GLUCOSE_GH = 60;

export interface PeriPlan {
  sessionId: string; name: string; cat: PeriCategory; row: TableRow | null;
  /** The table at body weight, for reference. */
  bookCarb: number; bookProtein: number;
  /** What the plan uses after the reference mass, GI tolerance and the absorption ceiling. */
  carb: number; protein: number;
  pre: { carb: number; protein: number; minutesBefore: number; note: string };
  intra: { carb: number; protein: number; perHour: number; note: string };
  post: { carb: number; protein: number; withinMin: number; note: string };
  reduced: string[];
  traces: Trace[];
}

/** One session's fueling. `kg` is body weight (the book's basis), `refKg` the reference mass the plan scales on. */
export function periFor(s: SessionDemand, kg: number, refKg: number, gi: GiProfile, nextWithin24h: boolean): PeriPlan | null {
  const row = rowOf(s.peri);
  if (!row) return null;
  const hours = s.min / 60;
  const bookCarb = Math.round(row.carb * kg * hours), bookProtein = Math.round(row.protein * kg * hours);
  let carb = Math.round(row.carb * refKg * hours), protein = Math.round(row.protein * refKg * hours);
  const reduced: string[] = [];
  const traces: Trace[] = [{
    id: `peri-${s.id}`, text: `${s.name}: Tabelul 7.1, ${row.type.toLowerCase()} · ${row.intensity.toLowerCase()}: ${String(row.carb).replace('.', ',')} g carbohidrați + ${String(row.protein).replace('.', ',')} g proteine pe kg pe oră (${row.column === 'peri' ? 'înainte, în timpul și/sau după' : 'în timpul sesiunii'}).`,
    data: [`${s.min} min`, `intensitate ${s.intensity}`, `la greutatea ta: ${bookCarb} g C + ${bookProtein} g P`], rule: 'Tabelul 7.1, pe kg pe oră de antrenament', provenance: 'BOOK_DIRECT', kb: ['peri-table'],
  }];
  if (refKg < kg * 0.95) {
    reduced.push(`calculat pe masa de referință (${Math.round(refKg)} kg), nu pe greutatea totală`);
    traces.push({ id: `peri-ref-${s.id}`, text: `Aplicat pe ${Math.round(refKg)} kg (masa de referință): grăsimea nu consumă glicogen.`, data: [`${kg} kg greutate`, `${Math.round(refKg)} kg referință`], rule: 'masa de referință pentru sportivi cu multă grăsime', provenance: 'VIADA_DERIVED', kb: ['peri-principle', 'protein-amount'] });
  }
  // GI: never push past what the athlete tolerates, and never raise it while there are problems (case G)
  const perHourCap = gi.maxGh ?? (gi.problems ? 30 : ABSORB_GLUCOSE_GH);
  const intraShare = row.column === 'intra' ? 1 : s.min >= 60 ? 0.3 : 0;
  let intraC = Math.round(carb * intraShare);
  if (intraC / Math.max(hours, 0.25) > perHourCap) {
    const capped = Math.floor(perHourCap * hours);
    reduced.push(gi.maxGh != null ? `în timpul efortului limitat la ${gi.maxGh} g/h, cât tolerezi` : gi.problems ? 'în timpul efortului limitat la 30 g/h din cauza problemelor digestive' : `în timpul efortului limitat la ~${ABSORB_GLUCOSE_GH} g/h (absorbție)`);
    traces.push({ id: `peri-gi-${s.id}`, text: `În timpul sesiunii: ${capped} g în loc de ${intraC} g.`, data: [gi.maxGh != null ? `toleranța ta: ${gi.maxGh} g/h` : gi.problems ? 'disconfort digestiv raportat' : 'fără date de toleranță'], rule: gi.problems ? 'cu probleme digestive nu se crește aportul din efort' : 'plafonul de absorbție al glucozei', provenance: gi.maxGh != null ? 'PERSONALIZED_RESULT' : 'EVIDENCE_EXTENSION', source: EXT.absorb, kb: ['peri-table', 'gi-transit'] });
    intraC = capped;
  }
  const intraP = row.column === 'intra' ? (gi.problems ? 0 : protein) : 0;
  const rest = carb - intraC;
  // what is not taken during goes around the session: a quarter before, the rest after (after weighs more when the
  // next session is within a day, p. 304: recovery for the next workout starts in this one)
  const preShare = nextWithin24h ? 0.3 : 0.4;
  const pre = { carb: Math.round(rest * preShare), protein: row.column === 'peri' ? Math.round(protein * 0.4) : 0, minutesBefore: gi.problems ? 120 : 60, note: 'Ușor digerabil, grăsimi puține (p. 59).' };
  const post = { carb: rest - pre.carb, protein: row.column === 'peri' ? protein - pre.protein : Math.max(0, protein - intraP), withinMin: nextWithin24h ? 30 : 60, note: nextWithin24h ? 'Urmează altă sesiune în mai puțin de o zi: masa de după vine repede.' : 'Masa obișnuită de după antrenament.' };
  if (row.column === 'intra' && intraP > 0 && gi.problems) reduced.push('fără proteină în timpul efortului până se rezolvă disconfortul');
  carb = pre.carb + intraC + post.carb; protein = pre.protein + intraP + post.protein;
  return {
    sessionId: s.id, name: s.name, cat: s.peri, row, bookCarb, bookProtein, carb, protein,
    pre, intra: { carb: intraC, protein: intraP, perHour: Math.round(intraC / Math.max(hours, 0.25)), note: intraC > 0 ? 'Dextroză, ciclodextrină, maltodextrină sau geluri; proteină din pudră sau ou (p. 304–305).' : 'Fără nimic în timpul sesiunii.' },
    post, reduced, traces,
  };
}

/** The sessions done back to back (the morning block, or the "(PM)" block of a double day) fuelled as one: each
 *  session keeps its own Table 7.1 row, the amounts add up, and the hourly cap applies to the whole block. */
export function periBlocks(sessions: SessionDemand[], kg: number, refKg: number, gi: GiProfile, nextCritical: boolean): PeriPlan[] {
  const blocks = [sessions.filter((s) => !s.pm), sessions.filter((s) => s.pm)].filter((b) => b.length);
  const out: PeriPlan[] = [];
  blocks.forEach((block, bi) => {
    const soon = (blocks.length > 1 && bi === 0) || nextCritical;
    const parts = block.map((s) => periFor(s, kg, refKg, gi, soon)).filter((p): p is PeriPlan => p != null);
    if (!parts.length) return;
    if (parts.length === 1) { out.push(parts[0]); return; }
    const min = block.reduce((t, s) => t + s.min, 0);
    const sum = (f: (p: PeriPlan) => number) => parts.reduce((t, p) => t + f(p), 0);
    let intraC = sum((p) => p.intra.carb);
    const cap = gi.maxGh ?? (gi.problems ? 30 : ABSORB_GLUCOSE_GH);
    const reduced = [...new Set(parts.flatMap((p) => p.reduced))];
    let extra = 0;
    if (intraC > Math.floor((cap * min) / 60)) { extra = intraC - Math.floor((cap * min) / 60); intraC -= extra; }
    const preC = sum((p) => p.pre.carb), postC = sum((p) => p.post.carb) + extra;
    const first = parts[0];
    out.push({
      sessionId: parts.map((p) => p.sessionId).join('+'), name: parts.map((p) => p.name).join(' + '), cat: first.cat, row: first.row,
      bookCarb: sum((p) => p.bookCarb), bookProtein: sum((p) => p.bookProtein),
      carb: preC + intraC + postC, protein: sum((p) => p.protein),
      pre: { ...first.pre, carb: preC, protein: sum((p) => p.pre.protein) },
      intra: { ...first.intra, carb: intraC, protein: sum((p) => p.intra.protein), perHour: Math.round((intraC / min) * 60), note: intraC > 0 ? first.intra.note || parts.find((p) => p.intra.carb > 0)?.intra.note || '' : 'Fără nimic în timpul sesiunii.' },
      post: { ...first.post, carb: postC, protein: sum((p) => p.post.protein) },
      reduced, traces: parts.flatMap((p) => p.traces),
    });
  });
  return out;
}
