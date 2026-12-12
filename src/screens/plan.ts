/* Plan (2026-12-12, Viada only): the active plan in short with the way into the engine, MyFitnessPal, the backup, the
   opening and the sources. The Norton setup form, phases, performance plan and manual steps are gone: the numbers
   come only from the Viada engine (screens/viada.ts). */
import { ctx, esc, n0, n1, nb } from '../app.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { hasDamagedSave, parseBackup } from '../logic/store.ts';
import { exportFiles, isMfp, mergeMfp, readMfp } from '../logic/mfp.ts';
import { activeRecord } from '../logic/viada/store.ts';
import { PHASE_LABEL } from '../logic/viada/energy.ts';
import { dayFuel } from './state.ts';
import { banner } from './parts.ts';

declare const __BUILD__: string;

const latestWeight = () => {
  const s = ctx.get();
  const last = Object.keys(s.weights).sort().at(-1);
  return last ? s.weights[last]! : s.profile?.weightKg ?? 0;
};

function openingMode() {
  try { return localStorage.getItem('beast-nutrition:opening') || 'daily'; } catch { return 'daily'; }
}

const daysSince = (d: string, today: string) => Math.round((Date.parse(today) - Date.parse(d)) / 864e5);

export function planHtml() {
  const s = ctx.get();
  const today = ctx.today();
  const m = s.plan!.macros;
  const rec = activeRecord(s.viada);
  const backup = s.backedUp ? `Ultimul backup: acum ${daysSince(s.backedUp, today)} zile.` : 'Niciun backup până acum.';
  const head = rec
    ? `<section class="card">
    <div class="stats"><div><b>${n0(m.kcal)}</b><span>kcal pe zi, media</span></div><div><b>${m.p}</b><span>g proteine</span></div><div><b>${m.c}</b><span>g carbo</span></div><div><b>${m.f}</b><span>g grăsimi</span></div></div>
    <div class="line"><span>Faza</span><b>${esc(PHASE_LABEL[rec.phase])}${rec.ratePct ? ` · ${rec.ratePct > 0 ? '+' : ''}${n1(rec.ratePct)}%/săpt.` : ''}</b></div>
    <div class="line"><span>Necesar estimat</span><b>${nb(n0(rec.tdee), 'kcal')}${rec.provisional ? ' (provizoriu)' : ''}</b></div>
    <div class="line"><span>Plan activat</span><b>${esc(new Date(`${rec.date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' }))}</b></div>
    <p class="hint">Caloriile se schimbă zi de zi după antrenament. Faza, ritmul și ajustările le decide Motorul Viada, din răspunsurile tale și din check-in-ul săptămânal.</p>
    <button class="primary wide" data-tab="viada">Deschide Motorul Viada</button></section>`
    : `<section class="card vact"><h2>Planul Viada nu e activ încă</h2><p>Țintele de acum sunt cele vechi (${nb(n0(m.kcal), 'kcal')} pe zi) și rămân doar până activezi planul Viada.</p><button class="primary wide" data-tab="viada">Completează chestionarul</button></section>`;
  return `${banner('settings', 'Plan', rec ? PHASE_LABEL[rec.phase] : 'Motorul Viada, de activat')}
  ${head}
  ${mfpHtml()}
  <section class="card"><h2>Datele tale</h2><p class="hint">Totul stă doar în acest browser, fără cont și fără server. ${backup}</p>
    ${hasDamagedSave() ? '<p class="warn">Un salvat deteriorat a fost pus deoparte. Încarcă un backup dacă lipsesc date.</p>' : ''}
    <div class="btns"><button class="${s.backedUp && daysSince(s.backedUp, today) < 14 ? 'ghost' : 'primary'}" data-export>Descarcă backup</button><label class="ghost file">Încarcă backup<input type="file" id="imp" accept="application/json"></label></div></section>
  <section class="card"><h2>Intro la pornire</h2><p class="hint">Zilnic înseamnă doar la prima deschidere din zi.</p><div class="seg small">${[['daily', 'Zilnic'], ['full', 'Mereu'], ['short', 'Scurt'], ['off', 'Oprit']].map(([v, l]) => `<button data-opening="${v}" class="${openingMode() === v ? 'on' : ''}">${l}</button>`).join('')}</div></section>
  <section class="card src"><h2>Surse</h2><p>Metoda: <i>The Ultimate Hybrid Athlete</i>, Alex Viada (2025). Fiecare cifră din Motorul Viada spune dacă vine direct din carte, e derivată din ea, vine din studii externe sau din datele tale. Aplicația nu este afiliată autorului.</p>
    <p>Alimente: USDA FoodData Central (domeniu public). Produse de marcă: USDA și Open Food Facts (ODbL). Meniul Splendid Chicken: declarația nutrițională SC Danadi SRL. Dabo Doner: declarațiile de pe dabodoner.ro. Brutăria Lidl: etichetele din magazin, preluate de eatntrack.ro.</p>
    <p>Nu înlocuiește un medic sau un dietetician.</p>
    <p>Versiunea ${esc(__BUILD__)}. Aplicația se actualizează singură când o deschizi cu internet; dacă vezi totuși ceva vechi, apasă mai jos. Datele tale rămân.</p>
    <button class="ghost wide" data-force-update>Actualizează acum</button></section>`;
}

const dayLong = (d: string) => { const w = new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'long' }); return w.charAt(0).toUpperCase() + w.slice(1); };

/** This week's targets, one line per day, as MyFitnessPal Premium's goals by day take them. */
function mfpWeek(): { date: string; line: string; kcal: number; p: number; c: number; f: number }[] {
  const mon = mondayOf(ctx.today());
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(mon, i);
    const t = dayFuel(date);
    return { date, kcal: t.kcal, p: t.p, c: t.c, f: t.f, line: `${dayLong(date)}: ${Math.round(t.kcal)} kcal, proteine ${t.p} g, carbohidrați ${t.c} g, grăsimi ${t.f} g` };
  });
}

/** MyFitnessPal both ways (logic/mfp.ts): the targets to type in, and the export brought back. */
function mfpHtml() {
  const s = ctx.get();
  const week = mfpWeek();
  const imported = Object.keys(s.days).filter((d) => s.days[d]!.some((m) => m.some(isMfp))).sort();
  const last = imported.at(-1);
  return `<section class="card"><h2>MyFitnessPal</h2>
    <p class="hint">Țintele săptămânii pentru Obiective în MyFitnessPal Premium, unde le setezi pe zile, în grame. Le actualizezi lunea sau când se schimbă planul.</p>
    ${week.map((x) => `<div class="line"><span>${esc(dayLong(x.date))}</span><b>${nb(n0(x.kcal), 'kcal')} · P ${x.p} · C ${x.c} · G ${x.f}</b></div>`).join('')}
    <div class="btns"><button class="ghost" data-mfp-copy>Copiază țintele</button></div>
    <h3>Ce mănânci în MyFitnessPal</h3>
    <p class="hint">În MyFitnessPal Premium: Reports → Export Data sau Export în ecranele Progress și Nutrition. Primești pe e-mail un ZIP; îl încarci aici întreg sau alegi fișierele CSV din el. Mesele intră în jurnal, iar cântăririle la greutate. Un import nou înlocuiește doar ce a pus importul de dinainte.</p>
    <div class="btns"><label class="primary file">Încarcă exportul<input type="file" id="mfp" accept=".zip,.csv,application/zip,text/csv" multiple></label></div>
    ${last ? `<div class="line"><span>Zile aduse din MyFitnessPal</span><b>${imported.length}, ultima ${esc(new Date(`${last}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }))}</b></div>` : ''}
    <p class="hint">Mâncarea notată și cântăririle calibrează necesarul din Motorul Viada.</p>
  </section>`;
}

/** A picked export (the ZIP from the e-mail, or its CSV files) into the journal and the weights; undo puts them back. */
export async function importMfp(files: File[]) {
  const s = ctx.get();
  try {
    const data = readMfp(await exportFiles(files), latestWeight());
    if (!data.read) { ctx.toast('Nu găsesc datele MyFitnessPal. Alege ZIP-ul din e-mail sau fișierele CSV din el.'); return; }
    const before = JSON.stringify({ days: s.days, weights: s.weights });
    const r = mergeMfp(s, data);
    ctx.commit(); ctx.render();
    ctx.toast(`Din MyFitnessPal: ${r.days} zile de mâncare, ${r.weighIns} cântăriri.`, () => { const b = JSON.parse(before) as { days: typeof s.days; weights: typeof s.weights }; s.days = b.days; s.weights = b.weights; ctx.commit(); ctx.render(); });
  } catch (e) {
    ctx.toast(e instanceof Error && /ZIP/.test(e.message) ? e.message : 'Fișierul nu a putut fi citit. Dezarhivează ZIP-ul și alege fișierele CSV.');
  }
}

export function planAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
  if (d['mfpCopy'] != null) {
    const text = mfpWeek().map((x) => x.line).join('\n');
    navigator.clipboard?.writeText(text).then(() => ctx.toast('Țintele săptămânii sunt copiate.'), () => ctx.toast('Copierea nu a mers; le găsești pe ecran.'));
    return true;
  }
  if (d['opening']) { try { localStorage.setItem('beast-nutrition:opening', d['opening']); } catch { /* storage blocked: the intro stays as it was */ } ctx.render(); return true; }
  if (d['export'] != null) {
    s.backedUp = ctx.today(); ctx.commit();
    const url = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `beast-nutrition-${ctx.today()}.json`; a.click();
    // Safari reads the file after the click returns: revoked at once, the backup came out empty or not at all
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    ctx.render();
    return true;
  }
  return false;
}

export function importBackup(text: string, replace: (next: ReturnType<typeof parseBackup>) => void) {
  try { replace(parseBackup(text)); ctx.commit(); ctx.render(); ctx.toast('Backup încărcat.'); } catch (e) { ctx.toast(e instanceof Error ? e.message : 'Fișier invalid.'); }
}
