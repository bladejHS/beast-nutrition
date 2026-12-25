/* The pictures of the peptide screens, in the app's own language (2026-12-23): a treatment is a ring that closes from
   one dose to the next, the doses in turn are a staircase, its days are a calendar, and the sites stand on a drawn body.
   Pictures only: every number comes from the logic the screens already use, and none of them proposes a dose. */
import { de, esc, n1 } from '../app.ts';
import { ic } from './icons.ts';
import { outline } from './outline.ts';
import { ring } from './parts.ts';

/** The colour the user gave a peptide: for what is drawn with it, and deeper for a disc that carries ivory words. */
const TINTS: Record<string, [string, string]> = {
  '#ff3b5c': ['#d0405c', '#8a1e36'], '#ff8a3d': ['#c98c39', '#8a5a20'], '#b06bff': ['#a27ccb', '#5f427f'], '#3da9ff': ['#5293c8', '#33618a'], '#ff5fa8': ['#cc6d95', '#8b4060'],
};
export const tint = (color?: string) => { const t = TINTS[color ?? '']; return t ? `--l1:${t[0]};--l2:${t[1]}` : ''; };

/** In words, when the next dose is. `left`: days (0 = today, negative = late), null when nothing says. */
export const dueWord = (left: number | null) => (left == null ? '–' : left <= 0 ? 'Azi' : left === 1 ? 'Mâine' : String(left));
export const dueLine = (left: number | null) => (left == null ? '' : left < 0 ? `Întârziată ${left === -1 ? 'cu o zi' : `cu ${-left} ${de(left)}zile`}` : left === 0 ? 'Azi' : left === 1 ? 'Mâine' : `Peste ${left} ${de(left)}zile`);

/** The ring of a treatment: it closes on the day of the dose. Large, it holds the days left; in a list, its vial. */
export function dueRing(key: string, left: number | null, every: number, o: { color?: string | undefined; large?: boolean } = {}): string {
  const f = left == null ? 0 : Math.max(0.06, Math.min(1, 1 - Math.max(0, left) / Math.max(1, every)));
  const word = dueWord(left);
  return `<span class="due" style="${tint(o.color)}" aria-hidden="true">${ring(`due-${esc(key)}`, f, false, o.large ? `<b class="${/^\d/.test(word) ? '' : 'w'}">${word}</b>` : ic('vial'), o.large ? 'xl' : '')}</span>`;
}

/** Where the six sites are on the outline seen from the front: the person's left is on the right of the picture. */
const SITE_XY: [number, number][] = [[23.2, 33], [16.8, 33], [24.7, 46], [15.3, 46], [30.2, 24.5], [9.8, 24.5]];

/** The body with the sites in use: the next one marked, the last one ringed. `count`: how many of them rotate. */
export function siteMap(names: readonly string[], next: number, history: number[], count = names.length, color?: string): string {
  const last = history.at(-1);
  const dots = SITE_XY.slice(0, count).map(([x, y], i) => `<circle class="${i === next ? 'next' : i === last ? 'last' : ''}" cx="${x}" cy="${y}" r="${i === next ? 2.6 : 1.9}" style="--k:${i}"/>`).join('');
  return `<div class="sites" style="${tint(color)}">${outline('front', dots)}
    <div><small>Locul următor</small><b>${esc(names[next] ?? '')}</b><p>${last == null ? 'Se schimbă singur, pe rând.' : `Ultima dată: ${esc((names[last] ?? '').toLowerCase())}.`}</p></div></div>`;
}

/** The doses as a staircase, four weeks on each step: the ones behind are drawn, the one now as far as its weeks went. */
export function doseSteps(ladder: readonly number[], now: number, weeks: number): string {
  const at = ladder.indexOf(now), last = Math.max(1, ladder.length - 1);
  return `<ol class="stair chart-box" style="--last:${last}">${ladder.map((x, k) => {
    const f = k < at ? 1 : k === at ? Math.max(0.05, Math.min(1, weeks / 4)) : 0;
    return `<li class="${k === at ? 'now' : k < at ? 'past' : ''}" style="--k:${k}"${k === at ? ' aria-current="step"' : ''}><p><b>${String(x).replace('.', ',')}</b><i class="track"><u data-bar="step-${k}" data-to="${f.toFixed(2)}"></u></i></p><small>${k === ladder.length - 1 ? '<i>apoi</i> rămâi' : `<i>săpt.</i> ${k * 4 + 1}–${k * 4 + 4}`}</small></li>`;
  }).join('')}</ol>`;
}

/** The pace of weight loss on a band from 0 to 2% a week, the target 0.5–1% lit. */
export function paceScale(loss: number): string {
  const at = (v: number) => `${((Math.max(0, Math.min(2, v)) / 2) * 100).toFixed(1)}%`;
  // the word follows the number on the screen, not the decimals behind it
  const r = Math.round(loss * 10) / 10;
  const word = r > 1.5 ? 'prea repede' : r > 1 ? 'puțin peste țintă' : r >= 0.5 ? 'în țintă' : r < 0 ? 'greutatea crește' : 'mai lent decât ținta';
  return `<p class="big"><b>${r > 0 ? '−' : r < 0 ? '+' : ''}${n1(Math.abs(r))}</b>% pe săptămână, ${word}</p>
    <div class="scale" role="img" aria-label="Ritmul: ${r < 0 ? 'crești cu' : 'scazi cu'} ${n1(Math.abs(r))}% pe săptămână, ținta e să scazi cu 0,5 până la 1"><i class="ok mid" style="left:${at(0.5)};width:${at(0.5)}"></i><i class="at" style="left:${at(loss)}"></i><small style="left:${at(0.5)}">0,5</small><small style="left:${at(1)}">1</small></div>`;
}

/** A U-100 insulin syringe filled to where the plunger has to stop. `parts`: what is drawn first and what after it. */
export function syringeArt(parts: number[]): string {
  const total = parts.reduce((a, b) => a + b, 0);
  // the short syringe holds 50 units; what does not fit in it is shown on the long one
  const max = total <= 50 ? 50 : 100, step = max / 5;
  let from = 0;
  const fills = parts.map((v, i) => { const at = from; from += v; return `<i class="${i ? 'two' : ''}" style="left:${((at / max) * 100).toFixed(2)}%;width:${((Math.min(v, max - at) / max) * 100).toFixed(2)}%"><u data-bar="syr-${i}" data-to="1"></u></i>`; }).join('');
  const text = String(Math.round(total * 10) / 10).replace('.', ',');
  return `<div class="syr-a" role="img" aria-label="Seringa U-100 trasă până la gradația ${text}">
    <div class="needle"></div><div class="barrel">${fills}<i class="stop" style="left:${Math.min(100, (total / max) * 100).toFixed(2)}%"><b>${text}</b></i>
      <p>${Array.from({ length: 6 }, (_, i) => `<small style="left:${i * 20}%">${i * step}</small>`).join('')}</p></div><div class="rod" style="--at:${Math.min(1, total / max).toFixed(3)}"></div></div>`;
}

export interface CalDay { label: string; cls: string; title?: string }
const WEEK = ['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'];
/** Weeks one under the other, a round cell for each day; `side` names each row. */
export function doseCal(weeks: CalDay[][], o: { name: string; side?: string[]; head?: boolean; color?: string }): string {
  return `<div class="cal${o.side ? ' sided' : ''}" role="img" aria-label="${esc(o.name)}" style="${tint(o.color)}">
    ${o.head === false ? '' : `<p>${o.side ? '<small></small>' : ''}${WEEK.map((d) => `<small>${d}</small>`).join('')}</p>`}
    ${weeks.map((w, i) => `<div style="--k:${i}">${o.side ? `<small>${esc(o.side[i] ?? '')}</small>` : ''}${w.map((d) => `<i class="${d.cls}"${d.title ? ` title="${esc(d.title)}"` : ''}>${esc(d.label)}</i>`).join('')}</div>`).join('')}</div>`;
}
