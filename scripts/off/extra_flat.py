# Products that the parquet export leaves out, taken from the official table, in the same flat shape.
import pyarrow as pa, pyarrow.csv as pv, pyarrow.parquet as pq, pyarrow.compute as pc, glob, re, sys, collections
src,out=sys.argv[1:3]
import csv_names as N
C=['code','product_name','generic_name','brands','quantity','product_quantity','serving_size','serving_quantity','countries_tags','categories_tags','stores','last_modified_t','unique_scans_n','image_url','image_nutrition_url','owner','data_quality_errors_tags']
allc=pa.concat_arrays([pq.read_table(p,columns=['code'])['code'].combine_chunks() for p in sorted(glob.glob('../flat/part-0*.parquet'))])
rd=pv.open_csv(pa.CompressedInputStream(pa.OSFile(src),'zstd'),read_options=pv.ReadOptions(block_size=32<<20),parse_options=pv.ParseOptions(delimiter='\t',quote_char=False,escape_char=False,invalid_row_handler=lambda r:'skip'),
  convert_options=pv.ConvertOptions(include_columns=C+list(N.N.values()),column_types={k:pa.string() for k in C+list(N.N.values())},strings_can_be_null=True,null_values=[''],check_utf8=False))
keep=[]
for b in rd:
    m=pc.invert(pc.is_in(b.column(0),value_set=allc)); keep.append(pa.Table.from_batches([b]).filter(m))
t=pa.concat_tables(keep).to_pylist(); print(len(t))
def fl(v):
    try: return float(v) if v is not None else None
    except ValueError: return None
R=collections.defaultdict(list); tags=lambda s:[x for x in (s or '').split(',') if x]
for r in t:
    if not re.fullmatch(r'\d{6,14}',r['code'].lstrip('0') or 'x'): continue
    m=re.search(r'/front_([a-z]{2})\.',r['image_url'] or '') or re.search(r'/nutrition_([a-z]{2})\.',r['image_nutrition_url'] or ''); lang=m.group(1) if m else None
    nm=re.sub(r'\s+',' ',r['product_name'] or '').strip() or None
    v=dict(code=r['code'],lang=lang,name=nm,ro=nm if lang=='ro' else None,en=nm if lang=='en' else None,generic=re.sub(r'\s+',' ',r['generic_name'] or '').strip() or None,brand=r['brands'],quantity=r['quantity'],pq=fl(r['product_quantity']),pu=None,ss=r['serving_size'],sq=fl(r['serving_quantity']),
      countries=tags(r['countries_tags']),cats=tags(r['categories_tags']),stores=tags(r['stores']),per=None,nodata=False,err=tags(r['data_quality_errors_tags']),mod=int(r['last_modified_t'] or 0),scans=int(float(r['unique_scans_n'] or 0)),obsolete=False,imgs=[],nimg=[],src=[],owner=r['owner'])
    for k in N.NUM: v[k]=fl(r.get(N.N.get(k))) if k in N.N else None; v['s_'+k]=None; v['q_'+k]=None
    v['nurl']=r['image_nutrition_url']
    for k,x in v.items(): R[k].append(x)
nurl=R.pop('nurl'); sch=pq.read_schema('../flat/part-000.parquet')
tab=pa.table({f.name:pa.array(R[f.name],f.type) for f in sch}); pq.write_table(tab,out,compression='zstd'); print(tab.num_rows,'cu valori',pc.sum(pc.and_(pc.is_valid(tab['p']),pc.is_valid(tab['f']))).as_py())
ro=[(c,u) for c,u,ct,l,p in zip(R['code'],nurl,R['countries'],R['lang'],R['p']) if ('en:romania' in ct or l=='ro' or c.startswith('594'))]; print('România în felia lipsă',len(ro),'fără valori dar cu poză',sum(1 for (c,u),p in zip(ro,[x for x in range(len(ro))]) if u))
import json; json.dump(ro,open('../rows/extra_ro.json','w'))
