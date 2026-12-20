/* The supplements guide (2026-12-20): chapter 15 of "Fat Loss Forever" (Norton & Baker), as reading data. The book's
   own frame comes first: no supplement is needed, none is linked to long-term weight loss, the best ones give small
   differences, and money spent here should follow the budget and a talk with the doctor. */

import { CAFFEINE_DAY_MAX } from './evidence.ts';

export type SuplKind = 'body' | 'fatloss' | 'recovery' | 'health';

export interface SuplItem {
  id: string;
  name: string;
  kind: SuplKind;
  /** What the book says it does. */
  role: string;
  dose: string;
  when: string;
  caution: string;
}

export const KIND_LABEL: Record<SuplKind, string> = {
  body: 'Masă musculară și antrenament',
  fatloss: 'Slăbire',
  recovery: 'Refacere, somn și starea din dietă',
  health: 'Sănătate',
};

export const SUPL: SuplItem[] = [
  { id: 'whey', name: 'Proteină din zer', kind: 'body', role: 'Proteină de calitate mare, cu cea mai multă leucină (~11%), aminoacidul care pornește sinteza proteinelor în mușchi. Concentratul are gust bun; izolatul are mai puțină lactoză și se digeră mai ușor; hidrolizatul nu e mai anabolic, doar mai scump. Zerul „grass-fed” sau de capră nu aduce nimic în plus.', dose: '20–30 g pe priză pornesc refacerea; beneficiul se oprește pe la 40 g.', when: 'Oricând îți completează proteina zilei. Shake-ul de după antrenament nu are nimic special.', caution: 'Alergie la lapte: nu. Intoleranță la lactoză: izolat.' },
  { id: 'creatine', name: 'Creatină monohidrat', kind: 'body', role: 'Cel mai eficient supliment legal, fără hormoni: forță, rezistență la oboseală și masă slabă păstrată în dietă. Alte forme (etil ester, tamponată, HCl) nu sunt mai bune. Cam 30% din oameni nu răspund la ea.', dose: '3–5 g pe zi; sau 20–25 g pe zi 5 zile, apoi 3–5 g.', when: 'Zilnic. Fără încărcare, mușchii se saturează în ~4 săptămâni și stomacul suportă mai ușor.', caution: 'Cântarul urcă puțin la început: apă în mușchi și masă slabă, nu grăsime.' },
  { id: 'caffeine', name: 'Cafeină', kind: 'body', role: 'Mai multă forță, putere și rezistență, oboseala se simte mai puțin. Fără antrenament nu ajută la slăbit sau la foame. Toleranța crește în timp.', dose: '3–6 mg pe kg; la forță contează partea de sus a intervalului.', when: 'Cu ~1 oră înainte de antrenament. Pauze de o săptămână, puse în pauzele de dietă; dozele mari, spre finalul dietei.', caution: 'Poate reduce efectul creatinei (date puține). Sensibilitate, anxietate, tensiune: doze mici sau deloc.' },
  { id: 'betaine', name: 'Betaină', kind: 'body', role: 'Putere și performanță mai bune și, mai nou, masă slabă. Are nevoie de timp ca să acționeze.', dose: '2,5 g pe zi.', when: 'O dată pe zi.', caution: 'Cu reflux: forma anhidră, nu betaina HCl.' },
  { id: 'carnitine', name: 'Carnitină', kind: 'body', role: 'L-tartratul (LCLT): mai puțină oboseală, febră musculară și lactat, refacere mai bună. Acetil-L-carnitina (ALCAR): concentrare. Efect mic, dar real, pe grăsime.', dose: '~2 g pe zi (1–4 g LCLT; 0,63–2,5 g ALCAR).', when: 'Cu 1–2 ore înainte de antrenament și încă o dată în zi.', caution: '—' },
  { id: 'fucox', name: 'Fucoxantină', kind: 'fatloss', role: 'Din alga brună; pe date, cel mai eficient supliment pentru slăbit, aproape fără efecte adverse. Crește cheltuiala de repaus.', dose: '2,4 mg fucoxantină + 300 mg ulei din semințe de rodie (forma studiată, Xanthigen), sau 8 mg fucoxantină simplă.', when: 'Zilnic, cu o masă care are grăsimi.', caution: 'Multe produse de pe piață nu conțin ce scrie pe etichetă.' },
  { id: 'syneph', name: 'Sinefrină (portocal amar)', kind: 'fatloss', role: 'Scade puțin greutatea și grăsimea: crește metabolismul și taie din poftă.', dose: '~50 mg pe zi (sigur între 10 și 80 mg), în două prize.', when: 'Dimineața și după-amiaza devreme; cu 45–90 de minute înainte de antrenament. Niciodată spre seară.', caution: 'E stimulent. Probleme de inimă sau tensiune: nu, sau doar cu medicul. Începe cu doză mică.' },
  { id: 'hca', name: 'Acid hidroxicitric (Garcinia)', kind: 'fatloss', role: 'Efect mic pe greutate, mai slab decât sinefrina; crește cheltuiala și scade pofta.', dose: '0,5–1,4 g de două ori pe zi (studiile: 1–2,8 g pe zi).', when: 'Dimineața și după-amiaza devreme.', caution: 'Cel mai des: deranj stomacal. Începe cu doza mică.' },
  { id: 'orlistat', name: 'Orlistat', kind: 'fatloss', role: 'Medicament, nu supliment: blochează absorbția a ~30% din grăsimile din mâncare; −5–10% din greutate față de placebo.', dose: 'Ce prescrie medicul. Fără rețetă: 60 mg la mesele cu peste 10 g grăsimi, cel mult 3 pe zi.', when: 'Cu cele mai grase trei mese.', caution: 'Diaree și scurgeri; grăsimile sub 30% din calorii; blochează vitaminele A, D, E, K (ia o multivitamină). Doar după mai multe încercări eșuate.' },
  { id: 'omega3', name: 'Ulei de pește (EPA și DHA)', kind: 'recovery', role: 'Antiinflamator; EPA frânează pierderea de mușchi, iar împreună cu masa cresc efectul anabolic. Mai puțină febră musculară.', dose: 'În studiu: ~1,9 g EPA + 1,5 g DHA pe zi. O capsulă obișnuită are ~180 mg EPA și ~120 mg DHA, deci caută una concentrată.', when: 'Cu mesele.', caution: 'Anticoagulante: doar cu medicul.' },
  { id: 'bcaa', name: 'BCAA', kind: 'recovery', role: 'Mai mult refacere decât construcție: mai puțină febră musculară, forța revine mai repede. Între mese pot prelungi sinteza proteinelor (experimental).', dose: '10–20 g înainte de antrenament; experimental, 0,03–0,05 g pe kg de masă slabă între mese.', when: 'Înainte de antrenament, sau la 1,5–3 ore după o masă și 1,5–3 ore înainte de următoarea.', caution: 'La o dietă bogată în proteine efectul e mic.' },
  { id: 'eaa', name: 'Aminoacizi esențiali (EAA)', kind: 'recovery', role: 'Folositori doar dacă te antrenezi sau faci cardio pe stomacul gol (cartea nu recomandă asta). Altfel, BCAA.', dose: '15 g.', when: 'Dimineața, înainte de antrenament sau cardio pe nemâncate.', caution: '—' },
  { id: 'hmb', name: 'HMB', kind: 'recovery', role: 'Nu construiește mușchi, îi apără de descompunere; ajută mai ales începătorii și poate ajuta în dietă.', dose: '3 g pe zi (HMB de calciu sau acid liber).', when: 'O dată pe zi, de preferat înainte de antrenament.', caution: '—' },
  { id: 'melatonin', name: 'Melatonină', kind: 'recovery', role: 'Adormi mai repede; somnul se strică în dietă. Efect mic, dar constant, pe grăsime; crește puțin leptina, deci foamea scade.', dose: '3–5 mg (studiile: 1–10 mg). Mai mult nu ajută.', when: 'Cu 30–60 de minute înainte de culcare.', caution: '—' },
  { id: 'rhodiola', name: 'Rhodiola rosea', kind: 'recovery', role: 'Oboseala din dietă se simte mai puțin; rezistență, concentrare și stare mai bune. Ajută și în săptămâna de pauză de la cafeină.', dose: '50 mg pe zi pe termen lung, sau 300–600 mg o dată (3% rosavine, 1% salidrozid). Niciodată peste 600 mg.', when: 'Dimineața.', caution: 'Prea mult anulează efectul.' },
  { id: 'vitd', name: 'Vitamina D', kind: 'health', role: 'Mulți au deficit, mai ales fără 20 de minute de soare direct pe zi. Lipsa ei scade testosteronul și energia; la deficit, ajută puțin și la slăbit.', dose: '1000–3000 UI pe zi.', when: 'Zilnic, cu o masă.', caution: 'Se adună în corp: nu mult peste doza asta.' },
  { id: 'multi', name: 'Multivitamină', kind: 'health', role: 'Cu calorii puține și alegeri restrânse e greu să acoperi toate vitaminele și mineralele.', dose: 'Una pe zi, cu doza zilnică întreagă de fier și vitamina D; fără mega-doze de vitamine B.', when: 'La micul dejun.', caution: 'Alege forme care se absorb: vitamina D3, fier hem, vitamina E naturală (d-alfa tocoferol).' },
];

/** Caffeine for the session: 3 mg per kg (the bottom of the book's range), to the nearest 25 mg, never past the usual
    400 mg a day of the ISSN (evidence review, 2026-12-20). */
export const caffeineMg = (kg: number) => Math.min(CAFFEINE_DAY_MAX, Math.round((kg * 3) / 25) * 25);
