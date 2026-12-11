/* VIADA_NUTRITION_KNOWLEDGE_BASE (2026-12-11).
   Source: Alex Viada, "The Ultimate Hybrid Athlete" (2025), the PDF on the user's Desktop. Pages are the PDF's page
   numbers, which the user's brief uses. Every entry is a short summary in this app's own words, never the book's text.
   Values copied as numbers (Table 7.1, the hydration volumes, the two recipes) are kept exact because the engines use
   them; the prose around them is paraphrased. */

/** Where a recommendation comes from. Never attribute an EVIDENCE_EXTENSION to the book. */
export type Provenance = 'BOOK_DIRECT' | 'VIADA_DERIVED' | 'EVIDENCE_EXTENSION' | 'PERSONALIZED_RESULT';

export const PROVENANCE_LABEL: Record<Provenance, string> = {
  BOOK_DIRECT: 'Direct din carte',
  VIADA_DERIVED: 'Derivat din principiile lui Viada',
  EVIDENCE_EXTENSION: 'Studii din afara cărții',
  PERSONALIZED_RESULT: 'Calculat din datele tale',
};

export type KbCategory = 'gi' | 'carb' | 'protein' | 'fat' | 'sustained' | 'hydration' | 'peri' | 'hybrid';

export const KB_CATEGORY_LABEL: Record<KbCategory, string> = {
  gi: 'Procesare gastro-intestinală', carb: 'Carbohidrați', protein: 'Proteine', fat: 'Grăsimi',
  sustained: 'Calorii și eforturi lungi', hydration: 'Hidratare', peri: 'Nutriția din jurul antrenamentului', hybrid: 'Aplicarea la sportivul hibrid',
};

/** How strong the backing is: the book's own claim, a claim the book cites as research, or a practical rule of thumb. */
export type Evidence = 'physiology' | 'research-cited' | 'author-practice';
export const EVIDENCE_LABEL: Record<Evidence, string> = { physiology: 'Fiziologie de bază', 'research-cited': 'Cercetare citată de autor', 'author-practice': 'Practica autorului' };

export interface KbEntry {
  id: string;
  category: KbCategory;
  pages: string;
  principle: string;
  recommendation: string;
  conditions: string;
  limitations: string;
  evidence: Evidence;
}

const SOURCE = 'Alex Viada, The Ultimate Hybrid Athlete (2025)';
export const KB_SOURCE = SOURCE;

export const VIADA_NUTRITION_KNOWLEDGE_BASE: KbEntry[] = [
  // A. Gastrointestinal processing, pp. 49–51
  { id: 'gi-emptying', category: 'gi', pages: '49', evidence: 'physiology',
    principle: 'Stomacul doar amestecă și pregătește hrana; golirea lui variază mult, de la circa 30 de minute la 4 ore, după tipul mesei și alți factori.',
    recommendation: 'Masa dinainte de antrenament se alege după cât de repede se golește stomacul la tine, nu după o oră fixă.',
    conditions: 'Orice masă înaintea unei sesiuni.', limitations: 'Intervalul e larg; timpul tău real se află doar din jurnalul de toleranță.' },
  { id: 'gi-absorption', category: 'gi', pages: '49–51', evidence: 'physiology',
    principle: 'Majoritatea nutrienților se absorb în intestinul subțire, în circa 6–12 ore (7–8 în medie); o masă foarte mare se mai absoarbe și după jumătate de zi.',
    recommendation: 'O masă uriașă seara nu e „terminată" până la antrenamentul de dimineață; mesele mari se țin departe de sesiuni.',
    conditions: 'Zile cu antrenamente apropiate sau două sesiuni.', limitations: 'Durata depinde de tipul hranei, hidratare și efort.' },
  { id: 'gi-transit', category: 'gi', pages: '51', evidence: 'physiology',
    principle: 'Tipul hranei, hidratarea și activitatea fizică (inclusiv fluxul de sânge spre intestin) schimbă mult viteza tranzitului și a absorbției.',
    recommendation: 'Toleranța la mâncare în efort se testează în antrenament, pe disciplină, nu se presupune.',
    conditions: 'Mâncare luată înainte sau în timpul efortului.', limitations: 'Variații mari de la om la om.' },
  { id: 'gi-water-sodium', category: 'gi', pages: '51', evidence: 'physiology',
    principle: 'Rinichii elimină doar circa un litru de apă pe oră; prea multă apă diluează sângele, prea multă sare (ex. apa de mare) deshidratează.',
    recommendation: 'Fără extreme de apă sau sodiu: aportul de lichide pe oră are o limită superioară.',
    conditions: 'Toată ziua și mai ales în efort lung.', limitations: 'Valoarea de 1 L/h e aproximativă.' },
  // B. Carbohydrate, pp. 52–54
  { id: 'carb-glucose-fructose', category: 'carb', pages: '52–53', evidence: 'physiology',
    principle: 'Glucoza ridică insulina, care o duce în celule; fructoza ridică puțin insulina și are alte căi de metabolizare.',
    recommendation: 'Glucoza (dextroză, maltodextrină) e forma la care se referă recomandările de alimentare în efort.',
    conditions: 'Alimentare în jurul sesiunilor.', limitations: 'Cartea se oprește la glucoză; amestecurile glucoză + fructoză vin din alte surse.' },
  { id: 'carb-glycogen', category: 'carb', pages: '53', evidence: 'physiology',
    principle: 'Mușchiul își păstrează glicogenul doar pentru el; ficatul stochează circa 100–120 g (400–500 kcal) și îl eliberează pentru tot corpul.',
    recommendation: 'Un mușchi golit nu primește glicogen din alt mușchi: se umple din ficat sau din ce mănânci.',
    conditions: 'Sesiuni lungi sau două sesiuni pe aceeași grupă musculară.', limitations: 'Cantitățile musculare variază cu masa musculară și antrenamentul.' },
  { id: 'carb-strength', category: 'carb', pages: '53', evidence: 'research-cited',
    principle: 'Glicogenul scăzut reduce forța: efortul perceput urcă, iar plafonul de putere coboară.',
    recommendation: 'Carbohidrații contează și în zilele de forță, nu doar la anduranță.',
    conditions: 'Zile de forță, mai ales după un efort care a golit aceiași mușchi.', limitations: 'Pragul exact de glicogen la care scade forța nu e stabilit.' },
  { id: 'carb-aerobic', category: 'carb', pages: '53–54', evidence: 'physiology',
    principle: 'Glucoza arsă aerob dă mult mai multă energie decât fermentația (anaerob), dar calea aerobă are limite de oxigen și mitocondrii; un prag lactat mai sus = mai multă putere aerobă.',
    recommendation: 'Sesiunile intense ard glicogen mult mai repede decât cele ușoare: carbohidrații se dau după intensitate, nu doar după durată.',
    conditions: 'Intervale, prag, sparring, sprinturi.', limitations: 'Fără valori de consum pe sesiune în carte.' },
  // C. Protein, pp. 54–58
  { id: 'protein-turnover', category: 'protein', pages: '55–56', evidence: 'physiology',
    principle: 'Circa două treimi din proteinele făcute zilnic vin din descompunerea celor existente; se pierd și prin intestin, piele, păr și ca energie (ex. BCAA).',
    recommendation: 'Aportul zilnic acoperă pierderile și adaptarea la antrenament.',
    conditions: 'Oricare sportiv.', limitations: 'Mențiunea BCAA descrie metabolismul, nu e o recomandare de supliment.' },
  { id: 'protein-quality', category: 'protein', pages: '57', evidence: 'physiology',
    principle: 'Contează proteinele complete și calitatea (digestibilitatea și profilul de aminoacizi). Nu e simplu „animal vs. vegetal": semințele și mușchiul sunt mai complete decât colagenul sau frunzele.',
    recommendation: 'Sursele principale de proteină să fie complete și bine digerate.',
    conditions: 'Alegerea alimentelor.', limitations: 'Fără scoruri numerice de calitate în carte.' },
  { id: 'protein-amount', category: 'protein', pages: '57–58', evidence: 'research-cited',
    principle: '0,8–1 g/kg pe zi ajunge teoretic pentru „supraviețuire"; studiile practice susțin aporturi mai mari, până la 2,5 g/kg, pentru sportivi. Autorul preferă puțin prea mult decât prea puțin, dar nu exagerat.',
    recommendation: 'Proteina se ține în acest interval, rotunjită în sus, fără să înghesuie ceilalți macronutrienți.',
    conditions: 'Sportivi activi.', limitations: '2,5 g/kg e capătul intervalului, nu o țintă obligatorie; nu se înmulțește mecanic cu greutatea la sportivii cu multă grăsime.' },
  { id: 'protein-energy', category: 'protein', pages: '57', evidence: 'physiology',
    principle: 'Pentru a construi mușchi nu ajung „cărămizile": corpul are nevoie și de energie totală suficientă.',
    recommendation: 'Proteina se judecă împreună cu caloriile, nu separat.',
    conditions: 'Hipertrofie, refacere.', limitations: 'Fără prag caloric în carte.' },
  // D. Fat, pp. 58–60
  { id: 'fat-digestion', category: 'fat', pages: '59', evidence: 'physiology',
    principle: 'Grăsimile se emulsionează cu bila înainte de absorbție; multă grăsime într-o masă încetinește mult digestia și crește sațietatea.',
    recommendation: 'Mesele bogate în grăsimi se țin departe de antrenament; aproape de sesiune, grăsimi puține.',
    conditions: 'Mesele dinaintea sesiunilor.', limitations: 'Fără prag în grame în carte.' },
  { id: 'fat-essential', category: 'fat', pages: '59–60', evidence: 'physiology',
    principle: 'Omega-3 și omega-6 sunt esențiale (din nuci, pește, uleiuri vegetale). ALA se transformă greu în EPA și DHA, deci e util să vină toate trei din dietă.',
    recommendation: 'Omega-6 vine de obicei din belșug; atenția merge la omega-3, cu 1–2 g pe zi ca țintă rezonabilă.',
    conditions: 'Dieta zilnică.', limitations: 'E o țintă din dietă, nu o prescripție de supliment.' },
  { id: 'fat-storage', category: 'fat', pages: '60', evidence: 'physiology',
    principle: 'Depozitarea și eliberarea grăsimii e un flux continuu în ambele sensuri; grăsimea scade când cererea depășește aportul.',
    recommendation: 'Nu e nevoie de eliminarea grăsimilor din dietă pentru a slăbi; contează balanța energetică.',
    conditions: 'Faze de slăbire.', limitations: 'Principiu general.' },
  // E. Calorie intake and sustained efforts, pp. 291–293
  { id: 'sustained-depletion', category: 'sustained', pages: '291', evidence: 'physiology',
    principle: 'Peste circa două ore, glicogenul din ficat și din mușchii care lucrează se golește; un mușchi golit nu mai poate produce decât puțină putere din grăsimi.',
    recommendation: 'Eforturile de peste două ore au nevoie de calorii în timpul efortului.',
    conditions: 'Sesiuni sau probe > 2 h.', limitations: '' },
  { id: 'sustained-ceiling', category: 'sustained', pages: '291–292', evidence: 'research-cited',
    principle: 'Aportul caloric susținut pe termen lung are un plafon de circa 2,5 × rata metabolică bazală; 3–3,5 × se poate pentru 1–2 zile, cu hidratare bună, hrană ușor digerabilă și odihnă după.',
    recommendation: 'Un reper de limită pentru evenimente lungi, nu o țintă zilnică.',
    conditions: 'Evenimente de mai multe ore sau zile.', limitations: 'Nu se folosește ca țintă calorică de zi cu zi.' },
  { id: 'sustained-larger', category: 'sustained', pages: '291–293', evidence: 'author-practice',
    principle: 'Sportivii mari ard mai mult pe distanță, dar capacitatea de absorbție nu crește proporțional; au deficit mai mare în efortul lung.',
    recommendation: 'Sportivii mari exersează mâncatul în antrenament, notează ce tolerează și își antrenează stomacul să primească mai mult.',
    conditions: 'Sportivi grei, eforturi lungi.', limitations: '' },
  { id: 'sustained-prefuel', category: 'sustained', pages: '292', evidence: 'author-practice',
    principle: 'Masa dinaintea evenimentului, hidratarea exactă și hrana foarte digerabilă cresc cât poți absorbi în efort.',
    recommendation: 'Alimentarea dinaintea probei face parte din plan.', conditions: 'Probe lungi.', limitations: '' },
  // F. Hydration and advanced nutrition, pp. 298–304
  { id: 'hyd-recovery-starts', category: 'hydration', pages: '298', evidence: 'author-practice',
    principle: 'Pentru sportivul hibrid, refacerea pentru sesiunea următoare începe în sesiunea de acum.',
    recommendation: 'Hidratare și electroliți chiar și la sesiuni scurte; atenție la nutriția din jurul antrenamentului la frecvență mare.',
    conditions: 'Programe cu multe sesiuni pe săptămână.', limitations: '' },
  { id: 'hyd-isotonic', category: 'hydration', pages: '298–300', evidence: 'physiology',
    principle: 'Raportul apă–sodiu–glucoză al soluțiilor izotonice (ca la rehidratarea orală) menține volumul sângelui; glucoza ajută absorbția sodiului prin co-transportori.',
    recommendation: 'În efort, lichidul ideal e izotonic, nu apă simplă.', conditions: 'În timpul efortului.', limitations: '' },
  { id: 'hyd-max-rate', category: 'hydration', pages: '301', evidence: 'research-cited',
    principle: 'Absorbția maximă e de circa 780–800 ml pe oră la o persoană medie, doar cu stomacul plin de lichid (1–1,5 L) și soluție izotonică.',
    recommendation: 'Peste acest ritm nu se absoarbe mai mult; în repaus, hidratat, absorbția rapidă nu ajută.',
    conditions: 'Efort.', limitations: 'Valoare pentru o persoană medie.' },
  { id: 'hyd-guidelines', category: 'hydration', pages: '301', evidence: 'author-practice',
    principle: 'Sub o oră: circa 100 ml izotonic la 10 minute (150 ml dacă transpiri abundent), înainte și/sau în timpul efortului. Peste o oră: în plus, 400 ml cu 30 de minute înainte. Peste 2,5 ore (sau peste o oră la căldură extremă): 800 ml cu 90 de minute înainte, 400 ml cu 30 de minute înainte și 750 ml pe oră de efort.',
    recommendation: 'Volumele de bază ale strategiei de hidratare.', conditions: 'După durata sesiunii și căldură.', limitations: 'Poți transpira mult mai mult decât poți absorbi; nu se compensează bând peste aceste valori.' },
  { id: 'hyd-overdrinking', category: 'hydration', pages: '301–302', evidence: 'author-practice',
    principle: 'Prea mult lichid, mai ales când ritmul scade și transpirația scade, poate duce la hiponatremie, chiar și cu soluții izotonice.',
    recommendation: 'Nu se bea peste ce pierzi; spre final de efort lung, aportul scade odată cu transpirația.', conditions: 'Efort lung.', limitations: '' },
  { id: 'hyd-recipes', category: 'hydration', pages: '304', evidence: 'author-practice',
    principle: 'Soluție izotonică făcută acasă. Cu suplimente: 1 L apă, 2 g sare, 2 g citrat trisodic, 1,5 g clorură de potasiu, 14 g dextroză. Din bucătărie: 1 L apă, 3 g sare, 3–4 lămâi stoarse, 15 g miere.',
    recommendation: 'Rețetele sunt puțin sub sodiul unei soluții de rehidratare reale, pentru că dieta mai aduce sodiu.', conditions: 'Băutura din timpul efortului.', limitations: 'Clorura de potasiu și sarea nu se folosesc fără verificare la hipertensiune, boli de rinichi sau medicamente care rețin potasiul.' },
  // G. Peri- and intra-workout, pp. 304–306
  { id: 'peri-principle', category: 'peri', pages: '304', evidence: 'author-practice',
    principle: 'Tabelul 7.1 urmărește glicogen ridicat și cât mai puțin timp în deficit energetic relativ; chiar un deficit scurt (în urmă cu caloriile într-o alergare lungă) încetinește refacerea.',
    recommendation: 'Carbohidrați ușor digerabili (dextroză, ciclodextrină, maltodextrină, geluri) și proteine ușor digerabile (pudre proteice, proteină din ou).',
    conditions: 'Înainte, în timpul și după sesiune.', limitations: 'Formele rapide nu sunt superioare în sine; se aleg pentru digestie ușoară când sângele pleacă din intestin.' },
  { id: 'peri-table', category: 'peri', pages: '305', evidence: 'author-practice',
    principle: 'Tabelul 7.1, pe kilogram și pe oră de antrenament. Forță ușoară–moderată: 0,5 g carbohidrați + 0,25 g proteine; forță intensă: 1 g + 0,25 g (coloana peri-antrenament). Anduranță ușoară sub o oră: 0,5 + 0,25; ușoară 1–2 ore sau moderată–intensă sub o oră: 1 + 0,25; două ore sau mai mult: 1 + 0,5; intensitate de vârf: 1,5 + 0,25 (coloana intra-antrenament).',
    recommendation: 'Un ghid, nu o prescripție: se ajustează după toleranța ta. Nu sunt ținte zilnice de macronutrienți.',
    conditions: 'Forța „intensă" = pauze scurte, superseturi, cărat greutăți sau alte mișcări foarte obositoare.', limitations: 'Valorile de vârf sunt pentru o singură zi de concurs, cu practică și fără probleme digestive.' },
  { id: 'peri-adherence', category: 'peri', pages: '305', evidence: 'author-practice',
    principle: 'O intervenție suboptimă dar ușor de respectat bate un plan perfect urmat rar.',
    recommendation: 'Se experimentează alimente și raporturi până se găsește ce funcționează pentru tine.', conditions: '', limitations: '' },
  { id: 'peri-peak', category: 'peri', pages: '306', evidence: 'author-practice',
    principle: 'Valorile de vârf sunt o recomandare de performanță pe termen scurt, pentru o singură zi, care cere carbohidrați bine tolerați, hidratare ideală, practică și cunoașterea toleranței proprii.',
    recommendation: 'Nu se aplică la antrenamentele obișnuite.', conditions: 'Zi de concurs.', limitations: '' },
  // H. Hybrid athlete application
  { id: 'hyb-interference', category: 'hybrid', pages: '90', evidence: 'author-practice',
    principle: 'Interferența dintre forță și anduranță se reduce în principal la două lucruri: calorii suficiente pentru refacere și refacere suficientă pentru stimulul următor.',
    recommendation: 'Energia disponibilă e primul lucru verificat în orice plan hibrid.', conditions: '', limitations: '' },
  { id: 'hyb-hr-load', category: 'hybrid', pages: '92', evidence: 'author-practice',
    principle: 'Pulsul crește la forță din alte motive decât la anduranță; folosirea lui pentru încărcare sau calorii arse amestecă lucruri diferite.',
    recommendation: 'Cheltuiala unei sesiuni nu se estimează doar din puls.', conditions: 'Sesiuni de forță.', limitations: '' },
  { id: 'hyb-lihc', category: 'hybrid', pages: '95', evidence: 'author-practice',
    principle: 'LIHC (intensitate mică, cicluri multe): anduranța clasică, 70–90% din pulsul maxim; oboseală centrală dependentă de doză și energie (calorii) multă.',
    recommendation: 'Sesiunile LIHC lungi cer mai multă energie și lichide.', conditions: '', limitations: '' },
  { id: 'hyb-hilc', category: 'hybrid', pages: '97', evidence: 'author-practice',
    principle: 'HILC (intensitate mare, cicluri puține): forța, viteza, sprinturile; oboseală periferică mare, energie totală relativ mică, dar golire locală în mușchii lucrați.',
    recommendation: 'Zilele HILC cer mai puține calorii totale, dar carbohidrați pentru mușchii lucrați.', conditions: '', limitations: '' },
  { id: 'hyb-energetic', category: 'hybrid', pages: '99', evidence: 'author-practice',
    principle: 'Stresul energetic și de lichide: fiecare sesiune costă calorii, apă și electroliți, în funcție de doză și vreme; golirea oricăruia scade performanța pe termen scurt.',
    recommendation: 'Costul energetic și de lichide al fiecărei sesiuni se evaluează ca să se distanțeze sesiunile și să se știe doza recuperabilă pe zi.', conditions: '', limitations: '' },
  { id: 'hyb-psych', category: 'hybrid', pages: '101', evidence: 'author-practice',
    principle: 'Stresul psihologic: sesiunile care cer concentrare sau motivație mare (teste, maxime) costă și ele.',
    recommendation: 'Sesiunile critice se protejează și energetic.', conditions: '', limitations: '' },
  { id: 'hyb-goals', category: 'hybrid', pages: '192–194', evidence: 'author-practice',
    principle: 'Înainte de program: ce fel de sportiv vrei să fii, unde vrei să excelezi, ce e cel mai important, cât timp ai, cât contează mărimea corpului, dacă obiectivul e unic sau permanent; unele combinații de obiective lucrează una împotriva alteia.',
    recommendation: 'Obiectivele se ierarhizează și se construiește o progresie logică, în loc să se maximizeze totul deodată.', conditions: '', limitations: '' },
  { id: 'hyb-critical', category: 'hybrid', pages: '193', evidence: 'author-practice',
    principle: 'Sesiunile absolut necesare pentru succes sunt cele care leagă direct antrenamentul de performanță.',
    recommendation: 'Sesiunile critice primesc prioritate la alimentare și refacere.', conditions: '', limitations: '' },
  { id: 'hyb-double', category: 'hybrid', pages: '214', evidence: 'author-practice',
    principle: 'Două sesiuni pe zi sunt acceptabile. După o alergare de prag dimineața, 6–8 ore și o masă completă înainte de forță; după o sesiune VT1 sub o oră, 4–6 ore pot ajunge, cu calorii și hidratare după.',
    recommendation: 'În zilele duble, prima sesiune e urmată de o masă completă și lichide înainte de a doua.', conditions: 'Zile cu două sesiuni.', limitations: '' },
  { id: 'hyb-ultra-lbm', category: 'hybrid', pages: '234', evidence: 'author-practice',
    principle: 'Ultramaratonul, chiar alimentat corect, poate consuma rapid masa slabă.',
    recommendation: 'Forța de bază rămâne în program pentru a evita atrofia.', conditions: 'Ultra.', limitations: '' },
  { id: 'hyb-ultra-practice', category: 'hybrid', pages: '235, 410', evidence: 'author-practice',
    principle: 'Alergările lungi servesc mai ales pentru strategie: testarea alimentării și hidratării. Orice sesiune de strategie include alimentare completă; sesiunile „pe nemâncate" pentru adaptare la grăsimi sunt contraindicate la volumul programului de ultra.',
    recommendation: 'Fără antrenament pe nemâncate la volume mari de anduranță.', conditions: 'Programe de ultra.', limitations: '' },
  { id: 'hyb-ultra-weight', category: 'hybrid', pages: '238–239', evidence: 'author-practice',
    principle: 'Greutatea țintă se atinge înaintea unui bloc intens de ultra; în bloc se mănâncă cât e nevoie ca să nu se piardă greutate, pentru că refacerea oaselor și a țesutului conjunctiv e afectată de calorii insuficiente.',
    recommendation: 'Fără obiectiv de slăbire nerezolvat la intrarea într-un bloc intens de anduranță.', conditions: 'Blocuri de ultra / volum mare.', limitations: '' },
  { id: 'hyb-thermo', category: 'hybrid', pages: '288–289', evidence: 'research-cited',
    principle: 'Sportivii mari nu sunt neapărat dezavantajați la căldură, dar depind mai mult de hidratare și ventilație și au nevoie de mai multă hidratare pe kilogram ca să se refacă pentru expunerile următoare.',
    recommendation: 'La căldură, refacerea lichidelor după sesiune e prioritară la sportivii grei.', conditions: 'Căldură.', limitations: '' },
  { id: 'hyb-absolute', category: 'hybrid', pages: '296–297', evidence: 'author-practice',
    principle: 'Performanța absolută (wați) și cea relativă (wați/kg, ritm) se urmăresc separat; o creștere absolută poate fi mascată de puțină masă în plus. Pierderea a 5–10 kg cu păstrarea mușchilor picioarelor poate crește mult performanța la alergare.',
    recommendation: 'Greutatea și compoziția corporală se interpretează în contextul sportului; compoziția se ajustează aproape de probe.', conditions: '', limitations: '' },
  { id: 'hyb-wearables', category: 'hybrid', pages: '307–310', evidence: 'author-practice',
    principle: 'Dispozitivele purtabile analizează slab forța: după picioare, pulsul mai mare la alergare vine din glicogen și oboseală locală, nu din stres cronic; HRV are limite, iar golurile din date strică recomandările.',
    recommendation: 'Datele de pe ceas sunt doar o sursă de sprijin, nu un diagnostic.', conditions: 'Interpretarea refacerii.', limitations: '' },
  { id: 'hyb-program-fuel', category: 'hybrid', pages: '405', evidence: 'author-practice',
    principle: 'În programele de hipertrofie + semimaraton/maraton, nutriția și alimentarea din jurul antrenamentului sunt critice pentru rezultat.',
    recommendation: 'La programe cu forță și anduranță mare, alimentarea peri-antrenament e prioritară.', conditions: '', limitations: '' },
];

export const kbById = (id: string): KbEntry | undefined => VIADA_NUTRITION_KNOWLEDGE_BASE.find((e) => e.id === id);

const fold = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Every word of the query must appear in the entry (category name and page included). */
export function searchKb(query: string): KbEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return VIADA_NUTRITION_KNOWLEDGE_BASE;
  return VIADA_NUTRITION_KNOWLEDGE_BASE.filter((e) => {
    const hay = fold(`${e.principle} ${e.recommendation} ${e.conditions} ${e.limitations} ${KB_CATEGORY_LABEL[e.category]} p${e.pages} ${e.pages}`);
    return words.every((w) => hay.includes(w));
  });
}

/** One traceable decision: what was looked at, which rule ran, where the rule comes from, and why. */
export interface Trace {
  id: string;
  text: string;
  data: string[];
  rule: string;
  provenance: Provenance;
  /** Knowledge-base entries behind a BOOK_DIRECT or VIADA_DERIVED rule. */
  kb?: string[];
  /** The outside source, for an EVIDENCE_EXTENSION. */
  source?: string;
}

/** Outside sources the engines use, cited by short name in traces. None of them is Viada's. */
export const EXT = {
  mifflin: 'Mifflin–St Jeor 1990 (BMR fără compoziție corporală)',
  katch: 'Katch–McArdle (BMR din masa slabă)',
  compendium: 'Compendium of Physical Activities 2024 (MET)',
  pal: 'FAO/WHO/UNU 2004, niveluri de activitate fizică',
  kcalKg: 'Hall 2008; Wishnofsky: ~7700 kcal pe kg de țesut',
  protein: 'Jäger 2017 (ISSN), Helms 2014: 1,6–2,2 g/kg; 2,3–3,1 g/kg masă slabă în deficit',
  adjusted: 'Greutate ajustată = greutatea la IMC 25 + 0,4 × excesul (practică clinică)',
  fat: 'ACSM/AND/DC 2016: grăsimi 20–35% din calorii',
  carbs: 'Burke 2011; Thomas 2016 (ACSM/AND/DC): carbohidrați 3–12 g/kg după volum și intensitate',
  fiber: 'IOM 2005: 14 g fibre la 1000 kcal',
  ea: 'Loucks 2011; IOC REDs 2023: energie disponibilă < 30 kcal/kg masă slabă = risc',
  absorb: 'Jeukendrup 2014: ~60 g/h glucoză; până la 90 g/h doar glucoză + fructoză',
  gut: 'Jeukendrup 2017: stomacul se antrenează, creștere treptată a carbohidraților în efort',
  sweat: 'ACSM 2007 (Sawka): rata de transpirație din cântărire înainte/după',
  water: 'EFSA 2010: aport total de apă 2,5 L bărbați, 2,0 L femei',
  floor: 'Regula aplicației: minimum 1500 kcal bărbați, 1200 femei',
  rate: 'Garthe 2011; Helms 2014: 0,5–1% din greutate pe săptămână la sportivi',
  bulk: 'Iraki 2019; Helms 2014: surplus mic, ~0,25–0,5% pe săptămână',
};
