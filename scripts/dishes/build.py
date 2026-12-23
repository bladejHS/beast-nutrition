# Romanian dishes, computed per 100 g cooked from home recipes with BLS ingredients: python build.py <foods.json> <out>
import json,re,sys,unicodedata
from dishes.ing import A
from dishes.recipes import R
K=('ENERCC','PROT625','CHO','FAT','FIBT','SUGAR','FASAT','NA')
B={r[1]:r for r in json.load(open('../bls/all-ro.json',encoding='utf8'))}
U={f[0]:f for f in json.load(open(sys.argv[1],encoding='utf8'))['foods']}
done={}; out=[]; bad=set(); cats={}
fold=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.lower()) if not unicodedata.combining(c))
def ing(k):
    if k.startswith('ro:'): return done[k[3:]]
    if k.startswith('usda:'):
        f=U[int(k[5:])]; return (dict(zip(K,(f[3],f[4],max(0,f[5]-f[7]),f[6],f[7],f[8],f[9],f[10]))),f[12])
    r=B.get(A.get(k,k))
    if not r: bad.add(k); return None
    return (r[3],r[4])
todo=list(R); order=[]
while todo:   # a dish may use another dish
    n=len(todo)
    for x in list(todo):
        if all(not k.startswith('ro:') or k[3:] in done for k in x[5]):
            cat,name,en,y,por,parts=x; tot=sum(parts.values())*y; v=dict.fromkeys(K,0.0); m=[0.0]*23; gap=[0.0]*23
            for k,g in parts.items():
                f=ing(k)
                if not f: continue
                for q in K: v[q]+=(f[0].get(q) or 0)*g/100
                for i,z in enumerate(f[1]):
                    if z is None: gap[i]+=g if k not in('apa','sare') else 0
                    else: m[i]+=z*g/100
            solid=sum(g for k,g in parts.items() if k not in('apa','sare'))
            v={q:v[q]/tot*100 for q in K}; m=[None if gap[i]>.1*solid or i==17 else m[i]/tot*100 for i in range(23)]
            done[name]=(v,m); order.append((x,v,m)); todo.remove(x)
    if len(todo)==n: print('nerezolvate',[t[1] for t in todo]); break
if bad: print('LIPSESC',sorted(bad)); sys.exit(1)
r1=lambda x:0 if x<.005 else round(x,1) if x>=10 else round(x,2)
clean=lambda x:int(x) if x==int(x) else x
for (cat,name,en,y,por,parts),v,m in order:
    e=4*v['PROT625']+4*v['CHO']+9*v['FAT']+2*v['FIBT']
    ci=cats.setdefault(cat,len(cats)); slug=re.sub(r'[^a-z0-9]+','-',fold(name)).strip('-')
    out.append([slug,name,en,ci,round(v['ENERCC']),*[clean(r1(v[q])) for q in K[1:7]],round(v['NA']),[None if z is None else clean(float(f'{z:.3g}')) for z in m],por])
    print(f"{name[:46]:46s} {v['ENERCC']:4.0f} kcal P {v['PROT625']:5.1f} C {v['CHO']:5.1f} G {v['FAT']:5.1f} fibre {v['FIBT']:4.1f} sare {v['NA']/400:4.2f} | regula {e:4.0f}")
assert len({x[0] for x in out})==len(out)
json.dump({'cats':list(cats),'foods':out},open(sys.argv[2],'w',encoding='utf8'),ensure_ascii=False,separators=(',',':')); print(len(out))
