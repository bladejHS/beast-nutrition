/* Progress photos (2026-11-16, the user: the photos from the side, the front and the back, and to compare them with
   the last ones taken). Each photo carries its pose; the comparison puts this pose's latest photo against an earlier
   one, with a slider across the two or side by side, and the weight of each day under it. The pictures stay in this
   browser's IndexedDB ('bn-photos'), as before; they are not in the backup. */
import { ctx, de, esc, n1 } from '../app.ts';
import { ic } from './icons.ts';
import { slideThumbs } from './motion.ts';
import { outline, type Pose } from './outline.ts';
import { sect } from './parts.ts';

export type { Pose };
/** The morning gate asks for the three photos on Mondays (gate.ts). */
export const isPhotoDay = (iso: string) => new Date(`${iso}T12:00:00`).getDay() === 1;
export const POSES: Array<[Pose, string]> = [['front', 'Față'], ['side', 'Profil'], ['back', 'Spate']];
const POSE_NAME: Record<Pose, string> = { front: 'Față', side: 'Profil', back: 'Spate' };
const poseOf = (v: string | undefined): Pose => POSES.find(([k]) => k === v)?.[0] ?? 'front';

interface Photo { id: string; url: string; pose?: Pose }
const dateOf = (p: Photo) => p.id.slice(0, 10);

const db = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('bn-photos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function put(p: Photo) {
  const d = await db();
  await new Promise((res, rej) => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').put(p); t.oncomplete = res; t.onerror = rej; });
}
async function drop(id: string) {
  const d = await db();
  await new Promise((res, rej) => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').delete(id); t.oncomplete = res; t.onerror = rej; });
}
async function all(): Promise<Photo[]> {
  const d = await db();
  return new Promise((res, rej) => { const r = d.transaction('p').objectStore('p').getAll(); r.onsuccess = () => { const list: Photo[] = r.result; res(list.sort((a, b) => a.id.localeCompare(b.id))); }; r.onerror = rej; });
}

/** The poses already taken on that day. */
export async function posesOn(day: string): Promise<Set<Pose>> {
  return new Set((await all()).filter((p) => dateOf(p) === day).map((p) => p.pose ?? 'front'));
}

/** Shrinks the picture and stores it as today's photo of that pose. */
export function savePhoto(file: File, k: Pose): Promise<Photo> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      // 1080 px on the long side: enough to see the change, small enough for the phone's storage
      const scale = Math.min(1, 1080 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      const p: Photo = { id: `${ctx.today()}-${Date.now()}`, url: c.toDataURL('image/jpeg', 0.82), pose: k };
      put(p).then(() => resolve(p), () => reject(new Error('storage')));
    };
    img.onerror = () => reject(new Error('image'));
    img.src = URL.createObjectURL(file);
  });
}

let photos: Photo[] = [];
let pose: Pose = 'front';
let vs = '';
let mode: 'slide' | 'side' = 'slide';
let cut = 50;

const dayRo = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
/** The weighing of that day, or the closest one before it. */
function kgOn(d: string): number | null {
  const w = ctx.get().weights;
  const k = Object.keys(w).filter((x) => x <= d).sort().at(-1);
  return k ? w[k] ?? null : null;
}

/** The three pictures to take, as three frames; `done` are already on the phone. */
export const poseButtons = (attr: string, done: (k: Pose) => boolean) => `<div class="poses">${POSES.map(([k, l]) => `<label class="${done(k) ? 'ok' : ''}" data-pose="${k}"><input type="file" accept="image/*" ${attr}="${k}">${outline(k)}<b>${l}</b><span>${done(k) ? 'Făcută azi' : 'Adaugă'}</span></label>`).join('')}</div>`;

/** The card's frame; the photos fill it after they load (photosBind). */
export function photosCard(): string {
  return `${sect('Poze de progres')}<section class="pose-card">
    <p class="hint">Lunea dimineața, în același loc și în aceeași lumină, cu telefonul la nivelul pieptului.</p>
    ${poseButtons('data-pp-file', () => false)}
    <div id="pp"><p class="hint">Se încarcă pozele…</p></div>
    <p class="hint">Pozele stau doar pe acest telefon și nu intră în backup.</p></section>`;
}

function paint() {
  const box = document.querySelector('#pp');
  if (!box) return;
  const today = ctx.today();
  document.querySelectorAll<HTMLElement>('.pose-card .poses > label').forEach((b) => {
    const k = poseOf(b.dataset['pose']), has = photos.some((p) => p.pose === k && dateOf(p) === today);
    b.classList.toggle('ok', has);
    const word = b.querySelector('span');
    if (word) word.textContent = has ? 'Făcută azi' : 'Adaugă';
  });
  const dates = [...new Set(photos.map(dateOf))].sort().reverse();
  const missing = POSES.filter(([k]) => !photos.some((p) => (p.pose ?? 'front') === k && dateOf(p) === today)).map(([, l]) => l.toLowerCase());
  const asked = missing.length > 0 && (isPhotoDay(today) || dates[0] === today);
  const untilMonday = 7 - (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
  const mine = photos.filter((p) => (p.pose ?? 'front') === pose);
  const now = mine.at(-1);
  const older = mine.filter((p) => now && dateOf(p) < dateOf(now));
  const before = older.find((p) => dateOf(p) === vs) ?? older.at(-1);
  if (before) vs = dateOf(before);
  const kgA = before ? kgOn(dateOf(before)) : null, kgB = now ? kgOn(dateOf(now)) : null;
  const diff = kgA != null && kgB != null ? kgB - kgA : null;
  const days = before && now ? Math.round((Date.parse(dateOf(now)) - Date.parse(dateOf(before))) / 864e5) : 0;
  const tabs = `<div class="seg">${POSES.map(([k, l]) => `<button data-pp-pose="${k}" class="${k === pose ? 'on' : ''}" aria-pressed="${k === pose}">${l}</button>`).join('')}</div>`;
  const under = (p: Photo, kg: number | null) => `${esc(dayRo(dateOf(p)))}${kg != null ? `, ${n1(kg)} kg` : ''}`;
  let cmp = '';
  if (!now) cmp = `<p class="hint">Nicio poză din ${POSE_NAME[pose].toLowerCase()} încă. Prima devine punctul de plecare.</p>`;
  else if (!before) cmp = `<figure class="pose-one"><img src="${now.url}" alt="${POSE_NAME[pose]}, ${esc(dayRo(dateOf(now)))}"><figcaption>${under(now, kgB)}</figcaption></figure><p class="hint">Punctul de plecare. Comparația apare la următoarea poză din ${POSE_NAME[pose].toLowerCase()}.</p>`;
  else {
    const cap = (p: Photo, kg: number | null, name: string) => `<figcaption><b>${name}</b>${under(p, kg)}</figcaption>`;
    cmp = `${mode === 'slide'
      ? `<div class="cmp" style="--x:${cut}%"><img src="${before.url}" alt="Înainte, ${esc(dayRo(dateOf(before)))}"><img class="over" src="${now.url}" alt="Acum, ${esc(dayRo(dateOf(now)))}"><i class="cut" aria-hidden="true">${ic('swap')}</i>
          <input type="range" min="0" max="100" value="${cut}" data-pp-cut aria-label="Glisează între înainte și acum"></div>
        <div class="cmp-t"><p><b>Înainte</b>${under(before, kgA)}</p><p><b>Acum</b>${under(now, kgB)}</p></div>`
      : `<div class="duo"><figure><img src="${before.url}" alt="Înainte">${cap(before, kgA, 'Înainte')}</figure><figure><img src="${now.url}" alt="Acum">${cap(now, kgB, 'Acum')}</figure></div>`}
      <p class="coach">${days === 1 ? 'O zi' : `${days} ${de(days)}zile`} între ele${diff != null ? `, ${Math.abs(diff) < 0.05 ? 'aceeași greutate' : `${diff < 0 ? '−' : '+'}${n1(Math.abs(diff))} kg`}` : ''}</p>
      <div class="seg"><button data-pp-mode="slide" class="${mode === 'slide' ? 'on' : ''}" aria-pressed="${mode === 'slide'}">Una peste alta</button><button data-pp-mode="side" class="${mode === 'side' ? 'on' : ''}" aria-pressed="${mode === 'side'}">Alăturate</button></div>
      ${older.length > 1 ? `<h3>Compară cu</h3><div class="chips strip">${older.slice().reverse().map((p) => `<button data-pp-vs="${dateOf(p)}" class="${dateOf(p) === vs ? 'on' : ''}" aria-pressed="${dateOf(p) === vs}">${esc(dayRo(dateOf(p)))}</button>`).join('')}</div>` : ''}`;
  }
  const sessions = dates.map((d) => { const kg = kgOn(d); return `<div class="series"><p><b>${esc(dayRo(d))}</b>${kg != null ? `, ${n1(kg)} kg` : ''}</p><div>${POSES.map(([k, l]) => {
    const p = photos.filter((x) => dateOf(x) === d && (x.pose ?? 'front') === k).at(-1);
    return p ? `<figure><img src="${p.url}" alt="${l}, ${esc(dayRo(d))}" loading="lazy"><button class="xs" data-pp-del="${esc(p.id)}" aria-label="Șterge poza ${l} din ${esc(dayRo(d))}">${ic('close')}</button></figure>` : `<figure class="none">${outline(k)}</figure>`;
  }).join('')}</div></div>`; }).join('');
  box.innerHTML = `${dates.length ? `<p class="hint">${asked ? `Pentru seria de azi mai lipsesc: ${missing.join(', ')}.` : `Următoarea serie: luni, ${untilMonday === 1 ? 'adică mâine' : `peste ${untilMonday} zile`}.`}</p>` : ''}
    ${tabs}${cmp}
    ${dates.length ? `<details class="sub"><summary>Toate seriile<small>${dates.length}</small></summary>${sessions}</details>` : ''}`;
  slideThumbs(box, false);
}

/** Loads the photos after the card is on screen, and wires the three file inputs. */
export function photosBind() {
  if (!document.querySelector('#pp') || !('indexedDB' in window)) return;
  void all().then((l) => { photos = l; paint(); }).catch(() => { const b = document.querySelector('#pp'); if (b) b.innerHTML = '<p class="hint">Pozele nu s-au putut citi în acest browser.</p>'; });
  document.querySelectorAll<HTMLInputElement>('[data-pp-file]').forEach((input) => input.addEventListener('change', () => {
    const file = input.files?.[0];
    const k = poseOf(input.dataset['ppFile']);
    input.value = '';
    if (!file) return;
    savePhoto(file, k).then((p) => { photos.push(p); pose = k; vs = ''; paint(); ctx.toast(`Poza din ${POSE_NAME[k].toLowerCase()} salvată.`); },
      (e: unknown) => ctx.toast(e instanceof Error && e.message === 'image' ? 'Fișierul nu e o poză.' : 'Poza nu s-a putut salva: spațiul telefonului e plin?'));
  }));
}

export function photosAction(el: HTMLElement): boolean {
  const d = el.dataset;
  if (d['ppPose']) { pose = poseOf(d['ppPose']); vs = ''; paint(); return true; }
  if (d['ppMode']) { mode = d['ppMode'] === 'side' ? 'side' : 'slide'; paint(); return true; }
  if (d['ppVs']) { vs = d['ppVs']; paint(); return true; }
  if (d['ppDel']) {
    const id = d['ppDel'], gone = photos.find((p) => p.id === id);
    const failed = () => ctx.toast('Nu a mers: spațiul telefonului e plin?');
    drop(id).then(() => {
      photos = photos.filter((p) => p.id !== id);
      paint();
      ctx.toast('Poză ștearsă.', gone && (() => { put(gone).then(() => { photos = [...photos, gone].sort((a, b) => a.id.localeCompare(b.id)); paint(); }, failed); }));
    }, failed);
    return true;
  }
  return false;
}

/** The slider between before and now: moves the line without redrawing the photos. */
export function photosInput(t: HTMLInputElement): boolean {
  if (t.dataset['ppCut'] == null) return false;
  cut = Number(t.value);
  t.closest<HTMLElement>('.cmp')?.style.setProperty('--x', `${cut}%`);
  return true;
}
