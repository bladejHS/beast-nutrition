import pyarrow.parquet as pq, numpy as np, glob, json, collections, check
D=collections.Counter(); P0=[];P1=[];P2=[];P3=[]
done=set()
import gzip
for fn in ('ro','truth'):
    for line in gzip.open(f'../ocr/{fn}.jsonl.gz'): done.add(line[2:line.index(b'"',2)].decode())
A=lambda t,c: t[c].to_numpy(zero_copy_only=False).astype('float64')
for f in sorted(glob.glob('../flat/part-*.parquet')):
    t=pq.read_table(f,columns=['code','nimg','kcal','kj','e0','p','c','f','fb','alc','pol','ery','sg','sf','scans','obsolete','nodata'])
    k,alt=check.energy(A(t,'kcal'),A(t,'kj'),A(t,'e0')); p,c,ff,fb=A(t,'p'),A(t,'c'),A(t,'f'),A(t,'fb')
    st,m=check.status(k,p,c,ff,fb,A(t,'alc'),A(t,'pol'),A(t,'ery')); full=~(np.isnan(k)|np.isnan(p)|np.isnan(c)|np.isnan(ff))
    zero=full&(p==0)&(c==0)&(ff==0); sg,sf=A(t,'sg'),A(t,'sf'); odd=(np.nan_to_num(sg)>c+0.6)|(np.nan_to_num(sf)>ff+0.6)
    both=~np.isnan(A(t,'kcal'))&~np.isnan(alt); clash=both&(np.abs(alt-k)>np.maximum(6,0.05*np.maximum(alt,k)))
    codes=t['code'].to_pylist(); im=t['nimg'].to_pylist(); sc=np.nan_to_num(A(t,'scans'))
    for i in range(len(codes)):
        if not im[i]: 
            if full[i]: D['valori fara poza: stare %d'%st[i]]+=1
            continue
        g=list(dict.fromkeys(im[i]))
        if not full[i]: 
            D['fara valori']+=1
            if codes[i] not in done: P0.append([codes[i],g[:3],int(sc[i])])
        elif st[i]>=1 or zero[i] or odd[i] or clash[i]:
            D['contradictorii: stare %d'%st[i]]+=1
            if codes[i] not in done: P1.append([codes[i],g[:2],int(sc[i])])
        else:
            D['in regula']+=1
            if codes[i] in done: continue
            (P2 if sc[i]>=1 else P3).append([codes[i],g[:1],int(sc[i])])
for P in (P0,P1,P2,P3): P.sort(key=lambda x:-x[2])
for n,P in (('p0',P0),('p1',P1),('p2',P2),('p3',P3)):
    J=[[c,i] for c,g,_ in P for i in g]; json.dump(J,open(f'jobs_{n}.json','w')); print(n,len(P),'produse',len(J),'poze')
for k,v in sorted(D.items()): print(v,k)
