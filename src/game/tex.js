// Procedural canvas textures: faces, food surfaces, maki cross-sections, awnings, signs and ground.
import * as THREE from 'three';
import { RECIPES, INGREDIENTS } from './data.js';

const cache = new Map();
let rnd = 1;
const rand = () => { rnd = (rnd * 16807) % 2147483647; return (rnd - 1) / 2147483646; };
const seed = (s) => { rnd = s; };

export function canvasTex(key, w, h, draw, { repeat = false, srgb = true } = {}) {
  if (key && cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  if (key) cache.set(key, t);
  return t;
}

const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

// ---------- faces ----------
// Drawn on a 256 canvas mapped onto the front of the head. Ink is a warm near-black so it reads soft.
export function faceTex(expr, variant = '') {
  return canvasTex('face:' + expr + variant, 256, 256, (g) => {
    const ink = '#2A1E1B';
    if (variant === 'penguin') { g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(128, 236); g.bezierCurveTo(10, 200, 0, 60, 70, 60); g.quadraticCurveTo(110, 60, 128, 90); g.quadraticCurveTo(146, 60, 186, 60); g.bezierCurveTo(256, 60, 246, 200, 128, 236); g.fill(); }
    if (variant === 'panda') { g.fillStyle = '#2B2B30'; for (const [x, a] of [[84, 0.5], [172, -0.5]]) { g.beginPath(); g.ellipse(x, 122, 30, 38, a, 0, 7); g.fill(); } }
    if (variant === 'redpanda') {
      g.fillStyle = '#FFF6EA'; g.beginPath(); g.ellipse(128, 192, 64, 46, 0, 0, 7); g.fill();
      for (const x of [74, 182]) { g.beginPath(); g.ellipse(x, 78, 22, 13, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(110,40,15,.55)'; for (const x of [84, 172]) { g.beginPath(); g.ellipse(x, 160, 10, 26, 0, 0, 7); g.fill(); }
    }
    if (variant === 'fox') { g.fillStyle = '#FFF6EA'; g.beginPath(); g.ellipse(128, 190, 70, 52, 0, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,120,130,.45)';
    for (const x of [62, 194]) { g.beginPath(); g.ellipse(x, 160, 24, 14, 0, 0, 7); g.fill(); }
    g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round'; g.lineWidth = 9;
    const eye = (x, y) => {
      if (variant === 'panda') { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x, y + 2, 19, 0, 7); g.fill(); g.fillStyle = ink; }
      if (expr === 'blink' || expr === 'yum') { g.beginPath(); g.arc(x, y + 4, 15, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); return; }
      if (expr === 'happy') { g.beginPath(); g.arc(x, y + 12, 17, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); return; }
      if (expr === 'sad') { g.beginPath(); g.ellipse(x, y + 4, 12, 15, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 4, y - 2, 5, 0, 7); g.fill(); g.fillStyle = ink; return; }
      const big = expr === 'wow' ? 1.25 : 1;
      g.beginPath(); g.ellipse(x, y, 14 * big, 19 * big, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 5, y - 7, 6 * big, 0, 7); g.fill(); g.beginPath(); g.arc(x - 5, y + 7, 2.6, 0, 7); g.fill(); g.fillStyle = ink;
    };
    eye(84, 118); eye(172, 118);
    g.lineWidth = 7;
    if (expr === 'angry') {
      g.beginPath(); g.moveTo(58, 86); g.lineTo(104, 100); g.stroke(); g.beginPath(); g.moveTo(198, 86); g.lineTo(152, 100); g.stroke();
      g.beginPath(); g.arc(128, 182, 16, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    } else if (expr === 'sad') {
      g.beginPath(); g.moveTo(62, 92); g.lineTo(100, 84); g.stroke(); g.beginPath(); g.moveTo(194, 92); g.lineTo(156, 84); g.stroke();
      g.beginPath(); g.arc(128, 186, 12, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    } else if (expr === 'happy' || expr === 'yum') {
      g.fillStyle = '#7A2A2E'; g.beginPath(); g.moveTo(108, 160); g.quadraticCurveTo(128, 200, 148, 160); g.closePath(); g.fill();
      g.fillStyle = '#FF8A95'; g.beginPath(); g.ellipse(128, 178, 9, 6, 0, 0, 7); g.fill();
    } else if (expr === 'wow') {
      g.fillStyle = '#7A2A2E'; g.beginPath(); g.ellipse(128, 172, 10, 13, 0, 0, 7); g.fill();
    } else {
      g.beginPath(); g.moveTo(114, 164); g.quadraticCurveTo(121, 172, 128, 164); g.quadraticCurveTo(135, 172, 142, 164); g.stroke();
    }
  });
}

// ---------- food ----------
export const riceTex = () => canvasTex('rice', 256, 256, (g, w, h) => {
  g.fillStyle = '#FFFAF1'; g.fillRect(0, 0, w, h); seed(7);
  for (let i = 0; i < 420; i++) {
    const x = rand() * w, y = rand() * h, a = rand() * Math.PI;
    g.fillStyle = rand() < 0.5 ? '#EFE6D6' : '#FFFFFF';
    g.beginPath(); g.ellipse(x, y, 9, 4.5, a, 0, 7); g.fill();
    g.strokeStyle = 'rgba(190,175,150,.35)'; g.lineWidth = 1; g.stroke();
  }
}, { repeat: true });

export const noriTex = () => canvasTex('nori', 256, 256, (g, w, h) => {
  g.fillStyle = '#1F3A2A'; g.fillRect(0, 0, w, h); seed(11);
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = rand() < 0.5 ? 'rgba(80,120,80,.35)' : 'rgba(10,25,15,.5)'; g.lineWidth = 1 + rand() * 2;
    const x = rand() * w, y = rand() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 30); g.stroke();
  }
}, { repeat: true });

export function fishTex(type) {
  return canvasTex('fish:' + type, 256, 128, (g, w, h) => {
    const base = { salmon: '#FF8550', tuna: '#D0364A', eel: '#6E3418', shrimp: '#FFF0E6', tamago: '#FFD447', crab: '#FFF6EE', cheese: '#FFFDF6', octopus: '#F7E6E2', scallop: '#FFF0DC' }[type] || '#ccc';
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    if (type === 'salmon') {
      for (let x = -40; x < w + 40; x += 30) { g.strokeStyle = 'rgba(255,236,220,.95)'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 20, h / 2, x - 6, h); g.stroke(); }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(200,60,20,.2)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    } else if (type === 'tuna') {
      for (let x = -30; x < w + 30; x += 44) { g.strokeStyle = 'rgba(255,170,180,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 18, h / 2, x, h); g.stroke(); }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(90,0,20,.25)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    } else if (type === 'eel') {
      for (let x = 10; x < w; x += 36) { g.fillStyle = 'rgba(30,10,0,.55)'; g.fillRect(x, 0, 9, h); }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,190,110,.35)'); gr.addColorStop(1, 'rgba(40,10,0,.3)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    } else if (type === 'shrimp') {
      for (let x = 0; x < w; x += 34) { g.fillStyle = '#FF7F57'; g.fillRect(x, 0, 16, h); g.fillStyle = 'rgba(255,170,130,.8)'; g.fillRect(x + 16, 0, 5, h); }
    } else if (type === 'tamago') {
      for (let y = 8; y < h; y += 18) { g.fillStyle = 'rgba(230,160,30,.35)'; g.fillRect(0, y, w, 4); }
      seed(3); for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(200,120,20,.25)'; g.beginPath(); g.arc(rand() * w, rand() * h, 3 + rand() * 6, 0, 7); g.fill(); }
    } else if (type === 'octopus') {
      // purple-red skin along one edge with little suckers, pale flesh
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8E2B48'); gr.addColorStop(0.34, '#C9576A'); gr.addColorStop(0.5, '#F7E6E2'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let x = 14; x < w; x += 30) { g.fillStyle = '#F3C9CF'; g.beginPath(); g.arc(x, h * 0.16, 7, 0, 7); g.fill(); g.fillStyle = '#B8475E'; g.beginPath(); g.arc(x, h * 0.16, 3, 0, 7); g.fill(); }
    } else if (type === 'scallop') {
      const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.6); gr.addColorStop(0, '#FFF7EC'); gr.addColorStop(1, '#F2D7B4'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let x = 6; x < w; x += 16) { g.fillStyle = 'rgba(230,190,150,.25)'; g.fillRect(x, 0, 3, h); }
    } else if (type === 'crab') {
      g.fillStyle = '#F04E3E'; g.fillRect(0, 0, w, h * 0.42);
      for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, 0, 2, h); }
    }
  });
}

export const shisoTex = () => canvasTex('shiso', 128, 128, (g) => {
  g.fillStyle = '#4FA33A'; g.beginPath(); g.moveTo(64, 4); g.quadraticCurveTo(128, 50, 64, 124); g.quadraticCurveTo(0, 50, 64, 4); g.fill();
  g.strokeStyle = '#8BD06A'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 10); g.lineTo(64, 118); g.stroke();
  for (let y = 30; y < 110; y += 16) { g.beginPath(); g.moveTo(64, y); g.lineTo(36, y - 14); g.moveTo(64, y); g.lineTo(92, y - 14); g.stroke(); }
});

// Cross-section of a roll: nori ring, rice, fillings in the middle. Inside-out rolls show sesame rice outside.
export function crossTex(recipeId) {
  const R = RECIPES[recipeId];
  return canvasTex('cross:' + recipeId, 256, 256, (g) => {
    const cx = 128, cy = 128; seed(recipeId.length * 97);
    const grains = (r0, r1) => {
      for (let i = 0; i < 160; i++) {
        const a = rand() * 7, r = r0 + rand() * (r1 - r0);
        g.fillStyle = rand() < 0.5 ? '#EEE4D2' : '#FFFFFF';
        g.beginPath(); g.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 7, 3.5, rand() * 3, 0, 7); g.fill();
      }
    };
    if (R.ura) {
      g.fillStyle = '#FFFAF1'; g.beginPath(); g.arc(cx, cy, 126, 0, 7); g.fill(); grains(84, 124);
      g.fillStyle = '#1F3A2A'; g.beginPath(); g.arc(cx, cy, 84, 0, 7); g.fill();
      g.fillStyle = '#FFFAF1'; g.beginPath(); g.arc(cx, cy, 78, 0, 7); g.fill(); grains(40, 76);
      if (recipeId !== 'dragon') { g.fillStyle = '#3A2A1A'; for (let i = 0; i < 26; i++) { const a = rand() * 7, r = 112 + rand() * 12; g.beginPath(); g.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.5, 2, a, 0, 7); g.fill(); } }
    } else {
      g.fillStyle = '#1F3A2A'; g.beginPath(); g.arc(cx, cy, 126, 0, 7); g.fill();
      g.fillStyle = '#FFFAF1'; g.beginPath(); g.arc(cx, cy, 114, 0, 7); g.fill(); grains(40, 112);
    }
    const fill = R.ing.filter((i) => i !== 'rice' && i !== 'nori');
    const n = fill.length, rad = n === 1 ? 0 : 22;
    fill.forEach((id, i) => {
      const a = (i / n) * Math.PI * 2 + 0.4, x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
      g.fillStyle = INGREDIENTS[id].color;
      const s = n === 1 ? 40 : 26;
      g.beginPath(); g.roundRect(x - s / 2, y - s / 2, s, s, s * 0.3); g.fill();
      if (id === 'cucumber') { g.fillStyle = '#2F7A2A'; g.beginPath(); g.roundRect(x - s / 2, y - s / 2, s, s * 0.3, 4); g.fill(); }
      if (id === 'salmon' || id === 'shrimp') { g.strokeStyle = 'rgba(255,240,230,.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - s / 2, y); g.lineTo(x + s / 2, y - 6); g.stroke(); }
    });
  });
}

// ---------- surfaces ----------
export function woodTex(base = '#C98B55', key = 'wood') {
  return canvasTex(key + base, 256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); seed(5);
    for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(80,40,10,${0.04 + 0.06 * Math.abs(Math.sin(y * 0.09 + Math.sin(y * 0.021) * 3))})`; g.fillRect(0, y, w, 2); }
    for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(90,45,15,.25)'; g.lineWidth = 2; g.beginPath(); const y = rand() * h; g.ellipse(rand() * w, y, 30 + rand() * 20, 6, 0, 0, 7); g.stroke(); }
  }, { repeat: true });
}
export const bambooTex = () => canvasTex('bamboo', 256, 256, (g, w, h) => {
  for (let x = 0; x < w; x += 16) {
    const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#B8A262'); gr.addColorStop(0.5, '#E3D18E'); gr.addColorStop(1, '#9C8748');
    g.fillStyle = gr; g.fillRect(x, 0, 16, h);
  }
  g.fillStyle = 'rgba(60,40,20,.5)'; g.fillRect(0, 60, w, 3); g.fillRect(0, 190, w, 3);
}, { repeat: true });

export function awningTex(a, b, pat) {
  return canvasTex(`awn:${a}${b}${pat}`, 256, 128, (g, w, h) => {
    g.fillStyle = b; g.fillRect(0, 0, w, h); g.fillStyle = a;
    if (pat === 'stripe') { for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 32, h); }
    else if (pat === 'dots') { for (let y = 16; y < h; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < w + 16; x += 32) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } }
    else if (pat === 'check') { for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) if (((x + y) / 32) % 2 === 0) g.fillRect(x, y, 32, 32); }
    else if (pat === 'wave') {
      g.lineWidth = 4; g.strokeStyle = a;
      for (let y = 0; y < h + 32; y += 24) for (let x = (y / 24) % 2 ? 24 : 0; x < w + 48; x += 48)
        for (let r = 22; r > 4; r -= 7) { g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.stroke(); }
    }
  }, { repeat: true });
}

export function signTex(text, bg = '#1E3B34', fg = '#FFF9F0', accent = '#A6D13A', glow = false) {
  return canvasTex(`sign:${text}${bg}${fg}${accent}${glow}`, 512, 128, (g, w, h) => {
    g.fillStyle = bg; rr(g, 4, 4, w - 8, h - 8, 28); g.fill();
    g.strokeStyle = accent; g.lineWidth = 6; rr(g, 14, 14, w - 28, h - 28, 20); g.stroke();
    // shrink long names so they always fit inside the frame
    let size = 64; g.font = `800 ${size}px "Baloo 2", ui-rounded, system-ui, sans-serif`;
    while (size > 26 && g.measureText(text).width > w - 70) { size -= 2; g.font = `800 ${size}px "Baloo 2", ui-rounded, system-ui, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (glow) { g.shadowColor = fg; g.shadowBlur = 18; }
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 5);
  });
}

// Side stickers for the truck: transparent canvases painted with a motif.
export function decalTex(kind, a = '#FFF9F0', b = '#E8455B') {
  return canvasTex(`decal:${kind}${a}${b}`, 512, 256, (g, w, h) => {
    seed(kind.length * 97);
    const petal = (x, y, r, rot) => { g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(r, -r * 0.8, r * 1.4, r * 0.3, 0, r * 1.3); g.bezierCurveTo(-r * 1.4, r * 0.3, -r, -r * 0.8, 0, 0); g.fill(); g.restore(); };
    if (kind === 'sakura') {
      for (let i = 0; i < 9; i++) { const x = 40 + rand() * (w - 80), y = 40 + rand() * (h - 80), r = 14 + rand() * 18; g.fillStyle = i % 3 ? a : b; for (let k = 0; k < 5; k++) petal(x, y, r, k * 1.2566); g.fillStyle = '#F2C14E'; g.beginPath(); g.arc(x, y, r * 0.25, 0, 7); g.fill(); }
    } else if (kind === 'waves') {
      g.lineWidth = 14; g.lineCap = 'round';
      for (let row = 0; row < 3; row++) { g.strokeStyle = row % 2 ? a : b; g.beginPath(); for (let x = -20; x <= w + 20; x += 8) { const y = h * 0.35 + row * 46 + Math.sin(x / 38 + row) * 16; x === -20 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
    } else if (kind === 'fish') {
      for (let i = 0; i < 3; i++) {
        const x = 110 + i * 150, y = 90 + (i % 2) * 70; g.fillStyle = i % 2 ? b : a;
        g.beginPath(); g.ellipse(x, y, 58, 30, 0, 0, 7); g.fill();
        g.beginPath(); g.moveTo(x - 48, y); g.lineTo(x - 92, y - 30); g.lineTo(x - 92, y + 30); g.closePath(); g.fill();
        g.fillStyle = '#2A1E1B'; g.beginPath(); g.arc(x + 30, y - 6, 6, 0, 7); g.fill();
      }
    } else if (kind === 'stripes') {
      g.fillStyle = a; g.fillRect(0, h * 0.62, w, 26); g.fillStyle = b; g.fillRect(0, h * 0.62 + 34, w, 14);
    } else if (kind === 'kotobuki') {
      g.fillStyle = b; g.beginPath(); g.arc(w / 2, h / 2, 104, 0, 7); g.fill();
      g.strokeStyle = a; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, h / 2, 88, 0, 7); g.stroke();
      g.fillStyle = a; g.font = '800 120px "Baloo 2", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('寿', w / 2, h / 2 + 6);
    } else if (kind === 'stars') {
      for (let i = 0; i < 14; i++) {
        const x = 30 + rand() * (w - 60), y = 30 + rand() * (h - 60), r = 8 + rand() * 16; g.fillStyle = i % 2 ? a : b;
        g.beginPath(); for (let k = 0; k < 10; k++) { const rr2 = k % 2 ? r * 0.45 : r, an = k * Math.PI / 5 - Math.PI / 2; g.lineTo(x + Math.cos(an) * rr2, y + Math.sin(an) * rr2); } g.fill();
      }
    }
  });
}

export function neonTex(text, color) {
  return canvasTex(`neon:${text}${color}`, 512, 160, (g, w, h) => {
    g.fillStyle = '#16121F'; rr(g, 0, 0, w, h, 20); g.fill();
    g.font = '800 84px "Baloo 2", ui-rounded, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 24; g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 6);
    g.shadowBlur = 6; g.fillStyle = '#FFFFFF'; g.globalAlpha = 0.6; g.fillText(text, w / 2, h / 2 + 6);
  });
}

export function groundTex(kind) {
  return canvasTex('ground:' + kind, 256, 256, (g, w, h) => {
    seed(kind.length * 31);
    if (kind === 'grass') {
      g.fillStyle = '#8CC461'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) { g.fillStyle = rand() < 0.5 ? 'rgba(60,130,50,.35)' : 'rgba(190,230,120,.35)'; g.fillRect(rand() * w, rand() * h, 2, 5); }
    } else if (kind === 'sand') {
      g.fillStyle = '#F3DDB0'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = rand() < 0.5 ? 'rgba(200,160,100,.35)' : 'rgba(255,255,240,.5)'; g.fillRect(rand() * w, rand() * h, 2, 2); }
    } else if (kind === 'road') {
      g.fillStyle = '#6E7480'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) { g.fillStyle = rand() < 0.5 ? 'rgba(40,40,50,.25)' : 'rgba(200,200,210,.18)'; g.fillRect(rand() * w, rand() * h, 2, 2); }
      g.fillStyle = '#FFF4D6'; for (const x of [84, 170]) for (let y = 0; y < h; y += 64) g.fillRect(x - 3, y, 6, 34);
      g.fillStyle = '#F4F1E8'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
    } else if (kind === 'tiles') {
      g.fillStyle = '#D9CFC0'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < w + 32; x += 32) { g.fillStyle = rand() < 0.5 ? '#E6DED1' : '#CFC4B3'; rr(g, x - 15, y + 1, 30, 30, 4); g.fill(); }
    } else if (kind === 'planks') {
      for (let y = 0; y < h; y += 32) { g.fillStyle = rand() < 0.5 ? '#B98A5E' : '#A87A50'; g.fillRect(0, y, w, 30); g.fillStyle = '#7A5534'; g.fillRect(0, y + 30, w, 2); }
    } else if (kind === 'neon') {
      g.fillStyle = '#3A3550'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) { g.fillStyle = rand() < 0.5 ? '#433D5C' : '#353049'; g.fillRect(x + 2, y + 2, 60, 60); }
    }
  }, { repeat: true });
}

export function windowsTex(wall, lit, night) {
  return canvasTex(`win:${wall}${lit}${night}`, 128, 256, (g, w, h) => {
    g.fillStyle = wall; g.fillRect(0, 0, w, h); seed(wall.length * 13 + (night ? 7 : 0));
    for (let y = 16; y < h - 20; y += 40) for (let x = 14; x < w - 20; x += 38) {
      const on = night ? rand() < 0.6 : false;
      g.fillStyle = on ? lit : 'rgba(40,60,80,.55)'; rr(g, x, y, 24, 26, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 3, y + 3, 6, 10);
    }
  });
}

// Small round icon used for the order bubbles of drinks and for UI chips.
export function skyTex(top, mid, bottom, key) {
  return canvasTex('sky:' + key, 4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

export function radialTex(key, inner, outer = 'rgba(0,0,0,0)') {
  return canvasTex('rad:' + key, 128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}
