/* Cartea (2026-12-23, the user: "vreau sa punctezi fiecare parte din carte si sa o adaugi in nutrix"): the lock, the
   nutrition chapters point by point, with the user's own numbers beside them and the way into the screen that applies
   each one, and the search. The content comes from the encrypted pack (logic/bookstore.ts), never from this code. */
import { afterRender, ctx, esc, type Tab } from '../app.ts';
import { keepWhole, plain, searchBook, type BookChapter, type BookItem, type BookPack, type BookSection } from '../logic/book.ts';
import { forget, refresh, savedPack, unlock } from '../logic/bookstore.ts';
import { bodyView } from './body.ts';
import { mineFor } from './bookmine.ts';
import { fuelHome, fuelSub } from './fuel.ts';
import { photo, photoHero } from './hero.ts';
import { ic } from './icons.ts';
import { ledHtml } from './led.ts';
import { back, ring, sect } from './parts.ts';
import { latestKg } from './state.ts';
import { suplView } from './supl.ts';

const PACK_URL = `${import.meta.env.BASE_URL}book.enc`;

type Screen = { k: 'list' } | { k: 'ch'; n: number; s: number | null };
let at: Screen = { k: 'list' };
let query = '';

/** The screens that link into a chapter: the way back leads there again. */
const ORIGIN = {
  azi: ['Acasă', 'data-tab="azi"'], plan: ['Planul meu', 'data-tab="plan"'], corp: ['Rapoarte', 'data-tab="corp"'],
  supl: ['Suplimente', 'data-tab="supl"'], water: ['Hidratare', 'data-tab="fuel" data-sub="water"'],
} as const;
type Origin = keyof typeof ORIGIN;
const isOrigin = (v: string | undefined): v is Origin => v != null && Object.hasOwn(ORIGIN, v);
let from: Origin | null = null;

/** Read from the phone the first time it is asked for, not at every start. */
let held: BookPack | null | undefined;
const pack = (): BookPack | null => (held === undefined ? (held = savedPack()) : held);
/** Unlocked on this phone: its pages can be linked to. */
export const bookOpen = (): boolean => pack() != null;

export function bookHome(): void { at = { k: 'list' }; from = null; }

const sections = (n: number) => (n === 1 ? 'o secțiune' : n % 100 > 0 && n % 100 < 20 ? `${n} secțiuni` : `${n} de secțiuni`);

/** The state of the book in a few words, for its photo in Setări. */
export function bookShort(): string {
  const p = pack();
  return p ? `${seenAll(p)} din ${sections(sectionsOf(p))}` : 'Se deschide cu cod';
}

/** A pack published since the last opening replaces the one on the phone. */
export async function bookRefresh(): Promise<void> {
  const next = await refresh(PACK_URL);
  if (next) held = next;
}

/* ── what each chapter looks like ── */
const PHOTO: Record<number, [string, string]> = { 2: ['berries', '50% 38%'], 3: ['scale', '50% 100%'], 5: ['prep', '50% 60%'], 14: ['steak', '50% 60%'], 16: ['plate', '50% 60%'] };
const ANY_PHOTO: [string, string] = ['flatlay', '50% 40%'];
const photoOf = (n: number) => PHOTO[n] ?? ANY_PHOTO;
/** The chapter's photo, small: on a tap it opens into the photo on top of the chapter (motion.ts, glide). */
const thumb = (n: number) => { const [name, pos] = photoOf(n); return `<i class="bk-ph" aria-hidden="true"><img src="${photo(name)}" alt="" loading="lazy" decoding="async" style="object-position:${pos}">${name === 'scale' ? ledHtml(latestKg()) : ''}</i>`; };

const printed = (p: string) => p.replace('-', '–');
const sectionId = (chapter: number, section: number) => `b${chapter}.${section}`;
const seenIn = (c: BookChapter) => { const read = ctx.get().read; return c.sections.filter((s) => read.includes(sectionId(c.n, s.i))).length; };
const seenAll = (p: BookPack) => p.chapters.reduce((a, c) => a + seenIn(c), 0);
const sectionsOf = (p: BookPack) => p.chapters.reduce((a, c) => a + c.sections.length, 0);
/** Chapter 14 is the nutrition chapter; the others add to it. */
const inOrder = (p: BookPack) => [...p.chapters].sort((a, b) => Number(b.n === 14) - Number(a.n === 14) || a.n - b.n);

export function bookHero(): string {
  const p = pack();
  if (p && at.k === 'ch') {
    const n = at.n, c = p.chapters.find((x) => x.n === n);
    if (c) {
      const [name, pos] = photoOf(c.n), [title = c.t, about = ''] = c.t.split(': ');
      return photoHero({ photo: name, pos, ...(name === 'scale' ? { led: latestKg() } : {}), kicker: `Capitolul ${c.n}, paginile ${printed(c.pages)}`, title, sub: `${about ? `${about.charAt(0).toUpperCase()}${about.slice(1)}. ` : ''}În carte: ${c.en}.` });
    }
  }
  if (!p) return photoHero({ photo: 'steak', pos: '50% 60%', title: 'The Muscle Ladder', sub: 'Cartea e încuiată pe acest telefon.' });
  return photoHero({ photo: 'flatlay', pos: '50% 0%', title: 'The Muscle Ladder', ...(seenAll(p) ? { big: { v: seenAll(p), unit: `din ${sections(sectionsOf(p))} deschise`, key: 'book' } } : {}), sub: 'Nutriția din carte, punct cu punct, cu cifrele tale lângă ea.' });
}

/* ── the lock ── */
const lockHtml = () => `<section class="bk-lock"><p>Aplicația e publică, cartea nu. De aceea capitolele de nutriție sunt publicate criptat și se deschid cu un cod, o singură dată pe telefon. Apoi merg și fără internet.</p>
  <form id="bk-unlock"><label class="field">Codul cărții<input name="code" type="text" class="bk-code" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></label>
    <button class="primary wide">Deschide cartea</button></form></section>`;

async function submitUnlock(form: HTMLFormElement): Promise<void> {
  const code = String(new FormData(form).get('code') ?? '');
  const button = form.querySelector('button');
  if (code.trim().length < 8) { ctx.toast('Scrie codul întreg.'); return; }
  if (button) { button.disabled = true; button.textContent = 'Se deschide…'; }
  try {
    const opened = await unlock(PACK_URL, code);
    held = opened.pack;
    ctx.fresh = true; ctx.render(); scrollTo(0, 0);
    ctx.toast(opened.kept ? 'Cartea e deschisă pe acest telefon.' : 'Cartea e deschisă, dar telefonul nu a putut-o păstra. Eliberează spațiu.');
  } catch (e) {
    ctx.toast(e instanceof Error ? e.message : 'Cartea nu s-a deschis.');
    if (button) { button.disabled = false; button.textContent = 'Deschide cartea'; }
  }
}

/* ── the chapters ── */
/** How far a chapter is: how much it holds, then how much of it was opened. */
function progress(c: BookChapter): { text: string; bar: string } {
  const seen = seenIn(c), all = c.sections.length;
  const text = seen === all ? 'deschis tot' : seen ? `${seen} din ${sections(all)} deschise` : sections(all);
  return { text: `Capitolul ${c.n}, ${text}`, bar: seen ? `<i class="track"><u data-bar="bk-${c.n}" data-to="${(seen / all).toFixed(3)}"></u></i>` : '' };
}
function chapterRow(c: BookChapter): string {
  const at = progress(c);
  return `<button class="row bk-ch" data-bk="ch:${c.n}">${thumb(c.n)}<span><b>${esc(c.t)}</b><small>${at.text}</small>${at.bar}</span><i class="chev" aria-hidden="true"></i></button>`;
}

/** The words of the query in a text, as places: [from, to). Empty when the plain text is not letter for letter as long. */
function placesOf(text: string, words: string[]): [number, number][] {
  const hay = plain(text), out: [number, number][] = [];
  if (hay.length !== text.length) return out;
  for (const w of words) for (let i = hay.indexOf(w); i >= 0; i = hay.indexOf(w, i + w.length)) out.push([i, i + w.length]);
  return out.sort((a, b) => a[0] - b[0]);
}
/** The part of a point around the first word that was found, with the words marked. */
function excerpt(text: string, words: string[]): string {
  const found = placesOf(text, words), first = found[0]?.[0] ?? 0, LONG = 170;
  const start = first > 90 ? text.indexOf(' ', first - 50) + 1 : 0;
  const last = text.length - start > LONG ? text.lastIndexOf(' ', start + LONG) : text.length, end = last > start ? last : text.length;
  let out = start ? '…' : '', from = start;
  for (const [a, b] of found) {
    if (a < from || b > end) continue;
    out += `${esc(text.slice(from, a))}<mark>${esc(text.slice(a, b))}</mark>`;
    from = b;
  }
  return `${out}${esc(text.slice(from, end))}${end < text.length ? '…' : ''}`;
}

function hitsHtml(p: BookPack): string {
  if (query.trim().length < 2) return '';
  const hits = searchBook(p, query), words = plain(query).split(/\s+/).filter((w) => w.length > 1);
  if (!hits.length) return '<p class="hint bk-none">Nimic găsit. Încearcă un cuvânt mai scurt.</p>';
  return `<div class="list">${hits.map((h) => `<button class="row bk-hit" data-bk="ch:${h.chapter}:${h.section}"><span><b>${esc(h.title)}</b><small>Capitolul ${h.chapter}</small><span class="ex">${excerpt(h.text, words)}</span></span></button>`).join('')}</div>`;
}

function listHtml(p: BookPack): string {
  const [main, ...rest] = inOrder(p);
  return `${back()}
  <label class="find">${ic('search')}<input type="search" data-bk-search value="${esc(query)}" placeholder="Caută: proteine, refeed, fibre" aria-label="Caută în carte" autocomplete="off"></label>
  <div id="bk-hits">${hitsHtml(p)}</div>
  <div id="bk-list" ${query.trim().length >= 2 ? 'hidden' : ''}>
    ${main ? `<button class="bk-top" data-bk="ch:${main.n}">${thumb(main.n)}<span><b>${esc(main.t)}</b><small>${progress(main).text}</small>${progress(main).bar}</span></button>` : ''}
    <div class="list">${rest.map(chapterRow).join('')}</div>
    <button class="ghost wide" data-bk="forget">Șterge cartea de pe acest telefon</button>
  </div>`;
}

/** A phone is narrow and the book's tables are not: one with long cells becomes a list, one row under the other; one
 *  with more columns than rows is turned on its side. */
function table(title: string, rows: string[][]): string {
  const cell = (x: string | undefined) => keepWhole(esc(x ?? '')).replace(/(\d(?:<\/span>)?) (kg|g|kcal|cm|ml)(?!\p{L})/gu, '$1\u00a0$2');
  const figure = (cls: string, inner: string) => `<figure class="bk-tbl ${cls}"><figcaption>${esc(title)}</figcaption>${inner}</figure>`;
  const [headRow = [], ...body] = rows, only = body[0];
  const tight = headRow.length > 5 && rows.every((r) => r.every((x) => x.length <= 4));
  const wide = headRow.reduce((a, _, k) => a + Math.max(...rows.map((r) => (r[k] ?? '').length)), 0);
  if (only && body.length === 1) return figure('', `<dl class="bk-dl">${headRow.map((h, k) => `<div><dt>${esc(h)}</dt><dd>${cell(only[k])}</dd></div>`).join('')}</dl>`);
  if (!tight && wide > 75 && body.length > headRow.length - 3) {
    return figure('', `<dl class="bk-dl">${body.map((r) => `<div><dt>${cell(r[0])}</dt>${r.slice(1).map((x, k) => `<dd>${headRow.length > 2 ? `<small>${esc(headRow[k + 1] ?? '')}</small>` : ''}<span>${cell(x)}</span></dd>`).join('')}</div>`).join('')}</dl>`);
  }
  const turned = !tight && headRow.length > 4 && body.length < 4;
  const [top = [], ...lines] = turned ? headRow.map((_, k) => rows.map((r) => r[k] ?? '')) : rows;
  return figure(tight ? 'tight' : '', `<div class="bk-scroll" data-scroll><table class="tbl"><thead><tr>${top.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${lines.map((r) => `<tr>${r.map((x, k) => (k ? `<td>${cell(x)}</td>` : `<th scope="row">${cell(x)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`);
}

/** Where a point of the book is applied in NUTRIX. */
const GO: Record<string, { label: string; tab: Tab; before?: () => void }> = {
  weekly: { label: 'Check-in', tab: 'corp', before: () => bodyView('ci') },
  reports: { label: 'Rapoarte', tab: 'corp', before: () => bodyView('kg') },
  body: { label: 'Rapoarte, la corp', tab: 'corp', before: () => bodyView('body') },
  plan: { label: 'Planul meu', tab: 'plan' }, home: { label: 'Acasă', tab: 'azi' }, meals: { label: 'Plan alimentar', tab: 'mese' },
  settings: { label: 'Setări', tab: 'fuel', before: () => fuelHome() },
  supplements: { label: 'Suplimente', tab: 'supl', before: () => suplView('tiers') },
  water: { label: 'Hidratare', tab: 'fuel', before: () => fuelSub('water') },
};

function item(i: BookItem): string {
  switch (i.k) {
    case 'p': return `<li>${esc(i.t)}</li>`;
    case 't': return table(i.t, i.rows);
    case 'n': return `<button class="row bk-app" data-bkgo="${esc(i.to)}"><span><b>Se aplică în ${esc(GO[i.to]?.label ?? 'Acasă')}</b><small>${esc(i.t)}</small></span><i class="chev" aria-hidden="true"></i></button>`;
  }
}

/** Points in a row share one list; tables and links stand between them. */
function items(list: BookItem[]): string {
  let out = '', open = false;
  for (const i of list) {
    if (i.k === 'p' && !open) { out += '<ul class="bk-p">'; open = true; }
    if (i.k !== 'p' && open) { out += '</ul>'; open = false; }
    out += item(i);
  }
  return open ? `${out}</ul>` : out;
}

/** Read or not yet, at the start of a section. */
const readMark = (id: string, on: boolean) => ring(`sec-${id}`, 0, on);

function chapterHtml(p: BookPack, n: number, openAt: number | null): string {
  const list = inOrder(p), i = list.findIndex((c) => c.n === n), c = list[i];
  if (!c) return `${back('Cartea', 'data-bk="list"')}<p class="hint">Capitolul nu există.</p>`;
  const read = ctx.get().read, open = openAt ?? c.sections[0]?.i, others = [list[i + 1], list[i - 1]].filter((x) => x != null);
  const section = (s: BookSection) => {
    const mine = mineFor(c.n, s.i), id = sectionId(c.n, s.i), page = /\d/.test(s.page) ? `, <span class="nb">p. ${esc(printed(s.page))}</span>` : '';
    // an open section is a read one, so its ring is on its way already
    return `<details class="sub bk-s" id="bk-s-${s.i}" data-sec="${id}" ${s.i === open ? 'open' : ''}><summary>${readMark(id, read.includes(id) || s.i === open)}<span><b>${esc(s.t)}</b><small>${esc(s.en)}${page}</small></span></summary>
      <div class="bk-b">${mine.length ? `<div class="bk-mine"><h3>La tine</h3>${mine.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}${items(s.items)}</div></details>`;
  };
  return `${from ? back(ORIGIN[from][0], ORIGIN[from][1]) : back('Cartea', 'data-bk="list"')}
  ${c.sections.length > 1 ? `<header class="pm-sec"><h2>${sections(c.sections.length).replace(/^o /, 'O ')}</h2><button class="lnk" data-bk="all">Deschide tot</button></header>` : ''}
  <div class="folds bk-secs">${c.sections.map(section).join('')}</div>
  ${others.length ? `${sect('Citește mai departe')}<div class="list">${others.map(chapterRow).join('')}</div>` : ''}`;
}

export function bookHtml(): string {
  const p = pack();
  if (!p) return `${from ? back(ORIGIN[from][0], ORIGIN[from][1]) : back()}${lockHtml()}`;
  return at.k === 'ch' ? chapterHtml(p, at.n, at.s) : listHtml(p);
}

/** A way into a chapter from the screen that applies it; nothing while the book is locked. */
export const bookCard = (n: number, section: number, text: string, origin: Origin): string => (pack()
  ? `<div class="list"><button class="row bk-card" data-bk="ch:${n}:${section}" data-bk-from="${origin}">${thumb(n)}<span><small>Din carte, capitolul ${n}</small><b>${esc(text)}</b></span><i class="chev" aria-hidden="true"></i></button></div>` : '');

/* ── taps, typing, opening ── */
function goTo(next: Screen, origin: Origin | null): void {
  at = next; from = origin;
  ctx.fresh = true; ctx.go('carte'); scrollTo(0, 0);
  if (next.k !== 'ch') return;
  if (next.s) document.getElementById(`bk-s-${next.s}`)?.scrollIntoView({ block: 'start' });
}

function forgetBook(): void {
  const again = forget();
  held = null;
  bookHome(); ctx.fresh = true; ctx.render(); scrollTo(0, 0);
  ctx.toast('Cartea a fost ștearsă de pe acest telefon.', () => { again(); held = savedPack(); ctx.fresh = true; ctx.render(); });
}

export function bookAction(el: HTMLElement): boolean {
  const go = el.dataset['bkgo'];
  if (go != null) {
    const to = GO[go];
    to?.before?.();
    ctx.fresh = true; ctx.go(to?.tab ?? 'azi'); scrollTo(0, 0);
    return true;
  }
  const v = el.dataset['bk'];
  if (v == null) return false;
  const [kind, n = '', s] = v.split(':');
  const origin = el.dataset['bkFrom'];
  if (kind === 'list') goTo({ k: 'list' }, null);
  if (kind === 'ch') goTo({ k: 'ch', n: Number(n), s: s == null ? null : Number(s) }, isOrigin(origin) ? origin : null);
  if (kind === 'all') {
    const all = [...document.querySelectorAll<HTMLDetailsElement>('.bk-s')], open = all.some((d) => !d.open);
    for (const d of all) d.open = open;
    el.textContent = open ? 'Închide tot' : 'Deschide tot';
  }
  if (kind === 'forget') forgetBook();
  return true;
}

/** The search answers in place, so the keyboard and the cursor stay where they are. */
export function bookInput(t: HTMLInputElement): boolean {
  if (t.dataset['bkSearch'] == null) return false;
  query = t.value;
  const p = pack(), hits = document.getElementById('bk-hits');
  if (p && hits) hits.innerHTML = hitsHtml(p);
  document.getElementById('bk-list')?.toggleAttribute('hidden', query.trim().length >= 2);
  return true;
}

function markRead(ids: string[]): void {
  const s = ctx.get(), fresh = ids.filter((id) => id && !s.read.includes(id));
  if (!fresh.length) return;
  s.read = [...s.read, ...fresh];
  ctx.commit();
}

export function bookBind(): void {
  const form = document.querySelector<HTMLFormElement>('#bk-unlock');
  form?.addEventListener('submit', (ev) => { ev.preventDefault(); void submitUnlock(form); });
  document.querySelectorAll<HTMLDetailsElement>('details.bk-s').forEach((d) => {
    d.addEventListener('toggle', () => {
      if (!d.open) return;
      const id = d.dataset['sec'] ?? '', mark = d.querySelector('summary > .ring:not(.done)');
      if (mark) { mark.outerHTML = readMark(id, true); afterRender(d, false); }
      markRead([id]);
    });
  });
}
