# Writes the four shelves of products (Romania, Germany, the rest of Europe, the rest of the world) as small files the app reads on demand.
# Usage: pack.py <rows dir> <names.json> <USDA pack folder> <output dir> <date>
#   p/<n>.json   256 products a file: the most scanned ones first, then by brand
#   w/<ab>.json  word -> product numbers (base-36 gaps) by the first two letters; crowded pairs are split by the third (meta.split)
#                into w/<ab>/<c>.json, because Windows has no files called con, aux, nul or prn
#   b/<nnn>.json barcode without leading zeros -> product number, by its last three digits
#   v.json       Romania only: the item part of the codes printed by shop scales -> product number
# Flags: 1 does not add up, 2 values read from the label photo, 4 one macro worked out, 8 checked against the label photo, 16 name read from the front photo
# Row: [code, name, kcal, p, c, f, fiber|null, sugar|null, sat|null, sodium mg|null, serving, 1 if ml, '', pack, flags, category, other name], trailing blanks left out;
# a product known only by name is [code, name].
import collections, glob, json, os, re, sys, time, unicodedata
import pyarrow.parquet as pq
CHUNK = 256
SPLIT = 350_000
STOP = set('and the with of in for or an si cu de la din und mit aux des les avec et du le der die das von con di per para em com da do au en el los las del al na ve ile'.split())
VAGUE = {'produs', 'preparat', 'ingredient'}
SHELVES = ('ro', 'de', 'eu', 'world')
SOURCE = 'Open Food Facts, ODbL'


def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c)).strip()


def words(s):
    return {w for w in re.split(r'[^a-z0-9]+', fold(s)) if 2 <= len(w) <= 24 and w not in STOP and not re.fullmatch(r'\d{5,}', w)}


def compact(v):
    if v is None or v != v: return None
    r = round(float(v), 1)
    return int(r) if r == int(r) else r


def b36(n):
    s = ''
    while True:
        n, r = divmod(n, 36); s = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + s
        if not n: return s


def check_digit(code):
    """True when the last digit of an EAN or UPC code is the one its other digits ask for."""
    d = [int(c) for c in code.zfill(14)]
    return (10 - sum(x * (3 if i % 2 == 0 else 1) for i, x in enumerate(d[:-1])) % 10) % 10 == d[-1]


def near(a, b):
    """The same word, or one letter away from it when it is long enough."""
    if a == b: return True
    if min(len(a), len(b)) < 4 or abs(len(a) - len(b)) > 1: return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]: i += 1
    return a[i + 1:] == b[i + 1:] or a[i:] == b[i + 1:] or a[i + 1:] == b[i:]


def alike(a, b):
    """How much of the shorter name is also in the longer one (the same rule as in src/logic/packs.ts)."""
    A, B = sorted((words(a) - {'kg', 'gastro'}, words(b) - {'kg', 'gastro'}), key=len)
    return sum(any(near(x, y) for y in B) for x in A) / len(A) if A else 1


def categories():
    """The Romanian name of a product: the most specific of its categories that has one."""
    ro = dict(l.rstrip('\n').split('|') for l in open(os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), 'cats_ro.txt'), encoding='utf8'))
    by = {}
    for p in sorted(glob.glob(os.path.join(sys.argv[1], '..', '..', 'flat', 'part-*.parquet'))):
        t = pq.read_table(p, columns=['code', 'cats'])
        for code, cats in zip(t['code'].to_pylist(), t['cats'].to_pylist()):
            for c in reversed(cats or []):
                n = ro.get(c[3:]) if c.startswith('en:') else None
                if n: by[code] = n; break
    return by


class Product:
    __slots__ = ('codes', 'name', 'brand', 'alt', 'cat', 'vals', 'size', 'ml', 'pack', 'fl', 'pop', 'hide')

    def __init__(self, *values):
        for k, v in zip(self.__slots__, values): setattr(self, k, v)


def main():
    src, names, usda, out, date = sys.argv[1:6]; t0 = time.time()
    names = json.load(open(names, encoding='utf8')) if os.path.exists(names) else {}
    skip = set()
    for f in glob.glob(os.path.join(usda, 'b', '*.json')): skip.update(json.load(open(f, encoding='utf8')))
    cat_of = categories(); print(len(skip), 'coduri USDA;', len(cat_of), 'produse cu categorie în română', f'{time.time() - t0:.0f}s', flush=True)
    parts = sorted(glob.glob(os.path.join(src, 'part-*.parquet'))); best = {}; D = collections.Counter(); seq = 0
    for p in parts:
        t = pq.read_table(p, columns=['code', 'shelf', 'fl', 'mod'])
        for code, s, fl, mod in zip(*(t[k].to_pylist() for k in t.column_names)):
            code = code.lstrip('0'); seq += 1
            if s == 3 and code in skip: D['în raftul USDA'] += 1; continue
            # the same barcode written with and without leading zeros: the row with values, then the checked one, then the newest
            key = (s != 9, bool(fl & 10), not fl & 1, mod)
            if code in best:
                D['cod dublat'] += 1
                if key <= best[code][0]: continue
            best[code] = (key, seq)
    keep = {n for _, n in best.values()}; del best, skip
    print(len(keep), 'coduri', dict(D), f'{time.time() - t0:.0f}s', flush=True)
    shelf = [{} for _ in SHELVES]; known = []; seq = 0
    for p in parts:
        for r in pq.read_table(p).to_pylist():
            seq += 1
            if seq not in keep: continue
            code = r['code'].lstrip('0')
            if r['shelf'] == 9: known.append((code, r['name'] if not r['brand'] or fold(r['brand']) in fold(r['name']) else f"{r['name']} · {r['brand']}")); continue
            cat = cat_of.get(r['code']); name, brand = r['name'].strip(), r['brand'] or ''; nameless = not name
            if nameless: name = names.get(r['code']) or ''
            found = bool(name)
            if not name: name = cat or ('Produs' if brand else 'Produs fără nume')
            shown = name if not brand or fold(brand) in fold(name) else f'{name} · {brand}'
            alt = r['alt'] if r['alt'] and fold(r['alt']) not in fold(shown) else None
            vals = tuple(compact(v) for v in r['vals'])
            key = (fold(shown), vals) if found or not nameless else code
            S = shelf[r['shelf']]; old = S.get(key)
            if old: old.codes.append(code); old.pop += r['pop']; D['același produs, alt cod'] += 1; continue
            S[key] = Product([code], shown, fold(brand), alt, cat, vals, compact(r['size']) or 0, int(r['ml']), compact(r['pack']) or 0, r['fl'] | (16 if nameless and found else 0), r['pop'], bool(r['fl'] & 1) or (nameless and not found and not cat))
    del keep, cat_of
    for i, tag in enumerate(SHELVES): write(os.path.join(out, f'off-{tag}-{date}'), tag, list(shelf[i].values()), known if tag == 'ro' else [], t0); shelf[i] = None
    print(dict(D))


def write(out, tag, items, known, t0):
    for d in 'pwb': os.makedirs(os.path.join(out, d))
    save = lambda path, data: open(os.path.join(out, path), 'w', encoding='utf8').write(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    # the most scanned products share the first files, so a search sees them first
    top = sorted((p for p in items if p.pop >= 2 and not p.hide), key=lambda p: -p.pop)[:min(12288, len(items) // 8)]
    first = {id(p) for p in top}; by = lambda p: (p.brand or '~', fold(p.name))
    items = sorted(top, key=by) + sorted((p for p in items if id(p) not in first), key=by)
    cats = {}; index = collections.defaultdict(list); codes = collections.defaultdict(dict); chunk = []
    for n, p in enumerate(items):
        c = cats.setdefault(p.cat, len(cats) + 1) if p.cat else 0
        row = [p.codes[0], p.name, *p.vals, p.size, p.ml, '', p.pack, p.fl, c, p.alt or '']
        while len(row) > 14 and not row[-1]: row.pop()
        chunk.append(row)
        if not p.hide:
            for w in words(f"{p.name} {p.alt or ''}") | (words(p.cat or '') - VAGUE): index[w].append(n)
        for code in p.codes: codes[code[-3:]][code] = n
        if len(chunk) == CHUNK: save(f'p/{n // CHUNK}.json', chunk); chunk = []
    n = len(items)
    for code, name in sorted(known, key=lambda k: fold(k[1])):
        chunk.append([code, name]); codes[code[-3:]].setdefault(code, n)
        if len(chunk) == CHUNK: save(f'p/{n // CHUNK}.json', chunk); chunk = []
        n += 1
    if chunk: save(f'p/{(n - 1) // CHUNK}.json', chunk)
    shards = collections.defaultdict(dict)
    for w, ids in sorted(index.items()):
        prev, parts = 0, []
        for i in ids: parts.append(b36(i - prev)); prev = i
        shards[w[:2]][w] = ','.join(parts)
    split = {}
    for key, shard in shards.items():
        if sum(len(k) + len(v) + 6 for k, v in shard.items()) <= SPLIT: save(f'w/{key}.json', shard); continue
        third = collections.defaultdict(dict)
        for w, ids in shard.items(): third[w[:3]][w] = ids
        os.makedirs(os.path.join(out, 'w', key))
        for k, part in third.items(): save(f'w/{key}/{k[2:]}.json' if len(k) > 2 else f'w/{k}.json', part)
        split[key] = ''.join(sorted(k[2:] for k in third if len(k) == 3))
    for key, shard in codes.items(): save(f'b/{key}.json', shard)
    if tag == 'ro':
        # 2 + item + weight + check digit: the item part leads to the product whatever its weight today. Shops reuse their
        # numbers and people write what they bought, so an item counts only when most of its names are about one product.
        V = collections.defaultdict(collections.Counter); names = collections.defaultdict(list); items_of = {}
        for i, p in enumerate(items):
            for code in p.codes:
                if len(code) == 13 and code[0] == '2' and check_digit(code): V[code[:7]][i] += 1
        for code, name in known:
            if code[:7] in V and len(code) == 13 and check_digit(code): names[code[:7]].append(name)
        for item, c in V.items():
            said = names[item] + [items[i].name for i, k in c.items() for _ in range(k)]
            agree, n = max((sum(alike(items[i].name, x) >= 0.5 for x in said), k, -i) for i, k in c.items())[::2]
            if 2 * agree > len(said): items_of[item] = -n
        save('v.json', items_of); print('coduri de cântar:', len(V), 'păstrate', len(items_of))
    save('meta.json', {'products': len(items), 'names': len(known), 'popular': len(top), 'chunk': CHUNK, 'source': SOURCE, 'split': split, 'cats': list(cats)})
    size = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(out) for f in fs); files = sum(len(fs) for _, _, fs in os.walk(out))
    print(f"{tag}: {len(items):,} produse, {sum(len(p.codes) for p in items) + len(known):,} coduri, {len(known):,} doar cu nume, {len(index):,} cuvinte, {len(split)} perechi împărțite, {files} fișiere, {size / 1e6:.0f} MB, {time.time() - t0:.0f}s", flush=True)


if __name__ == '__main__': main()
