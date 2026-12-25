/* Plays the film inside the splash. The script in index.html owns the opening: when it goes on without the film, how it is
   skipped and how it leaves. This one draws and says when the film begins ("film") and when it is over ("filmend"). */
import { loadArt, sheet } from './art.ts';
import { AT, factsFrom, REST, stageFor } from './film.ts';
import { makeScene, nameAt, nameSeen, written } from './scene.ts';

/** Canvas pixels to one of the screen's, and fewer of them once ten frames took longer than this many milliseconds each. */
const FINE = 2.5, COARSER: [than: number, pixels: number][] = [[27, 1.6], [45, 1]];
/** Moments that have all of it between them; the chart is also needed at its first points, when it is still one short line. */
const REHEARSED = [AT.open + 0.04, AT.bowl + 0.3, AT.salmon - 0.1, AT.macros + 0.5, AT.drip, AT.land + 0.1, AT.chart + 0.02, AT.chart + 0.08, AT.rise - 0.25, REST];

export async function play(splash: HTMLElement, target: Parameters<typeof factsFrom>[0], weights: Record<string, number>): Promise<void> {
  const name = splash.querySelector<SVGGElement>('.sp-n'), clip = splash.querySelector('#sp-k rect'), skip = splash.querySelector<HTMLElement>('.sp-skip');
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { alpha: false });
  if (!name || !clip || !pen) throw new Error('splash');
  const art = await loadArt(), facts = factsFrom(target, weights), still = splash.dataset['calm'] != null;
  // the name alone has begun without the film, or it was skipped
  if (!splash.isConnected || splash.classList.contains('sp-on')) return;

  let density = Math.min(devicePixelRatio || 1, FINE);
  const build = () => {
    const w = splash.clientWidth, h = splash.clientHeight, stage = stageFor(w, h, skip ? skip.offsetTop - 8 : 0);
    canvas.width = Math.round(w * density); canvas.height = Math.round(h * density);
    return { stage, scene: makeScene(pen, art, facts, stage, density) };
  };
  let set = build(), at = still ? REST : 0;
  const draw = () => {
    set.scene.draw(at);
    // on its way to Acasă the name is no longer the film's
    if (splash.classList.contains('sp-fade')) return;
    const { width, name: n } = set.stage;
    name.style.transform = `translateY(${(nameAt(set.stage, at) - n.from).toFixed(2)}px)`;
    name.style.opacity = nameSeen(at).toFixed(3);
    clip.setAttribute('width', (width / 2 + (written(at) - 0.5) * n.size * 2.7).toFixed(1));
  };
  addEventListener('resize', () => { if (splash.isConnected) { set = build(); draw(); } });
  if (!still) {
    // every kind of line, light and picture once, before anything is seen: otherwise the graphics get ready in the middle
    // of the film and it stops for a fifth of a second. Reading a pixel back, only at the end, waits for all of it
    const aside = sheet(8, 8);
    for (const t of REHEARSED) { set.scene.draw(t); aside.pen.drawImage(canvas, 0, 0, 8, 8); }
    aside.pen.getImageData(0, 0, 1, 1);
  }
  draw();
  splash.prepend(canvas);
  splash.dispatchEvent(new Event('film'));
  if (still) {
    for (const el of [canvas, name]) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease' });
    return;
  }

  let last = 0, pace = Infinity, slow = 0, over = false;
  const frame = (now: number) => {
    if (!splash.isConnected) return;
    const passed = last ? now - last : 0;
    last = now;
    // an iPhone that saves its battery draws 30 frames a second however little there is to draw: that is not slowness, and
    // fewer pixels would only blur the film
    if (passed) pace = Math.min(pace, passed);
    const next = COARSER.find(([, pixels]) => pixels < density);
    slow = next && passed > Math.max(next[0], pace * 1.3) ? slow + 1 : Math.max(0, slow - 1);
    if (next && slow > 10) { slow = 0; density = next[1]; set = build(); }
    // a stop of the page does not make the film jump
    at += Math.min(passed, 200) / 1000;
    draw();
    if (!over && at >= AT.end) { over = true; splash.dispatchEvent(new Event('filmend')); }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
