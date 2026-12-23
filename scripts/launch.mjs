// Renders the iPhone launch images: exactly the first frame of the opening in index.html (the dim name on the dark), so
// the app comes up without a flash. node scripts/launch.mjs
import sharp from 'sharp';
import { WORD, WORD_WIDTH } from './nutrix-mark.mjs';

// points and pixel ratio of every iPhone named in index.html
const PHONES = [[440, 956, 3], [430, 932, 3], [428, 926, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2]];

for (const [w, h, d] of PHONES) {
  // the numbers of size() in index.html
  const fs = Math.min(w * 0.24, 112), s = (fs * d) / 1000;
  const x = (w * d) / 2 - (WORD_WIDTH * s) / 2, y = (h / 2 + fs * 0.29) * d;
  const file = `public/splash/start-${w * d}x${h * d}.png`;
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * d}" height="${h * d}"><rect width="100%" height="100%" fill="#120a1c"/><path transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(6)})" d="${WORD}" fill="#494354"/></svg>`))
    .png({ palette: true, colours: 32, compressionLevel: 9 }).toFile(file);
  console.log('wrote', file);
}
