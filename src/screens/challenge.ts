/* Provocări 0 Zahăr / 0 Fast-food / 0 Junk food (2026-11-30). Their screen under Setări (tab 'chal') and a small card on
   Acasă while a round runs, with the two answers for today. Logic in logic/challenge.ts. */
import { ctx, dayLong, dayShort, esc } from '../app.ts';
import { activeChal, CHAL_INFO, CHAL_KINDS, CHAL_LENGTHS, chalBest, chalView, markChal, startChal, unmarkChal, type Chal, type ChalKind } from '../logic/challenge.ts';
import { back, orb } from './parts.ts';
import { doseCal } from './pepviz.ts';
import { ic } from './icons.ts';

const list = (): Chal[] => (ctx.get().challenges ??= []);
const pick: Partial<Record<ChalKind, number>> = {};

/** The round as a calendar of its own days: a filled day is a clean one, a ring is still without an answer. */
function grid(c: Chal, today: string): string {
  const v = chalView(c, today);
  const cells = v.dates.map((d, i) => ({ label: String(i + 1), cls: `${c.marks[d] === 'clean' ? 'on' : d < today ? 'miss' : d > today ? 'fut' : ''}${d === today ? ' now' : ''}`, title: dayLong(d) }));
  return doseCal(Array.from({ length: Math.ceil(cells.length / 7) }, (_, k) => cells.slice(k * 7, k * 7 + 7)), { name: `${v.clean} zile curate din ${c.days}`, head: false });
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
    : v.todayMark ? `<p>Azi e notată ca zi curată. ${left ? `Mai ai ${left} ${left === 1 ? 'zi' : 'zile'}.` : ''}</p>` : answer(c, today, 'Azi');
  return `<p class="big"><b data-count="ch-${c.id}" data-to="${v.clean}">${v.clean}</b>din ${c.days} zile curate</p>${grid(c, today)}${ask}
    <div class="btns">${!open && v.todayMark ? `<button class="ghost" data-ch="undo" data-v="${c.id}" data-d="${today}">Șterge răspunsul de azi</button>` : ''}<button class="ghost" data-ch="stop" data-v="${c.id}">Oprește provocarea</button></div>`;
}

function card(kind: ChalKind, today: string): string {
  const info = CHAL_INFO[kind];
  const c = activeChal(list(), kind);
  const last = list().filter((x) => x.kind === kind && x.result).at(-1);
  const { best, wins } = chalBest(list(), kind);
  const sel = pick[kind] ?? 21;
  const days = (n: number) => `${n} ${n < 20 ? 'zile' : 'de zile'}`;
  const body = c ? running(c, today) : `
    ${last?.result === 'won' ? `<p>Ai câștigat ${days(last.days)} fără ${esc(info.what)}.</p>` : last?.result === 'lost' ? `<p>Runda de ${days(last.days)} s-a oprit în ziua ${chalView(last, today).dates.indexOf(last.end ?? '') + 1}. Pornești din nou când vrei.</p>` : ''}
    <div class="seg">${CHAL_LENGTHS.map((n) => `<button data-ch="len" data-k="${kind}" data-v="${n}" class="${sel === n ? 'on' : ''}" aria-pressed="${sel === n}">${n} zile</button>`).join('')}</div>
    <button class="primary wide" data-ch="start" data-k="${kind}">Pornesc de azi, ${days(sel)}</button>`;
  const items = (l: string[], ok: boolean) => l.map((t) => `<li class="${ok ? 'yes' : 'no'}">${ic(ok ? 'check' : 'close')}<span>${esc(t)}</span></li>`).join('');
  return `<section class="card"><h2>${esc(info.name)}</h2>
    ${wins ? `<p class="hint">${wins === 1 ? 'Câștigată o dată' : `Câștigată de ${wins} ori`}, cea mai lungă de ${best} zile.</p>` : ''}
    ${body}
    <details class="sub"><summary>Ce nu ai voie și ce e în regulă</summary>
      <ul class="yesno">${items(info.no, false)}${items(info.ok, true)}</ul></details>
  </section>`;
}

export function chalHtml(): string {
  const today = ctx.today();
  return `${back()}
    ${CHAL_KINDS.map((k) => card(k, today)).join('')}
    <p class="hint">Zero înseamnă zero: o zi în care ai cedat oprește runda. Răspunzi tu în fiecare zi; o zi fără răspuns nu se socotește curată.</p>`;
}

/** On Acasă: one line per running round, with today's two answers. Empty when nothing runs. */
export function chalTodayCard(): string {
  const today = ctx.today();
  const runs = CHAL_KINDS.map((k) => activeChal(list(), k)).filter((c): c is Chal => !!c);
  if (!runs.length) return '';
  return `<section class="card goals chals"><h2>Provocări</h2><ul>${runs.map((c) => {
    const v = chalView(c, today); const d = v.open[0] ?? (v.todayMark ? null : today);
    return `<li>${orb(`cht-${c.id}`, v.clean / c.days, false, `<b>${v.clean}</b>`)}<span><b>${esc(CHAL_INFO[c.kind].name)}</b><small>${v.clean} din ${c.days} zile curate${d ? '' : ', azi e bifată'}</small></span>${d
      ? `<div class="acts"><button class="ghost" data-ch="clean" data-v="${c.id}" data-d="${d}" aria-label="Zi curată${d !== today ? `, ${esc(dayLong(d))}` : ''}">${d === today ? 'Curat azi' : `Curat ${dayShort(d)}`}</button><button class="ghost" data-ch="slip" data-v="${c.id}" data-d="${d}">Am cedat</button></div>`
      : ''}</li>`;
  }).join('')}</ul><button class="lnk" data-tab="chal">Toate provocările</button></section>`;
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
    if (c.result === 'won') ctx.toast(`${name}: ${c.days} de zile curate. Ai câștigat!`, undo);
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
