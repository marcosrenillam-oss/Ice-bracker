// Visual styles. Each look is a short post-processing chain on top of the same 3D scenes, plus a matching
// skin for the interface (see [data-look] in style.css). All of them are shaders written here, and the paper is generated: no assets.
//  - ukiyo:   a Japanese woodblock print: soft tone steps, indigo shadows, sumi brush outlines traced from the
//             scene's depth, and washi paper (the default)
//  - anime:   crisp two-tone cel shading, vivid colour, outlines in a darker shade of the colour
//  - film:    warm grade, teal shadows, a touch of lens fringing, vignette and grain
//  - paper:   watercolour on rough paper: wobbly washes, pigment pooling at the edges, paper grain
//  - classic: the original soft, bright look
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const LOOKS = [
  { id: 'ukiyo', name: 'Ukiyo-e', desc: 'Grabado japonés: trazos de tinta, sombras añil y papel washi', theme: '#22303F' },
  { id: 'anime', name: 'Anime', desc: 'Colores vivos y sombras limpias', theme: '#24305E' },
  { id: 'film', name: 'Atardecer', desc: 'Luz cálida de película y grano', theme: '#3B2A22' },
  { id: 'paper', name: 'Acuarela', desc: 'Pintado a mano sobre papel', theme: '#44546F' },
  { id: 'classic', name: 'Clásico', desc: 'El estilo original, suave y luminoso', theme: '#1E3B34' },
];

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const COMMON = `
uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform sampler2D tPaper;
uniform vec2 res; uniform float dpr; uniform float time; uniform float aspect; uniform float cNear; uniform float cFar; uniform float hasDepth; uniform float exposure;
varying vec2 vUv;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
// the style pass is also the output pass: tone mapping (three's Neutral) and sRGB happen here, saving a full-screen pass
vec3 neutralTM(vec3 color) {
  color *= exposure;
  float x = min(color.r, min(color.g, color.b));
  color -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < 0.76) return color;
  float newPeak = 1.0 - 0.0576 / (peak - 0.52);
  color *= newPeak / peak;
  return mix(color, vec3(newPeak), 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0));
}
vec3 toSRGB(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
vec3 src(vec2 uv) { return toSRGB(neutralTM(texture2D(tDiffuse, uv).rgb)); }
// brightness of a neighbour for edge finding: cheap (tone-mapped luminance, gamma 2 instead of the exact sRGB curve)
float srcL(vec2 uv) { return sqrt(clamp(lum(neutralTM(texture2D(tDiffuse, uv).rgb)), 0.0, 1.0)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// washi paper, tiled: r = grain, g = soft blotches, b = fibres
vec3 paper(vec2 sp) { return texture2D(tPaper, sp / 256.0).rgb; }
// Sobel edge strength of the picture around uv, d pixels apart
// (four taps on the diagonals, scaled to read like a Sobel filter)
float edge(vec2 uv, vec2 d) {
  float tl = srcL(uv + d * vec2(-1, 1)), tr = srcL(uv + d * vec2(1, 1)), bl = srcL(uv + d * vec2(-1, -1)), br = srcL(uv + d * vec2(1, -1));
  float gx = (tr + br - tl - bl) * 2.0, gy = (tl + tr - bl - br) * 2.0;
  return length(vec2(gx, gy));
}
// Outlines from the scene's depth: 1/z changes linearly across any flat face on screen, so its second
// difference is zero on faces and jumps on silhouettes and creases. Textures never draw a line.
float invZ(vec2 uv) { float d = texture2D(tDepth, uv).x; return (cFar - d * (cFar - cNear)) / (cNear * cFar); }
float depthEdge(vec2 uv, vec2 o) {
  if (hasDepth < 0.5) return 0.0;
  float c = invZ(uv);
  float l = invZ(uv - vec2(o.x, 0.0)), r = invZ(uv + vec2(o.x, 0.0)), t = invZ(uv + vec2(0.0, o.y)), b = invZ(uv - vec2(0.0, o.y));
  float d1 = invZ(uv + o), d2 = invZ(uv - o), d3 = invZ(uv + vec2(o.x, -o.y)), d4 = invZ(uv + vec2(-o.x, o.y));
  float lap = abs(l + r - 2.0 * c) + abs(t + b - 2.0 * c) + 0.5 * (abs(d1 + d2 - 2.0 * c) + abs(d3 + d4 - 2.0 * c));
  return lap / max(c, 1e-4);
}`;

const SHADERS = {
  ukiyo: `${COMMON}
void main() {
  vec2 px = 1.0 / res, sp = gl_FragCoord.xy / max(1.0, dpr * 0.85);
  vec3 c = src(vUv);
  float l = lum(c);
  // a few soft tone steps, like the separate blocks of a print
  float x = l * 4.0, q = (floor(x) + smoothstep(0.3, 0.7, fract(x))) / 4.0;
  c *= mix(1.0, (q * 0.92 + 0.06) / max(l, 0.03), 0.5);
  float L = lum(c);
  // printer's inks: slightly muted, shadows printed in indigo, lights left as bare paper
  c = mix(vec3(L), c, 0.88);
  c = mix(c, c * 0.45 + vec3(0.12, 0.17, 0.3) * 0.55, (1.0 - smoothstep(0.06, 0.48, L)) * 0.6);
  c = mix(c, vec3(0.96, 0.92, 0.83), smoothstep(0.8, 1.0, L) * 0.5);
  // sumi ink: brush lines on every shape, a lighter line where colours meet
  vec3 pp = paper(sp);
  float wob = 0.7 + pp.g * 0.6;
  float de = depthEdge(vUv, px * max(1.0, dpr * 0.9));
  float ce = edge(vUv, px * max(1.0, dpr));
  float ink = max(smoothstep(0.02, 0.07, de * wob), smoothstep(0.55, 0.85, ce) * 0.45);
  c = mix(c, vec3(0.14, 0.12, 0.11), ink * 0.92);
  // washi paper: grain, blotches and fibres, warm
  c *= 0.92 + pp.r * 0.1 + (pp.g - 0.5) * 0.04;
  c = mix(c, c * vec3(1.03, 0.99, 0.9), 0.55);
  c = mix(c, vec3(0.97, 0.94, 0.86), pp.b * 0.2);
  float v = length((vUv - 0.5) * vec2(aspect, 1.0));
  c = mix(c, c * vec3(0.76, 0.79, 0.9), smoothstep(0.62, 1.2, v));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
  anime: `${COMMON}
void main() {
  vec2 px = 1.0 / res;
  vec3 c = src(vUv);
  float l = lum(c);
  // crisp two-tone cel shading with a small highlight band
  float lit = smoothstep(0.25, 0.3, l), hi = smoothstep(0.82, 0.87, l);
  vec3 hue = c / max(l, 0.04);
  c = mix(c, hue * (mix(0.58, 0.86, lit) + hi * 0.1), 0.42);
  c += vec3(-0.02, 0.0, 0.05) * (1.0 - lit);   // cool shadows
  c = mix(vec3(lum(c)), c, 1.08);
  // clean outlines in a darker shade of the colour underneath
  float de = depthEdge(vUv, px * max(1.0, dpr * 0.8));
  float e = max(smoothstep(0.025, 0.08, de), smoothstep(0.5, 0.8, edge(vUv, px * max(1.0, dpr * 0.8))) * 0.4);
  c = mix(c, c * 0.28, e);
  c = pow(max(c, 0.0), vec3(0.92));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
  film: `${COMMON}
void main() {
  vec2 q = vUv - 0.5, dir = q * 0.006;
  vec3 c = vec3(src(vUv + dir).r, src(vUv).g, src(vUv - dir).b);
  float l = lum(c);
  c = mix(c, c * vec3(1.1, 1.0, 0.84), smoothstep(0.25, 1.0, l));      // warm highlights
  c += vec3(-0.015, 0.012, 0.035) * (1.0 - smoothstep(0.0, 0.5, l));  // teal shadows
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.4);                           // gentle S-curve
  float v = length(q * vec2(aspect, 1.0));
  c *= mix(1.0, 0.62, smoothstep(0.45, 1.05, v));                     // vignette
  c += (hash(floor(gl_FragCoord.xy / max(1.0, dpr)) + fract(time * 13.7) * 91.0) - 0.5) * 0.04; // grain
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
  paper: `${COMMON}
void main() {
  vec2 px = 1.0 / res, sp = gl_FragCoord.xy / max(1.0, dpr * 0.85);
  vec3 pp = paper(sp);
  // the wash wobbles a little, like water spreading the paint
  vec2 w = vec2(texture2D(tPaper, sp / 900.0).g, texture2D(tPaper, sp / 900.0 + 0.37).g) - 0.5;
  vec2 uv = vUv + w * px * 6.0 * dpr;
  vec2 b = px * 1.6 * dpr;
  vec3 c = toSRGB(neutralTM((texture2D(tDiffuse, uv).rgb * 2.0 + texture2D(tDiffuse, uv + vec2(b.x, 0)).rgb + texture2D(tDiffuse, uv - vec2(b.x, 0)).rgb
          + texture2D(tDiffuse, uv + vec2(0, b.y)).rgb + texture2D(tDiffuse, uv - vec2(0, b.y)).rgb) / 6.0));
  float l = lum(c);
  // softer, lighter colours, with a few gentle tone steps
  c = mix(vec3(l), c, 0.9);
  float x = l * 5.0, q = (floor(x) + smoothstep(0.2, 0.8, fract(x))) / 5.0;
  c *= mix(1.0, (q + 0.05) / max(l, 0.04), 0.5);
  c = 1.0 - (1.0 - c) * 0.86;
  // pigment pools along the edge of each shape
  float e = max(smoothstep(0.02, 0.09, depthEdge(uv, px * 1.4 * dpr)), smoothstep(0.2, 0.6, edge(uv, px * 1.3 * dpr)) * 0.5);
  c = mix(c, c * vec3(0.58, 0.55, 0.64), e * 0.7);
  // rough paper: grain and fibres, and the brightest parts turn to bare paper
  c *= 0.9 + pp.r * 0.12 + (pp.g - 0.5) * 0.08;
  c = mix(c, vec3(0.985, 0.965, 0.92), max(smoothstep(0.86, 1.0, l) * 0.7, pp.b * 0.2));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
};

// A tileable sheet of washi, made once: fine grain, soft blotches and long fibres.
function paperTexture() {
  const S = 256, out = new Uint8Array(S * S * 4);
  let seed = 7; const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const noise = (N) => {
    const g = Array.from({ length: N * N }, rnd), G = (a, b) => g[(((b % N) + N) % N) * N + (((a % N) + N) % N)];
    return (x, y) => { const fx = (x / S) * N, fy = (y / S) * N, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      return (G(ix, iy) * (1 - tx) + G(ix + 1, iy) * tx) * (1 - ty) + (G(ix, iy + 1) * (1 - tx) + G(ix + 1, iy + 1) * tx) * ty; };
  };
  const g1 = noise(128), g2 = noise(64), g3 = noise(32), b1 = noise(6), b2 = noise(14);
  const fib = new Float32Array(S * S);
  for (let f = 0; f < 220; f++) {
    let x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI * 2; const len = 10 + rnd() * 40, k = 0.35 + rnd() * 0.65;
    for (let i = 0; i < len; i++) { x += Math.cos(a); y += Math.sin(a); a += (rnd() - 0.5) * 0.35; const j = ((Math.floor(y) % S + S) % S) * S + ((Math.floor(x) % S + S) % S); fib[j] = Math.max(fib[j], k); }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    out[i] = 255 * (0.5 * g1(x, y) + 0.3 * g2(x, y) + 0.2 * g3(x, y));
    out[i + 1] = 255 * (0.6 * b1(x, y) + 0.4 * b2(x, y));
    out[i + 2] = 255 * fib[y * S + x];
    out[i + 3] = 255;
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export class Looks {
  constructor(game) {
    this.game = game; this.id = 'classic';
    this.passes = {};
    for (const [id, frag] of Object.entries(SHADERS)) {
      this.passes[id] = new ShaderPass(new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, tPaper: { value: null }, res: { value: new THREE.Vector2(1, 1) }, dpr: { value: 1 }, time: { value: 0 },
          aspect: { value: 1 }, cNear: { value: 0.1 }, cFar: { value: 100 }, hasDepth: { value: 0 }, exposure: { value: 1 } },
        vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false,
      }));
    }
    const paperTex = paperTexture();
    for (const p of Object.values(this.passes)) p.material.uniforms.tPaper.value = paperTex;
  }
  get first() { return this.game.renderPass; }
  // rebuild the chain: [scene] → bloom → style (which also tone-maps), or → output for the plain look
  apply(id) {
    const g = this.game, c = g.composer;
    if (!LOOKS.some((l) => l.id === id)) id = LOOKS[0].id;
    this.id = id;
    c.passes = [this.first, g.bloom, this.passes[id] || g.outputPass];
    document.documentElement.dataset.look = id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', LOOKS.find((l) => l.id === id).theme);
    if (g.w) g.resize(g.w, g.h);
  }
  resize(w, h, dpr) {
    for (const p of Object.values(this.passes)) {
      const u = p.material.uniforms;
      u.res.value.set(w * dpr, h * dpr); u.dpr.value = dpr; u.aspect.value = w / h;
    }
  }
  // does this look need the composer even with bloom off?
  get needsComposer() { return this.id !== 'classic'; }
  frame(scene, camera, t) {
    const f = this.first; f.scene = scene; f.camera = camera;
    const p = this.passes[this.id]; if (!p) return;
    // the scene is drawn into the composer's current read buffer, whose depth the outlines use
    const u = p.material.uniforms, depth = this.game.composer.readBuffer.depthTexture;
    u.exposure.value = this.game.renderer.toneMappingExposure;
    u.time.value = t; u.tDepth.value = depth; u.hasDepth.value = depth ? 1 : 0; u.cNear.value = camera.near; u.cFar.value = camera.far;
  }
}
