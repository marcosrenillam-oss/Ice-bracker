// Renders the ABISAL icon (a bioluminescent creature in the deep) to the PNG sizes for the PWA and iOS.
// Usage: node scripts/make-icons.mjs   (uses the pre-installed Playwright Chromium)
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = (maskable) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b6a8c"/><stop offset=".45" stop-color="#062e52"/><stop offset="1" stop-color="#020812"/></linearGradient>
    <radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#6ff0ff" stop-opacity=".75"/><stop offset=".5" stop-color="#3f9aff" stop-opacity=".2"/><stop offset="1" stop-color="#3f9aff" stop-opacity="0"/></radialGradient>
    <linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a8ac8"/><stop offset=".6" stop-color="#1e5a8a"/><stop offset="1" stop-color="#bfe8ff"/></linearGradient>
    <linearGradient id="fin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7ff6ff" stop-opacity=".95"/><stop offset="1" stop-color="#3f7aff" stop-opacity=".55"/></linearGradient>
    <filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="url(#bg)"/>
  <g opacity=".22" fill="#bff4ff">${Array.from({ length: 5 }, (_, i) => `<path d="M${60 + i * 95} 0 L${100 + i * 95} 0 L${30 + i * 95} 300 Z"/>`).join('')}</g>
  <circle cx="256" cy="270" r="200" fill="url(#halo)"/>
  <g transform="translate(256 270) scale(${maskable ? 0.74 : 0.9}) translate(-256 -270)">
    <path d="M110 270 L40 200 L66 270 L40 340 Z" fill="url(#fin)"/>
    <path d="M200 220 Q240 120 320 150 Q280 180 270 225 Z" fill="url(#fin)"/>
    <path d="M110 270 Q140 190 270 180 Q400 175 450 255 Q440 300 400 320 Q300 370 190 340 Q130 320 110 270 Z" fill="url(#body)"/>
    <path d="M230 330 Q250 380 205 400 Q235 370 215 335 Z" fill="url(#fin)"/>
    <g fill="#9ffcff" filter="url(#gl)">${[0, 1, 2, 3, 4].map((i) => `<circle cx="${190 + i * 42}" cy="${305 - i * 6}" r="10"/>`).join('')}</g>
    <g fill="#e8ffff">${[0, 1, 2, 3, 4].map((i) => `<circle cx="${190 + i * 42}" cy="${305 - i * 6}" r="6"/>`).join('')}</g>
    <path d="M400 268 Q430 262 452 258 L440 290 Q420 300 400 290 Z" fill="#0a1a2a"/>
    <path d="M412 268 l6 12 l6 -13 l6 12 l6 -13 l6 12" stroke="#f2ecdc" stroke-width="4" fill="none" stroke-linejoin="round"/>
    <circle cx="380" cy="228" r="24" fill="#ffffff"/><circle cx="386" cy="228" r="13" fill="#020306"/><circle cx="391" cy="222" r="4" fill="#ffffff"/>
    <circle cx="380" cy="228" r="30" fill="none" stroke="#6ff0ff" stroke-width="3" opacity=".6"/>
  </g>
  <g fill="none" stroke="#bff4ff" stroke-opacity=".6" stroke-width="3"><circle cx="420" cy="120" r="12"/><circle cx="450" cy="80" r="7"/><circle cx="395" cy="70" r="5"/></g>
</svg>`;

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon.svg', svg(false));
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, mask] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-512-maskable.png', 512, true], ['apple-touch-icon.png', 180, true]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(mask).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: !mask, clip: { x: 0, y: 0, width: size, height: size } });
  console.log('wrote', name);
}
await browser.close();
