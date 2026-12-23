import json,glob,pyarrow.parquet as pq
N=json.load(open('../rows/v3/noname.json')); want={c for c,_ in N}; J=[]
for p in sorted(glob.glob('../flat/part-*.parquet')):
    t=pq.read_table(p,columns=['code','imgs'])
    for c,i in zip(t['code'].to_pylist(),t['imgs'].to_pylist()):
        if c in want and i: J.append([c,min(i,key=lambda k:int(k) if k.isdigit() else 999)])
json.dump(J,open('../rows/noname_jobs.json','w')); print(len(J))
