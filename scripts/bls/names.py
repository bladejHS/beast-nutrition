# Romanian name of every BLS food: base name (ro_<letter>.txt, same order as the bases) plus its states in the right gender
import json,collections,re,os
from bls.states import split,S
from bls.ro_B import ro as bread
D=os.path.dirname(os.path.abspath(__file__)); G='mfMF'
FL={'chocolate':'ciocolată','vanilla':'vanilie','nut':'nuci','caramel':'caramel','coffee':'cafea','fruit':'fructe'}
def ice(b):
    f=[FL[x.strip()] for x in re.search(r'\((.*?)\)',b)[1].split(',')]
    s='Înghețată asortată ('+', '.join(f)+')'
    if 'egg liqueur' in b: s+=' cu lichior de ouă'
    if 'waffle cone' in b: s+=' la cornet'
    return s,'f'
def load():
    B=json.load(open(D+'/../../bls/bls.json',encoding='utf8')); by=collections.defaultdict(dict)
    for r in B:
        b,t=split(r['Food name']); by[r['BLS Code'][0]].setdefault(b,len(by[r['BLS Code'][0]]))
    T={}
    for k,bases in by.items():
        if k=='B': T[k]=[bread(b) for b in bases]; continue
        L=[l.rstrip('\n') for l in open(f'{D}/ro_{k}.txt',encoding='utf8')]; assert len(L)==len(bases),(k,len(L),len(bases))
        T[k]=[ice(b) if l=='@' else tuple(l.rsplit('|',1)) for l,b in zip(L,bases)]
        for n,g in T[k]: assert g in G,(k,n,g)
    out=[]
    for r in B:
        k=r['BLS Code'][0]; b,t=split(r['Food name']); n,g=T[k][by[k][b]]
        # "with skin, fried (oven), drained": the way of cooking stays last, the kind of piece first
        out.append((r,', '.join([n]+[S[x].split('|')[G.index(g)] for x in t])))
    return out
