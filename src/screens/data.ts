/* Date și legături (2026-12-23): where the data stands and what it is tied to. The link with the training app (account.ts),
   the backup, MyFitnessPal both ways (logic/mfp.ts), how the app opens, and its version. */
import { trainingApp } from '../logic/source.ts';
import { ctx, de, esc, n0, nb } from '../app.ts';
import { linkCode } from '../logic/cloud.ts';
import { exportFiles, isMfp, mergeMfp, readMfp } from '../logic/mfp.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { hasDamagedSave, parseBackup } from '../logic/store.ts';
import { accountHtml } from './account.ts';
import { still } from './motion.ts';
import { back, head, sect, shortDate } from './parts.ts';
import { dayFuel, latestKg } from './state.ts';
import { dataMaintenance } from './weekly.ts';

declare const __BUILD__: string;

const daysSince = (d: string, today: string) => Math.round((Date.parse(today) - Date.parse(d)) / 864e5);
const ago = (n: number) => (n <= 0 ? 'azi' : n === 1 ? 'ieri' : `acum ${n} ${de(n)}zile`);
const backupAge = () => { const at = ctx.get().backedUp; return at ? daysSince(at, ctx.today()) : null; };

/** The state of it all in one line, for Setări. */
export function dataLine(): string {
  const age = backupAge();
  return `${linkCode() ? `Legat cu ${trainingApp(localStorage) ?? 'antrenamentele'}` : 'Fără legătură'}, ${age == null ? 'niciun backup' : `backup ${ago(age)}`}`;
}

const OPENINGS: [string, string][] = [['daily', 'Zilnic'], ['full', 'Mereu'], ['short', 'Scurt'], ['off', 'Oprit']];
const OPENING_KEY = 'beast-nutrition:opening';
const openingMode = () => { try { return localStorage.getItem(OPENING_KEY) || 'daily'; } catch { return 'daily'; } };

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

/** The targets to type into MyFitnessPal, and its export brought back. */
function mfpHtml(): string {
  const s = ctx.get();
  const imported = Object.entries(s.days).filter(([, meals]) => meals.some((m) => m.some(isMfp))).map(([d]) => d).sort();
  const last = imported.at(-1), known = dataMaintenance();
  return `<details class="sub"><summary><b>MyFitnessPal</b><small>${last ? `${imported.length === 1 ? 'o zi adusă' : `${imported.length} ${de(imported.length)}zile aduse`}, ultima ${esc(shortDate(last))}` : 'țintele acolo, mesele aici'}</small></summary>
    <h3>Țintele săptămânii</h3>
    <p class="hint">Pentru Obiective, în MyFitnessPal Premium, unde le setezi pe zile, în grame. Le actualizezi lunea sau când se schimbă planul.</p>
    <table class="tbl"><thead><tr><th scope="col">Ziua</th><th scope="col">kcal</th><th scope="col">P</th><th scope="col">C</th><th scope="col">G</th></tr></thead><tbody>${mfpWeek().map((x) => `<tr><th scope="row">${esc(dayLong(x.date))}</th><td>${n0(x.kcal)}</td><td>${n0(x.p)}</td><td>${n0(x.c)}</td><td>${n0(x.f)}</td></tr>`).join('')}</tbody></table>
    <button class="ghost wide" data-mfp-copy>Copiază țintele</button>
    <h3>Ce mănânci acolo</h3>
    <p class="hint">În MyFitnessPal Premium: Reports, apoi Export Data, sau Export în ecranele Progress și Nutrition. Primești pe e-mail un ZIP; îl încarci aici întreg sau alegi fișierele CSV din el. Mesele intră în jurnal, iar cântăririle la greutate. Un import nou înlocuiește doar ce a pus importul de dinainte.</p>
    <label class="ghost file wide">Încarcă exportul<input type="file" id="mfp" accept=".zip,.csv,application/zip,text/csv" multiple></label>
    <p class="hint">După trei săptămâni cu mâncare și cântăriri, aplicația își măsoară singură menținerile din datele tale${known ? `: acum ${nb(n0(known), 'kcal')}` : ''}.</p></details>`;
}

export function dataHtml(): string {
  const age = backupAge();
  return `${back()}${head('Date și legături', linkCode() ? 'Datele stau pe telefon, cu o copie în cloud sub codul tău.' : 'Fără cont, totul stă doar pe acest telefon.')}
  ${accountHtml()}
  ${sect('Backup')}
  <p>${age == null ? 'Niciunul până acum. E un singur fișier, cu tot ce ai notat.' : `Ultimul, ${ago(age)}. E un singur fișier, cu tot ce ai notat.`}</p>
  ${hasDamagedSave() ? '<p class="warn">Un salvat deteriorat a fost pus deoparte. Încarcă un backup dacă lipsesc date.</p>' : ''}
  <div class="btns"><button class="${age != null && age < 14 ? 'ghost' : 'primary'}" data-export>Descarcă</button><label class="ghost file">Încarcă<input type="file" id="imp" accept="application/json"></label></div>
  <div class="folds data-f">${mfpHtml()}
    <details class="sub"><summary><b>Animația de pornire</b><small>${(OPENINGS.find(([v]) => v === openingMode()) ?? ['', 'Zilnic'])[1].toLowerCase()}</small></summary>
      <div class="seg">${OPENINGS.map(([v, l]) => `<button data-opening="${v}" class="${openingMode() === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="hint">Zilnic înseamnă doar la prima deschidere din zi, iar Scurt arată doar imaginea de la final. O sari oricând cu o atingere.</p>
      ${still() ? '<p class="hint">Pe acest aparat animațiile sunt oprite din setările sistemului, așa că la pornire vezi doar imaginea de la final. Butonul o arată întreagă.</p>' : ''}
      <button class="ghost wide" data-opening-play>Arată animația acum</button></details>
    <details class="sub"><summary><b>Versiunea</b><small>${esc(__BUILD__)}</small></summary>
      <p class="hint">Aplicația se actualizează singură când o deschizi cu internet. Dacă vezi totuși ceva vechi, apasă mai jos; datele tale rămân.</p>
      <button class="ghost wide" data-force-update>Actualizează acum</button></details>
  </div>`;
}

/** A picked export (the ZIP from the e-mail, or its CSV files) into the journal and the weights; undo puts them back. */
export async function importMfp(files: File[]) {
  const s = ctx.get();
  try {
    const data = readMfp(await exportFiles(files), latestKg());
    if (!data.read) { ctx.toast('Nu găsesc datele MyFitnessPal. Alege ZIP-ul din e-mail sau fișierele CSV din el.'); return; }
    const before = { days: structuredClone(s.days), weights: { ...s.weights } };
    const r = mergeMfp(s, data);
    ctx.commit(); ctx.render();
    ctx.toast(`Din MyFitnessPal: ${r.days === 1 ? 'o zi' : `${r.days} ${de(r.days)}zile`} de mâncare, ${r.weighIns === 1 ? 'o cântărire' : `${r.weighIns} ${de(r.weighIns)}cântăriri`}.`, () => { s.days = before.days; s.weights = before.weights; ctx.commit(); ctx.render(); });
  } catch (e) {
    ctx.toast(e instanceof Error && /ZIP/.test(e.message) ? e.message : 'Fișierul nu a putut fi citit. Dezarhivează ZIP-ul și alege fișierele CSV.');
  }
}

export function importBackup(text: string, replace: (next: ReturnType<typeof parseBackup>) => void) {
  const before = ctx.get();
  const put = (next: ReturnType<typeof parseBackup>) => { replace(next); ctx.fresh = true; ctx.commit(); ctx.render(); scrollTo(0, 0); };
  try {
    put(parseBackup(text));
    ctx.toast('Backup încărcat, în locul a ce era pe telefon.', () => put(before));
  } catch (e) { ctx.toast(e instanceof Error ? e.message : 'Fișier invalid.'); }
}

export function dataAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
  if (d['mfpCopy'] != null) {
    const text = mfpWeek().map((x) => x.line).join('\n');
    navigator.clipboard?.writeText(text).then(() => ctx.toast('Țintele săptămânii sunt copiate.'), () => ctx.toast('Copierea nu a mers; le găsești pe ecran.'));
    return true;
  }
  if (d['openingPlay'] != null) {
    try { sessionStorage.setItem('beast-nutrition:replay', '1'); } catch { /* storage blocked: the page opens without it */ }
    // a reload comes back to where the page was scrolled, and the name of the opening lands at the top of Acasă
    scrollTo(0, 0);
    location.reload();
    return true;
  }
  if (d['opening']) {
    try { localStorage.setItem(OPENING_KEY, d['opening']); } catch { /* storage blocked: the opening stays as it was */ }
    // drawn in place, so the fold it stands in stays open
    const box = el.closest('details'), name = box?.querySelector('summary small');
    box?.querySelectorAll('[data-opening]').forEach((x) => x.classList.toggle('on', x === el));
    if (name) name.textContent = (el.textContent ?? '').toLowerCase();
    return true;
  }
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
