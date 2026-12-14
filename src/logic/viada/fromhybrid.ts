/* What NUTRIX takes from HYBRID's feed into the Viada engine (2026-12-14). The athlete's own answers always win:
   HYBRID only fills what is empty. A test or selection set in HYBRID becomes the event (its day is a competition day,
   Table 7.1 peak row and the pre-event fluids, pp. 301 and 305–306); HYBRID's heat acclimatization marks the
   training as hot, which switches the hydration to the heat volumes and puts refilling first for a heavy athlete
   (p. 296). Watts per kilo are shown apart from watts (pp. 296–297). */
import type { HybridFeed } from '../hybridfeed.ts';
import type { Answers } from './profile.ts';

const EVENT_TYPE = { selection: 'tactical', endurance: 'marathon', other: 'other' } as const;

export interface HybridLink { answers: Answers; from: string[] }

export function withHybrid(answers: Answers, feed: HybridFeed | null, today: string): HybridLink {
  if (!feed) return { answers, from: [] };
  const out: Answers = { ...answers }; const from: string[] = [];
  const ev = feed.event;
  const own = typeof answers['eventDate'] === 'string' && answers['eventDate'] !== '';
  if (ev && ev.date >= today && !own) {
    out['eventMode'] = 'event'; out['eventDate'] = ev.date; out['eventType'] = EVENT_TYPE[ev.type];
    from.push(`Evenimentul din HYBRID: ${ev.name}, ${ev.date}`);
  }
  if (feed.heat?.active && answers['hotTraining'] !== true) {
    out['hotTraining'] = true;
    from.push(`Căldura din HYBRID: ziua ${feed.heat.day} de aclimatizare`);
  }
  return { answers: out, from };
}

const pace = (kmh: number) => { const sec = Math.round(3600 / kmh); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
/** The running threshold pace now and, with the same aerobic power and less mass, at the goal weight (an estimate). */
export function paceAtGoal(feed: HybridFeed | null, kg: number | null, goalKg: number | null): { now: string; goal: string | null } | null {
  const v = feed?.run?.thrKmh; if (!v) return null;
  return { now: pace(v), goal: kg && goalKg && goalKg > 0 && goalKg < kg ? pace(v * (kg / goalKg)) : null };
}

export interface PowerRow { name: string; w: number; wkg: number; wkgGoal: number | null }
/** Watts and watts per kilo now and at the goal weight: the absolute number shows the work, the relative one the race. */
export function powerToWeight(feed: HybridFeed | null, kg: number | null, goalKg: number | null): PowerRow[] {
  if (!feed || !kg || kg <= 0) return [];
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return feed.ftp.map((f) => ({ name: f.name, w: f.w, wkg: r2(f.w / kg), wkgGoal: goalKg && goalKg > 0 ? r2(f.w / goalKg) : null }));
}
