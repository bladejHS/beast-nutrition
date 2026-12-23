# Reads the label text that Open Food Facts already extracted from product photos (open image dataset on AWS).
import asyncio, aiohttp, gzip, orjson, sys, time, json
src, out, conc = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv)>3 else 64
BASE='https://openfoodfacts-images.s3.eu-west-3.amazonaws.com/data/'
def folder(code):
    c=code.zfill(13); return f'{c[:3]}/{c[3:6]}/{c[6:9]}/{c[9:]}'
def slim(d):
    a=(d.get('responses') or [{}])[0].get('textAnnotations') or []
    if len(a)<2: return None
    w=[]
    for t in a[1:]:
        v=(t.get('boundingPoly') or {}).get('vertices') or []
        if len(v)!=4: continue
        w.append([t.get('description','')]+[c for p in v for c in (p.get('x',0),p.get('y',0))])
    return w
async def main():
    jobs=orjson.loads(open(src,'rb').read()); print(len(jobs),'imagini',flush=True)
    q=asyncio.Queue()
    for j in jobs: q.put_nowait(j)
    stat={'ok':0,'404':0,'err':0,'bytes':0,'empty':0}; t0=time.time()
    fh=gzip.open(out,'wb',compresslevel=3)
    async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(limit=conc,ttl_dns_cache=600),timeout=aiohttp.ClientTimeout(total=90)) as s:
        async def work():
            while True:
                try: code,img=q.get_nowait()
                except asyncio.QueueEmpty: return
                for k in range(5):
                    try:
                        async with s.get(f'{BASE}{folder(code)}/{img}.json.gz') as r:
                            if r.status in (403,404): stat['404']+=1; break
                            if r.status!=200: raise aiohttp.ClientError(str(r.status))
                            b=await r.read(); stat['bytes']+=len(b)
                            if b[:2]==b'\x1f\x8b': b=gzip.decompress(b)
                            w=slim(orjson.loads(b))
                            if w: fh.write(orjson.dumps([code,img,w])+b'\n'); stat['ok']+=1
                            else: stat['empty']+=1
                            break
                    except (aiohttp.ClientError,asyncio.TimeoutError,ValueError,OSError):
                        if k==4: stat['err']+=1
                        await asyncio.sleep(0.5*2**k)
        async def tell():
            while not q.empty():
                await asyncio.sleep(60); print(f"{q.qsize()} rămase {stat} {time.time()-t0:.0f}s",flush=True)
        t=asyncio.create_task(tell()); await asyncio.gather(*[work() for _ in range(conc)]); t.cancel()
    fh.close(); print('gata',stat,f'{time.time()-t0:.0f}s',flush=True)
asyncio.run(main())
