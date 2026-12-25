/* The morning gate (2026-12-14, the user: "vreau să îmi adaugi o perioadă de cântărit și de făcut poze, până nu le fac,
   nu pot intra în aplicație"). Every day the scale, every Monday also the three photos. Since 2026-12-15 it can be
   skipped for the day ("modifică totuși să pot accesa chiar dacă n-am adăugat kg sau pozele"). */
import { ctx, n1 } from '../app.ts';
import { photoHero } from './hero.ts';
import { glide } from './motion.ts';
import { longDay, ring, sect } from './parts.ts';
import { poseButtons, POSES, posesOn, savePhoto, type Pose } from './photos.ts';
import { planAuto } from './weekly.ts';
import { dialled, saveWeight, weighBox } from './weigh.ts';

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
  const today = ctx.today(), kg = ctx.get().weights[today], photoDay = isPhotoDay(today);
  const without = kg != null ? 'poze' : photoDay ? 'cântar și poze' : 'cântar';
  return `<main class="gate">${photoHero({ photo: 'scale', pos: '50% 100%', led: dialled(), kicker: longDay(today), title: photoDay ? 'Întâi cântarul și pozele' : 'Întâi cântarul', sub: 'Dimineața, după baie, pe același cântar.' })}
    ${kg == null
      ? `<section class="gate-w">${weighBox('gatekg')}<button class="primary wide" data-gate-weigh>Salvează greutatea</button></section>`
      : `<section class="gate-ok">${ring('gate-kg', 1, true)}<p><b>${n1(kg)} kg</b><span>Cântărit azi</span></p></section>`}
    ${photoDay ? `<section>${sect('Pozele de luni')}<p class="hint">Față, profil și spate, în aceeași lumină și în același loc ca data trecută, cu telefonul la nivelul pieptului, de la 2–3 m.</p>${ready ? poseButtons('data-gate-photo', (k) => taken.has(k)) : '<p class="hint" role="status">Se verifică pozele de azi…</p>'}</section>` : ''}
    <p class="gate-skip"><button class="lnk" data-gate-skip>Intră fără ${without} azi</button></p></main>`;
}

/** Past the gate: Acasă opens like any other screen. */
const enter = () => glide(() => { ctx.fresh = true; if (!planAuto()) ctx.render(); scrollTo(0, 0); }, 1);

export function gateAction(el: HTMLElement): boolean {
  if (el.dataset['gateSkip'] != null) {
    skipped = ctx.today();
    try { localStorage.setItem(SKIP_KEY, skipped); } catch { /* private mode: skipped until the app is closed */ }
    enter();
    return true;
  }
  if (el.dataset['gateWeigh'] == null) return false;
  saveWeight(document.querySelector<HTMLInputElement>('#gatekg')?.value ?? '', () => { scrollTo(0, 0); return !gateOpen(); });
  return true;
}

export function gateChange(t: HTMLInputElement): boolean {
  const k = POSES.find(([p]) => p === t.dataset['gatePhoto'])?.[0];
  if (!k) return false;
  const file = t.files?.[0];
  t.value = '';
  if (!file) return true;
  savePhoto(file, k).then(() => { taken.add(k); if (gateOpen()) ctx.render(); else enter(); ctx.toast('Poză salvată.'); },
    (e: unknown) => ctx.toast(e instanceof Error && e.message === 'image' ? 'Fișierul nu e o poză.' : 'Poza nu s-a putut salva: spațiul telefonului e plin?'));
  return true;
}
