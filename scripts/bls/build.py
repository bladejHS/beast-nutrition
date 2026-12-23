# BLS 4.0 (Max Rubner-Institut, CC BY 4.0) with Romanian names -> one JSON file for the app. python build.py <foods.json> <menus…> <out>
import json,re,sys,collections,unicodedata
from bls.names import load
MICRO=['VITAA','VITC','VITD','VITE','VITK','THIA','RIBF','NIA','VITB6','VITB12','FOL','CA','MG','K','NA','FE','ZN',None,'P','FRUS','GLUS','F20:5CN3','F22:6CN3']
NAMES={'H725100':'Linte, uscată','H730000':'Linte roșie, uscată','H739400':'Fasole albă boabe, uscată','H770100':'Fasole mung, uscată','H702100':'Fasoliță (fasole cu ochi negri), uscată','H742100':'Fasole roșie kidney, uscată',
'G760400':'Mazăre verde boabe, uscată','G750400':'Soia boabe, uscată','G770400':'Năut, uscat','G780400':'Fasole Lima, uscată',
'X5A9040':'Sfeclă roșie înăbușită, cu grăsime','D079000':'Blat de pizza cu drojdie, crud','B254000':'Pâine toast mixtă de grâu și secară','B254072':'Pâine toast mixtă de grâu și secară, prăjită',
'X571143':'Fasole verde înăbușită, cu grăsime','X416913':'Supă de legume pasate','X513063':'Hribi (mânătărci) înăbușiți, cu grăsime','X570143':'Mazăre verde înăbușită, cu grăsime','X5A8000':'Fasole verde fiartă, cu sare',
'X552153':'Castraveți rumeniți și înăbușiți','X552043':'Castraveți înăbușiți, cu grăsime','X5A9000':'Morcovi fierți, cu sare','X5A7010':'Dovleac la cuptor, cu grăsime','X512053':'Gălbiori înăbușiți, cu grăsime',
'Y171123':'Inimă de vită rumenită și înăbușită, cu sos','Y184612':'Carne de vită rumenită și înăbușită, cu grăsime și sare','W811000':'Burtă de porc umplută (mezel), la cuptor','X4A1010':'Supă limpede de carne cu ou'}
fold=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.lower()) if not unicodedata.combining(c)).strip()
def tidy(n):
    n=n.replace('prăjite, prăjite în baie','prăjite în baie').replace('uscat la aer, uscat','uscat la aer').replace('sărat și fiert, fiert','sărat și fiert, reîncălzit').replace('sărată și fiartă, fiartă','sărată și fiartă, reîncălzită').replace('(sărat și afumat), afumat','(sărat și afumat)').replace('burtă afumată la cald, afumat','burtă afumată la cald')
    if n.startswith('Papanași prăjiți'): n=n.replace('Papanași prăjiți','Papanași')
    if n.count('tartinabil')>1 and n.endswith(', tartinabil'): n=n[:-12]
    if re.search('crud-usca|crud-afumat',n): n=re.sub(r', crud[ăe]?(?=,|$)','',n,count=1)
    if n.count('la conservă')>1 and n.endswith(', la conservă'): n=n[:-13]
    return n
def num(x):
    if isinstance(x,(int,float)): return float(x)
    return None if x in (None,'-') else 0.0
def rnd(x,k=None):
    if x is None: return None
    if x==0: return 0
    x=round(x,1 if abs(x)>=10 else 2) if k is None else float(f'{x:.3g}')
    return int(x) if x==int(x) else x
MEAT=re.compile(r'pui|curcan|porc|vit[ăe]|vițel|berbec|carne|cârna|șunc|bacon|pește|ton\b|hering|somon|cod\b|crevet|homar|anșoa|sepie|brânz|mozzarella|paste|orez|cartof|ouă|maionez|pâine')
def cat(code,n):
    """The shelf of a food; dishes made with vegetables are not vegetables, the app counts those for the five a day."""
    c=shelf(code,n); low=n.lower()
    if c!='Legume': return c
    if low.startswith('drojdie'): return 'Ingrediente'
    if low.startswith('tofu'): return 'Leguminoase'
    if low.startswith('gustare'): return 'Gustări'
    if 'fructe de mare' in low: return 'Pește și fructe de mare'
    return 'Mâncăruri gata' if re.match('quiche|tartă|chiftele|vafe|clătite|budincă|rösti|gulaș',low) or re.search(r'în aluat|\bpane\b',low) else c
def shelf(code,n):
    a,b=code[0],code[:2]; low=n.lower()
    if a in 'GHX' and re.match('linte (?!germ)|fasole (alb|roș|mung|lima)|năut|soia boabe',low) and not re.search('bacon|cârna|carne',low): return 'Leguminoase'
    if re.match('G7504|G7604|G770|G780|X5724|X574[2345]|X572153|X5A8030',code): return 'Leguminoase'
    if code=='H151000': return 'Băuturi'
    if re.match('Y9[1-4]|Y9A10',code) or code=='Y813452': return 'Mâncăruri gata'
    if a=='D' and re.search('sărat|șuncă|bacon',low): return 'Gustări' if low.startswith('covrigei') else 'Panificație'
    if a=='B': return 'Panificație'
    if a=='C':
        if b=='C6': return 'Băuturi'
        if b=='C5':
            if 'ciocolată' in low and not re.search('fulgi|musli|cereale',low): return 'Dulciuri'
            return 'Gustări' if re.search('nachos|tortilla|popcorn|floricele|pufuleți|snack|crackers',low) else 'Ingrediente' if 'malț' in low and 'extract' in low else 'Cereale mic dejun'
        return 'Cereale și paste'
    if a=='D': return 'Panificație' if re.match('aluat|foi |pâine|perle|blat de pizza',low) else 'Dulciuri'
    if a=='E': return 'Lactate și ouă' if b=='E1' else 'Cereale și paste'
    if a=='F':
        if re.match('suc|nectar|smoothie|băutur|must',low): return 'Băuturi'
        if re.match('chips|baton',low): return 'Gustări'
        return 'Nuci și semințe' if low.startswith('unt de') else 'Fructe'
    if a=='G': return 'Supe și sosuri' if low.startswith('supă') else 'Legume'
    if a=='H':
        if b in('H1','H2','H3','H4'): return 'Nuci și semințe'
        return 'Legume' if b in('H5','H6') else 'Băuturi' if low.startswith('băutură') else 'Leguminoase'
    if a=='K':
        if b in('K2','K3'): return 'Cereale și paste' if 'amidon' in low else 'Mâncăruri gata'
        return 'Cereale și paste' if b=='K5' else 'Supe și sosuri' if low.startswith('supă') else 'Mâncăruri gata' if 'pate' in low else 'Legume'
    if a=='M': return 'Lactate și ouă'
    if a in 'NP': return 'Băuturi'
    if a=='Q': return 'Nuci și semințe' if 'tahini' in low else 'Supe și sosuri' if b=='Q9' and re.match('maionez|dressing|sos',low) else 'Grăsimi și uleiuri'
    if a=='R': return 'Condimente' if b in('R1','R2') else 'Dulciuri' if b=='R3' else 'Supe și sosuri' if b=='R8' or low.startswith(('sos','supă')) else 'Ingrediente'
    if a=='S': return 'Gustări' if b=='S8' else 'Dulciuri'
    if a=='T': return 'Pește și fructe de mare'
    if a in 'UV':
        if b=='V0': return 'Pește și fructe de mare'
        if low.startswith(('sos','supă')): return 'Supe și sosuri'
        v,p='vită' in low,'porc' in low
        if v and p and not low.startswith('carne de vită'): return 'Mâncăruri gata' if a=='V' else 'Vită'
        if re.search('pui|găin|curc|raț|gâsc|gâșt|pasăre|cocoș|clapon',low): return 'Pasăre' if 'sălbatic' not in low else 'Miel, vițel, vânat'
        return 'Vită' if v else 'Porc' if p else 'Miel, vițel, vânat'
    if a=='W': return 'Mezeluri'
    if a=='X':
        if re.match('supă|sos|dressing|marinat|maionez|pesto|aioli|guacamole|tzatziki|ragu|gazpacho|borș',low): return 'Supe și sosuri'
        if b in('X1','X2','X5') and not MEAT.search(low): return 'Legume'
        return 'Mâncăruri gata'
    if a=='Y': return 'Dulciuri' if b in('Y8','Y9') and not re.search('carne|chiftea|hamburger|pește|cârna|pui|cartofi',low) else 'Mâncăruri gata'
# the energy of these five is above what their own carbohydrates and fat can give: taken from the macros instead
BYMACRO={'S151000','S311000','S320000','S330000','S331000'}
GLASS=[(r'^N|^C6|^H8',lambda n:'praf' not in n,[['1 pahar (250 ml)',250]]),(r'^P1',lambda n:True,[['1 doză (330 ml)',330],['1 halbă (500 ml)',500]]),(r'^P[23]',lambda n:True,[['1 pahar (150 ml)',150]]),(r'^P[4567]',lambda n:True,[['1 păhărel (40 ml)',40]]),(r'^P9',lambda n:True,[['1 pahar (250 ml)',250]])]
def portions(code,n,k):
    low=n.lower()
    for rx,ok,p in GLASS:
        if re.match(rx,code) and ok(low) and k=='Băuturi': return p
    if k=='Băuturi' and code[0]=='F': return [['1 pahar (250 ml)',250]]
    if code[:2] in('M1','M2') and re.match('lapte|chefir|băutură|ayran|zer',low) and 'praf' not in low and 'condensat' not in low: return [['1 pahar (250 ml)',250]]
    if code[:2]=='E1' and low.startswith('ou de găină'): return [['1 ou mediu (50 g, fără coajă)',50]]
    if code[0]=='Q' and k=='Grăsimi și uleiuri': return [['1 lingură (10 g)',10],['1 linguriță (5 g)',5]]
    return []
def main(foods,out,extra):
    L=load(); app=json.load(open(foods,encoding='utf8'))
    taken={n for _,n in app['ro']}|{'Dextrină ciclică (HBCD)','Jumări de porc','Mici, la grătar','Mici, cruzi','Tobă de porc','Zacuscă de vinete','Cozonac cu nucă și cacao'}
    for m in extra: taken|={r['n'] for r in json.load(open(m,encoding='utf8'))}
    taken={fold(n) for n in taken}|{fold(f[1]) for f in app['foods']}
    rows=[]; seen={}; st=collections.Counter(); odd=[]
    for r,n in L:
        code=r['BLS Code']; n=NAMES.get(code) or tidy(n)
        v={k:num(r.get(k)) for k in('ENERCC','PROT625','CHO','FAT','FIBT','SUGAR','FASAT','ALC','NACL','NA')}
        if v['ENERCC'] is None or any(v[k] is None for k in('PROT625','CHO','FAT')): st['fără valori']+=1; print('GOL',code,n,v); continue
        e=4*v['PROT625']+4*v['CHO']+9*v['FAT']+2*(v['FIBT'] or 0)+7*(v['ALC'] or 0)
        if abs(e-v['ENERCC'])>max(12,.08*v['ENERCC']): odd.append((code,n,v['ENERCC'],round(e),v))
        if code in BYMACRO: v['ENERCC']=e
        if v['NA'] is None and v['NACL'] is not None: v['NA']=v['NACL']*400
        mic=[None if k is None else num(r.get(k)) for k in MICRO]
        if mic[8] is not None: mic[8]/=1000
        if n in seen: print('REPETAT',n,code,seen[n]); st['repetat']+=1; continue
        seen[n]=code
        rows.append([code,n,r['Food name'],cat(code,n),v,mic])
    json.dump([[c,n,en,v,mic] for c,n,en,k,v,mic in rows],open('../bls/all-ro.json','w',encoding='utf8'),ensure_ascii=False)
    by={x[1]:x for x in rows}; keep=[]
    for x in rows:
        if fold(x[1]) in taken: st['deja în aplicație']+=1; continue
        m=re.search(r', congelat[ăe]?|, congelați',x[1])
        if m:
            y=by.get(x[1].replace(m[0],''))
            if y and all(abs((x[4][k] or 0)-(y[4][k] or 0))<=max(t,.04*(y[4][k] or 0)) for k,t in(('ENERCC',4),('PROT625',.5),('CHO',.5),('FAT',.5))): st['congelat, la fel ca proaspăt']+=1; continue
        keep.append(x)
    cats=sorted({x[3] for x in keep}); ci={c:i for i,c in enumerate(cats)}
    data={'cats':cats,'foods':[[c,n,en,ci[k],round(v['ENERCC']),rnd(v['PROT625']),rnd(v['CHO']),rnd(v['FAT']),rnd(v['FIBT']),rnd(v['SUGAR']) ,rnd(v['FASAT']),None if v['NA'] is None else round(v['NA']),[rnd(z,1) for z in mic],*([p] if (p:=portions(c,n,k)) else [])] for c,n,en,k,v,mic in keep]}
    json.dump(data,open(out,'w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
    print(dict(st),'rămân',len(keep)); print(collections.Counter(x[3] for x in keep).most_common())
    print('energie nepotrivită',len(odd))
    for o in odd[:40]: print(o)
    print('fără fibre',sum(x[4]['FIBT'] is None for x in keep),'fără zahăr',sum(x[4]['SUGAR'] is None for x in keep),'fără saturate',sum(x[4]['FASAT'] is None for x in keep),'fără sodiu',sum(x[4]['NA'] is None for x in keep))
main(sys.argv[1],sys.argv[2],sys.argv[3:])
