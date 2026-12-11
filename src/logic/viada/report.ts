/* The personalized nutrition report (2026-12-11): sections 01–10 of the brief, built from a decision as plain data,
   so the screen and the exported file show the same thing. */
import type { NutritionDecision } from './decision.ts';
import { DAY_CLASS_LABEL } from './demand.ts';
import { PHASE_LABEL } from './energy.ts';
import { PROVENANCE_LABEL, type Provenance } from './kb.ts';
import { SUPP_STATUS_LABEL } from './supps.ts';

export interface ReportLine { label: string; value: string; prov?: Provenance }
export interface ReportSection { id: string; title: string; lines: ReportLine[]; notes: string[] }

const DAYS = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];
const n = (v: number) => Math.round(v).toLocaleString('ro-RO');
/** A line typed where it is written, so a provenance literal keeps its type inside spreads and ternaries. */
const L = (x: ReportLine): ReportLine => x;

export function buildReport(d: NutritionDecision): ReportSection[] {
  const b = d.athleteProfile.body;
  const e = d.energyStrategy;
  const m = d.macroStrategy;
  const s: ReportSection[] = [];
  s.push({ id: '01', title: 'Analiza sportivului', lines: [
    ...(b ? [{ label: 'Corp', value: `${b.kg} kg, ${b.heightCm} cm, ${b.age} ani${b.bf != null ? `, ${Math.round(b.bf)}% grăsime` : ', grăsime necunoscută'}` }, L({ label: 'Masa de referință', value: `${Math.round(b.refKg)} kg (${b.refKind === 'ffm' ? 'masa slabă' : b.refKind === 'adjusted' ? 'greutate ajustată, IMC ≥ 30' : 'greutatea corporală'})`, prov: 'PERSONALIZED_RESULT' })] : []),
    ...d.athleteProfile.objectives.map((o) => ({ label: o.label, value: ['', 'prioritate mică', 'secundar', 'principal'][o.p] ?? '' })),
    { label: 'Săptămâna', value: `${d.trainingDemandMap.sessionsPerWeek} sesiuni, ${n(d.trainingDemandMap.weeklyMinutes)} min, ${d.trainingDemandMap.doubleDays.length} zile duble` },
    { label: 'Sesiuni critice', value: String(d.trainingDemandMap.criticalSessions.length) },
  ], notes: [`Profil completat ${d.profileCompleteness}%.`, ...d.conflicts.map((c) => `Conflict: ${c.title}. ${c.tradeoff}`)] });
  s.push({ id: '02', title: 'Strategia energetică', lines: e ? [
    { label: 'Faza', value: PHASE_LABEL[e.phase.phase], prov: 'VIADA_DERIVED' },
    { label: 'Ritm', value: e.phase.ratePct ? `${e.phase.ratePct > 0 ? '+' : ''}${String(e.phase.ratePct).replace('.', ',')}% pe săptămână` : 'greutate stabilă' },
    { label: 'Metabolism bazal', value: `${n(e.energy.bmr)} kcal`, prov: 'EVIDENCE_EXTENSION' },
    { label: 'Cheltuiala medie', value: `${n(e.energy.weeklyTdee / 7)} kcal pe zi${e.energy.provisional ? ' (provizoriu)' : ''}`, prov: e.energy.provisional ? 'EVIDENCE_EXTENSION' : 'PERSONALIZED_RESULT' },
    { label: 'Ținta medie', value: m ? `${n(m.avg.kcal)} kcal pe zi` : '—', prov: 'PERSONALIZED_RESULT' },
    { label: 'Săptămâna', value: m ? `${n(m.weeklyKcal)} kcal` : '—' },
  ] : [], notes: e ? e.phase.traces.map((t) => t.text) : ['Lipsesc datele corporale.'] });
  s.push({ id: '03', title: 'Macronutrienți', lines: m ? [
    { label: 'Proteine', value: `${m.protein} g pe zi`, prov: 'EVIDENCE_EXTENSION' },
    { label: 'Carbohidrați', value: `${Math.min(...m.days.map((x) => x.c))}–${Math.max(...m.days.map((x) => x.c))} g, după zi`, prov: 'VIADA_DERIVED' },
    { label: 'Grăsimi', value: `${m.fat} g pe zi (minimum ${m.fatFloor} g)`, prov: 'EVIDENCE_EXTENSION' },
    { label: 'Fibre', value: `~${m.avg.fiber} g pe zi`, prov: 'EVIDENCE_EXTENSION' },
  ] : [], notes: m ? m.traces.filter((t) => t.id === 'protein' || t.id === 'fat').map((t) => t.text) : [] });
  s.push({ id: '04', title: 'Carb Cycling', lines: m ? m.days.map((x): ReportLine => ({ label: `${DAYS[x.day]} · ${DAY_CLASS_LABEL[x.cls]}`, value: `${n(x.kcal)} kcal · C ${x.c} g · P ${x.p} g · G ${x.f} g`, prov: 'PERSONALIZED_RESULT' })) : [], notes: m ? m.days.map((x) => `${DAYS[x.day]}: ${x.why.join('; ')}.`) : [] });
  const ms = d.mealStrategy;
  s.push({ id: '05', title: 'Planul de mese', lines: ms ? ms.times.map((t, i) => ({ label: `Masa ${i + 1}`, value: `${t}${i === ms.preIndex ? ' · înainte de antrenament' : i === ms.postIndex ? ' · după antrenament' : ''} · ~${ms.proteinPerMeal} g proteine` })) : [], notes: ms ? [...ms.notes, 'Mesele cu alimente și grame se generează în tab-ul Mese, pe țintele fiecărei zile.'] : [] });
  s.push({ id: '06', title: 'Peri-antrenament', lines: d.periWorkoutStrategy.map((p): ReportLine => ({ label: p.name, value: `înainte ${p.pre.carb} g C${p.pre.protein ? ` + ${p.pre.protein} g P` : ''} · în timpul ${p.intra.carb} g C${p.intra.protein ? ` + ${p.intra.protein} g P` : ''} · după ${p.post.carb} g C + ${p.post.protein} g P`, prov: 'BOOK_DIRECT' })), notes: ['Tabelul 7.1 e un ghid, nu o prescripție (p. 305). Cantitățile intră în ținta zilei, nu se adaugă peste ea.', ...d.periWorkoutStrategy.flatMap((p) => p.reduced.map((r) => `${p.name}: ${r}.`))] });
  const h = d.hydrationStrategy;
  s.push({ id: '07', title: 'Hidratare', lines: [
    { label: 'Bază zilnică', value: `~${String(h.dailyBaseL).replace('.', ',')} L`, prov: 'EVIDENCE_EXTENSION' },
    L({ label: 'Rata de transpirație', value: h.sweatLh != null ? `${String(h.sweatLh).replace('.', ',')} L/h` : 'nemăsurată (strategie provizorie)', prov: h.sweatLh != null ? 'PERSONALIZED_RESULT' : undefined }),
    ...h.sessions.map((x): ReportLine => ({ label: x.name, value: `${x.before90 ? `${x.before90} ml la −90 min · ` : ''}${x.before30 ? `${x.before30} ml la −30 min · ` : ''}${x.duringMl} ml în timpul (${x.perHour} ml/h)${x.capped ? ', limitat la pierderi' : ''}`, prov: 'BOOK_DIRECT' })),
    { label: 'Rețeta cu suplimente', value: h.recipesAllowed.supplement ? '1 L apă, 2 g sare, 2 g citrat trisodic, 1,5 g clorură de potasiu, 14 g dextroză' : 'blocată pentru tine', prov: 'BOOK_DIRECT' },
    { label: 'Rețeta din bucătărie', value: h.recipesAllowed.kitchen ? '1 L apă, 3 g sare, 3–4 lămâi, 15 g miere' : 'blocată pentru tine', prov: 'BOOK_DIRECT' },
  ], notes: [...h.recipesAllowed.why, ...(h.provisional ? ['Măsoară rata de transpirație: ' + h.measurementSteps.join(' ')] : [])] });
  s.push({ id: '08', title: 'Suplimente', lines: d.supplementStrategy.verdicts.map((v): ReportLine => ({ label: `${v.def.name} (grupa ${v.def.group})`, value: `${SUPP_STATUS_LABEL[v.status]}: ${v.why}${v.status === 'consider' && v.def.dose ? ` Doză: ${v.def.dose}` : ''}`, prov: v.def.group === 'A' ? 'BOOK_DIRECT' : 'EVIDENCE_EXTENSION' })), notes: ['Grupa A: menționate în carte, cu contextul lor. Grupa B: studii din afara cărții, nu fac parte dintr-un protocol Viada.', ...d.safetyFlags] });
  s.push({ id: '09', title: 'Refacere', lines: [
    { label: 'Prioritate', value: 'Energie suficientă și refacere pentru sesiunea următoare (p. 90)', prov: 'BOOK_DIRECT' },
    ...(m?.ea ? [L({ label: 'Energie disponibilă minimă', value: `${Math.min(...m.ea)} kcal/kg masă slabă`, prov: 'EVIDENCE_EXTENSION' })] : []),
    { label: 'Zile duble', value: d.trainingDemandMap.doubleDays.length ? d.trainingDemandMap.doubleDays.map((i) => DAYS[i]).join(', ') : 'niciuna' },
  ], notes: ['Datele de pe ceas sunt doar sprijin, nu diagnostic: după forță, pulsul și HRV par mai rele fără ca sesiunea să fie neproductivă (pp. 307–310).'] });
  s.push({ id: '10', title: 'Următorii pași', lines: d.actions.map((a, i) => ({ label: `${i === 0 ? 'Acum' : `Apoi ${i}`} · caz ${a.case}`, value: `${a.title}: ${a.reason}` })), notes: d.missingInformation.length ? [`Date care lipsesc: ${d.missingInformation.join(', ')}.`] : [] });
  return s;
}

const escHtml = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A self-contained HTML file of the report. */
export function reportHtml(sections: ReportSection[], date: string): string {
  const body = sections.map((s) => `<section><h2>${s.id} · ${escHtml(s.title)}</h2><table>${s.lines.map((l) => `<tr><th>${escHtml(l.label)}</th><td>${escHtml(l.value)}${l.prov ? ` <small>[${escHtml(PROVENANCE_LABEL[l.prov])}]</small>` : ''}</td></tr>`).join('')}</table>${s.notes.length ? `<ul>${s.notes.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ul>` : ''}</section>`).join('');
  return `<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NUTRIX · raport ${date}</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;color:#111}h1{font-size:22px}h2{font-size:17px;margin-top:28px;border-bottom:1px solid #ccc}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:4px 8px;border-bottom:1px solid #eee}th{width:34%;font-weight:600}small{color:#666}li{margin:2px 0}</style></head><body><h1>NUTRIX · Raport de nutriție personalizat</h1><p>${date} · bazat pe Alex Viada, The Ultimate Hybrid Athlete (2025), plus surse externe marcate.</p>${body}</body></html>`;
}
