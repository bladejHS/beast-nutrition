/* Loading the work roster (2026-11-28): a photo of the printed month, the row with the user's name read by the phone
   itself, checked on a calendar where any day can be corrected with a tap, then written as the days' shifts; the meal
   plan of those days is redone on the new hours. The codes can also be typed.
   Each day is a small clock of 24 hours: the arc is the shift, so a night looks like a night without reading a code. */
import { ctx, esc } from '../app.ts';
import { aiKey, MODEL } from '../logic/ai.ts';
import { ic } from './icons.ts';
import { readRosterOnPhone } from './rosterocr.ts';
import { cleanRosterAnswer, daysIn, guessMonth, kindOf, nextMonth, rosterDays, rosterSystem, ROSTER_SCHEMA, splitCodes, type RosterDay } from '../logic/roster.ts';
import { SHIFT_LABEL, SHIFT_SHORT, SHIFTS, type Shift } from '../logic/shift.ts';
import { haptic, still } from './motion.ts';
import { brew } from './parts.ts';

const NAME_KEY = 'beast-nutrition:roster-name';
const savedName = () => { try { return localStorage.getItem(NAME_KEY) || 'Beteringhe'; } catch { return 'Beteringhe'; } };
const saveName = (v: string) => { try { localStorage.setItem(NAME_KEY, v); } catch { /* storage blocked */ } };

let days: RosterDay[] = [];
let readName = '';
let done: (dates: string[]) => void = () => {};

/** The photo as base64 JPEG, 2000 px on its long side: the roster's small print needs more than a meal photo. */
async function photoData(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/jpeg', 0.92).split(',')[1] ?? '';
}

async function read(file: File, who: string) {
  const data = await photoData(file);
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: aiKey(), dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 120_000 });
  const msg = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: ROSTER_SCHEMA } },
    system: rosterSystem(who),
    messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: `Citește rândul lui ${who}.` }] }],
  });
  const text = msg.content.find((b) => b.type === 'text');
  return text && 'text' in text ? cleanRosterAnswer(JSON.parse(text.text)) : null;
}

const monthName = (m: string, year = false) => new Date(`${m}-15T12:00:00`).toLocaleDateString('ro-RO', year ? { month: 'long', year: 'numeric' } : { month: 'long' });

/** The first sheet: whose row, then a photo or the codes typed. `apply` gets the dates written. */
export function openRoster(apply: (dates: string[]) => void, err = '', picked = '') {
  done = apply;
  const today = ctx.today(), cur = today.slice(0, 7), next = nextMonth(cur);
  // after the 20th, the roster in hand is usually next month's
  let month = picked === cur || picked === next ? picked : Number(today.slice(8)) >= 20 ? next : cur;
  ctx.open(`<h2>Turele din planificare</h2>
    <p>Fă o poză întregii planificări. Aplicația găsește rândul cu numele tău și pune turele pe zile. Le verifici pe calendar înainte să le salvezi.</p>
    ${err ? `<p class="warn" role="status">${esc(err)}</p>` : ''}
    <label class="field">Numele de pe planificare<input id="ro-name" value="${esc(savedName())}" autocomplete="off" autocapitalize="characters"></label>
    <fieldset class="pick5"><legend>Luna</legend><div>${[cur, next].map((m) => `<label><input type="radio" name="ro-month" value="${m}" ${m === month ? 'checked' : ''}><span>${esc(monthName(m))}</span></label>`).join('')}</div></fieldset>
    <button class="primary wide" id="ro-shot">${ic('camera')}Fotografiază planificarea</button>
    <button class="ghost wide" id="ro-pick">${ic('photo')}Alege o poză</button>
    <p class="hint">Poza o citește telefonul, în cam un minut; prima dată are nevoie de internet. Ține foaia dreaptă, întreagă în cadru, cu lumină bună.</p>
    <details class="sub"><summary>Scriu eu codurile</summary>
      <label class="field">Codurile din rândul tău, de la 1 la sfârșitul lunii, cu spațiu între ele<textarea id="ro-codes" rows="3" placeholder="CM CM 1 8 1 2 L 8 1 2 3 3 L L"></textarea></label>
      <p class="hint">Dacă foaia are și primele zile din luna următoare, scrie-le în continuare.</p>
      <button class="ghost wide" id="ro-typed">Vezi pe calendar</button></details>
    <input id="ro-cam" type="file" accept="image/*" capture="environment" hidden><input id="ro-file" type="file" accept="image/*" hidden>`, 'Turele din planificare');
  const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
  const nameInput = document.querySelector<HTMLInputElement>('#ro-name');
  const who = () => { const v = nameInput?.value.trim() || savedName(); saveName(v); return v; };
  document.querySelectorAll<HTMLInputElement>('[name="ro-month"]').forEach((r) => r.addEventListener('change', () => { if (r.checked) month = r.value; }));
  for (const [button, input] of [['#ro-shot', '#ro-cam'], ['#ro-pick', '#ro-file']] as const) {
    const file = document.querySelector<HTMLInputElement>(input);
    $(button)?.addEventListener('click', () => file?.click());
    file?.addEventListener('change', () => { const f = file.files?.[0]; if (f) void go(f, who(), month); });
  }
  $('#ro-typed')?.addEventListener('click', () => {
    const codes = splitCodes(document.querySelector<HTMLTextAreaElement>('#ro-codes')?.value ?? '');
    if (codes.length < 7) { ctx.toast('Scrie codurile zilelor, cu spațiu între ele.'); return; }
    const n = daysIn(month);
    days = rosterDays(month, codes.slice(0, n), codes.slice(n));
    readName = who();
    preview(true);
  });
}

/** While the phone reads: a ring that closes until it finds the row, then the month itself, a day at a time. */
async function go(file: File, name: string, chosen: string) {
  const n = daysIn(chosen), blank = rosterDays(chosen, Array.from({ length: n }, () => '?'));
  ctx.open(`<h2>Citesc planificarea</h2><div id="ro-live">${brew('')}</div>`, 'Citesc planificarea');
  const live = document.querySelector<HTMLElement>('#ro-live');
  const say = (text: string, part?: number) => {
    const p = live?.querySelector('[role="status"]'), wait = live?.querySelector<HTMLElement>('.brew');
    if (p) p.textContent = text;
    if (part != null) { wait?.classList.add('known'); wait?.style.setProperty('--f', part.toFixed(3)); }
  };
  const day = (i: number, code: string) => {
    if (!live) return;
    if (!live.querySelector('.ro-cal')) live.innerHTML = `<p class="hint" role="status"></p>${calendar(blank, true)}`;
    const d = blank[i], b = live.querySelector<HTMLElement>(`[data-ro="${i}"]`);
    if (d && b) paintDay(b, { ...d, code: code || '?', kind: kindOf(code) });
  };
  let got: { name: string; codes: string[]; after: string[]; initials?: string[] } | null = null, why = '';
  // 2026-11-28, the user: "fără cheie de la AI": the phone reads the sheet (screens/rosterocr.ts); Claude only
  // when the phone could not and a key happens to be set
  try { got = await readRosterOnPhone(file, name, n, { say, day }); } catch { why = 'Cititorul nu a putut porni. Prima dată are nevoie de internet, ca să-și descarce fișierele.'; }
  if (!got && aiKey()) { say('Încerc și cu AI…'); try { got = await read(file, name); } catch { /* the message below says it */ } }
  if (!live?.isConnected) return;
  if (!got) { openRoster(done, why || `N-am găsit rândul cu „${name}”. Verifică numele sau fă poza mai de aproape, dreaptă, cu tot tabelul în cadru.`, chosen); return; }
  const drawn = !!live.querySelector('.ro-cal');
  const m = got.initials?.length ? guessMonth(ctx.today(), got.initials, chosen) ?? chosen : chosen;
  days = rosterDays(m, got.codes.map((c) => c || '?'), got.after);
  readName = got.name;
  haptic('success');
  preview(!drawn);
}

// ---- the month, a clock for each day
/** Where the arc of a shift starts, in degrees from midnight: 15 for each hour. */
const START: Record<Shift, number> = { morning: 90, day: 120, afternoon: 210, night: 330, off: 0 };
const face = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="d0" cx="20" cy="20" r="17"/><circle class="d1" cx="20" cy="20" r="17" pathLength="24"/></svg>';
const nameOf = (d: RosterDay) => `${new Date(`${d.date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })}: ${d.kind ? SHIFT_LABEL[d.kind] : 'cod necunoscut'}${d.code && d.code !== '?' ? `, pe foaie ${d.code}` : ''}`;
const dayInner = (d: RosterDay) => `<span>${face}<b>${Number(d.date.slice(8))}</b></span><em>${d.kind ? SHIFT_SHORT[d.kind] : '?'}</em><small>${d.code === '?' ? '' : esc(d.code)}</small>`;

function calendar(list: RosterDay[], empty = false): string {
  const first = list[0]?.date ?? ctx.today();
  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  return `<div class="ro-cal">${['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'].map((w) => `<i>${w}</i>`).join('')}${'<span></span>'.repeat(lead)}${list.map((d, i) => empty
    ? `<div class="ro-d" data-ro="${i}" data-k="wait" style="--r:0deg">${dayInner({ ...d, code: '', kind: null })}</div>`
    : `<button type="button" class="ro-d" data-ro="${i}" data-k="${d.kind ?? 'unk'}" style="--r:${d.kind ? START[d.kind] : 0}deg;--n:${i}" aria-label="${esc(nameOf(d))}">${dayInner(d)}</button>`).join('')}</div>`;
}

/** Turns one day to its shift. The arc only goes forward, the way the day does. */
function paintDay(b: HTMLElement, d: RosterDay) {
  const at = parseFloat(b.style.getPropertyValue('--r')) || 0;
  if (d.kind && d.kind !== 'off') b.style.setProperty('--r', `${b.dataset['k'] === 'wait' ? START[d.kind] : at + ((((START[d.kind] - at) % 360) + 360) % 360)}deg`);
  b.dataset['k'] = d.kind ?? 'unk';
  const word = b.querySelector('em'), code = b.querySelector('small');
  if (word) word.textContent = d.kind ? SHIFT_SHORT[d.kind] : '?';
  if (code) code.textContent = d.code === '?' ? '' : d.code;
  if (b instanceof HTMLButtonElement) b.setAttribute('aria-label', nameOf(d));
}

const LEGEND: [Shift, string][] = [['morning', 'S1, 06–14'], ['day', 'T8, 08–16'], ['afternoon', 'S2, 14–22'], ['night', 'S3, 22–06'], ['off', 'L, liber']];
const ofDays = (n: number) => (n === 1 ? 'o zi' : `${n} ${n % 100 > 0 && n % 100 < 20 ? 'zile' : 'de zile'}`);

const unread = (n: number) => (n === 1
  ? 'O zi nu s-a putut citi. Alege-i tura cu o atingere, altfel rămâne cum era.'
  : `${ofDays(n)} nu s-au putut citi. Alege-le tura cu o atingere, altfel rămân cum erau.`);

/** The calendar to check: each day with its shift and the code it was read from; a tap changes the shift. */
function preview(draw: boolean) {
  if (!days.length) return;
  const month = days[0]?.date.slice(0, 7) ?? '';
  ctx.open(`<h2>Verifică turele</h2>
    <p>${readName ? `${esc(readName)}, ${esc(monthName(month, true))}. ` : ''}Compară cu foaia; atinge o zi ca să-i schimbi tura.</p>
    <p class="warn" id="ro-unk" role="status" hidden></p>
    ${calendar(days)}
    <ul class="ro-leg">${LEGEND.map(([k, t]) => `<li data-k="${k}" style="--r:${START[k]}deg">${face}${t}</li>`).join('')}</ul>
    <p class="hint">Sub tură e codul de pe foaie: Z e schimbul 1, N schimbul 3, iar CO, COS și CM sunt zile libere.</p>
    <button class="primary wide" id="ro-apply"></button>
    <button class="ghost wide" id="ro-again">Încarcă altă poză</button>`, 'Verifică turele');
  const cal = document.querySelector<HTMLElement>('.ro-cal'), apply = document.querySelector<HTMLButtonElement>('#ro-apply'), unk = document.querySelector<HTMLElement>('#ro-unk');
  if (draw && !still()) cal?.classList.add('draws');
  const count = () => {
    const known = days.filter((d) => d.kind).length, left = days.length - known;
    if (apply) { apply.textContent = `Aplică pe ${ofDays(known)}`; apply.disabled = !known; }
    if (unk) { unk.hidden = !left; unk.textContent = unread(left); }
  };
  count();
  cal?.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest<HTMLElement>('[data-ro]') : null, d = days[Number(b?.dataset['ro'] ?? -1)];
    if (!b || !d) return;
    cal.classList.remove('draws');
    d.kind = SHIFTS[(d.kind ? SHIFTS.indexOf(d.kind) + 1 : 0) % SHIFTS.length] ?? 'morning';
    paintDay(b, d);
    haptic('light');
    count();
  });
  document.querySelector('#ro-again')?.addEventListener('click', () => openRoster(done));
  apply?.addEventListener('click', () => {
    const s = ctx.get(), before = { ...s.fuel.shifts }, dates: string[] = [];
    for (const d of days) if (d.kind) { s.fuel.shifts[d.date] = d.kind; dates.push(d.date); }
    const redo = done;
    ctx.close();
    redo(dates);
    ctx.toast(`Turele sunt aplicate pe ${ofDays(dates.length)}.`, () => { s.fuel.shifts = before; redo(dates); });
  });
}
