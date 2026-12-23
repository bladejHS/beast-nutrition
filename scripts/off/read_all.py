# Reads every label of a file and keeps, for each photo, the values it could prove.
import gzip, orjson, sys, collections, time, label, zlib
from concurrent.futures import ProcessPoolExecutor
def job(line):
    c,i,w=orjson.loads(line)
    try: r=label.solve(label.parse(w))
    except Exception as e: r={'exc':repr(e)}
    return orjson.dumps([c,i,len(w),r]) if r else None
def lines(p):
    with gzip.open(p) as fh:
        try:
            for l in fh: 
                if l.endswith(b'\n'): yield l
        except (EOFError,zlib.error): return
if __name__=='__main__':
    t0=time.time(); D=collections.Counter()
    with ProcessPoolExecutor(int(sys.argv[3]) if len(sys.argv)>3 else 5) as ex, open(sys.argv[2],'wb') as o:
        for r in ex.map(job,lines(sys.argv[1]),chunksize=200):
            D['poze']+=1
            if r: D['citite']+=1; o.write(r+b'\n')
    print(sys.argv[1],dict(D),f'{time.time()-t0:.0f}s')
