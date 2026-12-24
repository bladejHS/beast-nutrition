/* The body fat guide as a sheet (2026-12-24, the user: "vreau sa imi creezi un ghid pentru a stabili bodyfat ul"). Two
   questions about what the mirror shows, each answer drawn on a body, then the result: the figure at that percent, which
   follows the ruler under it, and what the level means. Whoever opens it says what happens with the number. */
import { ctx, esc } from '../app.ts';
import { AVERAGE, guessFrom, HEALTHY, levelAt, LEVELS, LIMITS, SIGNS, within, type Guess, type Sign } from '../logic/bodyfat.ts';
import type { Sex } from '../logic/calc.ts';
import { bodyFigure } from './bodyshape.ts';
import { ic } from './icons.ts';
import { haptic, still } from './motion.ts';
import { foldRow } from './parts.ts';

/** `now`: what the app estimates; `at`: where the ruler starts when that is not it. */
export interface Asked { sex: Sex; now: number | null; at?: number; use: (bf: number) => void }
type Part = 'belly' | 'limbs';

const LABEL = 'Ghid de grăsime corporală';
let ask: Asked | null = null;
let picks: { belly: Sign | null; limbs: Sign | null } = { belly: null, limbs: null };
let shown = 30;
let guess: Guess | null = null;

/** The part of the body an answer is about, cut out of the figure. */
const FRAME: Record<Part, string> = { belly: '34 64 132 132', limbs: '92 58 96 96' };
const ASKS: Record<Part, { title: string; hint: string }> = {
  belly: { title: 'Cum arată abdomenul?', hint: 'În fața oglinzii, relaxat, la lumină obișnuită. Nu îl încorda și nu îl suge.' },
  limbs: { title: 'Cum arată brațele și umerii?', hint: 'Tot relaxat, cu brațele pe lângă corp.' },
};

export function openBodyFat(o: Asked): void {
  ask = o;
  picks = { belly: null, limbs: null };
  guess = null;
  shown = within(o.sex, o.at ?? o.now ?? AVERAGE[o.sex]);
  question('belly');
}

/** A view of the sheet takes the place of another: from the right going on, from the left going back. */
function show(html: string, dir: 0 | 1 | -1): void {
  ctx.open(`<div class="bfg">${html}</div>`, LABEL);
  const sh = document.querySelector<HTMLElement>('#sheet .sh');
  if (!sh || !dir) return;
  sh.scrollTop = 0;
  if (!still()) sh.querySelector('.bfg')?.animate([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16, 1, .3, 1)' });
}

function question(part: Part, dir: 0 | 1 | -1 = 0): void {
  if (!ask) return;
  const { sex } = ask, q = ASKS[part], on = picks[part];
  show(`<p class="bf-step">${part === 'belly' ? 'Întrebarea 1 din 2' : 'Întrebarea 2 din 2'}</p><h2>${q.title}</h2><p class="hint">${q.hint}</p>
    <div class="bf-asks">${SIGNS[sex][part].map((s, i) => `<button type="button" class="${s === on ? 'on' : ''}" aria-pressed="${s === on}" data-bfg="${part}" data-v="${i}"><svg viewBox="${FRAME[part]}" class="bfig" aria-hidden="true">${bodyFigure(sex, s.bf, `${part}${i}`)}</svg><span>${s.text}</span></button>`).join('')}</div>
    <div class="bf-foot">${part === 'limbs' ? `<button type="button" class="lnk" data-bfg="back">Înapoi la abdomen</button>` : ''}<button type="button" class="lnk" data-bfg="skip">Aleg direct pe siluetă</button></div>`, dir);
}

/** The range belongs to the answers: once the ruler has moved, the number is the user's own. */
const rangeText = () => (!guess ? '' : shown === guess.bf ? `Probabil între ${guess.low} și ${guess.high}%` : `Ales de tine. Răspunsurile dădeau ${guess.bf}%`);

const levelText = (sex: Sex, bf: number) => {
  const l = levelAt(sex, bf);
  return `<h3>Cum arată nivelul de ${l.bf}%</h3><p>${l.look}</p><p>${l.life}</p>${l.among ? `<p class="hint">${l.among}</p>` : ''}`;
};

/** Where the number stands: the healthy range, the average, and the number itself. */
function healthBar(sex: Sex): string {
  const [low, high] = HEALTHY[sex], at = place(sex);
  return `<div class="bf-bar" role="img" aria-label="Intervalul sănătos e ${low}–${high}%, media din SUA e ${AVERAGE[sex]}%"><i class="ok" style="left:${at(low)};right:${100 - parseFloat(at(high))}%"></i><i class="avg" style="left:${at(AVERAGE[sex])}"></i><i class="at" data-bfat style="left:${at(shown)}"></i>
    <small style="left:${at((low + high) / 2)}">Sănătos ${low}–${high}%</small><small style="left:${at(AVERAGE[sex])}" class="up">Media ${AVERAGE[sex]}%</small></div>`;
}
const place = (sex: Sex) => { const [min, max] = LIMITS[sex]; return (v: number) => `${(((v - min) / (max - min)) * 100).toFixed(1)}%`; };

const AIMS: Record<Sex, string> = {
  m: '<p><b>10–20%</b> e zona în care se întâlnesc sănătatea, forța și aspectul, după Nippard.</p><p><b>10–15%</b> dacă vrei mai ales să arăți definit, <b>15–20%</b> dacă vrei mai ales forță.</p><p>Unii bărbați se simt cel mai bine la 20–25%. Dacă sub 20% ești mereu flămând și fără energie, e mai bine să rămâi pe la 20% decât să slăbești și să te îngrași la nesfârșit.</p>',
  f: '<p><b>20–30%</b> e zona potrivită pentru cele mai multe femei, după Nippard.</p><p>Femeile au nevoie de cu 10–12% mai multă grăsime esențială decât bărbații, așa că procentele nu se compară între ele.</p><p>Sub 20% merită doar dacă ești slabă din naștere sau ai un sport care o cere.</p>',
};
const TIPS = `<ul class="notes"><li><h3>Uită-te mereu la fel</h3><p>Aceeași oglindă, aceeași lumină, dimineața. Lumina singură poate schimba mult ce vezi.</p></li>
  <li><h3>Mușchii schimbă imaginea</h3><p>În clip, doi bărbați cu aproape 33% aveau 44 și 68 kg de masă slabă. Arătau complet diferit la același procent.</p></li>
  <li><h3>Procentele reale sunt mai mari decât crezi</h3><p>Pozele de pe internet pun de obicei cifre prea mici. Dacă eziți între două variante, alege-o pe cea mai mare.</p></li>
  <li><h3>Cântarul cu impedanță poate greși</h3><p>La aceeași persoană a arătat 50,7%, iar DEXA 45,3%. Pentru un număr mai sigur, fă o scanare DEXA.</p></li>
  <li><h3>Tendința bate cifra</h3><p>Refă ghidul din când în când, în aceleași condiții. Contează încotro merge, nu o zecimală.</p></li></ul>`;

function result(dir: 0 | 1 | -1): void {
  if (!ask) return;
  const { sex, now } = ask, [min, max] = LIMITS[sex];
  const marks = Array.from({ length: max - min + 1 }, (_, i) => (((min + i) % 5) ? '<li></li>' : `<li><b>${min + i}</b></li>`)).join('');
  const note = !guess ? 'Mișcă rigla până când silueta seamănă cu tine.'
    : guess.apart === 'belly' ? 'Brațele arată mai slabe decât abdomenul, ca la mulți care se antrenează. Abdomenul a cântărit mai mult.'
    : guess.apart === 'limbs' ? 'Abdomenul arată mai slab decât brațele. Abdomenul a cântărit mai mult.'
    : 'Silueta nu seamănă cu tine? Mișcă rigla.';
  show(`<h2>${guess ? 'Cam atât ai acum' : 'Găsește-te pe siluetă'}</h2>
    <div class="bf-stage"><svg viewBox="0 0 200 372" class="bfig" data-bffig role="img" aria-label="Silueta la procentul ales"></svg>
      <div><p class="bf-n"><b data-bfn>${shown}</b><i>%</i></p>${guess ? `<p data-bfrange>${rangeText()}</p>` : ''}<p class="hint">${note}</p>${now == null ? '' : `<p class="hint">Aplicația estimează acum ${Math.round(now)}%.</p>`}</div></div>
    <p class="bf-key"><span><i class="k1"></i>Masă slabă</span><span><i class="k2"></i>Grăsime</span></p>
    <div class="wrule"><button type="button" class="step" data-bfg="step" data-v="-1" aria-label="Scade un procent">${ic('minus')}</button><div class="needle"><div class="ruler" data-bfrule role="slider" tabindex="0" aria-label="Grăsime corporală" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${shown}"><ol aria-hidden="true">${marks}</ol></div></div><button type="button" class="step" data-bfg="step" data-v="1" aria-label="Crește cu un procent">${ic('plus')}</button></div>
    <div class="bf-text" data-bftext>${levelText(sex, shown)}</div>
    ${healthBar(sex)}
    <div class="folds">${foldRow('bf-aim', 'Ce procent merită țintit', '', AIMS[sex])}${foldRow('bf-all', 'Toate nivelurile', `De la 50% la ${LEVELS[sex].at(-1)?.bf ?? min}%`, `<ol class="bf-all">${LEVELS[sex].map((l) => `<li><svg viewBox="0 0 200 372" class="bfig" aria-hidden="true">${bodyFigure(sex, l.bf, `all${l.bf}`)}</svg><div><h3>${l.bf}%</h3><p>${l.look}</p></div></li>`).join('')}</ol>`)}${foldRow('bf-tips', 'Ca să fii mai aproape de adevăr', '', TIPS)}</div>
    <p class="hint">E o estimare din ochi, nu o măsurătoare. Sursa: Jeff Nippard, „What Every Body Fat % Actually Looks Like”, unde fiecare persoană a fost măsurată cu DEXA și cu impedanță.</p>
    <button type="button" class="lnk" data-bfg="again">${guess ? 'Răspunde din nou' : 'Răspunde la întrebări'}</button>
    <div class="bf-go"><button type="button" class="primary wide" data-bfg="use"><span>Folosește <span data-bfn>${shown}</span>%</span></button></div>`, dir);
  bind(guess ? LEVELS[sex][0]?.bf ?? max : shown);
}

/** The figure, the number, the bar and the ruler say the same percent, whichever of them was moved. */
let paint: (bf: number, ms: number) => void = () => {};
let roll: (bf: number, ms: number) => void = () => {};

function bind(from: number): void {
  const root = document.querySelector<HTMLElement>('#sheet .bfg'), fig = root?.querySelector<SVGElement>('[data-bffig]'), rule = root?.querySelector<HTMLElement>('[data-bfrule]'), list = rule?.querySelector('ol');
  if (!root || !fig || !rule || !list || !ask) return;
  const { sex } = ask, at = place(sex), [min] = LIMITS[sex];
  const px = list.children[0]?.getBoundingClientRect().width || 14;
  let drawn = from, run = 0, level = levelAt(sex, shown).bf;
  const draw = (bf: number) => { drawn = bf; fig.innerHTML = bodyFigure(sex, bf, 'big'); };
  paint = (bf, ms) => {
    shown = within(sex, bf);
    root.querySelectorAll('[data-bfn]').forEach((el) => { el.textContent = String(shown); });
    rule.setAttribute('aria-valuenow', String(shown));
    const range = root.querySelector('[data-bfrange]');
    if (range) range.textContent = rangeText();
    const mark = root.querySelector<HTMLElement>('[data-bfat]');
    if (mark) mark.style.left = at(shown);
    const l = levelAt(sex, shown).bf, text = root.querySelector<HTMLElement>('[data-bftext]');
    if (l !== level && text) {
      level = l;
      text.innerHTML = levelText(sex, shown);
      if (!still()) text.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    }
    cancelAnimationFrame(run);
    if (still() || !ms) { draw(shown); return; }
    const a = drawn, t0 = performance.now(), to = shown;
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, now - t0) / ms), e = 1 - (1 - k) ** 3;
      draw(a + (to - a) * e);
      if (k < 1 && fig.isConnected) run = requestAnimationFrame(step);
    };
    run = requestAnimationFrame(step);
  };
  // while the app itself moves the ruler, the number must not follow it
  let held = false, letGo = 0;
  roll = (bf, ms) => {
    const left = Math.round((bf - min) * px), was = rule.scrollLeft;
    held = true;
    rule.scrollLeft = left;
    if (ms && !still() && was !== left) list.animate([{ transform: `translateX(${Math.max(-240, Math.min(240, left - was))}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    window.clearTimeout(letGo);
    letGo = window.setTimeout(() => { held = false; }, 140);
  };
  rule.addEventListener('scroll', () => {
    if (held) return;
    const bf = within(sex, min + rule.scrollLeft / px);
    if (bf !== shown) { haptic('light'); paint(bf, 160); }
  }, { passive: true });
  rule.addEventListener('keydown', (ev) => {
    const by = ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 0;
    if (!by) return;
    ev.preventDefault();
    stepBy(by);
  });
  draw(from);
  roll(shown, 700);
  paint(shown, 900);
}

function stepBy(by: number): void {
  if (!ask) return;
  const bf = within(ask.sex, shown + by);
  if (bf === shown) return;
  haptic('light');
  roll(bf, 260); paint(bf, 260);
}

export function bodyFatAction(el: HTMLElement): boolean {
  const a = el.dataset['bfg'];
  if (a == null) return false;
  if (!ask) return true;
  const i = Number(el.dataset['v']);
  if (a === 'belly' || a === 'limbs') {
    picks[a] = SIGNS[ask.sex][a][i] ?? null;
    haptic('light');
    // the answer is seen as chosen before the next view takes its place
    el.parentElement?.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', String(b === el)); });
    window.setTimeout(() => {
      if (!el.isConnected) return;
      if (a === 'belly') { question('limbs', 1); return; }
      if (!picks.belly || !picks.limbs) { question('belly', -1); return; }
      guess = guessFrom(picks.belly, picks.limbs);
      shown = guess.bf;
      result(1);
    }, still() ? 0 : 220);
  } else if (a === 'back') question('belly', -1);
  else if (a === 'again') question('belly', -1);
  else if (a === 'skip') { guess = null; result(1); }
  else if (a === 'step') stepBy(i);
  else if (a === 'use') { const { use } = ask, bf = shown; ctx.close(); haptic('success'); use(bf); }
  return true;
}

/** The way in, for a list or a form. */
export const bodyFatRow = (sex: Sex, sub: string): string => `<button type="button" class="row bf-row" data-bfopen><svg viewBox="30 0 140 200" class="bfig" aria-hidden="true">${bodyFigure(sex, 24, 'row')}</svg><span><b>Află cât ai, cu ghidul vizual</b><small>${esc(sub)}</small></span><i class="chev" aria-hidden="true"></i></button>`;
