/* Fuel physiology for the hybrid system (2026-12-09, the user's brief built on Alex Viada's method): the kind of
   training day, liver and muscle glycogen, how long a meal stays in the stomach, the kidneys' hourly limit, the
   intra-workout drink and the non-protein supplements. Every number here is an estimate for guidance, not a
   measurement. Nothing in this file changes the day's targets, and nothing in it touches protein. */
import type { Phase } from './calc.ts';
import { weightKey, type Session } from './training.ts';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round5 = (v: number) => Math.round(v / 5) * 5;

// ---- The kind of day ----------------------------------------------------------------
/** HILC: strength, power, fighting. LIHC: endurance. HYBRID: both in a meaningful dose. REST: neither. */
export type DayKind = 'HILC' | 'LIHC' | 'HYBRID' | 'REST';
export const DAY_KIND_LABEL: Record<DayKind, string> = { HILC: 'Forță și intensitate', LIHC: 'Anduranță', HYBRID: 'Zi hibridă', REST: 'Repaus' };

type SessionLike = Pick<Session, 'kind' | 'min' | 'name'> & { focus?: string; id?: string };
const ENDURANCE = new Set(['run', 'thr', 'long', 'row']);
const STRENGTH = new Set(['workout', 'amrap', 'legs', 'boxHard', 'boxTech', 'footwork', 'race', 'coach']);

export function dayKind(sessions: SessionLike[]): DayKind {
  let strength = 0, endurance = 0;
  for (const s of sessions) {
    const k = weightKey(s);
    if (!k || s.min <= 0) continue;
    if (ENDURANCE.has(k)) endurance += s.min;
    else if (STRENGTH.has(k)) strength += s.min;
  }
  if (strength < 10 && endurance < 20) return 'REST';
  if (strength >= 20 && endurance >= 20) return 'HYBRID';
  return strength >= endurance ? 'HILC' : 'LIHC';
}

/** Running, jumping, sprinting on foot: the bone takes the load (a bike or a rower does not count). */
export const isImpact = (sessions: SessionLike[]) => sessions.some((s) => /agility|plyo|jump|bound|\brun\b|sprint/i.test(s.name) && !/bike|airbike|row\b|ride/i.test(s.name));
/** Work above VT2: threshold intervals, sparring, sprints, EMOM-type circuits. */
export const isAnaerobic = (sessions: SessionLike[]) => sessions.some((s) => { const k = weightKey(s); return k === 'thr' || k === 'boxHard' || /sprint|sparring|threshold|interval|norwegian/i.test(s.name); });

// ---- Meals as the body sees them ----------------------------------------------------------
/** One meal: when it was eaten (minutes on the day's clock), its carbohydrate, the fructose in it when known, fat and fibre. */
export interface MealIn { at: number; c: number; fru: number | null; f: number; fiber: number }

/** Glucose-type carbohydrate (starch, glucose, the glucose half of sucrose and lactose) against fructose. */
export function sugarSplit(meals: Pick<MealIn, 'c' | 'fru'>[]) {
  const c = meals.reduce((a, m) => a + m.c, 0);
  const known = meals.filter((m) => m.fru != null);
  const fru = known.reduce((a, m) => a + (m.fru ?? 0), 0);
  const cKnown = known.reduce((a, m) => a + m.c, 0);
  return { c, fru, glu: Math.max(0, c - fru), coverage: c > 0 ? cKnown / c : 1 };
}

/** Hours a meal spends in the stomach: 30 minutes for a light one, up to 4 hours; fat slows it the most, then fibre. */
export const clearanceH = (fat: number, fiber: number) => clamp(0.5 + fat / 10 + fiber / 20, 0.5, 4);
export const FAT_RISK_G = 20;
export const GI_WINDOW_MIN = 180;

export interface Gastric {
  /** The fattest meal still being emptied, and when it is done. */
  busy: { at: number; f: number; endsAt: number } | null;
  leftMin: number;
  /** A meal over FAT_RISK_G within GI_WINDOW_MIN before training. */
  risk: { at: number; f: number; beforeMin: number } | null;
}

export function gastric(meals: MealIn[], nowMin: number, trainAt: number | null): Gastric {
  const live = meals.filter((m) => m.at <= nowMin && m.f >= 10).map((m) => ({ at: m.at, f: m.f, endsAt: m.at + clearanceH(m.f, m.fiber) * 60 }))
    .filter((m) => m.endsAt > nowMin).sort((a, b) => b.endsAt - a.endsAt);
  const busy = live[0] ?? null;
  const near = trainAt == null ? [] : meals.filter((m) => m.f > FAT_RISK_G && trainAt - m.at >= 0 && trainAt - m.at <= GI_WINDOW_MIN && trainAt > nowMin);
  const r = near.sort((a, b) => b.f - a.f)[0];
  return { busy, leftMin: busy ? Math.round(busy.endsAt - nowMin) : 0, risk: r && trainAt != null ? { at: r.at, f: r.f, beforeMin: trainAt - r.at } : null };
}

// ---- Glycogen ---------------------------------------------------------------------------------
/** The liver holds about 100–120 g; the middle is used. */
export const LIVER_CAP = 110;
/** What the liver gives the blood at rest, mostly to the brain: about 4 g an hour. */
const LIVER_DRAIN_H = 4;
/** After a night's fast the liver is roughly half full. */
const LIVER_MORNING = 55;
/** Gluconeogenesis keeps the liver from emptying completely, even after a long fast and a hard session. */
const LIVER_FLOOR = 20;

export interface Training { start: number; min: number; intensity: number }

/**
 * The liver over the day, in 15-minute steps. Each meal's carbohydrate arrives over the time it takes to leave the
 * stomach; the liver keeps most of the fructose (it is handled there) and about a quarter of the glucose, the rest
 * goes to the muscles and to energy. Training drains it faster, more so the harder it is.
 */
export function liverAt(meals: MealIn[], nowMin: number, wakeMin: number, train: Training | null): number {
  let g = LIVER_MORNING;
  for (let t = wakeMin; t < nowMin; t += 15) {
    const step = Math.min(15, nowMin - t);
    g -= (LIVER_DRAIN_H * step) / 60;
    if (train && t >= train.start && t < train.start + train.min) g -= 0.35 * train.intensity * step;
    for (const m of meals) {
      const dur = clearanceH(m.f, m.fiber) * 60;
      const lo = Math.max(t, m.at), hi = Math.min(t + step, m.at + dur);
      if (hi <= lo) continue;
      const fru = m.fru ?? 0;
      g += ((fru * 0.7 + Math.max(0, m.c - fru) * 0.25) * (hi - lo)) / dur;
    }
    g = clamp(g, LIVER_FLOOR, LIVER_CAP);
  }
  return Math.round(g);
}

/**
 * How full the muscles are, 0–100: mostly yesterday's glucose-type carbohydrate against yesterday's target, then
 * today's so far against what the day should have given by now, minus what training already used.
 * `yesterday` null = not logged, read as an ordinary day (85 %).
 */
export function muscleReady(x: { yesterday: number | null; todayGlu: number; todayDue: number; usedLoad: number }): number {
  const y = x.yesterday == null ? 0.85 : clamp(x.yesterday, 0, 1.1);
  const t = x.todayDue > 0 ? clamp(x.todayGlu / x.todayDue, 0, 1.1) : 1;
  return Math.round(clamp(0.6 * y + 0.4 * t - Math.min(0.45, x.usedLoad / 160), 0, 1) * 100);
}

/** Where the day's carbohydrate should sit around training, by the kind of day. Shares of what the plan already gives. */
export function carbAdvice(kind: DayKind, intraMin: number): { pre: string; intra: string; post: string } {
  return {
    pre: kind === 'REST' ? 'Fără fereastră de antrenament: carbohidrații se împart normal pe mese.' : '1–3 ore înainte: carbohidrați ușor de digerat (orez, cartofi, pâine albă, banane), ca ficatul și mușchii să pornească plini.',
    intra: intraMin >= 60 ? 'Peste 60 de minute solicitante: glucoză simplă în timpul efortului (dextrină sau glucoză), ca să nu golești rezervele și să nu urce pulsul prin derivă.' : 'Sub 60 de minute solicitante: în timpul efortului ajunge apa.',
    post: kind === 'HILC' ? 'După: glucoză și amidon, ca să refaci glicogenul din mușchii lucrați.' : kind === 'LIHC' || kind === 'HYBRID' ? 'După: glucoză și amidon pentru mușchi; puțină fructoză (fructe) ajută la refacerea ficatului după efortul lung.' : 'Fără grabă: contează totalul zilei.',
  };
}

// ---- Kidneys and the intra-workout drink ---------------------------------------------------------
/** The kidneys clear at most about 1 litre an hour; past it, plain water dilutes the blood's sodium. */
export const KIDNEY_ML_H = 1000;
export const KIDNEY_NEAR_ML = 850;

export interface DrinkLike { time: string; ml: number; iso?: boolean }
const toMin = (t: string) => { const [h = 0, m = 0] = t.split(':').map(Number); return h * 60 + m; };

/** Plain water drunk in the last 60 minutes. Drinks with sodium or glucose are absorbed differently and do not count. */
export function kidneyHour(drinks: DrinkLike[], nowMin: number): { ml: number; level: 'ok' | 'near' | 'over' } {
  const ml = drinks.filter((d) => !d.iso && nowMin - toMin(d.time) >= 0 && nowMin - toMin(d.time) < 60).reduce((a, d) => a + d.ml, 0);
  return { ml, level: ml > KIDNEY_ML_H ? 'over' : ml >= KIDNEY_NEAR_ML ? 'near' : 'ok' };
}

export interface Mix { minutes: number; mlH: number; naL: number; gluH: number; water: number; na: number; glu: number; salt: number; pct: number; note: string }

/**
 * Water, sodium and glucose for a session. Fluid replaces about 80 % of the sweat when the rate is known, else it
 * follows the heat; never above the kidneys' litre an hour. Sodium 500–1000 mg per litre. Glucose from the first
 * hour: 30, 45, then 60 g an hour; the drink stays at or under 6 % so it leaves the stomach fast.
 */
export function intraMix(x: { minutes: number; tempC: number; sweatLh: number | null; kg: number }): Mix {
  const h = x.minutes / 60;
  let lH = x.sweatLh != null ? x.sweatLh * 0.8 : 0.4 + 0.02 * Math.max(0, x.tempC - 15) + (x.kg >= 100 ? 0.1 : 0);
  lH = clamp(lH, 0.4, KIDNEY_ML_H / 1000);
  let naL = 500 + (x.tempC >= 25 ? 150 : 0) + ((x.sweatLh ?? 0) >= 1.2 ? 150 : 0) + (x.minutes >= 120 ? 100 : 0);
  naL = clamp(naL, 500, 1000);
  const gluH = x.minutes < 60 ? 0 : x.minutes < 90 ? 30 : x.minutes <= 150 ? 45 : 60;
  // over 6 % the drink empties slowly: more water when the kidneys allow it, else less glucose
  if (gluH / lH > 60) lH = Math.min(KIDNEY_ML_H / 1000, gluH / 60);
  const glucoseH = Math.min(gluH, lH * 60);
  const water = round5(lH * 1000 * h);
  const na = round5(naL * lH * h);
  const glu = Math.round(glucoseH * h);
  const pct = lH > 0 ? Math.round((glucoseH / (lH * 1000)) * 1000) / 10 : 0;
  const note = x.minutes < 60
    ? 'Sub o oră: apă cu sodiu, glucoza nu e necesară.'
    : `Începe după primele 10–15 minute, câteva înghițituri la 10–15 minute. Băutura are ${String(pct).replace('.', ',')} % glucoză, sub pragul de 6 % la care stomacul se golește încet.`;
  return { minutes: x.minutes, mlH: Math.round(lH * 1000), naL, gluH: Math.round(glucoseH), water, na, glu, salt: Math.round((na / 393) * 10) / 10, pct, note };
}

// ---- Saved settings ------------------------------------------------------------------------------
/** What the user ticks and sets for this module. `epaDhaMg`: EPA + DHA in the omega-3 product they take, per day. */
export interface Physio { checks: Record<string, string[]>; epaDhaMg: number; bicarb: boolean; tempC: number; mixMin: number }
export const freshPhysio = (): Physio => ({ checks: {}, epaDhaMg: 0, bicarb: false, tempC: 20, mixMin: 0 });

// ---- Non-protein supplements ----------------------------------------------------------------------
export type CalStatus = 'deficit' | 'maintenance' | 'surplus';
export const statusOf = (phase: Phase): CalStatus => (phase === 'cut' ? 'deficit' : 'maintenance');
export const STATUS_LABEL: Record<CalStatus, string> = { deficit: 'Deficit caloric', maintenance: 'Menținere', surplus: 'Surplus' };

export const OMEGA3_MG: [number, number] = [1000, 2000];

export interface ProtoItem {
  id: 'omega3' | 'sodium' | 'bone' | 'bicarb';
  title: string;
  /** What today asks for, in words. */
  target: string;
  /** What today has so far, in words; empty when it is not counted. */
  now: string;
  ok: boolean;
  priority: 'high' | 'normal' | 'optional';
  badge?: string;
  how: string;
  why: string;
}

/** The day's non-protein protocol, by calorie status and kind of day (the `supplement_protocols` of the brief). */
export function protocol(x: {
  status: CalStatus; kind: DayKind; impact: boolean; anaerobic: boolean; intraMin: number; kg: number;
  epaDhaMg: number; ca: number | null; p: number | null; caRef: number; pRef: number; mix: Mix | null; bicarbOn: boolean;
}): ProtoItem[] {
  const bone = x.status === 'deficit' || x.impact;
  const caOk = x.ca != null && x.ca >= x.caRef * 0.9, pOk = x.p != null && x.p >= x.pRef * 0.9;
  const fmtMg = (v: number | null) => (v == null ? 'fără date' : `${Math.round(v).toLocaleString('ro-RO')} mg`);
  const out: ProtoItem[] = [
    {
      id: 'omega3', title: 'Omega-3 (EPA + DHA)', target: `${OMEGA3_MG[0].toLocaleString('ro-RO')}–${OMEGA3_MG[1].toLocaleString('ro-RO')} mg EPA + DHA`,
      now: `${Math.round(x.epaDhaMg).toLocaleString('ro-RO')} mg`, ok: x.epaDhaMg >= OMEGA3_MG[0], priority: x.status === 'deficit' || x.kind !== 'REST' ? 'high' : 'normal',
      how: 'Cu o masă care are grăsimi. Pe etichetă contează suma EPA + DHA, nu „ulei de pește” total: 1 g de ulei are de obicei 300–600 mg.',
      why: 'Uleiul din plante (ALA, in, chia) se transformă foarte puțin în EPA și DHA. Acestea intră în membranele celulelor și țin sub control inflamația din corp, care după antrenamente dese contribuie la oboseala centrală.',
    },
    {
      id: 'sodium', title: 'Sodiu și electroliți', target: x.mix && x.intraMin >= 45 ? `${x.mix.naL} mg pe litru, ${x.mix.na} mg la antrenament` : 'La mese, fără supliment azi',
      now: '', ok: true, priority: x.intraMin >= 60 || x.kind === 'LIHC' || x.kind === 'HYBRID' ? 'high' : 'normal',
      how: x.mix && x.intraMin >= 45 ? `În băutura de antrenament: ${x.mix.naL} mg sodiu pe litru (≈ ${String(Math.round((x.mix.naL / 393) * 10) / 10).replace('.', ',')} g sare pe litru).` : 'Sarea din mâncare ajunge într-o zi fără transpirație mare.',
      why: 'Sodiul ține apa în vase și ajută intestinul să absoarbă apa și glucoza împreună. Volumul de sânge rămâne sus, iar inima nu trebuie să bată mai repede ca să compenseze.',
    },
    {
      id: 'bone', title: 'Calciu și fosfor', target: `${x.caRef.toLocaleString('ro-RO')} mg calciu · ${x.pRef} mg fosfor`, now: `Ca ${fmtMg(x.ca)} · P ${fmtMg(x.p)}`,
      ok: caOk && pOk, priority: bone ? 'high' : 'normal', badge: bone ? 'Bone Shield activ' : undefined,
      how: 'Din lactate, sardine cu os, tofu cu calciu; un supliment de calciu doar dacă mâncarea nu ajunge, maximum 500 mg o dată.',
      why: `${x.status === 'deficit' ? 'În deficit caloric corpul ia mai ușor calciu din oase. ' : ''}${x.impact ? 'Azi oasele primesc impact (alergare, sărituri, sprinturi). ' : ''}Când calciul din mâncare lipsește, osteoclastele îl scot din os, iar osul rămâne mai expus la fisuri de stres.`,
    },
  ];
  if (x.anaerobic) {
    const lo = Math.round(x.kg * 0.2), hi = Math.round(x.kg * 0.3), trial = Math.round(x.kg * 0.1);
    out.push({
      id: 'bicarb', title: 'Bicarbonat de sodiu (opțional)', target: x.bicarbOn ? `Probă: ${trial} g, 60–180 min înainte` : 'Oprit', now: '', ok: true, priority: 'optional',
      how: `Studiile folosesc 0,2–0,3 g/kg (${lo}–${hi} g la greutatea ta), împărțit în prize mici, cu apă și o masă cu carbohidrați. Începi cu 0,1 g/kg (${trial} g) la un antrenament obișnuit, niciodată prima dată într-o zi importantă. Aduce mult sodiu (≈ 0,27 g la fiecare gram): cu tensiune mare, boală de rinichi sau de inimă, doar cu acordul medicului.`,
      why: 'Peste VT2 mușchii produc ioni de hidrogen mai repede decât îi pot neutraliza. Bicarbonatul din sânge îi preia (devin CO₂ și apă, iar CO₂ se elimină prin respirație), așa că poți ține mai mult efortul intens. Efectul cel mai des: disconfort digestiv.',
    });
  }
  return out;
}
