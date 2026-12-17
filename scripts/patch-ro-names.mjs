// Adds the Romanian names in scripts/ro-foods.mjs that public/foods.json does not have yet, without rebuilding it from
// the USDA download (2026-12-17). Same matching as build-foods.mjs: the shortest description that contains every
// "must" text and none of the "not" texts. Running it twice is safe: a name already present is skipped.
// Usage: node scripts/patch-ro-names.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { RO } from './ro-foods.mjs';

const db = JSON.parse(readFileSync('public/foods.json', 'utf8'));
const have = new Set(db.ro.map(([, name]) => name));
const named = new Set(db.ro.map(([id]) => id));
const norm = (s) => s.toLowerCase();
const added = []; const missing = [];
for (const [ro, must, not] of RO) {
  if (have.has(ro)) continue;
  const hits = db.foods
    .filter((r) => !named.has(r[0]) && must.every((t) => norm(r[1]).includes(t)) && !(not ?? []).some((t) => norm(r[1]).includes(t)))
    .sort((a, b) => a[1].length - b[1].length);
  if (!hits[0]) { missing.push(ro); continue; }
  db.ro.push([hits[0][0], ro]); named.add(hits[0][0]); added.push(`${ro} <- ${hits[0][1]}`);
}
writeFileSync('public/foods.json', JSON.stringify(db));
console.log(added.join('\n'));
if (missing.length) console.log('NEGĂSITE:', missing.join('; '));
console.log(`${added.length} nume noi, ${db.ro.length} în total`);
