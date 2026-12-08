# Pulls fructose, glucose, EPA and DHA for the generic USDA foods (2026-12-09), so the fuel panel can split sugars
# and count EPA+DHA. Streams the zip like usda-extract.py. Keys match foods.json ids: NDB number for SR Legacy, else FDC id.
# Usage: python -I scripts/usda-extra.py <FoodData_Central_csv.zip> <out.json>
import csv
import io
import json
import sys
import zipfile

csv.field_size_limit(10 ** 7)
zip_path, out = sys.argv[1], sys.argv[2]
zf = zipfile.ZipFile(zip_path)
root = zf.namelist()[0].split('/')[0]


def rows(name):
    with zf.open(f'{root}/{name}.csv') as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding='utf-8', newline=''))


# fructose, glucose, EPA (20:5 n-3), DHA (22:6 n-3), by nutrient number
WANT = ['212', '211', '629', '621']
nid_slot = {}
for r in rows('nutrient'):
    nbr = r['nutrient_nbr'].removesuffix('.0')
    if nbr in WANT:
        nid_slot[r['id']] = WANT.index(nbr)
sr = {r['fdc_id']: r['NDB_number'] for r in rows('sr_legacy_food')}
GENERIC = {'foundation_food', 'sr_legacy_food', 'survey_fndds_food'}
generic = {r['fdc_id'] for r in rows('food') if r['data_type'] in GENERIC}
vals = {}
for r in rows('food_nutrient'):
    s = nid_slot.get(r['nutrient_id'])
    if s is None or r['fdc_id'] not in generic:
        continue
    try:
        v = float(r['amount'])
    except ValueError:
        continue
    vals.setdefault(r['fdc_id'], [None] * 4)[s] = round(v, 3)
res = {str(sr.get(fdc) or fdc): v for fdc, v in vals.items()}
with open(out, 'w', encoding='utf-8') as fh:
    json.dump(res, fh)
print(len(res), 'foods with values')
