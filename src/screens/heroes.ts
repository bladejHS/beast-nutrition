/* The photo that opens each screen (2026-12-22): which picture, and the one live number it carries. */
import { ctx, de, n0, n1, signed } from '../app.ts';
import type { Tab } from '../app.ts';
import { RECIPES } from '../data/cookbook.ts';
import { GAIN, planName } from '../logic/calc.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { trendAlpha, trendChange, weightTrend } from '../logic/trend.ts';
import { bookHero } from './book.ts';
import { cycleHero } from './cycletab.ts';
import { fuelView } from './fuel.ts';
import { photoHero } from './hero.ts';
import { dayFuel, latestKg } from './state.ts';
import { suplCount } from './supl.ts';

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 864e5);

/** What runs now on the fasting screen, in a sentence. */
function fastSub(): string {
  const { active, prog, f24 } = ctx.get().fast;
  if (active?.type === 'fixed') return `Ritmul ${active.protocol}, în fiecare zi.`;
  if (active) return prog?.pausedSince ? 'Programul progresiv e pe pauză.' : 'Programul progresiv, în fiecare zi.';
  if (f24) return f24.days.length ? `${f24.days.length === 1 ? 'O zi' : 'Două zile'} pe săptămână, de la cină la cină.` : 'Postul de 24 h așteaptă să îi alegi ziua.';
  return 'O fereastră de mâncat, aceeași în fiecare zi. Alegi ritmul mai jos.';
}

/** The hero of a tab, or '' where the screen keeps its own top (sub-screens, the peptide screens, Acasă). */
export function tabHero(tab: Tab): string {
  const s = ctx.get();
  const today = ctx.today();
  if (!s.plan) return '';
  switch (tab) {
    case 'mese': {
      const t = dayFuel(today), ate = totals(dayMeals(s, today)).kcal;
      return photoHero({ photo: 'lunch', pos: '50% 0%', title: 'Plan alimentar', big: { v: t.kcal, unit: 'kcal azi', key: 'mese' }, sub: ate ? `Ai notat ${n0(ate)} kcal până acum.` : 'Nimic notat încă azi.', facts: [[`${n0(t.p)} g`, 'proteine'], [`${n0(t.c)} g`, 'carbohidrați'], [`${n0(t.f)} g`, 'grăsimi']] });
    }
    case 'supl': {
      const [done, all] = suplCount();
      return photoHero({ photo: 'bowl', pos: '50% 50%', title: 'Suplimente', big: { v: done, unit: `din ${all} luate azi`, key: 'supl' }, sub: 'Ce arată studiile până în decembrie 2026.' });
    }
    case 'corp': {
      const dates = Object.keys(s.weights).sort();
      const kg = latestKg();
      const first = dates[0] ? s.weights[dates[0]] ?? kg : kg;
      const wk = trendChange(weightTrend(s.weights, trendAlpha(s.plan.phase)));
      const facts: [string, string][] = [[`${signed(kg - first)} kg`, 'de la start']];
      if (wk != null) facts.push([`${signed(wk)} kg`, 'în 7 zile']);
      facts.push([String(dates.length), dates.length === 1 ? 'cântărire' : `${de(dates.length)}cântăriri`]);
      return photoHero({ photo: 'scale', pos: '50% 100%', led: kg, kicker: s.weights[today] != null ? 'Cântărit azi' : 'Încă nu te-ai cântărit azi', title: 'Rapoarte', big: { v: kg, dec: true, unit: 'kg', key: 'corp', from: first }, facts });
    }
    case 'fuel': {
      if (fuelView() !== 'home') return '';
      const day = Math.max(1, daysBetween(s.plan.startDate, today) + 1);
      const month = s.plan.gain ? GAIN[s.plan.gain].month : null;
      const pace: [string, string] = s.plan.phase === 'cut' ? [`${n1(s.plan.ratePct)}%`, 'pe săptămână']
        : month ? [`+${month.map((v) => v.toLocaleString('ro-RO')).join('–')}%`, 'pe lună'] : ['±1,5 kg', 'marja'];
      return photoHero({ photo: 'chef', pos: '50% 40%', kicker: s.plan.phase === 'cut' ? 'Deficit, ajustat automat' : planName(s.plan), title: 'Setări', big: { v: day, unit: day === 1 ? 'zi de plan' : `${de(day)}zile de plan`, key: 'fuel' }, facts: [[n0(s.plan.macros.kcal), 'kcal țintă'], pace, [String(s.fuel.prefs.meals), 'mese pe zi']] });
    }
    case 'glp1': {
      const g = s.glp1;
      return photoHero({ photo: 'kit', pos: '50% 60%', ...(g.on ? { kicker: `${g.shots.length} ${g.shots.length === 1 ? 'injecție notată' : `${de(g.shots.length)}injecții notate`}` } : {}), title: 'Semaglutidă', ...(g.on ? { big: { v: g.mg, dec: !Number.isInteger(g.mg), unit: 'mg pe săptămână', key: 'glp1' } } : { sub: 'O dată pe săptămână, cu medicul, urmărită lângă nutriție și analize.' }) });
    }
    case 'cjc': return photoHero({ photo: 'kit', pos: '50% 70%', title: 'CJC-1295 + Ipamorelin', sub: 'Seara, înainte de culcare.' });
    case 'cook': return photoHero({ photo: 'pan', pos: '50% 60%', title: 'Cookbook', big: { v: RECIPES.length, unit: `${de(RECIPES.length)}rețete`, key: 'cook' }, sub: 'Cu preparare și macronutrienți.' });
    case 'chal': return photoHero({ photo: 'burger', pos: '50% 45%', title: 'Provocări', sub: 'Fără zahăr, fast-food sau junk food: o zi la rând, apoi încă una.' });
    case 'post': return photoHero({ photo: 'plate', pos: '50% 60%', title: 'Post', sub: fastSub() });
    case 'carte': return bookHero();
    case 'cicl': return cycleHero();
    default: return '';
  }
}
