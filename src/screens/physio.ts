/* The fuel physiology on screen (2026-12-09): the glycogen and fuel card on Azi, the kidneys' hour and the
   intra-workout mix on Hidratare, the non-protein checklist on Suplimente. Protein is not shown or touched here. */
import { ctx, esc, n0, nb, nowMinutes, nowTime, parseNum } from '../app.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals, totals, type Entry } from '../logic/store.ts';
import { dayBase, onClock } from '../logic/shift.ts';
import {
  carbAdvice, DAY_KIND_LABEL, dayKind, FAT_RISK_G, gastric, intraMix, isAnaerobic, isImpact, KIDNEY_ML_H, kidneyHour,
  LIVER_CAP, liverAt, muscleReady, protocol, statusOf, STATUS_LABEL, sugarSplit, type MealIn, type Mix,
} from '../logic/physio.ts';
import { microTotals, MICROS, sweatRate } from '../logic/wellness.ts';
import { dayFuel, dayRating, latestKg, mealSlots, sessionsOn, timingFor } from './state.ts';

const hmin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min` : `${Math.max(1, Math.round(m))} min`);
const bar = (key: string, f: number, cls = '') => `<i class="px-trk ${cls}"><u data-bar="${key}" data-to="${Math.max(0, Math.min(1, f)).toFixed(3)}"></u></i>`;

/** The logged meals of a day on its clock: the slot's time, never later than now on today. */
function mealsOn(date: string): { meals: MealIn[]; base: number; times: string[] } {
  const s = ctx.get();
  const sl = mealSlots(date);
  const base = sl.times[0] ? dayBase(sl.times[0]) : 0;
  const now = date === ctx.today() ? onClock(nowTime(), base) : 1440;
  const meals = dayMeals(s, date).flatMap((list, i): MealIn[] => {
    if (!list.length) return [];
    const at = Math.min(onClock(sl.times[i] ?? sl.times.at(-1) ?? '12:00', base), now);
    const t = totals([list]);
    const withC = list.filter((e) => e.c > 0);
    const known = withC.filter((e) => e.m?.fru != null);
    // fructose: what the foods with data say; null when none of the carbohydrate foods has it
    const fru = !withC.length ? 0 : known.length ? known.reduce((a, e) => a + (e.m?.fru ?? 0), 0) : null;
    return [{ at, c: t.c, f: t.f, fiber: t.fiber, fru }];
  });
  return { meals, base, times: sl.times };
}

const gluOf = (meals: MealIn[]) => sugarSplit(meals).glu;
const clockTime = (min: number, base: number) => { const v = (((Math.round(min) + base) % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };

/** Glycogen & fuel status, on Azi for today. */
export function fuelStatusCard(d: string): string {
  if (d !== ctx.today()) return '';
  const s = ctx.get();
  const t = dayFuel(d);
  const tm = timingFor(d);
  const sess = sessionsOn(d);
  const kind = dayKind(sess);
  const { meals, base, times } = mealsOn(d);
  const now = onClock(nowTime(), base);
  const wake = times[0] ? onClock(times[0], base) - 60 : 360;
  const rating = dayRating(d).rating;
  const train = tm.hasSession ? { start: onClock(tm.start, base), min: tm.minutes, intensity: Math.min(1, rating.load / Math.max(1, tm.minutes)) } : null;
  const liver = liverAt(meals, now, wake, train);
  // yesterday's glucose-type carbohydrate against yesterday's target; null when nothing was logged
  const yd = addDays(d, -1);
  const ym = mealsOn(yd).meals;
  const yTarget = dayFuel(yd).c;
  const sl = mealSlots(d);
  const dueShare = sl.times.reduce((a, x, i) => a + (onClock(x, base) <= now ? sl.shares[i] ?? 0 : 0), 0);
  const used = train && now > train.start + train.min ? rating.load : 0;
  const muscle = muscleReady({ yesterday: ym.length && yTarget > 0 ? gluOf(ym) / yTarget : null, todayGlu: gluOf(meals), todayDue: t.c * dueShare, usedLoad: used });
  const g = gastric(meals, now, train && train.start > now ? train.start : null);
  const split = sugarSplit(meals);
  const adv = carbAdvice(kind, tm.intra.minutes);
  const eaten = totals(dayMeals(s, d));
  const fatLeft = Math.max(0, Math.round(t.f - eaten.f));
  const liverTone = liver < 40 ? 'low' : liver < 75 ? 'mid' : '';
  const muscleTone = muscle < 50 ? 'low' : muscle < 75 ? 'mid' : '';
  const win = (label: string, grams: number | null, text: string) => `<div class="px-w"><b>${label}${grams ? ` · ${nb(n0(grams), 'g')}` : ''}</b><p>${esc(text)}</p></div>`;
  return `<section class="card pxc" aria-label="Glicogen și combustibil">
    <div class="ch"><h2>Glicogen & combustibil</h2><span class="px-kind k-${kind}">${kind} · ${esc(DAY_KIND_LABEL[kind])}</span></div>
    <div class="px-row"><span>Ficat<small>tot corpul</small></span>${bar('px-liver', liver / LIVER_CAP, liverTone)}<b>${liver}<small> / ${LIVER_CAP} g</small></b></div>
    <div class="px-row"><span>Mușchi<small>pentru efort</small></span>${bar('px-muscle', muscle / 100, muscleTone)}<b>${muscle}<small> %</small></b></div>
    ${g.risk ? `<p class="px-alert">Risc de golire gastrică lentă: masa de la ${clockTime(g.risk.at, base)} are ${n0(g.risk.f)} g grăsimi, la ${hmin(g.risk.beforeMin)} înainte de antrenament. Poate da disconfort; data viitoare mută grăsimile mai departe de sesiune.</p>` : ''}
    ${g.busy ? `<p class="px-gi">Golire gastrică: masa de la ${clockTime(g.busy.at, base)} (${n0(g.busy.f)} g grăsimi) mai stă în stomac cam <b>${hmin(g.leftMin)}</b>.</p>` : ''}
    ${split.c > 0 ? `<p class="px-sug">Glucoză și amidon <b>${n0(split.glu)} g</b> · fructoză <b>${n0(split.fru)} g</b>${split.coverage < 0.95 ? ` <small>(fructoza e cunoscută pentru ${Math.round(split.coverage * 100)} % din carbohidrați)</small>` : ''}</p>` : ''}
    ${kind === 'REST' ? '' : `<div class="px-ws">${win('Înainte', tm.pre?.c ?? null, adv.pre)}${win('În timpul', tm.intra.total || null, adv.intra)}${win('După', tm.post?.c ?? null, adv.post)}</div>`}
    ${fatLeft > 0 ? `<p class="hint">Grăsimi rămase azi: ${nb(fatLeft, 'g')}. Sunt energie densă și susțin hormonii; pune-le în mesele mai departe de antrenament${tm.hasSession ? ` (peste ${FAT_RISK_G} g într-o masă cu mai puțin de 3 ore înainte încetinesc stomacul)` : ''}.</p>` : ''}
    <p class="hint">Estimări din ce ai notat și din planul zilei, nu măsurători. Ficatul pornește dimineața pe la jumătate și se golește în efortul lung; mușchii se reumplu din carbohidrații de ieri și de azi.</p>
  </section>`;
}

/** Plain water in the last hour, against what the kidneys clear. */
export function kidneyCard(): string {
  const k = kidneyHour(ctx.get().drinks[ctx.today()] ?? [], nowMinutes());
  const text = k.level === 'over'
    ? 'Risc de diluție a sângelui (hiponatremie): ai depășit cât pot elimina rinichii într-o oră. Oprește apa simplă o vreme; dacă mai bei, alege o băutură cu sodiu.'
    : k.level === 'near' ? 'Aproape de limita de un litru pe oră. Rărește paharele sau trece pe o băutură cu electroliți.' : 'Rinichii elimină cel mult cam un litru de apă pe oră. Băuturile cu sodiu și glucoză nu intră aici.';
  return `<section class="card pxk ${k.level}"><div class="ch"><h2>Apă simplă, ultima oră</h2><b class="px-kv">${n0(k.ml)}<small> / ${n0(KIDNEY_ML_H)} ml</small></b></div>
    ${bar('px-kid', k.ml / KIDNEY_ML_H, k.level === 'over' ? 'low' : k.level === 'near' ? 'mid' : '')}
    <p class="${k.level === 'ok' ? 'hint' : 'px-alert'}">${esc(text)}</p>
    <button class="ghost wide" data-px="iso">Notează o băutură cu electroliți</button></section>`;
}

const MIX_MIN = [45, 60, 90, 120, 150, 180];

/** The intra-workout drink for a chosen duration and temperature. */
export function mixCard(): string {
  const s = ctx.get();
  const today = ctx.today();
  const planned = sessionsOn(today).reduce((a, x) => a + x.min, 0);
  const minutes = s.physio.mixMin || (planned ? MIX_MIN.reduce((b, m) => (Math.abs(m - planned) < Math.abs(b - planned) ? m : b), 60) : 60);
  const rates = s.sweat.map(sweatRate).filter((r): r is number => r != null);
  const sweat = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
  const m: Mix = intraMix({ minutes, tempC: s.physio.tempC, sweatLh: sweat, kg: latestKg() });
  return `<section class="card pxm"><div class="ch"><h2>Intra-Workout Mix</h2><span class="hint">${sweat != null ? `rata ta: ${String(Math.round(sweat * 10) / 10).replace('.', ',')} L/h` : 'fără test de transpirație'}</span></div>
    <div class="seg small">${MIX_MIN.map((x) => `<button data-px="mixmin" data-v="${x}" class="${x === minutes ? 'on' : ''}" aria-pressed="${x === minutes}">${x}′</button>`).join('')}</div>
    <label class="field">Temperatura, °C<input id="pxtemp" type="text" inputmode="decimal" value="${s.physio.tempC}"></label>
    <div class="px-mix"><div><b>${n0(m.water)}</b><span>ml apă</span></div><div><b>${n0(m.na)}</b><span>mg sodiu</span></div><div><b>${n0(m.glu)}</b><span>g glucoză</span></div></div>
    <div class="line"><span>Pe oră</span><b>${n0(m.mlH)} ml · ${m.naL} mg sodiu/L · ${m.gluH} g glucoză</b></div>
    <div class="line"><span>Sare de bucătărie</span><b>≈ ${String(m.salt).replace('.', ',')} g în toată băutura</b></div>
    <p class="hint">${esc(m.note)} Apa, sodiul și glucoza intră împreună prin aceiași transportori din intestin, așa că se absorb mai repede decât apa simplă și țin volumul de sânge, fără ca pulsul să urce fals din deshidratare.</p></section>`;
}

/** Logs a drink with electrolytes: it does not count toward the kidneys' hour of plain water. */
function openIso() {
  const s = ctx.get();
  ctx.open(`<h2>Băutură cu electroliți</h2><p class="hint">Apă cu sodiu și, dacă are, glucoză. Se adună la hidratarea zilei.</p>
    <form id="pxiso"><div class="grid2"><label class="field">Apă, ml<input name="ml" type="text" inputmode="numeric" value="500" required></label>
    <label class="field">Sodiu, mg<input name="na" type="text" inputmode="numeric" value="300"></label>
    <label class="field">Glucoză, g<input name="glu" type="text" inputmode="numeric" value="0"></label>
    <label class="field">Temperatura, °C<input name="temp" type="text" inputmode="decimal" value="${s.physio.tempC}"></label></div>
    <button class="primary wide">Notează</button></form>`, 'Băutură cu electroliți');
  document.querySelector<HTMLFormElement>('#pxiso')!.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target as HTMLFormElement);
    const ml = Math.round(parseNum(f.get('ml')));
    if (!(ml > 0)) { ctx.toast('Scrie câți ml.'); return; }
    const na = Math.max(0, Math.round(parseNum(f.get('na')) || 0)), glu = Math.max(0, parseNum(f.get('glu')) || 0);
    const temp = parseNum(f.get('temp'));
    const item = { id: crypto.randomUUID(), time: nowTime(), ml, kind: 'Electroliți', na, glu, iso: na > 0 || glu > 0, ...(Number.isFinite(temp) ? { temp } : {}) };
    (s.drinks[ctx.today()] ??= []).push(item);
    ctx.commit(); ctx.close(); ctx.render();
    ctx.toast(`${ml} ml cu ${na} mg sodiu${glu ? ` și ${glu} g glucoză` : ''} notați.`);
  });
}

/** EPA + DHA in today's food, in mg (the database keeps grams). */
const foodEpaDha = (entries: Entry[]) => Math.round(entries.reduce((a, e) => a + ((e.m?.epa ?? 0) + (e.m?.dha ?? 0)) * 1000, 0));

/** The non-protein checklist at the top of Suplimente. */
export function protoHtml(): string {
  const s = ctx.get();
  const today = ctx.today();
  const sess = sessionsOn(today);
  const kind = dayKind(sess);
  const entries = dayMeals(s, today).flat();
  const checks = s.physio.checks[today] ?? [];
  const tm = timingFor(today);
  const micro = microTotals(entries);
  const ref = (key: 'ca' | 'p') => MICROS.find((x) => x.key === key)!.ref(s.profile!.sex, s.profile!.age);
  const rates = s.sweat.map(sweatRate).filter((r): r is number => r != null);
  const minutes = sess.reduce((a, x) => a + x.min, 0);
  const mix = minutes ? intraMix({ minutes, tempC: s.physio.tempC, sweatLh: rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null, kg: latestKg() }) : null;
  const fromFood = foodEpaDha(entries);
  const status = statusOf(s.plan!.phase);
  const items = protocol({
    status, kind, impact: isImpact(sess), anaerobic: isAnaerobic(sess), intraMin: tm.intra.minutes, kg: latestKg(),
    epaDhaMg: fromFood + (checks.includes('omega3') ? s.physio.epaDhaMg : 0),
    ca: micro.total.ca ?? null, p: micro.total.p ?? null, caRef: ref('ca'), pRef: ref('p'), mix, bicarbOn: s.physio.bicarb,
  });
  const row = (x: (typeof items)[number]) => `<details class="card pxp ${x.priority}${checks.includes(x.id) ? ' done' : ''}"><summary>
      <label class="check"><input type="checkbox" data-pxchk="${x.id}" ${checks.includes(x.id) ? 'checked' : ''} aria-label="Bifat: ${esc(x.title)}"></label>
      <span class="pxp-t"><b>${esc(x.title)}</b>${x.badge ? `<em class="px-badge">${esc(x.badge)}</em>` : ''}<small>${esc(x.target)}${x.now ? ` · azi ${esc(x.now)}` : ''}</small></span>
      <i class="pxp-st ${x.ok ? 'ok' : ''}" aria-hidden="true"></i></summary>
      <p><b>Cum:</b> ${esc(x.how)}</p><p><b>De ce:</b> ${esc(x.why)}</p>
      ${x.id === 'omega3' ? `<label class="field">EPA + DHA în produsul tău, mg pe zi<input id="pxepa" type="text" inputmode="numeric" value="${s.physio.epaDhaMg || ''}" placeholder="de pe etichetă"></label><p class="hint">Din mâncare azi: ${n0(fromFood)} mg. Bifa adaugă doza produsului.</p>` : ''}
      ${x.id === 'bicarb' ? `<label class="check"><input type="checkbox" id="pxbic" ${s.physio.bicarb ? 'checked' : ''}><span>Vreau să-l încerc în zilele peste VT2</span></label>` : ''}
    </details>`;
  return `<div class="pxh"><span class="px-kind k-${kind}">${kind} · ${esc(DAY_KIND_LABEL[kind])}</span><span class="px-st">${esc(STATUS_LABEL[status])}</span></div>
    ${items.map(row).join('')}
    <p class="hint">Fără pudre proteice, BCAA, EAA sau colagen: proteina rămâne cum e în planul tău. Informații educaționale, nu sfaturi medicale.</p>`;
}

/** After any plain drink: a toast when the last hour passed the kidneys' litre. */
export function kidneyToast(): string {
  const k = kidneyHour(ctx.get().drinks[ctx.today()] ?? [], nowMinutes());
  return k.level === 'over' ? ` Atenție: ${n0(k.ml)} ml de apă simplă în ultima oră, peste cât elimină rinichii (risc de hiponatremie).` : k.level === 'near' ? ` Aproape de 1 L de apă simplă într-o oră.` : '';
}

export function physioAction(el: HTMLElement): boolean {
  const a = el.dataset['px'];
  if (!a) return false;
  const s = ctx.get();
  if (a === 'iso') { openIso(); return true; }
  if (a === 'mixmin') { s.physio.mixMin = Number(el.dataset['v']) || 60; ctx.commit(); ctx.render(); return true; }
  return false;
}

export function physioBind() {
  const s = ctx.get();
  const on = (sel: string, fn: (i: HTMLInputElement) => void) => document.querySelector<HTMLInputElement>(sel)?.addEventListener('change', (ev) => fn(ev.target as HTMLInputElement));
  on('#pxtemp', (i) => { const v = parseNum(i.value); if (Number.isFinite(v)) { s.physio.tempC = Math.max(-10, Math.min(45, v)); ctx.commit(); ctx.render(); } });
  on('#pxepa', (i) => { s.physio.epaDhaMg = Math.max(0, Math.round(parseNum(i.value) || 0)); ctx.commit(); ctx.render(); });
  on('#pxbic', (i) => { s.physio.bicarb = i.checked; ctx.commit(); ctx.render(); });
  document.querySelectorAll<HTMLInputElement>('[data-pxchk]').forEach((i) => {
    i.addEventListener('click', (ev) => ev.stopPropagation());
    i.addEventListener('change', () => {
      const t = ctx.today(); const id = i.dataset['pxchk']!; const list = s.physio.checks[t] ?? [];
      s.physio.checks[t] = i.checked ? [...new Set([...list, id])] : list.filter((x) => x !== id);
      ctx.commit(); ctx.render();
    });
  });
}

