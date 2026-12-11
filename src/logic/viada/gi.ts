/* GITrackingEngine (2026-12-11). Every fueling trial in training is logged (food, amount, timing, discipline,
   duration, intensity, fluid, symptoms, a tolerance score), because the book's advice to larger athletes is exactly
   that: practise eating in training and record what is tolerated (pp. 292–293). The progression used to train the gut
   is outside evidence (Jeukendrup 2017). */
import { EXT, type Trace } from './kb.ts';
import type { Discipline } from './demand.ts';
import { num, str, type Answers } from './profile.ts';

export interface GiEntry {
  id: string; date: string; food: string; grams: number; carbsG: number | null;
  /** Minutes from the start of the session: negative = before. */
  timingMin: number;
  discipline: Discipline; durationMin: number; intensity: string; fluidMl: number;
  symptoms: string[];
  /** 1 = very bad, 5 = no problem at all. */
  score: number;
}

export const SYMPTOMS = ['balonare', 'greață', 'crampe', 'arsuri', 'diaree', 'eructații', 'senzație de plin'];

export interface GiProfile {
  /** True when the answers or the log show GI problems in exercise. */
  problems: boolean;
  /** Carbs per hour the athlete reached with a score ≥ 4, or the answer; null when unknown. */
  maxGh: number | null;
  tolerated: string[];
  avoid: string[];
  entries: number;
  avgScore: number | null;
  byDiscipline: Partial<Record<Discipline, { n: number; avg: number; bestGh: number | null }>>;
}

const words = (t: string | undefined) => (t ?? '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

export function giProfile(a: Answers, log: GiEntry[]): GiProfile {
  const byFood = new Map<string, number[]>();
  for (const e of log) { const k = e.food.trim().toLowerCase(); if (k) byFood.set(k, [...(byFood.get(k) ?? []), e.score]); }
  const avgOf = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
  const tolerated = new Set(words(str(a, 'giEasyFoods')));
  const avoid = new Set(words(str(a, 'giBadFoods')));
  for (const [food, scores] of byFood) { const m = avgOf(scores); if (m >= 4) tolerated.add(food); else if (m <= 2.5) avoid.add(food); }
  const byDiscipline: GiProfile['byDiscipline'] = {};
  for (const e of log) {
    const cur = byDiscipline[e.discipline] ?? { n: 0, avg: 0, bestGh: null };
    const gh = e.carbsG != null && e.durationMin > 0 && e.timingMin >= 0 ? (e.carbsG / e.durationMin) * 60 : null;
    byDiscipline[e.discipline] = { n: cur.n + 1, avg: (cur.avg * cur.n + e.score) / (cur.n + 1), bestGh: gh != null && e.score >= 4 ? Math.max(cur.bestGh ?? 0, Math.round(gh)) : cur.bestGh };
  }
  const recent = log.slice(-6);
  const logProblems = recent.length >= 2 && avgOf(recent.map((e) => e.score)) < 3;
  const answered = a['giDuring'] === 'often' || a['giNausea'] === 'often';
  const best = Object.values(byDiscipline).map((d) => d?.bestGh ?? 0).filter((x) => x > 0);
  const maxGh = best.length ? Math.max(...best) : num(a, 'giMaxGh') ?? null;
  return { problems: answered || logProblems, maxGh, tolerated: [...tolerated], avoid: [...avoid], entries: log.length, avgScore: log.length ? Math.round(avgOf(log.map((e) => e.score)) * 10) / 10 : null, byDiscipline };
}

/** Case E: the practice protocol for long sessions. Start where the athlete is comfortable, add 10 g/h after two
 *  sessions without symptoms, stop at the target. With problems, nothing is raised. */
export function practiceProtocol(gi: GiProfile, targetGh: number): { steps: string[]; next: number; trace: Trace } {
  const start = gi.maxGh ?? 30;
  const next = gi.problems ? start : Math.min(targetGh, start + 10);
  const steps = gi.problems
    ? ['Rămâi la cantitatea de acum sau mai puțin, doar cu alimente din lista „tolerate".', 'Notează fiecare încercare: aliment, grame, când, simptome.', 'Când două sesiuni la rând au scorul 4 sau 5, crește cu 10 g pe oră.']
    : [`Următoarea sesiune lungă: ${next} g carbohidrați pe oră, în porții la 15–20 de minute.`, 'Aceeași formă (băutură sau gel) cel puțin două sesiuni la rând.', 'Notează scorul de toleranță după fiecare sesiune.', `Crește cu 10 g pe oră după două sesiuni fără simptome, până la ${targetGh} g pe oră.`];
  return { steps, next, trace: { id: 'gi-practice', text: gi.problems ? 'Fără creșteri în timpul efortului până nu se găsesc alimentele tolerate.' : `Antrenament al stomacului: de la ${start} spre ${targetGh} g pe oră.`, data: [gi.maxGh != null ? `toleranța de acum: ${gi.maxGh} g/h` : 'toleranță necunoscută', `${gi.entries} încercări notate`], rule: 'creștere treptată, câte 10 g/h după două sesiuni fără simptome', provenance: 'EVIDENCE_EXTENSION', source: EXT.gut, kb: ['sustained-larger', 'peri-adherence'] } };
}
