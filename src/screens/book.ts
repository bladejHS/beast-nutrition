/* Cartea (2026-12-23, the user: "vreau sa punctezi fiecare parte din carte si sa o adaugi in nutrix"): the lock, the
   nutrition chapters point by point, with the user's own numbers beside them and the way into the screen that applies
   each one, and the search. The content comes from the encrypted pack (logic/bookstore.ts), never from this code. */
import { ctx, esc, type Tab } from '../app.ts';
import { keepWhole, searchBook, type BookChapter, type BookItem, type BookPack, type BookSection } from '../logic/book.ts';
import { forget, refresh, savedPack, unlock } from '../logic/bookstore.ts';
import { bodyView } from './body.ts';
import { mineFor } from './bookmine.ts';
import { emHero } from './ember.ts';
import { fuelHome, fuelSub } from './fuel.ts';
import { back } from './parts.ts';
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

export function bookHome(): void { at = { k: 'list' }; from = null; }

/** The state of the book in one line, for Setări. */
export function bookLine(): string {
  const p = pack();
  if (!p) return 'Încuiată: se deschide o singură dată, cu codul tău';
  return `Capitolele de nutriție, punct cu punct · ${seenAll(p)} din ${sectionsOf(p)} secțiuni deschise`;
}

/** A pack published since the last opening replaces the one on the phone. */
export async function bookRefresh(): Promise<void> {
  const next = await refresh(PACK_URL);
  if (next) held = next;
}

/* ── what each chapter looks like ── */
const PHOTO: Record<number, [string, string]> = { 2: ['berries', '50% 45%'], 3: ['scale', '50% 100%'], 5: ['prep', '50% 5%'], 14: ['steak', '50% 60%'] };
const ANY_PHOTO: [string, string] = ['flatlay', '50% 40%'];

const printed = (p: string) => p.replace('-', '–');
const chapterRef = (c: BookChapter) => `Capitolul ${c.n} · p. ${printed(c.pages)}`;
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
    if (c) { const [photo, pos] = PHOTO[c.n] ?? ANY_PHOTO; return emHero({ photo, pos, kicker: chapterRef(c), title: c.t, sub: c.en }); }
  }
  if (!p) return emHero({ photo: 'steak', pos: '50% 60%', kicker: 'The Muscle Ladder', title: 'Cartea', sub: 'Încuiată pe acest telefon.' });
  return emHero({ photo: 'steak', pos: '50% 60%', kicker: 'The Muscle Ladder', title: 'Cartea', big: { v: seenAll(p), unit: `din ${sectionsOf(p)} secțiuni deschise`, key: 'book' }, sub: 'Punct cu punct, cu cifrele tale lângă ele.' });
}

/* ── the lock ── */
const lockHtml = () => `<section class="card bk-lock"><h2>Cartea e încuiată pe acest telefon</h2>
  <p>Aplicația e publică, cartea nu. De aceea capitolele de nutriție sunt publicate criptat și se deschid cu un cod, o singură dată pe telefon. Apoi merg și fără internet.</p>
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
function chapterRow(c: BookChapter): string {
  const seen = seenIn(c), all = c.sections.length;
  return `<button class="row bk-ch${seen === all ? ' read' : ''}" data-bk="ch:${c.n}"><i class="bk-n">${c.n}</i><span><b>${esc(c.t)}</b><small>${esc(c.en)}</small><i class="bk-mini"><u style="--v:${((seen / all) * 100).toFixed(1)}%"></u></i></span><em>${seen}/${all}</em></button>`;
}

function hitsHtml(p: BookPack): string {
  if (query.trim().length < 2) return '';
  const hits = searchBook(p, query);
  if (!hits.length) return '<p class="hint bk-none">Nimic găsit. Încearcă un cuvânt mai scurt.</p>';
  return `<div class="list">${hits.map((h) => `<button class="row bk-hit" data-bk="ch:${h.chapter}:${h.section}"><span><b>${esc(h.title)}</b><small>Capitolul ${h.chapter}</small><em>${esc(h.text.length > 170 ? `${h.text.slice(0, 168)}…` : h.text)}</em></span></button>`).join('')}</div>`;
}

function listHtml(p: BookPack): string {
  const searching = query.trim().length >= 2;
  return `${back()}
  <label class="bk-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input type="search" data-bk-search value="${esc(query)}" placeholder="Caută: proteine, refeed, fibre" aria-label="Caută în carte" autocomplete="off"></label>
  <div id="bk-hits">${hitsHtml(p)}</div>
  <div id="bk-list" class="${searching ? 'off' : ''}">
    <div class="list">${inOrder(p).map(chapterRow).join('')}</div>
    <button class="ghost wide" data-bk="forget">Șterge cartea de pe acest telefon</button>
  </div>`;
}

const table = (title: string, rows: string[][]) => {
  const [headRow = [], ...body] = rows;
  // a week at a glance: cells this short need no room of their own, so the whole row fits the phone
  const tight = headRow.length > 5 && rows.every((r) => r.every((x) => x.length <= 4));
  return `<figure class="bk-tbl${tight ? ' tight' : headRow.length > 4 ? ' many' : ''}"><figcaption>${esc(title)}</figcaption><div class="bk-scroll"><table><thead><tr>${headRow.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((x) => `<td>${keepWhole(esc(x))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></figure>`;
};

/** Where a point of the book is applied in NUTRIX. */
const GO: Record<string, { label: string; tab: Tab; before?: () => void }> = {
  weekly: { label: 'Check-in', tab: 'corp', before: () => bodyView('ci') },
  reports: { label: 'Rapoarte', tab: 'corp', before: () => bodyView('kg') },
  body: { label: 'Rapoarte, corp', tab: 'corp', before: () => bodyView('body') },
  plan: { label: 'Planul meu', tab: 'plan' }, home: { label: 'Acasă', tab: 'azi' }, meals: { label: 'Plan alimentar', tab: 'mese' },
  settings: { label: 'Setări', tab: 'fuel', before: () => fuelHome() },
  supplements: { label: 'Suplimente', tab: 'supl', before: () => suplView('tiers') },
  water: { label: 'Hidratare', tab: 'fuel', before: () => fuelSub('water') },
};

function item(i: BookItem): string {
  switch (i.k) {
    case 'p': return `<li>${esc(i.t)}</li>`;
    case 't': return table(i.t, i.rows);
    case 'n': return `<button class="bk-app" data-bkgo="${esc(i.to)}"><span>În NUTRIX · ${esc(GO[i.to]?.label ?? 'Acasă')}</span>${esc(i.t)}</button>`;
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

function chapterHtml(p: BookPack, n: number, openAt: number | null): string {
  const list = inOrder(p), i = list.findIndex((c) => c.n === n), c = list[i];
  if (!c) return `${back('Cartea', 'data-bk="list"')}<p class="hint">Capitolul nu există.</p>`;
  const prev = list[i - 1], next = list[i + 1], open = openAt ?? c.sections[0]?.i;
  const section = (s: BookSection) => {
    const mine = mineFor(c.n, s.i);
    return `<details class="card bk-s" id="bk-s-${s.i}" data-sec="${sectionId(c.n, s.i)}" ${s.i === open ? 'open' : ''}><summary><span><b>${esc(s.t)}</b><small>${esc(s.en)}${/\d/.test(s.page) ? ` · p. ${esc(printed(s.page))}` : ''}</small></span>${mine.length ? '<i class="bk-me">La tine</i>' : ''}</summary>
      <div class="bk-b">${mine.length ? `<div class="bk-mine"><span>La tine</span>${mine.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}${items(s.items)}</div></details>`;
  };
  return `${from ? back(ORIGIN[from][0], ORIGIN[from][1]) : back('Cartea', 'data-bk="list"')}
  ${c.sections.length > 1 ? `<div class="bk-bar"><span class="hint">${c.sections.length} secțiuni</span><button class="ghost" data-bk="all">Deschide toate</button></div>` : ''}
  ${c.sections.map(section).join('')}
  <nav class="bk-pager" aria-label="Capitole">${prev ? `<button class="ghost" data-bk="ch:${prev.n}">‹ ${esc(prev.t)}</button>` : '<span></span>'}${next ? `<button class="ghost" data-bk="ch:${next.n}">${esc(next.t)} ›</button>` : '<span></span>'}</nav>`;
}

export function bookHtml(): string {
  const p = pack();
  if (!p) return `${from ? back(ORIGIN[from][0], ORIGIN[from][1]) : back()}${lockHtml()}`;
  return at.k === 'ch' ? chapterHtml(p, at.n, at.s) : listHtml(p);
}

/** A way into a chapter from the screen that applies it; nothing while the book is locked. */
export const bookCard = (n: number, section: number, text: string, origin: Origin): string => (pack()
  ? `<button class="card bk-card" data-bk="ch:${n}:${section}" data-bk-from="${origin}"><small class="bk-k">Din carte · capitolul ${n}</small><b>${esc(text)}</b></button>` : '');

/* ── taps, typing, opening ── */
function goTo(next: Screen, origin: Origin | null): void {
  at = next; from = origin;
  ctx.fresh = true; ctx.go('carte'); scrollTo(0, 0);
  if (next.k === 'ch' && next.s) document.getElementById(`bk-s-${next.s}`)?.scrollIntoView({ block: 'start' });
}

function forgetBook(): void {
  const again = forget();
  held = null;
  bookHome(); ctx.fresh = true; ctx.render(); scrollTo(0, 0);
  ctx.toast('Cartea a fost ștearsă de pe acest telefon.', () => { again(); held = savedPack(); ctx.render(); });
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
    el.textContent = open ? 'Închide toate' : 'Deschide toate';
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
  document.getElementById('bk-list')?.classList.toggle('off', query.trim().length >= 2);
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
  document.querySelectorAll<HTMLDetailsElement>('details.bk-s').forEach((d) => d.addEventListener('toggle', () => { if (d.open) markRead([d.dataset['sec'] ?? '']); }));
}
