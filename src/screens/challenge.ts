/* Provocări 0 Zahăr / 0 Fast-food / 0 Junk food (2026-11-30). Their screen under Setări (tab 'chal') and a small card on
   Acasă while a round runs, with the two answers for today. Logic in logic/challenge.ts. */
import { ctx, dayLong, de, esc } from '../app.ts';
import { activeChal, CHAL_INFO, CHAL_KINDS, CHAL_LENGTHS, chalBest, chalView, markChal, startChal, unmarkChal, type Chal, type ChalKind } from '../logic/challenge.ts';
import { back, leadIn, ring, sect } from './parts.ts';
import { doseCal } from './pepviz.ts';
import { ic, type IconName } from './icons.ts';

const list = (): Chal[] => (ctx.get().challenges ??= []);
const pick: Partial<Record<ChalKind, number>> = {};

/** The round as a calendar of its own days: a filled day is a clean one, a ring is still without an answer. */
function grid(c: Chal, today: string): string {
  const v = chalView(c, today);
  const cells = v.dates.map((d, i) => ({ label: String(i + 1), cls: `${c.marks[d] === 'clean' ? 'on' : d < today ? 'miss' : d > today ? 'fut' : ''}${d === today ? ' now' : ''}`, title: dayLong(d) }));
  return doseCal(Array.from({ length: Math.ceil(cells.length / 7) }, (_, k) => cells.slice(k * 7, k * 7 + 7)), { name: `${days(v.clean)} curate din ${c.days}`, head: false });
}

function answer(c: Chal, d: string, label: string): string {
  return `<div class="plate ask"><h3>${esc(label)}, ai mâncat ${esc(CHAL_INFO[c.kind].what)}?</h3><div class="btns">
    <button class="primary" data-ch="clean" data-v="${c.id}" data-d="${d}">Nu, zi curată</button>
    <button class="ghost" data-ch="slip" data-v="${c.id}" data-d="${d}">Da, am cedat</button></div></div>`;
}

function running(c: Chal, today: string): string {
  const v = chalView(c, today);
  const left = c.days - v.clean;
  const open = v.open[0];
  const ask = open ? answer(c, open, dayLong(open).replace(/^./, (x) => x.toUpperCase()))
    : v.todayMark ? `<p>Azi e notată ca zi curată. ${left ? `Mai ai ${left === 1 ? 'o zi' : days(left)}.` : ''}</p>` : answer(c, today, 'Azi');
  return `<p class="big"><b data-count="ch-${c.id}" data-to="${v.clean}">${v.clean}</b>din ${days(c.days)} curate</p>${grid(c, today)}${ask}
    ${!open && v.todayMark ? `<button class="lnk" data-ch="undo" data-v="${c.id}" data-d="${today}">Șterge răspunsul de azi</button>` : ''}`;
}

const ART: Record<ChalKind, IconName> = { sugar: 'cube', fastfood: 'burger', junk: 'crisps' };
const days = (n: number) => `${n} ${de(n)}zile`;

function rules(kind: ChalKind): string {
  const items = (l: string[], ok: boolean) => l.map((t) => `<li class="${ok ? 'yes' : 'no'}">${ic(ok ? 'check' : 'close')}<span>${esc(t)}</span></li>`).join('');
  return `<ul class="yesno">${items(CHAL_INFO[kind].no, false)}${items(CHAL_INFO[kind].ok, true)}</ul>`;
}

/** A round under way, open on the page. */
const underWay = (c: Chal, today: string) => `<section class="card"><h2>${esc(CHAL_INFO[c.kind].name)}</h2>${running(c, today)}
    <div class="list"><details class="sub" data-keep="ch-${c.kind}"><summary>Ce nu ai voie și ce e în regulă</summary>${rules(c.kind)}</details>
    <button class="row" data-ch="stop" data-v="${c.id}"><span><b>Oprește provocarea</b></span></button></div></section>`;

/** One that can be started: a row, with the choice of days and the rules inside it. */
function ready(kind: ChalKind, today: string): string {
  const info = CHAL_INFO[kind], sel = pick[kind] ?? 21;
  const last = list().filter((x) => x.kind === kind && x.result).at(-1), { best, wins } = chalBest(list(), kind);
  const told = last?.result === 'lost' ? `Oprită în ziua ${chalView(last, today).dates.indexOf(last.end ?? '') + 1} din ${last.days}`
    : wins ? `Câștigată${wins > 1 ? ` de ${wins} ${de(wins)}ori` : ''}, ${days(best)}` : `${CHAL_LENGTHS.slice(0, -1).join(', ')} sau ${days(CHAL_LENGTHS.at(-1) ?? 28)}`;
  return `<details class="card" data-keep="ch-${kind}"><summary>${leadIn(ic(ART[kind]))}<span><b>${esc(info.name)}</b><small>${told}</small></span></summary>
    <div class="seg">${CHAL_LENGTHS.map((n) => `<button data-ch="len" data-k="${kind}" data-v="${n}" class="${sel === n ? 'on' : ''}" aria-pressed="${sel === n}">${days(n)}</button>`).join('')}</div>
    <button class="primary wide" data-ch="start" data-k="${kind}">Pornesc de azi, ${days(sel)}</button>
    ${rules(kind)}</details>`;
}

export function chalHtml(): string {
  const today = ctx.today();
  const on = CHAL_KINDS.flatMap((k) => activeChal(list(), k) ?? []), idle = CHAL_KINDS.filter((k) => !on.some((c) => c.kind === k));
  return `${back()}
    ${on.map((c) => underWay(c, today)).join('')}
    ${idle.length ? `${sect(on.length ? 'Pornește încă una' : 'Alege o provocare')}<div class="list">${idle.map((k) => ready(k, today)).join('')}</div>` : ''}
    <p class="hint">Zero înseamnă zero: o zi în care ai cedat oprește runda. Răspunzi tu în fiecare zi; o zi fără răspuns nu se socotește curată.</p>`;
}

/** On Acasă: one line per running round, with today's two answers. Empty when nothing runs. */
export function chalTodayCard(): string {
  const today = ctx.today();
  const runs = CHAL_KINDS.map((k) => activeChal(list(), k)).filter((c): c is Chal => !!c);
  if (!runs.length) return '';
  return `<header class="pm-sec"><h2>Provocări</h2><button class="lnk" data-tab="chal">Deschide</button></header>
  <ul class="list runs">${runs.map((c) => {
    const v = chalView(c, today); const d = v.open[0] ?? (v.todayMark ? null : today);
    return `<li>${ring(`cht-${c.id}`, v.clean / c.days, false, `<b>${v.clean}</b>`)}<span><b>${esc(CHAL_INFO[c.kind].name)}</b><small>${v.clean} din ${days(c.days)} curate${d ? '' : ', azi e bifată'}</small></span>${d
      ? `<div class="btns"><button class="ghost" data-ch="clean" data-v="${c.id}" data-d="${d}" aria-label="Zi curată${d !== today ? `, ${esc(dayLong(d))}` : ''}">Curat ${d === today ? 'azi' : esc(dayLong(d).split(',')[0] ?? '')}</button><button class="ghost" data-ch="slip" data-v="${c.id}" data-d="${d}">Am cedat</button></div>`
      : ''}</li>`;
  }).join('')}</ul>`;
}

export function chalAction(el: HTMLElement): boolean {
  const a = el.dataset['ch'];
  if (!a) return false;
  const today = ctx.today();
  const all = list();
  const c = all.find((x) => x.id === el.dataset['v']);
  const kind = CHAL_KINDS.find((k) => k === el.dataset['k']);
  if (a === 'len' && kind) { pick[kind] = Number(el.dataset['v']); ctx.render(); return true; }
  if (a === 'start' && kind) {
    startChal(all, kind, pick[kind] ?? 21, today);
    ctx.commit(); ctx.render();
    ctx.toast(`${CHAL_INFO[kind].name}: ziua 1 din ${pick[kind] ?? 21}. Bifezi seara cum a fost.`);
    return true;
  }
  if (!c) return true;
  const d = el.dataset['d'] ?? today;
  if (a === 'clean' || a === 'slip') {
    markChal(c, d, a, today);
    ctx.commit(); ctx.render();
    const name = CHAL_INFO[c.kind].name;
    const undo = () => { unmarkChal(c, d); ctx.commit(); ctx.render(); };
    if (c.result === 'won') ctx.toast(`${name}: ${days(c.days)} curate. Ai câștigat!`, undo);
    else if (c.result === 'lost') ctx.toast(`${name}: runda s-a oprit. Pornești alta când vrei.`, undo);
    else ctx.toast(`Zi curată: ${chalView(c, today).clean} din ${c.days}.`, undo);
    return true;
  }
  if (a === 'undo') { unmarkChal(c, d); ctx.commit(); ctx.render(); return true; }
  if (a === 'stop') {
    c.result = 'stopped'; c.end = today;
    ctx.commit(); ctx.render();
    ctx.toast(`${CHAL_INFO[c.kind].name} oprită.`, () => { delete c.result; delete c.end; ctx.commit(); ctx.render(); });
    return true;
  }
  return true;
}
