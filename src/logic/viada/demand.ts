/* TrainingDemandAnalyzer (2026-12-11). Reads the week (HYBRID Sistemul 2) with the athlete's own notes on each
   session and classifies it with the book's stressors (pp. 95–101: LIHC, HILC, energetic and fluid, psychological),
   the day classes the carb cycling needs, and the Table 7.1 category of each session (p. 305).
   Energy per session comes from METs (Compendium 2024), an outside source: the book warns that heart rate does not
   measure strength work (p. 92), so nothing here uses heart rate or duration alone. */
import type { Session } from '../training.ts';
import { isImportance, isIntensity, num, suggestImportance, suggestIntensity, type Answers, type Importance, type Intensity } from './profile.ts';

export type Discipline = 'strength' | 'run' | 'erg' | 'combat' | 'sprint' | 'mobility';
export const DISCIPLINE_LABEL: Record<Discipline, string> = { strength: 'Forță', run: 'Alergare', erg: 'Ergometru (vâslit, bicicletă, ski)', combat: 'Contact / box', sprint: 'Sprint, agilitate, pliometrie', mobility: 'Mobilitate, core' };

/** The disciplines a GI trial can be logged for. */
export const FUEL_DISCIPLINES: Discipline[] = ['run', 'erg', 'combat', 'strength', 'sprint'];
export const isDiscipline = (v: unknown): v is Discipline => typeof v === 'string' && (Object.keys(DISCIPLINE_LABEL)).includes(v);

export type Stressor = 'LIHC' | 'HILC' | 'MIXED' | 'LIGHT';
/** Table 7.1 rows (p. 305). */
export type PeriCategory = 'S_LIGHT' | 'S_HIGH' | 'E_LOW_SHORT' | 'E_MID' | 'E_LONG' | 'E_PEAK' | 'NONE';

export type DayClass = 'rest' | 'recovery' | 'strength' | 'li_endurance' | 'hi_endurance' | 'double' | 'long_endurance' | 'competition';
export const DAY_CLASS_LABEL: Record<DayClass, string> = {
  rest: 'Odihnă', recovery: 'Recuperare', strength: 'Forță', li_endurance: 'Anduranță ușoară', hi_endurance: 'Anduranță intensă',
  double: 'Două sesiuni', long_endurance: 'Anduranță lungă', competition: 'Concurs',
};

export interface SessionDemand {
  id: string; name: string; min: number; day: number;
  discipline: Discipline; intensity: Intensity; importance: Importance; rpe: number | null;
  /** True when intensity and importance are still the app's suggestion, not the athlete's answer. */
  suggested: boolean;
  stressor: Stressor;
  energetic: boolean;
  psychological: boolean;
  /** Net kcal above resting (MET − 1), so the daily total does not count the resting part twice. */
  kcal: number;
  peri: PeriCategory;
  /** Second session of a double day (a "(PM)" session in Sistemul 2). */
  pm: boolean;
}

export interface DayDemand { day: number; cls: DayClass; sessions: SessionDemand[]; kcal: number; minutes: number; critical: boolean; why: string }

export interface DemandMap {
  days: DayDemand[];
  weeklyMinutes: number;
  weeklyKcal: number;
  sessionsPerWeek: number;
  doubleDays: number[];
  criticalSessions: string[];
  highEnergy: string[];
  localFatigue: string[];
  needsFueling: string[];
  needsFluid: string[];
  /** Double days whose gap between sessions is under the book's minimum (p. 214). */
  shortGaps: { day: number; gapH: number; needH: number }[];
}

export function disciplineOf(s: Pick<Session, 'name' | 'kind'>): Discipline {
  const n = s.name.toLowerCase();
  if (s.kind === 'rounds' && /agility|deceleration/.test(n)) return 'sprint';
  if (s.kind === 'rounds') return 'combat';
  if (/sprint|plyo|agility|zone 6/.test(n)) return 'sprint';
  if (s.kind === 'routine' || /mobility|stretch|core|sit-up|breath/.test(n)) return 'mobility';
  if (s.kind === 'run') return /bike|row|ski|erg/.test(n) ? 'erg' : 'run';
  if (s.kind === 'row') return 'erg';
  return 'strength';
}

/** METs by discipline and intensity (Compendium 2024: resistance training 3.5–6, running 7–11, rowing 4.8–12,
 *  boxing bag 5.5 / sparring 7.8, stretching 2.3). Easy running is taken as jogging. */
const MET: Record<Discipline, Record<Intensity, number>> = {
  strength: { easy: 3.5, moderate: 5, hard: 6, max: 6 },
  run: { easy: 7, moderate: 9, hard: 10.5, max: 11.5 },
  erg: { easy: 4.8, moderate: 7, hard: 9, max: 12 },
  combat: { easy: 5.5, moderate: 7, hard: 7.8, max: 9 },
  sprint: { easy: 5, moderate: 7, hard: 8, max: 9 },
  mobility: { easy: 2.3, moderate: 3, hard: 3.8, max: 3.8 },
};
/** Share of the session's minutes really worked: rest between sets and rounds is not exercise at the session MET. */
const WORK_SHARE: Record<Discipline, number> = { strength: 0.7, run: 1, erg: 0.9, combat: 0.85, sprint: 0.6, mobility: 1 };

export function sessionKcal(d: Discipline, i: Intensity, min: number, kg: number): number {
  return Math.round((MET[d][i] - 1) * kg * (min / 60) * WORK_SHARE[d]);
}

export function stressorOf(d: Discipline, i: Intensity): Stressor {
  if (d === 'mobility') return 'LIGHT';
  if (d === 'strength' || d === 'sprint') return 'HILC';
  if (d === 'combat') return i === 'easy' ? 'LIHC' : 'MIXED';
  return i === 'easy' || i === 'moderate' ? 'LIHC' : 'MIXED';
}

/** Table 7.1 row. Strength: "high" = limited rest, supersets, carries or other high-fatigue work. Combat is read as
 *  endurance work (a derived reading: the book's table has no combat row). */
export function periCategory(d: Discipline, i: Intensity, min: number, competition: boolean): PeriCategory {
  if (d === 'mobility') return 'NONE';
  if (competition) return 'E_PEAK';
  if (d === 'strength' || d === 'sprint') return i === 'hard' || i === 'max' ? 'S_HIGH' : 'S_LIGHT';
  if (min >= 120) return 'E_LONG';
  const low = i === 'easy';
  if (low && min < 60) return 'E_LOW_SHORT';
  return 'E_MID';
}

const isPm = (s: Session) => /\(pm\)/i.test(s.name);

export function analyzeWeek(week: Session[][], a: Answers, kg: number, competitionDays: number[] = []): DemandMap {
  const days: DayDemand[] = week.map((list, day) => {
    const sessions = list.filter((s) => s.min > 0).map((s): SessionDemand => {
      const intRaw = a[`ses.${s.id}.int`], impRaw = a[`ses.${s.id}.imp`];
      const intensity = isIntensity(intRaw) ? intRaw : suggestIntensity(s);
      const importance = isImportance(impRaw) ? impRaw : suggestImportance(s);
      const discipline = disciplineOf(s);
      const stressor = stressorOf(discipline, intensity);
      const comp = competitionDays.includes(day);
      const kcal = sessionKcal(discipline, intensity, s.min, kg);
      return {
        id: s.id, name: s.name, min: s.min, day, discipline, intensity, importance, rpe: num(a, `ses.${s.id}.rpe`) ?? null,
        suggested: !isIntensity(intRaw) || !isImportance(impRaw), stressor,
        energetic: (stressor === 'LIHC' || stressor === 'MIXED') && s.min >= 45 || kcal >= 600,
        psychological: importance === 'essential' && (intensity === 'max' || /sparring|test/i.test(s.name)),
        kcal, peri: periCategory(discipline, intensity, s.min, comp), pm: isPm(s),
      };
    });
    const cls = classifyDay(sessions, competitionDays.includes(day));
    const kcal = sessions.reduce((t, s) => t + s.kcal, 0);
    return { day, cls: cls.cls, why: cls.why, sessions, kcal, minutes: sessions.reduce((t, s) => t + s.min, 0), critical: sessions.some((s) => s.importance === 'essential' && s.discipline !== 'mobility') };
  });
  const all = days.flatMap((d) => d.sessions);
  const gapH = num(a, 'doubleGapH');
  const shortGaps = gapH == null ? [] : days.filter((d) => d.cls === 'double').flatMap((d) => {
    const first = d.sessions.find((s) => !s.pm) ?? d.sessions[0];
    if (!first) return [];
    // p. 214: after a threshold run 6–8 h and a full meal; after an easy session under an hour 4–6 h
    const needH = first.intensity === 'hard' || first.intensity === 'max' ? 6 : first.min < 60 ? 4 : 6;
    return gapH < needH ? [{ day: d.day, gapH, needH }] : [];
  });
  return {
    days,
    weeklyMinutes: all.reduce((t, s) => t + s.min, 0),
    weeklyKcal: all.reduce((t, s) => t + s.kcal, 0),
    sessionsPerWeek: all.filter((s) => s.discipline !== 'mobility' && !(s.min < 15 && s.intensity === 'easy')).length,
    doubleDays: days.filter((d) => d.cls === 'double').map((d) => d.day),
    criticalSessions: all.filter((s) => s.importance === 'essential' && s.discipline !== 'mobility').map((s) => s.id),
    highEnergy: all.filter((s) => s.energetic).map((s) => s.id),
    localFatigue: all.filter((s) => s.stressor === 'HILC' && (s.intensity === 'hard' || s.intensity === 'max')).map((s) => s.id),
    needsFueling: all.filter((s) => s.peri !== 'NONE' && (s.min >= 60 || s.peri === 'S_HIGH' || s.peri === 'E_MID' || s.peri === 'E_LONG' || s.peri === 'E_PEAK')).map((s) => s.id),
    needsFluid: all.filter((s) => s.min >= 45 && s.discipline !== 'mobility').map((s) => s.id),
    shortGaps,
  };
}

const sig = (s: SessionDemand) => s.discipline !== 'mobility' && s.min >= 20;

export function classifyDay(sessions: SessionDemand[], competition: boolean): { cls: DayClass; why: string } {
  if (competition) return { cls: 'competition', why: 'Zi de concurs.' };
  const real = sessions.filter((s) => s.discipline !== 'mobility');
  if (!sessions.length) return { cls: 'rest', why: 'Fără antrenament.' };
  if (!real.length || real.every((s) => s.intensity === 'easy' && s.min <= 20)) return { cls: 'recovery', why: 'Doar mobilitate sau mișcare ușoară.' };
  const endurance = real.filter((s) => s.discipline === 'run' || s.discipline === 'erg' || s.discipline === 'combat');
  if (endurance.some((s) => s.min >= 120)) return { cls: 'long_endurance', why: 'O sesiune de anduranță de două ore sau mai mult.' };
  const pm = real.some((s) => s.pm);
  if (pm && real.filter(sig).length >= 2) return { cls: 'double', why: 'Două sesiuni separate în aceeași zi.' };
  const hard = (s: SessionDemand) => s.intensity === 'hard' || s.intensity === 'max';
  if (endurance.some(hard) && endurance.reduce((t, s) => t + s.min, 0) >= 30) return { cls: 'hi_endurance', why: 'Anduranță intensă (prag, intervale, sparring).' };
  const strength = real.filter((s) => s.discipline === 'strength' || s.discipline === 'sprint');
  if (strength.reduce((t, s) => t + s.min, 0) >= 30 && strength.reduce((t, s) => t + s.min, 0) >= endurance.reduce((t, s) => t + s.min, 0)) return { cls: 'strength', why: 'Ziua e dominată de forță / putere.' };
  if (endurance.length) return { cls: 'li_endurance', why: 'Anduranță ușoară sau moderată.' };
  return { cls: 'strength', why: 'Ziua e dominată de forță / putere.' };
}
