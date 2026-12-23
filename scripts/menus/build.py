# Restaurant documents (their own PDFs) -> public/menus/*.json rows, per 100 g or ml. python build.py <pdf dir> <out dir>
import json,re,sys,pdfplumber
SRC,OUT=sys.argv[1],sys.argv[2]
N=lambda s:float(s.replace(',','.'))
NUM=re.compile(r'^<?\s*(\d+(?:[.,]\d+)?)\s*(?:g|mg|ml|kJ|kcal)?\s*$',re.I)
def rows(pdf):
    with pdfplumber.open(f'{SRC}/{pdf}') as p:
        for i,pg in enumerate(p.pages):
            for t in pg.extract_tables():
                for r in t: yield i,[(c or '').strip() for c in r]
def good(k,p,c,f,fb=0,alc=0):
    e=4*p+4*c+9*f; lo,hi=e,e+2*(fb or 0)
    return min(abs(e-k),abs(hi-k))<=max(12,.1*k) or lo<=k<=hi
def row(n,k,p,c,f,s,z,sare,g,u='g',a='',fb=None):
    r2=lambda x:round(x,2)
    d=dict(n=n,k=round(k),p=r2(p),c=r2(c),f=r2(f),s=r2(s),z=r2(z),sare=r2(sare),g=g,u=u,b=1 if g else None,a=a)
    if fb is not None: d['fb']=r2(fb)
    return d
def save(name,L):
    seen=set(); out=[]
    for d in L:
        if d['n'] in seen: continue
        seen.add(d['n']); out.append(d)
    json.dump(out,open(f'{OUT}/{name}.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'),indent=0); print('##',name,len(out)); return out
def allergens(s):
    s=re.sub(r'^.*?con[tț]ine\s+alergeni\s*:?','',s.replace('\n',' '),flags=re.I); s=re.split(r';|Poate|\*',s)[0]
    return ', '.join(dict.fromkeys(x.strip(' .').lower() for x in s.split(',') if x.strip(' .')))
bad=[]
# ---- Starbucks food: per 100 g, with the portion
def sbux_food():
    L=[]; title=''; last=None
    for i,r in rows('sbux-food.pdf'):
        a=r[0]; full=[x for x in r if x]
        if len(full)>=8 and NUM.match(r[0]):
            v=[N(NUM.match(x)[1]) if NUM.match(x) else None for x in full[:9]]
            if None in v: bad.append(('sbux-food',title,r)); continue
            g,kj,k,f,s,c,z,p,sa=v
            if good(k,p,c,f) and s<=f+.2 and z<=c+.2 and abs(kj/4.184-k)<=.05*k+3: last=row(title,k,p,c,f,s,z,sa,g); L.append(last)
            else: bad.append(('sbux-food',title,v)); last=None
        elif re.match(r'con[tț]ine\s+alergeni',a,re.I):
            if last: last['a']=allergens(a); last=None
        elif len(full)==1 and a and not re.match(r'INGRED|DECLARA|Lista|Listă|Poate|Sandwich$|Patiserie|.*(Autumn|HOLIDAY|Winter|Spring|Summer) 20',a,re.I) and len(a)<130 and '[' not in a: title=re.sub(r'\s+',' ',a).strip(' .').replace('Valetine','Valentine').replace('Velved','Velvet')
    return L
# ---- Starbucks drinks: per cup, in ml
SIZE=r'(Short|Tall|Grande|Venti|Trenta|Single|Doppio|Double|Solo)'
def sbux_bev():
    L=[]; title=''; cur=[]; pending=None
    for i,r in rows('sbux-bev.pdf'):
        one=' '.join(x for x in r if x).strip().replace('\n',' ')
        if not one: continue
        m=re.match(r'^'+SIZE+r'\b\s*(?:\(?\s*(\d+)\s*ml\s*\)?)?\s*(.*)$',one)
        if m:
            nums=re.findall(r'\d+(?:[.,]\d+)?',m[3])
            # some tables put the first size's numbers at the end of the heading row
            if len(nums)<9 and pending: nums,pending=pending,None
            if len(nums)<9: bad.append(('sbux-bev',title,one)); continue
            ml=int(m[2]) if m[2] else 60 if m[1] in ('Doppio','Double') else 30; kj,k,f,s,c,z,fb,p,sa=[N(x) for x in nums[:9]]
            if good(k,p,c,f,fb) and s<=f+.3 and abs(kj/4.184-k)<=.06*k+3:
                d=row(f'{title}, {m[1]} ({ml} ml)',k*100/ml,p*100/ml,c*100/ml,f*100/ml,s*100/ml,z*100/ml,sa*100/ml,ml,'ml','',fb*100/ml); L.append(d); cur.append(d)
            else: bad.append(('sbux-bev',title,one))
        elif re.match(r'con[tț]ine\s+alergeni',one,re.I):
            for d in cur: d['a']=allergens(one)
            cur=[]
        elif re.match(r'por[tț]ie',one,re.I): t=re.findall(r'\d+(?:[.,]\d+)?',one.split('saturați (g)')[-1]); pending=t if len(t)>=9 else None
        elif re.match(r'poate con',one,re.I): cur=[]
        elif re.match(r'(ingred|lista|listă|valoare|declara|\()',one,re.I): pass
        elif len(one)<90 and '[' not in one and one.count(',')<2 and ':' not in one and not re.match(r'[a-zăâîșț]',one) and not re.match(r'(Băuturi|Ceai(uri)?$|Frappuccino$|Iced$|.*20\d\d)',one): title=re.sub(r'\s+',' ',one.replace('®','').replace('™','')).strip(' .'); cur=[]
    return L
# ---- Mesopotamia: one cell with the product, one with the declaration
# declared values that their own ingredient list contradicts, or copied from another product of the document
MESO_NO=re.compile(r'^(Salată|Cartofi Prăjiți|Piatto|Sos (usturoi|alb|roz|chilli)|Crepes Fistic|Pizza Quattro Formaggi|Meso Icy|Fresh|Pizza Kinder)',re.I)
def nice(t):
    keep={'KitKat','XXL'}; out=[]
    for w in t.split(' '): out.append(w if w in keep or not w.isupper() or len(w)<2 else w.lower())
    s=' '.join(out); return s[:1].upper()+s[1:]
def declared(t):
    t=re.split(r'\b(?:Categorie de v|Termen|Mod de|Valori|Declara|Informa|A se p|Produc[aă]tor|Cantitate|Gramaj|Tiramis[uù])',re.sub(r'\s+',' ',t))[0].strip(' .;,')
    t=re.split(r'\.\s+[A-ZȘȚĂÎÂ][^.]{3,60}\s-\s\d+\s?g',t)[0]
    if len(t)>300: print('ALERGENI LUNGI',t)
    return t
def mesopotamia():
    L=[]; cur=None; items=[]
    for i,r in rows('mesopotamia.pdf'):
        a,b=(r+[''])[:2]
        first=a.split('\n'); j=next((k for k,l in enumerate(first[:4]) if re.match(r'\s*Ingrediente',l)),None)
        if j: cur=[' '.join(first[:j]).strip(),a,b]; items.append(cur)
        elif cur: cur[1]+='\n'+a; cur[2]+='\n'+b
    for t,a,b in items:
        g=lambda rx:(lambda m:N(m[1]) if m else None)(re.search(rx+r'[^\d\n]{0,12}?(\d+(?:[.,]\d+)?)',b,re.I))
        p,f,s,c,z,fb,sa,k=[g(x) for x in(r'Proteine[^:\n]*:',r'Gr[ăa]simi[^:\n]*:',r'satura[tț]i[^:\n]*:',r'Glucide[^:\n]*:',r'Zaharuri[^:\n]*:',r'Fibre[^:\n]*:',r'Sare[^:\n]*:',r'Kcal[^:\n]*:')]
        if None in(p,f,c,k): bad.append(('mesopotamia',t,b.replace('\n',' ')[:160])); continue
        t=re.sub(r'\s+',' ',t).replace('Machiato','Macchiato'); hot='produs picant' in t; t=re.sub(r'\s*/?\s*(produs picant|A se păstra.*)$','',t,flags=re.I)
        sizes=[(x,int(float(y)+.5),u.lower()) for x,y,u in re.findall(r'(Mică|Medie|Family|Mediu|Mare)?[\s(–-]*(\d{2,4}(?:\.\d)?)\s*(g|ml)\b',t)]
        unit='ml' if sizes and sizes[0][2]=='ml' else 'g'; al=re.search(r'Alergeni\s*:?\s*(.*?)(?:\n\n|$)',a,re.S)
        name=re.split(r'\s*[–(-]?\s*(?:Mică|Mediu\b|Mare\b|\d{2,4}(?:\.\d)?\s*(?:g|ml)\b)',t)[0]; name=nice(re.sub(r'\s+',' ',re.sub(r'[\s–(/-]+$','',name)).strip())+(' picant' if hot else '')
        if 'Nutella și Banană' in name: name='Crepes Nutella'; sizes=sizes[:1]
        if MESO_NO.match(name): bad.append(('mesopotamia, valori de necrezut',name,[k,p,c,f])); continue
        if fb and fb>8 and p+c+f+fb>96: fb=None   # 20,5 g of fibre in every pancake: copied from somewhere else
        if abs(4*p+4*c+9*f+(fb or 0)-k)<=max(8,.055*k):
            d=row(name,k,p,c,f,s or 0,z or 0,sa or 0,sizes[0][1] if sizes else None,unit,declared(al[1]) if al else '',fb)
            if len(sizes)>1: d['ps']=[[f'{x.lower() if x else "1 porție"} ({y} {u})',y] for x,y,u in sizes]
            L.append(d)
        else: bad.append(('mesopotamia',t,[k,p,c,f,fb]))
    return L
# ---- Spartan: a table of declared rows after each recipe, with the total weight of the recipe
SP=[('GYROS LA FARFURIE PUIŞOR- MEDIU','Gyros la farfurie cu pui, mediu'),('GYROS LA FARFURIE PUIŞOR - XXL','Gyros la farfurie cu pui, XXL'),('GYROS LA FARFURIE AMESTEC - MEDIU','Gyros la farfurie cu amestec (vițel, porc, berbecuț), mediu'),('GYROS HREANAKI PUIŞOR- MEDIU','Gyros Hreanaki cu pui, mediu'),('GYROS HREANAKI AMESTEC- MEDIU','Gyros Hreanaki cu amestec, mediu'),('GYROS HREANAKI PUIȘOR - XXL','Gyros Hreanaki cu pui, XXL'),('GYROS HREANAKI AMESTEC- XXL','Gyros Hreanaki cu amestec, XXL'),('GYROS GRECIA PUIȘOR','Gyros Grecia cu pui'),('GYROS GRECIA AMESTEC (VPB)','Gyros Grecia cu amestec'),('GYROS GRECIA PUIȘOR XXL','Gyros Grecia cu pui, XXL'),('GYROS GRECIA AMESTEC (VPB) XXL','Gyros Grecia cu amestec, XXL'),('GYROS LIPIE PUIŞOR- MEDIU','Gyros la lipie cu pui, mediu'),('GYROS LIPIE PUIŞOR - XXL','Gyros la lipie cu pui, XXL'),('GYROS LIPIE AMESTEC(VPB)- MEDIU','Gyros la lipie cu amestec, mediu'),('GYROS LIPIE AMESTEC XXL','Gyros la lipie cu amestec, XXL'),('CRISPY GYROS','Crispy Gyros'),('CHEDDAR GYROS PUIȘOR','Cheddar Gyros cu pui'),('CHEDDAR GYROS AMESTEC (VPB)','Cheddar Gyros cu amestec'),('GYROS VEGAN','Gyros vegan'),('VEGGIE BOWL','Veggie Bowl'),('LEONIDAS PUIȘOR','Leonidas cu pui'),('LEONIDAS AMESTEC','Leonidas cu amestec'),('ȘNIȚEL PITA NEPICANT','Șnițel pita nepicant'),('ȘNIȚEL PITA PICANT','Șnițel pita picant'),('ZEUS ȘNIȚEL NEPICANT','Zeus cu șnițel'),('CRISPY MEDIU','Crispy la farfurie, mediu'),('CRISPY MEGA','Crispy la farfurie, mega'),('NUGGETS 4 BUC','Nuggets 4 bucăți'),('NUGGETS 6 BUC','Nuggets 6 bucăți'),('NUGGETS 9 BUC','Nuggets 9 bucăți'),('CHIKEN BOX','Chicken Box'),('FAMILY BOX','Family Box'),('CRISPY CHILDREN BOX','Crispy Children Box'),('GYMBOX PUIȘOR','Gymbox cu pui'),('GYMBOX AMESTEC (VPB)','Gymbox cu amestec'),('SALATĂ GYROS PUI','Salată Gyros cu pui'),('SALATĂ GYROS AMESTEC (VPB)','Salată Gyros cu amestec'),('SALATĂ ZEUS ȘNIȚEL NEPICANT','Salată Zeus cu șnițel nepicant'),('SALATĂ ZEUS ȘNIȚEL PICANT','Salată Zeus cu șnițel picant'),('CARTOFI PRĂJIȚI CU SOS CHEDDAR','Cartofi prăjiți cu sos cheddar'),('CARTOFI PRĂJIȚI PORȚIE INDIVIDUALĂ','Cartofi prăjiți'),('MENIU DE POST','Meniu de post'),('PIZZA LADENIA PUIȘOR','Pizza Ladenia cu pui'),('PIZZA LADENIA AMESTEC (VPB)','Pizza Ladenia cu amestec'),('PIZZA QUATRO STAGIONE','Pizza Quattro Stagioni'),('PIZZA CAPRICIOSSA','Pizza Capricciosa'),('PIZZA GYROS PUIȘOR','Pizza Gyros cu pui'),('PIZZA GYROS AMESTEC (VPB)','Pizza Gyros cu amestec'),('BURGER GYROS PUIȘOR','Burger Gyros cu pui'),('BURGER GYROS AMESTEC (VPB)','Burger Gyros cu amestec'),('BURGER APOLLO PUIȘOR','Burger Apollo cu pui'),('BURGER APOLLO AMESTEC (VPB)','Burger Apollo cu amestec'),('SALATĂ GRECEASCĂ','Salată grecească'),('KALIMERA','Kalimera'),('PITA CLASICA SPARTAN INCLUSIV LIPIE','Pita (lipie) Spartan'),('PITA GRECEASCĂ','Pita grecească')]
def spartan():
    key=lambda s:re.sub(r'[^A-ZĂÂÎȘȚ0-9()]','',s.upper().replace('Ş','Ș').replace('Ţ','Ț')); names={key(a):b for a,b in SP}
    L=[]; g=None; prev=None; fresh=True
    for i,r in rows('spartan.pdf'):
        full=[re.sub(r'\s+',' ',x) for x in r if x]; line=' '.join(full)
        if 'TOTAL' in line and 'kcal' not in line.lower():
            w=[int(x) for x in re.findall(r'(?<!\d)(\d{2,3})(?!\d)(?!\s*ml)',line)]
            k=line.find('CU PITA GRECEASC'); after=re.search(r'\d{2,3}',line[k:]) if k>=0 else None
            if fresh: g=int(after[0]) if after else (w[0] if w else None); fresh=False
            continue
        if not re.search('kcal',line,re.I): continue
        fresh=True
        q=next((j for j,x in enumerate(full) if re.search('kcal',x,re.I)),0); raw=' '.join(full[:q]); v=[]
        e=re.search(r'(\d+(?:[.,]\d+)?)\s*kcal',full[q],re.I)
        if not e: continue
        k=N(e[1])
        for x in full[q+1:]:
            m=re.match(r'\s*(\d+(?:[.,]\d+)?)',x); v.append(N(m[1]) if m else None)
        if len(v)<8 or None in v[:8]: bad.append(('spartan',raw,full)); continue
        rice=raw.startswith('*'); nm=prev if rice else names.get(key(raw))
        if not rice: prev=nm
        if not nm: continue
        if nm=='Nuggets 4 bucăți': g=112
        p,c,z,f,s,fb,na=v[:7]
        if good(k,p,c,f,fb): L.append(row(nm+(', cu orez' if rice else ''),k,p,c,f,s,z,na/400,g,'g','',fb))
        else: bad.append(('spartan',nm+(' orez' if rice else ''),[k,p,c,f,fb,round(4*p+4*c+9*f)]))
    return L
# ---- Rompetrol: running text, per 100 ml or g
def rompetrol():
    with pdfplumber.open(f'{SRC}/rompetrol.pdf') as p: T='\n'.join(pg.extract_text() or '' for pg in p.pages).split('\n')
    L=[]; title=None
    for i,l in enumerate(T):
        m=re.match(r'^(.{4,90}?)\s*[-–,]?\s*(\d{2,4})\s*(ml|g|gr)\.?\s*$',l.strip())
        if m and not re.search('valori|ingred|kcal|grăsimi|zaharuri|proteine',l,re.I) and any(re.match(r'\s*Ingrediente',x) for x in T[i+1:i+5]): title=(re.sub(r'\s+',' ',m[1].replace('*','')).strip(' -,.').replace('bautură','băutură').replace('machiatto','macchiato').replace('Fredo','Freddo').replace('seminte','semințe').replace('proaspat ','proaspăt '),int(m[2]),'ml' if m[3]=='ml' else 'g'); continue
        if re.match(r'Valori nutri[tț]ionale medii pentru 100',l) and title:
            s=' '.join(T[i:i+4]); g=lambda rx:(lambda m:N(m[1]) if m else None)(re.search(rx+r'\s*(\d+(?:[.,]\d+)?)',s))
            k=(lambda m:N(m[1]) if m else None)(re.search(r'/\s*(\d+(?:[.,]\d+)?)\s*kcal',s)); f,sa,c,z,p,sl=g('Gr[ăa]simi'),g('satura[tț]i'),g('Glucide'),g('Zaharuri'),g('Proteine'),g('Sare')
            if None in(k,f,c,p): bad.append(('rompetrol',title,s[:200])); continue
            if good(k,p,c,f): L.append(row(title[0],k,p,c,f,sa or 0,z or 0,sl or 0,title[1],title[2]))
            else: bad.append(('rompetrol',title,[k,p,c,f]))
            title=None
    return L
for name,fn in(('starbucks',lambda:sbux_food()+sbux_bev()),('mesopotamia',mesopotamia),('spartan',spartan),('rompetrol',rompetrol)):
    for d in save(name,fn()): print(f"{d['n']} | {d['k']} kcal P{d['p']} C{d['c']} G{d['f']} sare {d['sare']} | {d['g']} {d['u']} | {d['a'][:40]}")
print('---- lăsate afară',len(bad))
for b in bad: print(b)
