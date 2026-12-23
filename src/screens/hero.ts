/* The photo that opens a screen (2026-12-22, the user's own twelve photos), with its title and the one number that
   matters there. Every number comes from the logic the screens already use. */
import { esc, n0, n1 } from '../app.ts';
import { ledHtml } from './led.ts';

export const photo = (name: string) => `${import.meta.env.BASE_URL}photos/${name}.webp`;

export interface HeroIn {
  photo: string;
  /** CSS object-position of the photo. */
  pos?: string;
  /** A short line over the title, only when it says something about today. */
  kicker?: string;
  title: string;
  /** `from`: where the number starts running from, when that is not 0. */
  big?: { v: number; dec?: boolean; unit: string; key: string; from?: number };
  sub?: string;
  /** The kilograms on the display of the scale in the photo. */
  led?: number;
  /** Up to three facts under the number: value, what it is. */
  facts?: Array<[string, string]>;
}

export function photoHero(h: HeroIn): string {
  const big = h.big
    ? `<p class="num"><b data-count="em-${h.big.key}" data-to="${h.big.dec ? h.big.v.toFixed(1) : Math.round(h.big.v)}"${h.big.dec ? ' data-fmt="1"' : ''}${h.big.from == null ? '' : ` data-from="${h.big.from}"`}>${h.big.dec ? n1(h.big.v) : n0(h.big.v)}</b>${esc(h.big.unit)}</p>`
    : '';
  return `<header class="hero">
    <div class="ph"><img src="${photo(h.photo)}" alt="" decoding="async" fetchpriority="high" style="object-position:${esc(h.pos ?? '50% 50%')}">${h.led == null ? '' : ledHtml(h.led)}</div>
    ${h.kicker ? `<p class="kick">${esc(h.kicker)}</p>` : ''}<h1>${esc(h.title)}</h1>${big}${h.sub ? `<p class="sub">${esc(h.sub)}</p>` : ''}
    ${h.facts?.length ? `<div class="facts">${h.facts.map(([v, l]) => `<div><b>${esc(v)}</b><small>${esc(l)}</small></div>`).join('')}</div>` : ''}
  </header>`;
}
