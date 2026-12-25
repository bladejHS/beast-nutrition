/* The picture Acasă opens on (2026-12-24): the number stands in the sky of this hour, and under it the day's liquid is
   the sea. The meals float on it at their hours, and the sun, or the moon, stands where the day has got to. */
import { esc, nowMinutes } from '../app.ts';
import { dayLine, depths, hoursShown, lightAt, nightAt, rgb, sunHeight, sunHours, type Rgb } from '../logic/horizon.ts';
import { liquidHtml } from './liquid.ts';

/** A meal on the line of the day; `i` is its place in the day's list. */
export interface Bead { i: number; time: string; title: string; state: 'eaten' | 'next' | 'later' }

const PAGE: Rgb = [18, 10, 28];
const STATE = { eaten: 'mâncată', next: 'urmează', later: 'mai târziu' } as const;
/** Where the stars are, as shares of the page's width and px from the top: to the right, clear of the number. */
const STARS = [[0.72, 190, 1.7], [0.83, 178, 1.2], [0.93, 206, 1.8], [0.66, 232, 1.2], [0.87, 246, 1.4], [0.77, 262, 1], [0.95, 278, 1.2], [0.69, 296, 1.3], [0.9, 314, 1]] as const;
/** The light on the water: how far down each stroke is, how wide, how far to the side and how strong. The ones in the
 *  row of the hours step aside when an hour is written there. */
const GLINTS = [[4, 26, 0, 0.55], [10, 40, 1, 0.38], [17, 22, -4, 0.28], [25, 30, 3, 0.2], [35, 16, -3, 0.15], [46, 18, 1, 0.1]] as const;

function dayOfYear(d: Date): number {
  return Math.round((d.getTime() - new Date(d.getFullYear(), 0, 1, 12).getTime()) / 864e5) + 1;
}
/** The clock runs an hour ahead in summer. */
const summerTime = (d: Date) => d.getTimezoneOffset() < Math.max(new Date(d.getFullYear(), 0, 1).getTimezoneOffset(), new Date(d.getFullYear(), 6, 1).getTimezoneOffset());

/** The sky and the sea at `level`, and the day's `beads` for the stretch of page they float on; `light` holds the colours
 *  of the hour, for the whole of the top. `live`: the day is today, so the sun has its place. */
export function horizon(date: string, meals: Bead[], level: number, live: boolean): { light: string; scene: string; beads: string } {
  const now = nowMinutes(), noon = new Date(`${date}T12:00:00`), sun = sunHours(dayOfYear(noon), summerTime(noon));
  const l = lightAt(now, sun), night = nightAt(now, sun), line = dayLine(meals.map((m) => m.time));
  const at = meals.map((m) => line.at(m.time)), x = line.now(now).toFixed(4);
  const shown = hoursShown(at, meals.findIndex((m) => m.state === 'next'), 0.125);
  const moon = now < sun.rise || now > sun.set, crowded = at.some((y, k) => shown[k] && Math.abs(y - Number(x)) < 0.11);
  const light = [
    ['--sky-0', rgb(l.top)], ['--sky-1', rgb(l.mid)], ['--sky-2', rgb(l.low)], ['--disc', rgb(l.disc)], ['--glow', rgb(l.disc, 0.24)], ['--glow-2', rgb(l.disc, 0.11)], ['--glow-3', rgb(l.disc, 0.035)], ['--lift', `${Math.round(sunHeight(now, sun) * 31)}px`],
    ...depths(l.sea, PAGE).map((c, i) => [`--s${i}`, rgb(c)]),
  ].map(([k, v]) => `${k}:${v}`).join(';');
  const stars = night ? `<i class="stars" style="opacity:${night.toFixed(2)}">${STARS.map(([sx, y, size]) => `<i style="left:${sx * 100}%;top:calc(var(--top) + ${y - 47}px);width:${size}px;height:${size}px"></i>`).join('')}</i>` : '';
  const disc = live ? `<i class="sun${moon ? ' moon' : ''}" data-ride="${x}" data-calm><i></i></i>` : '';
  const glints = live ? `<i class="glints" data-ride="${x}" data-calm>${GLINTS.filter(([y]) => !crowded || y < 11 || y > 30).map(([y, w, dx, o], k) => `<i style="--k:${k};top:${y}px;left:${dx - w / 2}px;width:${w}px;opacity:${o}"></i>`).join('')}</i>` : '';
  const bead = (m: Bead, k: number) => {
    const name = `${m.title}, ${m.time}, ${STATE[m.state]}`, inner = `<i style="--k:${k}"></i>${shown[k] ? `<small>${esc(m.time)}</small>` : ''}`;
    const place = `class="bead ${m.state}" data-ride="${(at[k] ?? 0.5).toFixed(4)}"`;
    return live ? `<button ${place} data-az="mopen" data-m="${m.i}" aria-label="${esc(name)}">${inner}</button>` : `<span ${place}>${inner}</span>`;
  };
  return { light, scene: liquidHtml('home', level, 'sky', { behind: stars + disc, over: glints }), beads: meals.map(bead).join('') };
}
