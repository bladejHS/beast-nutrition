// Adds fructose, glucose, EPA and DHA (g per 100 g) to the micro arrays of public/foods.json (2026-12-09).
// Run after: python -I scripts/usda-extra.py <FoodData_Central_csv.zip> <extra.json>
// Usage: node scripts/patch-foods-extra.mjs <extra.json>
// The four values go after the 19 micronutrients, in MICRO_KEYS order (fru, glu, epa, dha); null stays "no data".
// Running it twice is safe: rows that already have 23 values get them replaced, not appended again.
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 19;
const extra = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const db = JSON.parse(readFileSync('public/foods.json', 'utf8'));
let hit = 0;
for (const row of db.foods) {
  const micro = row[12];
  if (!Array.isArray(micro)) continue;
  const v = extra[String(row[0])] ?? [null, null, null, null];
  if (extra[String(row[0])]) hit++;
  row[12] = [...micro.slice(0, BASE), ...v.map((x) => (x == null ? null : Math.round(x * 1000) / 1000))];
}
writeFileSync('public/foods.json', JSON.stringify(db));
console.log(`${db.foods.length} alimente, ${hit} cu fructoză/glucoză/EPA/DHA din USDA`);
