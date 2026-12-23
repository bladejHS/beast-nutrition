# Building the food data

Everything the app knows about food and products is static JSON in `public/`, made by the scripts here, in
`scripts/bls`, `scripts/dishes` and `scripts/menus`. They are run by hand, from a work folder with room for about 10 GB.

Layout: `<data>/work` holds a copy of the scripts (`cp -r scripts/off/* scripts/bls scripts/dishes scripts/menus <data>/work/`),
next to it `off-parquet/ off-csv2/ flat/ ocr/ rows/ packs/ bls/ menus/ menus-out/`. All commands run from `<data>/work`.
`run.sh` starts Python isolated (`-I`), so nothing downloaded can be imported by mistake.
Packages: pyarrow, numpy, requests, aiohttp, orjson, pdfplumber, openpyxl.

## Products with barcodes (Open Food Facts, ODbL)

```
bash run.sh fetch_off.py ../off-parquet .        # the daily parquet export, only the needed columns (0.6 GB instead of 7)
bash run.sh flat.py                              # one flat row per product
bash run.sh get_csv.py                           # the official table, for the products the parquet leaves out
bash run.sh extra_flat.py ../off-csv2/en.products.csv.zst ../flat/part-100.parquet
bash run.sh extra_imgs.py                        # label photos of the Romanian ones among them
bash run.sh jobs_all.py                          # label photos in order of need: p0 no values, p1 contradictions, p2 and p3 the rest
bash run.sh ocr_get.py jobs_p0.json ../ocr/p0.jsonl.gz                          # the text already read on each photo (AWS open data)
bash run.sh read_all.py ../ocr/p0.jsonl.gz ../ocr/p0.read.jsonl                 # the nutrition table, kept only when it proves itself
bash run.sh read_more.py ../ocr/p0.jsonl.gz ../ocr/p0.read.jsonl ../ocr/p0.more.jsonl
bash run.sh reads.py ../rows/reads.parquet ../ocr/*.read.jsonl ../ocr/*.more.jsonl
bash run.sh rows.py ../flat ../rows/reads.parquet ../rows/v3                    # which values are kept, product by product
bash run.sh nn_jobs.py                           # products with values and no name: the text of the front photo
bash run.sh ocr_get.py ../rows/noname_jobs.json ../ocr/noname.jsonl.gz
bash run.sh front.py ../ocr/noname.jsonl.gz ../rows/names.json
bash run.sh pack.py ../rows/v3 ../rows/names.json <repo>/public/branded/<usda date> ../packs <date>
```

A label counts as read only when its energy follows from its own macros, so a wrong digit is not taken over. `decide.py`
compares what people typed with what the label says and sets the flags the app shows (listed in `pack.py`).

The packs go to `public/branded/off-{ro,de,eu,world}-<date>`; `src/logic/packs.ts` holds the date (`DATE`). A rebuilt pack
needs a new date: the service worker keeps these files by address, and drops the shelves that are gone from the build.

## Simple foods with Romanian names (BLS 4.0, CC BY 4.0)

Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0, Deutsche Nährstoffdatenbank, Karlsruhe,
DOI 10.25826/Data20251217-134202-0, from https://blsdb.de/download. `bls/load.py` (from `<data>/bls`) turns the workbook into
`bls.json`; the names were translated by hand (`bls/ro_*.txt`, `bls/states.py`).

```
bash run.sh bls/build.py <repo>/public/foods.json <repo>/public/foods-bls.json <repo>/public/splendid.json <repo>/public/menus/{kfc,dabo,lidl-brutarie}.json
bash run.sh dishes/build.py <repo>/public/foods.json <repo>/public/foods-ro.json    # home recipes (dishes/recipes.py), after the BLS step
```

## Restaurants

From each chain's own document, per 100 g. Rows whose values contradict each other are left out and printed.

- `sbux-food.pdf`: https://www.starbucks.ro/sites/starbucks-ro-pwa/files/2026-08/Valori%20nutritionale%20si%20alergeni%20food%202026.pdf
- `sbux-bev.pdf`: https://www.starbucks.ro/sites/starbucks-ro-pwa/files/2026-03/Alergeni_TotBeverage_plus_Spring2026.pdf
- `mesopotamia.pdf`: https://www.mesopotamia.ro/wp-content/uploads/2026/06/Valori-Nutritionale-19.06.2026.pdf
- `spartan.pdf`: https://spartan.ro/wp-content/uploads/2025/01/LISTA_DE_INGREDIENTE_SI_GRAMAJE_-_Valabila_din_27.12.2024-meniuri-medii-si-pita-110-g-Leon.pdf
- `rompetrol.pdf`: https://www.rompetrol.ro/upload/files/info_nutritionale_922.pdf

```
bash run.sh menus/build.py ../menus ../menus-out
```
