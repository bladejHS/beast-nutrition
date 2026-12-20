/* The morning gate (2026-12-14, the user: "vreau să îmi adaugi o perioadă de cântărit și de făcut poze, până nu le fac,
   nu pot intra în aplicație"). Every day the scale, every Monday also the three photos. Since 2026-12-15 it can be
   skipped for the day ("modifică totuși să pot accesa chiar dacă n-am adăugat kg sau pozele"). */
import { ctx, n1, parseNum } from '../app.ts';
import { POSES, posesOn, savePhoto, type Pose } from './photos.ts';
import { latestKg } from './state.ts';
import { planAuto } from './weekly.ts';

let day = '';
let taken = new Set<Pose>();
let ready = false;
const SKIP_KEY = 'beast-nutrition:gate-skip';

let skipped = '';
const skippedOn = (today: string) => { if (skipped === today) return true; try { return localStorage.getItem(SKIP_KEY) === today; } catch { return false; } };

export const isPhotoDay = (iso: string) => new Date(`${iso}T12:00:00`).getDay() === 1;

/** Reads which poses today already has; the gate waits for it on a photo day. */
function load(today: string) {
  if (day === today) return;
  day = today; ready = false; taken = new Set();
  if (!isPhotoDay(today)) { ready = true; return; }
  // without IndexedDB the photos cannot be kept, so they cannot be asked for either
  if (!('indexedDB' in window)) { taken = new Set(POSES.map(([k]) => k)); ready = true; return; }
  // a store that never answers must not hide the buttons: after 4 s they show, as if no photo were taken yet
  const late = setTimeout(() => { if (!ready && day === today) { ready = true; ctx.render(); } }, 4000);
  posesOn(today).then((p) => { taken = p; }, () => { taken = new Set(POSES.map(([k]) => k)); }).finally(() => { clearTimeout(late); ready = true; ctx.render(); });
}

export function gateOpen(): boolean {
  const s = ctx.get();
  const today = ctx.today();
  if (skippedOn(today)) return false;
  load(today);
  if (s.weights[today] == null) return true;
  return isPhotoDay(today) && (!ready || POSES.some(([k]) => !taken.has(k)));
}

export function gateHtml(): string {
  const s = ctx.get();
  const today = ctx.today();
  const weighed = s.weights[today] != null;
  const photoDay = isPhotoDay(today);
  const done = POSES.filter(([k]) => taken.has(k)).length;
  const weigh = weighed
    ? `<p class="gate-ok">Cântărit: ${n1(s.weights[today]!)} kg</p>`
    : `<p class="hint">Dimineața, după baie, pe același cântar.</p>
      <div class="amount"><button class="step" data-gate-step="-0.1" aria-label="Scade 100 de grame">−</button><label><span class="sr">Greutate în kilograme</span><input id="gatekg" type="text" inputmode="decimal" value="${n1(latestKg())}" autocomplete="off"></label><span class="unit">kg</span><button class="step" data-gate-step="0.1" aria-label="Crește cu 100 de grame">+</button></div>
      <button class="primary wide" data-gate-weigh>Salvează greutatea</button>`;
  const photos = !photoDay ? '' : `<section class="card"><h2>Pozele de luni</h2>
    <p class="hint">Față, profil și spate: aceeași lumină și același loc ca data trecută, telefonul la nivelul pieptului, de la 2–3 m.</p>
    ${ready ? `<div class="pp-add">${POSES.map(([k, l]) => `<label class="pp-b${taken.has(k) ? ' ok' : ''}"><input type="file" accept="image/*" data-gate-photo="${k}"><b>${l}</b><span class="pp-st">${taken.has(k) ? 'Făcută' : 'Fă poza'}</span></label>`).join('')}</div>
    <p class="hint">${done} din 3 făcute.</p>` : '<p class="hint">Se verifică pozele de azi…</p>'}</section>`;
  return `<main class="gate"><section class="card"><h1>Întâi cântarul${photoDay ? ' și pozele' : ''}</h1>
    <p>${photoDay ? 'Te cântărești și faci cele 3 poze' : 'Te cântărești'} înainte de restul zilei. Dacă nu poți acum, intră fără${photoDay ? ' ele' : ''} și le adaugi mai târziu din Corp.</p></section>
    <section class="card"><h2>Cântarul</h2>${weigh}</section>${photos}
    <button class="ghost wide" data-gate-skip>Intră fără ${weighed ? 'poze' : photoDay ? 'cântar și poze' : 'cântar'} azi</button></main>`;
}

export function gateAction(el: HTMLElement): boolean {
  const step = el.dataset['gateStep'];
  if (step) {
    const input = document.querySelector<HTMLInputElement>('#gatekg');
    if (input) input.value = n1(Math.round(((parseNum(input.value) || 0) + Number(step)) * 10) / 10);
    return true;
  }
  if (el.dataset['gateSkip'] != null) {
    skipped = ctx.today();
    try { localStorage.setItem(SKIP_KEY, skipped); } catch { /* private mode: skipped until the app is closed */ }
    ctx.render();
    return true;
  }
  if (el.dataset['gateWeigh'] == null) return false;
  const kg = parseNum(document.querySelector<HTMLInputElement>('#gatekg')?.value ?? '');
  if (!(kg > 30 && kg < 350)) { ctx.toast('Scrie greutatea în kilograme, de exemplu 82,5.'); return true; }
  const s = ctx.get();
  s.weights[ctx.today()] = kg;
  if (s.profile) s.profile.weightKg = kg;
  ctx.commit();
  // a weigh-in can close the week the check-in needs; the check-in's own toast then says what changed
  if (!planAuto(true)) { ctx.toast(`Greutate salvată: ${n1(kg)} kg.`); ctx.render(); }
  return true;
}

export function gateChange(t: HTMLInputElement): boolean {
  const k = POSES.find(([p]) => p === t.dataset['gatePhoto'])?.[0];
  if (!k) return false;
  const file = t.files?.[0];
  t.value = '';
  if (!file) return true;
  savePhoto(file, k).then(() => { taken.add(k); ctx.toast('Poză salvată.'); ctx.render(); },
    (e: unknown) => ctx.toast(e instanceof Error && e.message === 'image' ? 'Fișierul nu e o poză.' : 'Poza nu s-a putut salva: spațiul telefonului e plin?'));
  return true;
}
