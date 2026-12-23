/* Products by name and by barcode, in static files read on demand: USDA's branded foods (scripts/usda-branded.py) and
   four shelves of Open Food Facts (scripts/off, ODbL): Romania, Germany, the rest of Europe, the rest of the world.
   2026-12-24, the user: "caută absolut toate produsele și alimentele posibile ... cu valorile corecte și codurile de
   bare": the values were compared with the label photos of the same products, and what is known about each is kept in
   the row (CHECK). */
import { fold, isRecord, lev, NEAR, near, plain, shapes, stem, TERMS, type Food } from './foods.ts';
import { sameCode, scaleCode } from './scan.ts';

const DATE = '2026-12-24';
const BRANDED = 'branded/2026-10-29';
const OFF_RO = `branded/off-ro-${DATE}`;
/** Sold in Germany and not tagged for Romania: Lidl and Kaufland bring many of them here. */
const OFF_DE = `branded/off-de-${DATE}`;
/** 2026-11-21, the user: "aș mai mări baza de date la alimente". The rest of Europe that fills Romanian shelves
 *  (Carrefour and Auchan from France, Mega Image from Belgium, Italy, Poland, Hungary, Bulgaria…). */
const OFF_EU = `branded/off-eu-${DATE}`;
/** 2026-11-28, the user: "vreau să adaugi toate țările în lista cu alimente". Every other country, without what the
 *  USDA files already hold. */
const OFF_WORLD = `branded/off-world-${DATE}`;
const CHUNK = 256;
/** How many product files one search may open; the brand sort keeps a brand inside few of them. */
const MAX_CHUNKS = 10;
/** From this many products on, a search needs no suggestions next to them. */
const ENOUGH = 25;
/** How many word files a typo may open in the crowded shelves. */
const MAX_WORD_FILES = 14;
/** Joining words, left out of the word files (the same list as in scripts/off/pack.py). */
const STOP = new Set('and the with of in for or an si cu de la din und mit aux des les avec et du le der die das von con di per para em com da do au en el los las del al na ve ile'.split(' '));

/** What is known about a product's values: they contradict each other; read from the label photo; one of them worked
 *  out from the calories; confirmed by the label photo. `named`: the name was read from the front of the pack. */
export const CHECK = { odd: 1, read: 2, derived: 4, confirmed: 8, named: 16 };

/** A USDA row starts with its FDC number; an Open Food Facts row with its barcode, and goes on with the pack size, the
 *  CHECK bits, its kind (1-based, in the shelf's meta.json) and its name in another language. */
export type BrandRow = [number | string, string, number, number, number, number, number | null, number | null, number | null, number | null, number, number, string, number?, number?, number?, string?];
/** Reads one file; null when it does not exist, which only means no word or code lands there. */
export type Loader = (path: string) => Promise<unknown>;
/** `typo`: a word was only found one letter off. `near`: products close to what was asked; `loose` when they answer
 *  only a part of it. */
export interface Hits { foods: Food[]; total: number; typo: boolean; near: Food[]; loose: boolean }

const isRow = (r: unknown): r is BrandRow => Array.isArray(r) && r.length > 12 && typeof r[1] === 'string' && typeof r[2] === 'number';

const fromPack = (folder: string): Loader => async (path) => {
  const res = await fetch(`${import.meta.env.BASE_URL}${folder}/${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Produsele de marcă nu s-au încărcat.');
  return res.json();
};
const fromSite = fromPack(BRANDED);
const fromOffRo = fromPack(OFF_RO);
const fromOffDe = fromPack(OFF_DE);
const fromOffEu = fromPack(OFF_EU);
const fromOffWorld = fromPack(OFF_WORLD);
const SHELVES = { ro: fromOffRo, de: fromOffDe, eu: fromOffEu, world: fromOffWorld, usda: fromSite };

/** What a shelf says about itself: its kinds of products, the word files split by a third letter, and how many of its
 *  first product files hold the ones people scan most. */
interface Meta { kinds: string[]; split: Record<string, string>; popular: number }
const metas = new WeakMap<Loader, Promise<Meta>>();
function metaOf(load: Loader): Promise<Meta> {
  const had = metas.get(load);
  if (had) return had;
  const next = load('meta.json').then((m): Meta => {
    const raw = isRecord(m) ? m : {};
    const kinds = Array.isArray(raw['cats']) ? raw['cats'].map(String) : [];
    const split: Record<string, string> = {};
    if (isRecord(raw['split'])) for (const [k, v] of Object.entries(raw['split'])) if (typeof v === 'string') split[k] = v;
    return { kinds, split, popular: Math.floor((Number(raw['popular']) || 0) / CHUNK) };
  }).catch((): Meta => { metas.delete(load); return { kinds: [], split: {}, popular: 0 }; });
  metas.set(load, next);
  return next;
}

const parts = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
const tokens = (q: string) => parts(q).filter((w) => w.length >= 2 && !STOP.has(w));

/** Product numbers are stored as base-36 gaps, which keeps the word files small. */
export function decodeIds(s: string): number[] {
  let n = 0;
  return s.split(',').map((d) => (n += parseInt(d, 36)));
}

/** The legal ending of a company's registered name. */
const FIRM = /[\s,-]+(?:s\.?\s?r\.?\s?l|s\.?\s?a(?:\/n\.?v)?|s\.?p\.?a|s\.?a\.?s|sarl|gmbh(?:\s*&\s*co\.?\s*(?:kg|ohg))?|ag|kg|ltd|limited|inc|llc|plc|n\.?v|b\.?v|s\.?l|kft|zrt|d\.?o\.?o)\.?$/i;

/** A name as the lists show it: with a capital, and with the brand instead of the company that registered the code
 *  ("Coca-Cola · Coca-Cola Services Sa/Nv" is just "Coca-Cola"). */
export function titled(name: string): string {
  const cut = name.lastIndexOf(' · ');
  const own = cut > 0 ? name.slice(0, cut) : name, brand = cut > 0 ? name.slice(cut + 3).trim() : '';
  const known = ` ${brand}`.replace(FIRM, '').trim();
  const words = parts(own), by = parts(known);
  // "Huevos · Huevos Guillen S.L" keeps its brand: one shared word says what it is, not who made it
  const told = by.every((w) => words.includes(w)) || (words.length > 1 && !!words[0]?.startsWith(by[0] ?? ''));
  const said = known !== brand && told ? '' : known;
  return `${own.charAt(0).toUpperCase()}${own.slice(1)}${said ? ` · ${said}` : ''}`;
}

export function brandRowToFood(r: BrandRow, shelf = 'România', kinds: string[] = []): Food {
  const [id, written, kcal, p, c, f, fiber, sugar, sat, sodium, size, ml, label, pack, fl, kind, other] = r;
  const unit = ml ? 'ml' : 'g';
  const off = typeof id === 'string';
  const name = off ? titled(written) : written;
  const portions: [string, number][] = size ? [[`${label || '1 porție'} (${size} ${unit})`, size]] : [];
  if (pack && pack !== size) portions.push([`tot pachetul (${pack} ${unit})`, pack]);
  const what = (kind && kinds[kind - 1]) || 'Produs de marcă';
  return {
    id: off ? `o${id}` : `b${id}`, name, en: other ? titled(other) : name, cat: off ? `${what} · Open Food Facts ${shelf}` : 'Produs de marcă · USDA',
    kcal, p, c, f, fiber: fiber ?? 0, sugar: sugar ?? 0, sat: sat ?? 0, sodium: sodium ?? 0,
    portions, source: off ? 'off' : 'fdc', ...(fiber == null ? { noFiber: true } : {}), ...(off ? { code: id } : {}), ...(fl ? { fl } : {}),
  };
}

/** The files that can hold a word: by its first two letters, or by three where the pair is crowded. A typo in the
 *  second letter ("qwark") looks under the same first letter with a vowel or one of the word's own letters second. */
export function wordFiles(w: string, split: Record<string, string>, fuzzy = false): string[] {
  const typo = fuzzy && w.length >= 4;
  const head = w.slice(0, 2), own = w.slice(0, 3), swaps = new Set(`aeiouy${w}`);
  const heads = typo ? [...new Set([head, ...[...swaps].map((c) => w.slice(0, 1) + c)])] : [head];
  const files = heads.flatMap((h) => {
    const thirds = split[h];
    if (thirds == null || w.length === 2) return [h];
    if (!typo) return thirds.includes(own.slice(2)) ? [own] : [];
    return [...thirds].filter((t) => (h === head ? h + t === own || swaps.has(t) : t === own[2] || t === own[1])).map((t) => h + t);
  });
  return typo && Object.keys(split).length ? files.sort((a, b) => lev(a, own.slice(0, a.length)) - lev(b, own.slice(0, b.length))).slice(0, MAX_WORD_FILES) : files;
}

/** The ways a typed word may be written in a name: as typed, in another form, in English. */
const writings = (w: string): string[] => [...new Set([w, ...shapes(w), ...(TERMS[w] ? [stem(TERMS[w])] : [])])];

/** Every product with a word starting with `word` in one of its writings; with `fuzzy`, also a word one typo away. */
async function matches(word: string, load: Loader, split: Record<string, string>, fuzzy = false): Promise<Set<number>> {
  const out = new Set<number>();
  // a stem already finds everything the whole word does
  const all = writings(word);
  for (const w of all.filter((x) => !all.some((y) => y !== x && x.startsWith(y)))) {
    for (const shard of await Promise.all(wordFiles(w, split, fuzzy).map((f) => load(`w/${f.length > 2 ? `${f.slice(0, 2)}/${f.slice(2)}` : f}.json`)))) {
      if (!isRecord(shard)) continue;
      for (const [key, ids] of Object.entries(shard)) if (typeof ids === 'string' && (key.startsWith(w) || (fuzzy && near(w, key)))) decodeIds(ids).forEach((i) => out.add(i));
    }
  }
  return out;
}

export const searchUsdaBrands = (query: string, load: Loader = fromSite, limit = 40) => searchPack(query, load, limit);
/** The products sold in Germany (and not tagged for Romania), from the app's own files. */
export const searchOffDe = (query: string, load: Loader = fromOffDe, limit = 40) => searchPack(query, load, limit, 'Germania');
/** The rest of Europe (OFF_EU). */
export const searchOffEu = (query: string, load: Loader = fromOffEu, limit = 40) => searchPack(query, load, limit, 'Europa');
/** Every other country (OFF_WORLD). */
export const searchOffWorld = (query: string, load: Loader = fromOffWorld, limit = 40) => searchPack(query, load, limit, 'restul lumii');
/** The products sold in Romania, from the app's own files. */
export const searchOffRo = (query: string, load: Loader = fromOffRo, limit = 40) => searchPack(query, load, limit);

/**
 * Exact first. When that finds little, the near meanings of each word (NEAR) and, for a phrase that found nothing,
 * the phrase without one of its words; those come back apart, in `near`, so the screen can label them.
 */
async function searchPack(query: string, load: Loader, limit: number, shelf?: string): Promise<Hits> {
  const words = tokens(query);
  if (!words.length) return { foods: [], total: 0, typo: false, near: [], loose: false };
  const numbers = plain(query).match(/\d+(?:\.\d+)?/g) ?? [];
  const exact = await andSearch(words, numbers, load, limit, shelf);
  if (exact.total >= ENOUGH && !exact.typo) return { ...exact, near: [], loose: false };
  const alts: string[][] = [];
  words.forEach((w, i) => (NEAR[w] ?? []).forEach((p) => alts.push([...words.slice(0, i), ...tokens(p), ...words.slice(i + 1)])));
  const loose = !exact.total && !alts.length && words.length > 1;
  if (loose) words.forEach((_, i) => alts.push(words.filter((__, j) => j !== i)));
  const seen = new Set(exact.foods.map((f) => f.id));
  const close: Food[] = [];
  // each meaning gets its share of the list, or the first one would fill it
  const share = Math.max(5, Math.ceil(limit / Math.max(1, alts.length)));
  for (const alt of alts.slice(0, 8)) {
    if (close.length >= limit) break;
    const fresh = (await andSearch(alt, numbers, load, limit, shelf)).foods.filter((f) => !seen.has(f.id)).slice(0, share);
    fresh.forEach((f) => seen.add(f.id));
    close.push(...fresh);
  }
  return { ...exact, near: close.slice(0, limit), loose };
}

/** Half of the files a search opens hold the products people scan most; the others are the ones with the most hits. */
function pickChunks(hits: Map<number, number[]>, popular: number): [number, number[]][] {
  const byHits = [...hits].sort((a, b) => b[1].length - a[1].length);
  const often = byHits.filter(([c]) => c < popular), rest = byHits.filter(([c]) => c >= popular);
  const first = often.slice(0, Math.max(MAX_CHUNKS / 2, MAX_CHUNKS - rest.length));
  return [...first, ...rest.slice(0, MAX_CHUNKS - first.length)];
}

/** How well a product answers the words typed: by its name, by what it is ("iaurt" finds a Naturjoghurt by its kind;
 *  a chocolate with milk is not milk), by its name in another language. A word that only matched as a typo adds little. */
export function fit(words: string[], f: Food, numbers: string[] = []): number {
  const name = parts(f.name), other = f.en && f.en !== f.name ? parts(f.en) : [], kind = parts(f.cat.split(' · ')[0] ?? '');
  const at = (list: string[], w: string, exact: number) => (list.includes(w) ? exact : list.some((t) => t.startsWith(w)) ? exact - 0.8 : 0);
  let score = 0;
  for (const w of words) {
    let best = 0;
    const english = TERMS[w] ? stem(TERMS[w]) : null;
    for (const v of writings(w)) {
      const own = v === w ? 1 : v === english ? 0.7 : 0.95;
      best = Math.max(best, own * (at(name, v, 6) + (name[0]?.startsWith(v) ? 1 : 0)), own * at(other, v, 4), own * (at(kind, v, 5) - (kind[0]?.startsWith(v) ? 0 : 1.5)));
    }
    score += best || (name.some((t) => near(w, t)) ? 1 : 0);
  }
  const said: string[] = numbers.length ? plain(f.name).match(/\d+(?:\.\d+)?/g) ?? [] : [];
  score += numbers.filter((n) => said.includes(n)).length * 1.5;
  return score + ((f.fl ?? 0) & (CHECK.confirmed | CHECK.read) ? 0.4 : 0) - f.name.length / 100;
}

async function andSearch(words: string[], numbers: string[], load: Loader, limit: number, shelf?: string): Promise<{ foods: Food[]; total: number; typo: boolean }> {
  const meta = await metaOf(load);
  // a word that matches nothing as typed gets one typo of slack
  let typo = false;
  const sets = (await Promise.all(words.map(async (w) => { const s = await matches(w, load, meta.split); if (s.size) return s; typo = true; return matches(w, load, meta.split, true); }))).sort((a, b) => a.size - b.size);
  const [least, ...others] = sets;
  const hits = least ? [...least].filter((i) => others.every((s) => s.has(i))) : [];
  const perChunk = new Map<number, number[]>();
  for (const i of hits) {
    const c = Math.floor(i / CHUNK);
    const list = perChunk.get(c);
    if (list) list.push(i % CHUNK); else perChunk.set(c, [i % CHUNK]);
  }
  const scored = await Promise.all(pickChunks(perChunk, meta.popular).map(async ([c, at]) => {
    const chunk = await load(`p/${c}.json`);
    if (!Array.isArray(chunk)) return [];
    return at.map((i): unknown => chunk[i]).filter(isRow).map((r): [number, Food] => {
      const f = brandRowToFood(r, shelf, meta.kinds);
      return [fit(words, f, numbers) + (c < meta.popular ? 1.5 : 0), f];
    });
  }));
  // the same product is there once for every pack size: one row is enough, the grams are typed anyway
  const seen = new Set<string>();
  const foods = scored.flat().sort((a, b) => b[0] - a[0]).map((x) => x[1]).filter((f) => {
    const key = `${fold(f.name)} ${f.kcal} ${f.p} ${f.c} ${f.f}`;
    return !seen.has(key) && seen.add(key);
  });
  return { foods: foods.slice(0, limit), total: hits.length, typo };
}

export const usdaBarcode = async (code: string, load: Loader = fromSite) => foodOf(await packBarcode(code, load));
export const offRoBarcode = async (code: string, load: Loader = fromOffRo) => foodOf(await packBarcode(code, load));
export const offDeBarcode = async (code: string, load: Loader = fromOffDe) => foodOf(await packBarcode(code, load, 'Germania'));
export const offEuBarcode = async (code: string, load: Loader = fromOffEu) => foodOf(await packBarcode(code, load, 'Europa'));
export const offWorldBarcode = async (code: string, load: Loader = fromOffWorld) => foodOf(await packBarcode(code, load, 'restul lumii'));

/** What a code leads to: a product; a product weighed in the shop, with the grams its label carries; or only a name,
 *  for a product nobody has written the values of yet. */
export type Found = { kind: 'food'; food: Food } | { kind: 'scale'; food: Food; grams: number } | { kind: 'name'; name: string };
const foodOf = (x: Found | null) => (x?.kind === 'food' ? x.food : null);

async function rowAt(n: number, load: Loader): Promise<unknown> {
  const chunk = await load(`p/${Math.floor(n / CHUNK)}.json`);
  return Array.isArray(chunk) ? chunk[n % CHUNK] : null;
}

async function packBarcode(code: string, load: Loader, shelf?: string): Promise<Found | null> {
  const key = code.replace(/^0+/, '');
  const shard = await load(`b/${key.slice(-3)}.json`);
  const n = isRecord(shard) ? shard[key] : null;
  if (typeof n !== 'number') return null;
  const [row, meta] = await Promise.all([rowAt(n, load), metaOf(load)]);
  if (isRow(row)) return { kind: 'food', food: { ...brandRowToFood(row, shelf, meta.kinds), code: key } };
  return Array.isArray(row) && typeof row[1] === 'string' ? { kind: 'name', name: titled(row[1]) } : null;
}

/** A code printed by a shop's scale (scan.ts): the same item number leads to the product at any weight. The numbers
 *  are each shop's own, so the screen asks whether it is the right product. */
export async function offRoScale(code: string, load: Loader = fromOffRo): Promise<Found | null> {
  const s = scaleCode(code);
  if (!s) return null;
  const items = await load('v.json');
  const n = isRecord(items) ? items[s.item] : null;
  if (typeof n !== 'number') return null;
  const [row, meta] = await Promise.all([rowAt(n, load), metaOf(load)]);
  return isRow(row) ? { kind: 'scale', food: brandRowToFood(row, 'România', meta.kinds), grams: s.grams } : null;
}

export const offToFood = (p: Record<string, unknown>): Food | null => {
  const n = isRecord(p['nutriments']) ? p['nutriments'] : {};
  const kcal = Number(n['energy-kcal_100g'] ?? (n['energy-kj_100g'] != null ? Number(n['energy-kj_100g']) / 4.184 : NaN));
  const title = offTitle(p);
  if (!title || !Number.isFinite(kcal)) return null;
  const v = (k: string) => Math.round((Number(n[k]) || 0) * 10) / 10;
  const code = String(p['code'] ?? '');
  return {
    id: `o${code}`, name: title, cat: 'Produs de marcă · Open Food Facts',
    kcal: Math.round(kcal), p: v('proteins_100g'), c: v('carbohydrates_100g'), f: v('fat_100g'), fiber: v('fiber_100g'),
    sugar: v('sugars_100g'), sat: v('saturated-fat_100g'), sodium: Math.round((Number(n['sodium_100g']) || 0) * 1000),
    portions: offPortions(p), source: 'off', ...(n['fiber_100g'] == null ? { noFiber: true } : {}), ...(code ? { code } : {}),
  };
};

/** The product and its first brand, as the shelves write them. */
function offTitle(p: Record<string, unknown>): string {
  const title = String(p['product_name_ro'] || p['product_name'] || p['product_name_en'] || '').trim();
  const brands = p['brands'];
  const brand = (Array.isArray(brands) ? String(brands[0] ?? '') : String(brands ?? '')).split(',')[0]?.trim();
  return title && titled(brand ? `${title} · ${brand}` : title);
}

/** The serving and the whole pack, when the producer gave them in grams or millilitres. */
function offPortions(p: Record<string, unknown>): [string, number][] {
  const out: [string, number][] = [];
  const unit = (k: string) => (/^(ml|cl|l)$/i.test(String(p[k] ?? '')) ? 'ml' : 'g');
  const serving = Math.round(Number(p['serving_quantity']) * 10) / 10;
  if (serving > 0 && serving < 2000) out.push([`1 porție (${serving} ${unit('serving_quantity_unit')})`, serving]);
  const pack = Math.round(Number(p['product_quantity']));
  if (pack > 0 && pack < 5000 && pack !== serving) out.push([`tot pachetul (${pack} ${unit('product_quantity_unit')})`, pack]);
  return out;
}

const FIELDS = 'code,product_name,product_name_ro,product_name_en,brands,nutriments,serving_quantity,serving_quantity_unit,product_quantity,product_quantity_unit';

export async function searchBranded(query: string): Promise<Food[]> {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=25&fields=${FIELDS}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Open Food Facts nu răspunde.');
  const json: unknown = await res.json();
  const products = isRecord(json) && Array.isArray(json['products']) ? json['products'] : [];
  return products.filter(isRecord).map(offToFood).filter((f): f is Food => !!f);
}

/** How much of the shorter name is also in the other one, from 0 to 1 (the same rule as in scripts/off/pack.py). */
function alike(a: string, b: string): number {
  const [A, B] = [a, b].map((s) => [...new Set(tokens(s))].filter((w) => w !== 'kg' && w !== 'gastro')).sort((x, y) => x.length - y.length);
  if (!A?.length || !B) return 1;
  return A.filter((x) => B.some((y) => x === y || (Math.min(x.length, y.length) >= 4 && lev(x, y) <= 1))).length / A.length;
}

/** The product with this code: the user's own first (a weighed one at any weight), then the shelves that fill Romanian
 *  shops, then the rest of the world and USDA, then Open Food Facts online. A product that is only known by name is
 *  given back as such after every one of them had its say. */
export async function byBarcode(code: string, mine: Food[] = [], from: Record<keyof typeof SHELVES, Loader> = SHELVES): Promise<Found | null> {
  const own = mine.find((f) => f.code && sameCode(f.code, code));
  if (own) return { kind: 'food', food: own };
  const scale = scaleCode(code);
  const weighed = scale && mine.find((f) => f.code && scaleCode(f.code)?.item === scale.item);
  if (weighed) return { kind: 'scale', food: weighed, grams: scale.grams };
  const named: Extract<Found, { kind: 'name' }>[] = [];
  const pick = (list: (Found | null)[]): Found | null => {
    for (const x of list) if (x?.kind === 'name') named.push(x);
    return list.find((x) => x && x.kind !== 'name') ?? null;
  };
  const here = pick(await Promise.all([packBarcode(code, from.ro), packBarcode(code, from.de, 'Germania')].map((x) => x.catch(() => null))));
  const item = await offRoScale(code, from.ro).catch(() => null);
  if (here) return here.kind === 'food' && item?.kind === 'scale' ? { ...item, food: here.food } : here;
  // someone who scanned this very label wrote what it was: another product under the same shop number is not it
  if (item?.kind === 'scale' && named.every((x) => alike(x.name, item.food.name) >= 0.5)) return item;
  const away = pick(await Promise.all([packBarcode(code, from.eu, 'Europa'), packBarcode(code, from.world, 'restul lumii'), packBarcode(code, from.usda)].map((x) => x.catch(() => null))));
  if (away) return away;
  const online = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`).catch(() => null);
  const known = named[0] ?? null;
  if (!online) { if (known) return known; throw new Error('Open Food Facts nu răspunde.'); }
  const json: unknown = online.ok ? await online.json() : null;
  const product = isRecord(json) && json['status'] === 1 && isRecord(json['product']) ? json['product'] : null;
  if (!product) return known;
  const food = offToFood({ code, ...product });
  if (food) return { kind: 'food', food };
  const name = offTitle(product);
  return known ?? (name ? { kind: 'name', name } : null);
}
