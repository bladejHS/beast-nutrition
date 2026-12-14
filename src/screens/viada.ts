/* Motorul Viada on screen (2026-12-11): the onboarding in eight stages (every field saved the moment it changes), the
   decision with its next step, the report with the reason and source of each number, GI and daily logs, the weekly
   review, plan history and the knowledge base. All numbers come from logic/viada; this file only shows and stores. */
import { ctx, esc, n0, n1, parseNum } from '../app.ts';
import { weekday } from '../logic/calc.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, totals, type State } from '../logic/store.ts';
import { estimateTdee } from '../logic/tdee.ts';
import { goalPace, paceCap, stopWeeks } from '../logic/goal.ts';
import { rateCap } from '../logic/safety.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { bodyOf } from '../logic/viada/profile.ts';
import { withHybrid } from '../logic/viada/fromhybrid.ts';
import { readFeed } from '../logic/hybridfeed.ts';
import { decide, phaseName, type DecisionInput, type NutritionDecision } from '../logic/viada/decision.ts';
import { DAY_CLASS_LABEL, DISCIPLINE_LABEL, FUEL_DISCIPLINES, isDiscipline } from '../logic/viada/demand.ts';
import { SYMPTOMS, type GiEntry } from '../logic/viada/gi.ts';
import { KB_CATEGORY_LABEL, KB_SOURCE, PROVENANCE_LABEL, searchKb, type Provenance, type Trace } from '../logic/viada/kb.ts';
import { TABLE_7_1 } from '../logic/viada/peri.ts';
import {
  answered, IMPORTANCE_LABEL, INTENSITY_LABEL, isImportance, isIntensity, QUESTIONS, STAGES, suggestImportance, suggestIntensity, visible,
  type AnswerValue, type Question, type ViadaSupp,
} from '../logic/viada/profile.ts';
import { buildReport, reportHtml } from '../logic/viada/report.ts';
import { activeRecord, recordFrom, toPlan, toProfile, type PlanRecord } from '../logic/viada/store.ts';
import { REVIEW_LABEL, weeklyReview, type DailyCheck, type WeeklyReview } from '../logic/viada/weekly.ts';
import { back, head } from './parts.ts';
import { dayFuel, freshFuel, training } from './state.ts';

type View = 'home' | 'stage' | 'report' | 'gi' | 'daily' | 'weekly' | 'history' | 'kb';
let view: View = 'home';
let kbQuery = '';

export function viadaHome() { view = 'home'; }
/** Opens a view of the engine from another tab (Azi's card opens the daily check-in). */
export function viadaOpen(v: string | undefined) { view = v === 'daily' ? 'daily' : 'home'; }
/** Number fields that show or hide other questions. */
const REDRAW = new Set(['bfPct', 'lbmKg', 'weightPastKg']);

const DAYS = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];
const PROV_CLASS: Record<Provenance, string> = { BOOK_DIRECT: 'book', VIADA_DERIVED: 'derived', EVIDENCE_EXTENSION: 'ext', PERSONALIZED_RESULT: 'mine' };
const prov = (p: Provenance) => `<span class="vprov ${PROV_CLASS[p]}">${PROVENANCE_LABEL[p]}</span>`;
const bar = (f: number) => `<i class="fbar"><u style="transform:scaleX(${Math.max(0, Math.min(1, f)).toFixed(3)})"></u></i>`;

/** Days with food logged, for the measured expenditure (days under half the plan's target are left out as half-logged). */
function measured(s: State, today: string) {
  const intake: { date: string; kcal: number }[] = [];
  for (let i = 1; i <= 30; i++) {
    const d = addDays(today, -i);
    const meals = dayMeals(s, d);
    if (!meals.flat().length) continue;
    const kcal = totals(meals).kcal;
    if (s.plan && kcal < s.plan.macros.kcal * 0.5) continue;
    intake.push({ date: d, kcal });
  }
  const t = estimateTdee(intake.reverse(), s.weights, today);
  return { kcal: t.kcal, usable: t.usable, logged: t.logged, span: t.span };
}

export function decisionInput(): DecisionInput {
  const s = ctx.get();
  const today = ctx.today();
  const reviews = Object.values(s.viada.reviews).sort((a, b) => a.monday.localeCompare(b.monday));
  const last = reviews.at(-1);
  return {
    answers: withHybrid(s.viada.answers, readFeed(localStorage), today).answers, week: training().week, supps: s.viada.supps, gi: s.viada.gi,
    sweat: s.sweat.map((t) => ({ pre: t.pre, post: t.post, fluidL: t.fluidL, urineL: t.urineL, hours: t.hours })),
    measured: measured(s, today), today, glp1: s.glp1.on, adjustPct: s.viada.adjustPct,
    signal: last ? { declining: last.declining, onTrack: last.onTrack, weeks: reviews.length } : null,
    target: dateTarget(s, today),
  };
}

/** The pace the goal date asks for, from the scale's trend. Rounded to 0.05% a week, so one weigh-in does not rebuild the plan. */
function dateTarget(s: State, today: string): DecisionInput['target'] {
  // the goal's own date, or else the competition date (the Viada answers, or the test set in HYBRID)
  const ev = withHybrid(s.viada.answers, readFeed(localStorage), today).answers['eventDate'];
  const g = s.goal && !s.goal.by && typeof ev === 'string' && ev > today ? { ...s.goal, by: ev } : s.goal;
  if (!g?.by) return null;
  const now = weightTrend(s.weights, trendAlpha('cut')).at(-1)?.trend ?? s.profile?.weightKg;
  if (now == null) return null;
  const bf = bodyOf(s.viada.answers)?.bf ?? s.profile?.bf ?? 30;
  const deadline = addDays(g.by, -stopWeeks(g) * 7);
  const hold = { kg: g.kg, date: deadline, pct: 0, needPct: 0, capped: false, at: now };
  if (now <= g.kg) return { ...hold, why: 'reached' };
  if (stopWeeks(g) && today >= deadline && today <= g.by) return { ...hold, why: 'stop' };
  const p = goalPace(g, now, today, paceCap(g, rateCap(bf)));
  if (!p) return null;
  return { kg: g.kg, date: p.deadline, pct: Math.round(p.pct * 20) / 20, needPct: p.needPct, capped: p.capped, at: p.at, why: 'pace', force: g.force === true };
}

let memo: { key: string; d: NutritionDecision } | null = null;
export function currentDecision(): NutritionDecision {
  const x = decisionInput();
  const key = JSON.stringify([x.answers, x.supps, x.gi, x.sweat, x.measured, x.today, x.glp1, x.adjustPct, x.signal, x.week, x.target]);
  if (memo?.key === key) return memo.d;
  const d = decide(x);
  memo = { key, d };
  return d;
}

// ---------- answers ----------

function setAnswer(key: string, value: AnswerValue | undefined) {
  const s = ctx.get();
  if (value === undefined || value === '') delete s.viada.answers[key];
  else s.viada.answers[key] = value;
  ctx.commit();
}

const sessionsOfWeek = () => training().week.flatMap((day, i) => day.filter((x) => x.min > 0).map((x) => ({ ...x, day: i })));

function fieldHtml(q: Question): string {
  const a = ctx.get().viada.answers;
  const v = a[q.key];
  const unknown = v === null;
  const id = `va-${q.key.replace(/[^a-z0-9]/gi, '-')}`;
  const label = `${esc(q.label)}${q.unit ? ` <small>(${esc(q.unit)})</small>` : ''}${q.critical ? ' <em class="vreq">necesar</em>' : ''}`;
  let input: string;
  if (q.type === 'select') input = `<select id="${id}" data-va="${esc(q.key)}"><option value="">—</option>${(q.options ?? []).map(([val, l]) => `<option value="${esc(val)}" ${String(v) === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else if (q.type === 'scale') input = `<select id="${id}" data-va="${esc(q.key)}" data-t="num"><option value="">—</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${v === n ? 'selected' : ''}>${n}${n === 1 ? ' · foarte puțin' : n === 5 ? ' · foarte mult' : ''}</option>`).join('')}</select>`;
  else if (q.type === 'bool') input = `<select id="${id}" data-va="${esc(q.key)}" data-t="bool"><option value="">—</option><option value="true" ${v === true ? 'selected' : ''}>Da</option><option value="false" ${v === false ? 'selected' : ''}>Nu</option></select>`;
  else if (q.type === 'num') input = `<input id="${id}" data-va="${esc(q.key)}" data-t="num" type="text" inputmode="decimal" value="${typeof v === 'number' ? String(v).replace('.', ',') : ''}" ${unknown ? 'disabled placeholder="nu știu"' : ''}>`;
  else input = `<input id="${id}" data-va="${esc(q.key)}" type="${q.type === 'date' ? 'date' : q.type === 'time' ? 'time' : 'text'}" value="${typeof v === 'string' ? esc(v) : ''}">`;
  const unk = q.unknown ? `<button type="button" class="vunk ${unknown ? 'on' : ''}" data-vu="${esc(q.key)}" aria-pressed="${unknown}">Nu știu</button>` : '';
  return `<label class="field vfield" for="${id}">${label}${input}</label>${unk}${q.hint ? `<p class="hint">${esc(q.hint)}</p>` : ''}`;
}

function stageHtml(): string {
  const s = ctx.get();
  const a = s.viada.answers;
  const st = Math.max(0, Math.min(STAGES.length - 1, s.viada.stage));
  const qs = QUESTIONS.filter((q) => q.stage === st && visible(q, a));
  const done = (i: number) => { const list = QUESTIONS.filter((q) => q.stage === i && visible(q, a)); return list.length ? list.filter((q) => answered(a, q.key)).length / list.length : 1; };
  const dots = STAGES.map((name, i) => `<button class="vdot ${i === st ? 'on' : ''} ${done(i) >= 1 ? 'full' : ''}" data-vstage="${i}" aria-label="${esc(name)}">${String(i + 1).padStart(2, '0')}</button>`).join('');
  let extra = '';
  if (st === 1) extra = `<p class="hint">Prioritate: „Principal" pentru ce contează cel mai mult. Când două obiective se bat cap în cap, motorul te întreabă; nu alege el (pp. 192–194).</p>`;
  if (st === 2) extra = sessionsBlock();
  if (st === 7) extra = suppBlock();
  return `${back('Motorul Viada', 'data-vgo="home"')}${head('engine', `${String(st + 1).padStart(2, '0')} · ${STAGES[st]}`, 'Fiecare răspuns se salvează imediat. „Nu știu" e un răspuns: nimic nu se ghicește.')}
  <nav class="vdots">${dots}</nav>
  ${st === 1 ? extra : ''}
  <section class="card vform">${qs.map(fieldHtml).join('')}</section>
  ${st !== 1 ? extra : ''}
  <div class="vnav">${st > 0 ? `<button class="ghost" data-vstage="${st - 1}">‹ Înapoi</button>` : '<span></span>'}${st < STAGES.length - 1 ? `<button class="primary" data-vstage="${st + 1}">Mai departe ›</button>` : '<button class="primary" data-vgo="home">Vezi decizia ›</button>'}</div>`;
}

function sessionsBlock(): string {
  const a = ctx.get().viada.answers;
  const list = sessionsOfWeek();
  return `<section class="card"><h2>Săptămâna de antrenament</h2><p class="hint">HYBRID, All Rounder (16 săptămâni${training().linked ? ', săptămâna asta, din cont' : ', o săptămână obișnuită'}): ${list.length} sesiuni pe săptămână. Valorile cu ✎ sunt sugestii până le confirmi.</p>
  ${list.map((x) => {
    const iv = a[`ses.${x.id}.int`], im = a[`ses.${x.id}.imp`];
    const int = isIntensity(iv) ? iv : suggestIntensity(x), imp = isImportance(im) ? im : suggestImportance(x);
    const sug = !isIntensity(iv) || !isImportance(im);
    return `<div class="vses"><p><b>${DAYS[x.day]}</b> · ${esc(x.name)} <small>${x.min} min${sug ? ' · ✎ sugestie' : ''}</small></p>
      <div class="grid2"><label class="field">Intensitate<select data-va="ses.${esc(x.id)}.int">${Object.entries(INTENSITY_LABEL).map(([k, l]) => `<option value="${k}" ${k === int ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">Importanță<select data-va="ses.${esc(x.id)}.imp">${Object.entries(IMPORTANCE_LABEL).map(([k, l]) => `<option value="${k}" ${k === imp ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></div>`;
  }).join('')}
  <button class="ghost wide" data-vconfirm-sessions>Confirmă toate sugestiile</button></section>`;
}

function suppBlock(): string {
  const v = ctx.get().viada;
  return `<section class="card"><h2>Suplimentele de acum</h2>
  ${v.supps.length ? v.supps.map((x) => `<div class="line"><span><b>${esc(x.name)}</b><br><small>${esc([x.ingredients, x.perServing, x.dose, x.freq, x.timing].filter(Boolean).join(' · '))}${x.sideEffects ? ` · efecte: ${esc(x.sideEffects)}` : ''}</small></span><button class="chip" data-vsupp-del="${esc(x.id)}" aria-label="Șterge">×</button></div>`).join('') : '<p class="hint">Niciunul notat.</p>'}
  <form id="vsuppf" class="vform">
    <label class="field">Produs<input name="name" required></label>
    <label class="field">Ingrediente active<input name="ingredients"></label>
    <div class="grid2"><label class="field">Cantitate pe porție<input name="perServing"></label><label class="field">Doza zilnică<input name="dose"></label></div>
    <div class="grid2"><label class="field">Cât de des<input name="freq"></label><label class="field">Când<input name="timing"></label></div>
    <div class="grid2"><label class="field">De câte săptămâni<input name="weeks" inputmode="numeric"></label><label class="field">Toleranță<select name="tolerance"><option value="">—</option><option value="good">Bună</option><option value="some">Mici probleme</option><option value="poor">Slabă</option></select></label></div>
    <label class="field">Pentru ce îl iei<input name="purpose"></label>
    <label class="field">Efecte secundare<input name="sideEffects"></label>
    <label class="field">Producător<input name="maker"></label>
    <button class="ghost wide">Adaugă suplimentul</button>
  </form></section>`;
}

// ---------- home ----------

function traceList(list: Trace[]): string {
  return list.map((t) => `<details class="vtrace"><summary>${prov(t.provenance)} ${esc(t.text)}</summary>
    <p><b>Date folosite:</b> ${t.data.length ? esc(t.data.join('; ')) : '—'}</p><p><b>Regula:</b> ${esc(t.rule)}</p>
    ${t.kb?.length ? `<p><b>Din carte:</b> ${t.kb.map((k) => `p. ${esc(searchKb('').find((e) => e.id === k)?.pages ?? '?')}`).join(', ')}</p>` : ''}${t.source ? `<p><b>Sursa externă:</b> ${esc(t.source)}</p>` : ''}</details>`).join('');
}

function actionCard(d: NutritionDecision): string {
  const a = d.primaryAction;
  const btn: Record<string, string> = {
    onboarding: `<button class="primary wide" data-vstage="${a.stage ?? 0}">Răspunde acum</button>`,
    safety: '<button class="primary wide" data-vack>Am citit, discut cu medicul</button>',
    gi: '<button class="primary wide" data-vgo="gi">Jurnalul digestiv</button>',
    sweat: '<button class="primary wide" data-tab="fuel" data-sub="water">Testul de transpirație</button>',
    log: '<button class="primary wide" data-tab="azi">Notează în Azi</button>',
    review: '<button class="primary wide" data-vgo="weekly">Check-in săptămânal</button>',
    week: '<button class="primary wide" data-vgo="report">Vezi săptămâna</button>',
    plan: '<button class="ghost wide" data-vgo="report">Raportul complet</button>',
    conflict: '',
  };
  const conflict = a.case === 'B' ? d.conflicts.filter((c) => c.blocking && !c.resolved).map((c) => `<div class="vconf"><p><b>${esc(c.title)}</b></p><p class="hint">${esc(c.tradeoff)}</p><p class="hint">${esc(c.nutrition)}</p><div class="chips">${c.options.map(([v, l]) => `<button data-vconf="${esc(c.key ?? '')}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div></div>`).join('') : '';
  return `<section class="card vact"><p class="vcase">Pasul următor · caz ${a.case}</p><h2>${esc(a.title)}</h2><p>${esc(a.reason)}</p>
    ${a.steps.length ? `<ol class="vsteps">${a.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}${conflict}${btn[a.target] ?? ''}
    ${d.actions.length > 1 ? `<p class="hint">Apoi: ${d.actions.slice(1).map((x) => esc(x.title.toLowerCase())).join(' · ')}</p>` : ''}</section>`;
}

function weekTable(d: NutritionDecision): string {
  const m = d.macroStrategy;
  if (!m) return '';
  return `<section class="card"><h2>Săptămâna, zi cu zi</h2>${m.days.map((x) => `<details class="vday"><summary><span><b>${DAYS[x.day]}</b> · ${DAY_CLASS_LABEL[x.cls]}${x.protected ? ' ★' : ''}</span><em>${n0(x.kcal)} kcal · C ${x.c} g</em></summary><p class="hint">P ${x.p} g · G ${x.f} g · fibre ~${x.fiber} g · prag carbohidrați ${x.carbFloor} g</p><ul>${x.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>`).join('')}
  <p class="hint">★ zi cu o sesiune critică. Totalul săptămânii: ${n0(m.weeklyKcal)} kcal.</p></section>`;
}

function homeHtml(): string {
  const s = ctx.get();
  const d = currentDecision();
  const rec = activeRecord(s.viada);
  const on = s.viada.engine === 'viada';
  const started = Object.keys(s.viada.answers).length > 0;
  const e = d.energyStrategy, m = d.macroStrategy;
  const stale = rec && m && (rec.days.some((x, i) => x.kcal !== m.days[i]?.kcal || x.c !== m.days[i]?.c) || rec.phase !== e?.phase.phase);
  const status = `<section class="card"><div class="line"><span>Planul Viada</span><b>${on ? 'Activ' : 'Neactivat încă'}</b></div>
    <div class="line"><span>Profil completat</span><b>${d.profileCompleteness}%</b></div>${bar(d.profileCompleteness / 100)}
    ${e ? `<div class="line"><span>Faza</span><b>${esc(phaseName(d))}${e.phase.ratePct ? ` · ${e.phase.ratePct > 0 ? '+' : ''}${n1(e.phase.ratePct)}%/săpt.` : ''}</b></div>` : ''}
    ${m ? `<div class="line"><span>Medie pe zi</span><b>${n0(m.avg.kcal)} kcal · P ${m.avg.p} · C ${m.avg.c} · G ${m.avg.f}</b></div>` : ''}
    ${e?.energy.provisional ? '<p class="warn">Necesarul e provizoriu: nimic nu l-a verificat încă cu datele tale.</p>' : ''}
    ${d.safetyFlags.map((f) => `<p class="warn">${esc(f)}</p>`).join('')}
    ${d.readyForPlan ? (on ? (stale ? '<button class="primary wide" data-vapply>Actualizează planul activ</button>' : '<p class="hint">Planul activ e la zi. Se actualizează singur când se schimbă răspunsurile, programul din HYBRID sau check-in-ul de luni.</p>') : '<button class="primary wide" data-vapply>Activează planul Viada</button>') : '<p class="hint">Planul se poate activa după ce pasul următor e rezolvat.</p>'}</section>`;
  // without a plan yet the whole app is this screen, so there is nowhere to go back to
  return `${s.plan ? back() : ''}${head('engine', 'Motorul Viada', 'Nutriția hibridă după The Ultimate Hybrid Athlete (Alex Viada, 2025), plus surse externe marcate.')}
  ${!started ? `<section class="card vact"><h2>Începe cu chestionarul</h2><p>NUTRIX folosește doar metoda lui Alex Viada. Opt etape scurte: din aplicație se ia doar săptămâna de antrenament (HYBRID, All Rounder), restul îl spui tu. Răspunsurile se salvează pe loc. ${s.plan ? 'Până activezi planul Viada, Azi arată țintele de până acum.' : 'Când activezi planul, se deschide restul aplicației.'}</p><button class="primary wide" data-vstage="0">Începe</button></section>` : actionCard(d)}
  ${started ? status : ''}
  ${(() => { const L = withHybrid(s.viada.answers, readFeed(localStorage), ctx.today()).from; return L.length ? `<p class="hint">Preluat din HYBRID: ${L.map(esc).join('; ')}. Răspunsul tău, dacă îl dai, are prioritate.</p>` : ''; })()}
  ${weekTable(d)}
  <div class="list">
    <button class="row" data-vstage="${Math.min(s.viada.stage, STAGES.length - 1)}"><span><b>Chestionarul</b><small>8 etape · ${d.profileCompleteness}% completat · editează oricând</small></span><i class="chev"></i></button>
    <button class="row" data-vgo="report"><span><b>Raportul complet</b><small>Secțiunile 01–10, cu sursa fiecărei decizii · export</small></span><i class="chev"></i></button>
    <button class="row" data-vgo="daily"><span><b>Check-in zilnic</b><small>${s.viada.daily[ctx.today()] ? 'Făcut azi' : 'Energie, apetit, digestie, refacere'}</small></span><i class="chev"></i></button>
    <button class="row" data-vgo="weekly"><span><b>Check-in săptămânal</b><small>Media pe 7 zile, respectarea planului, ajustări explicate</small></span><i class="chev"></i></button>
    <button class="row" data-vgo="gi"><span><b>Jurnalul digestiv</b><small>${s.viada.gi.length} încercări notate · ce tolerezi în efort</small></span><i class="chev"></i></button>
    <button class="row" data-vgo="history"><span><b>Istoricul planurilor</b><small>${s.viada.records.length} planuri · compară și vezi de ce s-a schimbat</small></span><i class="chev"></i></button>
    <button class="row" data-vgo="kb"><span><b>Baza de cunoștințe</b><small>Principiile din carte, cu pagina</small></span><i class="chev"></i></button>
  </div>`;
}

// ---------- report ----------

function reportView(): string {
  const d = currentDecision();
  const sections = buildReport(d);
  return `${back('Motorul Viada', 'data-vgo="home"')}${head('analytics', 'Raportul tău', 'Fiecare cifră are o sursă: cartea, o regulă derivată, studii externe sau datele tale.')}
  <div class="vlegend">${(['BOOK_DIRECT', 'VIADA_DERIVED', 'EVIDENCE_EXTENSION', 'PERSONALIZED_RESULT'] satisfies Provenance[]).map(prov).join('')}</div>
  ${sections.map((sec) => `<details class="card" ${sec.id === '01' || sec.id === '10' ? 'open' : ''}><summary><b>${sec.id} · ${esc(sec.title)}</b></summary>
    ${sec.lines.map((l) => `<div class="line"><span>${esc(l.label)}</span><b>${esc(l.value)}${l.prov ? ` ${prov(l.prov)}` : ''}</b></div>`).join('')}
    ${sec.notes.length ? `<ul class="vnotes">${sec.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</details>`).join('')}
  <details class="card"><summary><b>De ce · toate deciziile</b></summary>${traceList(d.traces)}</details>
  <details class="card"><summary><b>Tabelul 7.1 (p. 305)</b></summary>${TABLE_7_1.map((r) => `<div class="line"><span>${r.type} · ${esc(r.intensity)}</span><b>${n1(r.carb)} g C + ${String(r.protein).replace('.', ',')} g P <small>/kg/h, ${r.column === 'peri' ? 'peri' : 'intra'}</small></b></div>`).join('')}<p class="hint">Un ghid, nu o prescripție; nu sunt ținte zilnice.</p></details>
  <button class="primary wide" data-vexport="html">Exportă raportul (HTML)</button>
  <button class="ghost wide" data-vexport="json">Exportă datele (JSON)</button>`;
}

// ---------- GI ----------

function giView(): string {
  const v = ctx.get().viada;
  const d = currentDecision();
  const g = d.gi;
  return `${back('Motorul Viada', 'data-vgo="home"')}${head('nutrition', 'Jurnalul digestiv', 'Practică mâncatul în antrenament și notează ce tolerezi (pp. 292–293).')}
  <section class="card"><div class="line"><span>Încercări</span><b>${g.entries}</b></div><div class="line"><span>Scor mediu</span><b>${g.avgScore != null ? n1(g.avgScore) : '—'}</b></div>
    <div class="line"><span>Maxim tolerat</span><b>${g.maxGh != null ? `${g.maxGh} g/h` : 'necunoscut'}</b></div>
    ${g.tolerated.length ? `<p class="hint">Tolerate: ${esc(g.tolerated.join(', '))}</p>` : ''}${g.avoid.length ? `<p class="warn">De evitat: ${esc(g.avoid.join(', '))}</p>` : ''}
    ${g.problems ? '<p class="warn">Probleme digestive: aportul din efort nu crește până nu se găsesc alimentele tolerate.</p>' : ''}</section>
  <form id="vgif" class="card vform"><h2>O încercare nouă</h2>
    <div class="grid2"><label class="field">Data<input name="date" type="date" value="${ctx.today()}"></label><label class="field">Disciplina<select name="discipline">${FUEL_DISCIPLINES.map((k) => `<option value="${k}">${esc(DISCIPLINE_LABEL[k])}</option>`).join('')}</select></label></div>
    <label class="field">Alimentul / produsul<input name="food" required></label>
    <div class="grid2"><label class="field">Cantitate, g<input name="grams" inputmode="decimal"></label><label class="field">Carbohidrați în el, g<input name="carbs" inputmode="decimal"></label></div>
    <div class="grid2"><label class="field">Minute față de start (− = înainte)<input name="timing" inputmode="numeric" value="0"></label><label class="field">Durata sesiunii, min<input name="duration" inputmode="numeric"></label></div>
    <div class="grid2"><label class="field">Intensitate<select name="intensity">${Object.entries(INTENSITY_LABEL).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><label class="field">Lichide băute, ml<input name="fluid" inputmode="numeric"></label></div>
    <fieldset class="vsym"><legend>Simptome</legend>${SYMPTOMS.map((x) => `<label class="check"><input type="checkbox" name="sym" value="${x}"> ${x}</label>`).join('')}</fieldset>
    <label class="field">Toleranță, 1 = foarte rău, 5 = perfect<select name="score">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${n}</option>`).join('')}</select></label>
    <button class="primary wide">Salvează încercarea</button></form>
  ${v.gi.length ? `<section class="card"><h2>Notate</h2>${[...v.gi].reverse().slice(0, 30).map((e) => `<div class="line"><span><b>${esc(e.food)}</b> · ${e.grams} g${e.carbsG != null ? ` (${e.carbsG} g C)` : ''}<br><small>${esc(e.date)} · ${esc(DISCIPLINE_LABEL[e.discipline])} · ${e.durationMin} min · ${e.timingMin} min${e.symptoms.length ? ` · ${esc(e.symptoms.join(', '))}` : ''}</small></span><b>${e.score}/5</b><button class="chip" data-vgi-del="${esc(e.id)}" aria-label="Șterge">×</button></div>`).join('')}</section>` : ''}`;
}

// ---------- daily ----------

function dailyView(): string {
  const today = ctx.today();
  const c = ctx.get().viada.daily[today];
  const sel = (name: string, cur: number | undefined, lo: number, hi: number, l: string) => `<label class="field">${l}<select name="${name}">${Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((n) => `<option value="${n}" ${cur === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const t = dayFuel(today);
  const sum = totals(dayMeals(ctx.get(), today));
  return `${back('Motorul Viada', 'data-vgo="home"')}${head('recovery', 'Check-in zilnic', 'Un minut pe zi. Ținta nu se schimbă după o singură zi.')}
  <section class="card"><div class="line"><span>Mâncat azi</span><b>${n0(sum.kcal)} / ${n0(t.kcal)} kcal</b></div><div class="line"><span>Proteine</span><b>${n0(sum.p)} / ${t.p} g</b></div><div class="line"><span>Carbohidrați</span><b>${n0(sum.c)} / ${t.c} g</b></div></section>
  <form id="vdayf" class="card vform">
    <div class="grid2">${sel('energy', c?.energy ?? 3, 1, 5, 'Energie 1–5')}${sel('appetite', c?.appetite ?? 3, 1, 5, 'Apetit 1–5')}</div>
    <div class="grid2">${sel('recovery', c?.recovery ?? 3, 1, 5, 'Refacere 1–5')}${sel('gi', c?.gi ?? 0, 0, 3, 'Disconfort digestiv 0–3')}</div>
    <div class="grid2"><label class="field">Somn, ore<input name="sleepH" inputmode="decimal" value="${c?.sleepH != null ? String(c.sleepH).replace('.', ',') : ''}"></label>
    <label class="field">Sesiunea cheie, 1–5<select name="session"><option value="">fără</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${c?.session === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <label class="field">Alimentarea din jurul antrenamentului<select name="fueling">${[['full', 'Completă'], ['partial', 'Parțială'], ['none', 'Deloc'], ['na', 'Fără antrenament']].map(([k, l]) => `<option value="${k}" ${c?.fueling === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field">Notă<input name="note" value="${esc(c?.note ?? '')}"></label>
    <button class="primary wide">${c ? 'Actualizează' : 'Salvează'}</button></form>`;
}

// ---------- weekly ----------

/** The first week that ran wholly on a Viada plan: a week that began before it says nothing about the plan. */
function firstReviewMonday(s: State): string {
  const first = s.viada.records[0]?.date ?? ctx.today();
  return mondayOf(addDays(first, 6));
}

function lastWeekReview(): WeeklyReview | null {
  const s = ctx.get();
  const rec = activeRecord(s.viada);
  if (!rec) return null;
  const monday = addDays(mondayOf(ctx.today()), -7);
  if (monday < firstReviewMonday(s)) return null;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const intake = dates.map((d) => { const meals = dayMeals(s, d); const t = totals(meals); return { date: d, kcal: t.kcal, p: t.p, c: t.c, logged: meals.flat().length > 0 }; });
  const targets = dates.map((d) => { const t = dayFuel(d); return { kcal: t.kcal, p: t.p, c: t.c }; });
  const t = training();
  const planned = t.linked ? dates.reduce((n, d) => n + (t.week[weekday(d)] ?? []).filter((x) => x.min >= 15).length, 0) : 0;
  const done = t.linked ? dates.reduce((n, d) => n + (t.log[d] ?? []).length, 0) : 0;
  const prevMonday = addDays(monday, -7);
  return weeklyReview({
    monday, dates, weights: s.weights, intake, targets, checks: s.viada.daily,
    giScores: s.viada.gi.filter((g) => g.date >= monday && g.date <= dates[6]).map((g) => g.score),
    planned, done, phase: rec.phase, targetPct: rec.ratePct, previous: s.viada.reviews[prevMonday] ?? null,
  });
}

function weeklyView(): string {
  const s = ctx.get();
  const r = lastWeekReview();
  if (!r) {
    const first = firstReviewMonday(s);
    const msg = activeRecord(s.viada) ? `Primul check-in e pe ${new Date(`${addDays(first, 7)}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' })}, după prima săptămână întreagă pe planul Viada. Până atunci: cântărește-te dimineața și notează tot ce mănânci.` : 'Check-in-ul pornește după ce activezi planul Viada.';
    return `${back('Motorul Viada', 'data-vgo="home"')}${head('analytics', 'Check-in săptămânal', '')}<section class="card"><p>${msg}</p></section>`;
  }
  const saved = s.viada.reviews[r.monday];
  const row = (l: string, v: string) => `<div class="line"><span>${l}</span><b>${v}</b></div>`;
  const pct = (v: number | null) => (v == null ? '—' : `${v}%`);
  return `${back('Motorul Viada', 'data-vgo="home"')}${head('analytics', 'Check-in săptămânal', `Săptămâna din ${new Date(`${r.monday}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })}`)}
  <section class="card">${row('Media greutății', r.avgKg != null ? `${n1(r.avgKg)} kg` : '—')}${row('Schimbare', r.changePct != null ? `${r.changePct > 0 ? '+' : ''}${n1(r.changePct)}% (țintă ${n1(r.targetPct)}%)` : '—')}
    ${row('Cântăriri / zile notate', `${r.weighIns} / ${r.loggedDays}`)}${row('Zile la ±10% de țintă', pct(r.kcalAdherence))}${row('Proteine față de țintă', pct(r.proteinAdherence))}
    ${row('Energie', r.energyAvg != null ? n1(r.energyAvg) : '—')}${row('Digestie (0–3)', r.giAvg != null ? n1(r.giAvg) : '—')}${row('Somn', r.sleepAvg != null ? `${n1(r.sleepAvg)} h` : '—')}${row('Antrenamente făcute', pct(r.trainingPct))}</section>
  <section class="card vact"><p class="vcase">Decizia săptămânii</p><h2>${REVIEW_LABEL[r.action]}${r.adjustPct ? ` · ${r.adjustPct > 0 ? '+' : ''}${r.adjustPct}% calorii` : ''}</h2><ul>${r.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${saved ? `<p class="hint">Salvat pe ${esc(saved.monday)}${saved.adjustPct ? ', ajustarea a fost aplicată' : ''}.</p>` : `<button class="primary wide" data-vreview="${esc(r.monday)}">${r.adjustPct ? 'Aplică ajustarea' : 'Salvează check-in-ul'}</button>`}</section>
  ${s.viada.changes.length ? `<section class="card"><h2>Schimbări</h2>${[...s.viada.changes].reverse().map((c) => `<div class="line"><span>${esc(c.date)} · ${esc(c.why)}</span><b>${n0(c.from)} → ${n0(c.to)}</b></div>`).join('')}</section>` : ''}`;
}

// ---------- history ----------

function historyView(): string {
  const v = ctx.get().viada;
  const list = [...v.records].reverse();
  const cmp = (r: PlanRecord, prev: PlanRecord | undefined) => {
    if (!prev) return '<p class="hint">Primul plan.</p>';
    const avg = (x: PlanRecord, k: 'kcal' | 'c') => Math.round(x.days.reduce((t, d) => t + d[k], 0) / 7);
    const diff = (a: number, b: number) => `${a - b > 0 ? '+' : ''}${a - b}`;
    return `<p class="hint">Față de planul anterior: ${diff(avg(r, 'kcal'), avg(prev, 'kcal'))} kcal/zi, proteine ${diff(r.protein, prev.protein)} g, carbohidrați ${diff(avg(r, 'c'), avg(prev, 'c'))} g/zi${r.phase !== prev.phase ? `, faza ${prev.phase} → ${r.phase}` : ''}.</p>`;
  };
  return `${back('Motorul Viada', 'data-vgo="home"')}${head('analytics', 'Istoricul planurilor', 'Fiecare plan, cu motivele lui.')}
  ${list.length ? list.map((r, i) => `<details class="card" ${i === 0 ? 'open' : ''}><summary><b>${esc(r.date)}${r.id === v.activeId && v.engine === 'viada' ? ' · activ' : ''}</b></summary>
    <div class="line"><span>Faza</span><b>${esc(r.phase)}${r.ratePct ? ` · ${n1(r.ratePct)}%/săpt.` : ''}</b></div><div class="line"><span>Necesar</span><b>${n0(r.tdee)} kcal${r.provisional ? ' (provizoriu)' : ''}</b></div>
    <div class="line"><span>Proteine / grăsimi</span><b>${r.protein} g / ${r.fat} g</b></div>${r.adjustPct ? `<div class="line"><span>Ajustări din check-in</span><b>${r.adjustPct > 0 ? '+' : ''}${r.adjustPct}%</b></div>` : ''}
    ${cmp(r, list[i + 1])}<ul class="vnotes">${r.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>`).join('') : '<section class="card"><p class="hint">Niciun plan activat încă.</p></section>'}`;
}

// ---------- knowledge base ----------

function kbView(): string {
  const list = searchKb(kbQuery);
  return `${back('Motorul Viada', 'data-vgo="home"')}${head('book', 'Baza de cunoștințe', `${KB_SOURCE}. Rezumate proprii, nu text din carte.`)}
  <label class="field">Caută<input id="vkbq" value="${esc(kbQuery)}" placeholder="ex. omega, 304, hidratare"></label>
  ${list.map((e) => `<details class="card"><summary><b>${esc(KB_CATEGORY_LABEL[e.category])} · p. ${esc(e.pages)}</b></summary><p>${esc(e.principle)}</p><p><b>Recomandare:</b> ${esc(e.recommendation)}</p>${e.conditions ? `<p class="hint"><b>Când:</b> ${esc(e.conditions)}</p>` : ''}${e.limitations ? `<p class="hint"><b>Limite:</b> ${esc(e.limitations)}</p>` : ''}</details>`).join('')}`;
}

export function viadaHtml(): string {
  if (view === 'stage') return stageHtml();
  if (view === 'report') return reportView();
  if (view === 'gi') return giView();
  if (view === 'daily') return dailyView();
  if (view === 'weekly') return weeklyView();
  if (view === 'history') return historyView();
  if (view === 'kb') return kbView();
  return homeHtml();
}

/** Azi, before the Viada plan is active: the targets shown are the old ones, and this is the way to the new. */
export function viadaPendingCard(): string {
  const s = ctx.get();
  if (s.viada.engine === 'viada') return '';
  const started = Object.keys(s.viada.answers).length > 0;
  return `<section class="card vact vtoday"><p class="vcase">Motorul Viada · de activat</p><h2>${started ? 'Termină chestionarul și activează planul' : 'Completează chestionarul Viada'}</h2>
    <p>NUTRIX merge acum doar pe metoda lui Alex Viada. Țintele de azi sunt încă cele vechi și rămân doar până activezi planul Viada.</p>
    <button class="primary wide" data-tab="viada">${started ? 'Continuă' : 'Începe (8 etape)'}</button></section>`;
}

/** Azi: the next step and today's fueling around training, once the Viada plan is active. */
export function viadaTodayCard(): string {
  const s = ctx.get();
  if (s.viada.engine !== 'viada') return '';
  const d = currentDecision();
  const wd = weekday(ctx.today());
  const ids = new Set((d.trainingDemandMap.days[wd]?.sessions ?? []).map((x) => x.id));
  const peri = d.periWorkoutStrategy.filter((p) => p.sessionId.split('+').some((id) => ids.has(id)));
  const checked = !!s.viada.daily[ctx.today()];
  return `<section class="card vtoday"><p class="vcase">Motorul Viada · ${esc(d.primaryAction.title)}</p><p>${esc(d.primaryAction.reason)}</p>
    ${peri.map((p) => `<p class="hint"><b>${esc(p.name)}</b>: înainte ${p.pre.carb} g C · în timpul ${p.intra.carb} g C${p.intra.protein ? ` + ${p.intra.protein} g P` : ''} · după ${p.post.carb} g C + ${p.post.protein} g P</p>`).join('')}
    <div class="chips"><button data-tab="viada">Deschide</button>${checked ? '' : '<button data-tab="viada" data-vgo="daily">Check-in zilnic</button>'}</div></section>`;
}

// ---------- actions ----------

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function applyPlan(reason: string, auto = false) {
  const s = ctx.get();
  const d = currentDecision();
  const today = ctx.today();
  const rec = recordFrom(d, today, s.viada.adjustPct);
  const profile = toProfile(s.viada.answers, s.profile);
  if (!rec || !profile) { ctx.toast('Planul nu se poate activa încă: vezi pasul următor.'); return; }
  const before = { plan: s.plan, profile: s.profile, viada: structuredClone(s.viada), cycling: s.fuel.cycling, meals: s.fuel.prefs.meals, hour: s.fuel.trainingHour };
  const prev = activeRecord(s.viada);
  if (prev) s.viada.changes.push({ date: today, kind: 'plan', from: Math.round(prev.days.reduce((t, x) => t + x.kcal, 0) / 7), to: Math.round(rec.days.reduce((t, x) => t + x.kcal, 0) / 7), why: reason });
  s.viada.records.push(rec);
  s.viada.activeId = rec.id;
  s.viada.engine = 'viada';
  s.plan = toPlan(rec, today, s.plan);
  s.profile = profile;
  s.fuel.cycling = true;
  const meals = d.mealStrategy?.meals;
  if (meals === 3 || meals === 4) s.fuel.prefs.meals = meals;
  const tt = s.viada.answers['trainTime'];
  if (typeof tt === 'string' && /^\d{2}:\d{2}$/.test(tt)) s.fuel.trainingHour = tt;
  s.fuel.sig = '';
  const weighed = !auto && s.weights[today] == null;
  if (weighed) s.weights[today] = profile.weightKg;
  freshFuel(); ctx.commit(); ctx.render();
  ctx.toast(auto ? `Planul Viada s-a actualizat singur: ${reason}.` : 'Planul Viada e activ: Azi, Mese și Carb folosesc țintele lui.', () => { if (weighed) delete s.weights[today]; s.plan = before.plan; s.profile = before.profile; s.viada = before.viada; s.fuel.cycling = before.cycling; s.fuel.prefs.meals = before.meals; s.fuel.trainingHour = before.hour; freshFuel(); ctx.commit(); ctx.render(); });
}

/** The plan follows the engine by itself: the week's check-in is applied on Monday, and a plan that no longer matches
 *  the answers or HYBRID's week is rebuilt, so nothing waits for a button. True when the plan changed. */
export function viadaAuto(): boolean {
  const s = ctx.get();
  const d = currentDecision();
  if (!d.readyForPlan || !toProfile(s.viada.answers, s.profile)) return false;
  const reasons: string[] = [];
  const r = lastWeekReview();
  if (r && !s.viada.reviews[r.monday]) {
    s.viada.reviews[r.monday] = r;
    if (r.adjustPct) { s.viada.adjustPct = Math.round((s.viada.adjustPct + r.adjustPct) * 10) / 10; reasons.push(`check-in ${r.monday}, ${r.reasons[0] ?? REVIEW_LABEL[r.action]}`); }
    ctx.commit();
  }
  const rec = activeRecord(s.viada);
  const m = d.macroStrategy, e = d.energyStrategy;
  const stale = !rec || (m && (rec.days.some((x, i) => x.kcal !== m.days[i]?.kcal || x.c !== m.days[i]?.c || x.p !== m.days[i]?.p) || rec.phase !== e?.phase.phase)) || (reasons.length > 0);
  if (!stale) return false;
  applyPlan(reasons[0] ?? (rec ? 'programul sau datele s-au schimbat' : 'profilul e complet'), true);
  return true;
}

const formNum = (f: FormData, k: string) => { const v = parseNum(f.get(k)); return Number.isFinite(v) ? v : null; };
const formStr = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };

export function viadaAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const go = el.dataset['vgo'];
  if (go) { view = go === 'report' || go === 'gi' || go === 'daily' || go === 'weekly' || go === 'history' || go === 'kb' ? go : 'home'; ctx.fresh = true; ctx.render(); scrollTo(0, 0); return true; }
  if (el.dataset['vstage'] != null) { s.viada.stage = Number(el.dataset['vstage']) || 0; view = 'stage'; ctx.commit(); ctx.fresh = true; ctx.render(); scrollTo(0, 0); return true; }
  if (el.dataset['vu'] != null) { const k = el.dataset['vu']; setAnswer(k, s.viada.answers[k] === null ? undefined : null); ctx.render(); return true; }
  if (el.dataset['vconf'] != null) { const k = el.dataset['vconf']; if (k) setAnswer(k, el.dataset['v'] ?? ''); ctx.render(); return true; }
  if (el.dataset['vack'] != null) { setAnswer('ack.safety', true); ctx.render(); return true; }
  if (el.dataset['vconfirmSessions'] != null) {
    for (const x of sessionsOfWeek()) {
      if (!isIntensity(s.viada.answers[`ses.${x.id}.int`])) s.viada.answers[`ses.${x.id}.int`] = suggestIntensity(x);
      if (!isImportance(s.viada.answers[`ses.${x.id}.imp`])) s.viada.answers[`ses.${x.id}.imp`] = suggestImportance(x);
    }
    ctx.commit(); ctx.render(); ctx.toast('Sugestiile sunt acum răspunsurile tale.'); return true;
  }
  if (el.dataset['vapply'] != null) { applyPlan(s.viada.engine === 'viada' ? 'Răspunsuri sau date noi' : 'Activare'); return true; }
  if (el.dataset['vsuppDel'] != null) { const id = el.dataset['vsuppDel']; s.viada.supps = s.viada.supps.filter((x) => x.id !== id); ctx.commit(); ctx.render(); return true; }
  if (el.dataset['vgiDel'] != null) { const id = el.dataset['vgiDel']; s.viada.gi = s.viada.gi.filter((x) => x.id !== id); ctx.commit(); ctx.render(); return true; }
  if (el.dataset['vreview'] != null) {
    const r = lastWeekReview();
    if (!r) return true;
    s.viada.reviews[r.monday] = r;
    if (r.adjustPct) {
      s.viada.adjustPct = Math.round((s.viada.adjustPct + r.adjustPct) * 10) / 10;
      ctx.commit();
      applyPlan(`Check-in ${r.monday}: ${r.reasons[0] ?? REVIEW_LABEL[r.action]}`);
    } else { ctx.commit(); ctx.render(); ctx.toast('Check-in salvat. Planul rămâne.'); }
    return true;
  }
  if (el.dataset['vexport'] === 'html') { download(`nutrix-raport-${ctx.today()}.html`, 'text/html', reportHtml(buildReport(currentDecision()), ctx.today())); return true; }
  if (el.dataset['vexport'] === 'json') {
    const d = currentDecision();
    download(`nutrix-viada-${ctx.today()}.json`, 'application/json', JSON.stringify({ date: ctx.today(), answers: s.viada.answers, supplements: s.viada.supps, gi: s.viada.gi, records: s.viada.records, decision: { ready: d.readyForPlan, completeness: d.profileCompleteness, missing: d.missingInformation, conflicts: d.priorityConflicts, safety: d.safetyFlags, next: d.nextActions, macros: d.macroStrategy, peri: d.periWorkoutStrategy, hydration: d.hydrationStrategy, supplements: d.supplementStrategy.verdicts.map((v) => ({ id: v.def.id, status: v.status, why: v.why })), traces: d.traces } }, null, 2));
    return true;
  }
  return false;
}

/** Saves a field the moment it changes. */
export function viadaChange(t: HTMLInputElement | HTMLSelectElement): boolean {
  const key = t.dataset['va'];
  if (!key) return false;
  const kind = t.dataset['t'];
  if (t.value === '') setAnswer(key, undefined);
  else if (kind === 'num') { const v = parseNum(t.value); if (Number.isFinite(v)) setAnswer(key, v); else { ctx.toast('Scrie un număr.'); return true; } }
  else if (kind === 'bool') setAnswer(key, t.value === 'true');
  else setAnswer(key, t.value);
  // a field that shows or hides others redraws the stage; a plain text field does not, so the next one keeps the focus
  if (t instanceof HTMLSelectElement || REDRAW.has(key)) ctx.render();
  return true;
}

export function viadaSubmit(form: HTMLFormElement): boolean {
  const s = ctx.get();
  const f = new FormData(form);
  if (form.id === 'vsuppf') {
    const tol = formStr(f, 'tolerance');
    const sup: ViadaSupp = { id: crypto.randomUUID(), name: formStr(f, 'name'), ingredients: formStr(f, 'ingredients'), perServing: formStr(f, 'perServing'), dose: formStr(f, 'dose'), freq: formStr(f, 'freq'), timing: formStr(f, 'timing'), weeks: formNum(f, 'weeks'), purpose: formStr(f, 'purpose'), sideEffects: formStr(f, 'sideEffects'), tolerance: tol === 'good' || tol === 'some' || tol === 'poor' ? tol : '', maker: formStr(f, 'maker') };
    if (!sup.name) return true;
    s.viada.supps.push(sup); ctx.commit(); ctx.render(); ctx.toast(`${sup.name} adăugat.`); return true;
  }
  if (form.id === 'vgif') {
    const disc = formStr(f, 'discipline');
    const discipline = isDiscipline(disc) ? disc : 'run';
    const e: GiEntry = { id: crypto.randomUUID(), date: formStr(f, 'date') || ctx.today(), food: formStr(f, 'food'), grams: formNum(f, 'grams') ?? 0, carbsG: formNum(f, 'carbs'), timingMin: formNum(f, 'timing') ?? 0, discipline, durationMin: formNum(f, 'duration') ?? 0, intensity: formStr(f, 'intensity'), fluidMl: formNum(f, 'fluid') ?? 0, symptoms: f.getAll('sym').filter((x): x is string => typeof x === 'string'), score: Math.min(5, Math.max(1, formNum(f, 'score') ?? 3)) };
    if (!e.food) return true;
    s.viada.gi.push(e); ctx.commit(); ctx.render(); ctx.toast('Încercarea e notată.'); return true;
  }
  if (form.id === 'vdayf') {
    const fu = formStr(f, 'fueling');
    const c: DailyCheck = { energy: formNum(f, 'energy') ?? 3, appetite: formNum(f, 'appetite') ?? 3, gi: formNum(f, 'gi') ?? 0, recovery: formNum(f, 'recovery') ?? 3, sleepH: formNum(f, 'sleepH'), fueling: fu === 'full' || fu === 'partial' || fu === 'none' ? fu : 'na', session: formNum(f, 'session'), note: formStr(f, 'note') };
    s.viada.daily[ctx.today()] = c; ctx.commit(); view = 'home'; ctx.render(); ctx.toast('Check-in salvat.'); return true;
  }
  return false;
}

export function viadaInput(t: HTMLInputElement): boolean {
  if (t.id !== 'vkbq') return false;
  kbQuery = t.value;
  const pos = t.selectionStart;
  ctx.render();
  const again = document.getElementById('vkbq');
  if (again instanceof HTMLInputElement) { again.focus(); if (pos != null) again.setSelectionRange(pos, pos); }
  return true;
}

