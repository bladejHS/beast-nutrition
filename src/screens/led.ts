/* The scale in the photo shows the user's own weight (2026-12-23). The display was emptied in the picture and its digits
   are drawn here, over the photo and with the photo's own crop, so they stay on the scale at any size. */
import { still } from './motion.ts';

/** The segments of a digit, 31 wide and 59 high, as the lines through their middle. */
const LINE = { a: 'M6.9 3H23.6', b: 'M28.1 6.8V24.6', c: 'M28.1 34.1V51.9', d: 'M7.4 56H24.1', e: 'M2.9 34.1V51.9', f: 'M2.9 6.8V24.6', g: 'M5 29.5H26' };
const isPart = (k: string): k is keyof typeof LINE => k in LINE;
const LIT: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const PITCH = 42.5;

const shift = (d: string, dx: number) => d.replace(/^M([\d.]+) ([\d.]+)([HV])([\d.]+)$/, (_, x: string, y: string, way: string, to: string) => `M${(Number(x) + dx).toFixed(1)} ${y}${way}${way === 'H' ? (Number(to) + dx).toFixed(1) : to}`);

/** The number as one path, centred on the display. */
function number(kg: number): string {
  const text = kg.toFixed(1), digits = text.replace('.', ''), dot = text.indexOf('.');
  const from = -((digits.length - 1) * PITCH + 31) / 2;
  const lines = [...digits].flatMap((c, i) => [...(LIT[c] ?? '')].filter(isPart).map((k) => shift(LINE[k], from + i * PITCH)));
  return `${lines.join('')}M${(from + dot * PITCH - 5.8).toFixed(1)} 55.6v.8`;
}

export const ledHtml = (kg: number) => `<svg class="led" data-at="${kg.toFixed(1)}" viewBox="0 0 900 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g transform="translate(449 261.5) rotate(-.9)">${[0, 1, 2].map(() => `<path d="${number(kg)}"/>`).join('')}</g></svg>`;

function show(led: Element, kg: number) {
  const d = number(kg);
  for (const p of led.querySelectorAll('path')) p.setAttribute('d', d);
}

let run = 0;
/** What is dialled under the photo stands on the scale at once. */
export function ledShow(kg: number) {
  run++;
  const led = document.querySelector('.led');
  if (led && kg > 0 && kg < 1000) show(led, kg);
}

/** A screen with the scale has just opened: the number moves, settles, and blinks once when the scale has made up its mind. */
export function ledSettle(root: ParentNode | null) {
  const led = root?.querySelector<SVGElement>('.led'), kg = Number(led?.dataset['at']);
  if (!led || !kg || still()) return;
  const mine = ++run, STEPS = [-2.6, 1.4, -0.9, 0.7, -0.5, 0.3, -0.2, 0.1, 0];
  STEPS.forEach((off, i) => window.setTimeout(() => {
    if (mine !== run || !led.isConnected) return;
    show(led, Math.max(1, kg + off));
    if (off === 0) led.animate([{ opacity: 1 }, { opacity: 0.15 }, { opacity: 1 }], { duration: 320, delay: 140, easing: 'ease-in-out' });
  }, 260 + i * 95));
}
