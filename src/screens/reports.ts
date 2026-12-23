/* Three readings for Rapoarte (2026-12-23, The Muscle Ladder): which of the five scenarios of Table 3.4 the user is
   in, where a day's calories go (ch. 14, fig. 14.1) and the weight at which the abs show (ch. 5). The rules are in
   logic/scenario.ts and logic/bodynumbers.ts. */
import { ctx, esc, n0, n1, nb } from '../app.ts';
import { estimateBf } from '../logic/auto.ts';
import { ABS, burnSplit, weightAtBf } from '../logic/bodynumbers.ts';
import { bmrMifflin } from '../logic/calc.ts';
import { addDays, finishedWeeks, mondayOf } from '../logic/review.ts';
import { scenario, strengthOf, weeklyChange, type Scenario, type Strength } from '../logic/scenario.ts';
import { latestKg } from './state.ts';
import { DATA_DAYS, DATA_WEEKS, dataSeen } from './weekly.ts';

export interface Reading { rate: number | null; strength: Strength | null; waist: number | null; scenario: Scenario | null }

/** The scale from the last finished weeks, the strength and the waist from the last two check-ins. */
export function scenarioNow(): Reading {
  const s = ctx.get();
  // the weeks before a change of direction describe the old one; a plan only moved to the new engine kept its direction
  const from = !s.plan || s.plan.startDate === s.rebuilt ? '' : mondayOf(addDays(s.plan.startDate, 6));
  const rate = weeklyChange(finishedWeeks(s.weights, ctx.today()).filter((w) => w.start >= from));
  const list = Object.entries(s.checkins).sort(([a], [b]) => a.localeCompare(b)).map(([, c]) => c);
  const now = list.at(-1), before = list.at(-2);
  const strength = strengthOf(now?.strength, before?.strength);
  const waist = now?.waist != null && before?.waist != null ? now.waist - before.waist : null;
  return { rate, strength, waist, scenario: scenario(rate, strength, waist) };
}

const SAID: Record<Strength, string> = { up: 'crește', flat: 'se ține', down: 'scade' };
const signed = (v: number, digits: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('ro-RO', { maximumFractionDigits: digits })}`;

export function scenarioCard(): string {
  const r = scenarioNow();
  const line = (label: string, value: string) => `<div class="line"><span>${label}</span><b>${value}</b></div>`;
  const missing = [r.rate == null ? 'două săptămâni încheiate pe planul de acum, cu cântăriri' : '', r.strength == null ? 'forța notată la check-in' : ''].filter(Boolean).join(' și ');
  return `<section class="card scn${r.scenario ? (r.scenario.good ? ' good' : ' bad') : ''}"><h2>${r.scenario ? esc(r.scenario.title) : 'Ce se schimbă la tine'}</h2>
    ${r.scenario ? `<p>${esc(r.scenario.text)}</p>` : `<p class="hint">${missing ? `Apare după ${missing}.` : 'Semnele nu se potrivesc încă pe unul din cele cinci scenarii: mai așteaptă o săptămână.'}</p>`}
    ${line('Greutatea', r.rate == null ? '–' : `${signed(r.rate, 2)}% pe săptămână`)}${line('Forța', r.strength ? SAID[r.strength] : '–')}${line('Talia', r.waist == null ? '–' : `${signed(r.waist, 1)} cm`)}
    <p class="hint">Cântarul singur nu spune ce ai câștigat sau pierdut. Un centimetru în plus la talie e aproape sigur grăsime.</p></section>`;
}

/** The total comes from the user's own food and scale when there is enough of both; until then, from the formula. */
export function burnCard(): string {
  const s = ctx.get();
  if (!s.plan || !s.profile) return '';
  const d = dataSeen();
  const total = d.maintenance ?? s.plan.maintenance;
  const b = burnSplit(total, bmrMifflin({ ...s.profile, weightKg: latestKg() }), s.plan.macros);
  const parts: [string, string, number][] = [['bmr', 'Metabolismul bazal', b.bmr], ['move', 'Mișcarea, cu antrenamente', b.move], ['tef', 'Digestia', b.tef]];
  const wait = d.maintenance ? '' : `<p class="hint">Deocamdată din formulă. Cifra ta reală apare după ${DATA_WEEKS} săptămâni cu cântăriri (ai ${Math.min(d.weeks, DATA_WEEKS)}) și ${DATA_DAYS} zile cu mâncarea notată (ai ${Math.min(d.days, DATA_DAYS)}).</p>`;
  return `<section class="card burn"><h2>${d.maintenance ? 'Consumul tău real' : 'Consumul tău'}</h2><p class="big"><b>${n0(total)}</b> kcal pe zi</p>
    <div class="burn-bar" role="img" aria-label="${parts.map(([, l, v]) => `${l}: ${n0(v)} kcal`).join(', ')}">${parts.map(([k, , v]) => `<i class="${k}" style="--w:${((v / total) * 100).toFixed(1)}%"></i>`).join('')}</div>
    ${parts.map(([k, l, v]) => `<div class="line"><span><i class="burn-dot ${k}" aria-hidden="true"></i>${l}</span><b>${nb(n0(v), 'kcal')}</b><em>${Math.round((v / total) * 100)}%</em></div>`).join('')}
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
    return `<div class="line"><span>${label}, la ~${target}% grăsime</span><b>${w == null ? 'acum' : `~${n0(w)} kg`}</b>${w == null ? '' : `<em>−${n0(kg - w)} kg</em>`}</div>`;
  };
  return `<section class="card"><h2>Când se vede abdomenul</h2><div class="line"><span>Acum, estimat</span><b>${n1(bf)}%</b></div>${row('Se ghicește', at.hint)}${row('Se vede clar', at.clear)}
    <p class="hint">Abdomenul îl crești în sală și îl descoperi din deficit; exercițiile de abdomen nu ard grăsimea de pe burtă. Estimare din grăsimea de la start, cu un sfert din ce slăbești socotit masă slabă.</p></section>`;
}
