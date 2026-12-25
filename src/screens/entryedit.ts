/* Editing a food already logged on Azi (2026-11-28, the user: "să pot edita ce produse adaug în azi"). A tap on the
   food opens it: the amount (the values follow it, the way they were computed when it was added), the name, and the
   meal it sits in. A food brought from MyFitnessPal has no weight, so there the numbers themselves are edited. */
import { afterRender, ctx, esc, inField, n0, nb, parseAmount, parseNum } from '../app.ts';
import { dayMeals, type Entry } from '../logic/store.ts';
import { foodArt } from './foodart.ts';
import { slotName } from './fuel.ts';
import { haptic } from './motion.ts';
import { amountBox, brings } from './parts.ts';
import { dayFuel, mealSlots } from './state.ts';

/** The most one food can weigh in a meal; over it, a digit too many was typed. */
export const MOST_G = 5000;
/** What to say when the amount in the field cannot be right. */
export const amountAsked = (servings: boolean, grams: number) => (grams > MOST_G ? 'Cantitatea e prea mare. Verifică cifrele.' : servings ? 'Scrie numărul de porții.' : 'Scrie cantitatea în grame.');

/** The entry at another amount: every value scales with the grams, the micronutrients too. */
export function rescale(e: Entry, g: number): Entry {
  if (!(e.g > 0) || !(g > 0)) return e;
  const k = g / e.g;
  const r1 = (v: number) => Math.round(v * k * 10) / 10;
  const m = e.m ? Object.fromEntries(Object.entries(e.m).map(([key, v]) => [key, Math.round((v ?? 0) * k * 100) / 100])) as Entry['m'] : undefined;
  return { ...e, g: Math.round(g * 10) / 10, kcal: Math.round(e.kcal * k), p: r1(e.p), c: r1(e.c), f: r1(e.f), fiber: r1(e.fiber), ...(m ? { m } : {}) };
}

export function openEntryEdit(day: string, slot: number, id: string) {
  const s = ctx.get();
  const e = dayMeals(s, day)[slot]?.find((x) => x.id === id);
  if (!e) return;
  const byWeight = e.g > 0;
  // added by servings: the amount is edited in servings (2026-11-28)
  const pg = byWeight && e.pg && e.pg > 0 ? e.pg : 0;
  const shown = pg ? Math.round((e.g / pg) * 100) / 100 : e.g;
  const field = (name: string, label: string, v: number) => `<label class="field">${label}<input name="${name}" type="text" inputmode="decimal" value="${inField(v, 1)}" autocomplete="off"></label>`;
  ctx.open(`<form id="entf" class="food">${foodArt(e.name, [e.name], 'big')}<h2>${esc(e.name)}</h2>
      ${byWeight
        ? `${amountBox({ less: 'data-estep="-1"', more: 'data-estep="1"', input: `id="eg" name="g" value="${inField(shown)}"`, label: `<span class="sr">${pg ? 'Număr de porții' : 'Cantitate în grame'}</span>`, unit: `<span class="unit">${pg ? `porții de ${nb(n0(pg), 'g')}` : 'grame'}</span>` })}
           <div id="epv"></div>`
        : `<p class="hint">Adus din MyFitnessPal, fără gramaj: schimbi direct valorile.</p><div class="grid2">${field('kcal', 'Calorii', e.kcal)}${field('p', 'Proteine, g', e.p)}${field('c', 'Carbohidrați, g', e.c)}${field('f', 'Grăsimi, g', e.f)}</div>`}
      <label class="field">Nume<input name="name" value="${esc(e.name)}" autocomplete="off"></label>
      <label class="field">Masa<select name="slot" ${e.from ? 'disabled' : ''}>${Array.from({ length: Math.max(mealSlots(day).times.length, slot + 1) }, (_, i) => `<option value="${i}" ${i === slot ? 'selected' : ''}>${esc(slotName(day, i))}</option>`).join('')}</select></label>
      ${e.from ? '<p class="hint">Face parte dintr-o masă din plan, așa că rămâne la masa ei.</p>' : ''}
      <button class="primary wide">Salvează</button>
      <button type="button" class="ghost wide" id="entdel" data-del="${slot}:${esc(e.id)}">Șterge alimentul</button>
    </form>`, esc(e.name));

  // the delete itself is Azi's (today.ts, with its undo); the sheet only closes first
  document.querySelector('#entdel')?.addEventListener('click', () => ctx.close());
  const form = document.querySelector<HTMLFormElement>('#entf');
  if (!form) return;
  const g = form.querySelector<HTMLInputElement>('#eg');
  const typed = pg ? parseNum : parseAmount;
  const pv = form.querySelector<HTMLElement>('#epv'), t = dayFuel(day);
  const paint = (first = false) => {
    if (!g || !pv) return;
    const x = rescale(e, (typed(g.value) || 0) * (pg || 1));
    pv.innerHTML = brings('edit', x, t, pg ? `${nb(n0(x.g), 'g')} în total.` : '');
    afterRender(pv, first);
  };
  paint(true);
  g?.addEventListener('input', () => paint());
  form.querySelectorAll<HTMLButtonElement>('[data-estep]').forEach((b) => b.addEventListener('click', () => {
    if (!g) return;
    const v = typed(g.value) || 0, dir = Number(b.dataset['estep']);
    g.value = pg ? String(Math.max(0.5, Math.round((v + dir * 0.5) * 2) / 2)).replace('.', ',') : String(Math.max(1, Math.round(v + dir * 10)));
    haptic('light');
    paint();
  }));
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    const name = String(d.get('name') ?? '').trim() || e.name;
    let next: Entry;
    if (byWeight) {
      const grams = typed(d.get('g')) * (pg || 1);
      if (!(grams > 0 && grams <= MOST_G)) { ctx.toast(amountAsked(pg > 0, grams)); return; }
      next = { ...rescale(e, grams), name };
    } else {
      const n = (k: string) => Math.max(0, parseAmount(d.get(k)) || 0);
      next = { ...e, name, kcal: Math.round(n('kcal')), p: n('p'), c: n('c'), f: n('f') };
    }
    const to = e.from ? slot : Number(d.get('slot') ?? slot);
    const before = s.days[day];
    s.days[day] = dayMeals(s, day).map((list, k) => {
      const kept = list.filter((x) => x.id !== e.id);
      if (k === slot && k === to) return list.map((x) => (x.id === e.id ? next : x));
      return k === to ? [...kept, next] : kept;
    });
    ctx.close(); ctx.commit(); ctx.render();
    ctx.toast(`${name} salvat.`, () => { if (before) s.days[day] = before; else delete s.days[day]; ctx.commit(); ctx.render(); });
  });
}
