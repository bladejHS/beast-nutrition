/* Three readings for Rapoarte (2026-12-23, The Muscle Ladder): which of the five scenarios of Table 3.4 the user is
   in, where a day's calories go (ch. 14, fig. 14.1) and the weight at which the abs show (ch. 5). The rules are in
   logic/scenario.ts and logic/bodynumbers.ts. */
import { ctx, esc, n0, n1, nb, signed } from '../app.ts';
import { estimateBf } from '../logic/auto.ts';
import { ABS, burnSplit, weightAtBf } from '../logic/bodynumbers.ts';
import { bmrMifflin } from '../logic/calc.ts';
import { addDays, finishedWeeks, mondayOf } from '../logic/review.ts';
import { scenario, strengthBy, strengthOf, weeklyChange, type Scenario, type Strength } from '../logic/scenario.ts';
import { feedStrength, trainingApp } from '../logic/source.ts';
import { dish } from './parts.ts';
import { bodyFatRow } from './bodyfat.ts';
import { latestKg } from './state.ts';
import { DATA_DAYS, DATA_WEEKS, dataSeen } from './weekly.ts';

/** `lifted`: the strength read from the training in RUNG, %; null when it comes from the check-in. */
export interface Reading { rate: number | null; strength: Strength | null; lifted: number | null; waist: number | null; scenario: Scenario | null }

/** What the training in RUNG says about strength: then nobody has to score it at the check-in. */
export const lifted = () => feedStrength(localStorage, ctx.today());

/** The scale from the last finished weeks, the strength from RUNG or the check-in, the waist from the last two check-ins. */
export function scenarioNow(): Reading {
  const s = ctx.get();
  // the weeks before a change of direction describe the old one; a plan only moved to the new engine kept its direction
  const from = !s.plan || s.plan.startDate === s.rebuilt ? '' : mondayOf(addDays(s.plan.startDate, 6));
  const rate = weeklyChange(finishedWeeks(s.weights, ctx.today()).filter((w) => w.start >= from));
  const list = Object.entries(s.checkins).sort(([a], [b]) => a.localeCompare(b)).map(([, c]) => c);
  const now = list.at(-1), before = list.at(-2);
  const by = lifted(), strength = by == null ? strengthOf(now?.strength, before?.strength) : strengthBy(by);
  const waist = now?.waist != null && before?.waist != null ? now.waist - before.waist : null;
  return { rate, strength, lifted: by, waist, scenario: scenario(rate, strength, waist) };
}

const SAID: Record<Strength, string> = { up: 'crește', flat: 'se ține', down: 'scade' };

export function scenarioCard(): string {
  const r = scenarioNow();
  const line = (label: string, value: string) => `<div class="line"><span>${label}</span><b>${value}</b></div>`;
  const missing = [r.rate == null ? 'două săptămâni încheiate pe planul de acum, cu cântăriri' : '', r.strength == null ? (trainingApp(localStorage) === 'RUNG' ? 'câteva săptămâni de antrenamente în RUNG, sau forța notată la check-in' : 'forța notată la check-in') : ''].filter(Boolean).join(' și ');
  return `<section class="card"><h2>${r.scenario ? esc(r.scenario.title) : 'Ce se schimbă la tine'}</h2>
    ${r.scenario ? `<p>${esc(r.scenario.text)}</p>` : `<p class="hint">${missing ? `Apare după ${missing}.` : 'Semnele nu se potrivesc încă pe unul din cele cinci scenarii: mai așteaptă o săptămână.'}</p>`}
    ${line('Greutatea', r.rate == null ? 'încă nu' : `${signed(r.rate, 2)}% pe săptămână`)}${line('Forța', r.strength ? `${SAID[r.strength]}${r.lifted == null ? '' : `, ${signed(r.lifted, 1)}%`}` : 'încă nu')}${line('Talia', r.waist == null ? 'încă nu' : `${signed(r.waist, 1)} cm`)}
    <p class="hint">${r.lifted == null ? '' : 'Forța vine din RUNG: exercițiile mari, ultimele patru săptămâni față de cele patru dinainte. '}Cântarul singur nu spune ce ai câștigat sau pierdut. Un centimetru în plus la talie e aproape sigur grăsime.</p></section>`;
}

/** The total comes from the user's own food and scale when there is enough of both; until then, from the formula. */
export function burnCard(): string {
  const s = ctx.get();
  if (!s.plan || !s.profile) return '';
  const d = dataSeen();
  const total = d.maintenance ?? s.plan.maintenance;
  const b = burnSplit(total, bmrMifflin({ ...s.profile, weightKg: latestKg() }), s.plan.macros);
  const parts: [string, string, number][] = [['bmr', 'Metabolismul bazal', b.bmr], ['move', 'Mișcare și sport', b.move], ['tef', 'Digestia', b.tef]];
  const wait = d.maintenance ? '' : d.odd != null ? `<p class="hint">Deocamdată din formulă. Din ce ai notat ar ieși ${n0(d.odd)} kcal pe zi, ceea ce nu se poate: în jurnal lipsesc mese sau sunt cantități greșite. Cu zilele notate întregi, cifra ta reală apare singură.</p>` : `<p class="hint">Deocamdată din formulă. Cifra ta reală apare după ${DATA_WEEKS} săptămâni cu cântăriri (ai ${Math.min(d.weeks, DATA_WEEKS)}) și ${DATA_DAYS} zile cu mâncarea notată (ai ${Math.min(d.days, DATA_DAYS)}).</p>`;
  return `<section class="card"><h2>${d.maintenance ? 'Consumul tău real' : 'Consumul tău'}</h2><p class="big"><b data-count="burn" data-to="${Math.round(total)}">${n0(total)}</b>kcal pe zi</p>
    <div class="split chart-box" role="img" aria-label="${parts.map(([, l, v]) => `${l}: ${n0(v)} kcal`).join(', ')}">${parts.map(([k, , v]) => `<i style="flex-grow:${v.toFixed(0)}"><u class="${k}" data-bar="burn-${k}" data-to="1"></u></i>`).join('')}</div>
    ${parts.map(([k, l, v]) => `<div class="line"><span><i class="sw ${k}" aria-hidden="true"></i>${l}</span><b>${nb(n0(v), 'kcal')}</b><em>${Math.round((v / total) * 100)}%</em></div>`).join('')}
    ${wait}<p class="hint">Totalul e ce contează; împărțirea e o estimare. Mișcarea de zi cu zi e partea pe care o poți crește cel mai ușor.</p></section>`;
}

export function absCard(): string {
  const s = ctx.get();
  if (!s.plan || !s.profile) return '';
  const kg = latestKg();
  const bf = s.plan.origin ? estimateBf(s.plan.origin, kg) : s.profile.bf;
  const at = ABS[s.profile.sex];
  const row = (label: string, target: number) => {
    const w = weightAtBf(kg, bf, target);
    return dish(label, `la cam ${target}% grăsime${w == null ? '' : kg - w < 0.5 ? ', mai ai sub un kilogram' : `, cu ${nb(n0(kg - w), 'kg')} mai puțin`}`, w == null ? 'acum' : `cam ${n0(w)} kg`);
  };
  return `<section class="card"><h2>Când se vede abdomenul</h2><p class="big"><b>${n1(bf)}</b>% grăsime acum, estimat</p><div class="recs">${row('Se ghicește', at.hint)}${row('Se vede clar', at.clear)}</div>
    <p class="hint">Abdomenul îl crești în sală și îl descoperi din deficit; exercițiile de abdomen nu ard grăsimea de pe burtă. Estimare din grăsimea de la start, cu un sfert din ce slăbești socotit masă slabă.</p><div class="list">${bodyFatRow(s.profile.sex, 'Refă estimarea după cum arăți')}</div></section>`;
}
