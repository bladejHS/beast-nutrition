/* Loading the work roster (2026-11-28): a photo of the printed month, the row with the user's name read by Claude
   (the user's own AI key), checked on a calendar where any day can be corrected with a tap, then written as the
   days' shifts; the meal plan of those days is redone on the new hours. Without a key, the codes can be typed. */
import { ctx, esc } from '../app.ts';
import { aiKey, looksLikeKey, MODEL, setAiKey } from '../logic/ai.ts';
import { cleanRosterAnswer, guessMonth, nextMonth, rosterDays, rosterSystem, ROSTER_SCHEMA, splitCodes, type RosterDay } from '../logic/roster.ts';
import { SHIFT_LABEL, SHIFT_SHORT, SHIFTS, type Shift } from '../logic/shift.ts';
import { haptic } from './motion.ts';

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
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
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

/** The first sheet: whose row, then a photo or the codes typed. `apply` gets the dates written. */
export function openRoster(apply: (dates: string[]) => void, err = '') {
  done = apply;
  const today = ctx.today();
  const cur = today.slice(0, 7);
  const ai = !!aiKey();
  // after the 20th, the roster in hand is usually next month's
  const pick = Number(today.slice(8)) >= 20 ? nextMonth(cur) : cur;
  const label = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
  ctx.open(`<h2>Încarcă planificarea</h2>
    <p class="hint">Fă o poză întregii planificări. Aplicația găsește rândul cu numele tău și pune turele pe zile; înainte să le salveze, le vezi pe calendar și poți corecta orice zi.</p>
    ${err ? `<p class="warn">${esc(err)}</p>` : ''}
    <label class="field">Numele de pe planificare<input id="ro-name" value="${esc(savedName())}" autocomplete="off" autocapitalize="characters"></label>
    <label class="field">Luna (dacă nu se vede pe foaie)<select id="ro-month"><option value="auto">Din zilele săptămânii de pe foaie</option>${[cur, nextMonth(cur)].map((m) => `<option value="${m}">${esc(label(m))}</option>`).join('')}</select></label>
    ${ai ? '' : `<p class="hint">Poza o citește Claude, cu cheia ta Anthropic (aceeași ca la „cu AI”). Rămâne doar pe telefon.</p>
      <label class="field">Cheia API Anthropic<input id="ro-key" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="sk-ant-…"></label>`}
    <button class="primary wide" id="ro-shot">Fotografiază planificarea</button>
    <button class="ghost wide" id="ro-pick">Alege poza din galerie</button>
    <p class="hint" id="ro-msg" role="status"></p>
    <details class="sub"><summary>Sau scrie codurile</summary>
      <p class="hint">Codurile zilelor din rândul tău, de la 1 la sfârșitul lunii, cu spațiu între ele, apoi zilele din luna următoare: CM CM 1 8 1 2 L …</p>
      <label class="sr" for="ro-codes">Codurile</label><textarea id="ro-codes" rows="3" placeholder="CM CM CM 1 8 1 2 L 8 1 2 3 3 L L …"></textarea>
      <button class="ghost wide" id="ro-typed">Vezi pe calendar</button></details>
    <input id="ro-cam" type="file" accept="image/*" capture="environment" hidden><input id="ro-file" type="file" accept="image/*" hidden>`, 'Încarcă planificarea');
  const month = () => { const v = document.querySelector<HTMLSelectElement>('#ro-month')!.value; return v === 'auto' ? null : v; };
  const who = () => { const v = document.querySelector<HTMLInputElement>('#ro-name')!.value.trim() || 'Beteringhe'; saveName(v); return v; };
  const say = (t: string) => { const m = document.querySelector('#ro-msg'); if (m) m.textContent = t; };
  const keyOk = () => {
    if (aiKey()) return true;
    const k = document.querySelector<HTMLInputElement>('#ro-key')?.value.trim() ?? '';
    if (!looksLikeKey(k)) { ctx.toast('Pune cheia Anthropic (începe cu sk-ant-) sau scrie codurile.'); return false; }
    return setAiKey(k);
  };
  const go = async (file: File | undefined) => {
    if (!file) return;
    const name = who(), chosen = month();
    document.querySelectorAll<HTMLButtonElement>('#ro-shot, #ro-pick').forEach((b) => { b.disabled = true; });
    say(`Caut rândul cu ${name}… durează cam o jumătate de minut.`);
    let got: Awaited<ReturnType<typeof read>> = null, why = '';
    try { got = await read(file, name); } catch (e) { why = e instanceof Error && /401|auth/i.test(e.message) ? 'Cheia nu e acceptată de Anthropic.' : 'N-am putut citi poza. Verifică internetul și încearcă din nou.'; }
    if (!document.querySelector('#ro-msg')) return;
    if (!got) { openRoster(apply, why || `N-am găsit rândul cu „${name}”. Verifică numele sau fă o poză mai clară, cu tot tabelul.`); return; }
    const m = chosen ?? guessMonth(ctx.today(), got.initials) ?? pick;
    days = rosterDays(m, got.codes, got.after);
    readName = got.name;
    haptic('success');
    preview();
  };
  document.querySelector('#ro-shot')!.addEventListener('click', () => { if (keyOk()) document.querySelector<HTMLInputElement>('#ro-cam')!.click(); });
  document.querySelector('#ro-pick')!.addEventListener('click', () => { if (keyOk()) document.querySelector<HTMLInputElement>('#ro-file')!.click(); });
  for (const id of ['#ro-cam', '#ro-file']) document.querySelector<HTMLInputElement>(id)!.addEventListener('change', (ev) => void go((ev.target as HTMLInputElement).files?.[0]));
  document.querySelector('#ro-typed')!.addEventListener('click', () => {
    const codes = splitCodes(document.querySelector<HTMLTextAreaElement>('#ro-codes')!.value);
    if (codes.length < 7) { ctx.toast('Scrie codurile zilelor, cu spațiu între ele.'); return; }
    const m = month() ?? pick;
    const n = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate();
    days = rosterDays(m, codes.slice(0, n), codes.slice(n));
    readName = who();
    preview();
  });
}

const CYCLE: Shift[] = [...SHIFTS];

/** The calendar to check: each day its code and the shift it becomes; a tap changes the shift. */
function preview() {
  if (!days.length) return;
  const first = days[0]!.date;
  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const unknown = days.filter((d) => !d.kind).length;
  const title = new Date(`${first}T12:00:00`).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
  ctx.open(`<h2>Turele din planificare</h2>
    <p class="hint">${readName ? `Rândul: <b>${esc(readName)}</b>. ` : ''}${esc(title)}. Verifică zilele cu foaia; apasă pe o zi ca să-i schimbi tura.</p>
    ${unknown ? `<p class="warn">${unknown} ${unknown === 1 ? 'zi are un cod necunoscut' : 'zile au coduri necunoscute'}: rămân neschimbate dacă nu le alegi tura.</p>` : ''}
    <div class="ro-cal">${['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'].map((w) => `<span class="stk-w">${w}</span>`).join('')}${'<span></span>'.repeat(lead)}
      ${days.map((d, i) => `<button class="ro-d ${d.kind ?? 'unk'}" data-ro="${i}" aria-label="${esc(d.date)}: ${esc(d.code)}, ${d.kind ? SHIFT_LABEL[d.kind] : 'necunoscut'}"><small>${Number(d.date.slice(8))}${d.date.slice(5, 7) !== first.slice(5, 7) ? `.${d.date.slice(5, 7)}` : ''}</small><b>${d.kind ? SHIFT_SHORT[d.kind] : '?'}</b><em>${esc(d.code)}</em></button>`).join('')}</div>
    <p class="ro-leg"><span class="morning">S1 06–14</span><span class="day">T8 08–16</span><span class="afternoon">S2 14–22</span><span class="night">S3 22–06</span><span class="off">L liber</span></p>
    <p class="hint">Z devine schimbul 1, 8 tura de 8 (08–16), N schimbul 3; CO, COS și CM devin zile libere.</p>
    <button class="primary wide" id="ro-apply">Aplică turele (${days.filter((d) => d.kind).length} zile)</button>
    <button class="ghost wide" id="ro-again">Încarcă altă poză</button>`, 'Turele din planificare');
  document.querySelector('.ro-cal')!.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-ro]');
    if (!b) return;
    const d = days[Number(b.dataset['ro'])]!;
    d.kind = CYCLE[(d.kind ? CYCLE.indexOf(d.kind) + 1 : 0) % CYCLE.length]!;
    preview();
  });
  document.querySelector('#ro-again')!.addEventListener('click', () => openRoster(done));
  document.querySelector('#ro-apply')!.addEventListener('click', () => {
    const s = ctx.get();
    const before = { ...s.fuel.shifts };
    const set = days.filter((d): d is RosterDay & { kind: Shift } => !!d.kind);
    for (const d of set) s.fuel.shifts[d.date] = d.kind;
    ctx.close();
    done(set.map((d) => d.date));
    ctx.toast(`Turele sunt aplicate pe ${set.length} zile.`, () => { s.fuel.shifts = before; ctx.commit(); ctx.render(); });
  });
}

