/* Carb Cycling: the week, timing, patterns and rules. Today's numbers live on Azi. */
import { esc } from '../app.ts';
import { CARB_LABEL, DEMAND_LABEL, type DayPlan, type Demand } from '../logic/training.ts';
import { configView, insightsView, timingView } from './carbmore.ts';
import { dayDetail, weekView } from './carbweek.ts';
import { back, head } from './parts.ts';

export type View = 'week' | 'timing' | 'insights' | 'config';
const TABS: [View, string][] = [['week', 'Săptămâna'], ['timing', 'Timing'], ['insights', 'Tipare'], ['config', 'Reguli']];

/** Where the user is inside Carb Cycling. */
interface Place { view: View; detail: string; week: number; pick: string; tday: string; /** The tab that opened a day, for the way back. */ from: '' | 'azi' | 'cicl' }
export const cv: Place = { view: 'week', detail: '', week: 0, pick: '', tday: '', from: '' };

export function openCarbs(view: View) { cv.view = view; cv.detail = ''; cv.from = ''; }

/** How the day came to be what it is: training, then its load, then the class. */
export function flow(p: DayPlan, demand: Demand) {
  const names = p.planned.filter((x) => x.min > 0).map((x) => x.name);
  const work = names.length ? `${names[0]}${names.length > 1 ? ` și încă ${names.length - 1}` : ''}` : 'Odihnă';
  const [level = ''] = DEMAND_LABEL[demand].split(' ');
  return `<ol class="flow"><li><span>Antrenament</span><b>${esc(work)}</b></li><li><span>Cerere</span><b>${level}${p.rating.load ? `, încărcare ${p.rating.load}` : ''}</b></li><li><span>Clasă</span><b>${CARB_LABEL[demand]}</b></li></ol>`;
}

export function carbsHtml() {
  if (cv.detail) return dayDetail(cv.detail);
  const views: Record<View, () => string> = { week: weekView, timing: timingView, insights: insightsView, config: configView };
  const top = cv.view === 'config' ? head('Reguli', 'Cum devine antrenamentul țintă de carbohidrați.') : head('Calendarul de carbo', 'Carbohidrații urmează antrenamentele, totalul săptămânii rămâne.');
  return `${back()}${top}<nav class="seg" aria-label="Calendarul de carbo">${TABS.map(([k, l]) => `<button data-f="cv" data-v="${k}" class="${cv.view === k ? 'on' : ''}" ${cv.view === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>
  ${views[cv.view]()}`;
}
