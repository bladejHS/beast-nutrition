# Splits a BLS name into the food itself and its states (raw, boiled, canned...), each with its Romanian forms: masculine, feminine, plural masculine, plural feminine.
import re
S={
'raw':'crud|crudă|cruzi|crude',
'boiled':'fiert|fiartă|fierți|fierte',
'cooked':'gătit|gătită|gătiți|gătite',
'steamed':'la abur|la abur|la abur|la abur',
'pressure-steamed':'fiert sub presiune|fiartă sub presiune|fierți sub presiune|fierte sub presiune',
'poached':'fiert ușor în apă|fiartă ușor în apă|fierți ușor în apă|fierte ușor în apă',
'stewed':'înăbușit|înăbușită|înăbușiți|înăbușite',
'braised without fat':'înăbușit fără grăsime|înăbușită fără grăsime|înăbușiți fără grăsime|înăbușite fără grăsime',
'braised':'înăbușit|înăbușită|înăbușiți|înăbușite',
'fried without fat (pan)':'la tigaie fără ulei|la tigaie fără ulei|la tigaie fără ulei|la tigaie fără ulei',
'fried without fat (oven)':'la cuptor fără ulei|la cuptor fără ulei|la cuptor fără ulei|la cuptor fără ulei',
'fried without fat':'prăjit fără ulei|prăjită fără ulei|prăjiți fără ulei|prăjite fără ulei',
'fried in oven':'la cuptor|la cuptor|la cuptor|la cuptor',
'fried (in oven)':'la cuptor|la cuptor|la cuptor|la cuptor',
'fried in butter':'prăjit în unt|prăjită în unt|prăjiți în unt|prăjite în unt',
'fried':'prăjit|prăjită|prăjiți|prăjite',
'deep-fried':'prăjit în baie de ulei|prăjită în baie de ulei|prăjiți în baie de ulei|prăjite în baie de ulei',
'grilled':'la grătar|la grătar|la grătar|la grătar',
'baked':'la cuptor|la cuptor|la cuptor|la cuptor',
'gratinated without fat (oven)':'gratinat fără ulei|gratinată fără ulei|gratinați fără ulei|gratinate fără ulei',
'gratinated':'gratinat|gratinată|gratinați|gratinate',
'deep-frozen':'congelat|congelată|congelați|congelate',
'canned':'la conservă|la conservă|la conservă|la conservă',
'drained':'scurs|scursă|scurși|scurse',
'dried':'uscat|uscată|uscați|uscate',
'smoked':'afumat|afumată|afumați|afumate',
'salted':'sărat|sărată|sărați|sărate',
'marinated':'marinat|marinată|marinați|marinate',
'pickled':'murat|murată|murați|murate',
'sweetened':'îndulcit|îndulcită|îndulciți|îndulcite',
'unsweetened':'neîndulcit|neîndulcită|neîndulciți|neîndulcite',
'breaded':'pane|pane|pane|pane',
'with skin':'cu piele|cu piele|cu piele|cu piele',
'without skin':'fără piele|fără piele|fără piele|fără piele',
'boneless':'fără os|fără os|fără os|fără os',
'lean':'slab|slabă|slabi|slabe',
'medium fat':'semigras|semigrasă|semigrași|semigrase',
'fat':'gras|grasă|grași|grase',
'raw cured':'crud-uscat|crud-uscată|crud-uscați|crud-uscate',
'cooked cured':'sărat și fiert|sărată și fiartă|sărați și fierți|sărate și fierte',
'fresh':'proaspăt|proaspătă|proaspeți|proaspete',
'roasted':'prăjit uscat|prăjită uscat|prăjiți uscat|prăjite uscat',
'toasted':'prăjit|prăjită|prăjiți|prăjite',
'with sauce':'cu sos|cu sos|cu sos|cu sos',
'without sauce':'fără sos|fără sos|fără sos|fără sos',
'in oil':'în ulei|în ulei|în ulei|în ulei',
'with bones':'cu os|cu os|cu os|cu os',
'gluten-free':'fără gluten|fără gluten|fără gluten|fără gluten',
'lactose-free':'fără lactoză|fără lactoză|fără lactoză|fără lactoză',
'vegan':'vegan|vegană|vegani|vegane',
'homemade':'de casă|de casă|de casă|de casă',
'light':'light|light|light|light',
'spreadable':'tartinabil|tartinabilă|tartinabili|tartinabile',
'(with fat and salt)':'cu grăsime și sare|cu grăsime și sare|cu grăsime și sare|cu grăsime și sare',
'suitable as baby food':'și pentru bebeluși|și pentru bebeluși|și pentru bebeluși|și pentru bebeluși',
'thickened':'îngroșat|îngroșată|îngroșați|îngroșate',
'sugared':'cu zahăr|cu zahăr|cu zahăr|cu zahăr',
'fortified with vitamins':'cu vitamine adăugate|cu vitamine adăugate|cu vitamine adăugate|cu vitamine adăugate',
'fortified with vitamins and minerals':'cu vitamine și minerale adăugate|cu vitamine și minerale adăugate|cu vitamine și minerale adăugate|cu vitamine și minerale adăugate',
'fortified with vitamins and calcium':'cu vitamine și calciu adăugate|cu vitamine și calciu adăugate|cu vitamine și calciu adăugate|cu vitamine și calciu adăugate',
}
KEYS=sorted(S,key=lambda k:-len(k))
def split(en):
    """'Salmon deep-frozen, poached' -> ('Salmon', ['deep-frozen','poached'])"""
    s=en.strip(); tail=[]
    while True:
        for k in KEYS:
            if s.endswith(k) and len(s)>len(k) and s[-len(k)-1] in ' ,':
                rest=s[:-len(k)].rstrip(' ,')
                # "beef and pork, lean) raw" keeps its bracket; a state inside an open bracket is not a state
                if rest.count('(')>rest.count(')') or not rest: continue
                # "3.5 % fat", "Beef tallow/fat", "Duck fat": part of the name unless it stands after a comma
                if k in ('fat','lean','light','fresh') and s[:-len(k)].rstrip(' ')[-1:]!=',': continue
                if re.search(r'\b(and|or|with|without|of|in|from|for|made|the|half)$',rest): continue
                tail.insert(0,k); s=rest; break
        else: return s,tail
