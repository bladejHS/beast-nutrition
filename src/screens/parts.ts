/* Small pieces the screens share. */
import { esc, n0, n1 } from '../app.ts';
import { CARB_LABEL, sessionStatus, STATUS_LABEL, type DayPlan, type Demand, type Session } from '../logic/training.ts';
import { photo } from './hero.ts';
import { ic } from './icons.ts';

/** The way back. render() moves it to the bar on top, so it stays in reach on a long screen. */
export const back = (label = 'Setări', attr = 'data-tab="fuel"') => `<button class="backbtn" ${attr}>${ic('back')}<span>${esc(label)}</span></button>`;

/** The head of a screen that has no photo. */
export const head = (title: string, sub = '') => `<header class="fhead"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</header>`;

/** The title of a chapter of a long screen, with an optional line at its right. */
export const sect = (title: string, sub = '') => `<header class="pm-sec"><h2>${title}</h2>${sub ? `<small>${sub}</small>` : ''}</header>`;

/** One destination in a list: what it is, its state today, and optionally a picture of it and its number. */
export const listRow = (attr: string, title: string, sub = '', lead = '', value = '') => `<button class="row" ${attr}>${lead ? `<i class="lead" aria-hidden="true">${lead}</i>` : ''}<span><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${value ? `<em>${value}</em>` : ''}<i class="chev" aria-hidden="true"></i></button>`;

/** A line of a list that opens: its name, what it says in short, and the rest inside. `key` keeps it open over a redraw. */
export const foldRow = (key: string, title: string, sub: string, body: string) => `<details class="sub" data-keep="${key}"><summary><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span></summary>${body}</details>`;

/** Something that is on or off, as a button (a checkbox in a form uses the same look: label.switch). */
export const switchRow = (attr: string, on: boolean, title: string, sub = '', lead = '') => `<button class="switch" role="switch" aria-checked="${on}" ${attr}>${lead ? leadIn(lead) : ''}<span>${title}${sub ? `<small>${sub}</small>` : ''}</span><i aria-hidden="true"></i></button>`;

/** The round picture that starts a row which is not a plain listRow: an `em`, because `i` is the switch's own knob. */
export const leadIn = (art: string) => `<em class="lead" aria-hidden="true">${art}</em>`;

/** One tool of Setări as a tile: its name, its number, a small drawing of where it stands today, and a word on it. */
export const liveTile = (attr: string, title: string, value: string, art: string, sub: string) => `<button class="hb" ${attr}><span>${title}</span><b>${value}</b><i class="hb-a" aria-hidden="true">${art}</i><small>${sub}</small></button>`;

/** A place with its photo; on a tap the photo grows into the head of the screen it opens (motion.ts, glide). */
export const photoTile = (attr: string, pic: string, pos: string, title: string, sub: string) => `<button class="pic" ${attr}><i class="bk-ph" aria-hidden="true"><img src="${photo(pic)}" alt="" decoding="async" style="object-position:${pos}"></i><b>${title}</b><small>${sub}</small></button>`;

/** A few days as thin bars; a day without data keeps its stub. */
export const miniBars = (key: string, days: (number | null)[]) => `<i class="mini">${days.map((f, i) => `<i>${f == null ? '' : `<u data-bar="${key}-${i}" data-axis="y" data-to="${Math.max(0.1, Math.min(1, f)).toFixed(3)}"></u>`}</i>`).join('')}</i>`;

/** The previous and the next, with the name of what is on screen between them. */
export const pager = (title: string, sub: string, prev: string, next: string) => `<div class="pager"><button class="ib" ${prev}>${ic('back')}</button><p><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</p><button class="ib" ${next}>${ic('next')}</button></div>`;

/** A few values as bars, each with its number on top; the dashed line is what to reach. */
export function colBars(key: string, cols: { label: string; v: number | null; text: string }[], o: { max: number; name: string; ref?: { v: number; text: string } }): string {
  const h = (v: number) => `${Math.max(1.5, Math.min(100, (v / o.max) * 100)).toFixed(1)}%`;
  return `<figure class="cols chart-box" role="img" aria-label="${esc(o.name)}: ${esc(cols.filter((c) => c.v != null).map((c) => `${c.label} ${c.text}`).join(', '))}"><div class="cols-p">${o.ref ? `<i class="ref" style="bottom:${h(o.ref.v)}"><small>${esc(o.ref.text)}</small></i>` : ''}${cols.map((c, i) => `<div>${c.v == null ? '<b class="no">–</b>' : `<b>${esc(c.text)}</b><u style="height:${h(c.v)}" data-bar="${key}-${i}" data-axis="y" data-to="1"></u>`}</div>`).join('')}</div><div class="cols-x">${cols.map((c) => `<small>${esc(c.label)}</small>`).join('')}</div></figure>`;
}

/** A dish of the menu: the name and its small print, the dots, the number. */
export const dish = (name: string, small: string, value: string, attr = '') => {
  const inner = `<span><b>${name}</b>${small ? `<small>${small}</small>` : ''}</span><i class="dots" aria-hidden="true"></i><em>${value}</em>`;
  return attr ? `<button class="dish" ${attr}>${inner}</button>` : `<div class="dish">${inner}</div>`;
};

interface Macros { p: number; c: number; f: number }
/** Protein, carbs and fat by their letter, so the colour is never the only sign. */
export const pcg = (x: Macros) => `<span class="pcg"><i class="p"></i>P ${n0(x.p)}<i class="c"></i>C ${n0(x.c)}<i class="f"></i>G ${n0(x.f)}</span>`;

/** One macro of a food or a meal, as its part of the day's target. */
export const macroBar = (key: string, k: string, label: string, g: number, target: number) => `<li class="${k}"><span>${label}</span><i class="track"><u data-bar="${key}-${k}" data-to="${Math.min(1, g / (target || 1)).toFixed(3)}"></u></i><b>${n1(g)} g</b></li>`;

/** What an amount brings: its calories, then each macro against the day. The numbers move as the amount does. */
export const brings = (key: string, e: Macros & { kcal: number }, t: Macros, note = '') => `<p class="big kcal"><b data-count="${key}-k" data-to="${Math.round(e.kcal)}">${n0(e.kcal)}</b>kcal</p>
  <ul class="nut">${macroBar(key, 'p', 'Proteine', e.p, t.p)}${macroBar(key, 'c', 'Carbohidrați', e.c, t.c)}${macroBar(key, 'f', 'Grăsimi', e.f, t.f)}</ul>${note ? `<p class="hint">${note}</p>` : ''}`;

/** − the amount + : the number can also be typed, and its unit stands under it. */
export const amountBox = (o: { less: string; more: string; input: string; label: string; unit: string }) => `<div class="amount pill"><button type="button" class="step" ${o.less} aria-label="Mai puțin">${ic('minus')}</button><label>${o.label}<input type="text" inputmode="decimal" autocomplete="off" ${o.input}>${o.unit}</label><button type="button" class="step" ${o.more} aria-label="Mai mult">${ic('plus')}</button></div>`;

/** Something that takes a while: a glass that fills slowly, once. */
export const brew = (text: string) => `<div class="brew"><span class="orb"><u></u></span><p class="hint" role="status">${text}</p></div>`;

/** A small glass filled to `f`; its level moves from where it was (app.ts, data-bar). */
export const cup = (key: string, f: number, cls = '') => `<i class="cup ${cls}"><u data-bar="${key}" data-axis="y" data-to="${Math.max(0, Math.min(1, f)).toFixed(3)}"></u></i>`;

/** A round glass seen from the front: it fills up to the goal, and a reached goal gets its tick. */
export const orb = (key: string, f: number, done: boolean, inner = '') => `<span class="orb${done ? ' done' : ''}"><u data-bar="${key}" data-axis="y" data-to="${done ? 1 : Math.max(0, Math.min(0.94, f)).toFixed(3)}"></u>${inner || (done ? ic('check') : '')}</span>`;

export const LEVELS: Demand[] = ['high', 'moderate', 'low', 'rest'];
export const SHORT: Record<Demand, string> = { high: 'High', moderate: 'Mod', low: 'Low', rest: 'Rest' };
const LEVEL: Record<Demand, number> = { high: 4, moderate: 3, low: 2, rest: 1 };

/** Four rising bars: the same class reads the same without colour. */
export const lvl = (d: Demand) => `<span class="lvl ${d}" aria-hidden="true">${[1, 2, 3, 4].map((i) => `<i class="${i <= LEVEL[d] ? 'on' : ''}"></i>`).join('')}</span>`;
export const demandTag = (d: Demand) => `<span class="dm ${d}">${lvl(d)}${CARB_LABEL[d]}</span>`;

export const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }).replace('.', '');
export const comma = (v: number, digits = 2) => (digits === 1 ? n1(v) : v.toFixed(digits).replace('.', ','));

/** One planned session, its status, and how it went when the log knows. */
export function sessionRow(x: Session, p: DayPlan, date: string, today: string, next: Session | null, cancelled: string[]) {
  const status = sessionStatus(x, p.done, date, today, cancelled);
  const log = p.done.find((d) => d.block === x.id);
  const on = next?.id === x.id;
  const canCancel = date >= today && (status === 'planned' || status === 'cancelled');
  const detail = [`${x.min} min`, x.alt?.detail, log ? `făcut ${log.min || x.min} min${log.detail ? `, ${log.detail}` : ''}` : ''].filter(Boolean).join(', ');
  return `<li class="${status} ${on ? 'next' : ''}"><span><b>${esc(x.name)}</b><small>${esc(detail)}</small></span><em>${on ? 'Urmează' : STATUS_LABEL[status]}</em>${canCancel ? `<button class="ib" data-f="cancel" data-d="${date}" data-v="${esc(x.id)}" aria-label="${status === 'cancelled' ? 'Repune' : 'Anulează'} ${esc(x.name)}">${ic(status === 'cancelled' ? 'swap' : 'close')}</button>` : ''}</li>`;
}
