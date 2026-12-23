# Reads only the needed columns of the official Open Food Facts parquet (daily export) by byte ranges and saves them in local parts.
import io, os, sys, time, threading, concurrent.futures as cf
import requests, pyarrow as pa, pyarrow.parquet as pq
sys.path.insert(0, sys.argv[2])
from hf import R, URL
OUT=sys.argv[1]
COLS=['code','lang','product_name','generic_name','brands','quantity','product_quantity','product_quantity_unit','serving_size','serving_quantity','countries_tags','categories_tags','stores_tags','nutriments','nutrition_data_per','no_nutrition_data','data_quality_errors_tags','data_quality_warnings_tags','data_sources_tags','last_modified_t','created_t','unique_scans_n','scans_n','obsolete','images','owner']
PER=100  # row groups per local part
root=R(URL); pf=pq.ParquetFile(root); meta=pf.metadata
schema_names=set(pf.schema_arrow.names)
COLS=[c for c in COLS if c in schema_names]
print('coloane', COLS, flush=True)
idx=[i for i in range(meta.num_columns) if meta.schema.column(i).path.split('.')[0] in COLS and '.sizes.' not in meta.schema.column(i).path]
lock=threading.Lock(); signed={'url':None,'t':0}
def link(force=False):
    with lock:
        if force or not signed['url'] or time.time()-signed['t']>1500:
            r=requests.head(URL,allow_redirects=False,timeout=60); signed['url']=r.headers['Location']; signed['t']=time.time()
        return signed['url']
local=threading.local()
def sess():
    if not hasattr(local,'s'): local.s=requests.Session()
    return local.s
def get(a,b):
    for k in range(8):
        try:
            r=sess().get(link(k>1),headers={'Range':f'bytes={a}-{b-1}'},timeout=120)
            if r.status_code==206 and len(r.content)==b-a: return r.content
        except requests.RequestException: pass
        time.sleep(1+k*2)
    raise RuntimeError(f'range {a}-{b}')
class Sparse(io.RawIOBase):
    def __init__(s,size,foot_at,foot): s.size=size; s.parts=[(foot_at,foot)]; s.pos=0
    def readable(s): return True
    def seekable(s): return True
    def seek(s,o,w=0): s.pos=o if w==0 else s.pos+o if w==1 else s.size+o; return s.pos
    def tell(s): return s.pos
    def read(s,n=-1):
        if n<0: n=s.size-s.pos
        for a,d in s.parts:
            if a<=s.pos and s.pos+n<=a+len(d):
                o=s.pos-a; s.pos+=n; return d[o:o+n]
        raise IOError(f'gap at {s.pos}+{n}')
size=root.size
root.seek(size-8); tail=root.read(8); flen=int.from_bytes(tail[:4],'little'); foot_at=size-8-flen; root.seek(foot_at); foot=root.read(flen+8)
names=[c for c in COLS]
def ranges(g):
    rg=meta.row_group(g); rs=[]
    for i in idx:
        c=rg.column(i); a=c.dictionary_page_offset if c.has_dictionary_page and c.dictionary_page_offset else c.data_page_offset
        a=min(a,c.data_page_offset); rs.append((a,a+c.total_compressed_size))
    rs.sort(); out=[list(rs[0])]
    for a,b in rs[1:]:
        if a-out[-1][1]<=60_000: out[-1][1]=max(out[-1][1],b)
        else: out.append([a,b])
    return out
leaf=[meta.schema.column(i).path for i in idx]
def part(p):
    path=os.path.join(OUT,f'part-{p:03d}.parquet')
    if os.path.exists(path): return 0
    tabs=[]; got=0
    sp=Sparse(size,foot_at,foot); f=pq.ParquetFile(sp,metadata=meta)
    for g in range(p*PER,min((p+1)*PER,meta.num_row_groups)):
        data=[(a,get(a,b)) for a,b in ranges(g)]; got+=sum(len(d) for _,d in data)
        sp.parts=[(foot_at,foot)]+data
        tabs.append(f.read_row_group(g,columns=leaf))
    t=pa.concat_tables(tabs); pq.write_table(t,path+'.tmp',compression='zstd'); os.replace(path+'.tmp',path); return got
if __name__=='__main__':
    n=(meta.num_row_groups+PER-1)//PER; t0=time.time(); tot=0; done=0
    print(meta.num_rows,'produse,',n,'părți',flush=True)
    with cf.ThreadPoolExecutor(12) as ex:
        for r in cf.as_completed([ex.submit(part,p) for p in range(n)]):
            tot+=r.result(); done+=1; print(f'{done}/{n}  {tot/1e6:.0f} MB  {time.time()-t0:.0f}s',flush=True)
