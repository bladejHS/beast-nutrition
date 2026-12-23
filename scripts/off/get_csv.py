import requests, os, sys, time
from concurrent.futures import ThreadPoolExecutor
U='https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.zst'; O='../off-csv2/en.products.csv.zst'
h=requests.head(U,timeout=60); n=int(h.headers['Content-Length']); et=h.headers['ETag']; step=16<<20; print(n,h.headers['Last-Modified'])
with open(O,'wb') as f: f.truncate(n)
def part(a):
    b=min(n,a+step)-1
    for k in range(8):
        try:
            r=requests.get(U,headers={'Range':f'bytes={a}-{b}','If-Match':et},timeout=120)
            if r.status_code==206 and len(r.content)==b-a+1:
                with open(O,'r+b') as f: f.seek(a); f.write(r.content)
                return b-a+1
        except requests.RequestException: pass
        time.sleep(1.5*(k+1))
    raise SystemExit(f'partea {a} nu s-a descărcat')
t=time.time()
with ThreadPoolExecutor(12) as ex: s=sum(ex.map(part,range(0,n,step)))
print('gata',s,s==n,f'{time.time()-t:.0f}s')
