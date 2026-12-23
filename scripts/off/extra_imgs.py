import json, requests, time, pyarrow.parquet as pq
ro=json.load(open('../rows/extra_ro.json')); codes=[c for c,u in ro]; print(len(codes)); jobs=[]; meta={}
S=requests.Session(); S.headers['User-Agent']='NutritionPackCheck/1.0'
for i in range(0,len(codes),100):
    for k in range(4):
        r=S.get('https://world.openfoodfacts.org/api/v2/search',params={'code':','.join(codes[i:i+100]),'fields':'code,images,product_name_ro,product_name,lang','page_size':100},timeout=90)
        if r.status_code==200: break
        print(i,r.status_code); time.sleep(20)
    else: continue
    P=r.json().get('products',[])
    for p in P:
        im=p.get('images') or {}; ids=[]
        sel=im.get('selected',{}).get('nutrition',{}) if isinstance(im.get('selected'),dict) else {}
        for x in sel.values(): ids.append(str(x.get('imgid')))
        for k,x in im.items():
            if k.startswith('nutrition') and isinstance(x,dict) and x.get('imgid'): ids.append(str(x['imgid']))
        for d in dict.fromkeys(ids): jobs.append([p['code'],d])
        meta[p['code']]={'ro':p.get('product_name_ro'),'name':p.get('product_name'),'lang':p.get('lang')}
    print(i,len(P),len(jobs),flush=True); time.sleep(7)
json.dump(jobs,open('jobs_extra_ro.json','w')); json.dump(meta,open('../rows/extra_ro_meta.json','w',encoding='utf8'),ensure_ascii=False)
