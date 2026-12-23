/* A trophy as a picture to keep (2026-11-16): 1080 × 1920, the phone's story size, drawn on a canvas, then shared (on the
   iPhone: "Salvează imaginea") or downloaded. The number stands in the app's own liquid, bent a little where the
   surface crosses it, as anything standing in a glass is. */

export interface PosterData {
  /** The number that was reached, its unit and what it is counted from. */
  big: string; unit: string; word: string;
  /** What stands under it, as on a menu: the name and the value. */
  facts: [string, string][];
  date: string;
}

const W = 1080, H = 1920, PAD = 92;
const BG = '#120a1c', IVORY = '#efedf4', DUST = '#c6c0d2';
const serif = (px: number, weight = 500) => `${weight} ${px}px Cormorant, Georgia, serif`;
const sans = (px: number, weight = 400) => `${weight} ${px}px Geist, system-ui, sans-serif`;
/** Height of the surface over the picture, and its last small wave. */
const LEVEL = 760;
const surface = (x: number) => LEVEL + 11 * Math.sin((x / W) * 5.1 + 0.8) + 5 * Math.sin((x / W) * 11 + 2);

function edge(x: CanvasRenderingContext2D, up: number, lag: number) {
  x.beginPath();
  x.moveTo(0, surface(lag) - up);
  for (let i = 0; i <= W; i += 12) x.lineTo(i, surface(i + lag) - up);
}

export async function posterBlob(d: PosterData): Promise<Blob | null> {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  if (!x) return null;
  // a font still on its way would be drawn as another one
  try { await Promise.all([serif(100), serif(100, 600), sans(40), sans(40, 500)].map((f) => document.fonts.load(f, 'Aă−09'))); } catch { /* the fallback font draws it */ }

  x.fillStyle = BG;
  x.fillRect(0, 0, W, H);
  x.textBaseline = 'alphabetic';

  // the name and the day
  x.fillStyle = IVORY;
  x.font = serif(82, 600);
  x.letterSpacing = '-2px';
  x.fillText('Nutrix', PAD, 176);
  x.letterSpacing = '0px';
  x.font = sans(34);
  x.fillStyle = DUST;
  x.textAlign = 'right';
  x.fillText(d.date, W - PAD, 172);
  x.textAlign = 'left';

  // the number, as large as the picture holds
  let size = 620;
  const unit = () => { x.font = serif(size * 0.27); return x.measureText(d.unit).width; };
  const big = () => { x.font = serif(size); x.letterSpacing = `${-size * 0.035}px`; const w = x.measureText(d.big).width; x.letterSpacing = '0px'; return w; };
  while (big() + size * 0.06 + unit() > W - 2 * PAD && size > 120) size -= 10;
  const wide = big(), foot = LEVEL + size * 0.36;
  const number = (shift: number, ink: string, small: string) => {
    x.fillStyle = ink;
    x.font = serif(size);
    x.letterSpacing = `${-size * 0.035}px`;
    x.fillText(d.big, PAD - size * 0.02 + shift, foot);
    x.letterSpacing = '0px';
    x.fillStyle = small;
    x.font = serif(size * 0.27);
    x.fillText(d.unit, PAD + wide + size * 0.04 + shift, foot);
  };
  number(0, IVORY, DUST);

  // the liquid, the same colours as on Acasă
  edge(x, 15, 190);
  x.lineTo(W, H); x.lineTo(0, H); x.closePath();
  x.fillStyle = 'rgba(115, 66, 180, .42)';
  x.fill();
  const g = x.createLinearGradient(0, LEVEL, 0, H);
  g.addColorStop(0, '#6e41ab'); g.addColorStop(0.3, '#4f307b'); g.addColorStop(0.68, '#221635'); g.addColorStop(1, BG);
  edge(x, 0, 0);
  x.lineTo(W, H); x.lineTo(0, H); x.closePath();
  x.fillStyle = g;
  x.fill();
  // what is under the surface is seen through it: a little to the side, a little darker
  x.save();
  x.clip();
  number(9, '#dbd3ee', '#bcafd6');
  x.restore();
  edge(x, 0, 0);
  x.strokeStyle = 'rgba(239, 237, 244, .55)';
  x.lineWidth = 2.5;
  x.stroke();

  x.fillStyle = IVORY;
  x.font = serif(72);
  x.fillText(d.word, PAD, foot + 128);

  // the facts, with the dots of the app's lists
  d.facts.forEach(([name, value], i) => {
    const y = H - 170 - (d.facts.length - 1 - i) * 100;
    x.font = sans(40);
    x.fillStyle = DUST;
    x.fillText(name, PAD, y);
    const from = PAD + x.measureText(name).width + 24;
    x.font = sans(40, 500);
    x.fillStyle = IVORY;
    const to = W - PAD - x.measureText(value).width;
    x.fillText(value, to, y);
    x.fillStyle = 'rgba(239, 237, 244, .4)';
    for (let k = to - 26; k > from; k -= 15) { x.beginPath(); x.arc(k, y - 3, 1.9, 0, 6.2832); x.fill(); }
  });

  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/png'));
}

/** Shares the picture where the phone can (the iPhone offers "Salvează imaginea"), otherwise downloads it. */
export async function savePoster(d: PosterData): Promise<boolean> {
  const blob = await posterBlob(d);
  if (!blob) return false;
  const file = new File([blob], `nutrix-${d.date.replace(/\s+/g, '-').toLowerCase()}.png`, { type: 'image/png' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return true;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
