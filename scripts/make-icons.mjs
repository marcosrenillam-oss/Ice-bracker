// Renders the Wasabi Wagon icon (a salmon nigiri under the truck's striped awning) to the PWA and iOS sizes.
// Usage: npm run icons   (uses the pre-installed Playwright Chromium)
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = (maskable) => {
  const stripes = Array.from({ length: 8 }, (_, i) => `<rect x="${i * 64}" y="0" width="32" height="150" fill="#E8455B"/>`).join('');
  const scallops = Array.from({ length: 16 }, (_, i) => `<path d="M${i * 32} 148 a16 18 0 0 0 32 0 z" fill="${i % 2 ? '#FFF9F0' : '#E8455B'}"/>`).join('');
  const s = maskable ? 0.78 : 0.92;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx=".5" cy=".62" r=".7"><stop offset="0" stop-color="#2F5A4E"/><stop offset="1" stop-color="#1E3B34"/></radialGradient>
    <linearGradient id="salmon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFA26B"/><stop offset="1" stop-color="#F07A4A"/></linearGradient>
    <linearGradient id="rice" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF7"/><stop offset="1" stop-color="#EFE4D0"/></linearGradient>
    <clipPath id="c"><rect width="512" height="512" rx="${maskable ? 0 : 112}"/></clipPath>
  </defs>
  <g clip-path="url(#c)">
    <rect width="512" height="512" fill="url(#bg)"/>
    <rect width="512" height="150" fill="#FFF9F0"/>${stripes}${scallops}
    <g transform="translate(256 330) scale(${s}) translate(-256 -330)">
      <ellipse cx="256" cy="430" rx="190" ry="26" fill="#000" opacity=".22"/>
      <rect x="86" y="300" width="340" height="130" rx="62" fill="url(#rice)" stroke="#1E3B34" stroke-width="12"/>
      <g fill="#E9DCC4">${[[140, 360], [190, 390], [250, 365], [310, 392], [370, 362], [215, 340], [330, 345]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="6"/>`).join('')}</g>
      <path d="M70 300 Q70 228 160 222 L360 214 Q448 212 446 290 Q446 318 410 322 L112 330 Q70 330 70 300 Z" fill="url(#salmon)" stroke="#1E3B34" stroke-width="12" stroke-linejoin="round"/>
      <g stroke="#FFE3CF" stroke-width="13" stroke-linecap="round" fill="none" opacity=".95">
        <path d="M130 236 Q150 270 128 314"/><path d="M200 228 Q222 268 198 318"/><path d="M272 224 Q294 266 270 318"/><path d="M344 220 Q366 262 342 316"/>
      </g>
      <rect x="226" y="212" width="62" height="222" rx="10" fill="#21302B" stroke="#1E3B34" stroke-width="10"/>
    </g>
  </g>
</svg>`;
};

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
