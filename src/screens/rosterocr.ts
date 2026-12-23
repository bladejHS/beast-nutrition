/* Reading the roster photo on the phone, without any AI key (2026-11-28, the user: "vreau să facă aplicația automat
   asta fără cheie de la AI"). Plain OCR of the whole sheet fails on a printed grid with grey cells, so the sheet is
   read the way a person reads it:
   1. the photo is turned upright (a landscape sheet shot in portrait is tried both ways) and binarised with a local
      threshold, which removes the grey shading and keeps the print;
   2. only the column of names is read, to find the row with the user's name and its height;
   3. the grid's vertical lines are found from the dark pixels around that row: they give the day cells;
   4. the horizontal lines above and below the row, measured at both ends, follow the sheet's tilt;
   5. each cell is cut out, trimmed to its ink and read alone, as one code (1 2 3 8 L Z N CO COS CM).
   A cell that cannot be read stays empty and shows as "?" on the calendar for the user to set. */

type Worker = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>;

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();

/** The photo turned by `deg` (0, 90 or -90) and scaled so the sheet's long side is about 3000 px. */
function turned(img: ImageBitmap, deg: number): HTMLCanvasElement {
  const long = Math.max(img.width, img.height);
  const k = Math.min(2.2, 3000 / long);
  const w = img.width * k, h = img.height * k;
  const c = document.createElement('canvas');
  const side = deg !== 0;
  c.width = Math.round(side ? h : w); c.height = Math.round(side ? w : h);
  const x = c.getContext('2d')!;
  if (deg === -90) { x.translate(0, c.height); x.rotate(-Math.PI / 2); }
  if (deg === 90) { x.translate(c.width, 0); x.rotate(Math.PI / 2); }
  x.drawImage(img, 0, 0, w, h);
  return c;
}

/** Black print on white: each pixel against the mean of its 31 × 31 neighbourhood (an integral image keeps it fast). */
function binarise(c: HTMLCanvasElement): HTMLCanvasElement {
  const w = c.width, h = c.height;
  const ctx = c.getContext('2d')!;
  const d = ctx.getImageData(0, 0, w, h);
  const p = d.data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * p[i * 4]! + 0.587 * p[i * 4 + 1]! + 0.114 * p[i * 4 + 2]!;
  const W1 = w + 1;
  const I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]!; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1]! + s; } }
  const R = 15;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1);
      const m = (I[y1 * W1 + x1]! - I[y0 * W1 + x1]! - I[y1 * W1 + x0]! + I[y0 * W1 + x0]!) / ((x1 - x0) * (y1 - y0));
      const v = g[y * w + x]! < m - 12 ? 0 : 255;
      const o = (y * w + x) * 4;
      p[o] = p[o + 1] = p[o + 2] = v; p[o + 3] = 255;
    }
  }
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  out.getContext('2d')!.putImageData(d, 0, 0);
  return out;
}

/** Runs of dark lines: the centres of the positions where more than `share` of the strip is black. */
function lineCentres(count: number[], limit: number): number[] {
  const runs: { s: number; e: number }[] = [];
  count.forEach((n, i) => { if (n > limit) { const last = runs.at(-1); if (last && i - last.e <= 3) last.e = i; else runs.push({ s: i, e: i }); } });
  return runs.map((r) => Math.round((r.s + r.e) / 2));
}

function darkCounts(c: HTMLCanvasElement, x0: number, y0: number, w: number, h: number, axis: 'x' | 'y'): number[] {
  const d = c.getContext('2d')!.getImageData(x0, y0, w, h).data;
  const out = new Array<number>(axis === 'x' ? w : h).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4]! < 128) out[axis === 'x' ? x : y]!++;
  return out;
}

/** The two horizontal lines around `y` in the strip [xa, xb): the row's top and bottom there. */
function rowEdges(c: HTMLCanvasElement, xa: number, xb: number, y: number, pitch: number): [number, number] | null {
  const ya = Math.max(0, Math.round(y - pitch * 1.4)), yb = Math.min(c.height, Math.round(y + pitch * 1.4));
  const ys = lineCentres(darkCounts(c, xa, ya, xb - xa, yb - ya, 'y'), (xb - xa) * 0.6).map((v) => v + ya);
  const top = ys.filter((v) => v < y).at(-1), bot = ys.find((v) => v > y);
  return top != null && bot != null && bot - top > pitch * 0.5 ? [top, bot] : null;
}

/** One cell trimmed to its ink, on white with a margin, three times larger: what a single-code reading needs. */
function cellImage(c: HTMLCanvasElement, xa: number, xb: number, ya: number, yb: number): { canvas: HTMLCanvasElement; plain: HTMLCanvasElement; slim: boolean } | null {
  const ix = (xb - xa) * 0.16, iy = (yb - ya) * 0.18;
  const x0 = Math.round(xa + ix), y0 = Math.round(ya + iy), w = Math.round(xb - xa - 2 * ix), h = Math.round(yb - ya - 2 * iy);
  if (w < 6 || h < 6) return null;
  const d = c.getContext('2d')!.getImageData(x0, y0, w, h).data;
  let L = w, R = -1, T = h, B = -1, ink = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4]! < 128) { ink++; if (x < L) L = x; if (x > R) R = x; if (y < T) T = y; if (y > B) B = y; }
  if (ink < w * h * 0.015 || R < 0) return null;
  const bw = R - L + 1, bh = B - T + 1;
  const k = 3, pad = 24;
  const out = document.createElement('canvas');
  out.width = bw * k + pad * 2; out.height = bh * k + pad * 2;
  const g = out.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
  g.drawImage(c, x0 + L, y0 + T, bw, bh, pad, pad, bw * k, bh * k);
  // the whole inner cell as well: on a dark cell the ink box can catch the border's remains, and then the plain
  // cell reads better
  const plain = document.createElement('canvas');
  plain.width = w * k + pad * 2; plain.height = h * k + pad * 2;
  const pg = plain.getContext('2d')!;
  pg.fillStyle = '#fff'; pg.fillRect(0, 0, plain.width, plain.height);
  pg.drawImage(c, x0, y0, w, h, pad, pad, w * k, h * k);
  // a lone narrow stroke is a 1, which the reader often returns empty
  return { canvas: out, plain, slim: bw / bh < 0.42 && bh > h * 0.4 };
}

/** A glyph as a 20 × 28 black-and-white grid, from the ink's own box: the same print gives nearly the same grid. */
function shape(c: HTMLCanvasElement): Uint8Array | null {
  const w = c.width, h = c.height;
  const d = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  let L = w, R = -1, T = h, B = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4]! < 128) { if (x < L) L = x; if (x > R) R = x; if (y < T) T = y; if (y > B) B = y; }
  if (R < 0) return null;
  const GW = 20, GH = 28;
  const t = document.createElement('canvas');
  t.width = GW; t.height = GH;
  const g = t.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, GW, GH);
  g.drawImage(c, L, T, R - L + 1, B - T + 1, 0, 0, GW, GH);
  const q = g.getImageData(0, 0, GW, GH).data;
  const out = new Uint8Array(GW * GH);
  for (let i = 0; i < GW * GH; i++) out[i] = q[i * 4]! < 160 ? 1 : 0;
  return out;
}
const differ = (a: Uint8Array, b: Uint8Array) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n / a.length; };

const VALID = new Set(['1', '2', '3', '8', 'L', 'Z', 'N', 'CO', 'COS', 'CM']);
/** What the reader returned, as a code: the usual confusions (C0 for CO, O for 0) fixed, anything else dropped. */
export function codeOf(raw: string): string {
  const t = raw.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^C0S?$/, (m) => m.replace('0', 'O')).replace(/^(\d)\1+$/, '$1');
  return VALID.has(t) ? t : '';
}

export interface OcrRoster { name: string; codes: string[]; after: string[] }
/** What the reader tells while it works: where it is, with how much of it is done, then each day as it is read. */
export interface OcrTell { say: (text: string, part?: number) => void; day: (i: number, code: string) => void }

/**
 * The row with `who` in a photo of the roster: the cells after the name, day 1 first, as codes ("" = not read).
 * `days` is the month's length; the cells after it are the next month's. Null when the name is not found.
 */
export async function readRosterOnPhone(file: File, who: string, days: number, tell: OcrTell): Promise<OcrRoster | null> {
  const { say, day } = tell;
  const T = await import('tesseract.js') as unknown as { createWorker?: typeof import('tesseract.js').createWorker; default?: { createWorker: typeof import('tesseract.js').createWorker } };
  const createWorker = T.createWorker ?? T.default!.createWorker;
  const img = await createImageBitmap(file);
  say('Pregătesc cititorul. Prima dată descarcă câțiva MB.');
  const worker: Worker = await createWorker(['ron', 'eng'], 1);
  const want = fold(who).split(/\s+/).filter((w) => w.length >= 3);
  try {
    // a sheet wider than tall photographed upright needs a quarter turn; which way is found by reading the names
    const turns = img.height > img.width ? [-90, 90] : [0];
    for (const deg of turns) {
      say(`Caut rândul cu ${who}…`, deg > 0 ? 0.75 : 0.5);
      const sheet = binarise(turned(img, deg));
      // the names are in the left quarter of the sheet
      const nameW = Math.round(sheet.width * 0.25);
      const col = document.createElement('canvas');
      col.width = nameW; col.height = sheet.height;
      col.getContext('2d')!.drawImage(sheet, 0, 0, nameW, sheet.height, 0, 0, nameW, sheet.height);
      await worker.setParameters({ tessedit_pageseg_mode: '4' as never, tessedit_char_whitelist: '' });
      const res = await worker.recognize(col, {}, { blocks: true });
      const lines = (res.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
      const hit = lines.find((l) => { const t = fold(l.text); return want.length > 0 && want.every((w) => t.includes(w)); })
        ?? lines.find((l) => want.some((w) => w.length >= 6 && fold(l.text).includes(w)));
      if (!hit) continue;
      const y = (hit.bbox.y0 + hit.bbox.y1) / 2;
      // row height: the spacing of the name lines around it
      const ys = lines.map((l) => (l.bbox.y0 + l.bbox.y1) / 2).sort((a, b) => a - b);
      const gaps = ys.slice(1).map((v, i) => v - ys[i]!).filter((g) => g > 20).sort((a, b) => a - b);
      const pitch = gaps[Math.floor(gaps.length / 2)] ?? (hit.bbox.y1 - hit.bbox.y0) * 2.2;

      // the vertical grid lines, from seven rows around this one
      const ya = Math.max(0, Math.round(y - pitch * 3)), yb = Math.min(sheet.height, Math.round(y + pitch * 3));
      const xs = lineCentres(darkCounts(sheet, 0, ya, sheet.width, yb - ya, 'x'), (yb - ya) * 0.55);
      // where the name ends: its last real word, not the line (the line can run on into the first day's cell)
      const nameWords = hit.words.filter((w) => /^[A-ZĂÂÎȘȚŞŢ]{3,}$/i.test(w.text.replace(/[^\p{L}]/gu, '')));
      const nameEnd = (nameWords.at(-1) ?? hit).bbox.x1;
      const nameRight = xs.find((x) => x > nameEnd + 4) ?? nameEnd;
      let cells = xs.filter((x) => x >= nameRight - 2);
      // a missing line between two cells: split the wide gap at the usual pitch
      const steps = cells.slice(1).map((v, i) => v - cells[i]!);
      const unit = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 0;
      if (!unit) continue;
      const fixed: number[] = [cells[0]!];
      for (let i = 1; i < cells.length; i++) { const gap = cells[i]! - fixed.at(-1)!; const n = Math.round(gap / unit); for (let k = 1; k < n; k++) fixed.push(fixed.at(-1)! + gap / n); fixed.push(cells[i]!); }
      cells = fixed;

      // the row's top and bottom at both ends of the days: the sheet's tilt
      const left = rowEdges(sheet, Math.round(cells[0]!), Math.round(cells[Math.min(4, cells.length - 1)]!), y, pitch);
      const far = Math.min(cells.length - 1, days);
      const right = rowEdges(sheet, Math.round(cells[Math.max(0, far - 4)]!), Math.round(cells[far]!), y, pitch) ?? left;
      if (!left || !right) continue;
      const lx = (cells[0]! + cells[Math.min(4, cells.length - 1)]!) / 2, rx = (cells[Math.max(0, far - 4)]! + cells[far]!) / 2;
      const at = (x: number, k: 0 | 1) => left[k] + (right[k] - left[k]) * ((x - lx) / Math.max(1, rx - lx));

      await worker.setParameters({ tessedit_pageseg_mode: '7' as never, tessedit_char_whitelist: '0123LZNCOSM8' });
      const codes: string[] = [];
      // the cells read, by their shape: a cell the reader leaves empty is matched against them (same print, same font)
      const seen: { code: string; grid: Uint8Array }[] = [];
      const unread: { i: number; grid: Uint8Array | null; slim: boolean }[] = [];
      const total = Math.min(cells.length - 1, days + 3);
      for (let i = 0; i < total; i++) {
        say(i < days ? `Citesc ziua ${i + 1} din ${days}` : `Citesc ziua ${i - days + 1} din luna următoare`);
        const xa = cells[i]!, xb = cells[i + 1]!, xm = (xa + xb) / 2;
        const cell = cellImage(sheet, xa, xb, at(xm, 0), at(xm, 1));
        if (!cell) { codes.push(''); day(i, ''); continue; }
        let read = codeOf((await worker.recognize(cell.canvas)).data.text);
        if (!read) read = codeOf((await worker.recognize(cell.plain)).data.text);
        const grid = shape(cell.canvas);
        if (read && grid) seen.push({ code: read, grid });
        if (!read) unread.push({ i: codes.length, grid, slim: cell.slim });
        codes.push(read);
        day(i, read);
      }
      for (const u of unread) {
        const best = u.grid ? seen.map((x) => ({ code: x.code, d: differ(u.grid!, x.grid) })).sort((a, b) => a.d - b.d)[0] : undefined;
        codes[u.i] = best && best.d < 0.2 ? best.code : u.slim ? '1' : '';
      }
      return { name: nameWords.map((w) => w.text.replace(/[^\p{L}]/gu, '')).join(' '), codes: codes.slice(0, days), after: codes.slice(days) };
    }
    return null;
  } finally {
    void worker.terminate();
    img.close();
  }
}

