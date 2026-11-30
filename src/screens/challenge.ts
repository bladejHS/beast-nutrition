/* Provocări 0 Zahăr / 0 Fast-food / 0 Junk food (2026-11-30). Screen under Mai mult (tab 'chal') and a small card on
   Azi while a round runs, with the two answers for today. Logic in logic/challenge.ts. */
import { ctx, dayLong, dayShort, esc } from '../app.ts';
import { activeChal, CHAL_INFO, CHAL_KINDS, CHAL_LENGTHS, chalBest, chalView, markChal, startChal, unmarkChal, type Chal, type ChalKind } from '../logic/challenge.ts';
import { back } from './parts.ts';

const list = (): Chal[] => { const s = ctx.get() as { challenges?: Chal[] }; return (s.challenges ??= []); };
let pick: Partial<Record<ChalKind, number>> = {};

function grid(c: Chal, today: string): string {
  const v = chalView(c, today);
  return `<div class="ch-grid" style="--n:${c.days > 14 ? 7 : c.days}">${v.dates.map((d, i) => {
    const m = c.marks[d]; const cls = m === 'clean' ? 'ok' : m === 'slip' ? 'bad' : d === today ? 'now' : d < today ? 'open' : '';
    return `<i class="${cls}" title="${esc(dayLong(d))}">${i + 1}</i>`;
  }).join('')}</div>`;
}

function answer(c: Chal, d: string, label: string): string {
  const info = CHAL_INFO[c.kind];
  return `<div class="ch-ask"><p>${esc(label)}: ai mâncat ${esc(info.what)}?</p><div class="grid2">
    <button class="primary" data-ch="clean" data-v="${c.id}" data-d="${d}">Nu, zi curată</button>
    <button class="ghost" data-ch="slip" data-v="${c.id}" data-d="${d}">Da, am cedat</button></div></div>`;
}

function running(c: Chal, today: string): string {
  const v = chalView(c, today);
  const left = c.days - v.clean;
  const ask = v.open[0] ? answer(c, v.open[0], dayLong(v.open[0])) : v.todayMark ? `<p class="hint">Azi e notată ca zi curată. ${left ? `Mai ai ${left} ${left === 1 ? 'zi' : 'zile'}.` : ''}</p><button class="ghost wide" data-ch="undo" data-v="${c.id}" data-d="${today}">Am greșit, șterge răspunsul de azi</button>` : answer(c, today, 'Azi');
  return `<p class="ch-big"><b>${v.clean}</b> / ${c.days} zile curate</p>${grid(c, today)}${ask}
    <button class="ghost wide" data-ch="stop" data-v="${c.id}">Oprește provocarea</button>`;
}

function card(kind: ChalKind, today: string): string {
  const info = CHAL_INFO[kind];
  const c = activeChal(list(), kind);
  const last = list().filter((x) => x.kind === kind && x.result).at(-1);
  const { best, wins } = chalBest(list(), kind);
  const sel = pick[kind] ?? 21;
  const body = c ? running(c, today) : `
    ${last?.result === 'won' ? `<p class="ch-res ok">Ai câștigat ${last.days} de zile fără ${esc(info.what)}.</p>` : last?.result === 'lost' ? `<p class="ch-res bad">Runda de ${last.days} de zile s-a oprit în ziua ${chalView(last, today).dates.indexOf(last.end!) + 1}. Pornești din nou când vrei.</p>` : ''}
    <div class="seg">${CHAL_LENGTHS.map((n) => `<button data-ch="len" data-k="${kind}" data-v="${n}" class="${sel === n ? 'on' : ''}" aria-pressed="${sel === n}">${n} zile</button>`).join('')}</div>
    <button class="primary wide" data-ch="start" data-k="${kind}">Pornesc ${sel} de zile de azi</button>`;
  return `<section class="card ch-card"><h2>${esc(info.name)}</h2>
    ${wins ? `<p class="hint">Câștigate: ${wins} · cea mai lungă: ${best} de zile</p>` : ''}
    ${body}
    <details><summary>Ce nu ai voie și ce e în regulă</summary>
      <h3>Nu</h3><ul>${info.no.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <h3>Da</h3><ul>${info.ok.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>
  </section>`;
}

export function chalHtml(): string {
  const today = ctx.today();
  return `${back()}<header class="dhead"><h1>Provocări 0</h1></header>
    <p class="hint">Zero înseamnă zero: o zi în care ai cedat oprește runda. Răspunzi tu în fiecare zi; o zi fără răspuns nu se socotește curată.</p>
    ${CHAL_KINDS.map((k) => card(k, today)).join('')}`;
}

/** On Azi: one line per running round, with today's two answers. Empty when nothing runs. */
export function chalTodayCard(): string {
  const today = ctx.today();
  const runs = CHAL_KINDS.map((k) => activeChal(list(), k)).filter((c): c is Chal => !!c);
  if (!runs.length) return '';
  return `<section class="card ch-today"><h2>Provocări</h2>${runs.map((c) => {
    const v = chalView(c, today); const d = v.open[0] ?? (v.todayMark ? null : today);
    return `<div class="ch-row"><span><b>${esc(CHAL_INFO[c.kind].name)}</b><small>${v.clean} / ${c.days} zile curate</small></span>${d
      ? `<button class="chip" data-ch="clean" data-v="${c.id}" data-d="${d}" aria-label="Zi curată${d !== today ? `, ${esc(dayLong(d))}` : ''}">${d === today ? 'Curat azi' : `Curat ${dayShort(d)}`}</button><button class="chip" data-ch="slip" data-v="${c.id}" data-d="${d}">Am cedat</button>`
      : '<em>Azi e bifată</em>'}</div>`;
  }).join('')}<button class="ghost wide" data-tab="chal">Toate provocările</button></section>`;
}

export function chalAction(el: HTMLElement): boolean {
  const a = el.dataset['ch'];
  if (!a) return false;
  const today = ctx.today();
  const all = list();
  const c = all.find((x) => x.id === el.dataset['v']);
  const kind = el.dataset['k'] as ChalKind | undefined;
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
