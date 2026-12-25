/* Fasting: a daily rhythm (12:12, 14:10, 16:8), an eight-week guided one, and the 24-hour fast once or twice a week.
   The rules and the clock are in logic/fasting.ts. */
import { ctx, de, esc, hm, nowMinutes } from '../app.ts';
import { back, listRow, sect, shortDate } from './parts.ts';
import { ic } from './icons.ts';
import { dial, miniDial, moveDot } from './clock24.ts';
import { weekday } from '../logic/calc.ts';
import { addDays } from '../logic/review.ts';
import {
  activate, adherence, advice, assessmentDue, currentRatio, dayInPhase, daysLeft, decide, f24Status, FIXED, fastHours, freshF24, pause, PHASES, phaseLength, toggleF24Day,
  PROGRAM_DAYS, programPct, resume, status, windowFor, type Decision, type Fixed, type Ratings,
} from '../logic/fasting.ts';
import { mealSlots, timingFor, trainingTime, windowNow, windowOn } from './state.ts';

const DAYS = ['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'];
const DAY_NAMES = ['luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă', 'duminică'];

const f24Now = () => { const f = ctx.get().fast.f24; return f ? f24Status(f, weekday(ctx.today()), nowMinutes()) : null; };
/** The phases keep their names in the saved program; on screen they are Romanian. */
const PHASE_NAME: Record<string, string> = { FOUNDATION: 'Fundație', ADAPTATION: 'Adaptare', CONSISTENCY: 'Consecvență' };
const phaseName = (name: string) => PHASE_NAME[name] ?? name;
const DECISIONS: Decision[] = ['advance', 'repeat', 'extend', 'back', 'stop', 'skip', 'stay'];
const toMin = (t: string) => { const [h = 0, m = 0] = t.split(':').map(Number); return h * 60 + m; };
const QUESTIONS: [keyof Ratings, string][] = [['energy', 'Energie'], ['hunger', 'Foame (10 = deloc)'], ['sleep', 'Somn'], ['training', 'Antrenamente'], ['wellbeing', 'Stare generală'], ['nutrition', 'Calorii și proteine atinse']];

export function fastChip(date: string): string {
  const s = ctx.get();
  const long = date === ctx.today() ? f24Now() : null;
  if (long?.fasting) return `<p class="chip-fast">Post de 24 h, mai sunt ${hm(long.minutesLeft)}. Rupi postul la ${esc(s.fast.f24?.breakAt ?? '')}.</p>`;
  if (date !== ctx.today() && s.fast.f24?.days.includes(weekday(date)) && date >= s.fast.f24.since) return `<p class="chip-fast">Zi de post de 24 h, mănânci de la ${esc(s.fast.f24.breakAt)}</p>`;
  const w = windowOn(date);
  const a = s.fast.active, since = a?.type === 'fixed' ? a.since : s.fast.prog?.startedAt ?? '';
  if (!w || date < since) return '';
  if (date !== ctx.today()) return `<p class="chip-fast">Fereastră ${w.start}–${w.end}</p>`;
  const st = windowNow(w);
  return `<p class="chip-fast">${st.eating ? `Fereastră deschisă, încă ${hm(st.minutesLeft)}` : `Post ${w.ratio}, mai sunt ${hm(st.minutesLeft)}`}</p>`;
}

function science() {
  return `<details class="card"><summary><b>Ce știm și ce nu știm</b></summary>
    <p>12:12, 14:10 și 16:8 au fost studiate fiecare separat. Postul de 24 h o dată sau de două ori pe săptămână e la fel de eficient pentru slăbit ca o restricție zilnică cu aceleași calorii, nu mai mult. Progresia de 8 săptămâni e o strategie practică de aderență, nu un tratament metabolic dovedit superior.</p>
    <p>Un post mai lung nu e automat mai bun. Prioritare rămân caloriile, proteina, hidratarea și recuperarea. Cel mai bun program e cel pe care îl poți ține fără să-ți afecteze starea sau performanța.</p>
    <p class="hint">Studiile (Liu 2022, NEJM; meta-analiza BMJ 2025, 99 de studii): postul nu e nici mai bun, nici mai rău decât dieta obișnuită la aceleași calorii. E util doar dacă te ajută să ții planul; notează în continuare ce mănânci, iar proteina zilei trebuie să rămână întreagă.</p></details>
    <p class="hint">În sarcină, la tulburări alimentare, diabet sau tratamente, discută cu medicul înainte.</p>`;
}

/** Training has to fit the window, and so does the meal after it. */
function trainingClash() {
  const today = ctx.today();
  const w = windowOn(today);
  if (!w) return '';
  const sl = mealSlots(today);
  if (sl.demand === 'rest' || sl.demand === 'low') return '';
  const start = trainingTime(today);
  const open = status(w, toMin(start)).eating;
  if (open && !sl.outside) return '';
  const t = timingFor(today);
  return `<p class="warn">${open ? `Antrenamentul de azi se termină la ${t.end}, iar fereastra se închide la ${esc(w.end)}, așa că masa de după pică în afara ei.` : `Antrenamentul de azi, de la ${esc(start)}, cade în afara ferestrei.`} Mută fereastra pe această zi: mâncarea de care ai nevoie e mai importantă decât timerul.</p>`;
}

function windowCard() {
  const s = ctx.get();
  const w = windowOn(ctx.today()), moved = !!w && w.start !== windowFor(s.fast, weekday(ctx.today()))?.start;
  const other = Object.keys(s.fast.dayStart).length;
  const now = nowMinutes();
  const st = w ? windowNow(w) : null;
  return `<section class="card">
    ${w && st ? `${dial({ from: toMin(w.start), len: w.eatMin, now, name: `Mănânci între ${w.start} și ${w.end}` }, `<b id="fast-left">${hm(st.minutesLeft)}</b><small>${st.eating ? 'până se închide fereastra' : 'până la prima masă'}</small>`)}
    <p class="dial-t">Azi mănânci între <b>${w.start}</b> și <b>${w.end}</b></p>${moved ? '<p class="hint">Cu tura de azi încă dormi la ora aleasă, așa că fereastra se deschide la jumătate de oră după trezire.</p>' : ''}` : ''}
    ${trainingClash()}
    <label class="field">Prima masă a zilei<input id="eat-start" type="time" value="${s.fast.eatStart}"></label>
    <details class="sub"><summary><span><b>Altă oră în unele zile</b><small>${other ? `${other} ${other === 1 ? 'zi schimbată' : 'zile schimbate'}` : 'Pentru zilele cu antrenament'}</small></span></summary>
      <div class="dayset">${DAYS.map((d, i) => `<label class="field"><span class="cap">${DAY_NAMES[i] ?? d}</span><input type="time" data-daystart="${i}" value="${s.fast.dayStart[i] ?? ''}"></label>`).join('')}</div>
      <p class="hint">Lasă gol unde rămâne ora de mai sus.</p></details>
  </section>`;
}

/** Two weeks ending today, a filled day for each one kept. */
function twoWeeks(log: Record<string, boolean>, today: string) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const n = days.filter((d) => log[d]).length;
  return `<div class="cal two" role="img" aria-label="${n} ${n === 1 ? 'zi respectată' : 'zile respectate'} din ultimele 14">${[0, 7].map((k) => `<div style="--k:${k / 7}">${days.slice(k, k + 7).map((d) => `<i class="${log[d] === true ? 'on' : log[d] === false ? 'miss' : ''}${d === today ? ' now' : ''}">${Number(d.slice(8))}</i>`).join('')}</div>`).join('')}</div>`;
}

const yesNo = (attr: string, v: boolean | undefined, yes: string, no: string) => `<div class="seg"><button data-fast="${attr}" data-v="1" class="${v === true ? 'on' : ''}" aria-pressed="${v === true}">${yes}</button><button data-fast="${attr}" data-v="0" class="${v === false ? 'on' : ''}" aria-pressed="${v === false}">${no}</button></div>`;

function adherenceCard() {
  const s = ctx.get();
  const today = ctx.today();
  const a = adherence(s.fast, today, 14);
  return `<section class="card"><h2>Ai respectat azi fereastra?</h2>${yesNo('log', s.fast.log[today], 'Da', 'Nu')}
    ${twoWeeks(s.fast.log, today)}
    <p class="hint">${a.known ? `În ultimele 14 zile ai respectat ${a.kept} din ${a.known} notate.` : 'Zilele respectate se umplu aici.'}</p></section>`;
}

/** The date of the next fast day for each chosen weekday, with how hard training is that day. */
function f24Days() {
  const s = ctx.get();
  const today = ctx.today();
  const f = s.fast.f24;
  if (!f) return [];
  return f.days.map((d) => {
    const date = addDays(today, (d - weekday(today) + 7) % 7);
    return { d, date, demand: mealSlots(date).demand };
  });
}

function f24Card() {
  const s = ctx.get();
  const f = s.fast.f24;
  if (!f) {
    return `<section class="card"><h2>Post de 24 h</h2><p>De la cină la cină, o dată sau de două ori pe săptămână. În celelalte zile mănânci normal. Merge și împreună cu un ritm zilnic.</p>
      <button class="ghost wide" data-fast="f24on">Programează postul de 24 h</button></section>`;
  }
  const st = f24Now();
  const today = ctx.today();
  const now = nowMinutes();
  const hard = f24Days().filter((x) => x.demand === 'high' || x.demand === 'moderate');
  const kept = Object.values(f.log).filter(Boolean).length;
  return `<section class="card"><h2>Post de 24 h</h2>
    ${st?.fasting ? `${dial({ from: toMin(f.breakAt), len: st.done, now, name: `Ai făcut ${hm(st.done)} din 24 de ore` }, `<b id="f24-left">${hm(st.minutesLeft)}</b><small>până la cina de la ${esc(f.breakAt)}</small>`)}
      <p class="dial-t">Ai făcut <b>${hm(st.done)}</b> din 24 h</p>`
      : st ? `<p class="big mid"><b id="f24-left">${hm(st.minutesToStart)}</b>până începe</p><p class="hint">După cina de la ${esc(f.breakAt)}, până a doua zi la aceeași oră.</p>` : '<p class="hint">Alege ziua de post.</p>'}
    ${f.days.includes(weekday(today)) ? `<h3>Cum a mers azi?</h3>${yesNo('f24log', f.log[today], 'Am ținut postul', 'L-am întrerupt')}` : ''}
    <h3>Zilele de post</h3>
    <div class="wd">${DAYS.map((d, i) => `<button data-fast="f24day" data-v="${i}" class="${f.days.includes(i) ? 'on' : ''}" aria-pressed="${f.days.includes(i)}" aria-label="${DAY_NAMES[i] ?? d}">${d}</button>`).join('')}</div>
    <p class="hint">În ziua aleasă sari micul dejun și prânzul; postul începe în seara dinainte. Cel mult două zile, niciodată la rând.</p>
    ${hard.map((x) => `<p class="warn"><span class="cap">${DAY_NAMES[x.d] ?? ''}</span> ai antrenament ${x.demand === 'high' ? 'greu' : 'moderat'}. Un post de 24 h îți scade forța și recuperarea. Mută postul pe o zi de odihnă.</p>`).join('')}
    ${s.glp1.on ? '<p class="warn">Iei semaglutidă. Spune-i medicului că vrei să faci posturi de 24 h înainte să începi.</p>' : ''}
    <label class="field">Ora cinei care rupe postul<input id="f24-at" type="time" value="${esc(f.breakAt)}"></label>
    <details class="sub"><summary>Cum îl ții</summary><ul class="flags calm">
      <li>Apă din plin, cafea sau ceai fără zahăr. Pune un vârf de sare în apă dacă ai dureri de cap.</li>
      <li>Rupe postul cu o masă normală, bogată în proteine, nu cu una dublă. În ziua aceea mănânci mai puțin, nu recuperezi caloriile.</li>
      <li>Oprește postul dacă ai amețeli, palpitații sau slăbiciune. Nu e pentru sarcină, diabet tratat cu medicamente sau tulburări alimentare.</li>
      <li>În zilele de post, planul de mese arată mesele obișnuite: sari peste cele de dinainte de cină.</li></ul></details>
    <p class="hint">${kept ? `${kept} ${kept === 1 ? 'post ținut' : 'posturi ținute'} din ${shortDate(f.since)}.` : 'Niciun post notat încă.'}</p>
    <button class="ghost wide" data-fast="f24off">Oprește postul de 24 h</button></section>`;
}

const eatMin = (r: Fixed) => (24 - fastHours(r)) * 60;

/** The three phases as three clocks: the hours to eat grow shorter from one to the next. */
function phases(phase: number, eatStart: string) {
  return `<ol class="phases">${PHASES.map((p, i) => `<li class="${i < phase ? 'past' : i === phase ? 'now' : ''}"${i === phase ? ' aria-current="step"' : ''}><span>${miniDial(toMin(eatStart), eatMin(p.ratio))}<b>${p.ratio}</b></span><strong>${phaseName(p.name)}</strong><small>${i === 0 ? 'Zilele 1–7' : i === 1 ? 'Zilele 8–14' : 'Săpt. 3–8'}</small></li>`).join('')}</ol>`;
}

function progDash() {
  const s = ctx.get();
  const p = s.fast.prog, ph = p && PHASES[p.phase];
  if (!p || !ph) return '';
  const today = ctx.today();
  const next = PHASES[p.phase + 1];
  const due = assessmentDue(p, today);
  const last = p.assessments.at(-1);
  const pct = programPct(p, today), left = daysLeft(p, today);
  return `<section class="card"><p class="kick">Post progresiv, 8 săptămâni</p>
    <h2>Faza ${p.phase + 1}, ${phaseName(ph.name)}</h2>
    ${phases(p.phase, s.fast.eatStart)}
    <div class="way"><div class="track"><div data-bar="prog8" data-to="${(pct / 100).toFixed(3)}"></div></div><p><span><b>${Math.round((pct * PROGRAM_DAYS) / 100)}</b> din ${PROGRAM_DAYS} ${de(PROGRAM_DAYS)}zile</span><span>${Math.min(dayInPhase(p, today) - 1, phaseLength(p))} făcute în fază, ${left} rămase</span></p></div>
    <p>${esc(ph.focus)}</p>
    <p class="coach">${p.pausedSince ? 'Programul e pe pauză. Nu se aplică nicio fereastră.' : p.stay ? `Ai ales să rămâi pe ${ph.ratio}. E perfect în regulă, oricât de mult.` : next ? `Urmează, doar dacă alegi: ${phaseName(next.name)}, ${next.ratio}. ${next.focus}` : 'Aceasta e ultima fază.'}</p>
    ${due ? '' : `<button class="ghost wide" data-fast="assess">Cum merge? Evaluează faza</button>`}
    ${last ? `<p class="hint">Ultima evaluare: ${shortDate(last.date)}.</p>` : ''}
  </section>
  ${due ? assessment(p.phase) : ''}
  ${windowCard()}${adherenceCard()}
  <details class="card"><summary><b>Schimbă mersul programului</b></summary><div class="list">
    ${p.pausedSince ? listRow('data-fast="resume"', 'Reia programul', 'De unde l-ai lăsat') : listRow('data-fast="pause"', 'Pauză', 'Nicio fereastră până îl reiei')}
    ${listRow('data-fast="do" data-v="stay"', `Rămân pe ${ph.ratio}`, 'Fără trecere la faza următoare')}
    ${listRow('data-fast="do" data-v="extend"', 'Prelungește cu 7 zile')}
    ${listRow('data-fast="do" data-v="repeat"', 'Reia faza de la început')}
    ${next ? listRow('data-fast="do" data-v="skip"', 'Treci acum la faza următoare', `${phaseName(next.name)}, ${next.ratio}`) : ''}
    ${p.phase ? listRow('data-fast="do" data-v="back"', 'Înapoi la faza anterioară') : ''}
    ${listRow('data-fast="stop"', 'Oprește programul', 'Istoricul rămâne')}</div></details>`;
}

function assessment(phase: number) {
  const next = PHASES[phase + 1];
  return `<section class="card" id="assess"><h2>Cum te-ai simțit?</h2><p>Programul nu avansează singur. Răspunde pentru faza asta: 10 e cel mai bine.</p>
    <form id="af">${QUESTIONS.map(([k, l]) => `<label class="range"><span>${l}</span><input type="range" name="${k}" min="1" max="10" value="7"><output>7</output></label>`).join('')}
    <label class="check"><input type="checkbox" name="dizzy"><span>Am avut amețeli sau oboseală persistentă</span></label>
    <p id="adv" class="coach"></p>
    <div class="btns">${next ? `<button name="a" value="advance" class="primary">Avansez la ${next.ratio}</button>` : `<button name="a" value="stay" class="primary">Rămân pe ${PHASES[phase]?.ratio ?? ''}</button>`}<button name="a" value="repeat" class="ghost">Repet faza</button><button name="a" value="${phase ? 'back' : 'stop'}" class="ghost">${phase ? 'Faza anterioară' : 'Opresc programul'}</button></div></form></section>`;
}

/** The rhythms to choose from, each with its hours on a small clock. */
function chooser() {
  const s = ctx.get();
  const cur = s.fast.active, from = toMin(s.fast.eatStart);
  const row = (attr: string, on: boolean, art: string, name: string, sub: string) => `<button class="row rhythm" ${attr} aria-pressed="${on}">${art}<span><b>${name}</b><small>${sub}</small></span>${on ? `<i class="pickd">${ic('check')}</i>` : ''}</button>`;
  return `${sect(cur ? 'Schimbă ritmul' : 'Alege un ritm')}
  <div class="list">${FIXED.map((p) => row(`data-fast="fixed" data-v="${p}"`, cur?.type === 'fixed' && cur.protocol === p, miniDial(from, eatMin(p)), p, `${fastHours(p)} ore post, ${24 - fastHours(p)} ore de mâncat`)).join('')}
  ${row('data-fast="prog"', cur?.type === 'prog', miniDial(from, 0), 'Progresiv', '8 săptămâni ghidate, de la 12:12 spre 14:10 și, dacă te simți bine, 16:8')}</div>
  ${cur ? '<button class="ghost wide" data-fast="off">Oprește postul</button>' : ''}`;
}

const history = () => {
  const h = ctx.get().fast.history;
  return h.length ? `<details class="card"><summary><b>Istoric</b><small>${h.length}</small></summary>${[...h].reverse().slice(0, 8).map((x) => `<div class="line"><span>${shortDate(x.from)} – ${shortDate(x.to)}</span><b>${esc(x.label)}</b></div>`).join('')}</details>` : '';
};

let view: 'dash' | 'pick' = 'dash';

export function fastHtml() {
  const s = ctx.get();
  const onProg = s.fast.active?.type === 'prog' && view === 'dash';
  const daily = onProg ? `${progDash()}<button class="ghost wide" data-fast="pick">Alege alt ritm</button>` : `${s.fast.active ? windowCard() + adherenceCard() : ''}${chooser()}`;
  return `${back()}${daily}${f24Card()}${history()}${science()}`;
}

function switchTo(next: Parameters<typeof activate>[1]) {
  const s = ctx.get();
  const before = s.fast;
  s.fast = activate(s.fast, next, ctx.today());
  view = 'dash';
  ctx.commit(); ctx.render();
  if (before.active) ctx.toast('Programul s-a schimbat. Istoricul rămâne.', () => { s.fast = before; ctx.commit(); ctx.render(); });
}

export function fastAction(el: HTMLElement): boolean {
  const a = el.dataset['fast'];
  if (!a) return false;
  if (el instanceof HTMLButtonElement && el.form) return false;
  const s = ctx.get();
  const today = ctx.today();
  const v = el.dataset['v'] ?? '';
  const fixed = FIXED.find((p) => p === v), decision = DECISIONS.find((x) => x === v), prog = s.fast.prog;
  if (a === 'fixed' && fixed) switchTo({ type: 'fixed', protocol: fixed, since: today });
  if (a === 'prog') { if (s.fast.active?.type === 'prog') { view = 'dash'; ctx.render(); } else switchTo({ type: 'prog' }); }
  if (a === 'off' || a === 'stop') {
    const before = s.fast;
    s.fast = activate(s.fast, null, today);
    if (a === 'stop') s.fast.prog = null;
    view = 'dash';
    ctx.toast('Post oprit. Istoricul rămâne.', () => { s.fast = before; ctx.commit(); ctx.render(); });
  }
  if (a === 'pick') view = 'pick';
  if (a === 'f24on') s.fast.f24 = freshF24(today);
  if (a === 'f24off' && s.fast.f24) {
    const before = s.fast.f24;
    s.fast.f24 = null;
    ctx.toast('Postul de 24 h e oprit.', () => { s.fast.f24 = before; ctx.commit(); ctx.render(); });
  }
  if (a === 'f24day' && s.fast.f24) {
    const out = toggleF24Day(s.fast.f24.days, Number(v));
    if (out.error) { ctx.toast(out.error); return true; }
    s.fast.f24.days = out.days;
  }
  if (a === 'f24log' && s.fast.f24) s.fast.f24.log[today] = v === '1';
  if (a === 'log') s.fast.log[today] = v === '1';
  if (a === 'pause' && prog) s.fast.prog = pause(prog, today);
  if (a === 'resume' && prog) s.fast.prog = resume(prog, today);
  if (a === 'do' && prog && decision) s.fast.prog = decide(prog, decision, today);
  if (a === 'assess' && prog) {
    ctx.open(assessment(prog.phase), 'Evaluarea fazei');
    bindAssess();
    return true;
  }
  const ratio = currentRatio(s.fast);
  if (ratio) s.fast.ratioLog[today] = ratio;
  ctx.commit(); ctx.render();
  return true;
}

function bindAssess() {
  const form = document.querySelector<HTMLFormElement>('#af');
  if (!form) return;
  const read = () => {
    const d = new FormData(form);
    const n = (k: keyof Ratings) => Number(d.get(k));
    const r: Ratings = { energy: n('energy'), hunger: n('hunger'), sleep: n('sleep'), training: n('training'), wellbeing: n('wellbeing'), nutrition: n('nutrition') };
    return { r, dizzy: d.get('dizzy') === 'on' };
  };
  const paint = () => {
    const { r, dizzy } = read();
    const out = advice(r, dizzy, !PHASES[(ctx.get().fast.prog?.phase ?? 0) + 1]);
    const box = form.querySelector<HTMLElement>('#adv');
    if (box) box.textContent = out.text;
    box?.classList.toggle('warn', out.level === 'reduce');
  };
  form.addEventListener('input', paint);
  paint();
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const s = ctx.get();
    const { r, dizzy } = read();
    const pressed = ev.submitter instanceof HTMLButtonElement ? ev.submitter.value : '';
    const action = DECISIONS.find((x) => x === pressed), prog = s.fast.prog;
    if (!action || !prog) return;
    const today = ctx.today();
    if (action === 'stop') { s.fast = activate({ ...s.fast, prog: decide(prog, 'stop', today, r, dizzy) }, null, today); s.fast.prog = null; }
    else s.fast.prog = decide(prog, action, today, r, dizzy);
    ctx.close(); ctx.commit(); ctx.render();
  });
}

let ticker = 0;

export function fastBind() {
  bindAssess();
  const s = ctx.get();
  const breakAt = document.querySelector<HTMLInputElement>('#f24-at');
  breakAt?.addEventListener('change', () => { if (s.fast.f24) { s.fast.f24.breakAt = breakAt.value || '19:00'; ctx.commit(); ctx.render(); } });
  const start = document.querySelector<HTMLInputElement>('#eat-start');
  start?.addEventListener('change', () => { s.fast.eatStart = start.value || '10:00'; ctx.commit(); ctx.render(); });
  document.querySelectorAll<HTMLInputElement>('[data-daystart]').forEach((i) => i.addEventListener('change', () => {
    const k = Number(i.dataset['daystart']);
    if (i.value) s.fast.dayStart[k] = i.value; else delete s.fast.dayStart[k];
    ctx.commit(); ctx.render();
  }));
  clearInterval(ticker);
  if (document.querySelector('#fast-left') || document.querySelector('#f24-left')) {
    const phaseKey = () => { const w = windowOn(ctx.today()); return `${ctx.today()} ${w ? windowNow(w).eating : ''} ${f24Now()?.fasting ?? ''}`; };
    const was = phaseKey();
    // Text only, computed from the clock, so it stays right after the phone sleeps.
    ticker = window.setInterval(() => {
      if (!document.hidden) moveDot(nowMinutes());
      const el = document.querySelector('#fast-left');
      const w = windowOn(ctx.today());
      const long = document.querySelector('#f24-left');
      const st = f24Now();
      if (document.hidden) return;
      // the words around the clock change with it when the window opens or closes
      if (phaseKey() !== was) { ctx.render(); return; }
      if (el && w) el.textContent = hm(windowNow(w).minutesLeft);
      if (long && st) long.textContent = hm(st.fasting ? st.minutesLeft : st.minutesToStart);
    }, 30000);
  }
}
