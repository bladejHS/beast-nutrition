/* Adăugate frecvent (2026-12-01, the user: "când adaug un aliment să apară sus în top ca produse adăugate frecvent").
   Counted from the journal itself, so it already knows the past: every food the user added by hand in the last 90 days,
   by name. Planned meals (Entry.from) and MyFitnessPal imports ('mfp:') are left out: those were not picked by hand. */
import type { Food } from './foods.ts';
import type { Entry } from './store.ts';

export interface Frequent { food: Food; n: number; last: string }

export function frequentFoods(days: Record<string, Entry[][]>, foods: Food[], today: string, opts: { window?: number; min?: number; max?: number } = {}): Frequent[] {
  const { window = 90, min = 2, max = 8 } = opts;
  const from = new Date(`${today}T12:00:00`); from.setDate(from.getDate() - window);
  const since = from.toISOString().slice(0, 10);
  const count = new Map<string, { n: number; last: string }>();
  for (const [d, meals] of Object.entries(days)) {
    if (d < since || d > today) continue;
    for (const meal of meals ?? []) for (const e of meal ?? []) {
      if (!e || e.from || e.id?.startsWith('mfp:')) continue;
      const c = count.get(e.name) ?? { n: 0, last: '' };
      c.n++; if (d > c.last) c.last = d;
      count.set(e.name, c);
    }
  }
  const byName = new Map<string, Food>();
  for (const f of foods) if (!byName.has(f.name)) byName.set(f.name, f);
  const out: Frequent[] = [];
  for (const [name, c] of count) { const food = byName.get(name); if (food && c.n >= min) out.push({ food, ...c }); }
  return out.sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).slice(0, max);
}

/** The recent list after adding a food: newest first, and a food added often never falls out of it. */
export function remember(recent: Food[], f: Food, keep: Set<string> = new Set(), size = 60): Food[] {
  const rest = recent.filter((r) => r.id !== f.id);
  const out = [f, ...rest.slice(0, size - 1)];
  for (const r of rest.slice(size - 1)) if (keep.has(r.name)) out.push(r);
  return out;
}
