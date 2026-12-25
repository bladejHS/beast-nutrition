/* What the film draws with: the pieces cut out of the user's picture (public/opening) and the lights, made once. */
import { bed, dice, falls, type Fall } from './food.ts';

export type Pen = CanvasRenderingContext2D;

export function sheet(w: number, h: number, read = false): { canvas: HTMLCanvasElement; pen: Pen } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w); canvas.height = Math.ceil(h);
  const pen = canvas.getContext('2d', { willReadFrequently: read });
  if (!pen) throw new Error('canvas 2d');
  return { canvas, pen };
}

/** Where the bowl's picture lies in the whole one. */
export const BOWL = { x: 156, y: 826, w: 700, h: 520 };

export const COLOUR = { violet: '168, 104, 255', pink: '238, 124, 255', cyan: '108, 212, 255', ice: '230, 220, 255', rose: '255, 122, 146', gold: '244, 190, 92', green: '146, 214, 126' };
export type Colour = keyof typeof COLOUR;

export interface Piece { fall: Fall; from: { x: number; y: number }; w: number; h: number; x: number; y: number }
export interface Art {
  /** The bowl as it is, without its food, and the grains that lie under the salmon and the avocado. */
  full: HTMLCanvasElement; empty: HTMLCanvasElement; bed: HTMLCanvasElement; sky: HTMLCanvasElement; grain: HTMLCanvasElement;
  vials: [HTMLImageElement, HTMLImageElement]; mirrors: [HTMLCanvasElement, HTMLCanvasElement]; syringe: HTMLImageElement; scale: HTMLImageElement;
  atlas: HTMLCanvasElement; pieces: Piece[]; glow: Record<Colour, HTMLCanvasElement>; ball: HTMLCanvasElement; shade: HTMLCanvasElement;
}

function trace(pen: Pen, outline: { x: number; y: number }[]) {
  pen.beginPath();
  outline.forEach((p, i) => { const q = outline.at(i - 1) ?? p; if (!i) { const z = outline.at(-1) ?? p; pen.moveTo((z.x + p.x) / 2, (z.y + p.y) / 2); } else pen.quadraticCurveTo(q.x, q.y, (q.x + p.x) / 2, (q.y + p.y) / 2); });
  const last = outline.at(-1), first = outline[0];
  if (last && first) pen.quadraticCurveTo(last.x, last.y, (last.x + first.x) / 2, (last.y + first.y) / 2);
  pen.closePath();
}

/** Every piece of food on one sheet, each cut from the bowl along its outline. */
function cutFood(bowl: HTMLCanvasElement): { atlas: HTMLCanvasElement; pieces: Piece[]; bed: HTMLCanvasElement } {
  const wide = 1024;
  let x = 2, y = 2, row = 0;
  const pieces = falls().map((fall): Piece => {
    const xs = fall.outline.map((p) => p.x), ys = fall.outline.map((p) => p.y), left = Math.floor(Math.min(...xs)) - 1, top = Math.floor(Math.min(...ys)) - 1;
    const w = Math.ceil(Math.max(...xs)) + 1 - left, h = Math.ceil(Math.max(...ys)) + 1 - top;
    if (x + w + 2 > wide) { x = 2; y += row + 2; row = 0; }
    const piece = { fall, from: { x, y }, w, h, x: left, y: top };
    x += w + 2; row = Math.max(row, h);
    return piece;
  });
  const { canvas, pen } = sheet(wide, y + row + 2, true);
  for (const p of pieces) {
    pen.save();
    pen.translate(p.from.x - p.x, p.from.y - p.y);
    for (const outline of [p.fall.outline, p.fall.within]) if (outline) { trace(pen, outline); pen.clip(); }
    pen.drawImage(bowl, BOWL.x, BOWL.y);
    pen.restore();
  }
  // the dark between the grains, the stems and the leaves is the bowl's own: in the air it is left out
  const all = pen.getImageData(0, 0, canvas.width, canvas.height), d = all.data;
  for (const p of pieces) {
    if (p.fall.heavy) continue;
    for (let j = p.from.y; j < p.from.y + p.h; j++) for (let i = p.from.x; i < p.from.x + p.w; i++) {
      const k = (j * canvas.width + i) * 4, bright = Math.max(d[k] ?? 0, d[k + 1] ?? 0, d[k + 2] ?? 0);
      if (bright < 62) d[k + 3] = (d[k + 3] ?? 0) * Math.max(0, (bright - 30) / 32);
    }
  }
  const atlas = sheet(canvas.width, canvas.height);
  atlas.pen.putImageData(all, 0, 0);
  // one grain in four falls there too; the rest come to light under them as they land
  const grains = pieces.filter((p) => p.fall.grain), lying = sheet(BOWL.w, BOWL.h), under: Piece[] = [];
  bed().forEach(({ at, lands }, i) => {
    const g = grains[(i * 5) % grains.length];
    if (!g) return;
    const x = at.x - g.w / 2, y = at.y - g.h / 2;
    lying.pen.drawImage(canvas, g.from.x, g.from.y, g.w, g.h, x - BOWL.x, y - BOWL.y, g.w, g.h);
    if (i % 4 === 0) under.push({ ...g, x, y, fall: { ...g.fall, lands } });
  });
  lying.pen.globalCompositeOperation = 'source-atop'; lying.pen.fillStyle = 'rgba(12, 8, 18, .34)'; lying.pen.fillRect(0, 0, BOWL.w, BOWL.h);
  return { atlas: atlas.canvas, pieces: [...under, ...pieces], bed: lying.canvas };
}

function light(rgb: string, stops: [number, number][], size = 128) {
  const { canvas, pen } = sheet(size, size), g = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, alpha] of stops) g.addColorStop(at, `rgba(${rgb}, ${alpha})`);
  pen.fillStyle = g; pen.fillRect(0, 0, size, size);
  return canvas;
}

/** A glass ball for the molecules. */
function glassBall() {
  const { canvas, pen } = sheet(96, 96);
  const fill = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, stops: [number, string][]) => {
    const g = pen.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (const [at, c] of stops) g.addColorStop(at, c);
    pen.fillStyle = g; pen.beginPath(); pen.arc(48, 48, 46, 0, 7); pen.fill();
  };
  fill(48, 48, 6, 48, 48, 46, [[0, 'rgba(44, 40, 112, .96)'], [0.62, 'rgba(70, 58, 160, .96)'], [0.9, 'rgba(158, 126, 250, .98)'], [1, 'rgba(206, 180, 255, .9)']]);
  fill(66, 70, 0, 66, 70, 34, [[0, 'rgba(255, 132, 240, .62)'], [1, 'rgba(255, 132, 240, 0)']]);
  fill(32, 28, 0, 32, 28, 15, [[0, 'rgba(255, 255, 255, .95)'], [0.4, 'rgba(255, 255, 255, .5)'], [1, 'rgba(255, 255, 255, 0)']]);
  return canvas;
}

/** The foot of a vial on a dark, polished floor. */
function mirror(img: HTMLImageElement) {
  const deep = 130, { canvas, pen } = sheet(img.width, deep);
  pen.translate(0, img.height); pen.scale(1, -1); pen.drawImage(img, 0, 0); pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.globalCompositeOperation = 'destination-in';
  const g = pen.createLinearGradient(0, 0, 0, deep);
  g.addColorStop(0, 'rgba(0, 0, 0, .42)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  pen.fillStyle = g; pen.fillRect(0, 0, img.width, deep);
  return canvas;
}

/** The nebula has only soft shapes: made small and large again, it loses the squares the file's compression left in its
 *  dark parts. */
function clouds(img: HTMLImageElement) {
  const small = sheet(135, 292), large = sheet(540, 1170);
  small.pen.drawImage(img, 0, 0, 135, 292);
  large.pen.imageSmoothingQuality = 'high'; large.pen.drawImage(small.canvas, 0, 0, 540, 1170);
  return large.canvas;
}

/** A film's grain: it breaks the steps between the dark tones of the sky, which would show as bands on a phone. */
function grain() {
  const { canvas, pen } = sheet(180, 180), roll = dice(9), all = pen.createImageData(180, 180);
  for (let i = 0; i < all.data.length; i += 4) { all.data[i] = 214; all.data[i + 1] = 190; all.data[i + 2] = 255; all.data[i + 3] = roll() * 8; }
  pen.putImageData(all, 0, 0);
  return canvas;
}

async function picture(name: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}opening/${name}.webp`;
  await img.decode();
  return img;
}

export async function loadArt(): Promise<Art> {
  const [sky, bowl, hollow, vial1, vial2, syringe, scale] = await Promise.all([picture('sky'), picture('bowl'), picture('inside'), picture('vial1'), picture('vial2'), picture('syringe'), picture('scale'), document.fonts.load('600 20px Geist'), document.fonts.load('500 40px Cormorant')]);
  const full = sheet(BOWL.w, BOWL.h), empty = sheet(BOWL.w, BOWL.h);
  full.pen.drawImage(bowl, 0, 0, BOWL.w, BOWL.h);
  empty.pen.drawImage(bowl, 0, 0, BOWL.w, BOWL.h); empty.pen.drawImage(hollow, 0, 0, BOWL.w, BOWL.h);
  const glow = (c: Colour) => light(COLOUR[c], [[0, 1], [0.08, 0.86], [0.2, 0.46], [0.38, 0.19], [0.62, 0.055], [1, 0]]);
  return {
    sky: clouds(sky), grain: grain(), full: full.canvas, empty: empty.canvas, vials: [vial1, vial2], mirrors: [mirror(vial1), mirror(vial2)], syringe, scale, ...cutFood(full.canvas),
    glow: { violet: glow('violet'), pink: glow('pink'), cyan: glow('cyan'), ice: glow('ice'), rose: glow('rose'), gold: glow('gold'), green: glow('green') },
    ball: glassBall(), shade: light('6, 4, 12', [[0, 0.85], [0.5, 0.5], [1, 0]]),
  };
}
