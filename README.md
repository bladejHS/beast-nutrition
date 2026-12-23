# NUTRIX

(formerly BEAST NUTRITION; renamed 2026-11-20. Repo, URL and storage keys keep the old name so data stays.)

Nutrition tracker built on the nutrition chapters of *The Muscle Ladder* (Jeff Nippard). Runs in the browser, data in localStorage.

`src/logic/calc.ts` and `review.ts` hold the book method. Carb cycling, meal planning, fasting and the rest sit on top and never change those numbers.

Foods, all static files in `public/`, read on the phone:

- `foods.json`: USDA FoodData Central (public domain), October 2026 CSV zip. `python -I scripts/usda-extract.py <zip> <dir>` pulls the tracker fields, `node scripts/build-foods.mjs <dir>/generic.json` writes the file (SR Legacy, Foundation, FNDDS).
- `foods-bls.json`: 6,731 simple foods of the German food tables with Romanian names. Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0, Karlsruhe, DOI 10.25826/Data20251217-134202-0, CC BY 4.0 (names translated, foods already in the app left out).
- `foods-ro.json`: 133 Romanian dishes worked out from home recipes (`scripts/dishes/recipes.py`) with BLS ingredients.
- `splendid.json`, `menus/*.json`: restaurant menus, each from the chain's own nutrition document.
- `branded/<date>`: USDA branded products (`python -I scripts/usda-branded.py <dir> public/branded/<date>`; a new date also needs `BRANDED` in `src/logic/packs.ts`).
- `branded/off-{ro,de,eu,world}-<date>`: 3,043,069 products and 3.2 million barcodes from Open Food Facts, in four shelves (Romania, Germany, the rest of Europe, the rest of the world), read on demand; a new date also needs `DATE` in `src/logic/packs.ts`. What is not there is looked up at Open Food Facts online.

`scripts/off/README.md` has the steps that make them, how typed values are checked against the label photos, and the addresses of all the documents. Open Food Facts data is under the Open Database License (ODbL), © Open Food Facts contributors.
