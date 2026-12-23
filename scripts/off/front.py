# A product name out of the text of its front photo: the biggest lines, in reading order. Usage: front.py <ocr.jsonl.gz> <names.json>
import gzip, json, math, re, statistics, sys, unicodedata
import orjson
fold=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.lower()) if not unicodedata.combining(c))
LABEL=re.compile(r'\b(nutrition\w*|nutritiv\w*|nahrwert\w*|naehrwert\w*|valeurs?|valori|energi\w*|ingredient\w*|zutaten|ingredienti|ingrediente|kcal|kj|proteine\w*|glucide\w*|lipide\w*|conserver|conservation|best before|consommer|fabrique|distribu\w*|barcode)\b')
NOISE=re.compile(r"^(new|nouveau|neu|nuevo|nou|novo|nowy|nowosc|nuovo|bio|organic|e|ab|agriculture|biologique|biologico|vegan|vegetarian|halal|kosher|gluten|free|sans|net|wt|poids|peso|net weight|www\S*|\S+\.(com|fr|de|ro|it|es)|\d[\d.,/x%]*|\d+\s*(g|kg|ml|cl|l|oz|lb)|made|in|since|depuis|the|le|la|les|de|du|des|et|and|with|avec|of|x|gr|kg|ml|cl|product|produit|produs|produkt|prodotto|producto|origine|origin|france|italia|espana|deutschland|nutri|score|nutri-score|promo|offre|gratis|free)$")
BAD=re.compile(r'\b(facts|calories|serving|servings|allergens?|allergy|added|artificial|colou?rs|warning|storage|heat before|keep (cool|frozen)|refrigerat\w*|www|http|ingred\w*|tel|telefon|lot|exp|expir\w*|mfg|best by|use by|barcode|scan|qr)\b')
def lines(ws):
    out=[]; cur=None
    for w in ws:
        t,x0,y0,x1,y1,x2,y2,x3,y3=w; h=math.hypot(x3-x0,y3-y0); L=math.hypot(x1-x0,y1-y0)
        if h<=0 or L<=0: continue
        ux,uy=(x1-x0)/L,(y1-y0)/L
        if cur:
            px,py,ph,cx,cy=cur['end']; dx,dy=x0-px,y0-py; along=dx*cx+dy*cy; off=abs(-dx*cy+dy*cx)
            if ux*cx+uy*cy>.9 and 1/1.5<h/ph<1.5 and off<.6*max(h,ph) and -.5*ph<along<1.8*max(h,ph):
                cur['t'].append(t); cur['h'].append(h); cur['end']=(x1,y1,h,ux,uy); continue
        cur={'t':[t],'h':[h],'end':(x1,y1,h,ux,uy),'x':x0,'y':y0}; out.append(cur)
    return [(' '.join(l['t']),statistics.median(l['h']),l['x'],l['y']) for l in out]
def clean(s):
    s=re.sub(r"\s+([,.!'’%:;)])",r'\1',s); s=re.sub(r"(['’(])\s+",r'\1',s); s=re.sub(r'[®™©*•|_=<>\\/]+',' ',s); return re.sub(r'\s+',' ',s).strip(" .,;:-–!?'\"“”()[]&+")
def good(s):
    w=[x for x in re.split(r'[^\w]+',fold(s)) if x]
    if not w or not re.search(r'[^\W\d_]{3}',s): return False
    if all(NOISE.match(x) for x in w) or NOISE.match(fold(s)): return False
    if BAD.search(fold(s)): return False
    letters=sum(c.isalpha() for c in s); return letters>=.6*len(s.replace(' ',''))
def name(ws):
    if not ws: return None
    L=lines(ws); text=fold(' '.join(w[0] for w in ws)); hs=sorted(l[1] for l in L)
    if not L: return None
    big=max(hs); med=statistics.median(hs)
    marks=len(LABEL.findall(text))
    if marks>=3 and big<2.6*med: return None                      # the back of the pack, not its front
    keep=[(i,clean(t),h) for i,(t,h,x,y) in enumerate(L)]; keep=[k for k in keep if good(k[1])]
    if not keep: return None
    top=max(h for _,_,h in keep)
    if top<1.15*med and len(L)>14: return None
    pick=sorted((k for k in keep if k[2]>=.42*top),key=lambda k:-k[2])[:4]; out=[]; seen=set()
    for i,t,h in sorted(pick): 
        f=fold(t)
        if f in seen or any(f in s for s in seen): continue
        seen.add(f); out.append(t)
    s=' '.join(out)
    while len(s)>64 and len(out)>1: out.pop(min(range(len(out)),key=lambda j:next(h for i,t,h in pick if t==out[j]))); s=' '.join(out)
    s=s[:64].strip()
    if s.upper()==s or sum(c.isupper() for c in s)>.6*sum(c.isalpha() for c in s): s=re.sub(r"[^\W\d_]+(['’][^\W\d_]+)?",lambda m:m[0].capitalize() if len(m[0])>1 else m[0].lower(),s.lower())
    return s if sum(c.isalpha() for c in s)>=4 or (len(s)>=3 and not s.isascii()) else None
if __name__=='__main__':
    N={}; n=0
    with gzip.open(sys.argv[1],'rb') as f:
        for l in f:
            c,i,w=orjson.loads(l); n+=1; s=name(w)
            if s: N[c]=s
    json.dump(N,open(sys.argv[2],'w',encoding='utf8'),ensure_ascii=False); print(n,'poze,',len(N),'nume')
