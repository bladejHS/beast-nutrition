/* The link with the training app (HYBRID 2026-12-13, RUNG 2026-12-23): no account, no e-mail. The app's link code is pasted
   here once; from then on NUTRIX keeps its whole state in the cloud next to that app's row and reads its feed: the plan
   around today, what was done, and what else it notes (HYBRID: readiness, weigh-ins; RUNG: sleep). One app at a time: the
   code pasted last is the one that feeds the plan. */
import { planAuto } from './weekly.ts';
import { ctx, esc } from '../app.ts';
import { linkCode, normalizeCode, pull, push, setLinkCode, setSyncInfo, syncInfo, type Row } from '../logic/cloud.ts';
import { FEED_KEY, parseFeed, readFeed } from '../logic/hybridfeed.ts';
import { trainingApp } from '../logic/source.ts';
import { parseBackup, type State } from '../logic/store.ts';
import { freshFuel } from './state.ts';

interface Ui { busy: boolean; err: string; remote: Row | null; code: string; other: boolean }
const ui: Ui = { busy: false, err: '', remote: null, code: '', other: false };
const appName = () => trainingApp(localStorage) ?? 'RUNG sau HYBRID';
let replace: (next: State) => void = () => {};
let timer = 0;

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const savedAtOf = (r: Row | null) => (r && isRec(r.data) && typeof r.data['savedAt'] === 'number' ? r.data['savedAt'] : 0);
const stateOf = (r: Row | null): State | null => {
  if (!r || !isRec(r.data) || !isRec(r.data['state'])) return null;
  try { return parseBackup(JSON.stringify(r.data['state'])); } catch { return null; }
};
const when = (ms: number) => new Date(ms).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function errorText(e: unknown) {
  if (!navigator.onLine) return 'Fără internet: datele rămân pe telefon și pleacă când revine conexiunea.';
  return `Sincronizarea nu a mers (${e instanceof Error ? e.message : 'eroare'}). Reîncerc automat.`;
}

/** Called once from main.ts with the way to swap the whole state. */
export function cloudInit(set: (next: State) => void) {
  replace = set;
  void syncNow();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
    else if (syncInfo().modified > syncInfo().pushed) void pushNow().catch(() => {});
  });
  addEventListener('online', () => { void syncNow(); });
}

/** After every save: the cloud copy follows a few seconds later. */
export function cloudChanged() {
  if (!linkCode() || !ctx.get().profile) return;
  setSyncInfo({ modified: Date.now() });
  clearTimeout(timer);
  timer = window.setTimeout(() => { void pushNow().catch(() => {}); }, 3000);
}

async function pushNow() {
  if (!linkCode() || !ctx.get().profile) return;
  const savedAt = syncInfo().modified || Date.now();
  if (!syncInfo().modified) setSyncInfo({ modified: savedAt });
  await push('nutrix', { v: 1, savedAt, state: ctx.get() });
  setSyncInfo({ pushed: savedAt, at: Date.now(), day: ctx.today() });
  ui.err = '';
}

function adopt(next: State, at: number) {
  replace(next);
  ctx.commit();
  setSyncInfo({ modified: at, pushed: at, at: Date.now() });
}

/** The training feed into local storage, and its weigh-ins into NUTRIX's weights for days NUTRIX has none. Both apps write
 *  it in the cloud's "hybrid" row, each under codes of its own; RUNG's says `app`. */
async function pullTraining(code = linkCode()): Promise<'none' | 'same' | 'new'> {
  const row = await pull('hybrid', code);
  const feed = parseFeed(row?.data);
  if (!row || !feed || !isRec(row.data)) return 'none';
  const next = JSON.stringify({ savedAt: feed.savedAt, ...(row.data['app'] === 'rung' ? { app: 'rung' } : {}), feed: row.data['feed'] });
  let before: string | null;
  try { before = localStorage.getItem(FEED_KEY); localStorage.setItem(FEED_KEY, next); } catch { return 'none'; }
  const s = ctx.get();
  let weights = false;
  if (s.profile) for (const b of feed.body) if (s.weights[b.date] == null) { s.weights[b.date] = b.kg; weights = true; }
  if (weights) ctx.commit();
  return weights || before !== next ? 'new' : 'same';
}

export async function syncNow() {
  if (!linkCode()) return;
  let changed = false;
  const errBefore = ui.err;
  try {
    changed = (await pullTraining()) === 'new';
    const remote = await pull('nutrix');
    const info = syncInfo();
    const at = savedAtOf(remote);
    const next = stateOf(remote);
    if (next && at > info.pushed && at > info.modified) { adopt(next, at); changed = true; ctx.toast('Am adus datele noi din cloud.'); }
    else if (ctx.get().profile && (!remote || info.modified > info.pushed || info.day !== ctx.today())) await pushNow();
    else setSyncInfo({ at: Date.now() });
    ui.err = '';
  } catch (e) { ui.err = errorText(e); }
  if (changed) { freshFuel(); if (planAuto(true)) return; }
  if (changed || ui.err !== errBefore) ctx.render();
}

function form() {
  return `<label class="field">Codul din RUNG sau HYBRID<input id="linkIn" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></label>
    <div class="btns"><button class="primary" data-cloud="link" ${ui.busy ? 'disabled' : ''}>Leagă</button></div>
    <p class="hint">Îl găsești în RUNG → Mai mult → Setări, sau în HYBRID → Operator, la „Legătura cu NUTRIX”. Îl lipești o singură dată.</p>${ui.err ? `<p class="warn">${esc(ui.err)}</p>` : ''}`;
}

/** The card in Plan. */
export function accountHtml() {
  const code = linkCode();
  if (!code) return `<section class="card"><h2>Legătura cu antrenamentele</h2><p class="hint">Legată cu RUNG sau cu HYBRID, aplicația primește singură antrenamentele: ziua reală și ce ai făcut. Carbohidrații, orele meselor și apa se potrivesc după ele, iar datele NUTRIX se salvează și în cloud.</p>${form()}</section>`;
  const info = syncInfo();
  const feed = readFeed(localStorage);
  const hy = feed
    ? `<div class="line"><span>Din ${appName()}</span><b>${esc(when(feed.savedAt))}</b></div>${feed.readiness ? `<div class="line"><span>Pregătire (${esc(new Date(`${feed.readiness.date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }))})</span><b>${feed.readiness.overall}% · ${esc(feed.readiness.state)}</b></div>` : ''}`
    : '<p class="warn">Încă niciun antrenament. Deschide aplicația de antrenament o dată cu internet.</p>';
  return `<section class="card"><h2>Legătura cu ${feed ? appName() : 'antrenamentele'}</h2>
    <div class="line"><span>Cod</span><b>${esc(code)}</b></div>
    <div class="line"><span>Ultima salvare în cloud</span><b>${info.at ? esc(when(info.at)) : 'încă nu'}</b></div>
    ${hy}
    ${ui.err && !ui.other ? `<p class="warn">${esc(ui.err)}</p>` : ''}
    <div class="btns"><button class="ghost" data-cloud="sync">Actualizează acum</button><button class="ghost" data-cloud="other">Schimbă codul</button><button class="ghost" data-cloud="unlink">Dezleagă</button></div>
    ${ui.other ? `${form()}<p class="hint">Antrenamentele vin dintr-o singură aplicație: cea cu codul lipit ultimul. Mesele și cântăririle tale rămân.</p>` : ''}</section>`;
}

/** On the first screen, before a plan exists: link to HYBRID and bring back NUTRIX's own data saved under the code. */
export function accountLoginHtml() {
  if (linkCode()) return '';
  return `<section class="card"><h2>Ai RUNG sau HYBRID?</h2><p class="hint">Lipește codul de acolo: NUTRIX primește antrenamentele, iar dacă ai mai folosit NUTRIX îți revin mesele, cântăririle și planul.</p>${form()}</section>`;
}

/** One line on Azi: HYBRID's readiness today, from the last feed. */
export function readinessLine(today: string) {
  const r = readFeed(localStorage)?.readiness;
  if (!r || r.date !== today) return '';
  const low = r.overall < 55;
  return `<p class="hint">HYBRID azi: pregătire ${r.overall}% (${esc(r.state)}) · SNC ${r.cns}% · mușchi ${r.musc}%.${low ? ' Corpul nu s-a refăcut: mănâncă toată ținta de azi, mai ales carbohidrații de după antrenament, și dormi mai mult.' : ''}</p>`;
}

function pickSheet(remote: Row, local: State) {
  ui.remote = remote;
  const n = (st: State | null) => (st ? Object.keys(st.days).length : 0);
  ctx.open(`<h2>Ce date păstrezi?</h2><p>În cloud există deja date NUTRIX (${n(stateOf(remote))} zile cu mese, salvate pe ${esc(when(savedAtOf(remote) || Date.parse(remote.updated_at)))}). Pe telefon sunt ${n(local)} zile cu mese.</p>
    <div class="btns"><button class="primary" data-cloud="keepRemote">Folosesc datele din cloud</button><button class="ghost" data-cloud="keepLocal">Păstrez ce e pe telefon</button></div>`, 'Ce date păstrezi');
}

async function link() {
  const code = normalizeCode(document.querySelector<HTMLInputElement>('#linkIn')?.value);
  if (!code) { ctx.toast('Codul are 16 caractere, de forma XXXX-XXXX-XXXX-XXXX.'); return; }
  ui.busy = true; ui.err = ''; ctx.render();
  try {
    if ((await pullTraining(code)) === 'none') { ui.busy = false; ui.err = 'Codul nu are încă antrenamente. Verifică-l, sau deschide aplicația din care vine o dată cu internet.'; ctx.render(); return; }
    ui.other = false;
    const remote = await pull('nutrix', code);
    const next = stateOf(remote);
    const local = ctx.get();
    ui.busy = false;
    if (remote && next && !local.profile) { setLinkCode(code); adopt(next, savedAtOf(remote)); freshFuel(); ctx.render(); ctx.toast('Legat. Datele tale au revenit.'); return; }
    if (remote && next && local.profile) { ui.code = code; freshFuel(); ctx.render(); pickSheet(remote, local); return; }
    setLinkCode(code);
    if (local.profile) { setSyncInfo({ modified: Date.now() }); await pushNow(); }
    freshFuel(); ctx.toast(`Legat. NUTRIX primește antrenamentele din ${appName()}.`);
  } catch (e) { ui.err = errorText(e); }
  ui.busy = false; ctx.render();
}

export function accountAction(el: HTMLElement): boolean {
  const act = el.dataset['cloud'];
  if (!act) return false;
  if (act === 'link') void link();
  else if (act === 'sync') { void syncNow().then(() => { ctx.render(); if (!ui.err) ctx.toast('Sincronizat.'); }); }
  else if (act === 'other') { ui.other = !ui.other; ui.err = ''; ctx.render(); document.querySelector<HTMLInputElement>('#linkIn')?.focus(); }
  else if (act === 'unlink') { ui.other = false; setLinkCode(null); try { localStorage.removeItem(FEED_KEY); } catch { /* nothing to remove */ } ui.err = ''; freshFuel(); ctx.render(); ctx.toast('Dezlegat. Datele rămân pe telefon; folosesc săptămâna obișnuită din All Rounder.'); }
  else if (act === 'keepRemote') { const r = ui.remote; const next = stateOf(r); ui.remote = null; ctx.close(); if (next) { setLinkCode(ui.code); adopt(next, savedAtOf(r)); freshFuel(); ctx.render(); ctx.toast('Am adus datele din cloud.'); } }
  else if (act === 'keepLocal') { ui.remote = null; ctx.close(); setLinkCode(ui.code); setSyncInfo({ modified: Date.now() }); freshFuel(); ctx.render(); void pushNow().then(() => ctx.toast('Legat. Datele de pe telefon sunt salvate în cloud.')).catch((e: unknown) => { ui.err = errorText(e); ctx.render(); }); }
  return true;
}
