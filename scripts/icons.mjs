// Draws the app icons from one SVG. Needs sharp: npx -y -p sharp node scripts/icons.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
let sharp;
try { sharp = (await import('sharp')).default; } catch { sharp = createRequire('/opt/npm-tools/')('sharp'); }
const art = (pad) => {
  const c = 256, r = 150 - pad, cy = 236;
  let rim = '';
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * Math.PI * 2.05 - 1.2, q = r + Math.sin(i * 1.9) * 1.8;
    rim += `${i ? 'L' : 'M'}${(c + Math.cos(a) * q).toFixed(1)} ${(cy + Math.sin(a) * q).toFixed(1)}`;
  }
  let sp = '';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    sp += `M${(c + Math.cos(a) * r * 0.15).toFixed(1)} ${(cy + Math.sin(a) * r * 0.15).toFixed(1)}L${(c + Math.cos(a) * r * 0.8).toFixed(1)} ${(cy + Math.sin(a) * r * 0.8).toFixed(1)}`;
  }
  const g = cy + r + 21;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#1D4F43"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${rim}" stroke="#F7F5EA" stroke-width="25"/><path d="${sp}" stroke="#F7F5EA" stroke-width="16"/><path d="M${100 + pad * 0.6} ${g + 5}Q256 ${g - 5} ${412 - pad * 0.6} ${g + 3}" stroke="#F0B233" stroke-width="17"/></g></svg>`;
};
const out = (svg, size, name) => sharp(Buffer.from(svg), { density: 200 }).resize(size, size).png().toFile(name);
await out(art(0), 192, 'public/icon-192.png');
await out(art(0), 512, 'public/icon-512.png');
await out(art(34), 512, 'public/icon-maskable.png');
await out(art(8), 180, 'public/apple-touch-icon.png');
// Windows icon: PNG images inside an .ico container
const sizes = [16, 24, 32, 48, 64, 128, 256];
const round = (s) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${s * 0.21}"/></svg>`);
const pngs = await Promise.all(sizes.map((s) => sharp(Buffer.from(art(0)), { density: 200 }).resize(s, s).composite([{ input: round(s), blend: 'dest-in' }]).png().toBuffer()));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let at = head.length;
sizes.forEach((s, i) => { const o = 6 + i * 16; head[o] = s % 256; head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(pngs[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += pngs[i].length; });
writeFileSync('electron/icon.ico', Buffer.concat([head, ...pngs]));
