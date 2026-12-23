# Reads a nutrition table from the words (with positions) found on a label photo. A reading is kept only when the printed energy
# agrees with the protein, carbohydrate and fat it read, so a wrong digit is thrown away instead of saved.
import re, math, unicodedata
def fold(s):
    s=unicodedata.normalize('NFD',s.lower()); return ''.join(c for c in s if not unicodedata.combining(c)).replace('ß','ss').replace('ł','l').replace('đ','d').replace('ı','i').replace('ø','o').replace('æ','ae')
def W(*a): return '|'.join(a)
K={
 'sf':W(r'satur\w*',r'gesatt\w*',r'gesat\w*',r'telitett\w*',r'nasycon\w*',r'nasycen\w*',r'nasyten\w*',r'zasicen\w*',r'nasicen\w*',r'verzadigd\w*',r'doymus',r'наситен\w*',r'насыщен\w*',r'насичен\w*',r'κορεσμεν\w*',r'maettet\w*',r'mattade?',r'mettet\w*',r'mettede',r'tyydyttyn\w*',r'kullastunud',r'zasićen\w*'),
 'uf':W(r'mono\s?-?nesatur\w*',r'poli\s?-?nesatur\w*',r'mono\s?-?unsatur\w*',r'poly\s?-?unsatur\w*',r'\w*ungesatt\w*',r'\w*insatur\w*',r'trans',r'omega',r'nenasycen\w*',r'colesterol',r'cholesterol'),
 'sg':W(r'zaharuri\w*',r'zahar\w*',r'sugars?',r'zucker',r'sucres?',r'zuccheri',r'azucar\w*',r'cukr\w*',r'cukor',r'cukier',r'secer\w*',r'sladkorj\w*',r'sladkor',r'suikers?',r'acucar\w*',r'seker\w*',r'захар\w*',r'сахар\w*',r'цукр\w*',r'шеќер\w*',r'шећер\w*',r'σακχαρα',r'ζαχαρα',r'sukkerarter',r'sockerarter',r'sokereita',r'cukura?i?',r'suhkrud'),
 'fb':W(r'fibr\w*',r'fibers?',r'ballaststoff\w*',r'rostok?',r'elelmi rost',r'blonnik\w*',r'vlaknin\w*',r'vlakna',r'vezels?',r'voedingsvezel\w*',r'влакнини',r'влакна',r'клітковин\w*',r'клетчатк\w*',r'пищевые волокна',r'ινες',r'lif',r'kostfibre?r?',r'kostfiber',r'ravintokuitu\w*'),
 'pol':W(r'polioli?',r'polyols?',r'polyole',r'mehrwertige alkohole',r'polialcoo?li',r'polioles',r'polyoly'),
 'st':W(r'amidon',r'starch',r'starke',r'amido',r'almidon',r'skrob\w*'),
 'f':W(r'grasimi\w*',r'grasime',r'lipide?s?',r'fats?',r'fett',r'fette',r'matieres?\s+grasses?',r'grassi',r'grasas?',r'zsir\w*',r'tluszcz\w*',r'tuky?',r'masti?',r'masnoce',r'masnoca',r'mascob\w*',r'vet',r'vetten',r'gorduras?',r'lipidos',r'yag',r'мазнини',r'масти',r'жиры?',r'жири',r'λιπαρα',r'λιπη',r'fedt',r'rasvaa?',r'tauki',r'riebalai'),
 'c':W(r'glucide?s?',r'carbohidrat\w*',r'hidrati de carbon',r'carbohydrat\w*',r'kohlenhydrat\w*',r'carboidrat\w*',r'hidratos de carbono',r'szenhidrat\w*',r'weglowodan\w*',r'sacharid\w*',r'ugljikohidrat\w*',r'ugljeni hidrat\w*',r'ogljikovi hidrati',r'koolhydrat\w*',r'karbonhidrat\w*',r'carbs?',r'въглехидрати',r'углевод\w*',r'вуглевод\w*',r'јаглехидрати',r'угљени хидрати',r'υδατανθρακες',r'karbohydrat\w*',r'kulhydrat\w*',r'kolhydrat\w*',r'hiilihydraat\w*',r'oglhidrat\w*',r'angliavandeniai',r'sivesikuid'),
 'p':W(r'proteine?s?',r'proteina\w*',r'proteins?',r'eiweis+',r'eiweib',r'feherje',r'bialk\w*',r'bilkovin\w*',r'bielkovin\w*',r'bjelancevin\w*',r'belancevin\w*',r'beljakovin\w*',r'eiwit\w*',r'белтъ\w*',r'белтьци',r'протеини?',r'белки',r'белок',r'білки',r'πρωτειν\w*',r'proteiinia?',r'olbaltumvielas',r'baltymai',r'valgud'),
 'salt':W(r'sare',r'salt',r'salz',r'sel',r'sale',r'sal',r'so',r'sol',r'zout',r'tuz',r'сол',r'соль',r'сіль',r'αλατι',r'suolaa?'),
 'na':W(r'sodiu',r'sodium',r'natrium',r'sodio',r'натрий'),
}
WORDS="""grasimi glucide proteine zaharuri saturati carbohidrati energetica valoare kohlenhydrate eiweiss zucker gesattigte fettsauren glucides proteines
saturates carbohydrate carbohydrates protein sugars szenhidrat feherje cukrok telitett zsirsavak weglowodany bialko nasycone tluszcz bilkoviny bielkoviny sacharidy nasycene
vlaknina мазнини въглехидрати белтъци захари наситени proteinas hidratos carbono grasas azucares saturadas grassi carboidrati zuccheri saturi matieres grasses
sucres satures koolhydraten eiwitten suikers verzadigde vetten lipidos hidrati bjelancevine beljakovine ugljikohidrati ugljeni hidrati sladkorji zasicene nasicene masnoce mascobe
λιπαρα υδατανθρακες πρωτεινες σακχαρα κορεσμενα ballaststoffe ballaststoffen fibres""".split()
NEARW={}
for _w in WORDS:
    if len(_w)>=6:
        NEARW.setdefault(_w,_w)
        for _i in range(len(_w)): NEARW.setdefault(_w[:_i]+_w[_i+1:],_w)
def mend(t):
    if len(t)<6 or t in WORDSET or not t.isalpha(): return t
    if t in NEARW: return NEARW[t]
    for i in range(len(t)):
        q=NEARW.get(t[:i]+t[i+1:])
        if q: return q
    return t
WORDSET=set(WORDS)
RX=[(k,re.compile(r'(?<![\w])(?:'+v+r')(?![\w])')) for k,v in K.items()]
NUM=re.compile(r'(?<![\w.,])(<\s*)?(\d{1,4}(?:[.,]\d{1,3})?)\s*(kcal|kj|kkal|ккал|кдж|g|gr|ml|mg|г|%|9(?=\b))?(?![\d])')
def prep(s):
    s=fold(s)
    s=re.sub(r'(?<=\d)\s*([.,])\s*(?=\d)',r'\1',s)             # 3 , 5 -> 3,5
    s=re.sub(r'(?<![\w.,])[o](?=\s*g\b)','0',s); s=re.sub(r'(?<![\w.,])[o](?=[.,]\d)','0',s); s=re.sub(r'(?<=\d)o(?=[\d\s]|g\b|$)','0',s); s=re.sub(r'(?<=[.,])o(?=g|\b)','0',s)
    s=re.sub(r'\bk\s*[ji1!l]\b','kj',s); s=re.sub(r'\bk\s*ca[li1]\b','kcal',s); s=re.sub(r'ккал|kkal|kcai|kca\b','kcal',s); s=s.replace('кдж','kj')
    s=re.sub(r'(?<=\d)(kj|kcal|g|gr|ml|mg|г)\b',r' \1',s)
    s=re.sub(r'(\d)\s*g\s*r\b',r'\1 g',s)
    return re.sub(r'\s+',' ',s)
def lines_of(words):
    """Words grouped in reading lines, after turning the photo so that the text is level."""
    W=[]; ang=[]
    for w in words:
        t=w[0]; x=[w[1],w[3],w[5],w[7]]; y=[w[2],w[4],w[6],w[8]]
        dx,dy=x[1]-x[0],y[1]-y[0]; L=math.hypot(dx,dy); H=math.hypot(x[3]-x[0],y[3]-y[0])
        if L<=0 or H<=0: continue
        W.append((t,x,y,H)); 
        if len(t)>=3: ang.append((math.atan2(dy,dx),L))
    if not W: return []
    if ang:
        # the direction most of the text has
        sx=sum(math.cos(a)*l for a,l in ang); sy=sum(math.sin(a)*l for a,l in ang); A0=math.atan2(sy,sx)
        near=[(a,l) for a,l in ang if abs((a-A0+math.pi)%(2*math.pi)-math.pi)<0.5] or ang
        near.sort(); tot=sum(l for _,l in near); s=0; A=near[len(near)//2][0]
        for a,l in near:
            s+=l
            if s>=tot/2: A=a; break
    else: A=0
    c,s=math.cos(-A),math.sin(-A); P=[]
    for t,x,y,H in W:
        X=[c*a-s*b for a,b in zip(x,y)]; Y=[s*a+c*b for a,b in zip(x,y)]
        P.append((min(X),max(X),sum(Y)/4,H,t,(Y[1]+Y[2]-Y[0]-Y[3])/2/max(1e-6,(X[1]+X[2]-X[0]-X[3])/2)))
    P.sort(key=lambda p:p[0]); L=[]
    for p in P:
        best=None; bd=1e9
        for l in L:
            q=l[-1]
            if p[0]<q[0]: continue
            gap=max(0,p[0]-q[1]); sl=max(-0.12,min(0.12,q[5]*0.6+l[0][5]*0.0))
            dy=abs(p[2]-(q[2]+sl*min(gap+(p[1]-p[0])/2,6*q[3]))); h=min(p[3],q[3]); 
            if dy<0.5*h and max(p[3],q[3])<2.2*h and p[0]>q[1]-0.6*h:
                k=dy/h+gap/(60*h)
                if k<bd: bd=k; best=l
        if best is None: L.append([p])
        else: best.append(p)
    L.sort(key=lambda l:sum(p[2] for p in l)/len(l))
    return L
PER=re.compile(r'(?<![\d.,])100\s*(?:g|gr|ml|г|мл)(?![a-z])')
UNITS=re.compile(r'^(.*?\d)(kj|kcal|gr|g|ml|mg|г)$')
def tokens(l):
    """The words of a line, folded, with split decimals joined again; each keeps its place across the page."""
    out=[]
    for p in l:
        for t in [fold(p[4])]:
            t=t.replace('ккал','kcal').replace('кдж','kj').replace('kkal','kcal')
            t=mend(t)
            if t in ('kca','kcai','kcal.','kcal,','ккал.'): t='kcal'
            if t in ('ki','k1','kl','k)','kj.','kj,','кј'): t='kj'
            if re.fullmatch(r'[o0]g',t): t='0g'
            if re.fullmatch(r'o([.,]\d+)(g?)',t): t='0'+t[1:]
            out.append([t,p[0],p[1]])
    i=0
    while i<len(out)-1:
        a,b=out[i],out[i+1]
        if re.search(r'\d$',a[0]) and re.fullmatch(r'[.,]',b[0]) and i+2<len(out) and re.match(r'\d',out[i+2][0]) and out[i+2][1]-a[2]<1.2*(a[2]-a[1])/max(1,len(a[0]))*3:
            out[i]=[a[0]+b[0]+out[i+2][0],a[1],out[i+2][2]]; del out[i+1:i+3]; continue
        if re.search(r'\d$',a[0]) and re.match(r'[.,]\d',b[0]) and b[1]-a[2]<(a[2]-a[1])/max(1,len(a[0]))*1.5:
            out[i]=[a[0]+b[0],a[1],b[2]]; del out[i+1]; continue
        if a[0]=='k' and b[0] in ('j','cal','1','l'):
            out[i]=['kcal' if b[0]=='cal' else 'kj',a[1],b[2]]; del out[i+1]; continue
        i+=1
    fin=[]
    for t,x0,x1 in out:
        w=(x1-x0)/max(1,len(t)); parts=re.split(r'([()/|;:=]|(?<=\d)(?=(?:kj|kcal|gr|g|ml|mg|г)\b)|(?<=kj)(?=\d)|(?<=kcal)(?=\d))',t); at=0
        for q in parts:
            if q is None or q=='': continue
            fin.append((q,x0+w*at,x0+w*(at+len(q)))); at+=len(q)
    s='';pos=[]
    for t,x0,x1 in fin:
        if s: s+=' '; pos.append(x0)
        n=max(1,len(t))
        for k,ch in enumerate(t): s+=ch; pos.append(x0+(x1-x0)*(k+0.5)/n)
    return s,pos
def numbers(seg):
    return [(m.start(2),m.group(2),m.group(3),bool(m.group(1))) for m in NUM.finditer(seg)]
def val(s): return float(s.replace(',','.'))
def variants(txt,unit,cap=100,g9=False):
    """What the printed number may be: as read, and with the usual misreadings (a "g" read as 9, a lost comma).
    g9: the other amounts on this label carry their "g", so a bare number ending in 9 is almost surely one that lost it."""
    v=val(txt); out=[]
    if unit in ('g','gr','г'):
        if v<=cap: out.append((v,0))
        if not re.search(r'[.,]',txt) and len(txt)>=2 and v>0: out.append((val(txt[:-1]+'.'+txt[-1]),3))
        return [o for o in out if o[0]<=cap]
    if re.fullmatch(r'0\d',txt): return [(0.0,0)]          # "0 g" read as 09, 00, 08
    raw=1 if g9 and txt.endswith('9') and len(txt)>1 else 0
    if v<=cap: out.append((v,raw))
    if txt.endswith('9') and len(txt)>1:
        t=txt[:-1].rstrip('.,')
        if t:
            out.append((val(t),1-raw))
            if not re.search(r'[.,]',t) and len(t)>=2: out.append((val(t[:-1]+'.'+t[-1]),3))
    if not re.search(r'[.,]',txt) and len(txt)>=2: out.append((val(txt[:-1]+'.'+txt[-1]),4))
    return [o for o in out if o[0]<=cap]
COLS=re.compile(r'(?<![\d.,])100\s*(?:g|gr|ml|г|мл)(?![a-z])|(?<![\d.,])\d{1,3}(?:[.,]\d)?\s*(?:g|gr|ml|г|мл)(?![a-z])|\b(?:portie|portii|portion|portionen|serving|serves|porcj\w*|porcij\w*|porce|porci\w*|porzione|adag\w*|порци\w*|μεριδα|porsiyon|bar|pack|baton|stuck|riegel|becher|flasche|tranche|biscuit|biscotto|piece|pot|sachet|bucata|slice|bottle|can|tasse|cookie|fillet|filet|filetto|brique|bol|assiette|glas|glass|verre|vaso|cup|unidad|unite|unit|pezzo|pieza|stick|keks|waffel|scoop|dose|treccia|burger|egg|ei|oeuf|kapsel|capsule|packung|emballage|pak|reep|plak|snede|skiva|kom|wrap|sandwich|pizza|menu|meal|barre|barretta|barrita|batoneta|cl)\b')
def head_order(T,heads):
    """For each "100 g" heading: how many other column headings stand to its left and to its right on the same line."""
    out=[]
    for (i,x,y) in heads:
        s,pos=T[i][0],T[i][1]; L=R=0
        if any(rx.search(s) for k,rx in RX if k in ('f','c','p','sg','sf','fb')): out.append((i,None,None)); continue
        toks=[(pos[(m.start()+m.end())//2],m.group(0)) for m in COLS.finditer(s)]
        near=[]
        for q,t in toks:
            if re.match(r'100\s',t) or abs(q-x)<1e-6: continue
            near.append(q)
        L=sum(1 for q in near if q<x); R=sum(1 for q in near if q>x)
        out.append((i,L,R))
    return out
def sequence(T,kc,kjs):
    """The amounts of the table read down its column, whatever the names say: (x, y, text, unit, below, line)."""
    out=[]
    for i,(s,pos,y) in enumerate(T):
        if re.search(r'8\s?400|2\s?000 kcal',s): continue
        for q,t,u,lt in numbers(s):
            if u in ('kcal','kj','%','ml','mg'): continue
            tail=s[q+len(t):q+len(t)+3]
            if re.match(r'\s*(?:%|°|mg|ml|kg|cm)',tail): continue
            out.append((pos[q],y,t,u,lt,i))
    return out
def parse(words, deep=True):
    L=lines_of(words)
    if not L: return None
    T=[]
    for l in L:
        s,pos=tokens(l); T.append((s,pos,sum(p[2] for p in l)/len(l)))
    joined=[t[0] for t in T]; full=' \n '.join(joined)
    if not re.search(r'kcal|kj|energ|енерг|ενεργ|brennwert',full): return None
    kc=[];kjs=[]
    for i,s in enumerate(joined):
        for m in re.finditer(r'(?<![\d.,])(\d{1,4}(?:[.,]\d{1,2})?)\s*\)?\s*[(/|]?\s*kcal',s): kc.append((i,m.start(),val(m.group(1)),T[i][1][m.start(1)]))
        for m in re.finditer(r'kcal\s*(?:[)\]:=.|\-]\s*)*(\d{1,4}(?:[.,]\d{1,2})?)(?![\d.,])(?!\s*kj)',s): kc.append((i,m.start(1),val(m.group(1)),T[i][1][m.start(1)]))
        for m in re.finditer(r'(?<![\d.,])(\d{1,5}(?:[.,]\d{1,2})?)\s*\)?\s*[(/|]?\s*kj',s): kjs.append((i,m.start(),val(m.group(1)),T[i][1][m.start(1)]))
        for m in re.finditer(r'kj\s*(?:[)\]:=.|\-]\s*)*(\d{1,5}(?:[.,]\d{1,2})?)(?![\d.,])(?!\s*kcal)',s): kjs.append((i,m.start(1),val(m.group(1)),T[i][1][m.start(1)]))
        if re.search(r'energ|енерг|ενεργ|brennwert|kj|kcal|calor',s) or (i and re.search(r'energ|енерг|ενεργ|brennwert',joined[i-1])):
            for m in re.finditer(r'(?<![\d.,])(\d{2,4}(?:[.,]\d{1,2})?)\s*(?:kj)?\s*[/(|]\s*(\d{1,3}(?:[.,]\d{1,2})?)(?![\d.,])(?!\s*(?:g|ml|gr)\b)',s):
                a,b=val(m.group(1)),val(m.group(2))
                if b>=8 and 4.1<=a/b<=4.27: kjs.append((i,m.start(1),a,T[i][1][m.start(1)])); kc.append((i,m.start(2),b,T[i][1][m.start(1)]))
    heads=[(i,T[i][1][(m.start()+m.end())//2],T[i][2]) for i,s in enumerate(joined) for m in PER.finditer(s)]
    grams=sorted({val(m.group(1)) for s in joined for m in re.finditer(r'(?<![\d.,])(\d{1,3}(?:[.,]\d)?)\s*(?:g|gr|ml|г|мл)(?![a-z])',s) if 5<=val(m.group(1))<=500 and val(m.group(1))!=100 and (re.fullmatch(r'\d+',m.group(1)) or not any(rx.search(s) for k,rx in RX if k in ('f','c','p','sg','sf','fb')))})
    order=head_order(T,heads)
    got={k:[] for k in K}
    for i,s in enumerate(joined):
        marks=[]
        for k,rx in RX:
            for m in rx.finditer(s): marks.append((m.start(),m.end(),k))
        marks.sort(); keep=[]
        for m in marks:
            if keep and m[0]<keep[-1][1]:
                if m[1]-m[0]>keep[-1][1]-keep[-1][0]: keep[-1]=m
                continue
            keep.append(m)
        for j,(a,b,k) in enumerate(keep):
            jj=j
            while jj+1<len(keep) and keep[jj+1][2]==k and not re.search(r'\d',s[keep[jj][1]:keep[jj+1][0]]): jj+=1
            e=keep[jj][1]; nxt=keep[jj+1][0] if jj+1<len(keep) else len(s)
            if j and keep[j-1][2]==k and not re.search(r'\d',s[keep[j-1][1]:a]): continue
            ns=[(T[i][1][e+q],t,u,lt) for q,t,u,lt in numbers(s[e:nxt])]; src=0
            ns=[n for n in ns if n[2] not in ('kcal','kj','%','ml')]
            if ns: got[k].append((i,a,ns,src)); continue
            if jj+1>=len(keep):
                for q in (i+1,i-1):
                    if not 0<=q<len(joined) or not re.match(r'\s*[<~]?\s*\d',joined[q]): continue
                    if q==i-1 and any(rx.search(joined[q]) for _,rx in RX): continue
                    ms=[(T[q][1][z],t,u,lt) for z,t,u,lt in numbers(joined[q])]
                    if ms and ms[0][2] in ('kcal','kj'): continue
                    ms=[n for n in ms if n[2] not in ('kcal','kj','%','ml')]
                    if ms: got[k].append((i,a,ms,1 if q==i+1 else 2))
    lone=sum(1 for k in got for g in got[k] if len(g[2])>1 and g[2][0][1]=='9' and not g[2][0][2])
    if lone>=3:
        for k in got: got[k]=[(i,a,ns[1:] if len(ns)>1 and ns[0][1]=='9' and not ns[0][2] else ns,src) for (i,a,ns,src) in got[k]]
    return {'seq':sequence(T,kc,kjs),'T':joined,'Y':[t[2] for t in T],'H':sorted(p[3] for l in L for p in l)[sum(len(l) for l in L)//2],'kc':kc,'kj':kjs,'got':got,'heads':heads,'order':order,'grams':grams,'n':len(L)}
SUBFAT=re.compile(r'(acizi|acid|acides|sauren?|saeuren|acidi|acidos|zsirsav|kwasy|kyselin|kiselin|vetzuren|мастни|жирные|λιπαρα οξεα|fatty|davon|dont|di cui|din care|of which|ebbol|от които|w tym|z toho|od kojih|od toga|waarvan)')
US=re.compile(r'total carb|dietary fib|daily value|serving size|amount per serving')
PORTION=re.compile(r'porti|portion|serving|porcj|porcij|porce|porci|adag|dose|порци|μεριδα|porsiyon|per bar|baton|stuck|piece|bucata')
def solve(r, strict=True):
    """The reading of protein, carbohydrate and fat that gives back the printed energy; None when there is none."""
    if not r: return None
    full=' \n '.join(r['T']); us=bool(US.search(full))
    kcs=[k for k in r['kc'] if 0<=k[2]<=930]; kjs=[k for k in r['kj'] if 0<=k[2]<=3900]
    E={}
    for a in kcs:
        for b in kjs:
            if (a[2]>0 and 3.95<=b[2]/a[2]<=4.42) or (a[2]<=4 and b[2]<=20): E.setdefault((a[2],b[2]),(a[2],b[2],2,a[3]))
    EE=list(E.values()); strongE=[e[0] for e in EE]
    if not EE: EE=[(a[2],None,1,a[3]) for a in kcs[:3]]+[(b[2]/4.184,b[2],1,b[3]) for b in kjs[:3]]
    g=r['got']
    withg=sum(1 for k in ('f','c','p','sf','sg','salt') for (_,_,ns,_) in g[k] if ns[0][2] in ('g','gr','г'))
    def cands(k):
        out=[]
        for (i,a,ns,src) in g[k]:
            pre=r['T'][i][max(0,a-26):a]
            if k=='f' and SUBFAT.search(pre): continue
            for c,(x,txt,u,lt) in enumerate(ns[:4]):
                for v,p in variants(txt,u,g9=withg>=2): out.append((v,p+src,c,i,x,len(ns)))
        out.sort(key=lambda x:x[1]); return out[:24]
    F,C,P=cands('f'),cands('c'),cands('p')
    if not F or not C or not P: return bycolumn(r,EE,full,us)
    SG,SF,FB,SA,NA,PO=cands('sg'),cands('sf'),cands('fb'),cands('salt'),cands('na'),cands('pol')
    nofib=any(rx.search(full) for k,rx in RX if k=='fb')
    sol={}
    ranks=sorted(EE,key=lambda e:e[3]) if len(EE)>1 else []
    many=len({round(e[0]) for e in EE})>1
    for (kcal,kj,strength,ex) in EE[:10]:
        rank=ranks.index((kcal,kj,strength,ex)) if many else None
        for f in F:
            for c in C:
                if f[2]!=c[2]: continue
                for p in P:
                    if p[2]!=c[2] or f[0]+c[0]+p[0]>101.5: continue
                    if rank is not None and len(ranks)==max(f[5],c[5],p[5]) and rank!=c[2] and max(f[5],c[5],p[5])>1: continue
                    fbs=[x for x in FB if x[2]==c[2]][:2]+[None]
                    po=next((x for x in PO if x[2]==c[2] and x[0]<=c[0]),None); pol=1.6*po[0] if po else 0
                    base=4*p[0]+4*c[0]+9*f[0]
                    for fb in fbs[:1] if fbs[0] else [None]:
                        fbv=fb[0] if fb else 0
                        if fbv+f[0]+c[0]+p[0]>103 and not us: fbv=0; fb=None
                        hi=base+2*fbv; lo=base-(4*fbv if us and fbv<=c[0] else 0)-pol
                        miss=kcal-hi if kcal>hi else kcal-lo if kcal<lo else 0
                        tol=1.5+0.02*max(kcal,hi) if strength==2 else 1+0.015*max(kcal,hi)
                        up=tol+(0.02*kcal if not fb else 0)
                        if strength==2 and f[1]+c[1]+p[1]==0:
                            if kcal<60: up=max(up,3.5)
                            if not fb and not nofib: up=max(up,0.06*kcal)
                        if miss>up or miss<-tol: continue
                        cost=abs(miss)/tol*2+f[1]+c[1]+p[1]+(0 if strength==2 else 2)
                        col=c[2]
                        if col not in sol or cost<sol[col][0]: sol[col]=(cost,kcal,kj,p,c,f,fb,strength,miss)
    if not sol: return bycolumn(r,EE,full,us)
    cols=sorted(sol); col=cols[0]; sure=True; why='una'
    n=max(max(x[5] for x in X) for X in (F,C,P))
    hund=bool(r['heads']) or re.search(r'(?<!\d)100(?!\d)',full)
    if n>1:
        why='prima'; votes=[0,0,0,0]; sure2=True
        if len(cols)>1 and sol[cols[0]][1]>8 and sol[cols[1]][1]>8:
            q=sol[cols[1]][1]/sol[cols[0]][1]
            if abs(q-1)<0.02: why='egale'; votes[cols[0]]+=2
            else:
                if any(abs(w/100/q-1)<0.02 for w in r['grams']): votes[cols[0]]+=2
                if any(abs(100/w/q-1)<0.02 for w in r['grams']): votes[cols[1]]+=2
        top=min(x[3] for X in (F,C,P) for x in X)
        O=[o for o in r['order'] if o[0]<=top and o[1] is not None]
        if O:
            i,l,rr=max(O,key=lambda o:o[0])
            if l==0 and rr>0: votes[0]+=1.5
            elif l>0 and rr==0: votes[1]+=1.5
            elif l==0 and rr==0:
                # nothing it knows beside "100 g": other words to the right or to the left of it, over the columns
                xs={}
                for X in (F,C,P):
                    for x in X: xs.setdefault(x[2],[]).append(x[4])
                xm={k:sorted(v)[len(v)//2] for k,v in xs.items()}
                if len({round(h[1]) for h in r['heads'] if h[0]==i})>1:
                    if 0 in sol: votes[0]+=1
                    if many: sure2=False
                elif 0 in xm and 1 in xm and xm[1]>xm[0]:
                    span=xm[1]-xm[0]; h=max((h for h in r['heads'] if h[0]==i),key=lambda h:h[1])
                    if abs(h[1]-xm[0])<0.35*span: votes[0]+=1
                    elif abs(h[1]-xm[1])<0.35*span: votes[1]+=1
        m=max(votes)
        if m>0:
            k=votes.index(m)
            if k in sol: col=k; why='antet'; sure=sum(1 for v in votes if v>0)==1 and sure2
            else: return None
        elif col>0: return None
        elif len(cols)>1 or many: sure=False
    cost,kcal,kj,p,c,f,fb,strength,miss=sol[col]
    # another printed energy: if this one is that one's portion, these are not the values for 100 g
    others=sorted({k for k in strongE if abs(k-kcal)>0.03*max(k,kcal)+1}); un=0
    for k in others:
        if any(abs(kcal-k*w/100)<=0.012*kcal+1 for w in r['grams']+[125,150,200,250,330] if w!=100) and not any(abs(k-kcal*w/100)<=0.012*k+1 for w in r['grams']+[25,30,40,50]):
            return None
        if not any(abs(k-kcal*w/100)<=0.02*k+1.5 for w in r['grams']+[10,15,20,25,30,35,40,45,50,60,75,80,125,150,200,250,330,500]): un+=1
    if un>=2: return None
    if un==1 and why!='antet': sure=False
    if not hund:
        if PORTION.search(full) or us: return None
        sure=False if strength<2 else sure
    if us and not r['heads']: return None
    pick=lambda X,lim: next((x for x in X if x[2]==col and x[0]<=lim+0.15),None)
    sg=pick(SG,c[0]); sf=pick(SF,f[0]); sa=pick(SA,30); na=pick(NA,15)
    return {'kcal':round(kcal,1),'kj':kj,'p':p[0],'c':c[0],'f':f[0],'sg':sg and sg[0],'sf':sf and sf[0],'fb':fb and fb[0],'salt':sa and sa[0],'cost':round(cost,2),'strong':strength==2,'col':col,'cols':n,'miss':round(miss,1),'alt':f[1]+c[1]+p[1],'sure':sure,'why':why,'ml':bool(re.search(r'100\s*(ml|мл)',full))}

def bycolumn(r,EE,full,us):
    """When the names and the amounts do not stand on the same line: the order fixed by the EU rules, down the column of amounts."""
    if us or not r['heads'] or not r['seq']: return None
    EE=[e for e in EE if e[2]==2 and e[0]>=15]
    if not EE: return None
    if len({round(e[0]) for e in EE})>1:
        # several columns: only the first one, and only when "100 g" is the first heading
        O=[o for o in r['order'] if o[1] is not None]
        if not O or any(o[1]>0 for o in O) or not any(o[2]>0 for o in O): return None
        EE=sorted(EE,key=lambda e:e[3])[:1]
    else:
        ks=[k[2] for k in r['kc'] if k[2]>=15 and abs(k[2]-EE[0][0])>2]+[k[2]/4.184 for k in r['kj'] if k[2]>=60 and abs(k[2]/4.184-EE[0][0])>3]
        if any(k not in (2000,) and abs(k-2000)>15 for k in ks): return None
    names={k:[r['Y'][i] for i,s in enumerate(r['T']) if rx.search(s)] for k,rx in RX}
    if sum(1 for k in ('f','sf','c','sg','p','salt') if names[k])<3: return None
    best=None; Y=sorted(r['Y']); H=r['H']
    for (kcal,kj,_,ex) in EE[:4]:
        ye=min((r['Y'][k[0]] for k in r['kj']+r['kc'] if k[2] in (kcal,kj)),default=None)
        if ye is None: continue
        S=[q for q in r['seq'] if q[1]>ye-0.3*H]
        for anchor in S[:6]:
            col=[q for q in S if abs(q[0]-anchor[0])<2.6*H]; col.sort(key=lambda q:q[1])
            one=[]
            for q in col:
                if one and abs(q[1]-one[-1][1])<0.3*H: continue
                one.append(q)
            if len(one)<5: continue
            if abs(ex-anchor[0])>14*H: continue
            for st in range(0,min(3,len(one)-4)):
                for order in (('f','sf','c','sg','fb','p','salt'),('f','sf','c','sg','p','salt')):
                    seq=one[st:st+len(order)]
                    if len(seq)<len(order): continue
                    has=bool(names['fb'])
                    if has!=('fb' in order): continue
                    V=[variants(q[2],q[3],g9=True) for q in seq]
                    if not all(V): continue
                    idx={k:i for i,k in enumerate(order)}
                    ok=True
                    for k,i in idx.items():
                        if names[k] and min(abs(y-seq[i][1]) for y in names[k])>2.2*H: ok=False
                    if not ok: continue
                    for f in V[idx['f']]:
                        for c in V[idx['c']]:
                            for p in V[idx['p']]:
                                for fb in (V[idx['fb']] if has else [(0,0)]):
                                    if f[0]+c[0]+p[0]+fb[0]>103: continue
                                    want=4*p[0]+4*c[0]+9*f[0]+2*fb[0]; miss=kcal-want
                                    if abs(miss)>1+0.015*kcal: continue
                                    sf=next((v[0] for v in V[idx['sf']] if v[0]<=f[0]),None); sg=next((v[0] for v in V[idx['sg']] if v[0]<=c[0]),None); sa=next((v[0] for v in V[idx['salt']] if v[0]<=12),None)
                                    if sf is None or sg is None or sa is None: continue
                                    cost=abs(miss)/(1+0.015*kcal)+f[1]+c[1]+p[1]+fb[1]+st*0.5
                                    if best is None or cost<best[0]: best=(cost,kcal,kj,p,c,f,fb if has else None,sg,sf,sa,miss)
    if not best: return None
    cost,kcal,kj,p,c,f,fb,sg,sf,sa,miss=best
    return {'kcal':round(kcal,1),'kj':kj,'p':p[0],'c':c[0],'f':f[0],'sg':sg,'sf':sf,'fb':fb and fb[0],'salt':sa,'cost':round(cost,2),'strong':True,'col':0,'cols':1,'miss':round(miss,1),'alt':f[1]+c[1]+p[1],'sure':True,'why':'coloana','ml':bool(re.search(r'100\s*(ml|мл)',full))}
