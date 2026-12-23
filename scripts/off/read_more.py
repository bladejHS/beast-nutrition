# A second pass over photos the table reader did not settle, with the ways of label2. Usage: read_more.py <ocr.jsonl.gz> <first read.jsonl> <out.jsonl> [procs]
import orjson, sys, collections, time, label2, read_all
from concurrent.futures import ProcessPoolExecutor


def job(line):
    c, i, w = orjson.loads(line); r = None
    for f in (label2.flow, label2.across):
        try: r = f(w)
        except Exception as e: return orjson.dumps([c, i, len(w), {'exc': repr(e)}])
        if r: return orjson.dumps([c, i, len(w), r])
    return None


if __name__ == '__main__':
    t0 = time.time(); D = collections.Counter(); done = set()
    for l in open(sys.argv[2], 'rb'):
        c, i, n, r = orjson.loads(l)
        if r and 'exc' not in r and r['sure'] and r['strong'] and r['alt'] <= 2: done.add((c, str(i)))

    def todo():
        for l in read_all.lines(sys.argv[1]):
            a = l[:80].split(b'"')
            if (a[1].decode(), a[3].decode()) in done: continue
            yield l
    with ProcessPoolExecutor(int(sys.argv[4]) if len(sys.argv) > 4 else 3) as ex, open(sys.argv[3], 'wb') as o:
        for r in ex.map(job, todo(), chunksize=200):
            D['poze'] += 1
            if r: D['exc' if b'"exc"' in r else 'citite'] += 1; o.write(r + b'\n')
    print(sys.argv[1], dict(D), f'{time.time() - t0:.0f}s')
