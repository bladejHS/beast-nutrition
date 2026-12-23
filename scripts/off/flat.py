# One flat row per product: names, pack, values as printed, photos of the label. No judgement here, only reshaping.
import pyarrow as pa, pyarrow.parquet as pq, glob, os, sys, re
from concurrent.futures import ProcessPoolExecutor
NUM={'kcal':'energy-kcal','kj':'energy-kj','e0':'energy','p':'proteins','c':'carbohydrates','f':'fat','sf':'saturated-fat','sg':'sugars','fb':'fiber','salt':'salt','na':'sodium','alc':'alcohol','pol':'polyols','ery':'erythritol','st':'starch'}
def flt(v):
    try: return None if v is None else float(v)
    except (TypeError,ValueError): return None
def one(p):
    t=pq.read_table(p); out={k:[] for k in ['code','lang','name','ro','en','generic','brand','quantity','pq','pu','ss','sq','countries','cats','stores','per','nodata','err','mod','scans','obsolete','imgs','nimg','src','owner']}
    for k in NUM: out[k]=[]; out['s_'+k]=[]; out['q_'+k]=[]
    for r in t.to_pylist():
        names={}
        for x in r['product_name'] or []:
            s=re.sub(r'\s+',' ',(x['text'] or '')).strip()
            if s: names.setdefault(x['lang'],s)
        gen={}
        for x in r['generic_name'] or []:
            s=re.sub(r'\s+',' ',(x['text'] or '')).strip()
            if s: gen.setdefault(x['lang'],s)
        out['code'].append((r['code'] or '').strip()); out['lang'].append(r['lang'])
        main=names.get('main') or next((v for k,v in names.items()),None)
        out['name'].append(main); out['ro'].append(names.get('ro')); out['en'].append(names.get('en')); out['generic'].append(gen.get('ro') or gen.get('main') or next(iter(gen.values()),None))
        out['brand'].append(r['brands']); out['quantity'].append(r['quantity']); out['pq'].append(flt(r['product_quantity'])); out['pu'].append(r['product_quantity_unit']); out['ss'].append(r['serving_size']); out['sq'].append(flt(r['serving_quantity']))
        out['countries'].append(r['countries_tags'] or []); out['cats'].append(r['categories_tags'] or []); out['stores'].append(r['stores_tags'] or [])
        out['per'].append(r['nutrition_data_per']); out['nodata'].append(bool(r['no_nutrition_data'])); out['err'].append(r['data_quality_errors_tags'] or [])
        out['mod'].append(r['last_modified_t']); out['scans'].append(r['unique_scans_n'] or 0); out['obsolete'].append(bool(r['obsolete']))
        im=r['images'] or []
        out['imgs'].append([i['key'] for i in im if i['key'].isdigit()]); out['nimg'].append(sorted({str(i['imgid']) for i in im if i['key'].startswith('nutrition') and i['imgid'] is not None}))
        out['src'].append([s for s in (r['data_sources_tags'] or []) if s.startswith(('producer','database'))]); out['owner'].append(r['owner'])
        n={x['name']:x for x in r['nutriments'] or []}
        for k,o in NUM.items():
            x=n.get(o) or {}
            out[k].append(x.get('100g')); out['s_'+k].append(x.get('serving')); out['q_'+k].append(x.get('prepared_100g'))
    typ={k:pa.float32() for k in out if k in NUM or k[:2] in('s_','q_')}; typ.update(pq=pa.float64(),sq=pa.float64(),mod=pa.int64(),scans=pa.int32())
    tab=pa.table({k:pa.array(v,typ[k]) if k in typ else pa.array(v) for k,v in out.items()})
    pq.write_table(tab,'../flat/'+os.path.basename(p),compression='zstd'); return tab.num_rows
if __name__=='__main__':
    n=0
    with ProcessPoolExecutor(6) as ex:
        for x in ex.map(one,sorted(glob.glob('../off-parquet/part-*.parquet'))): n+=x
    print(n,'rânduri')
