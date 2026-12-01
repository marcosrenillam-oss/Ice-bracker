// Renders the app icon SVG to the PNG sizes needed by the PWA manifest and iOS.
// Usage: node scripts/make-icons.mjs   (uses the pre-installed Playwright Chromium)
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = (maskable) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b4f8f"/><stop offset=".55" stop-color="#0c2550"/><stop offset="1" stop-color="#07142a"/></linearGradient>
    <linearGradient id="ice" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#bfe6ff"/><stop offset="1" stop-color="#4f9fe8"/></linearGradient>
    <linearGradient id="or" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc15a"/><stop offset="1" stop-color="#e0751c"/></linearGradient>
    <radialGradient id="glow" cx=".5" cy=".42" r=".5"><stop offset="0" stop-color="#7fe3ff" stop-opacity=".55"/><stop offset="1" stop-color="#7fe3ff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="512" height="512" rx="${maskable ? 0 : 110}" fill="url(#bg)"/>
  <circle cx="256" cy="230" r="210" fill="url(#glow)"/>
  <g transform="translate(256 262) scale(${maskable ? 0.78 : 0.92}) translate(-256 -262)">
    <path d="M256 70 L380 250 L330 430 L182 430 L132 250 Z" fill="url(#ice)" stroke="#e8f7ff" stroke-width="6" stroke-linejoin="round"/>
    <path d="M256 70 L300 250 L256 430 L212 250 Z" fill="#ffffff" opacity=".45"/>
    <path d="M132 250 L380 250" stroke="#8fd0ff" stroke-width="5" opacity=".8"/>
    <path d="M256 250 l-40 40 l26 30 l-30 44 M256 250 l46 26 l-12 40 l38 30 M256 250 l-6 -60 l-34 -30" stroke="#0e3a6e" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/>
    <g transform="rotate(-38 300 300)">
      <rect x="292" y="210" width="20" height="230" rx="8" fill="#5a3a22"/>
      <path d="M196 218 Q300 160 408 218 L400 232 Q300 190 204 232 Z" fill="url(#or)" stroke="#7a3a08" stroke-width="4"/>
    </g>
  </g>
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
