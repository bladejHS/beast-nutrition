/* The body fat guide (2026-12-24): what each level looks like and feels like, from Jeff Nippard's video "What Every Body
   Fat % Actually Looks Like (50% to 5%)" (9 November 2025), where every person was measured by DEXA and BIA. The signs a
   level is known by come from what he says and from his own chart; putting two signs together into one number is ours. */
import type { Sex } from './calc.ts';

export interface Level { bf: number; look: string; life: string; among?: string }

export const LEVELS: Record<Sex, Level[]> = {
  m: [
    { bf: 50, look: 'Abdomenul iese mult în față și face un pliu peste talia pantalonilor.', life: 'Mulți se simt obosiți, dorm prost și se leagă greu la șireturi.' },
    { bf: 40, look: 'Talia e mai mică decât la 50%, dar grăsimea stă în aceleași locuri: pe burtă, pe spatele jos și pe gât.', life: 'Diferă mult de la om la om: la unii somnul și încălțatul sunt grele. Riscul pentru inimă și metabolism e de obicei mai mare, iar mișcarea ajută chiar înainte să scadă greutatea.' },
    { bf: 30, look: 'Talia e cam cât pieptul. Dacă faci sală, brațele și picioarele au contur, dar fără detalii.', life: 'Cu somn, mâncare bună și sport ai energie și mergi bine la sală. E încă peste ce recomandă organizațiile de sănătate pentru bărbați.', among: 'Cam 40% dintre bărbații din SUA au peste 30%, iar media e de aproximativ 27%.' },
    { bf: 20, look: 'Umerii și brațele au formă. Conturul abdomenului se vede încordat, în lumină bună.', life: 'Sănătos și ușor de ținut, cu energie și forță bune la cei mai mulți.', among: 'Doar vreo 12% dintre bărbații din SUA sunt mai slabi.' },
    { bf: 15, look: 'Mușchii sunt separați, abdomenul se vede și în lumină obișnuită, iar pe biceps și antebrațe apar vene.', life: 'Se poate ține tot anul cu antrenament serios și atenție la mâncare. La unii începe să apară foamea.', among: 'Doar vreo 2% dintre bărbații din SUA sunt sub 15%.' },
    { bf: 12, look: 'Abdomenul e complet definit, cu puțină grăsime jos și pe spatele inferior.', life: 'Forța rămâne bună, dar cei mai mulți trebuie să își numere caloriile ca să stea aici.', among: 'Din peste 9.000 de bărbați măsurați în SUA, unul singur era sub 12%.' },
    { bf: 10, look: 'Se vede fiecare cap al mușchiului și nu mai e niciun pliu pe spate sau pe picioare.', life: 'Cere multă disciplină și nu merită pentru oricine. Cine stă ușor aici e de obicei slab din naștere.' },
    { bf: 8, look: 'Dungi adânci pe aproape toți mușchii.', life: 'Testosteronul scade de obicei, foamea crește și somnul se strică. Numai pe termen scurt, cu un plan pentru ce urmează după.' },
    { bf: 5, look: 'Mușchi denși, cu fiecare fibră la vedere.', life: 'O limită aproape periculoasă, atinsă doar pentru scena de culturism. Corpul pierde și mușchi.' },
  ],
  f: [
    { bf: 50, look: 'Talia e plină, iar abdomenul iese peste talia pantalonilor.', life: 'De la o zi la alta te poți simți bine, dar pentru sănătatea pe termen lung merită un nivel mai jos, pe care îl poți ține.' },
    { bf: 40, look: 'Grăsimea stă mai ales pe șolduri și pe coapse. Arată cam ca un bărbat cu 28–30%.', life: 'Energia și forța pot fi bune. Riscul pentru inimă nu crește la fel de mult ca la bărbați.', among: 'Media femeilor din SUA e de aproximativ 39%.' },
    { bf: 30, look: 'Talie conturată și linii moi, fără mușchi vizibili pe abdomen.', life: 'Sănătos și ușor de ținut, cu energie și antrenamente bune. E cam cât 20% la un bărbat.', among: 'Doar vreo 10% dintre femeile din SUA sunt mai slabe.' },
    { bf: 20, look: 'Mușchii au formă și pe mijloc apar linii.', life: 'Cam cel mai jos nivel la care cele mai multe femei se simt bine și au randament. Pentru unele e deja prea jos.', among: 'Mai puțin de 1% dintre femeile din SUA sunt mai slabe.' },
    { bf: 15, look: 'Abdomen definit și mușchi separați.', life: 'De obicei doar la sportive, înaintea unui concurs. Foamea crește, energia scade, ciclul se poate opri, iar în ani se pierde din oase.' },
    { bf: 12, look: 'A rămas aproape numai grăsimea de care corpul are nevoie ca să funcționeze.', life: 'Practic doar pe scena de culturism. Forța scade și te gândești mereu la mâncare.' },
    { bf: 10, look: 'Cel mai jos nivel posibil, după cele mai multe studii.', life: 'În clip, sportivele de aici povestesc despre păr căzut, ciclu dispărut și amețeli. Nu e o țintă.' },
  ],
};

export interface Sign { bf: number; low: number; high: number; text: string }

/** What to look at in the mirror. A sign covers the ground up to halfway to its neighbours. */
export const SIGNS: Record<Sex, { belly: Sign[]; limbs: Sign[] }> = {
  m: {
    belly: [
      { bf: 50, low: 45, high: 55, text: 'Iese mult și face un pliu peste talia pantalonilor' },
      { bf: 40, low: 35, high: 45, text: 'Iese în față și e mai lat decât pieptul' },
      { bf: 30, low: 25, high: 35, text: 'E moale, cu talia cam cât pieptul' },
      { bf: 20, low: 18, high: 25, text: 'E plat, iar conturul se vede doar încordat' },
      { bf: 15, low: 13, high: 18, text: 'Se vede clar și în lumină obișnuită' },
      { bf: 12, low: 11, high: 13, text: 'E definit, cu puțină grăsime doar jos' },
      { bf: 9, low: 7, high: 11, text: 'E definit până jos, cu dungi pe mușchi' },
    ],
    limbs: [
      { bf: 45, low: 38, high: 55, text: 'Sunt rotunde, fără contur' },
      { bf: 30, low: 25, high: 38, text: 'Mușchii se ghicesc, fără detalii' },
      { bf: 20, low: 17, high: 25, text: 'Umerii și brațele au formă clară' },
      { bf: 14, low: 11, high: 17, text: 'Mușchii sunt separați și apar vene' },
      { bf: 9, low: 7, high: 11, text: 'Se vede fiecare cap al mușchiului' },
    ],
  },
  f: {
    belly: [
      { bf: 50, low: 45, high: 55, text: 'Talia e plină și iese peste pantaloni' },
      { bf: 40, low: 35, high: 45, text: 'E moale, cu talia ușor conturată' },
      { bf: 30, low: 25, high: 35, text: 'Talie conturată, fără linii pe abdomen' },
      { bf: 20, low: 18, high: 25, text: 'Apar linii pe mijloc' },
      { bf: 15, low: 13, high: 18, text: 'Abdomenul e definit' },
      { bf: 11, low: 10, high: 13, text: 'E definit până jos, cu dungi pe mușchi' },
    ],
    limbs: [
      { bf: 45, low: 38, high: 55, text: 'Sunt rotunde, fără contur' },
      { bf: 32, low: 26, high: 38, text: 'Sunt netede, cu contur moale' },
      { bf: 21, low: 18, high: 26, text: 'Mușchii au formă clară' },
      { bf: 15, low: 13, high: 18, text: 'Mușchii sunt separați' },
      { bf: 11, low: 10, high: 13, text: 'Se vede fiecare cap al mușchiului' },
    ],
  },
};

export const LIMITS: Record<Sex, [number, number]> = { m: [5, 55], f: [10, 55] };
/** The range the American College of Sports Medicine calls healthy, as quoted in the video. */
export const HEALTHY: Record<Sex, [number, number]> = { m: [10, 22], f: [20, 32] };
/** What the average American carries (NHANES 2017–2018). */
export const AVERAGE: Record<Sex, number> = { m: 27, f: 39 };

export interface Guess { bf: number; low: number; high: number; apart: 'belly' | 'limbs' | null }

/** Two signs as one number. The belly counts double: trained arms look leaner than the rest of the body, and the video
 *  shows the same percentage on very different muscle. Signs that disagree widen the range to hold both. */
export function guessFrom(belly: Sign, limbs: Sign): Guess {
  const mean = (a: number, b: number) => Math.round((a * 2 + b) / 3);
  const gap = belly.bf - limbs.bf, far = Math.abs(gap) > 10;
  const low = mean(belly.low, limbs.low), high = mean(belly.high, limbs.high);
  return {
    bf: mean(belly.bf, limbs.bf),
    low: far ? Math.min(belly.bf, limbs.bf, low) : low,
    high: far ? Math.max(belly.bf, limbs.bf, high) : high,
    apart: !far ? null : gap > 0 ? 'belly' : 'limbs',
  };
}

export const within = (sex: Sex, bf: number) => Math.max(LIMITS[sex][0], Math.min(LIMITS[sex][1], Math.round(bf)));

/** The level of the video closest to `bf`; between two, the higher one. */
export function levelAt(sex: Sex, bf: number): Level {
  const [first, ...rest] = LEVELS[sex];
  if (!first) throw new Error('no levels');
  return rest.reduce((best, l) => (Math.abs(l.bf - bf) < Math.abs(best.bf - bf) ? l : best), first);
}
