# Two more ways to read a label, for the photos where names and amounts do not stand on the same line:
# running text ("grasimi 31 g, din care acizi grasi saturati 11 g; glucide 0,6 g...") and tables laid out across the page.
# Both keep a reading only when the energy is printed twice (kJ and kcal) and the protein, carbohydrate and fat give it back.
import re, math, label
from label import RX, val, variants

ORDER = ('f', 'sf', 'c', 'sg', 'fb', 'p', 'salt')
RXK = dict(RX)
NUMB = r'\d{1,4}(?:[.,]\d{1,3})?'
PAIR = [re.compile(rf'(?<![\d.,])(?P<kj>\d{{2,4}}(?:[.,]\d{{1,2}})?)\s*(?:kj|k3|ki|k)\b[\s/|(;:,.\-]*(?P<kc>\d{{1,3}}(?:[.,]\d{{1,2}})?)\s*\)?\s*kcal'),
        re.compile(rf'(?<![\d.,])(?P<kc>\d{{1,3}}(?:[.,]\d{{1,2}})?)\s*kcal[\s/|(;:,.\-]*(?P<kj>\d{{2,4}}(?:[.,]\d{{1,2}})?)\s*\)?\s*kj'),
        re.compile(rf'(?:kj\s*[/|(]\s*kcal)\D{{0,12}}(?P<kj>\d{{2,4}}(?:[.,]\d{{1,2}})?)\s*[/|(;\-]+\s*(?P<kc>\d{{1,3}}(?:[.,]\d{{1,2}})?)(?!\s*g)'),
        re.compile(rf'(?:kcal\s*[/|(]\s*kj)\D{{0,12}}(?P<kc>\d{{1,3}}(?:[.,]\d{{1,2}})?)\s*[/|(;\-]+\s*(?P<kj>\d{{2,4}}(?:[.,]\d{{1,2}})?)(?!\s*g)')]
HUND = re.compile(r'(?<![\d.,])100\s*-?\s*(?:g|gr|gm|ml|г|мл|q)\b')
AMOUNT = re.compile(rf'(<\s*)?(?<![\w.,])({NUMB})\s*(kcal|kj|mg|ml|gr|g|г|%)?(?![\d])')


def pairs(s):
    out = []
    for rx in PAIR:
        for m in rx.finditer(s):
            kj, kc = val(m.group('kj')), val(m.group('kc'))
            if kc >= 8 and 3.98 <= kj / kc <= 4.40 and kc <= 930: out.append((m.start(), m.end(), kc, kj))
    out.sort(); keep = []
    for p in out:
        if not keep or p[0] >= keep[-1][1]: keep.append(p)
    return keep


def fits(kcal, f, c, p, fb, clean):
    hi = 4 * p + 4 * c + 9 * f + 2 * fb; miss = kcal - hi; tol = 1.5 + 0.02 * max(kcal, hi)
    up = tol + (0.02 * kcal if not fb else 0)
    if clean:
        if kcal < 60: up = max(up, 3.5)
        if not fb: up = max(up, 0.06 * kcal)
    return -tol <= miss <= up, abs(miss) / tol


def best(kcal, kj, A, full, why, strong=True):
    """The amounts found for each name, tried with the usual misreadings; None unless they give back the energy."""
    if not all(k in A for k in ('f', 'c', 'p')): return None
    g9 = sum(1 for t, u in A.values() if u in ('g', 'gr', 'г')) >= 2
    V = {k: variants(t, u, g9=g9) for k, (t, u) in A.items()}
    top = None
    for f in V['f']:
        for c in V['c']:
            for p in V['p']:
                if f[0] + c[0] + p[0] > 101: continue
                for fb in (V.get('fb') or [(0, 0)])[:2]:
                    alt = f[1] + c[1] + p[1]
                    ok, miss = fits(kcal, f[0], c[0], p[0], fb[0], alt == 0)
                    if not ok or (not strong and (alt or miss > 0.75)): continue
                    cost = 2 * miss + alt
                    if top is None or cost < top[0]: top = (cost, f, c, p, fb, alt, miss)
    if not top: return None
    _, f, c, p, fb, alt, miss = top
    low = lambda k, lim: next((x[0] for x in V.get(k, []) if x[0] <= lim + 0.15), None)
    return {'kcal': round(kcal, 1), 'kj': kj, 'p': p[0], 'c': c[0], 'f': f[0], 'sg': low('sg', c[0]), 'sf': low('sf', f[0]), 'fb': fb[0] if 'fb' in V else None, 'salt': low('salt', 30),
            'cost': round(top[0], 2), 'strong': strong, 'col': 0, 'cols': 1, 'miss': round(miss, 1), 'alt': alt, 'sure': True, 'why': why, 'ml': bool(re.search(r'100\s*(ml|мл)', full))}


def marks_of(s):
    """The names of the amounts, in the order they are printed; a longer name wins over the one inside it."""
    m = sorted((x.start(), x.end(), k) for k, rx in RX for x in rx.finditer(s)); keep = []
    for x in m:
        if keep and x[0] < keep[-1][1]:
            if x[1] - x[0] > keep[-1][1] - keep[-1][0]: keep[-1] = x
            continue
        if x[2] == 'f' and label.SUBFAT.search(s[max(0, x[0] - 14):x[0]]): continue
        keep.append(x)
    return keep


def flow(words):
    """Running text, in the order the text itself has."""
    toks = [label.mend(t) for t in label.prep(' '.join(w[0] for w in words)).split(' ')]
    s = ' '.join(toks)
    if label.US.search(s): return None
    if not HUND.search(s): return None
    E = pairs(s); strong = bool(E)
    if not E:
        # the energy readable only once: everything else has to be there, digit by digit
        one = [(m.start(), m.end(), val(m.group(1)), None) for m in re.finditer(rf'(?<![\d.,])({NUMB})\s*\)?\s*kcal', s) if 8 <= val(m.group(1)) <= 930 and val(m.group(1)) != 2000]
        if len({x[2] for x in one}) == 1: E = one[:1]
    if not E or len({round(e[2]) for e in E}) > 1: return None
    a, b, kcal, kj = E[0]
    for lo, hi in ((b, b + 900), (max(0, a - 500), b + 700)):
        seg = s[lo:hi]; M = marks_of(seg); A = {}
        if len({m[2] for m in M} & {'f', 'c', 'p'}) < 3: continue
        # each name followed by its own amount
        for i, (x, y, k) in enumerate(M):
            nxt = M[i + 1][0] if i + 1 < len(M) else min(len(seg), y + 60)
            if k in A or k in ('uf', 'pol', 'st', 'na'): continue
            q = AMOUNT.search(seg[y:min(nxt, y + 60)])
            if q and q.group(3) not in ('kcal', 'kj', '%', 'ml', 'mg'): A[k] = (q.group(2), q.group(3))
        r = best(kcal, kj, A, s, 'text', strong)
        if r and r['alt'] <= 1 and (sum(k in A for k in ('sf', 'sg', 'salt')) >= (1 if strong else 3)): return r
        if not strong or label.PORTION.search(s[max(0, a - 200):hi]): continue
        # all the names first, then all the amounts, in the same order
        for i in range(len(M)):
            run = [M[i]]
            for m in M[i + 1:]:
                if re.search(r'\d', seg[run[-1][1]:m[0]]): break
                run.append(m)
            names = []
            for m in run:
                if m[2] not in ('uf',) and (not names or names[-1] != m[2]): names.append(m[2])
            if len(names) < 5 or len(set(names)) != len(names) or names[0] != 'f': continue
            nums = [(q.group(2), q.group(3)) for q in AMOUNT.finditer(seg[run[-1][1]:run[-1][1] + 160]) if q.group(3) not in ('kcal', 'kj', '%', 'ml', 'mg')]
            if len(nums) < len(names): continue
            A = dict(zip(names, nums)); r = best(kcal, kj, A, s, 'insirate')
            if r and r['alt'] == 0 and r['sf'] is not None and r['sg'] is not None and 'salt' in A: return r
            break
    return None


def across(words):
    """A table with the names in a row and the amounts under them."""
    L = label.lines_of(words)
    if not L: return None
    T = []
    for l in L:
        s, pos = label.tokens(l); T.append((s, pos, sum(p[2] for p in l) / len(l), sorted(p[3] for p in l)[len(l) // 2]))
    full = ' \n '.join(t[0] for t in T)
    if label.US.search(full) or not HUND.search(full): return None
    H = sorted(t[3] for t in T)[len(T) // 2]; heads = []
    for i, (s, pos, y, h) in enumerate(T):
        for (a, b, k) in marks_of(s):
            if k in ('f', 'c', 'p', 'salt'): heads.append((i, k, (pos[a] + pos[b - 1]) / 2, y))
    # energies: on one line or one under the other
    kc = []; kj = []
    for i, (s, pos, y, h) in enumerate(T):
        for m in re.finditer(r'(?<![\d.,])(\d{1,4}(?:[.,]\d{1,2})?)\s*\)?\s*[(/|]?\s*(kcal|kj)', s):
            (kc if m.group(2) == 'kcal' else kj).append((val(m.group(1)), pos[m.start(1)], y))
    E = {(a[0], b[0]): a for a in kc for b in kj if a[0] >= 8 and 3.98 <= b[0] / a[0] <= 4.40}
    if len({round(k[0]) for k in E}) != 1: return None
    (kcal, kjv), at = next(iter(E.items()))
    for (i, _, x0, y0) in [h for h in heads if h[1] == 'f']:
        row = {'f': (x0, y0)}
        for (j, k, x, y) in heads:
            if k != 'f' and abs(y - y0) < 1.6 * H and x > x0 and (k not in row or abs(y - y0) < abs(row[k][1] - y0)): row[k] = (x, y)
        if not {'f', 'c', 'p'} <= set(row): continue
        xs = sorted((v[0], k) for k, v in row.items()); gap = min(b[0] - a[0] for a, b in zip(xs, xs[1:]))
        if gap < 2.5 * H or [k for _, k in xs][:3] not in (['f', 'c', 'p'],): continue
        cols = {k: [] for k in row}
        for (s, pos, y, h) in T:
            if not y0 + 0.4 * H < y < y0 + 11 * H: continue
            for m in AMOUNT.finditer(s):
                if m.group(3) in ('kcal', 'kj', '%', 'ml', 'mg'): continue
                x = pos[m.start(2)]; d, k = min((abs(x - v[0]), k) for k, v in row.items())
                if d < 0.75 * gap and not re.match(r'\s*[°%-]|\s*/\s*20\d\d', s[m.end():m.end() + 7]): cols[k].append((y, x, m.group(2), m.group(3)))
        A = {}
        for k, v in cols.items():
            v.sort()
            if v: A[k] = (v[0][2], v[0][3])
            if len(v) > 1 and k in 'fc': A['sf' if k == 'f' else 'sg'] = (v[1][2], v[1][3])
        r = best(kcal, kjv, A, full, 'lat')
        if r and r['alt'] <= 1 and not label.PORTION.search(full): return r
    return None


def read(words):
    """The reading of a label: the table first, then the two other layouts; the surest one wins."""
    r = label.solve(label.parse(words))
    if r and r['sure'] and r['strong'] and r['alt'] <= 2: return r
    for f in (flow, across):
        q = f(words)
        if q and (not r or not r['sure'] or q['alt'] < r['alt'] or not r['strong']): return q
    return r
