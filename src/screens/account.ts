/* The link with the training app (HYBRID 2026-12-13, RUNG 2026-12-23): no account, no e-mail. The app's link code is pasted
   here once; from then on NUTRIX keeps its whole state in the cloud next to that app's row and reads its feed: the plan
   around today, what was done, and what else it notes (HYBRID: readiness, weigh-ins; RUNG: sleep). One app at a time: the
   code pasted last is the one that feeds the plan. */
import { planAuto } from './weekly.ts';
import { ctx, esc } from '../app.ts';
import { linkCode, normalizeCode, pull, push, setLinkCode, setSyncInfo, syncInfo, verdict, type Row } from '../logic/cloud.ts';
import { FEED_KEY, parseFeed, readFeed } from '../logic/hybridfeed.ts';
import { trainingApp } from '../logic/source.ts';
import { parseBackup, type State } from '../logic/store.ts';
import { sect } from './parts.ts';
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

let first: Promise<void> = Promise.resolve();
/** The first look in the cloud after the app opened: what the app changes by itself waits for it. */
export const firstSync = () => first;

/* 2026-12-23: opening the app changes the saved state by itself (the day's target is frozen, the plan is reviewed, the
   menu is made). Marked as newer, such a change put a second device's old data over the ones saved meanwhile on the
   first. So until the user does something here, the cloud is read before anything is sent, and what the app had done
   by itself is done again on the newer copy. `acted`: the user did something since the app was last opened or looked
   in the cloud; `own`: the app changed something by itself and the cloud does not have it yet. */
let acted = false;
let own = false;
let lastLook = 0;

/** Called once from main.ts with the way to swap the whole state. */
export function cloudInit(set: (next: State) => void) {
  replace = set;
  // the first of these comes before whatever the tap or the typing changes
  for (const kind of ['pointerdown', 'pointerup', 'keydown', 'click', 'input', 'change']) addEventListener(kind, () => { acted = true; }, true);
  first = syncNow();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { void syncNow(); return; }
    if (syncInfo().modified > syncInfo().pushed) void pushNow().catch(() => {});
    acted = false;
  });
  addEventListener('blur', () => { acted = false; });
  // a window left open on a computer never becomes hidden, so it looks again when the user comes back to it
  addEventListener('focus', () => { if (Date.now() - lastLook > 60000) void syncNow(); });
  addEventListener('online', () => { void syncNow(); });
}

/** After every save: the cloud copy follows a few seconds later. */
export function cloudChanged() {
  if (!linkCode() || !ctx.get().profile) return;
  if (acted) setSyncInfo({ modified: Date.now() }); else own = true;
  clearTimeout(timer);
  timer = window.setTimeout(() => { void (acted ? pushNow().catch(() => {}) : syncNow()); }, 3000);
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
  // saving the copy just taken is not a change to send back
  clearTimeout(timer);
  own = false;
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
  clearTimeout(timer);
  lastLook = Date.now();
  let changed = false;
  const errBefore = ui.err;
  try {
    changed = (await pullTraining()) === 'new';
    const remote = await pull('nutrix');
    const at = savedAtOf(remote);
    const next = stateOf(remote);
    acted = false;
    if (next && verdict(at, syncInfo(), ctx.today()) === 'take') { adopt(next, at); changed = true; ctx.toast('Am adus datele noi din cloud.'); }
    else {
      if (own) setSyncInfo({ modified: Date.now() });
      own = false;
      if (ctx.get().profile && verdict(remote ? at : 0, syncInfo(), ctx.today()) === 'send') await pushNow();
      else setSyncInfo({ at: Date.now() });
    }
    ui.err = '';
  } catch (e) { ui.err = errorText(e); }
  if (changed) { freshFuel(); if (planAuto(true)) return; }
  if (changed || ui.err !== errBefore) ctx.render();
}

function form() {
  return `<label class="field">Codul din RUNG sau HYBRID<input id="linkIn" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></label>
    <button class="primary wide" data-cloud="link" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Leg aplicațiile…' : 'Leagă'}</button>
    <p class="hint">Îl găsești la „Legătura cu NUTRIX”: în RUNG la Setări, în HYBRID la Operator. Îl lipești o singură dată.</p>${ui.err ? `<p class="warn">${esc(ui.err)}</p>` : ''}`;
}

/** The two apps as vessels that share one level: joined, what one holds reaches the other; apart, the tap between them is
 *  closed. */
const vessels = (on: boolean, app: string) => `<figure class="vessels chart-box${on ? ' on' : ''}" role="img" aria-label="${on ? `${esc(app)} și NUTRIX sunt legate` : `${esc(app)} și NUTRIX nu sunt legate`}">
    <svg viewBox="0 0 240 118" aria-hidden="true"><defs><clipPath id="vsl"><path d="M14 4V84a20 20 0 0 0 20 20H206a20 20 0 0 0 20-20V4H154V74H86V4Z"/></clipPath><linearGradient id="vslg" gradientUnits="userSpaceOnUse" x1="0" y1="32" x2="0" y2="106"><stop offset="0" stop-color="#b72744"/><stop offset="1" stop-color="#5c1428"/></linearGradient></defs>
    <g clip-path="url(#vsl)"><rect class="gl" width="240" height="118"/><rect class="lq" x="14" y="${on ? 34 : 18}" width="72" height="88"/><rect class="lq t" x="85" y="74" width="${on ? 70 : 35}" height="32"/>${on ? '<rect class="lq b" x="154" y="34" width="72" height="72"/>' : ''}</g>
    <path class="valve" d="M120 68v42"/></svg><figcaption><span>${esc(app)}</span><span>NUTRIX</span></figcaption></figure>`;

/** The link, in Date și legături. */
export function accountHtml() {
  const code = linkCode();
  if (!code) return `${sect('Antrenamentele')}${vessels(false, 'RUNG')}<p>Legată cu RUNG sau cu HYBRID, aplicația primește singură antrenamentele: ziua reală și ce ai făcut. Carbohidrații, orele meselor și apa se potrivesc după ele, iar datele NUTRIX se salvează și în cloud.</p>${form()}`;
  const info = syncInfo();
  const feed = readFeed(localStorage), ready = feed?.readiness;
  return `${sect('Antrenamentele')}${vessels(!!feed, feed ? appName() : 'Antrenamente')}
    ${feed ? `<div class="line"><span>Primit din ${appName()}</span><b>${esc(when(feed.savedAt))}</b></div>${ready ? `<div class="line"><span>Pregătire, ${esc(new Date(`${ready.date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }))}</span><b>${ready.overall}%, ${esc(ready.state)}</b></div>` : ''}` : '<p class="warn">Încă niciun antrenament. Deschide aplicația de antrenament o dată cu internet.</p>'}
    <div class="line"><span>Salvat în cloud</span><b>${info.at ? esc(when(info.at)) : 'încă nu'}</b></div>
    <div class="line"><span>Codul</span><b class="code">${esc(code)}</b></div>
    ${ui.err && !ui.other ? `<p class="warn">${esc(ui.err)}</p>` : ''}
    <button class="ghost wide" data-cloud="sync">Actualizează acum</button>
    <div class="lnks"><button class="lnk" data-cloud="other" aria-expanded="${ui.other}">Schimbă codul</button><button class="lnk" data-cloud="unlink">Dezleagă</button></div>
    ${ui.other ? `${form()}<p class="hint">Antrenamentele vin dintr-o singură aplicație: cea cu codul lipit ultimul. Mesele și cântăririle tale rămân.</p>` : ''}`;
}

/** On the first screen, before a plan exists: link to HYBRID and bring back NUTRIX's own data saved under the code. */
export function accountLoginHtml() {
  if (linkCode()) return '';
  return `<details class="sub" ${ui.err || ui.busy ? 'open' : ''}><summary><b>Ai RUNG sau HYBRID?</b></summary><p class="hint">Lipește codul de acolo: NUTRIX primește antrenamentele, iar dacă ai mai folosit NUTRIX îți revin mesele, cântăririle și planul.</p>${form()}</details>`;
}

/** One line on Azi: HYBRID's readiness today, from the last feed. */
export function readinessLine(today: string) {
  const r = readFeed(localStorage)?.readiness;
  if (!r || r.date !== today) return '';
  const low = r.overall < 55;
  return `<p class="hint">HYBRID azi: pregătire ${r.overall}%, ${esc(r.state)}; SNC ${r.cns}%, mușchi ${r.musc}%.${low ? ' Corpul nu s-a refăcut: mănâncă toată ținta de azi, mai ales carbohidrații de după antrenament, și dormi mai mult.' : ''}</p>`;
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
    freshFuel(); ctx.fresh = true; ctx.toast(`Legat. NUTRIX primește antrenamentele din ${appName()}.`);
  } catch (e) { ui.err = errorText(e); }
  ui.busy = false; ctx.render();
}

function unlink() {
  const code = linkCode(), feed = localStorage.getItem(FEED_KEY), info = syncInfo();
  const set = (c: string | null) => { ui.other = false; ui.err = ''; setLinkCode(c); if (c && feed) localStorage.setItem(FEED_KEY, feed); else localStorage.removeItem(FEED_KEY); freshFuel(); ctx.render(); };
  set(null);
  ctx.toast('Dezlegat. Datele rămân pe telefon; folosesc săptămâna obișnuită din All Rounder.', () => { set(code); setSyncInfo(info); });
}

export function accountAction(el: HTMLElement): boolean {
  const act = el.dataset['cloud'];
  if (!act) return false;
  if (act === 'link') void link();
  else if (act === 'sync') { void syncNow().then(() => { ctx.render(); if (!ui.err) ctx.toast('Sincronizat.'); }); }
  else if (act === 'other') { ui.other = !ui.other; ui.err = ''; ctx.render(); document.querySelector<HTMLInputElement>('#linkIn')?.focus(); }
  else if (act === 'unlink') unlink();
  else if (act === 'keepRemote') { const r = ui.remote; const next = stateOf(r); ui.remote = null; ctx.close(); if (next) { setLinkCode(ui.code); adopt(next, savedAtOf(r)); freshFuel(); ctx.render(); ctx.toast('Am adus datele din cloud.'); } }
  else if (act === 'keepLocal') { ui.remote = null; ctx.close(); setLinkCode(ui.code); setSyncInfo({ modified: Date.now() }); freshFuel(); ctx.render(); void pushNow().then(() => ctx.toast('Legat. Datele de pe telefon sunt salvate în cloud.')).catch((e: unknown) => { ui.err = errorText(e); ctx.render(); }); }
  return true;
}
