/* The day as a round clock of 24 hours (2026-12-23): midnight on top, the hours to eat filled with the app's liquid, the
   rest of the glass empty, and a dot for now. The small one is only the ring. */

const DAY = 1440;
/** The ends of the line are round and stick out by half its width: that many minutes at each end. */
const CAP = 20;
const turn = (min: number) => (((min % DAY) + DAY) % DAY) / 4;

const ring = (from: number, len: number, cap: number) => {
  const full = len >= DAY - 1;
  return `<circle class="d0" cx="100" cy="100" r="84"/>${len > 0 ? `<circle class="d1" cx="100" cy="100" r="84" pathLength="${DAY}" stroke-dasharray="${full ? DAY : Math.max(1, len - 2 * cap).toFixed(0)} ${DAY}" transform="rotate(${(turn(from + (full ? 0 : cap)) - 90).toFixed(1)} 100 100)"/>` : ''}`;
};

/** Only the ring, for a list: `from` and `len` in minutes. */
export const miniDial = (from: number, len: number) => `<svg class="dial mini" viewBox="0 0 200 200" aria-hidden="true">${ring(from, len, 40)}</svg>`;

/** The whole clock, with the hours on it, the dot of now and what stands in the middle. */
export function dial(o: { from: number; len: number; now: number; name: string }, inner: string): string {
  const hours = [[0, 100, 40], [6, 166, 105], [12, 100, 170], [18, 34, 105]].map(([h, x, y]) => `<text x="${x}" y="${y}">${h}</text>`).join('');
  const start = turn(o.from), at = turn(o.now);
  return `<div class="dial-w"><svg class="dial" viewBox="0 0 200 200" role="img" aria-label="${o.name}">${ring(o.from, o.len, CAP)}${hours}<circle class="dn" cx="100" cy="16" r="6.5" style="--a0:${start.toFixed(1)}deg;--a:${(at < start ? at + 360 : at).toFixed(1)}deg"/></svg><div>${inner}</div></div>`;
}

/** Moves the dot without drawing the screen again: the clock runs while the screen is open. */
export function moveDot(now: number) {
  document.querySelectorAll<SVGCircleElement>('.dial .dn').forEach((el) => el.style.setProperty('--a', `${turn(now).toFixed(1)}deg`));
}
