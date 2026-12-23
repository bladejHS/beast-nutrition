import openpyxl, json, re, collections
wb=openpyxl.load_workbook('x/BLS_4_0_2025_DE/BLS_4_0_Daten_2025_DE.xlsx',read_only=True)
ws=wb.worksheets[0]; it=ws.iter_rows(values_only=True); h=next(it)
cols={}
for i,x in enumerate(h):
    x=str(x)
    if 'Datenherkunft' in x or 'Referenz' in x: continue
    cols[x.split(' ')[0] if i>2 else x]=i
rows=[]
for r in it:
    rows.append({k:r[i] for k,i in cols.items()})
json.dump(rows,open('bls.json','w',encoding='utf8'),ensure_ascii=False)
print(len(rows), list(cols)[:140])
c=collections.Counter(x['BLS Code'][0] for x in rows); print(c)
