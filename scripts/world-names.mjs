// 2026-11-28, the user: "vreau să mai adaugi și produse noi din toată lumea în aplicație". Romanian names for the
// dishes and foods of other cuisines that USDA already has (FNDDS and SR Legacy), so they come up in a Romanian
// search and can be used by the meal plans. Appends to the `ro` list of public/foods.json; an id named already stays.
// Usage: node scripts/world-names.mjs
import { readFileSync, writeFileSync } from 'node:fs';

export const WORLD = [
  // Orientul Mijlociu și Mediterana
  [16137, 'Hummus de casă'], [2707408, 'Falafel'], [16138, 'Falafel de casă'], [2707483, 'Sandviș cu falafel'],
  [18042, 'Lipie pita integrală'], [2709131, 'Tabouleh'], [2710049, 'Baba ganoush (cremă de vinete)'], [2705448, 'Tzatziki'],
  [2706962, 'Gyros (sandviș)'], [2708729, 'Spanakopita'], [2706621, 'Sarmale în foi de viță, cu vită și orez (dolma)'],
  [2708044, 'Baklava'], [2708215, 'Chipsuri de pita'],
  // Asia
  [2708959, 'Sushi'], [2708960, 'Sushi cu avocado'], [2708961, 'Sushi California'], [2708963, 'Sushi cu somon'], [2708964, 'Sushi cu creveți'],
  [16112, 'Miso'], [16126, 'Tofu ferm (nigari)'], [16127, 'Tofu moale'], [16159, 'Tofu extra ferm'], [16114, 'Tempeh'],
  [2707436, 'Edamame fiert'], [2710077, 'Kimchi'], [2708804, 'Pad thai'], [2708806, 'Pad thai cu pui'], [2708800, 'Lo mein cu creveți'],
  [2706794, 'Pui General Tso'], [2708950, 'Bibimbap'], [2709155, 'Ramen cu pui'], [2709154, 'Ramen cu vită'], [2708724, 'Bao (chiflă la abur)'],
  [2708705, 'Wonton prăjit (găluște asiatice)'], [22954, 'Rulouri de primăvară cu pui (egg rolls)'], [22955, 'Rulouri de primăvară cu legume'],
  [2707445, 'Sos teriyaki'], [16124, 'Sos tamari'], [11445, 'Alge kelp'],
  [20133, 'Tăiței de orez, cruzi'], [20134, 'Tăiței de orez, fierți'], [20114, 'Tăiței soba, cruzi'], [20116, 'Tăiței somen, cruzi'],
  [2708162, 'Rondele de orez expandat'], [2708163, 'Crackers din orez'], [12118, 'Lapte de cocos (conservă)'],
  // India
  [28307, 'Pâine naan'], [28287, 'Naan integral'], [2708730, 'Samosa'], [2710178, 'Sos curry'], [2706538, 'Biryani cu pui'],
  [2706490, 'Biryani cu carne'], [2707427, 'Dal (linte indiană)'], [2707431, 'Curry de linte'], [2706437, 'Curry de pui'], [2706388, 'Curry de vită'],
  // America Latină
  [28295, 'Lipie tortilla integrală'], [18363, 'Tortilla din porumb'], [22917, 'Burrito cu vită și fasole'], [22918, 'Burrito cu fasole și brânză'],
  [18360, 'Foi de tacos coapte'], [2708566, 'Enchilada cu vită'], [2708591, 'Quesadilla cu brânză'], [2708604, 'Fajita cu pui'],
  [2708577, 'Nachos cu brânză'], [22904, 'Chili con carne cu fasole'], [2709307, 'Guacamole'], [2709736, 'Salsa'], [2709737, 'Pico de gallo'],
  [2706463, 'Ceviche'], [2708709, 'Empanada'], [2707828, 'Arepa'], [2708070, 'Churros'], [2708202, 'Chipsuri tortilla'],
  [9277, 'Banane plantain, crude'], [9278, 'Plantain copt'], [11134, 'Manioc (cassava), crud'], [2709564, 'Manioc fiert'], [9144, 'Jackfruit'], [11518, 'Taro, crud'],
  // Europa și America de Nord
  [2706711, 'Paella cu fructe de mare'], [2708722, 'Gnocchi de cartofi'], [2708720, 'Pierogi'], [2708344, 'Găluște umplute, fără carne'],
  [2710175, 'Sos pesto'], [1036, 'Ricotta integrală (ca urda)'], [2710028, 'Ratatouille'], [2708731, 'Quiche cu carne'], [2708341, 'Clătită (crêpe)'],
  [2705702, 'Tiramisu'], [2707861, 'Cheesecake'], [18239, 'Croissant cu unt'], [43109, 'Covrig moale (pretzel)'], [18367, 'Vafe (waffles)'],
  [2706382, 'Stroganoff de vită'], [2706594, 'Plăcintă ciobănească (shepherd\'s pie)'], [21224, 'Pizza cu brânză'], [2706920, 'Hamburger'],
  [2706167, 'Hot dog de vită'], [2705860, 'Jerky de vită (carne uscată)'], [2705394, 'Kefir'],
  // cereale din toată lumea
  [20142, 'Teff, crud'], [20140, 'Alac (spelt), crud'], [2710828, 'Farro, crud'], [20008, 'Hrișcă, boabe'], [12147, 'Semințe de pin'],
];

const path = 'public/foods.json';
const data = JSON.parse(readFileSync(path, 'utf8'));
const known = new Set(data.foods.map((f) => f[0]));
const named = new Set(data.ro.map((r) => r[0]));
const taken = new Set(data.ro.map((r) => r[1]));
let added = 0;
for (const [id, name] of WORLD) {
  if (!known.has(id)) { console.warn('lipsește din bază:', id, name); continue; }
  if (named.has(id) || taken.has(name)) continue;
  data.ro.push([id, name]); named.add(id); taken.add(name); added++;
}
writeFileSync(path, JSON.stringify(data));
console.log(`${added} denumiri noi, ${data.ro.length} în total`);
