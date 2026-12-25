/* The weighing (2026-12-23): the morning gate, Acasă and Rapoarte share the same box. The number can be typed, moved by
   100 g, or rolled under the needle of a ruler, the way a balance is read. Saving it first shows what it means, then
   opens the screen with the new number in it. */
import { ctx, n1, parseNum } from '../app.ts';
import { ic } from './icons.ts';
import { ledShow } from './led.ts';
import { haptic, still } from './motion.ts';
import { shortDate } from './parts.ts';
import { audioOn, trendNow, trophyCheck, trophyInit, weighReveal } from './show.ts';
import { latestKg } from './state.ts';
import { planAuto } from './weekly.ts';

/** Kilograms the ruler reaches on each side of the last weighing. */
const REACH = 15;
const round1 = (v: number) => Math.round(v * 10) / 10;

/** What was dialled but not saved yet: the gate is drawn again when a photo is taken, and must not lose it. */
let draft: { day: string; kg: number } | null = null;

/** The number the box starts from: the one dialled a moment ago, today's, or the last one known. */
export function dialled(): number {
  const today = ctx.today();
  return draft?.day === today ? draft.kg : ctx.get().weights[today] ?? latestKg();
}

export function weighBox(id: string): string {
  const s = ctx.get(), today = ctx.today(), kg = dialled();
  const from = Math.round(kg) - REACH;
  const last = Object.keys(s.weights).filter((d) => d < today).sort().at(-1), was = last ? s.weights[last] : undefined;
  const marks = Array.from({ length: REACH * 20 + 1 }, (_, i) => (i % 10 ? '<li></li>' : `<li><b>${from + i / 10}</b></li>`)).join('');
  return `<div class="wbox" data-wbox data-from="${from}">
    <label><span class="sr">Greutate în kilograme</span><span class="wnum"><b aria-hidden="true">${n1(kg)}</b><input id="${id}" type="text" inputmode="decimal" value="${n1(kg)}" autocomplete="off"></span><i>kg</i></label>
    <div class="wrule"><button type="button" class="step" data-kg="-0.1" aria-label="Scade 100 de grame">${ic('minus')}</button><div class="needle"><div class="ruler" aria-hidden="true"><ol>${marks}</ol></div></div><button type="button" class="step" data-kg="0.1" aria-label="Crește cu 100 de grame">${ic('plus')}</button></div>
    ${last && was != null ? `<p class="hint">Ultima cântărire: ${n1(was)} kg, ${shortDate(last)}.</p>` : ''}</div>`;
}

/** Ties the number and the ruler together, in both directions. */
export function weighBind(root: ParentNode | null) {
  root?.querySelectorAll<HTMLElement>('[data-wbox]').forEach((box) => {
    const input = box.querySelector('input'), same = box.querySelector('.wnum > b'), rule = box.querySelector<HTMLElement>('.ruler'), list = rule?.querySelector('ol');
    if (!input || !same || !rule || !list) return;
    const from = Number(box.dataset['from']), px = list.children[0]?.getBoundingClientRect().width || 9;
    // on the gate the photo is right above, and its scale shows what is dialled
    const gate = !!box.closest('.gate');
    const keep = (kg: number) => { if (kg > 30 && kg < 350) { draft = { day: ctx.today(), kg: round1(kg) }; if (gate) ledShow(kg); } };
    /** The unit stands right after the last digit: an unseen copy of the number gives the field its width. */
    const fit = () => { same.textContent = input.value || '0'; };
    // while the app itself moves the ruler, the number must not follow it
    let held = false, letGo = 0, rest = 0;
    const roll = (kg: number, ms: number) => {
      const left = Math.round((kg - from) * 10) * px;
      if (!(left >= 0 && left <= (list.children.length - 1) * px + 1)) return;
      const was = rule.scrollLeft;
      held = true;
      rule.scrollLeft = left;
      if (!still() && was !== left) list.animate([{ transform: `translateX(${Math.max(-260, Math.min(260, left - was))}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.16, 1, .3, 1)' });
      window.clearTimeout(letGo);
      letGo = window.setTimeout(() => { held = false; }, 140);
    };
    const now = () => parseNum(input.value);
    rule.scrollLeft = Math.round((now() - from) * 10) * px + 12 * px;
    roll(now(), 900);
    rule.addEventListener('scroll', () => {
      if (held) return;
      const text = n1(from + Math.round(rule.scrollLeft / px) / 10);
      if (text !== input.value) { input.value = text; fit(); keep(now()); }
      window.clearTimeout(rest);
      rest = window.setTimeout(() => haptic('light'), 160);
    }, { passive: true });
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => { fit(); keep(now()); roll(now(), 420); });
    box.querySelectorAll<HTMLButtonElement>('[data-kg]').forEach((b) => b.addEventListener('click', () => {
      const kg = round1((now() || 0) + Number(b.dataset['kg']));
      input.value = n1(kg); fit(); keep(kg); roll(kg, 320);
    }));
  });
}

/** Today's weight, everywhere it is used: the chart, the profile (the plan, the protein floor, water) and the plan's own
 *  weekly check, which a weighing can close. `anew`: the screen under it has not been seen yet, or draws itself again. */
export function saveWeight(typed: string, anew: () => boolean = () => true): boolean {
  const s = ctx.get(), profile = s.profile, today = ctx.today(), kg = parseNum(typed);
  if (!(kg > 30 && kg < 350) || !profile) { ctx.toast('Scrie greutatea în kilograme, de exemplu 82,5.'); return false; }
  audioOn();
  const before = s.weights[today], beforeProfile = profile.weightKg, beforeTrend = trendNow();
  trophyInit();
  s.weights[today] = kg;
  profile.weightKg = kg;
  draft = null;
  ctx.close(); ctx.commit();
  const undo = () => {
    if (before == null) delete s.weights[today]; else s.weights[today] = before;
    profile.weightKg = beforeProfile;
    ctx.commit(); ctx.render();
  };
  // the number lands like a result; the screen, then any trophy the trend has passed, come after it
  weighReveal(kg, beforeTrend, () => {
    ctx.fresh = anew();
    // when the week's check changes the plan, its own word says what changed
    if (!planAuto('data')) { ctx.render(); ctx.toast(`Greutate salvată: ${n1(kg)} kg.`, undo); }
    trophyCheck(500);
  });
  return true;
}

/** The same box as a sheet, from Acasă and from Rapoarte. */
export function openWeigh() {
  ctx.open(`<h2>Cântărirea de azi</h2><p class="hint">Dimineața, după baie, pe același cântar.</p>
    ${weighBox('kg')}
    <button class="primary wide" id="kgsave">Salvează</button>`, 'Cântărirea de azi');
  weighBind(document.querySelector('#sheet'));
  document.querySelector('#kgsave')?.addEventListener('click', () => { saveWeight(document.querySelector<HTMLInputElement>('#kg')?.value ?? ''); });
}
