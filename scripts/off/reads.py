# One proven reading per product out of all its label photos. Usage: reads.py <out.parquet> <read.jsonl...>
import orjson, sys, collections, pyarrow as pa, pyarrow.parquet as pq
KEYS=['kcal','kj','p','c','f','sg','sf','fb','salt']
def tier(r):
    """A: energy printed twice (kJ and kcal), every digit as printed. B: a "g" read as 9 was put right. C: weaker, only for products with no values."""
    a=r['alt']
    if not r['sure']: return 'D'
    if r['strong'] and a==0: return 'A'
    if r['strong'] and a<=2: return 'B'
    if (r['strong'] and a==3) or (not r['strong'] and a<=2 and r['why'] in ('una','prima','text')): return 'C'
    return 'D'
def close(a,b): return all(abs(a[k]-b[k])<=max(0.25,0.03*abs(a[k])) for k in 'pcf') and abs(a['kcal']-b['kcal'])<=max(4,0.03*a['kcal'])
def main(out,files):
    R=collections.defaultdict(list)
    for f in files:
        for l in open(f,'rb'):
            c,i,n,r=orjson.loads(l)
            if not r or 'exc' in r: continue
            t=tier(r)
            if t!='D': R[c].append((t,-(int(i) if i.isdigit() else 0),r))
    T=collections.defaultdict(list); D=collections.Counter()
    for c,v in R.items():
        # the newest photo of the best tier, unless most of the others agree on something else
        v.sort(key=lambda x:(x[0],x[1])); top=[x for x in v if x[0]==v[0][0]]
        best=max(top,key=lambda x:(sum(close(x[2],y[2]) for y in top),x[1]*-1)) if len(top)>2 else top[0]
        r=best[2]; D[best[0]]+=1
        T['code'].append(c); T['r_tier'].append(best[0]); T['r_ml'].append(bool(r['ml'])); T['r_n'].append(sum(close(r,y[2]) for y in v))
        for k in KEYS: T['r_'+k].append(None if r.get(k) is None else float(r[k]))
    pq.write_table(pa.table({k:pa.array(v,pa.float32()) if k.startswith('r_') and k[2:] in KEYS else pa.array(v) for k,v in T.items()}),out,compression='zstd')
    print(len(R),dict(D))
if __name__=='__main__': main(sys.argv[1],sys.argv[2:])
