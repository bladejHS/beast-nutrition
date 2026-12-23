import './styles.css';
import './styles-premium.css';
import './styles-aurora.css';
import './styles-motion.css';
import './styles-falco.css';
import './styles-kit.css';
import './styles-reports.css';
import './styles-bordeaux.css';
import './styles-ladder.css';
import { pageIn, sheetIn, swapIn, toastDone } from './screens/motion.ts';
import { cycleAction, cycleTabHtml } from './screens/cycletab.ts';
import { cookAction, cookHtml, cookInput } from './screens/cook.ts';
import { chapterCheck, isPerfect, trophyInit } from './screens/show.ts';
import { photosAction, photosInput } from './screens/photos.ts';
import { gateAction, gateChange, gateHtml, gateOpen } from './screens/gate.ts';
import { suplAction, suplHtml } from './screens/supl.ts';
import { bookAction, bookBind, bookHome, bookHtml, bookInput, bookRefresh } from './screens/book.ts';
import { forceUpdate } from './screens/update.ts';
import { makeFalcoNav } from './screens/falconav.ts';
import { afterRender, ctx, type Tab } from './app.ts';
import { load, save, type State } from './logic/store.ts';
import { bodyAction, bodyBind, bodyHtml } from './screens/body.ts';
import { fastAction, fastBind, fastHtml } from './screens/fast.ts';
import { fuelAction, fuelBind, fuelHome, fuelSub, fuelHtml, mealsTab } from './screens/fuel.ts';
import { glp1Action, glp1Html } from './screens/glp1.ts';
import { peptidesAction, peptidesHtml } from './screens/peptides.ts';
import { chalAction, chalHtml } from './screens/challenge.ts';
import { cjcAction, cjcHtml, cjcInput } from './screens/cjc.ts';
import { goalAction, goalBind, goalSync, labsAction, labsBind, stackAction } from './screens/extra.ts';
import { back } from './screens/parts.ts';
import { logAction, logInput } from './screens/log.ts';
import { mineAction } from './screens/mine.ts';
import { streakAction } from './screens/streak.ts';
import { importBackup, importMfp, isEditing, planAction, planHtml, setupBind, setupHtml } from './screens/plan.ts';
import { planAuto } from './screens/weekly.ts';
import { accountAction, accountLoginHtml, cloudChanged, cloudInit } from './screens/account.ts';
import { dayFuel, freshFuel, kitchen, mealSlots, syncFuel } from './screens/state.ts';
import { dayMeals, totals } from './logic/store.ts';
import { trendAlpha, weightTrend } from './logic/trend.ts';
import { addDays } from './logic/review.ts';
import { followToday, nextAddSlot, todayAction, todayBind, todayHtml } from './screens/today.ts';
import { emAction, emBind } from './screens/ember.ts';
import { tabHero } from './screens/heroes.ts';
import { rxOpen, rxvAction, rxvHtml } from './screens/rxview.ts';

const app = document.querySelector<HTMLElement>('#app')!;
const sheet = document.querySelector<HTMLElement>('#sheet')!;
const toastEl = document.querySelector<HTMLElement>('#toast')!;

let s: State = load();
let tab: Tab = 'azi';
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

let toastTimer = 0;
function toast(msg: string, undo?: () => void, label = 'Anulează') {
  clearTimeout(toastTimer);
  toastEl.innerHTML = '';
  toastEl.append(msg);
  if (undo) {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', () => { toastEl.classList.remove('on'); undo(); });
    toastEl.append(b);
  }
  toastDone(toastEl, msg);
  toastEl.classList.add('on');
  toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), undo ? 6000 : 2800);
}

function commit() {
  freshFuel();
  if (!save(s)) toast('Browserul nu a putut salva. Fă un backup din Mai mult → Planul meu.');
  cloudChanged();
}

let opener: HTMLElement | null = null;
function close() {
  if (!sheet.classList.contains('on')) return;
  sheet.innerHTML = ''; sheet.className = '';
  app.inert = false;
  sheet.removeAttribute('role'); sheet.removeAttribute('aria-modal'); sheet.removeAttribute('aria-label');
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}
function open(html: string, label = 'Fereastră') {
  // a sheet replaced by the next one (search, then the amount) changes in place; only a new sheet grows out of the tap
  const reopen = sheet.classList.contains('on');
  if (!sheet.classList.contains('on')) opener = document.activeElement as HTMLElement | null;
  sheet.className = 'on';
  app.inert = true;
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', label.replace(/&#\d+;/g, ''));
  sheet.innerHTML = `<div class="sh" tabindex="-1"><button class="x" data-close aria-label="Închide">×</button>${html}</div>`;
  sheet.querySelector<HTMLElement>('.sh')!.focus({ preventScroll: true });
  if (!reopen) sheetIn(sheet.querySelector<HTMLElement>('.sh'));
}

ctx.get = () => s; ctx.commit = commit; ctx.toast = toast; ctx.render = () => render(); ctx.open = open; ctx.close = close; ctx.today = () => localDate();
ctx.go = (t) => { tab = t; render(); };

// 2026-12-14, the NutriKit board: four outlined icons (home, document, grid, person), the + sits between them
const LINE = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
  azi: `<path ${LINE} d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>`,
  mese: `<path ${LINE} d="M6.5 3h8l4 4v12.5A1.5 1.5 0 0 1 17 21H6.5A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3zM14 3v4.5h4.5M8.5 12h7M8.5 16h5"/>`,
  corp: `<path ${LINE} d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z"/>`,
  supl: `<path ${LINE} d="M10.2 4.9a4.6 4.6 0 0 1 6.5 6.5l-5.3 5.3a4.6 4.6 0 0 1-6.5-6.5zM7.6 7.5l6.5 6.5"/><path ${LINE} d="M17 15.5h4M19 13.5v4"/>`,
  fuel: `<circle ${LINE} cx="12" cy="8" r="4"/><path ${LINE} d="M4.5 20.5c.9-3.8 3.8-5.8 7.5-5.8s6.6 2 7.5 5.8"/>`,
};
type Main = keyof typeof ICONS;
// 2026-11-12, fewer places: Azi, the meal plan, the body, and everything else under "Mai mult" (Fuel's tools and the plan)
const TAB_NAME: Record<Main, string> = { azi: 'Acasă', mese: 'Plan alimentar', supl: 'Suplimente', corp: 'Rapoarte', fuel: 'Setări' };
const home = (t: Tab): Main => (t === 'azi' || t === 'mese' || t === 'corp' || t === 'supl' ? t : 'fuel');

/** The living pictures (heroBand in parts.ts), drawn by the arena engine the opening loads. */
function mountHero(root: HTMLElement) {
  const arena = (window as unknown as { BeastArena?: { hero: (c: HTMLCanvasElement, o: object) => unknown } }).BeastArena;
  if (!arena) return;
  // 2026-11-28 (motion guidelines, "fără particule peste tot"): the living pictures are drawn still, one frame
  const still = true;
  root.querySelectorAll<HTMLCanvasElement>('canvas.hero-cv').forEach((cv) => {
    let journey: unknown = null;
    try { journey = cv.dataset['j'] ? JSON.parse(cv.dataset['j']) : null; } catch { journey = null; }
    try { arena.hero(cv, { kind: cv.dataset['kind'], color: [139, 92, 246], hot: [196, 178, 255], still, journey }); } catch { /* the screen stands without it */ }
  });
}

/** The bottom bar (screens/falconav.ts): built once, outside #app. Cookbook and Carb open from Setări. */
const MAIN: Main[] = ['azi', 'mese', 'supl', 'corp', 'fuel'];
const dock = makeFalcoNav(MAIN.map((k) => ({ key: k, label: TAB_NAME[k], icon: ICONS[k] })));
const shown = (): Main[] => MAIN;
const tabAt = () => shown().indexOf(home(tab));

/** The day in the dock (2026-11-16): calories round Azi, the weight's trend on Corp, a meal due on Mese. Food added
 *  since the last render sends a wave into Azi. */
let dockKcal = { d: '', k: -1 };
function dockLive() {
  if (!s.profile || !s.plan) return;
  const today = localDate();
  const t = dayFuel(today), sum = totals(dayMeals(s, today));
  const pts = weightTrend(s.weights, trendAlpha(s.plan.phase));
  const lastP = pts.at(-1), weekP = lastP ? [...pts].reverse().find((p) => p.date <= addDays(lastP.date, -7)) : undefined;
  const diff = lastP && weekP ? lastP.trend - weekP.trend : null;
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  const sl = mealSlots(today), eaten = dayMeals(s, today);
  const soon = sl.times.some((tm, i) => { const [h, m] = tm.split(':').map(Number); const d = (h ?? 0) * 60 + (m ?? 0) - mins; return !eaten[i]?.length && d <= 30 && d >= -20; });
  dock.live({ kcal: sum.kcal / (t.kcal || 1), perfect: isPerfect(today), trend: diff == null ? null : diff < -0.1 ? -1 : diff > 0.1 ? 1 : 0, soon });
  if (dockKcal.d === today && sum.kcal > dockKcal.k + 1) dock.pulse('add');
  dockKcal = { d: today, k: sum.kcal };
}
addEventListener('bn:gold', () => dock.pulse('gold'));
addEventListener('bn:weigh', () => dock.pulse('weigh'));
setInterval(() => { if (!document.hidden) dockLive(); }, 60000);

/** The tilt sheen on the dock: off by default; on from Mai mult, where iOS asks for the motion permission. */
let tiltOn = false;
try { tiltOn = localStorage.getItem('bn:tilt') === '1'; } catch { /* storage blocked */ }
const onTilt = (e: DeviceOrientationEvent) => dock.tilt(e.gamma ?? 0);
function tiltStart() { addEventListener('deviceorientation', onTilt); }
function tiltStop() { removeEventListener('deviceorientation', onTilt); dock.tilt(null); }
if (tiltOn) tiltStart();
async function tiltToggle() {
  if (tiltOn) { tiltOn = false; tiltStop(); try { localStorage.setItem('bn:tilt', '0'); } catch { /* */ } render(); return; }
  const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  try { if (D.requestPermission && (await D.requestPermission()) !== 'granted') { toast('Fără acces la mișcare: Setări → Safari → Mișcare și orientare.'); return; } } catch { toast('Telefonul nu a dat acces la mișcare.'); return; }
  tiltOn = true; tiltStart();
  try { localStorage.setItem('bn:tilt', '1'); } catch { /* */ }
  render();
  toast('Înclină telefonul: lumina de pe bară te urmează.');
}

let lastAt = -1;
/** Set by a tap that shows other content on the same screen (a day, a week, a carb view). */
let swapNext = false;
const SWAP_F = new Set(['mday', 'mwk', 'dd', 'wk', 'wpick', 'tday', 'tgo', 'cv', 'mic', 'sub']);

function render() {
  // with no plan yet, or while the body data are being changed, the app is the setup form
  if (!s.profile || !s.plan || isEditing()) { dock.hide(); app.innerHTML = `<main>${setupHtml()}${s.plan ? '' : `${accountLoginHtml()}<section class="card"><h2>Ai deja date?</h2><p class="hint">Încarcă un backup NUTRIX și îți revin mesele, cântăririle și planul.</p><label class="ghost file wide">Încarcă backup<input type="file" id="imp" accept="application/json"></label></section>`}</main>`; afterRender(app); setupBind(); return; }
  if (gateOpen()) { dock.hide(); app.innerHTML = gateHtml(); afterRender(app); ctx.fresh = false; return; }
  freshFuel();
  syncFuel();
  kitchen();
  if (goalSync()) commit();
  if (tab === 'cicl' && !s.fuel.cycling) tab = 'azi';
  const views: Record<Tab, () => string> = { cicl: cycleTabHtml, cook: cookHtml, azi: todayHtml, supl: suplHtml, mese: mealsTab, fuel: fuelHtml, post: fastHtml, corp: bodyHtml, plan: () => `${back('Mai mult', 'data-tab="fuel"')}${planHtml()}`, glp1: glp1Html, pept: peptidesHtml, cjc: cjcHtml, chal: chalHtml, rxv: rxvHtml, carte: bookHtml };
  // the light of the hour on the living pictures: cold in the morning, warm in the evening, darker at night
  const hr = new Date().getHours();
  document.documentElement.dataset.tod = hr >= 5 && hr < 10 ? 'morning' : hr >= 10 && hr < 17 ? 'day' : hr >= 17 && hr < 22 ? 'evening' : 'night';
  const fresh = ctx.fresh;
  const top = tabHero(tab);
  app.innerHTML = `<main class="em-tab-${tab}">${top}${views[tab]()}</main>`;
  // the photo replaces the tab's old title line
  if (top) app.querySelector('main > .em-hero ~ header.fhead, main > .em-hero ~ header.sp-head, main > .em-hero ~ header.dhead')?.remove();
  // motion (screens/motion.ts): a new tab comes in from its side, another day or week on the same tab crossfades
  const at = shown().indexOf(home(tab));
  if (fresh) pageIn(app.querySelector('main'), lastAt < 0 || at === lastAt ? 0 : at > lastAt ? 1 : -1);
  else if (swapNext) swapIn(app.querySelector('main'));
  lastAt = at; swapNext = false;
  dock.show(shown());
  dock.set(tabAt());
  dock.addTo(nextAddSlot());
  dockLive();
  afterRender(app);
  mountHero(app);
  emBind(app, fresh);
  if (tab === 'azi') chapterCheck();
  if (tab === 'azi') todayBind();
  if (tab === 'corp') { bodyBind(); goalBind(); }
  fuelBind(); fastBind(); labsBind(); bookBind();
  ctx.fresh = false;
}

document.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('button, [data-close]');
  if (!el) { if (ev.target === sheet) close(); return; }
  if ((el.dataset['f'] && SWAP_F.has(el.dataset['f'])) || el.dataset['az'] === 'today' || el.dataset['day'] != null) swapNext = true;
  if (el.closest('#toast')) return;
  if (el.dataset['close'] != null) { close(); return; }
  if (el.dataset['dockTilt'] != null) { void tiltToggle(); return; }
  if (el.dataset['forceUpdate'] != null) { void forceUpdate(['branded-data']); return; }
  if (el.dataset['tab']) {
    // A tab always leads to its first screen, also from deep inside it.
    if (el.dataset['tab'] === 'fuel') { fuelHome(); if (el.dataset['sub']) fuelSub(el.dataset['sub']); }
    if (el.dataset['tab'] === 'carte') bookHome();
    if (el.dataset['rxo']) rxOpen(el.dataset['rxo']);
    tab = el.dataset['tab'] as Tab; ctx.fresh = true; render(); scrollTo(0, 0);
    return;
  }
  if (gateAction(el) || suplAction(el) || emAction(el) || rxvAction(el) || bookAction(el)) return;
  if (accountAction(el) || chalAction(el) || streakAction(el) || photosAction(el) || cookAction(el) || cycleAction(el) || goalAction(el) || labsAction(el) || stackAction(el) || glp1Action(el) || cjcAction(el) || peptidesAction(el) || fuelAction(el) || fastAction(el) || bodyAction(el) || planAction(el) || todayAction(el) || mineAction(el)) return;
  logAction(el);
});

document.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement;
  logInput(t);
  cookInput(t);
  if (bookInput(t) || cjcInput(t)) return;
  if (photosInput(t)) return;
  if (t.type === 'range' && t.nextElementSibling && !t.closest('#ci')) t.nextElementSibling.textContent = t.value;
});

document.addEventListener('change', async (ev) => {
  const t = ev.target as HTMLInputElement;
  if (gateChange(t)) return;
  if (t.id === 'mfp' && t.files?.length) { await importMfp([...t.files]); t.value = ''; return; }
  if (t.id !== 'imp' || !t.files?.[0]) return;
  importBackup(await t.files[0].text(), (next) => { s = next; });
});

document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });

// An app left open overnight must not keep logging on yesterday.
const wake = () => { if (document.visibilityState !== 'visible') return; const moved = followToday(); if (planAuto()) return; if (moved) render(); };
document.addEventListener('visibilitychange', wake);
addEventListener('focus', wake);

// No zoom: iOS ignores user-scalable=no, so pinch is blocked here as well.
for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, (ev) => ev.preventDefault(), { passive: false });
document.addEventListener('touchmove', (ev) => { if (ev.touches.length > 1) ev.preventDefault(); }, { passive: false });
// 2026-11-28, the user: "elimină zoom-ul din aplicație". Two more ways iOS still zoomed:
// - a double tap: the second tap of a quick pair is taken from Safari and given back as a plain click, so fast taps
//   on − / + still count;
// - a field written smaller than 16 px: Safari zooms in on it when it gets the focus (the AI textarea was 13 px). The
//   size is raised before the focus, on the touch that leads to it.
const FIELD = 'input, textarea, select, [contenteditable]';
let lastTap = 0;
document.addEventListener('touchend', (ev) => {
  const now = ev.timeStamp;
  const el = ev.target as HTMLElement;
  if (ev.touches.length === 0 && now - lastTap < 350 && !el.closest(FIELD)) {
    ev.preventDefault();
    (el.closest<HTMLElement>('button, a, label, summary, [data-close]') ?? el).click();
  }
  lastTap = now;
}, { passive: false });
document.addEventListener('touchstart', (ev) => {
  const f = (ev.target as HTMLElement).closest<HTMLElement>(FIELD);
  if (f && parseFloat(getComputedStyle(f).fontSize) < 16) f.style.fontSize = '16px';
}, { passive: true });

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  const reg = navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  // 2026-11-15: an iPhone home-screen app is resumed from memory, not launched again, so it never looked for a new
  // version (the user kept the old Carb tab). It now asks each time it comes back to the screen…
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg.then((r) => r.update()).catch(() => {}); });
  // …and when the new version has taken over, it reloads by itself, unless something is being typed or a sheet is open.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) return;
    const busy = !!document.getElementById('sheet')?.innerHTML || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '');
    if (busy) toast('Versiune nouă instalată.', () => location.reload(), 'Reîncarcă');
    else location.reload();
  });
}

followToday();
if (s.profile && s.plan) trophyInit();
if (!planAuto()) render();
cloudInit((next) => { s = next; });
void bookRefresh();
