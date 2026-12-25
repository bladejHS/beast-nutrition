import './style.css';
import './screens.css';
import { chartIn, dragSheet, drawUnread, fold, glide, haptic, keepPlaces, pageIn, readTo, sheetIn, sheetOut, sheetSwap, slideThumbs, swipeAcross, TICK, toastDone, viewIn } from './screens/motion.ts';
import { cycleAction, cycleTabHtml } from './screens/cycletab.ts';
import { cookAction, cookHtml, cookInput } from './screens/cook.ts';
import { chapterCheck, showAction, trophyInit } from './screens/show.ts';
import { photosAction, photosInput } from './screens/photos.ts';
import { gateAction, gateChange, gateHtml, gateOpen } from './screens/gate.ts';
import { weighBind } from './screens/weigh.ts';
import { suplAction, suplHtml } from './screens/supl.ts';
import { bookAction, bookBind, bookHome, bookHtml, bookInput, bookRefresh } from './screens/book.ts';
import { forceUpdate } from './screens/update.ts';
import { makeNav, type NavItem } from './screens/nav.ts';
import { afterRender, ctx, type Tab } from './app.ts';
import { addDays } from './logic/review.ts';
import { makeTrail, type Step } from './logic/trail.ts';
import { load, save, type State } from './logic/store.ts';
import { bodyFatAction } from './screens/bodyfat.ts';
import { bodyAction, bodyBind, bodyHtml } from './screens/body.ts';
import { fastAction, fastBind, fastHtml } from './screens/fast.ts';
import { fuelAction, fuelBind, fuelHome, fuelHtml, fuelSub, mealsTab } from './screens/fuel.ts';
import { glp1Action, glp1Html } from './screens/glp1.ts';
import { peptidesAction, peptidesHtml } from './screens/peptides.ts';
import { chalAction, chalHtml } from './screens/challenge.ts';
import { cjcAction, cjcHtml, cjcInput } from './screens/cjc.ts';
import { goalAction, goalBind, goalSync, labsAction, labsBind, stackAction } from './screens/extra.ts';
import { back } from './screens/parts.ts';
import { logAction, logInput } from './screens/log.ts';
import { mineAction } from './screens/mine.ts';
import { streakAction } from './screens/streak.ts';
import { isEditing, planAction, planHtml, setupBind, setupHtml } from './screens/plan.ts';
import { dataAction, importBackup, importMfp } from './screens/data.ts';
import { planAuto } from './screens/weekly.ts';
import { accountAction, cloudChanged, cloudInit } from './screens/account.ts';
import { autoMenu } from './screens/automenu.ts';
import { dayFuel, freshFuel, kitchen, syncFuel } from './screens/state.ts';
import { dayMeals, totals } from './logic/store.ts';
import { currentDate, followToday, nextAddSlot, todayAction, todayBar, todayHtml } from './screens/today.ts';
import { reviewBind, reviewTurned } from './screens/dayreview.ts';
import { homeAction } from './screens/home.ts';
import { tabHero } from './screens/heroes.ts';
import { ledSettle } from './screens/led.ts';
import { rxOpen, rxvAction, rxvHtml } from './screens/rxview.ts';
import { liquidBind, liquidLean } from './screens/liquid.ts';
import { ic } from './screens/icons.ts';

function part(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} lipsește din pagină`);
  return el;
}
const app = part('app'), sheet = part('sheet'), toastEl = part('toast'), bar = part('bar');

let s: State = load();
let tab: Tab = 'azi';
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Now, or once the opening is off the screen: under it a message would come and go unseen. */
function afterOpening(run: () => void) {
  if (document.getElementById('splash')) window.setTimeout(() => afterOpening(run), 200);
  else run();
}

let toastTimer = 0;
function toast(msg: string, undo?: () => void, label = 'Anulează') {
  if (document.getElementById('splash')) { afterOpening(() => toast(msg, undo, label)); return; }
  clearTimeout(toastTimer);
  const text = document.createElement('span');
  text.textContent = msg;
  toastEl.replaceChildren(text);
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
  if (!save(s)) toast('Browserul nu a putut salva. Fă un backup din Setări, la Date și legături.');
  cloudChanged();
}

// ---- the sheet
let opener: HTMLElement | null = null;
/** The sheet just closed: code often closes one and opens the next in the same breath, and then it changes in place. */
let shut = { at: -1, height: 0 };
const panel = () => sheet.querySelector<HTMLElement>('.sh');
function close() {
  if (!sheet.classList.contains('on')) return;
  shut = { at: performance.now(), height: panel()?.offsetHeight ?? 0 };
  sheetOut(sheet);
  sheet.replaceChildren(); sheet.className = '';
  sheet.removeAttribute('style');
  app.inert = false; bar.inert = false;
  sheet.removeAttribute('role'); sheet.removeAttribute('aria-modal'); sheet.removeAttribute('aria-label');
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}
function open(html: string, label = 'Fereastră') {
  const name = label.replace(/&#\d+;/g, '');
  const was = panel();
  const chained = !was && performance.now() - shut.at < 40;
  const same = !!was && sheet.getAttribute('aria-label') === name;
  const height = was?.offsetHeight ?? (chained ? shut.height : 0), scroll = same ? was?.scrollTop ?? 0 : 0;
  if (!was) opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (chained) document.querySelectorAll('.sheet-out').forEach((el) => el.remove());
  sheet.className = 'on';
  app.inert = true; bar.inert = true;
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', name);
  sheet.innerHTML = `<div class="sh" tabindex="-1"><i class="grab" aria-hidden="true"></i><button class="x" data-close aria-label="Închide">${ic('close')}</button>${html}</div>`;
  fitSheet();
  const now = panel();
  now?.focus({ preventScroll: true });
  if (same && now) now.scrollTop = scroll;
  else if (height) sheetSwap(now, height);
  else sheetIn(now);
  afterRender(sheet, !same);
  slideThumbs(sheet, !same);
}
/** The sheet stands on the keyboard, not behind it. */
function fitSheet() {
  const v = window.visualViewport;
  if (!v || !sheet.classList.contains('on')) return;
  sheet.style.setProperty('--vvt', `${Math.max(0, v.offsetTop)}px`);
  sheet.style.setProperty('--vvh', `${v.height}px`);
}
window.visualViewport?.addEventListener('resize', fitSheet);
window.visualViewport?.addEventListener('scroll', fitSheet);
dragSheet(sheet, close);

ctx.get = () => s; ctx.commit = commit; ctx.toast = toast; ctx.render = () => render(); ctx.open = open; ctx.close = close; ctx.today = () => localDate();
ctx.go = (t) => { tab = t; render(); };

// ---- the tabs: Acasă, the meal plan, the supplements, the reports, and everything else under Setări
type Main = 'azi' | 'mese' | 'supl' | 'corp' | 'fuel';
const TABS: (NavItem & { key: Main })[] = [
  { key: 'azi', label: 'Acasă', icon: 'home' }, { key: 'mese', label: 'Plan', icon: 'cloche' }, { key: 'supl', label: 'Suplimente', icon: 'pill' },
  { key: 'corp', label: 'Rapoarte', icon: 'chart' }, { key: 'fuel', label: 'Setări', icon: 'sliders' },
];
const nav = makeNav(TABS);
const home = (t: Tab): Main => TABS.find((x) => x.key === t)?.key ?? 'fuel';
const tabAt = (t: Tab) => TABS.findIndex((x) => x.key === home(t));

const VIEWS: Record<Tab, () => string> = {
  cicl: cycleTabHtml, cook: cookHtml, azi: todayHtml, supl: suplHtml, mese: mealsTab, fuel: fuelHtml, post: fastHtml, corp: bodyHtml,
  plan: () => `${back()}${planHtml()}`, glp1: glp1Html, pept: peptidesHtml, cjc: cjcHtml, chal: chalHtml, rxv: rxvHtml, carte: bookHtml,
};
const isTab = (v: string | undefined): v is Tab => v != null && Object.hasOwn(VIEWS, v);

addEventListener('bn:gold', () => nav.nod('azi'));
addEventListener('bn:weigh', () => nav.nod('corp'));
/** Food added since the last render gets a nod from the +. */
let eaten = { d: '', k: -1 };
function nodFood() {
  const d = localDate(), k = totals(dayMeals(s, d)).kcal;
  if (eaten.d === d && k > eaten.k + 1) nav.nod('add');
  eaten = { d, k };
}

// ---- the liquid follows the phone: off by default; turned on from Setări, where iOS asks for the permission
let tiltOn = false;
try { tiltOn = localStorage.getItem('bn:tilt') === '1'; } catch { /* storage blocked */ }
const onTilt = (e: DeviceOrientationEvent) => liquidLean(e.gamma ?? 0);
const keepTilt = (on: boolean) => { tiltOn = on; try { localStorage.setItem('bn:tilt', on ? '1' : '0'); } catch { /* storage blocked */ } };
if (tiltOn) addEventListener('deviceorientation', onTilt);
async function tiltToggle() {
  if (tiltOn) { keepTilt(false); removeEventListener('deviceorientation', onTilt); liquidLean(null); render(); return; }
  try {
    const ask: unknown = Reflect.get(DeviceOrientationEvent, 'requestPermission');
    if (typeof ask === 'function' && (await ask.call(DeviceOrientationEvent)) !== 'granted') { toast('Fără acces la mișcare: Setări, Safari, Mișcare și orientare.'); return; }
  } catch { toast('Telefonul nu a dat acces la mișcare.'); return; }
  keepTilt(true);
  addEventListener('deviceorientation', onTilt);
  render();
  toast('Înclină telefonul pe Acasă: apa rămâne dreaptă.');
}

// ---- the bar on top
/** The way back lives in the bar, and once the title has left the screen the bar carries it. */
let titleEl: HTMLElement | null = null;
function dressBar(main: HTMLElement | null) {
  const backBtn = main?.querySelector<HTMLElement>(':scope > .backbtn') ?? null;
  const name = document.createElement('b');
  name.setAttribute('aria-hidden', 'true');
  // Acasă names its bar by the day's number; the form and the morning gate open on the same tab, without it
  name.textContent = main?.querySelector(':scope > .hm') ? todayBar() : main?.querySelector('h1')?.textContent ?? '';
  main?.classList.toggle('under', !!backBtn && !main.querySelector(':scope > .hero, :scope > .hm'));
  bar.replaceChildren(...(backBtn ? [backBtn] : []), name);
  titleEl = main?.querySelector<HTMLElement>('.hm-n') ?? main?.querySelector<HTMLElement>('h1') ?? null;
  followBar();
}
function followBar() {
  bar.classList.toggle('on', !!titleEl?.isConnected && scrollY > 8 && titleEl.getBoundingClientRect().bottom < bar.offsetHeight - 6);
  document.querySelector<HTMLElement>('#app .hero')?.style.setProperty('--y', String(Math.min(400, scrollY)));
}
let scrolling = false;
addEventListener('scroll', () => { if (scrolling) return; scrolling = true; requestAnimationFrame(() => { scrolling = false; readTo(); followBar(); }); }, { passive: true });

// ---- drawing a screen
/** Set by a tap that shows other content on the same screen: from which side it comes, and whether it is another view
 *  (its blocks draw themselves) or the same one for another day (its bars move from where they were). */
let turn: { dir: number; anew: boolean } | null = null;
/** Set by a tap that changes only what a chart shows. */
let redraw = '';
const OTHER_VIEW = '[data-rpv], [data-sp-view], [data-f="cv"], [data-f="mic"], [data-g="view"], [data-cj="view"]';
const OTHER_CHART = ['[data-range]', '[data-mz]', '[data-mzp]'];
const OTHER_DAY = '[data-f="mday"], [data-f="mwk"], [data-f="wk"], [data-f="tday"], [data-az="today"], [data-fzday]';
function turnTo(el: HTMLElement): typeof turn {
  if (!el.matches(`${OTHER_VIEW}, ${OTHER_DAY}`)) return null;
  // another day of Acasă comes from its own side of the calendar, wherever it was tapped
  const day = el.dataset['az'] === 'today' ? ctx.today() : el.dataset['fzday'], shown = currentDate();
  if (day) return day === shown ? null : { dir: day < shown ? -1 : 1, anew: false };
  const row = [...(el.parentElement?.children ?? [])], on = row.findIndex((x) => x.classList.contains('on')), at = row.indexOf(el);
  return { dir: on < 0 ? (at ? 1 : -1) : Math.sign(at - on), anew: el.matches(OTHER_VIEW) };
}

/** What finds a control again after the screen is drawn anew: its own data. Empty when it carries none. */
const nameOf = (el: HTMLElement) => [...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${a.value.replace(/["\\]/g, '\\$&')}"]`).join('');
/** A redraw must not lose the keyboard's place: the same control is found again in the new markup. */
function focusKey(): string | null {
  const el = document.activeElement;
  if (!(el instanceof HTMLButtonElement) || !app.contains(el)) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const data = nameOf(el);
  return data ? `button${data}` : null;
}

function render() {
  // with no plan yet, or while the body data are being changed, the app is the setup form
  if (!s.profile || !s.plan || isEditing()) {
    nav.hide();
    const fresh = ctx.fresh;
    app.innerHTML = `<main>${setupHtml()}</main>`;
    const main = app.querySelector<HTMLElement>('main');
    dressBar(main);
    if (fresh) pageIn(main);
    afterRender(app, fresh); slideThumbs(app, fresh); setupBind();
    ctx.fresh = false;
    return;
  }
  // before the gate as well: a day on which only the gate was seen still keeps its own target
  freshFuel();
  syncFuel();
  if (gateOpen()) {
    nav.hide();
    const fresh = ctx.fresh;
    app.innerHTML = gateHtml();
    const main = app.querySelector<HTMLElement>('main');
    dressBar(main);
    if (fresh) { pageIn(main); ledSettle(main); }
    afterRender(app, fresh); weighBind(app);
    ctx.fresh = false;
    return;
  }
  kitchen();
  if (goalSync()) commit();
  if (tab === 'cicl' && !s.fuel.cycling) tab = 'azi';
  const fresh = ctx.fresh, swap = fresh ? null : turn, chart = redraw, focused = focusKey();
  turn = null;
  redraw = '';
  const settle = fresh || swap ? null : keepPlaces(app);
  // what was opened by a tap stays open when a tap elsewhere redraws the screen
  const unfolded = settle ? [...app.querySelectorAll<HTMLElement>('details[data-keep][open]:not(.closing)')].map((x) => x.dataset['keep'] ?? '') : [];
  app.innerHTML = `<main>${tabHero(tab)}${VIEWS[tab]()}</main>`;
  const main = app.querySelector<HTMLElement>('main');
  for (const key of unfolded) main?.querySelector(`details[data-keep="${CSS.escape(key)}"]`)?.setAttribute('open', '');
  dressBar(main);
  if (fresh) { pageIn(main); ledSettle(main); }
  // a day or a chapter opened from Acasă still belongs to Acasă: the lit tab is the one the way back leads to
  const up = bar.querySelector<HTMLElement>('.backbtn')?.dataset['tab'];
  nav.set(home(isTab(up) ? up : tab));
  nav.addTo(nextAddSlot());
  nodFood();
  afterRender(app, fresh || (swap?.anew ? (el) => !el.closest('.hero, .hm') : drawUnread(main)));
  slideThumbs(app, fresh);
  liquidBind(app, fresh);
  settle?.();
  if (swap) viewIn(main, swap.dir, swap.anew);
  if (chart) chartIn(main, chart);
  if (focused) app.querySelector<HTMLElement>(focused)?.focus({ preventScroll: true });
  if (tab === 'azi') { chapterCheck(); reviewBind(); }
  if (tab === 'corp') { bodyBind(); goalBind(); }
  fuelBind(); fastBind(); labsBind(); bookBind();
  ctx.fresh = false;
  autoMenu();
}

/** From one screen to another: sideways between tabs, deeper into a screen, or back out of it. */
function goTab(el: HTMLElement, to: Tab) {
  const from = tabAt(tab), at = tabAt(to);
  const dir = el.classList.contains('backbtn') ? -1 : at === from ? (el.closest('.nav') ? 0 : 1) : at > from ? 1 : -1;
  if (el.closest('.nav')) trail.clear();
  // A tab always leads to its first screen, also from deep inside it.
  if (to === 'fuel') { fuelHome(); if (el.dataset['sub']) fuelSub(el.dataset['sub']); }
  if (to === 'carte') bookHome();
  if (el.dataset['rxo']) rxOpen(el.dataset['rxo']);
  close();
  travel(el, dir, () => { tab = to; ctx.fresh = true; render(); scrollTo(0, 0); });
}

const trail = makeTrail();
const place = () => `${tab} ${app.querySelector('h1')?.textContent ?? ''}`;
/** Opens what was tapped. A way back leads to where that screen was left, and the photo into the picture it came from. */
function travel(el: HTMLElement, dir: number, paint: () => void) {
  const back = el.classList.contains('backbtn');
  let step: Step | null = null;
  if (!back && !el.closest('.nav')) trail.push({ place: place(), y: scrollY, tile: el.querySelector('.bk-ph') ? nameOf(el) : '' });
  glide(() => {
    paint();
    if (back) { step = trail.back(place()); scrollTo(0, step?.y ?? 0); }
  }, dir, el, () => (step?.tile ? app.querySelector<HTMLElement>(`${step.tile} > .bk-ph`) : null));
}

/** Taps that open a screen inside a tab, or lead back out of it. */
const DEEPER = '[data-f="sub"], [data-f="dd"], [data-f="tgo"], [data-f="dayopen"], [data-cyc="open"], [data-bkgo], [data-bk="list"], [data-bk^="ch:"], [data-edit], [data-cancel]';
const ACTIONS = [
  bodyFatAction, gateAction, suplAction, homeAction, showAction, rxvAction, bookAction, accountAction, chalAction, streakAction, photosAction, cookAction, cycleAction, goalAction, labsAction,
  stackAction, glp1Action, cjcAction, peptidesAction, fuelAction, fastAction, bodyAction, planAction, dataAction, todayAction, mineAction,
];
const act = (el: HTMLElement) => { if (!ACTIONS.some((run) => run(el))) logAction(el); };

document.addEventListener('click', (ev) => {
  if (!(ev.target instanceof Element)) return;
  const el = ev.target.closest<HTMLElement>('button, [data-close]');
  if (!el) {
    const box = ev.target.closest('summary')?.parentElement;
    if (box instanceof HTMLDetailsElement) { ev.preventDefault(); fold(box); return; }
    if (ev.target === sheet) close();
    return;
  }
  if (el.closest('#toast')) return;
  turn = turnTo(el);
  redraw = OTHER_CHART.find((x) => el.matches(x)) ?? '';
  if (el.dataset['close'] != null) { close(); return; }
  if (el.dataset['dockTilt'] != null) { void tiltToggle(); return; }
  if (el.dataset['forceUpdate'] != null) { void forceUpdate(['branded-data']); return; }
  if (isTab(el.dataset['tab'])) { goTab(el, el.dataset['tab']); return; }
  // out of a sheet as well: what it opens takes the whole screen
  if (el.matches(DEEPER)) { if (sheet.contains(el)) close(); travel(el, el.classList.contains('backbtn') ? -1 : 1, () => { ctx.fresh = true; act(el); }); return; }
  act(el);
});
// ---- a swipe turns the days of Acasă and of the plan, and the views of a screen
const VIEW_ROWS = [':scope > .dayrow', ':scope > .seg:has([data-rpv], [data-sp-view], [data-f="cv"], [data-g="view"], [data-cj="view"])'];
/** The control a tap on that side would have pressed; on Acasă, where the days are in a sheet, one made for it. */
function beside(dir: number): HTMLElement | null {
  const main = app.querySelector('main');
  if (!main || sheet.classList.contains('on')) return null;
  if (main.querySelector(':scope > .hm')) {
    const day = addDays(currentDate(), dir), today = ctx.today();
    if (day < addDays(today, -6) || day > addDays(today, 1)) return null;
    const b = document.createElement('button');
    b.dataset['fzday'] = day;
    return b;
  }
  const row = VIEW_ROWS.map((q) => main.querySelector(q)).find((x) => x != null), all = [...(row?.querySelectorAll<HTMLElement>(':scope > button') ?? [])];
  return all[all.findIndex((x) => x.classList.contains('on')) + dir] ?? null;
}
swipeAcross(app, { has: (dir) => beside(dir) != null, go: (dir) => { const el = beside(dir); if (!el) return; turn = turnTo(el); act(el); } });

document.addEventListener('change', (ev) => { if (ev.target instanceof HTMLInputElement && ev.target.type === 'checkbox' && ev.target.id !== TICK) haptic('light'); }, { capture: true });

document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (!(t instanceof HTMLInputElement)) return;
  logInput(t);
  cookInput(t);
  if (bookInput(t) || cjcInput(t)) return;
  if (photosInput(t)) return;
  if (t.type === 'range' && t.nextElementSibling && !t.closest('#ci')) t.nextElementSibling.textContent = t.value;
});

document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (!(t instanceof HTMLInputElement) || gateChange(t)) return;
  if (t.id === 'mfp' && t.files?.length) { await importMfp([...t.files]); t.value = ''; return; }
  if (t.id !== 'imp' || !t.files?.[0]) return;
  const text = await t.files[0].text();
  // the same file can be chosen again after it was corrected
  t.value = '';
  importBackup(text, (next) => { s = next; });
});

document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });

// The plan is checked once the morning gate is behind: its notice would cover the scale, and the weighing asked for
// there changes the answer anyway.
const autoPlan = (cause: 'day' | 'data' = 'day') => !!s.plan && !gateOpen() && planAuto(cause);
// An app left open overnight must not keep logging on yesterday, and one left open until the evening tells the day.
const wake = () => { if (document.visibilityState !== 'visible') return; const turned = followToday(); if (autoPlan()) return; if (turned || (tab === 'azi' && reviewTurned())) render(); };
document.addEventListener('visibilitychange', wake);
addEventListener('focus', wake);

// No zoom: iOS ignores user-scalable=no, so pinch is blocked here as well.
for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, (ev) => ev.preventDefault(), { passive: false });
document.addEventListener('touchmove', (ev) => {
  if (ev.touches.length > 1) { ev.preventDefault(); return; }
  // with a sheet open the page under it stays where it is
  const box = panel(), at = ev.target instanceof Element ? ev.target : null;
  if (box && ev.cancelable && !at?.closest('input[type="range"], [data-scroll], .ruler') && (!at || !box.contains(at) || box.scrollHeight <= box.clientHeight + 1)) ev.preventDefault();
}, { passive: false });
// 2026-11-28, the user: "elimină zoom-ul din aplicație". Two more ways iOS still zoomed:
// - a double tap: the second tap of a quick pair is taken from Safari and given back as a plain click, so fast taps
//   on − / + still count;
// - a field written smaller than 16 px: Safari zooms in on it when it gets the focus (the AI textarea was 13 px). The
//   size is raised before the focus, on the touch that leads to it.
const FIELD = 'input, textarea, select, [contenteditable]';
let lastTap = 0;
document.addEventListener('touchend', (ev) => {
  const now = ev.timeStamp, el = ev.target;
  if (el instanceof HTMLElement && ev.cancelable && ev.touches.length === 0 && now - lastTap < 350 && !el.closest(FIELD)) {
    ev.preventDefault();
    (el.closest<HTMLElement>('button, a, label, summary, [data-close]') ?? el).click();
  }
  lastTap = now;
}, { passive: false });
document.addEventListener('touchstart', (ev) => {
  const f = ev.target instanceof Element ? ev.target.closest<HTMLElement>(FIELD) : null;
  if (f && parseFloat(getComputedStyle(f).fontSize) < 16) f.style.fontSize = '16px';
}, { passive: true });

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  const reg = navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  // 2026-11-15: an iPhone home-screen app is resumed from memory, not launched again, so it never looked for a new
  // version (the user kept the old Carb tab). It now asks each time it comes back to the screen…
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg.then((r) => r.update()).catch(() => {}); });
  // …and when the new version has taken over, it reloads by itself, unless something is being typed or a sheet is open.
  const busy = () => sheet.childElementCount > 0 || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '');
  let waiting = false;
  const renew = () => {
    waiting = busy();
    if (waiting) toast('Versiune nouă instalată.', () => location.reload(), 'Reîncarcă');
    else location.reload();
  };
  // …or, when that word was missed, the next time the app comes back to the screen
  document.addEventListener('visibilitychange', () => { if (!document.hidden && waiting && !busy()) location.reload(); });
  // A launch takes the page from the network, so after a deploy it is already the new one: nothing to reload.
  const isNewest = async () => {
    const age = (name: string) => Number(name.split('-')[1]), [newest] = (await caches.keys()).filter((k) => k.startsWith('bn-')).sort((a, b) => age(b) - age(a));
    return newest != null && (await (await caches.open(newest)).match(import.meta.url)) != null;
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) void isNewest().catch(() => false).then((same) => { if (!same) afterOpening(renew); }); });
}

// the opening hides the first render, so the screen plays its entrance once more as it is uncovered
addEventListener('nx:opened', () => { ctx.fresh = true; render(); }, { once: true });

followToday();
if (s.profile && s.plan) trophyInit();
if (!autoPlan()) render();
// the film of the opening, over the finished screen; without it the name just lights up (index.html)
const splash = document.getElementById('splash');
if (splash) void import('./opening/play.ts').then((m) => m.play(splash, s.profile && s.plan ? dayFuel(ctx.today()) : null, s.weights)).catch(() => splash.dispatchEvent(new Event('nofilm')));
cloudInit((next) => { s = next; }, () => autoPlan('data'));
void bookRefresh();
