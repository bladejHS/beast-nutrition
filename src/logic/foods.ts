/* The foods shipped with the app: USDA FoodData Central, the German food tables (BLS), Romanian dishes worked out from
   home recipes and the menus of restaurants in Romania. Products with a barcode are in packs.ts. */

export interface Food {
  id: string;
  name: string;
  en?: string;
  cat: string;
  /** Per 100 g. */
  kcal: number; p: number; c: number; f: number; fiber: number; sugar: number; sat: number; sodium: number;
  portions: [string, number][];
  /** Per 100 g, in MICRO_KEYS order; null = no data, never zero. */
  micro?: (number | null)[];
  /** `bls`: the German food tables; `home`: worked out from a home recipe; `spd`: a restaurant's declaration. */
  source: 'usda' | 'fdc' | 'off' | 'mine' | 'spd' | 'bls' | 'home';
  /** The label does not state fiber, so its 0 is not a real zero. */
  noFiber?: boolean;
  /** Allergens printed by the producer. */
  allergens?: string;
  /** The barcode. On a product the user saved by hand, the next scan finds it. */
  code?: string;
  /** What is known about a product's values (CHECK in packs.ts). */
  fl?: number;
  /** On the user's own foods: what the meal plan may swap it in for, whether it belongs in sweet meals, and the pack it
   *  is sold in (grams), for the shopping list. */
  role?: FoodRole;
  sweet?: boolean;
  pack?: number;
}

export type FoodRole = 'protein' | 'carb' | 'fat' | 'veg';

type Row = [number, string, number, number, number, number, number, number, number, number, number, [string, number][], (number | null)[]];
interface Raw { cats: string[]; ro: [number, string][]; foods: Row[] }
const isRaw = (x: unknown): x is Raw => isRecord(x) && Array.isArray(x['cats']) && Array.isArray(x['ro']) && Array.isArray(x['foods']);

/** Romanian word to the English word it means, so Romanian search reaches the foods and brands named only in English. */
export const TERMS: Record<string, string> = {
  pui: 'chicken', curcan: 'turkey', vita: 'beef', vitel: 'veal', porc: 'pork', miel: 'lamb', rata: 'duck', peste: 'fish',
  somon: 'salmon', ton: 'tuna', cod: 'cod', pastrav: 'trout', creveti: 'shrimp', ou: 'egg', oua: 'egg', lapte: 'milk',
  iaurt: 'yogurt', branza: 'cheese', cascaval: 'cheese', unt: 'butter', smantana: 'cream', ovaz: 'oats', orez: 'rice',
  paste: 'pasta', paine: 'bread', cartof: 'potato', cartofi: 'potatoes', fasole: 'beans', naut: 'chickpeas', linte: 'lentils',
  mazare: 'peas', rosii: 'tomatoes', rosie: 'tomato', castravete: 'cucumber', castraveti: 'cucumber', ardei: 'peppers',
  ceapa: 'onions', usturoi: 'garlic', morcov: 'carrots', morcovi: 'carrots', varza: 'cabbage', spanac: 'spinach',
  salata: 'lettuce', ciuperci: 'mushrooms', dovlecel: 'zucchini', dovlecei: 'zucchini', dovleac: 'pumpkin', vinete: 'eggplant',
  conopida: 'cauliflower', porumb: 'corn', mar: 'apples', mere: 'apples', banana: 'bananas', banane: 'bananas',
  portocala: 'oranges', portocale: 'oranges', lamaie: 'lemon', capsuni: 'strawberries', afine: 'blueberries', zmeura: 'raspberries',
  struguri: 'grapes', pepene: 'melon', para: 'pears', pere: 'pears', piersica: 'peaches', piersici: 'peaches', prune: 'plums',
  cirese: 'cherries', ananas: 'pineapple', nuci: 'walnuts', migdale: 'almonds', alune: 'hazelnuts', arahide: 'peanuts',
  seminte: 'seeds', ulei: 'oil', masline: 'olives', miere: 'honey', zahar: 'sugar', ciocolata: 'chocolate', cafea: 'coffee',
  ceai: 'tea', suc: 'juice', bere: 'beer', vin: 'wine', apa: 'water', sunca: 'ham', carnat: 'sausage', carnati: 'sausage',
  fiert: 'boiled', fiarta: 'boiled', copt: 'baked', prajit: 'fried', gatit: 'cooked', crud: 'raw', piept: 'breast',
  grecesc: 'greek', proteine: 'protein', proteina: 'protein', proteic: 'protein', baton: 'bar', batoane: 'bar', cereale: 'cereal', mustar: 'mustard',
  pulpa: 'thigh', aripi: 'wing', ficat: 'liver', supa: 'soup', sos: 'sauce', faina: 'flour', biscuiti: 'cookies', tort: 'cake',
  // 2026-12-17, the user: "n-am ficățel de pui și alte alimente": organ meats and everyday words that found nothing
  ficatei: 'liver', ficatel: 'liver', pipota: 'gizzard', pipote: 'gizzard', inima: 'heart', inimi: 'heart', rinichi: 'kidney',
  limba: 'tongue', creier: 'brain', burta: 'tripe', splina: 'spleen', plamani: 'lungs', picioare: 'feet', slanina: 'backfat',
  chefir: 'kefir', urda: 'ricotta', gogoasa: 'doughnuts', gogosi: 'doughnuts', omleta: 'omelet',
  ochiuri: 'fried', oaie: 'lamb', capra: 'goat',
  // 2026-12-24, with the new shelves: the rest of a Romanian kitchen
  gem: 'jam', dulceata: 'jam', pesmet: 'breadcrumbs', susan: 'sesame', halva: 'halavah', floricele: 'popcorn', covrigei: 'pretzels',
  covrigi: 'pretzels', napolitane: 'wafers', napolitana: 'wafer', caramele: 'caramels', bomboane: 'candy', guma: 'gum', otet: 'vinegar',
  maioneza: 'mayonnaise', hrean: 'horseradish', soia: 'soy', hrisca: 'buckwheat', mei: 'millet', orz: 'barley', secara: 'rye', grau: 'wheat',
  tarate: 'bran', gris: 'semolina', malai: 'cornmeal', mamaliga: 'polenta', cuscus: 'couscous', taitei: 'noodles', spaghete: 'spaghetti',
  curmale: 'dates', stafide: 'raisins', smochine: 'figs', caise: 'apricots', caisa: 'apricot', visine: 'cherries', coacaze: 'currants',
  mure: 'blackberries', merisoare: 'cranberries', rodie: 'pomegranate', nuca: 'walnut', caju: 'cashews', fistic: 'pistachios',
  telina: 'celery', ridichi: 'radishes', sfecla: 'beets', sparanghel: 'asparagus', praz: 'leeks', patrunjel: 'parsley', marar: 'dill',
  busuioc: 'basil', hering: 'herring', macrou: 'mackerel', hamsii: 'anchovies', crap: 'carp', caracatita: 'octopus', calamar: 'squid',
  midii: 'mussels', scoici: 'clams', stridii: 'oysters', iepure: 'rabbit', caprioara: 'deer', mistret: 'boar', gasca: 'goose',
  ciolan: 'shank', coaste: 'ribs', cotlet: 'loin', muschi: 'tenderloin', salam: 'salami', crenvursti: 'frankfurter', parizer: 'bologna',
  pateu: 'pate', lebar: 'liverwurst', caltabos: 'liverwurst', chiftea: 'meatball', chiftele: 'meatballs', zer: 'whey',
  indulcitor: 'sweetener', drojdie: 'yeast', gelatina: 'gelatin', amidon: 'starch', scortisoara: 'cinnamon', ghimbir: 'ginger',
  piper: 'pepper', sare: 'salt', boia: 'paprika', limonada: 'lemonade', lichior: 'liqueur', coniac: 'brandy', sampanie: 'champagne', cidru: 'cider',
};
/** Romanian words that join a name ("ficat de pui"): they need not appear in an English USDA name. */
const RO_STOP = new Set(['de', 'cu', 'la', 'in', 'din', 'si', 'pe', 'fara', 'sau', 'al', 'ale', 'a']);

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/**
 * What else a word can mean on a shelf (2026-11-14, the user: "scriu Quark și să-mi sugereze iaurtul high protein
 * de la Pilos"). Each entry is tried in place of the word when the word itself finds little; the results are shown
 * as "Asemănătoare", after the exact ones. Folded spellings, one phrase per alternative.
 */
export const NEAR: Record<string, string[]> = {
  quark: ['skyr', 'protein iaurt', 'high protein pudding', 'high protein milk', 'high protein drink', 'cottage', 'branza proaspata', 'branza de vaci'],
  skyr: ['quark', 'protein iaurt', 'high protein pudding', 'iaurt grecesc'],
  cottage: ['branza de vaci', 'quark', 'branza proaspata'],
  iaurt: ['yogurt', 'joghurt', 'skyr'],
  yogurt: ['iaurt', 'skyr'],
  proteic: ['high protein', 'protein'], proteica: ['high protein', 'protein'], proteina: ['high protein', 'protein'], proteine: ['high protein', 'protein'],
  protein: ['proteic', 'proteica'],
  whey: ['protein', 'proteina'],
  pui: ['chicken'], chicken: ['pui'], curcan: ['turkey'], ton: ['tuna'], tuna: ['ton'],
  ovaz: ['oats', 'fulgi ovaz'], oats: ['ovaz'], ou: ['egg', 'oua'], oua: ['egg', 'ou'],
  lapte: ['milk', 'drink'], cascaval: ['cheese', 'gouda'], sunca: ['ham', 'piept'],
  inghetata: ['ice cream', 'gelato'], bulion: ['tomato paste'], frisca: ['whipped cream'], musli: ['muesli', 'granola'],
};

/** Forms that change inside the word; the others only change their ending (stem). */
const FORMS: Record<string, string> = {
  oua: 'ou', mere: 'mar', pere: 'para', para: 'pere', rosii: 'rosie', rosie: 'rosii', nuci: 'nuca', nuca: 'nuci', prune: 'pruna', pruna: 'prune',
  mure: 'mura', supe: 'supa', vinete: 'vanata', vanata: 'vinete', cepe: 'ceapa', dovlecei: 'dovlecel', gogosi: 'gogoasa', aripioare: 'aripi', ficatei: 'ficat', paini: 'paine', pesti: 'peste', lamaie: 'lamai', chiftea: 'chiftele', cafele: 'cafea', galusca: 'galuste', placinta: 'placinte',
};
/** Ways of cooking as people say them, and the word the tables use: "cartofi copti" are "cartofi, la cuptor". */
const COOKED: [RegExp, string, string][] = [
  [/^(copt|copti|coapta|coapte|rotisat|rotisata|rotisor|rotiserie)$/, 'cuptor', 'baked'], [/^(fript|fripta|fripti|fripte)$/, 'gratar', 'roasted'],
  [/^(prajit|prajita|prajiti|prajite|calit|calita|caliti|calite)$/, 'tigaie', 'fried'], [/^(fiarta|fierti|fierte|fiert)$/, 'fiert', 'boiled'],
  [/^(gratar|grill)$/, 'gratar', 'grilled'], [/^(abur|aburi)$/, 'abur', 'steamed'], [/^(cruda|crudi|crude|crud)$/, 'crud', 'raw'],
  [/^(afumat|afumata|afumati|afumate)$/, 'afumat', 'smoked'], [/^(uscat|uscata|uscati|uscate)$/, 'uscat', 'dried'],
  [/^(inabusit|inabusita|inabusiti|inabusite)$/, 'inabusit', 'braised'],
];
/** A word without its ending, so "banane" finds "banana" and "apples" finds "apple"; a short word stays whole, or
 *  "milka" would find every milk. */
export function stem(w: string): string {
  const s = w.replace(/(o|ch|sh)es$/, '$1');
  const t = s !== w ? s : w.replace(/[aeious]$/, '');
  return t.length >= 5 ? t : w;
}
/** The other shapes a typed word may have in a name. */
export const shapes = (w: string): string[] => [stem(w), FORMS[w] ?? w].filter((x) => x !== w);

/** Edit distance, for typos ("qwark", "pilso"); small words only, so a plain table is enough. */
export function lev(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}

/** True when `word` is a typo of the start of `key`: one letter off from 4 letters, two from 8. */
export function near(word: string, key: string): boolean {
  const room = word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0;
  if (!room) return false;
  for (const len of [word.length - 1, word.length, word.length + 1]) if (len > 0 && lev(word, key.slice(0, len)) <= room) return true;
  return false;
}

let db: Food[] | null = null;

export function parseDb(raw: Raw): Food[] {
  const ro = new Map(raw.ro);
  const list = raw.foods.map((r): Food => ({
    id: `u${r[0]}`, name: ro.get(r[0]) ?? r[1], en: r[1], cat: raw.cats[r[2]] ?? '',
    kcal: r[3], p: r[4], c: r[5], f: r[6], fiber: r[7], sugar: r[8], sat: r[9], sodium: r[10], portions: r[11], micro: r[12], source: 'usda',
  }));
  return list;
}

export interface MenuRow { n: string; k: number; p: number; c: number; f: number; s: number; z: number; sare: number; g: number | null; u: string; b: number | null; a: string;
  /** Fiber, when the restaurant declares it (KFC does, Splendid Chicken does not). */
  fb?: number;
  /** The sizes it is sold in, when there is more than one. */
  ps?: [string, number][] }
const isMenuRow = (r: unknown): r is MenuRow => isRecord(r) && typeof r['n'] === 'string' && typeof r['k'] === 'number' && typeof r['sare'] === 'number';

/** Restaurant menus shipped with the app (public/menus, from each chain's own nutrition document; see scripts/kfc.py
 *  and scripts/menus). Dishes whose declared values contradict each other or their own ingredients were left out. */
export const MENUS: Array<{ file: string; chain: string; prefix: string }> = [
  { file: 'splendid.json', chain: 'Splendid Chicken', prefix: 's' },
  { file: 'menus/kfc.json', chain: 'KFC', prefix: 'kfc:' },
  // dabodoner.ro's own product declarations (per 100 g, pui and vită apart), 2026-12-05
  { file: 'menus/dabo.json', chain: 'Dabo Doner', prefix: 'dabo:' },
  // Lidl's in-store bakery labels as collected by eatntrack.ro (lidl.ro shows no values); piece weights from lidl.ro
  { file: 'menus/lidl-brutarie.json', chain: 'Brutăria Lidl', prefix: 'lidl:' },
  { file: 'menus/starbucks.json', chain: 'Starbucks', prefix: 'sbux:' },
  { file: 'menus/mesopotamia.json', chain: 'Mesopotamia', prefix: 'meso:' },
  { file: 'menus/spartan.json', chain: 'Spartan', prefix: 'spartan:' },
  { file: 'menus/rompetrol.json', chain: 'Rompetrol', prefix: 'rompetrol:' },
];

/** A restaurant menu: values per 100 g or ml, as declared by the restaurant. Splendid Chicken's ids stay `s<row>` (older
 *  logs and plans point at them); the other chains' ids come from the product name, so a new edition keeps them. */
export function parseMenu(rows: MenuRow[], chain = 'Splendid Chicken', prefix = 's'): Food[] {
  return rows.map((r, i) => ({
    id: prefix === 's' ? `s${i}` : `${prefix}${fold(r.n).replace(/[^a-z0-9]+/g, '-')}`, name: prefix === 's' ? r.n : `${r.n} · ${chain}`, cat: chain, kcal: r.k, p: r.p, c: r.c, f: r.f,
    fiber: r.fb ?? 0, sugar: r.z, sat: r.s, ...(r.fb == null ? { noFiber: true } : {}),
    sodium: Math.round((r.sare / 2.5) * 1000), source: 'spd', allergens: r.a,
    portions: r.ps ?? (r.g ? [[r.b && r.b > 1 ? `${r.b} buc. (${r.g} ${r.u})` : `1 porție (${r.g} ${r.u})`, r.g], ...(r.b && r.b > 1 ? [[`1 buc. (${Math.round(r.g / r.b)} ${r.u})`, Math.round(r.g / r.b)] as [string, number]] : [])] : []),
  }));
}

/** Cyclic dextrin (highly branched cyclic dextrin, HBCD), the user's intra-workout carbohydrate (2026-11-16). Per 100 g,
 *  as the common labels give it: almost all carbohydrate, no fat, no protein. */
export const DEXTRIN: Food = { id: 'x-hbcd', name: 'Dextrină ciclică (HBCD)', en: 'Highly branched cyclic dextrin', cat: 'Suplimente', kcal: 380, p: 0, c: 95, f: 0, fiber: 0, sugar: 1, sat: 0, sodium: 50, portions: [['1 măsură (25 g)', 25], ['30 g', 30], ['45 g', 45], ['60 g', 60]], source: 'fdc', noFiber: true };

/** 2026-12-17, the user: "adaugă alimentele separate". Romanian foods with no USDA equivalent, per 100 g, averaged
 *  from the labels of products sold in Romania; a scanned label is still the exact value for one brand. */
export const RO_DISHES: Food[] = [
  { id: 'x-jumari', name: 'Jumări de porc', en: 'Romanian pork cracklings (jumari)', cat: 'Porc', kcal: 580, p: 35, c: 0, f: 49, fiber: 0, sugar: 0, sat: 18, sodium: 600, portions: [['1 mână (30 g)', 30], ['50 g', 50]], source: 'fdc' },
  { id: 'x-mici', name: 'Mici, la grătar', en: 'Romanian grilled minced meat rolls (mici)', cat: 'Mâncăruri gata', kcal: 270, p: 18, c: 2, f: 21, fiber: 0, sugar: 0.5, sat: 8, sodium: 800, portions: [['1 mic (45 g)', 45], ['3 mici (135 g)', 135], ['5 mici (225 g)', 225]], source: 'fdc', noFiber: true },
  { id: 'x-mici-cruzi', name: 'Mici, cruzi', en: 'Romanian minced meat rolls (mici), raw', cat: 'Mâncăruri gata', kcal: 240, p: 15, c: 1.5, f: 19, fiber: 0, sugar: 0.5, sat: 7.5, sodium: 700, portions: [['1 mic (60 g)', 60]], source: 'fdc', noFiber: true },
  { id: 'x-toba', name: 'Tobă de porc', en: 'Romanian pork head cheese (toba)', cat: 'Mezeluri', kcal: 230, p: 16, c: 1, f: 18, fiber: 0, sugar: 0.5, sat: 7, sodium: 900, portions: [['1 felie (30 g)', 30], ['100 g', 100]], source: 'fdc', noFiber: true },
  { id: 'x-zacusca', name: 'Zacuscă de vinete', en: 'Romanian vegetable spread (zacusca)', cat: 'Legume', kcal: 105, p: 1.5, c: 9, f: 7, fiber: 3, sugar: 6, sat: 0.8, sodium: 500, portions: [['1 lingură (20 g)', 20], ['pe o felie de pâine (40 g)', 40]], source: 'fdc' },
  { id: 'x-cozonac', name: 'Cozonac cu nucă și cacao', en: 'Romanian sweet bread (cozonac) with walnuts and cocoa', cat: 'Panificație', kcal: 380, p: 8, c: 52, f: 15, fiber: 2, sugar: 22, sat: 5, sodium: 250, portions: [['1 felie (70 g)', 70], ['1 felie subțire (40 g)', 40]], source: 'fdc' },
];

/** A table of foods with Romanian names, per 100 g: the German food tables (scripts/bls) and the Romanian dishes worked
 *  out from home recipes (scripts/dishes). */
type TableRow = [string, string, string, number, number, number, number, number, number | null, number | null, number | null, number | null, (number | null)[], [string, number][]?];
const isTableRow = (r: unknown): r is TableRow => Array.isArray(r) && r.length > 12 && typeof r[1] === 'string' && typeof r[4] === 'number';

export function parseTable(raw: unknown, source: 'bls' | 'home'): Food[] {
  if (!isRecord(raw) || !Array.isArray(raw['foods']) || !Array.isArray(raw['cats'])) return [];
  const cats = raw['cats'].map(String);
  return raw['foods'].filter(isTableRow).map(([code, name, en, cat, kcal, p, c, f, fiber, sugar, sat, sodium, micro, portions]): Food => ({
    id: `${source}:${code}`, name, en, cat: cats[cat] ?? '', kcal, p, c, f, fiber: fiber ?? 0, sugar: sugar ?? 0, sat: sat ?? 0, sodium: sodium ?? 0,
    portions: portions ?? [], micro, source, ...(fiber == null ? { noFiber: true } : {}),
  }));
}

/** Files the search can do without: when one does not load, the rest of the foods still show. */
const extra = async (file: string): Promise<unknown> => {
  const r = await fetch(`${import.meta.env.BASE_URL}${file}`).catch(() => null);
  return r?.ok ? r.json() : null;
};

export async function loadFoods(): Promise<Food[]> {
  if (db) return db;
  const res = await fetch(`${import.meta.env.BASE_URL}foods.json`);
  if (!res.ok) throw new Error('Baza de alimente nu s-a încărcat.');
  const raw: unknown = await res.json();
  if (!isRaw(raw)) throw new Error('Baza de alimente nu poate fi citită.');
  const usda = parseDb(raw);
  const [bls, home, ...menus] = await Promise.all([
    extra('foods-bls.json').then((t) => parseTable(t, 'bls')),
    extra('foods-ro.json').then((t) => parseTable(t, 'home')),
    ...MENUS.map((m) => extra(m.file).then((t) => parseMenu(Array.isArray(t) ? t.filter(isMenuRow) : [], m.chain, m.prefix))),
  ]);
  db = [DEXTRIN, ...RO_DISHES, ...menus.flat(), ...usda, ...home ?? [], ...bls ?? []];
  return db;
}

export const isRomanian = (f: Food) => f.name !== f.en;

/** Romanian names first, then matches in the USDA text; every word must match. A typo is forgiven only when nothing
 *  matches as typed: otherwise "quark" fills the list with Quarter Pounders and Quaker oats. */
export function search(list: Food[], query: string, limit = 40): Food[] {
  const exact = rank(list, query, limit, false);
  return exact.length ? exact : rank(list, query, limit, true);
}
/** Only what matches as typed. */
export const searchExact = (list: Food[], query: string, limit = 40): Food[] => rank(list, query, limit, false);

/** Folded, with the decimals written one way: "1,5%" on the pack, "1.5" on the keyboard. */
export const plain = (s: string) => fold(s).replace(/(\d),(?=\d)/g, '$1.');

/** One and many of a short word, which `stem` leaves whole: "pulpe" and "pulpă", "caise" and "caisă". */
const otherEnding = (w: string): string[] => (w.length !== 5 ? [] : w.endsWith('e') ? [`${w.slice(0, -1)}a`] : w.endsWith('a') ? [`${w.slice(0, -1)}e`] : []);

interface Names { ro: string; en: string; cat: string; roWords: string[]; enWords: string[] }
const names = new WeakMap<Food, Names>();
/** The folded names of a food, kept: every letter typed goes through 21,000 foods. */
function namesOf(f: Food): Names {
  const had = names.get(f);
  if (had) return had;
  const ro = plain(f.name), en = plain(f.en ?? '');
  const n = { ro, en, cat: fold(f.cat), roWords: ro.split(/[^a-z0-9]+/), enWords: en.split(/[^a-z0-9]+/) };
  names.set(f, n);
  return n;
}
/** 3 when the name starts with the word, 2 when one of its words does, 1 when it is only inside a word. */
const place = (text: string, words: string[], w: string) => (text.startsWith(w) ? 3 : words.some((t) => t.startsWith(w)) ? 2 : text.includes(w) ? 1 : 0);

function rank(list: Food[], query: string, limit: number, fuzzy: boolean): Food[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const asked = plain(query);
  const turned = new Map(words.map((w) => [w, [...shapes(w), ...otherEnding(w), ...COOKED.flatMap(([way, ro]) => (way.test(w) && ro !== w ? [ro] : []))]]));
  const translated = new Map(words.map((w) => [w, TERMS[w] ?? COOKED.find(([way]) => way.test(w))?.[2]]));
  // the same few thousand words make up all the names, so each one is compared with the typed word only once
  const typos = new Map(words.map((w) => [w, new Map<string, boolean>()]));
  const typo = (w: string, t: string): boolean => {
    const seen = typos.get(w);
    const had = seen?.get(t);
    if (had != null) return had;
    const is = t.length >= 3 && near(w, t);
    seen?.set(t, is);
    return is;
  };
  const scored: [number, Food][] = [];
  for (const f of list) {
    const { ro, en, cat, roWords, enWords } = namesOf(f);
    let score = 0, inside = false;
    for (const w of words) {
      const own = place(ro, roWords, w);
      const other = own > 1 || RO_STOP.has(w) ? 0 : Math.max(0, ...(turned.get(w) ?? []).map((x) => place(ro, roWords, x)));
      if (own > 1 || other > 1) {
        score += Math.max(own, other) === 3 ? 6 : 5;
        // the word itself before the longer ones that start with it: "măr" before "mărar"
        score += roWords.some((t) => t === w || stem(t) === stem(w) || t === FORMS[w]) ? 1.5 : own > 1 ? 0 : -0.3;
        continue;
      }
      if (RO_STOP.has(w)) continue;
      if (own) { score += 1; inside = true; continue; }
      const alt = translated.get(w);
      const there = Math.max(place(en, enWords, w), alt ? place(en, enWords, alt) : 0);
      if (there) score += there === 3 ? 2 : there === 2 ? 1.5 : 0.5;
      // "fructe", "legume la abur": the shelf answers after the names that say it themselves
      else if (w.length >= 4 && cat.startsWith(w)) score += 0.3;
      // a typo still finds the food, when the exact words found nothing
      else if (fuzzy && (roWords.some((t) => typo(w, t)) || enWords.some((t) => typo(w, t)))) score += 0.5;
      else { score = -1; break; }
    }
    if (score < 0) continue;
    const named = isRomanian(f);
    // "unt" inside another word is not butter: such a match does not go in front of the foods that are
    if (named && !inside) score += 20;
    // the same food in two tables: the one with household portions first; a dish made with the food after the food itself
    if (f.source === 'bls') score -= 0.6;
    if (named && ro.includes(' cu ') && !asked.includes(' ')) score -= 1.2;
    scored.push([score - (named ? ro.length / 60 : en.length / 200), f]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((x) => x[1]);
}
