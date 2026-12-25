/* How to cook a planned meal so it comes out good (2026-11-16, the user: "la mese spune-mi și modul de preparare ca
   să iasă bune"). The meal's foods are matched by name to a technique: the times, the temperatures, the doneness
   signs and the one trick that keeps each food juicy or crisp. The steps start with what takes longest, then the
   protein, the vegetables, and end at the plate. Every quantity is the raw weight the plan gives.
   2026-12-25: only what is on the plate is named. Foods cooked alike share one step, ready foods are not cooked, and a
   dish that is more than a plate (a wrap, a curry, an omelette) says in its own words how it comes together. */
import type { Role } from './mealplan.ts';
import { de } from './words.ts';

export interface PrepItem { name: string; g: number; role?: Role }
export interface Prep { steps: string[]; tips: string[]; min: number }

type Kind = 'slow' | 'carb' | 'protein' | 'veg' | 'raw' | 'fat';
/** The rest of the plate, where a way of cooking leans on it: `oil` in grams, 0 when there is too little of it to share. */
interface Plate { boil: boolean; hot: boolean; salad: boolean; pasta: boolean; oil: number; has: (re: RegExp) => boolean }
/** `tip`: said when this way of cooking is. `note`: said when a dish names the food in its own words instead. */
interface Tech { re: RegExp; kind: Kind; min: number; say: (g: number, who: string, on: Plate) => string; tip?: string; note?: string }
/** The foods of the plate that are cooked alike. */
interface Row { t: Tech; items: PrepItem[] }

const r10 = (v: number) => Math.max(10, Math.round(v / 10) * 10);
const salt = (g: number) => Math.max(1, Math.round(g / 100)); // about 1 % of the meat's weight
const tsp = (g: number) => { const t = g / 4.5, n = Math.round(t); return t < 0.75 ? 'jumătate de linguriță' : t < 1.25 ? 'o linguriță' : t < 1.75 ? 'o linguriță și jumătate' : `${n} ${de(n)}lingurițe`; };
/** A litre for every 100 g of pasta, to the half litre. */
const litres = (g: number) => Math.max(1, Math.round(g / 50) / 2);
const and = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} și ${list.at(-1) ?? ''}` : list[0] ?? '');
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The names a cook would not say as the food base writes them. */
const SAY: Record<string, string> = { 'Ton la conservă în apă': 'ton', 'Ton la conservă în ulei': 'ton', 'Ovăz fulgi, crud': 'fulgi de ovăz', 'Whey (proteină din zer)': 'whey', 'Telemea tip feta': 'telemea', 'Rondele de orez expandat': 'rondele de orez', 'Țelină apio': 'țelină', 'Albuș de ou': 'albușuri' };
/** "Piept de pui, crud" → "piept de pui", "Orez brun crud" → "orez brun". */
const plain = (name: string) => {
  const said = SAY[name];
  if (said) return said;
  const base = (name.split(/[,(]/)[0] ?? name).replace(/\s+(?:crud|crudă|cruzi|crude|uscat|uscată|uscate|\d+(?:[.,]\d+)?\s?%)(?=\s|$)/gi, '').trim();
  return base.charAt(0).toLowerCase() + base.slice(1);
};

/** A food's first word with its article: a recipe says "taie castraveții", not "taie castraveți". */
export const THE: Record<string, string> = {
  afine: 'afinele', albușuri: 'albușurile', alune: 'alunele', ananas: 'ananasul', arahide: 'arahidele', ardei: 'ardeiul', avocado: 'avocado', baghetă: 'bagheta', banană: 'banana', broccoli: 'broccoli', brânză: 'brânza', bulgur: 'bulgurul',
  caise: 'caisele', caju: 'caju', carne: 'carnea', cartofi: 'cartofii', cașcaval: 'cașcavalul', castraveți: 'castraveții', căpșuni: 'căpșunile', ceapă: 'ceapa', ciuperci: 'ciupercile', cireșe: 'cireșele', cod: 'codul', conopidă: 'conopida', cotlet: 'cotletul', creveți: 'creveții', curmale: 'curmalele', cuscus: 'cuscusul',
  dovlecei: 'dovleceii', edamame: 'boabele de edamame', fasole: 'fasolea', fistic: 'fisticul', fulgi: 'fulgii', guacamole: 'guacamole', hering: 'heringul', hrișcă: 'hrișca', hummus: 'hummusul', iaurt: 'iaurtul', jerky: 'jerky-ul', kale: 'kale-ul', kiwi: 'kiwi', lapte: 'laptele', linte: 'lintea', lipie: 'lipia',
  macrou: 'macroul', mandarine: 'mandarinele', mango: 'mango', mazăre: 'mazărea', mălai: 'mălaiul', măr: 'mărul', mei: 'meiul', miere: 'mierea', migdale: 'migdalele', morcovi: 'morcovii', mozzarella: 'mozzarella', mure: 'murele', mușchi: 'mușchiul', năut: 'năutul', nuci: 'nucile', orez: 'orezul', orz: 'orzul',
  pară: 'para', parmezan: 'parmezanul', paste: 'pastele', pastramă: 'pastrama', păstrăv: 'păstrăvul', pâine: 'pâinea', pesto: 'pesto', piept: 'pieptul', piersică: 'piersica', porumb: 'porumbul', portocală: 'portocala', praz: 'prazul', pulpă: 'pulpa', quinoa: 'quinoa', rondele: 'rondelele', roșii: 'roșiile', rucola: 'rucola',
  salată: 'salata', semințe: 'semințele', sfeclă: 'sfecla', skyr: 'skyr-ul', somon: 'somonul', spanac: 'spanacul', sparanghel: 'sparanghelul', stafide: 'stafidele', struguri: 'strugurii', șalău: 'șalăul', tahini: 'tahini', tăiței: 'tăițeii', telemea: 'telemeaua', tilapia: 'tilapia', tofu: 'tofu-ul', ton: 'tonul', țelină: 'țelina',
  ulei: 'uleiul', unt: 'untul', varză: 'varza', vinete: 'vinetele', whey: 'whey-ul', zmeură: 'zmeura',
};
const EGG = /^ou(?=[\s,]|$)/i;
const eggs = (g: number) => Math.max(1, Math.round(g / 55));
/** `the`: with its article. */
const nameOf = (i: PrepItem, the = false) => {
  const n = eggs(i.g);
  if (EGG.test(i.name)) return the ? (n === 1 ? 'oul' : `cele ${n} ${de(n)}ouă`) : n === 1 ? 'un ou' : `${n} ${de(n)}ouă`;
  const short = plain(i.name), first = short.split(' ')[0] ?? '';
  return the ? `${THE[first] ?? first}${short.slice(first.length)}` : short;
};
const grams = (list: PrepItem[]) => Math.round(list.reduce((s, i) => s + i.g, 0));

/** First match wins: the specific names before the general ones. */
const TECH: Tech[] = [
  // ---- ready to eat: nothing here goes on the fire
  { re: /rondele de orez|crackers/i, kind: 'raw', min: 0, say: (g) => `Rondelele de orez (${g} g) le scoți din pachet chiar înainte de masă: la aer se înmoaie.` },
  { re: /(?:fasole|năut|linte|mazăre)[^,]* fi[ae]rt/i, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): din conservă, clătești și scurgi, sau fierbi de cu seară.` },
  { re: /afumat/i, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): gata de mâncat, rece. E deja sărat, așa că nu mai pui sare.` },
  { re: /feliat|pastram|jerky|șuncă|parizer|salam(?:\s|$)/i, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): gata de mâncat, nu se mai gătește.` },
  { re: /hummus|tahini|guacamole|pesto/i, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): întinzi un strat subțire, rece.` },
  { re: /cașcaval|mozzarella|brânz[ăa] de capr|gouda|emmental/i, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): tai felii subțiri sau întinzi, rece.` },
  { re: /telemea|feta(?:\s|$)/i, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): sfărâmată deasupra, la final.` },
  { re: /baghet/i, kind: 'raw', min: 0, say: (g) => `Bagheta (${g} g) o tai pe lung și o umpli.` },
  { re: /lapte de cocos/i, kind: 'raw', min: 0, say: (g) => `Laptele de cocos (${g} g) îl torni în tigaie după ce carnea s-a rumenit și lași totul să fiarbă încet 10–15 minute.` },
  { re: /whey/i, kind: 'raw', min: 0, say: (g, _who, on) => on.hot
    ? `Whey-ul (${g} g) îl amesteci doar după ce ai luat totul de pe foc și a stat un minut: la fierbere se brânzește și face cocoloașe.`
    : `Whey-ul (${g} g) cu 250–300 ml apă rece: întâi apa în shaker, apoi pudra, ca să nu se lipească de fund.` },
  { re: /iaurt|brânz[ăa] de vaci|cottage|skyr|ricotta/i, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): din frigider, fără gătit.` },
  // ---- what takes longest ----
  { re: /fasole (neagr|alb|boabe)|năut usc|fasole usc/i, kind: 'slow', min: 75, say: (g, who) => `${who} (${g} g, boabe uscate): la înmuiat de cu seară, în apă de trei ori cât boabele. Scurgi, pui apă proaspătă și fierbi la foc mic 60–90 de minute, până se strivesc ușor între degete. Sarea abia în ultimele 10 minute, altfel rămân tari.` },
  { re: /linte roșie/i, kind: 'slow', min: 15, say: (g) => `Clătește lintea roșie (${g} g) și fierbe-o în ${r10(g * 3)} ml apă 12–15 minute, fără sare până la final. O frunză de dafin în apă îi dă gust.` },
  { re: /linte/i, kind: 'slow', min: 25, say: (g) => `Clătește lintea (${g} g) și fierbe-o în ${r10(g * 3)} ml apă 20–25 de minute, fără sare până la final. O frunză de dafin în apă îi dă gust.` },
  { re: /orez brun/i, kind: 'slow', min: 40, say: (g) => `Clătește orezul brun (${g} g), pune-l cu ${r10(g * 2.2)} ml apă și un praf de sare; după ce clocotește, capac și foc mic 35–40 de minute, apoi 10 minute acoperit, de pe foc.` },
  { re: /orz perlat/i, kind: 'slow', min: 35, say: (g) => `Fierbe orzul (${g} g) în ${r10(g * 3)} ml apă cu sare 30–35 de minute, până e moale dar cu bob, apoi scurge-l.` },
  { re: /sfecl/i, kind: 'slow', min: 50, say: (g) => `Sfecla (${g} g) se coace înfășurată în folie la 200 °C, 45–60 de minute, până intră cuțitul ușor; o cojești caldă. Mai repede: sfeclă gata fiartă, din vid.` },
  { re: /cartofi dulci/i, kind: 'slow', min: 30, say: (g, _who, on) => `Taie cartofii dulci (${g} g) cuburi de 2–3 cm, amestecă-i cu sare${on.oil ? ', boia și o parte din ulei' : ' și boia'}; cuptor la 200 °C, 25–30 de minute, întorși la jumătate (air fryer: 190 °C, 18 minute).` },
  { re: /cartofi/i, kind: 'slow', min: 35, say: (g, _who, on) => on.boil
    ? `Pune cartofii (${g} g) în apă rece cu sare, dă-i în clocot și fierbe-i 15–20 de minute, până intră furculița fără efort.`
    : `Taie cartofii (${g} g) cuburi de 2–3 cm, clătește-i de amidon și usucă-i bine cu un prosop. Amestecă-i cu sare${on.oil ? ', boia și o parte din ulei' : ' și boia'}; cuptor la 220 °C, 30–35 de minute, întorși la jumătate, sau air fryer la 200 °C, 20 de minute. Uscați înainte = crocanți după.` },
  // ---- the carbs: the noodles are named after rice too, so they come before it
  { re: /tăiței soba/i, kind: 'carb', min: 5, say: (g) => `Fierbe tăițeii soba (${g} g) 4–5 minute în multă apă, apoi clătește-i sub apă rece, ca să nu se lipească.` },
  { re: /tăiței de orez/i, kind: 'carb', min: 8, say: (g) => `Tăițeii de orez (${g} g) îi ții 8 minute în apă fierbinte luată de pe foc, îi scurgi și îi treci 1 minut prin tigaie cu restul.` },
  { re: /tăiței/i, kind: 'carb', min: 8, say: (g) => `Fierbe tăițeii (${g} g) cât scrie pe pachet, apoi clătește-i sub apă rece, ca să nu se lipească.` },
  { re: /basmati/i, kind: 'carb', min: 22, say: (g) => `Clătește orezul basmati (${g} g) de 3–4 ori, până apa iese limpede. Pune-l cu ${r10(g * 1.5)} ml apă și un praf de sare; la clocot pui capacul, foc mic 12 minute, apoi 10 minute de pe foc, acoperit. Îl afânezi cu furculița: bob lângă bob, nelipit.` },
  { re: /orez/i, kind: 'carb', min: 22, say: (g) => `Clătește orezul (${g} g) până apa iese limpede. Pune-l cu ${r10(g * 1.6)} ml apă și un praf de sare; la clocot, capac și foc mic 12–14 minute, apoi 10 minute de pe foc, acoperit, ca să se termine în aburi. Nu-l amesteca cât fierbe.` },
  { re: /quinoa/i, kind: 'carb', min: 20, say: (g) => `Clătește bine quinoa (${g} g), altfel e amară. Pune-o cu ${r10(g * 2)} ml apă și sare, 15 minute la foc mic cu capac, apoi 5 minute de pe foc.` },
  { re: /bulgur/i, kind: 'carb', min: 15, say: (g) => `Bulgurul (${g} g) îl rumenești 1 minut în cratiță, adaugi ${r10(g * 2)} ml apă fierbinte cu sare și-l lași 12 minute la foc mic, acoperit.` },
  { re: /hrișc/i, kind: 'carb', min: 18, say: (g) => `Prăjește hrișca (${g} g) 2 minute în cratița uscată, până miroase a nucă, apoi ${r10(g * 2)} ml apă cu sare, 15 minute la foc mic, acoperit.` },
  { re: /^mei(?:\s|$)/i, kind: 'carb', min: 22, say: (g) => `Clătește meiul (${g} g) cu apă fierbinte, apoi fierbe-l în ${r10(g * 2.5)} ml apă cu sare 20 de minute, acoperit.` },
  { re: /cuscus/i, kind: 'carb', min: 6, say: (g) => `Toarnă peste cuscus (${g} g) ${r10(g * 1.2)} ml apă clocotită cu sare, acoperă 5 minute, apoi afânează-l cu furculița.` },
  { re: /paste/i, kind: 'carb', min: 12, say: (g) => `Fierbe pastele (${g} g) în ${litres(g).toLocaleString('ro-RO')} l apă clocotită cu ${Math.round(litres(g) * 10)} g sare, cu un minut mai puțin decât scrie pe pachet (al dente). Păstrează o cană din apa lor: leagă sosul.` },
  { re: /mălai/i, kind: 'carb', min: 20, say: (g) => `Pune ${r10(g * 4)} ml apă cu sare la fiert; când clocotește, toarnă mălaiul (${g} g) în ploaie, amestecând continuu ca să nu facă cocoloașe, apoi 15–20 de minute la foc mic, amestecând des.` },
  { re: /ovăz/i, kind: 'carb', min: 5, say: (g) => `Fierbe ovăzul (${g} g) în ${r10(g * 3)} ml apă 3–5 minute, amestecând, cu un praf de sare (scoate dulceața în față).` },
  { re: /lipie|tortilla/i, kind: 'carb', min: 2, say: () => 'Încălzește lipia 20 de secunde pe fiecare parte într-o tigaie uscată: devine moale și nu se rupe.' },
  { re: /pâine/i, kind: 'carb', min: 3, say: (g) => `Pâinea (${g} g) o prăjești 1–2 minute, în prăjitor sau în tigaia uscată.` },
  { re: /porumb/i, kind: 'carb', min: 4, say: (g) => `Porumbul (${g} g) îl rumenești 3–4 minute în tigaia uscată, până prinde pete aurii: devine dulce și afumat.` },
  { re: /curmale/i, kind: 'raw', min: 0, say: (g) => `Curmalele (${g} g) le scoți de sâmburi și le tai bucăți.` },
  { re: /miere/i, kind: 'raw', min: 0, say: (g) => `Mierea (${g} g) o pui la final, peste.` },
  // ---- the protein ----
  { re: /piept de pui/i, kind: 'protein', min: 20, say: (g, _who, on) => `Pieptul de pui (${g} g): bate-l la grosime egală, cam 2 cm, și sărează-l cu ${salt(g)} g sare cu 15–30 de minute înainte, plus boia și usturoi granulat. Tigaie încinsă${on.oil ? ' cu o parte din ulei' : ', antiaderentă, fără ulei'}: 5–6 minute pe o parte, 4–5 pe cealaltă (sau cuptor la 200 °C, 18–22 de minute). E gata la 74 °C în centru sau când sucul iese limpede. Lasă-l 5 minute înainte să-l tai.`, tip: 'Pieptul de pui se usucă în ultimul minut: scoate-l imediat ce e gata și lasă-l să se odihnească, sucul rămâne în carne.' },
  { re: /pulp[ăe] de pui/i, kind: 'protein', min: 25, say: (g) => `Pulpele dezosate (${g} g), sărate cu ${salt(g)} g sare și condimentate: cuptor la 200 °C, 25 de minute, sau tigaie 6–7 minute pe fiecare parte. Pulpa iartă: rămâne suculentă chiar dacă stă un minut în plus.` },
  { re: /piept de curcan/i, kind: 'protein', min: 18, say: (g) => `Pieptul de curcan (${g} g), tăiat felii de 2 cm și sărat cu ${salt(g)} g sare: tigaie încinsă, 4–5 minute pe fiecare parte, până la 74 °C. 5 minute de odihnă.` },
  { re: /pulp[ăe] de curcan/i, kind: 'protein', min: 30, say: (g) => `Pulpa de curcan (${g} g), sărată cu ${salt(g)} g sare: cuptor la 200 °C, 30 de minute, acoperită primele 15.` },
  { re: /carne tocat/i, kind: 'protein', min: 10, say: (g) => `Carnea tocată (${g} g): tigaie foarte încinsă, o întinzi și o lași 2 minute nemișcată, să facă crustă, abia apoi o spargi cu spatula. Sarea după ce s-a rumenit; 7–8 minute în total.`, tip: 'Carnea tocată fiartă în propria zeamă e gri și fără gust: tigaie încinsă, nu o îngrămădi, las-o să se rumenească.' },
  { re: /mușchi de vită/i, kind: 'protein', min: 12, say: (g) => `Mușchiul de vită (${g} g): scoate-l din frigider cu 20 de minute înainte, usucă-l cu un prosop, sare și piper. Tigaie fumegândă, 2–3 minute pe fiecare parte pentru medium (55–57 °C), 5 minute de odihnă, apoi feliezi perpendicular pe fibră.` },
  { re: /pulp[ăe] de vit|vițel/i, kind: 'protein', min: 10, say: (g, who) => `${who} (${g} g) o tai fâșii subțiri, perpendicular pe fibră, și o sărezi. Tigaie foarte încinsă, în două tranșe ca să nu fiarbă: 3–4 minute, doar cât se rumenește.` },
  { re: /mușchi de porc/i, kind: 'protein', min: 20, say: (g) => `Mușchiul de porc (${g} g), sărat cu ${salt(g)} g sare: rumenește-l pe toate părțile 6–8 minute, apoi cuptor la 200 °C 8–10 minute, până la 63 °C în centru. 5 minute de odihnă: rămâne roz-pal și suculent.` },
  { re: /cotlet de porc/i, kind: 'protein', min: 12, say: (g) => `Cotletul (${g} g), sărat dinainte: tigaie încinsă, 4–5 minute pe fiecare parte, până la 63 °C, apoi 5 minute de odihnă.` },
  { re: /pulp[ăe] de porc/i, kind: 'protein', min: 40, say: (g) => `Pulpa de porc (${g} g), tăiată bucăți și sărată cu ${salt(g)} g sare, cu usturoi și cimbru: cuptor la 190 °C, 35–40 de minute, acoperită primele 20.` },
  { re: /ton proaspăt/i, kind: 'protein', min: 5, say: (g, _who, on) => `Tonul proaspăt (${g} g): usucă-l și sărează-l${on.has(/susan/i) ? ', cu o parte din susan pe margini' : ''}; tigaie fumegândă, 1–2 minute pe fiecare parte. Rămâne roz în mijloc; gătit de tot devine sec ca tonul din conservă.` },
  { re: /somon/i, kind: 'protein', min: 14, say: (g) => `Somonul (${g} g): usucă-l, sare. Cu pielea în jos în tigaia încinsă, 4–5 minute fără să-l miști, apoi 1–2 minute pe cealaltă parte (sau cuptor la 200 °C, 12–14 minute). E gata când se desface în foi și e încă ușor rozaliu în mijloc.` },
  { re: /ton la conserv/i, kind: 'raw', min: 0, say: (g) => `Tonul (${g} g) îl scurgi foarte bine și îl desfaci cu furculița, cu zeamă de lămâie și piper.` },
  { re: /creveți/i, kind: 'protein', min: 5, say: (g) => `Creveții (${g} g), decongelați și uscați: 1–2 minute pe fiecare parte în tigaia încinsă, cu usturoi, până devin roz și se curbează în C. În formă de O sunt deja prea făcuți, cauciucoși.` },
  { re: /^cod(?:[\s,]|$)|păstrăv|șalău|tilapia|macrou|hering/i, kind: 'protein', min: 15, say: (g, who) => `${who} (${g} g): sare, lămâie, usturoi și mărar; cuptor la 200 °C, 12–15 minute${/păstrăv/i.test(who) ? ' (întreg, 18–20)' : ''}, pe hârtie de copt. E gata când carnea nu mai e translucidă și se desface în foi la furculiță.` },
  { re: /tofu/i, kind: 'protein', min: 15, say: (g) => `Tofu-ul (${g} g): presează-l 15 minute între două prosoape cu ceva greu deasupra, taie-l cuburi, amestecă-l cu o linguriță de amidon și sos de soia. Tigaie încinsă, 8–10 minute, întors pe toate fețele (air fryer: 200 °C, 15 minute). Fără apă în el, devine crocant.` },
  { re: EGG, kind: 'protein', min: 10, say: (g, _who, on) => { const n = eggs(g), the = n === 1 ? 'Oul îl' : `Cele ${n} ${de(n)}ouă le`; return on.boil ? `${the} pui în apă clocotită, 9 minute pentru tari (7 pentru gălbenuș moale), apoi direct în apă rece, ca să se curețe ușor.` : `${the} bați cu un praf de sare.`; } },
  { re: /albuș/i, kind: 'protein', min: 6, say: (g) => `Albușurile (${g} g) le gătești la foc mediu-mic, amestecând încet; le iei de pe foc când sunt încă lucioase, se termină singure. Focul mare le face cauciucoase.` },
  // ---- the vegetables ----
  { re: /edamame/i, kind: 'veg', min: 5, say: (g) => `Edamame-ul congelat (${g} g) îl fierbi 4–5 minute în apă cu sare și îl scurgi; boabele decojite merg direct în bol.` },
  { re: /broccoli|conopid/i, kind: 'veg', min: 6, say: (g, who, on) => `${who} (${g} g): rupi în buchețele și ții 4–5 minute la abur, cât rămân crocante (sau 15 minute la cuptor, ${on.has(/cartof/i) ? 'lângă cartofi' : 'la 220 °C'}).` },
  { re: /fasole verde/i, kind: 'veg', min: 7, say: (g) => `Fasolea verde (${g} g): 5 minute în apă clocotită cu sare, apoi 1–2 minute în tigaie cu usturoi.` },
  { re: /ciuperci/i, kind: 'veg', min: 6, say: (g) => `Ciupercile (${g} g) feliate, în tigaia uscată și foarte încinsă: 5 minute, până lasă apa și se rumenesc; sare abia la final, altfel fierb.` },
  { re: /dovlecei|ardei|sparanghel/i, kind: 'veg', min: 6, say: (g, who) => `${who} (${g} g): tai bucăți la fel de mari și sotezi 5–6 minute la foc mare, până se rumenesc marginile.` },
  { re: /vinete/i, kind: 'veg', min: 25, say: (g, _who, on) => `Vinetele (${g} g) tăiate cuburi, sărate și lăsate 10 minute, apoi uscate cu prosopul: cuptor la 220 °C, 20–25 de minute, până se rumenesc.${on.oil ? ' Sărate înainte, nu sug uleiul.' : ''}` },
  { re: /mazăre/i, kind: 'veg', min: 7, say: (g) => `Mazărea (${g} g): 5–7 minute în apă clocotită cu sare (congelată, 3 minute), apoi mărar.` },
  { re: /praz/i, kind: 'veg', min: 8, say: (g) => `Prazul (${g} g) tăiat rondele și spălat bine de nisip: călit 6–8 minute la foc mediu, devine dulce.` },
  { re: /kale/i, kind: 'veg', min: 3, say: (g) => `Kale-ul (${g} g) fără cotoare: masează-l 1 minut cu sare și lămâie dacă îl mănânci crud, sau 3 minute în tigaie cu usturoi.` },
  { re: /țelin/i, kind: 'raw', min: 0, say: (g) => `Țelina (${g} g) tăiată subțire, crudă în salată, sau sotată 4 minute cu celelalte legume.` },
  { re: /spanac/i, kind: 'veg', min: 2, say: (g) => `Spanacul (${g} g): 1 minut în tigaie, până scade. Se strânge mult: e normal.` },
  { re: /morcov/i, kind: 'veg', min: 8, say: (g, _who, on) => `Morcovii (${g} g) în rondele: 8 minute la abur${on.has(/cartof/i) ? ', sau la cuptor lângă cartofi' : ''}.` },
  { re: /varz[ăa] de bruxelles/i, kind: 'veg', min: 25, say: (g) => `Varza de Bruxelles (${g} g), tăiată în două: cuptor la 200 °C, 20–25 de minute, până se rumenesc marginile.` },
  { re: /varză/i, kind: 'veg', min: 12, say: (g, who, on) => on.salad
    ? `${who} (${g} g): tai fideluță, freci un minut cu sare, ca să se înmoaie, apoi oțet sau zeamă de lămâie.`
    : `${who} (${g} g): tai fideluță și călești 10–12 minute${on.has(/ceap/i) ? ' cu ceapa' : ''} cu un strop de apă, la final boia, cimbru și o lingură de oțet sau zeamă de lămâie.` },
  { re: /ceap[ăa] verde/i, kind: 'raw', min: 0, say: (g) => `Ceapa verde (${g} g) tăiată fin, crudă, la final.` },
  { re: /ceap/i, kind: 'veg', min: 6, say: (g) => `Ceapa (${g} g): călită 5–6 minute la foc mediu, până se înmoaie și se aurește; dă dulceață la toată masa.` },
  { re: /salat|roșii|castrave|rucola/i, kind: 'raw', min: 0, say: (g, who, on) => on.pasta && who === 'Roșiile'
    ? `Roșiile (${g} g) tăiate cuburi: 5 minute în tigaie cu usturoi, până lasă sucul. Ele fac sosul.`
    : `${who} (${g} g): speli, tai și pui sare, zeamă de lămâie sau oțet${on.has(/^ulei/i) ? ' și din ulei' : ''}, chiar înainte de masă, ca să nu se înmoaie.` },
  { re: /afine|căpșuni|zmeur|banan|măr(?:\s|$)|fruct|mango|mure|cireș|caise|par[ăa](?:\s|$)|stafide|strugur|mandarin|piersic|kiwi|portocal|ananas/i, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): speli sau cureți, tai și pui la final, peste.` },
  // ---- the fat, last ----
  { re: /^ulei/i, kind: 'fat', min: 0, say: (g, _who, on) => `Uleiul (${g} g, adică ${tsp(g)}) îl măsori cu lingurița, nu din sticlă${on.hot && on.oil ? ': o parte la gătit, restul crud, peste farfurie, la final' : ', și îl pui la final, crud'}.` },
  { re: /parmezan/i, kind: 'fat', min: 0, say: (g) => `Parmezanul (${g} g) ras fin, peste mâncarea fierbinte, ca să se topească.` },
  { re: /unt de (?:arahide|migdale)/i, kind: 'fat', min: 0, say: (g, who) => `${who} (${g} g) pe cântar: din ochi iese dublu.`, note: 'Untul de arahide sau de migdale îl pui pe cântar: din ochi iese dublu.' },
  { re: /chia/i, kind: 'fat', min: 0, say: (g) => `Semințele de chia (${g} g) le lași 10 minute să se umfle: leagă tot bolul.`, note: 'Semințele de chia stau 10 minute în bol, să se umfle: leagă totul.' },
  { re: /nuci|migdale|semințe|susan|fistic|caju|alune|arahide/i, kind: 'fat', min: 0, say: (g, who) => `${who} (${g} g): deasupra, la final. Un minut-două în tigaia uscată și gustul e dublu.`, note: 'Nucile și semințele au gust dublu după un minut-două în tigaia uscată.' },
  { re: /avocado/i, kind: 'fat', min: 0, say: (g) => `Avocado (${g} g) tăiat chiar înainte de masă, cu sare și lămâie, ca să nu se înnegrească.`, note: 'Avocado stropit cu zeamă de lămâie nu se înnegrește.' },
  // the user's own foods
  { re: /./, kind: 'raw', min: 0, say: (g, who) => `${who} (${g} g): cum scrie pe ambalaj sau cum faci de obicei.` },
];

/** The dishes whose taste is in how they come together, by the template's name (mealplan.ts). `{p}` `{c}` `{f}` `{v}` are the
 *  foods on the plate in that role, `{=v}` with their article, `{v+f}` several roles in one list, `{f:ulei}` only the food
 *  with that word; the grams stand by a food until its own step has told them. `{P}` `{C}` `{V}` `{F}` alone on a line are how
 *  those foods are cooked, `{V!}` only the ones that need the fire. A line, or a part of it in square brackets, is left out
 *  when its food is not on the plate; `{?c}` asks for the food without naming it. `bare`: the dish with no side. */
const OWN: Record<string, { min?: number; how: string[]; bare?: string[] }> = {
  'Ovăz cu whey și fructe': { how: ['{C}', '{P}', 'Deasupra: {v+f}. Un praf de scorțișoară sau de vanilie merge cu toate.'] },
  'Iaurt grecesc cu fructe': { how: ['Pune într-un bol {=p}, apoi {=v+c+f}.'] },
  'Skyr cu fructe și nuci': { how: ['Pune într-un bol {=p}, apoi {=v+c+f}.'] },
  'Omletă cu pâine și legume': { min: 10, how: ['Călește {=v} 3 minute la foc mediu[, în {f:ulei}].', 'Bate {=p:albuș|^ou+f:^ou} cu un praf de sare, toarnă totul peste legume și lasă 4 minute la foc mic, cu capac.', '{C}'] },
  'Omletă cu legume și telemea': { min: 10, how: ['Călește {=v} 3 minute la foc mediu[, în {f:ulei}].', 'Bate {=p:albuș|^ou+f:^ou} cu un praf de sare, toarnă totul peste legume și lasă 4 minute la foc mic, cu capac.', 'În ultimul minut presari {=f:telemea|parmezan}.', '{C}'] },
  'Ton cu garnitură și legume': { how: ['{C}', '{P}', 'Amestecă într-un bol {=p+v+f}[, apoi garnitura, după ce s-a răcit puțin{?c}]. Sare, piper și zeamă de lămâie la final.'] },
  'Brânză de vaci cu pâine și legume': { how: ['{P!}', 'Pune pe farfurie {=p+v}.', '{C}', '{F}'] },
  'Wrap cu pui și legume': { min: 20, how: ['{P}', '{V!}', '{C}', 'Umplutura: {p+v+f}. O pui în {c}, strângi bine și mănânci cald.'] },
  'Pâine cu unt de arahide, banană și whey': { how: ['{C}', 'Pune pe {c} {=f+v}.', '{P}'] },
  'Shake de whey cu fructe': { how: ['Mixează {=p+v+c+f} cu 250–300 ml apă rece.'] },
  'Wrap rece cu pui și legume': {
    how: ['{P}', 'Umplutura, de cu seară: {p+f+v}[, cu carnea feliată rece{?P!}]. O pui în {c}, strângi bine și învelești în folie: se mănâncă rece, din mână.'],
    bare: ['{P}', 'Pune în cutie, de cu seară, {=p+v}[, cu {f} alături]. Se mănâncă rece, din mână.'],
  },
  'Pita cu pui și hummus': { how: ['{P}', 'Umplutura, de cu seară: {p+f+v}[, cu carnea feliată rece{?P!}]. O pui în {c}, strângi bine și învelești în folie: se mănâncă rece, din mână.'] },
  'Burrito rece cu pui și fasole': { how: ['{P}', '{V:fasole}', 'Umplutura, de cu seară: {p+f+v}[, cu carnea feliată rece{?P!}]. O pui în {c}, strângi bine și învelești în folie: se mănâncă rece, din mână.'] },
  'Sandviș cu curcan feliat și legume': {
    how: ['{P!}', 'Umplutura: {p+f+v}. O pui în {c}, strângi bine și învelești în folie: se mănâncă rece, din mână.'],
    bare: ['{P!}', 'Umplutura: {f+v}, tăiate fâșii. O rulezi în {p} și pui rulourile în cutie, la rece.'],
  },
  'Sandviș cu ton și castraveți': { how: ['{P}', 'Umplutura: {p+f+v}. O pui în {c}, strângi bine și învelești în folie: se mănâncă rece, din mână.'] },
  'Sandviș cu mozzarella, roșii și pesto': { how: ['{P!}', 'Umplutura: {p+f+v}. O pui în {c}, strângi bine și învelești în folie: se mănâncă rece, din mână.'] },
  'Wrap cu somon afumat și rucola': {
    how: ['{P!}', 'Umplutura: {f+p+v}. O pui în {c}, strângi bine și învelești în folie; ții totul la rece.'],
    bare: ['{P!}', 'Umplutura: {f+v}. O rulezi în {p} și ții rulourile la rece.'],
  },
  'Ouă fierte cu pâine și legume crude': { how: ['{P}', 'La pachet: {p+c+v}. Legumele le tai bucăți; totul se mănâncă rece.'] },
  'Shake de whey cu banană și ovăz': { how: ['De acasă, în shaker: {p:whey}[ și {c}]. La muncă adaugi 300 ml apă rece, agiți bine și bei.', 'Alături: {v+f}.'] },
  'Rondele de orez cu unt de arahide și whey': { how: ['În cutie: {c}[, cu {f} deasupra].', 'În shaker: {p:whey}. La muncă adaugi 300 ml apă rece și agiți.', 'Alături: {v}.'] },
  'Pachet dulce: whey, curmale și nuci': { how: ['În shaker: {p:whey}. La muncă adaugi 300 ml apă rece, agiți și bei.', 'În cutie: {c+f+v}.'] },
  'Jerky de vită cu fructe și nuci': { how: ['{P!}', 'În cutie: {p+c+f+v}.', 'Bea apă alături: carnea uscată e sărată.{?p:jerky}'] },
  'Curry de pui cu orez basmati': { min: 30, how: ['{C}', 'Taie cubulețe {=p}, sărează și rumenește 5 minute la foc mare.', 'Presară o linguriță bună de praf de curry și adaugă {=v+f}. Toarnă puțină apă, cât să acopere carnea, și lasă totul 12–15 minute la foc mic.'] },
  'Pui teriyaki cu orez și broccoli': { min: 25, how: ['{C}', '{P}', '{V}', 'În ultimul minut pui peste carne, în tigaie, o lingură de sos de soia, 2 linguri de apă, ghimbir ras, usturoi și un strop de oțet: sosul scade și îmbracă bucățile. Sosul teriyaki cumpărat are zahăr, așa că îl treci separat în jurnal.', 'Deasupra, la final: {f}.'] },
  'Tofu cu tăiței soba și legume': { min: 20, how: ['{C}', '{P}', 'Călește {=v} 4–5 minute la foc mare, apoi amestecă totul cu o lingură de sos de soia.', 'Deasupra, la final: {f}.'] },
  'Creveți cu tăiței de orez (pad thai)': { min: 20, how: ['{C}', '{P}', 'Călește {=v} 3–4 minute la foc mare, apoi amestecă totul cu o lingură de sos de soia și zeamă de lime.', 'Deasupra, la final: {f}.'] },
  'Vită cu tăiței de orez și legume': { min: 20, how: ['{C}', 'Taie {=p} fâșii subțiri, perpendicular pe fibră, sărează și sotează 3 minute la foc mare, în două tranșe, ca să nu fiarbă.', 'Călește {=v} 4–5 minute la foc mare, apoi amestecă totul cu o lingură de sos de soia.', 'Deasupra, la final: {f}.'] },
  'Bol mediteranean cu pui și năut': { how: ['{C}', '{P}', 'Taie mărunt {=v} și amestecă totul într-un bol, cu zeamă de lămâie, sare și oregano.', 'Deasupra, la final: {f}.'] },
  'Shakshuka cu pâine': { min: 20, how: ['Călește {=v} 5 minute[, în {f:ulei}], apoi lasă sosul 8 minute la foc mic, cu capac.', 'Fă gropițe în sos, pune în ele {=p:albuș|^ou+f:^ou} și mai lasă 6–8 minute, cu capac.', '{C}'] },
  'Chili de vită cu fasole și orez': { min: 30, how: ['{C}', '{P}', 'Adaugă {=v}. Toarnă un pahar de apă, pune chimion, boia și chili și lasă totul 15 minute la foc mic.'] },
  'Pui tikka cu orez basmati': { min: 35, how: ['{C}', 'Freacă {=p} cu usturoi, garam masala, boia, sare și zeamă de lămâie și lasă 15 minute. Apoi tigaie încinsă sau cuptor la 200 °C, până ajunge la 74 °C în mijloc.', 'Călește {=v} 5–6 minute, la foc mare.', '{F}'] },
  'Bol poke cu somon': { min: 22, how: ['{C}', '{P}', '{V:edamame}', 'Pune în bol garnitura călduță, apoi {=p+v+f}. La final, un strop de sos de soia.'] },
  'Paste cu ton și roșii': { min: 15, how: ['{C}', 'Călește {=v} 5 minute cu usturoi[, în {f:ulei}].', '{P}', 'Amestecă totul în tigaie, cu câteva linguri din apa în care a fiert garnitura.'] },
  'Quesadilla cu pui și fasole': { min: 20, how: ['{P}', '{V:fasole}', 'Umplutura: {p+v+f}. O pui în {c}, închizi și rumenești 2–3 minute pe fiecare parte, în tigaia uscată.'] },
  // the small meals on top of the day's own
  'Banană': { how: ['Se mănâncă simplu, fără altceva: {c}.'] },
  'Iaurt grecesc cu miere': { how: ['Pune într-un bol {=c:iaurt|skyr} și amestecă cu {c:miere}.'] },
  'Pâine albă cu miere': { how: ['Unge {=c:pâine} cu {c:miere}.'] },
};

/** The dishes with their own words, for the test that keeps their names in step with the templates. */
export const ownDishes = () => Object.keys(OWN);

/** The seasoning by the dish's name: what makes this plate taste like a dish, not like diet food. */
const FLAVOR: Array<[RegExp, string]> = [
  [/mexican/i, 'chimion, boia afumată, usturoi, zeamă de lime și coriandru verde'],
  [/tofu/i, 'sos de soia, ghimbir ras, usturoi și ceapă verde'],
  [/somon|ton proaspăt/i, 'lămâie, mărar, usturoi și piper'],
  [/creveți/i, 'usturoi, fulgi de chili, lămâie și pătrunjel'],
  [/^cod |păstrăv|șalău|tilapia|macrou|hering/i, 'lămâie, usturoi, mărar sau pătrunjel'],
  [/vită cu paste/i, 'usturoi, oregano, busuioc și un vârf de chili'],
  [/vită|vițel/i, 'piper negru, usturoi, rozmarin sau cimbru'],
  [/porc/i, 'cimbru, chimion, usturoi și boia'],
  [/curcan/i, 'rozmarin, boia dulce, usturoi și lămâie'],
  [/mămăligă/i, 'usturoi, cimbru, boia și un mujdei subțire, din usturoi pisat cu apă și sare'],
  [/pui/i, 'boia dulce, usturoi granulat, oregano și lămâie'],
  [/omlet|ouă/i, 'sare, piper, ceapă verde și boia'],
];

const ORDER: Kind[] = ['slow', 'carb', 'protein', 'veg', 'raw', 'fat'];
const ROLE: Record<string, Role> = { p: 'protein', c: 'carb', f: 'fat', v: 'veg' };
/** Something on the fire: not a slice of bread in the toaster. */
const fire = (t: Tech) => t.kind === 'slow' || t.kind === 'protein' || t.kind === 'veg' || (t.kind === 'carb' && t.min >= 5);
const NOT_MEAT = /^ou|albuș|tofu/i;

/** A dish's own words, filled with the foods on its plate. `told`: the foods whose way of cooking was said, with the text. */
function ownSteps(lines: string[], items: PrepItem[], rows: Row[], say: (r: Row) => string): { steps: string[]; told: Map<Row, string> } {
  const told = new Map<Row, string>(), named = new Set<PrepItem>();
  const tell = (r: Row) => { const text = say(r); told.set(r, text); return text; };
  const weighed = (i: PrepItem) => EGG.test(i.name) || rows.some((r) => told.has(r) && r.items.includes(i));
  const foods = (key: string) => key.split('+').flatMap((k) => { const [role = '', word] = k.split(':'); return items.filter((i) => i.role === ROLE[role] && (!word || new RegExp(word, 'i').test(i.name))); });
  const ways = (key: string) => {
    const [, letter = '', bang, word] = /^([PCVF])(!?)(?::(.+))?$/.exec(key) ?? [], role = ROLE[letter.toLowerCase()];
    return rows.filter((r) => (!bang || fire(r.t)) && r.items.some((i) => i.role === role && (!word || new RegExp(word, 'i').test(i.name))));
  };
  /** The text with its foods in place, null when one it needs is not on the plate. */
  const fill = (text: string): string | null => {
    const used: PrepItem[] = [];
    let whole = true;
    const out = text.replace(/\{([?=]?)([^}]+)\}/g, (_m, mode: string, key: string) => {
      const list = /^[PCVF]/.test(key) ? ways(key).flatMap((r) => r.items) : foods(key);
      if (!list.length) whole = false;
      if (mode === '?') return '';
      used.push(...list);
      return and(list.map((i) => `${nameOf(i, mode === '=')}${weighed(i) ? '' : ` (${Math.round(i.g)} g)`}`));
    });
    if (!whole) return null;
    for (const i of used) named.add(i);
    return out;
  };
  const steps = lines.flatMap((line) => {
    const way = /^\{([PCVF]!?(?::[^}]+)?)\}$/.exec(line)?.[1];
    if (way) return ways(way).map(tell);
    const text = fill(line.replace(/\[([^\]]*)\]/g, (_m, part: string) => fill(part) ?? ''));
    return text ? [cap(text)] : [];
  });
  // a food swapped in by the user may have no place in the dish's own words: it still gets its step
  const left = rows.filter((r) => !told.has(r) && !r.items.some((i) => named.has(i)));
  return { steps: [...steps, ...left.map(tell)], told };
}

/** `dish`: the template the meal was made from, for the dishes that have their own way of coming together. */
export function prepFor(name: string, items: PrepItem[], dish = ''): Prep {
  const rows: Row[] = [];
  for (const it of items) {
    const t = TECH.find((x) => x.re.test(it.name));
    if (!t) continue;
    const same = rows.find((r) => r.t === t);
    if (same) same.items.push(it); else rows.push({ t, items: [it] });
  }
  rows.sort((a, b) => ORDER.indexOf(a.t.kind) - ORDER.indexOf(b.t.kind) || b.t.min - a.t.min);
  const oil = grams(items.filter((i) => /^ulei/i.test(i.name)));
  const on: Plate = { boil: /^ouă|fierbe (ouăle|cartofii)/i.test(name), hot: rows.some((r) => fire(r.t)), salad: /salată|crude/i.test(name), pasta: /paste/i.test(name), oil: oil < 6 ? 0 : oil, has: (re) => items.some((i) => re.test(i.name)) };
  const say = (r: Row) => r.t.say(grams(r.items), cap(and([...new Set(r.items.map((i) => nameOf(i, true)))])), on);

  const own = items.some((i) => i.role) ? OWN[dish] : undefined;
  let steps: string[], told = new Map<Row, string>();
  if (own) ({ steps, told } = ownSteps((!items.some((i) => i.role === 'carb') && own.bare) || own.how, items, rows, say));
  else {
    for (const r of rows) told.set(r, say(r));
    steps = [...told.values()];
    const first = rows[0];
    if (first && first.t.min >= 15 && rows.filter((r) => fire(r.t)).length > 1) steps[0] = `Pornește întâi asta, durează cel mai mult (${first.t.min} min). ${steps[0] ?? ''}`;
    if (on.hot) {
      const flavor = FLAVOR.find(([re]) => re.test(name))?.[1] ?? 'sare, piper, usturoi granulat și boia';
      steps.push(`Asamblează în farfurie și potrivește gustul cu ${flavor}.${/lămâie|lime/.test(flavor) ? '' : ' Un strop de lămâie sau oțet la final „trezește” toată masa.'}`);
    }
  }

  // oats shaken with water are not cooked: only what was told a way to cook counts
  const cooked = rows.filter((r) => fire(r.t) && told.has(r)), longest = cooked.reduce((a, r) => Math.max(a, r.t.min), 0);
  const tips = [...new Set(rows.map((r) => (told.has(r) ? r.t.tip : r.t.note)).filter((t): t is string => !!t))];
  if ([...told].some(([r, text]) => r.t.kind === 'protein' && /tigai/i.test(text) && !r.items.some((i) => NOT_MEAT.test(i.name)))) tips.push('Carnea și peștele: tigaia bine încinsă înainte, bucățile uscate cu un prosop și puse cu spațiu între ele. Înghesuite, fierb în loc să se rumenească.');
  if (cooked.some((r) => (r.t.kind === 'slow' && r.items.some((i) => i.role !== 'veg')) || (r.t.kind === 'carb' && r.t.min >= 10))) tips.push('Gătește garnitura pentru 2–3 zile odată: ține 3 zile la frigider, iar cântărită crud, porțiile rămân exacte.');
  const min = own ? Math.max(own.min ?? 0, longest) : longest + (cooked.filter((r) => r.t.kind === 'protein' || r.t.kind === 'veg').length > 1 ? 5 : 0);
  return { steps, tips, min };
}
