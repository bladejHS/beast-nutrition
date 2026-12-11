/* SupplementDatabase and SupplementIntelligenceEngine (2026-12-11).
   Group A: what the book itself names, with the exact context it names it in (it prescribes no supplement protocol).
   Group B: outside evidence, never presented as Viada's. Doses are given only where a position stand states a range
   for healthy adults; no therapeutic dose is ever calculated (vitamin D, iron: only after labs, with a doctor).
   A safety concern stops the automated recommendation for what it affects and asks for a professional review. */
import type { Trace } from './kb.ts';
import type { DemandMap } from './demand.ts';
import { bool, num, rankedObjectives, str, type Answers, type ViadaSupp } from './profile.ts';

export type SuppGroup = 'A' | 'B';
export interface SuppDef {
  id: string; name: string; group: SuppGroup;
  /** Group A: where and how the book mentions it. */
  bookContext?: string;
  purpose: string; benefit: string; evidence: string; source: string;
  /** Only when a reliable source states one; null otherwise. */
  dose: string | null;
  timing: string; contraindications: string[]; interactions: string[];
  /** Words that find it in what the athlete already takes. */
  match: RegExp;
}

export const SUPPLEMENTS: SuppDef[] = [
  { id: 'dextrose', name: 'Dextroză / glucoză', group: 'A', bookContext: 'p. 304–305: carbohidrat ușor digerabil pentru alimentarea din jurul antrenamentului; 14 g/L în rețeta izotonică.', purpose: 'Carbohidrați în timpul și în jurul efortului.', benefit: 'Glicogen păstrat, refacere începută în sesiune.', evidence: 'Fiziologie + Tabelul 7.1.', source: 'Viada p. 304–305', dose: 'După Tabelul 7.1, pe sesiune.', timing: 'Înainte / în timpul / după sesiune.', contraindications: ['diabet tratat cu insulină sau sulfoniluree: doar cu medicul'], interactions: [], match: /dextro|glucoz|glucos/i },
  { id: 'maltodextrin', name: 'Maltodextrină', group: 'A', bookContext: 'p. 304: în lista carbohidraților ușor digerabili pentru peri-antrenament.', purpose: 'Carbohidrați în efort.', benefit: 'Ca dextroza, cu gust mai puțin dulce.', evidence: 'Tabelul 7.1.', source: 'Viada p. 304', dose: 'După Tabelul 7.1, pe sesiune.', timing: 'În timpul efortului.', contraindications: ['diabet tratat: doar cu medicul'], interactions: [], match: /maltodex/i },
  { id: 'cyclodextrin', name: 'Ciclodextrină (cluster dextrin)', group: 'A', bookContext: 'p. 304: în lista carbohidraților ușor digerabili.', purpose: 'Carbohidrați în efort.', benefit: 'Digestie ușoară când sângele pleacă din intestin.', evidence: 'Tabelul 7.1.', source: 'Viada p. 304', dose: 'După Tabelul 7.1, pe sesiune.', timing: 'În timpul efortului.', contraindications: ['diabet tratat: doar cu medicul'], interactions: [], match: /cicl|cyclic|cluster/i },
  { id: 'gels', name: 'Geluri energizante', group: 'A', bookContext: 'p. 304: în lista carbohidraților ușor digerabili.', purpose: 'Carbohidrați în efort lung.', benefit: 'Practice de cărat.', evidence: 'Tabelul 7.1.', source: 'Viada p. 304', dose: 'După Tabelul 7.1 și toleranță.', timing: 'În timpul efortului, cu apă.', contraindications: [], interactions: [], match: /\bgel/i },
  { id: 'protein-powder', name: 'Pudră proteică', group: 'A', bookContext: 'p. 304–305: proteină ușor digerabilă pentru peri-antrenament.', purpose: 'Proteina din Tabelul 7.1 în jurul sesiunii.', benefit: 'Ușor de luat când apetitul e mic.', evidence: 'Tabelul 7.1.', source: 'Viada p. 304–305', dose: 'Partea de proteină din Tabelul 7.1; restul din mâncare.', timing: 'În jurul sesiunii.', contraindications: ['alergie la lapte (pentru zer)'], interactions: [], match: /whey|zer|protein|izolat|cazein/i },
  { id: 'egg-protein', name: 'Proteină din ou', group: 'A', bookContext: 'p. 305: exemplu de proteină ușor digerabilă.', purpose: 'Ca pudra proteică, fără lactoză.', benefit: '', evidence: 'Tabelul 7.1.', source: 'Viada p. 305', dose: 'Partea de proteină din Tabelul 7.1.', timing: 'În jurul sesiunii.', contraindications: ['alergie la ou'], interactions: [], match: /\bou\b|egg|albus/i },
  { id: 'salt', name: 'Clorură de sodiu (sare)', group: 'A', bookContext: 'p. 304: 2–3 g la litru în rețetele izotonice.', purpose: 'Sodiu în băutura din efort.', benefit: 'Absorbție mai bună a lichidelor.', evidence: 'Fiziologia rehidratării orale.', source: 'Viada p. 299–304', dose: '2 g/L (cu suplimente) sau 3 g/L (rețeta din bucătărie), doar în băutura din efort.', timing: 'În timpul efortului.', contraindications: ['hipertensiune, inimă, rinichi: doar cu medicul'], interactions: [], match: /\bsare\b|sodiu|sodium|\bsalt/i },
  { id: 'citrate', name: 'Citrat trisodic', group: 'A', bookContext: 'p. 304: 2 g/L în rețeta izotonică cu suplimente.', purpose: 'Sodiu în băutura din efort.', benefit: '', evidence: 'Rețeta din carte.', source: 'Viada p. 304', dose: '2 g/L, doar în băutura din efort.', timing: 'În timpul efortului.', contraindications: ['rinichi, inimă: doar cu medicul'], interactions: [], match: /citrat/i },
  { id: 'kcl', name: 'Clorură de potasiu', group: 'A', bookContext: 'p. 304: 1,5 g/L în rețeta izotonică cu suplimente.', purpose: 'Potasiu în băutura din efort.', benefit: '', evidence: 'Rețeta din carte.', source: 'Viada p. 304', dose: '1,5 g/L, doar în băutura din efort.', timing: 'În timpul efortului.', contraindications: ['boală de rinichi', 'IECA, sartani, spironolactonă sau alte medicamente care rețin potasiul'], interactions: ['medicamente care cresc potasiul'], match: /potasiu|potassium|kcl/i },
  { id: 'omega3', name: 'Omega-3 (EPA, DHA)', group: 'A', bookContext: 'p. 59–60: esențial; 1–2 g pe zi e o țintă rezonabilă din dietă (pește, nuci, uleiuri). Nu e o prescripție de supliment.', purpose: 'Acizi grași esențiali.', benefit: 'Acoperă ținta de 1–2 g/zi când peștele lipsește.', evidence: 'Fiziologie.', source: 'Viada p. 59–60', dose: 'Ținta din dietă: 1–2 g pe zi omega-3 total.', timing: 'Cu o masă.', contraindications: ['anticoagulante: doze mari doar cu medicul'], interactions: ['warfarină, acenocumarol, antiagregante'], match: /omega|ulei de pe|fish oil|epa|dha/i },
  { id: 'bcaa', name: 'BCAA', group: 'A', bookContext: 'p. 56: amintite doar ca aminoacizi folosiți ca energie în metabolismul proteinelor. Cartea NU le recomandă ca supliment.', purpose: '—', benefit: 'Nimic peste proteina totală suficientă.', evidence: 'Fără recomandare în carte.', source: 'Viada p. 56', dose: null, timing: '—', contraindications: [], interactions: [], match: /bcaa/i },
  { id: 'creatine', name: 'Creatină monohidrat', group: 'B', purpose: 'Forță, putere, sprinturi repetate, masă musculară.', benefit: 'Câștiguri mici dar constante la efort intens repetat.', evidence: 'Poziția ISSN 2017 (Kreider).', source: 'Kreider 2017, J Int Soc Sports Nutr 14:18', dose: '3–5 g pe zi (adulți sănătoși).', timing: 'Oricând, zilnic.', contraindications: ['boală de rinichi'], interactions: ['medicamente nefrotoxice'], match: /creatin/i },
  { id: 'caffeine', name: 'Cafeină', group: 'B', purpose: 'Performanță la anduranță și efort intens.', benefit: 'Efort perceput mai mic.', evidence: 'Poziția ISSN 2021 (Guest).', source: 'Guest 2021, J Int Soc Sports Nutr 18:1; EFSA 2015 (max ~400 mg/zi)', dose: '3–6 mg/kg cu ~60 min înainte; sub 400 mg pe zi în total.', timing: 'Înainte de sesiunile importante, nu seara.', contraindications: ['aritmii, hipertensiune necontrolată, anxietate', 'sarcină', 'somn slab'], interactions: ['stimulente, unele antidepresive, teofilină'], match: /cafe|caffein|pre-?workout/i },
  { id: 'beta-alanine', name: 'Beta-alanină', group: 'B', purpose: 'Eforturi intense de 1–4 minute (runde, intervale).', benefit: 'Capacitate tampon mai mare în mușchi.', evidence: 'Poziția ISSN 2015 (Trexler).', source: 'Trexler 2015, J Int Soc Sports Nutr 12:30', dose: '4–6 g pe zi, în doze mici (furnicături inofensive).', timing: 'Zilnic, cu mesele, 2–4 săptămâni de încărcare.', contraindications: [], interactions: [], match: /beta.?alan/i },
  { id: 'nitrate', name: 'Nitrați din dietă (sfeclă)', group: 'B', purpose: 'Economie la anduranță.', benefit: 'Mai ales la nesportivi de elită.', evidence: 'Jones 2018; IOC 2018 (Maughan).', source: 'Maughan 2018, Br J Sports Med 52:439', dose: '~6–8 mmol nitrat cu 2–3 ore înainte.', timing: 'Înainte de sesiunile de anduranță importante.', contraindications: ['medicamente cu nitrați sau pentru disfuncție erectilă (sildenafil, tadalafil)', 'calculi renali (oxalați)'], interactions: ['nitroglicerină, PDE5'], match: /sfecl|beet|nitra/i },
  { id: 'vitd', name: 'Vitamina D', group: 'B', purpose: 'Doar la deficit confirmat prin analize.', benefit: '', evidence: 'IOC 2018.', source: 'Maughan 2018', dose: null, timing: '—', contraindications: ['doza se stabilește de medic din analize'], interactions: [], match: /vitamin.? ?d|d3|colecalciferol/i },
  { id: 'iron', name: 'Fier', group: 'B', purpose: 'Doar la deficit confirmat (feritină).', benefit: '', evidence: 'IOC 2018.', source: 'Maughan 2018', dose: null, timing: '—', contraindications: ['fără analize, nu: excesul de fier e periculos'], interactions: ['calciu, cafea, ceai scad absorbția'], match: /\bfier\b|iron|ferro/i },
];

export type SuppStatus = 'taking' | 'consider' | 'not_needed' | 'blocked' | 'needs_labs' | 'context_only';
export const SUPP_STATUS_LABEL: Record<SuppStatus, string> = { taking: 'Îl iei deja', consider: 'Merită luat în calcul', not_needed: 'Nu e necesar acum', blocked: 'Oprit: evaluare medicală', needs_labs: 'Doar după analize', context_only: 'Doar context din carte' };

export interface SuppVerdict { def: SuppDef; status: SuppStatus; why: string }

export interface SafetyFlag { id: string; text: string; scope: 'all' | string[] }

/** Words in the athlete's health answers that stop part or all of the automated advice. */
export function safetyFlags(a: Answers, current: ViadaSupp[], glp1: boolean): SafetyFlag[] {
  const t = `${str(a, 'meds') ?? ''} ${str(a, 'conditions') ?? ''} ${str(a, 'contraindications') ?? ''} ${str(a, 'adverse') ?? ''}`.toLowerCase();
  const out: SafetyFlag[] = [];
  if (bool(a, 'pregnant')) out.push({ id: 'pregnancy', text: 'Sarcină sau alăptare: niciun supliment recomandat automat; doar cu medicul.', scope: 'all' });
  if (bool(a, 'edHistory')) out.push({ id: 'ed', text: 'Istoric de tulburare de alimentație: deficitul și suplimentele se stabilesc cu un specialist.', scope: 'all' });
  if (/rinich|renal|kidney|dializ/.test(t)) out.push({ id: 'kidney', text: 'Afecțiune renală: creatină, potasiu, sare adăugată și proteină mare se discută cu medicul.', scope: ['creatine', 'kcl', 'salt', 'citrate'] });
  if (/aritm|fibrila|palpita|tahicard|anxiet|panic/.test(t)) out.push({ id: 'heart-rhythm', text: 'Ritm cardiac sau anxietate: fără cafeină recomandată automat.', scope: ['caffeine'] });
  if (/hipertens|tensiun|insuficien|inim|card/.test(t)) out.push({ id: 'pressure', text: 'Tensiune sau inimă: sare, citrat și cafeină doar cu medicul.', scope: ['salt', 'citrate', 'caffeine'] });
  if (/warfarin|acenocumarol|sintrom|trombostop|apixaban|rivaroxaban|dabigatran|clopidogrel|aspenter|aspirin/.test(t)) out.push({ id: 'anticoag', text: 'Anticoagulant / antiagregant: omega-3 în doze de supliment doar cu medicul.', scope: ['omega3'] });
  if (/spironolact|eplerenon|amilorid|triamteren|lisinopril|enalapril|perindopril|ramipril|captopril|losartan|valsartan|candesartan|irbesartan|telmisartan|olmesartan/.test(t)) out.push({ id: 'potassium', text: 'Medicament care reține potasiul: fără clorură de potasiu.', scope: ['kcl'] });
  if (/insulin|gliclazid|glimepirid|sulfonil|diabet/.test(t)) out.push({ id: 'glucose', text: 'Diabet tratat: carbohidrații din efort se stabilesc cu medicul (risc de hipoglicemie).', scope: ['dextrose', 'maltodextrin', 'cyclodextrin', 'gels'] });
  if (/sildenafil|tadalafil|vardenafil|nitroglicer|nitrat/.test(t)) out.push({ id: 'nitrate', text: 'Medicament cu nitrați sau PDE5: fără nitrați din sfeclă concentrați.', scope: ['nitrate'] });
  if (current.some((s) => s.tolerance === 'poor' || /palpit|amețe|ameţ|leșin|lesin|reacți|urticar|alergi/i.test(s.sideEffects))) out.push({ id: 'adverse', text: 'Ai notat reacții adverse la un supliment: recomandările automate se opresc până la o evaluare.', scope: 'all' });
  if (glp1) out.push({ id: 'glp1', text: 'Semaglutida încetinește golirea stomacului: cantitățile din efort cresc doar după toleranța notată.', scope: ['gels', 'dextrose', 'maltodextrin', 'cyclodextrin'] });
  return out;
}

const blockedBy = (flags: SafetyFlag[], id: string) => flags.find((f) => f.scope === 'all' || f.scope.includes(id));

export function supplementVerdicts(a: Answers, current: ViadaSupp[], demand: DemandMap, flags: SafetyFlag[], fishPerWeek: number | null): { verdicts: SuppVerdict[]; traces: Trace[] } {
  const takes = (d: SuppDef) => current.some((s) => d.match.test(`${s.name} ${s.ingredients}`));
  const goals = rankedObjectives(a).filter((o) => o.p >= 2).map((o) => o.key);
  const strengthy = goals.some((g) => g === 'hypertrophy' || g === 'max_strength' || g === 'sprint' || g === 'combat' || g === 'hybrid' || g === 'muscle_keep');
  const enduranceGoal = goals.some((g) => g === 'running' || g === 'aerobic' || g === 'hybrid' || g === 'tactical');
  const intervals = demand.days.flatMap((d) => d.sessions).some((s) => s.discipline === 'combat' || (s.intensity !== 'easy' && (s.discipline === 'sprint' || s.discipline === 'erg' || s.discipline === 'run')));
  const intraNeeded = demand.needsFueling.length > 0;
  const sleepLow = (num(a, 'sleepH') ?? 8) < 6.5;
  const verdicts = SUPPLEMENTS.map((d): SuppVerdict => {
    const flag = blockedBy(flags, d.id);
    if (flag) return { def: d, status: 'blocked', why: flag.text };
    if (takes(d)) return { def: d, status: 'taking', why: 'Apare în lista ta de acum: se verifică doza și momentul, nu se adaugă nimic.' };
    switch (d.id) {
      case 'bcaa': return { def: d, status: 'context_only', why: 'Cartea le amintește doar în metabolism. Proteina totală din plan le acoperă.' };
      case 'dextrose': case 'maltodextrin': case 'cyclodextrin':
        return intraNeeded ? { def: d, status: 'consider', why: 'Ai sesiuni la care Tabelul 7.1 cere carbohidrați; una din formele ușor digerabile ajunge (nu toate).' } : { def: d, status: 'not_needed', why: 'Sesiunile tale se acoperă din mese.' };
      case 'gels': return demand.days.some((x) => x.sessions.some((s) => s.min >= 90)) ? { def: d, status: 'consider', why: 'Ai sesiuni de peste 90 de minute.' } : { def: d, status: 'not_needed', why: 'Fără sesiuni lungi.' };
      case 'protein-powder': case 'egg-protein':
        return intraNeeded ? { def: d, status: 'consider', why: 'Comod pentru proteina din jurul sesiunii; mâncarea normală e la fel de bună.' } : { def: d, status: 'not_needed', why: 'Proteina se acoperă din mese.' };
      case 'salt': case 'citrate': case 'kcl':
        return demand.needsFluid.length ? { def: d, status: 'consider', why: 'Doar în băutura izotonică din efort, după rețeta din carte.' } : { def: d, status: 'not_needed', why: 'Fără sesiuni care să ceară rehidratare izotonică.' };
      case 'omega3':
        return fishPerWeek != null && fishPerWeek >= 2 ? { def: d, status: 'not_needed', why: 'Mănânci pește gras de cel puțin două ori pe săptămână.' } : { def: d, status: 'consider', why: 'Întâi din dietă (pește gras, nuci); suplimentul doar dacă dieta nu ajunge la 1–2 g/zi.' };
      case 'creatine': return strengthy ? { def: d, status: 'consider', why: 'Obiectivele tale includ forță, putere sau efort intens repetat.' } : { def: d, status: 'not_needed', why: 'Obiectivele tale nu sunt de forță sau putere.' };
      case 'caffeine': return sleepLow ? { def: d, status: 'not_needed', why: 'Dormi sub 6,5 ore: somnul vine primul.' } : { def: d, status: 'consider', why: 'Opțional, doar înaintea sesiunilor importante.' };
      case 'beta-alanine': return intervals ? { def: d, status: 'consider', why: 'Ai runde sau intervale de 1–4 minute.' } : { def: d, status: 'not_needed', why: 'Fără eforturi intense de 1–4 minute.' };
      case 'nitrate': return enduranceGoal ? { def: d, status: 'consider', why: 'Anduranța e printre obiectivele tale.' } : { def: d, status: 'not_needed', why: 'Anduranța nu e un obiectiv.' };
      default: return { def: d, status: 'needs_labs', why: 'Doar cu un deficit confirmat prin analize; doza o stabilește medicul.' };
    }
  });
  const traces: Trace[] = [{ id: 'supp-groups', text: 'Grupa A = ce numește cartea, cu contextul ei; grupa B = studii din afara cărții. Viada nu dă un protocol de suplimente.', data: [`${current.length} suplimente notate`, `${flags.length} semnale de siguranță`], rule: 'niciun ingredient doar ca să arate complet', provenance: 'VIADA_DERIVED', kb: ['peri-principle', 'fat-essential'] }];
  if (flags.length) traces.push({ id: 'supp-safety', text: 'Ce e afectat de un semnal de siguranță nu mai e recomandat automat.', data: flags.map((f) => f.text), rule: 'stop + evaluare de specialitate', provenance: 'VIADA_DERIVED' });
  return { verdicts, traces };
}
