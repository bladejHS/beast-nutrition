import io, sys, requests, pyarrow.parquet as pq
URL='https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/food.parquet'
class R(io.RawIOBase):
    def __init__(s,url):
        s.s=requests.Session(); s.url=url
        r=s.s.get(url,headers={'Range':'bytes=0-0'},timeout=60); r.raise_for_status()
        s.size=int(r.headers['Content-Range'].split('/')[1]); s.pos=0; s.final=r.url
    def readable(s): return True
    def seekable(s): return True
    def seek(s,o,w=0):
        s.pos = o if w==0 else s.pos+o if w==1 else s.size+o; return s.pos
    def tell(s): return s.pos
    def read(s,n=-1):
        if n<0: n=s.size-s.pos
        if n==0: return b''
        r=s.s.get(s.url,headers={'Range':f'bytes={s.pos}-{s.pos+n-1}'},timeout=300); r.raise_for_status()
        s.pos+=len(r.content); return r.content
if __name__=='__main__':
    f=pq.ParquetFile(R(URL))
    m=f.metadata
    print(m.num_rows,'rows',m.num_row_groups,'groups',m.created_by)
    sizes={}
    for g in range(m.num_row_groups):
        rg=m.row_group(g)
        for c in range(rg.num_columns):
            cc=rg.column(c); k=cc.path_in_schema; sizes[k]=sizes.get(k,0)+cc.total_compressed_size
    for k,v in sorted(sizes.items(),key=lambda x:-x[1]): print(f'{v/1e6:9.1f} MB  {k}')
    print(f.schema_arrow)
