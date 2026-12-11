/* FoodIntelligenceEngine (2026-12-11). The food data itself is the app's USDA / Open Food Facts database (never
   invented); this adds what the book says about foods, a category for each food from its own macros, and
   substitutions that keep the nutrition as close as possible. */
export interface FoodLike { id: string; name: string; kcal: number; p: number; c: number; f: number; fiber: number }

export type FoodCategory = 'protein' | 'carb' | 'fat' | 'fruit' | 'veg' | 'dairy' | 'grain' | 'legume' | 'nut' | 'sport' | 'intra' | 'electrolyte';
export const FOOD_CATEGORY_LABEL: Record<FoodCategory, string> = { protein: 'Proteine', carb: 'Carbohidrați', fat: 'Grăsimi', fruit: 'Fructe', veg: 'Legume', dairy: 'Lactate', grain: 'Cereale', legume: 'Leguminoase', nut: 'Nuci și semințe', sport: 'Nutriție sportivă', intra: 'Pentru efort', electrolyte: 'Electroliți' };

/** Foods and ingredients the book names, with the page. */
export const BOOK_FOODS: { re: RegExp; note: string }[] = [
  { re: /\b(pește|peste|somon|ton|macrou|sardin|hering|fish|salmon|tuna|mackerel)/i, note: 'Sursă de omega-3 (p. 59).' },
  { re: /\b(nuc[ia]|migdal|alun|caju|fistic|nuts?|almond|walnut)/i, note: 'Sursă de acizi grași esențiali (p. 59).' },
  { re: /\b(ulei|oil)\b/i, note: 'Ulei vegetal: acizi grași esențiali (p. 59).' },
  { re: /\b(dextroz|glucoz|dextrose|glucose)/i, note: 'Carbohidrat ușor digerabil pentru efort (p. 304).' },
  { re: /\bmaltodex/i, note: 'Carbohidrat ușor digerabil pentru efort (p. 304).' },
  { re: /\b(ciclodex|cyclic dextrin|cluster dextrin)/i, note: 'Carbohidrat ușor digerabil pentru efort (p. 304).' },
  { re: /\b(gel energ|energy gel)/i, note: 'Carbohidrat ușor digerabil pentru efort (p. 304).' },
  { re: /\b(miere|honey)\b/i, note: 'În rețeta izotonică din bucătărie, 15 g/L (p. 304).' },
  { re: /\b(lămâi|lamai|lămâie|lamaie|lemon)/i, note: 'În rețeta izotonică din bucătărie, 3–4 la litru (p. 304).' },
  { re: /\b(whey|zer|protein[aă] din ou|egg white powder|proteină pudr)/i, note: 'Proteină ușor digerabilă pentru efort (p. 305).' },
  { re: /\b(sare|salt)\b/i, note: 'În rețetele izotonice, 2–3 g/L (p. 304).' },
];

export const bookNote = (name: string): string | null => BOOK_FOODS.find((b) => b.re.test(name))?.note ?? null;

export function categoryOf(f: FoodLike): FoodCategory {
  const n = f.name.toLowerCase();
  if (/electrolit|electrolyte|izoton|isoton/.test(n)) return 'electrolyte';
  if (/dextro|maltodex|ciclodex|cluster|gel energ|energy gel/.test(n)) return 'intra';
  if (/whey|protein bar|baton proteic|pudr[aă] proteic|shake/.test(n)) return 'sport';
  if (/lapte|iaurt|brânz|branz|cheese|milk|yogurt|skyr|kefir|cottage/.test(n)) return 'dairy';
  if (/fasole|linte|năut|naut|mazăre|bean|lentil|chickpea/.test(n)) return 'legume';
  if (/nuc|migdal|alun|caju|semin|seed|nut|almond/.test(n)) return 'nut';
  if (/orez|ovăz|ovaz|pâine|paine|paste|cartof|quinoa|rice|oat|bread|pasta|potato|cereal/.test(n)) return 'grain';
  if (/măr|mar\b|banan|portocal|fruct|apple|banana|berry|fructe/.test(n)) return 'fruit';
  if (/salat|broccoli|spanac|roșii|rosii|ardei|castrave|legum|vegetable|tomato|pepper/.test(n)) return 'veg';
  const pk = f.p * 4, ck = f.c * 4, fk = f.f * 9, total = pk + ck + fk || 1;
  if (pk / total >= 0.45) return 'protein';
  if (fk / total >= 0.55) return 'fat';
  return 'carb';
}

type Macro = 'p' | 'c' | 'f';
const dominant = (f: FoodLike): Macro => { const pk = f.p * 4, ck = f.c * 4, fk = f.f * 9; return pk >= ck && pk >= fk ? 'p' : ck >= fk ? 'c' : 'f'; };

export interface Swap { food: FoodLike; grams: number; diff: { kcal: number; p: number; c: number; f: number }; score: number }

/** Grams of `to` that give the same amount of the macro `from` is eaten for, and how far the rest moves. */
export function equivalent(from: FoodLike, grams: number, to: FoodLike): Swap | null {
  const m = dominant(from);
  const need = (from[m] * grams) / 100;
  if (!(to[m] > 0)) return null;
  const g = Math.round(((need / to[m]) * 100) / 5) * 5;
  if (g <= 0 || g > grams * 4) return null;
  const at = (x: FoodLike, gr: number) => ({ kcal: (x.kcal * gr) / 100, p: (x.p * gr) / 100, c: (x.c * gr) / 100, f: (x.f * gr) / 100 });
  const a = at(from, grams), b = at(to, g);
  const diff = { kcal: Math.round(b.kcal - a.kcal), p: Math.round(b.p - a.p), c: Math.round(b.c - a.c), f: Math.round(b.f - a.f) };
  const score = Math.abs(diff.kcal) / Math.max(50, a.kcal) + (Math.abs(diff.p) + Math.abs(diff.c)) / 40 + Math.abs(diff.f) / 15;
  return { food: to, grams: g, diff, score };
}

/** The closest substitutes from a list, same category first. */
export function substitutes(from: FoodLike, grams: number, pool: FoodLike[], limit = 6): Swap[] {
  const cat = categoryOf(from);
  return pool.filter((x) => x.id !== from.id).map((x) => { const s = equivalent(from, grams, x); return s ? { ...s, score: s.score + (categoryOf(x) === cat ? 0 : 1) } : null; })
    .filter((x): x is Swap => x != null).sort((a, b) => a.score - b.score).slice(0, limit);
}
