/* The photo that opens each tab (2026-12-22, Bordeaux): which picture, and the one live number it carries. */
import { ctx, n0, n1 } from '../app.ts';
import type { Tab } from '../app.ts';
import { RECIPES } from '../data/cookbook.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { emHero } from './ember.ts';
import { dayFuel, latestKg } from './state.ts';
import { fuelView } from './fuel.ts';
import { suplCount } from './supl.ts';
import { bookHero } from './book.ts';
import { GAIN, planName } from '../logic/calc.ts';

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 864e5);

/** The hero of a tab, or '' where the screen keeps its own top (sub-screens, the peptide screens, Acasă). */
export function tabHero(tab: Tab): string {
  const s = ctx.get();
  const today = ctx.today();
  if (!s.plan) return '';
  if (tab === 'mese') {
    const t = dayFuel(today), ate = totals(dayMeals(s, today));
    return emHero({ photo: 'prep', pos: '50% 72%', kicker: `Azi · ${n0(ate.kcal)} kcal notate`, title: 'Plan alimentar', big: { v: t.kcal, unit: 'kcal', key: 'mese' }, chips: [[`${n0(t.p)} g`, 'proteine'], [`${n0(t.c)} g`, 'carbo'], [`${n0(t.f)} g`, 'grăsimi']] });
  }
  if (tab === 'supl') {
    const [done, all] = suplCount();
    return emHero({ photo: 'bowl', pos: '50% 50%', kicker: done === all ? 'Toate luate azi' : 'Bifează ce ai luat', title: 'Suplimente', big: { v: done, unit: `/ ${all} azi`, key: 'supl' }, sub: 'Doar ce are dovezi solide, la ora potrivită.' });
  }
  if (tab === 'corp') {
    const dates = Object.keys(s.weights).sort();
    const kg = latestKg();
    const first = dates[0] ? s.weights[dates[0]]! : kg;
    const weekAgo = [...dates].reverse().find((d) => d <= addDays(today, -7));
    const wk = weekAgo ? kg - s.weights[weekAgo]! : null;
    const sign = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${n1(Math.abs(v))} kg`;
    return emHero({ photo: 'scale', pos: '50% 100%', kicker: s.weights[today] != null ? 'Cântărit azi' : 'Încă nu te-ai cântărit azi', title: 'Rapoarte', big: { v: kg, dec: true, unit: 'kg', key: 'corp' }, chips: [[sign(kg - first), 'de la start'], [wk == null ? '—' : sign(wk), 'în 7 zile'], [String(dates.length), 'cântăriri']] });
  }
  if (tab === 'fuel' && fuelView() === 'home') {
    const day = Math.max(1, daysBetween(s.plan.startDate, today) + 1);
    const month = s.plan.gain ? GAIN[s.plan.gain].month : null;
    const pace: [string, string] = s.plan.phase === 'cut' ? [`${n1(s.plan.ratePct)}%`, 'pe săptămână']
      : month ? [`+${month.map((v) => v.toLocaleString('ro-RO')).join('–')}%`, 'pe lună'] : ['±1,5 kg', 'banda'];
    return emHero({ photo: 'chef', pos: '50% 40%', kicker: s.plan.phase === 'cut' ? 'Deficit, ajustat automat' : planName(s.plan), title: 'Setări', big: { v: day, unit: day === 1 ? 'zi de plan' : 'zile de plan', key: 'fuel', pre: '' }, chips: [[`${n0(s.plan.macros.kcal)}`, 'kcal țintă'], pace, [String(s.fuel.prefs.meals), 'mese pe zi']] });
  }
  if (tab === 'glp1') {
    const g = s.glp1;
    return emHero({ photo: 'kit', pos: '50% 60%', kicker: g.on ? `${g.shots.length} ${g.shots.length === 1 ? 'injecție notată' : 'injecții notate'}` : 'Cu medicul', title: 'Semaglutidă', ...(g.on ? { big: { v: g.mg, dec: !Number.isInteger(g.mg), unit: 'mg pe săptămână', key: 'glp1' } } : { sub: 'O dată pe săptămână, urmărită lângă nutriție și analize.' }) });
  }
  if (tab === 'cjc') return emHero({ photo: 'kit', pos: '50% 70%', tint: '#5b3cc4', kicker: 'Seara, înainte de culcare', title: 'CJC-1295 + Ipamorelin' });
  if (tab === 'cook') return emHero({ photo: 'pan', pos: '50% 60%', kicker: 'Rețete cu macronutrienți', title: 'Cookbook', big: { v: RECIPES.length, unit: 'rețete', key: 'cook' } });
  if (tab === 'chal') return emHero({ photo: 'burger', pos: '50% 45%', kicker: 'Zahăr, fast-food, junk food', title: 'Provocări 0', sub: 'O zi la rând, apoi încă una.' });
  if (tab === 'post') return emHero({ photo: 'plate', pos: '50% 60%', kicker: s.fast.active ? 'Post în desfășurare' : 'Niciun post pornit', title: 'Post' });
  if (tab === 'carte') return bookHero();
  if (tab === 'cicl') return emHero({ photo: 'flatlay', pos: '50% 50%', kicker: 'Carbohidrații după antrenament', title: 'Carb cycling' });
  return '';
}
