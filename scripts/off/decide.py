# Decides which values of a product can be trusted, from what people typed and from what was read on its label photo.
# Flags: 1 the values do not add up, 2 read from the label photo, 4 one value worked out from the others, 8 typed values equal to the label photo
import re, unicodedata, functools
ALCOHOL=re.compile(r'alcoholic|\bbeers?\b|\bwines?\b|liquor|liqueur|\bspirits?\b|vodka|whisk|\brums?\b|\bgins?\b|ciders?\b|champagne|cocktail',re.I)
NOALC=re.compile(r'non-alcoholic|alcohol-free|unfermented|vinegar',re.I)
ALCNAME=re.compile(r'\b(bere|beer|bier|biere|birra|cerveza|vin|wine|wein|vino|lichior|liquor|liqueur|likor|vodka|whisk\w*|rom|rum|gin|tuica|palinca|coniac|cognac|brandy|sampanie|champagne|prosecco|cider|cidre|sekt)\b',re.I)
LIGHT=re.compile(r'\b(zero|sugar.?free|no sugar|fara zahar|ohne zucker|zuckerfrei\w*|sans sucres?|senza zucchero|sin azucar|light|diet|keto|low carb|stevia|erythrit\w*|eritritol|xylit\w*|maltitol|polyol\w*|shirataki|konjac|gum|guma|kaugummi|chewing|protein bar|baton proteic)\b',re.I)
LIGHTCAT=re.compile(r'sugar-free|chewing-gum|sweetener|protein-bar|low-sugar|diet|konjac|sugar-substitute',re.I)
FIBROUS=re.compile(r'cocoa|bran\b|seeds?\b|chia|flax|psyllium|spice|herb|mushroom|legume|bean|lentil|pea\b|peas\b|coffee|carob|nuts?\b|crispbread|rye|whole|fibre|fiber|cereal|flour|chocolate|dried|tea|vegetable|bread|berr|avocado|olive|hummus|soup|artichoke',re.I)
ACID=re.compile(r'vinegar|lemon|lime|juice|pickle|fruit|vegetable|sauerkraut|tomato|condiment|sauce|beverage|drink|tea|coffee|mustard|kefir|yogurt|gherkin|capers|caper\b',re.I)
DRINK=re.compile(r'\b(beverages?|drinks?|sodas?|waters?|teas?|infusions?|coffees?)\b',re.I)
JUICE=re.compile(r'juice|nectar|smoothie|milk',re.I)
WATER=re.compile(r'en:(?:spring-|mineral-|natural-mineral-|carbonated-|drinking-)?waters?\b',re.I)
ZERO=re.compile(r"waters?\b|teas?\b|infusion|sweetener|salts?\b|vinegar|diet|sugar-free|unsweetened|energy-drink|sodas?\b|colas?\b|supplement|vitamin|coffee",re.I)
ZERONAME=re.compile(r'\b(apa|water|wasser|eau|acqua|agua|ceai|tea|tee|the|te|cafea|coffee|kaffee|cafe|caffe|zero|light|diet|sugar.?free|zuckerfrei|sare|salt|salz|sel|sale|sal|otet|essig|vinaigre|aceto|stevia|sussstoff|sweetener|indulcitor|erythrit\w*|eritritol|vinagre|vinegar|azijn|ocet|no sugar|citrullin\w*|bicarbonat|electrolyt\w*|vitamin\w*|magnesium|creatin\w*|mineral\w*)\b',re.I)
MAKER=('producer','database-codeonline','database-equadis','database-gdsn','database-agena')
def fold(s): return ''.join(c for c in unicodedata.normalize('NFD',s.lower()) if not unicodedata.combining(c))
def isnum(v): return v is not None and v==v and abs(v)<1e6
def short(v,d=2): return abs(v*10**d-round(v*10**d))<1e-4*max(1,abs(v))
def typed(v,sq):
    """Printed amounts have at most two decimals, per 100 g or per serving (then the serving size gives them back)."""
    if v is None: return None
    if short(v): return True
    if sq and 0<sq<5000:
        x=v*sq/100
        if abs(x*1000-round(x*1000))<2e-5*max(1,abs(x*1000)): return True
    return False
@functools.lru_cache(200000)
def weight(vals):
    """The serving that turns every amount into a round number, when its size was not kept; None when there is none."""
    v=[x for x in vals if x]
    if not v: return 0
    if len(v)==1: return None
    for w in (28.35,28.3495,113.4,85.05,226.8,*range(1,1001 if len(v)>2 else 251)):
        t=0.01 if w in (28.35,28.3495,113.4,85.05,226.8) else 0.004
        if all(abs(x*w/50-round(x*w/50))<t+1e-6*x*w for x in v): return w
    return None
def step(v):
    """How far the printed number may be from the measured one."""
    return 0.5 if abs(v-round(v))<1e-6 and v>=10 else 0.05 if abs(v*10-round(v*10))<1e-6 and v>=0.6 else 0.5 if abs(v-round(v))<1e-6 and v>0 else 0.05
class Food:
    def __init__(s,p,c,f,fb,pol,ery,cats,light,alcoholic,extra,twice): s.p,s.c,s.f,s.fb,s.pol,s.ery,s.cats,s.light,s.alc,s.extra,s.twice=p,c,f,fb,pol,ery,cats,light,alcoholic,extra,twice
    def range(s):
        z=lambda v:0 if v<=0.5 else v                    # "<0,5" is typed as 0.5
        fb=s.fb or 0; lo=4*z(s.p)+4*z(s.c)+9*z(s.f)-(4*fb if fb<=s.c+0.5 else 0)-1.6*min(s.pol,s.c)-4*min(s.ery,s.c)
        return max(lo,0),4*s.p+4*s.c+9*s.f+2*min(fb,100)
    def fit(s,k):
        """0 the energy agrees with the macros, 1 roughly, 2 not at all."""
        lo,hi=s.range(); up,down=k-hi,lo-k; r=max(k,hi); tol=max(2.5+4*step(s.p)+4*step(s.c)+9*step(s.f),0.045*r,s.extra)
        if up<=tol and down<=tol: return 0
        if up>0:
            rest=max(0,100-s.p-s.c-s.f)
            if s.alc and k<=330: return 0
            if s.fb is None and up<=tol+2*min(rest,8,0.12*r): return 0
            if s.fb is None and FIBROUS.search(s.cats) and s.p+s.c+s.f>=25 and up<=tol+2*min(rest,45): return 0 if s.twice else 1
            if k<=60 and s.p+s.c+s.f<=16 and up<=(20 if s.twice else 9) and (s.twice or ACID.search(s.cats)): return 0
        elif s.light and k>=4*s.p+9*s.f-6: return 0
        m=max(up,down); return 1 if m<=max(10,0.12*r,s.extra*1.4) else 2
    def exact(s,k):
        lo,hi=s.range(); return max(k-hi,lo-k)<=max(1.5,0.05*max(k,hi))
def close(a,b): return all(abs(x-y)<=max(0.3,0.035*abs(y)) for x,y in zip(a[1:],b[1:])) and abs(a[0]-b[0])<=max(5,0.035*b[0])
def decide(r):
    n=lambda k:float(r[k]) if isnum(r[k]) else None
    sq=n('sq'); kc,kj=n('kcal'),n('kj') if isnum(r['kj']) else n('e0'); p,c,f=n('p'),n('c'),n('f'); fb,sg,sf=n('fb'),n('sg'),n('sf')
    na=n('na') if isnum(r['na']) else (n('salt')/2.5 if isnum(r['salt']) else None); alc,pol,ery=n('alc') or 0,n('pol') or 0,n('ery') or 0; ready=False
    # Open Food Facts fills gaps with amounts it works out from the ingredient list (alcohol and polyols come along): those are not label values
    if r['alc'] is not None and r['pol'] is not None:
        if None not in (p,c,f):
            ty=[typed(x,sq) for x in (p,c,f)]
            if not all(ty):
                one=weight(tuple(x for x in (kc,p,c,f) if x is not None))
                if one: sq=sq or one
                elif sum(ty)<=1 or kc is None or not typed(kc,sq): p=c=f=kc=kj=None
                else: p,c,f=[x if t else None for x,t in zip((p,c,f),ty)]
            elif kc is not None and kc>2 and not typed(kc,sq) and not (kj is not None and short(kj,1)) and not all(x>=10 or short(x,1) for x in (p,c,f)): p=c=f=kc=kj=None
        if fb is not None and (fb==0 or not short(fb,1)): fb=None
        if sg is not None and not typed(sg,sq): sg=None
        if sf is not None and not typed(sf,sq): sf=None
        if na is not None and not (typed(na*2.5,sq) or short(na,4)): na=None
        alc=0 if alc<1.2 else alc; pol=pol if short(pol,1) else 0
    if p is None and c is None and f is None and None not in (n('q_p'),n('q_c'),n('q_f')):
        p,c,f,kc,kj=n('q_p'),n('q_c'),n('q_f'),n('q_kcal'),n('q_kj') if isnum(r['q_kj']) else n('q_e0'); fb,sg,sf,na,ready=n('q_fb'),n('q_sg'),n('q_sf'),n('q_na'),True
    cats=' '.join(r['cats'] or []); nm=fold(' '.join(x for x in (r['ro'],r['name'],r['en'],r['generic']) if x))
    alcoholic=(alc>=1.2 or bool(ALCOHOL.search(cats)) or bool(ALCNAME.search(nm))) and not NOALC.search(cats)
    light=bool(LIGHT.search(nm)) or bool(LIGHTCAT.search(cats)) or pol>0 or ery>0
    whole=None not in (p,c,f)
    if whole and p==c==f==sg==sf and p>=1: return None,'valori de umplutură'   # the form was filled with the same number everywhere
    # a serving in whole grams (labels of the United States) leaves wide rounding once turned into 100 g
    rough=r['per']=='serving' or r['code'].startswith('00') or any(x is not None and not short(x) for x in (p,c,f)); w=sq if sq and sq>0 else (weight(tuple(x for x in (kc,p,c,f) if x is not None)) or 60) if rough and whole else None
    extra=min(60,650/w) if rough and w else 0.0; broken=whole and (p+c+f>(100+max(5,min(12,150/w)) if rough and w else 105) or min(p,c,f)<0)
    worked=whole and kj is not None and (abs(kj-(17*(p+c)+37*f+8*(n('fb') or 0)))<1.2 or abs(kj-(17*(p+c)+37*f))<1.2)
    own=kj is not None and kc is not None and abs(kj-kc*4.184)>0.6 and not worked; twice=own and kc>0 and 3.95<=kj/kc<=4.42; turned=own and kj>0 and 3.95<=kc/kj<=4.42
    out=lambda k,p,c,f,fl:dict(k=k,p=p,c=c,f=f,fb=fb,sg=sg,sf=sf,na=na,fl=fl)
    K=None; st=9; fl=0; food=None
    if whole and not broken:
        food=Food(p,c,f,fb,pol,ery,cats,light,alcoholic,extra,twice); seen=[k for k in (kc,None if kj is None or worked else kj/4.184) if k is not None and 0<=k<=930]; lo,hi=food.range()
        for k in seen:
            if food.fit(k)==0: K,st=k,0; break
        if K is None and not alcoholic and hi>=12:            # kcal and kJ typed in each other's place
            swap=[kj] if turned else [kj] if own and not twice and not light else [kc/4.184]+([kc*4.184] if not short(kc,1) and abs(kc*4.184-round(kc*4.184))<0.15 else []) if kc and not own and not light else []
            for k in swap:
                if 0<=k<=930 and (food.exact(k) or (fb is None and k<kc and hi<=k<=1.28*hi+2)): K,st,fl=k,0,4; break
        if K is None:
            for k in seen:
                if food.fit(k)==1: K,st=k,1; break
        if K is None:
            top=max(seen,default=None)
            if top is None or top<=2:
                if top is not None and WATER.search(cats): p=c=f=K=0.0; sg=sf=fb=None; st=0
                elif hi>6: K,st,fl=hi,0,4
                else: K,st=max(0.0,top or 0.0),0
            elif top<0.35*lo and not twice and not light: K,st,fl=hi,2,4      # the energy of a small portion next to macros per 100 g
            else: K,st=seen[0],2
    if r['r_tier']:
        g=lambda k:float(r['r_'+k]) if isnum(r['r_'+k]) else None; t=r['r_tier']
        lab=(g('kcal'),g('p'),g('c'),g('f')); salt=g('salt'); lna=None if salt is None else salt/2.5; base=(K,p,c,f) if K is not None else None
        if base and close(base,lab):
            pick=lambda a,b,top:a if a is not None and a<=top+0.3 else b
            return dict(k=lab[0],p=p,c=c,f=f,fb=fb if fb is not None else g('fb'),sg=pick(sg,g('sg'),c),sf=pick(sf,g('sf'),f),na=na if na is not None and na<=40 else lna,fl=8 if t in 'AB' else 0),'confirmat'
        clean=st==0 and not fl and not (sg is not None and sg>c+0.6) and not (sf is not None and sf>f+0.6); maker=any(s.startswith(MAKER) for s in r['src'] or [])
        if (t=='A' and not (clean and maker)) or (t=='B' and not clean) or (t=='C' and (base is None or st==2)):
            return dict(k=lab[0],p=lab[1],c=lab[2],f=lab[3],fb=g('fb'),sg=g('sg'),sf=g('sf'),na=lna,fl=2),'eticheta corectat' if whole else 'eticheta noua'
    if not whole: return gap(p,c,f,fb,sg,sf,kj if turned else kc if kc is not None else None if kj is None else kj/4.184,cats,alcoholic,light,out)
    if broken or K is None or st==2:
        v=slip(p,c,f,fb,sg,sf,kc) if twice and kc>=20 and not alcoholic and not light else None
        if v: return out(kc,*v,4),'o cifră îndreptată'
        if broken or K is None: return None,'valori imposibile'
        fl|=1
    if p+c+f<0.05:
        if K>5 and not alcoholic: return None,'toate zero'
        if K<=5 and not (ZERO.search(cats) or ZERONAME.search(nm) or (DRINK.search(cats) and not JUICE.search(cats)) or 0<K<=5): return None,'toate zero'
        K=0.0 if K<1 else K
    if sg is not None and sg>c+0.6:
        more=Food(p,sg,f,fb,pol,ery,cats,light,alcoholic,extra,twice)
        if p+sg+f<=101 and more.fit(K)==0 and food.fit(K)!=0: c=sg; fl=(fl&~1)|4
        else:
            fl|=0 if st==0 else 1; sg=None
    if sf is not None and sf>f+0.6: fl|=0 if st==0 else 1; sf=None
    return out(K,p,c,f,fl),'preparat' if ready else 'nu se leagă' if fl&1 else 'corectat' if fl&4 else 'în regulă'
def gap(p,c,f,fb,sg,sf,k,cats,alcoholic,light,out):
    """One macro was not typed: the energy gives it back only where little room for error is left."""
    if sum(x is not None for x in (p,c,f))!=2 or k is None or not 3<=k<=930 or alcoholic or light: return None,'fără valori'
    left=k-4*(p or 0)-4*(c or 0)-9*(f or 0)-2*(fb or 0); have=(p or 0)+(c or 0)+(f or 0)
    if abs(left)<=max(5,0.05*k): v=0.0
    elif left<0: return None,'fără valori'
    elif f is None: v=left/9 if sf is not None and sf>=0.08*left/9 and p>=0.1 else None
    elif c is None: v=left/4
    else: v=left/4 if left/4<=9 or (left/4<=35 and f>=3 and (fb is not None or not FIBROUS.search(cats)) and sf is not None) else None
    low=sf if f is None else sg if c is None else 0
    if v is None or v+have>101 or v+0.5<(low or 0): return None,'fără valori'
    p,c,f=[v if x is None else x for x in (p,c,f)]; return out(k,p,c,f,4),'un macro calculat'
def slip(p,c,f,fb,sg,sf,k):
    """The point typed one place off in a single macro, the only reading that gives back an energy typed twice."""
    v=(p,c,f); low=(0,sg or 0,sf or 0); hit=[]
    if fb is not None and fb>8: return None
    for i in range(3):
        for x in (v[i]/10,v[i]*10):
            u=[*v]; u[i]=x; e=4*u[0]+4*u[1]+9*u[2]
            if x>v[i] and ((i==0 and x>35) or (i==2 and (sf is None or sf<0.06*x))): continue
            if x>0 and sum(u)<=101 and x+0.3>=low[i] and e-max(2,0.015*k)<=k<=e+2*(fb or 0)+max(2,0.015*k): hit.append(u)
    return hit[0] if len(hit)==1 else None
