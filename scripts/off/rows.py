# Decides, product by product, which values are kept. Usage: rows.py <flat dir> <reads.parquet> <out dir> [names.json]
# Flags: 1 the values do not add up, 2 values read from the label photo, 4 a value worked out from the others, 8 checked against the label photo
import pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq, glob, os, sys, re, html, json, collections, unicodedata, math
from concurrent.futures import ProcessPoolExecutor
EU={'en:'+c for c in 'france,italy,belgium,netherlands,poland,austria,czech-republic,portugal,bulgaria,hungary,greece,croatia,slovakia,serbia,moldova'.split(',')}
from decide import decide, fold, isnum
def tidy(s):
    s=html.unescape(html.unescape(s)); s=re.sub(r'<[^>]{1,20}>',' ',s); s=re.sub(r'[​-‏﻿‪-‮]','',s); s=re.sub(r'\s+',' ',s).strip(' ,.-;:/*"„”“\'')
    if s.upper()!=s or len(s)<4: return s
    return re.sub(r"[^\W\d_]+(['’][^\W\d_]+)?",lambda m:m.group(0).capitalize(),s.lower())
def good_name(s):
    if not s: return None
    s=tidy(s)[:90].strip()
    if len(s)<2 or re.fullmatch(r'[\d\s.,/x%g-]*',s) or re.search(r'\d{8,}',s) or s.lower() in ('unknown','none','null','test','xxx','n/a','product','produs','produit'): return None
    return s
def rnd(v,d=1): return None if v is None else round(v,d)
ML=re.compile(r'\d\s*(ml|cl|dl|l|litr\w*)\b',re.I)
def amount(q,text,unit=None):
    if not isnum(q) or not 0.5<=q<=5000: return 0,0
    return (int(q) if abs(q-round(q))<0.05 else round(q,1)),1 if (unit or '').lower() in ('ml','cl','l') or ML.search(text or '') else 0
def shelf(r):
    C=r['countries'] or []
    if 'en:romania' in C or r['ro'] or r['lang']=='ro' or (r['code'].startswith('594') and len(r['code'])==13): return 0
    if 'en:germany' in C: return 1
    if any(c in EU for c in C): return 2
    return 3
COLS=['code','lang','name','ro','en','generic','brand','quantity','pq','pu','ss','sq','countries','cats','stores','per','scans','mod','src','obsolete','imgs']+[a+b for a in ('','q_') for b in ('kcal','kj','e0','p','c','f','sf','sg','fb','salt','na')]+['alc','pol','ery']
def attach(t,rd):
    code=rd['code'].combine_chunks(); sub=rd.take(pc.index_in(t['code'].combine_chunks(),value_set=code))
    for k in rd.column_names:
        if k!='code': t=t.append_column(k,sub[k])
    return t
def one(a):
    path,reads,out,names=a; t=pq.read_table(path,columns=COLS); rd=pq.read_table(reads,filters=None) if isinstance(reads,str) else reads
    j=attach(t,rd); D=collections.Counter(); W=collections.Counter(); T=collections.defaultdict(list); names=json.load(open(names,encoding='utf8')) if names else {}; noname=[]
    for r in j.to_pylist():
        code=r['code'].lstrip('0'); s=shelf(r)
        if not re.fullmatch(r'\d{6,14}',code): D['cod invalid']+=1; continue
        v,why=decide(r)
        if v:
            v['sg']=v['sg'] if v['sg'] is not None and 0<=v['sg']<=v['c']+0.6 else None; v['sf']=v['sf'] if v['sf'] is not None and 0<=v['sf']<=v['f']+0.6 else None
            v['fb']=v['fb'] if v['fb'] is not None and 0<=v['fb']<=100 else None; v['na']=v['na'] if v['na'] is not None and 0<=v['na']<=40 else None
        W[(s,why)]+=1
        nm=good_name(r['ro']) or good_name(r['name']) or good_name(r['en']) or good_name(r['generic'])
        if v is None:
            if s==0 and nm: 
                T['code'].append(r['code']); T['shelf'].append(9); T['name'].append(nm); T['alt'].append(None); T['brand'].append(tidy((r['brand'] or '').split(',')[0])[:40]); T['cat'].append(None); T['vals'].append([]); T['size'].append(0); T['ml'].append(0); T['pack'].append(amount(r['pq'],r['quantity'],r['pu'])[0]); T['fl'].append(0); T['pop'].append(r['scans'] or 0); T['mod'].append(r['mod'] or 0); T['nn'].append(False)
            continue
        got=names.get(r['code']); nn=nm is None
        if nn and got: nm=good_name(got)
        if nn: noname.append([r['code'],(r['imgs'] or [None])[0]])
        alt=None
        for x in (r['name'],r['en']):
            x=good_name(x)
            if x and nm and fold(x)!=fold(nm): alt=x; break
        size,m1=amount(r['sq'],r['ss']); pack,m2=amount(r['pq'],r['quantity'],r['pu'])
        T['code'].append(r['code']); T['shelf'].append(s); T['name'].append((nm or '')+(' (preparat)' if why=='preparat' and nm else '')); T['alt'].append(alt); T['brand'].append(tidy((r['brand'] or '').split(',')[0])[:40]); T['cat'].append((r['cats'] or [None])[-1])
        T['vals'].append([rnd(v['k'],0),rnd(v['p']),rnd(v['c']),rnd(v['f']),rnd(v['fb']),rnd(v['sg']),rnd(v['sf']),None if v['na'] is None else round(v['na']*1000)])
        T['size'].append(size); T['ml'].append(m1 or m2); T['pack'].append(pack); T['fl'].append(v['fl']); T['pop'].append(r['scans'] or 0); T['mod'].append(r['mod'] or 0); T['nn'].append(nn)
    ty=dict(vals=pa.list_(pa.float32()),alt=pa.string(),cat=pa.string(),size=pa.float32(),pack=pa.float32())
    pq.write_table(pa.table({k:pa.array(x,ty.get(k)) for k,x in T.items()}),os.path.join(out,os.path.basename(path)),compression='zstd')
    return D,W,noname
if __name__=='__main__':
    flat,reads,out=sys.argv[1:4]; names=sys.argv[4] if len(sys.argv)>4 else None; os.makedirs(out,exist_ok=True)
    D=collections.Counter(); W=collections.Counter(); N=[]
    with ProcessPoolExecutor(int(os.environ.get('NP','4'))) as ex:
        for d,w,nn in ex.map(one,[(p,reads,out,names) for p in sorted(glob.glob(flat+'/part-*.parquet'))]): D+=d; W+=w; N+=nn
    print(dict(D))
    for s,n in enumerate(('RO','DE','EU','LUME')):
        k=sum(v for (a,b),v in W.items() if a==s and b not in ('fără valori','valori imposibile','toate zero','valori de umplutură')); print(n,k,{b:v for (a,b),v in sorted(W.items(),key=lambda x:-x[1]) if a==s})
    json.dump(N,open(os.path.join(out,'noname.json'),'w')); print('fără nume, cu valori:',len(N))
