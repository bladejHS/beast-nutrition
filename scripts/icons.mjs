// Renders every picture of the mark from its outline (scripts/nutrix-mark.mjs): node scripts/icons.mjs
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { icon } from './nutrix-mark.mjs';

const png = (options, px) => sharp(Buffer.from(icon(options))).resize(px).png({ compressionLevel: 9 });

const icons = [
  ['icon-512.png', 512, { k: 0.6 }],
  ['icon-192.png', 192, { k: 0.6, bold: 5 }],
  ['apple-touch-icon.png', 180, { k: 0.6, bold: 6 }],
  ['icon-maskable-512.png', 512, { k: 0.48 }], // inside the 80 % circle Android may cut to
  ['favicon-32.png', 32, { k: 0.74, bold: 24 }],
];
for (const [file, px, options] of icons) {
  await png(options, px).toFile(`public/${file}`);
  console.log('wrote', file);
}

// favicon.ico for the browsers that ask for it: one 32 px PNG inside an ICO header
const p32 = await png({ k: 0.74, bold: 24, rx: 96 }, 32).toBuffer();
const ico = Buffer.alloc(22);
ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt8(0, 8); ico.writeUInt8(0, 9);
ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(p32.length, 14); ico.writeUInt32LE(22, 18);
writeFileSync('public/favicon.ico', Buffer.concat([ico, p32]));

// the browser tab: the real vector, rounded like the app icon
writeFileSync('public/icon.svg', icon({ k: 0.66, bold: 10, rx: 112 }));
console.log('wrote favicon.ico, icon.svg');
