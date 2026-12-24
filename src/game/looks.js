// Visual styles. Each look is a short post-processing chain on top of the same 3D scenes, plus a matching
// skin for the interface (see [data-look] in style.css). All of them are shaders written here: no assets.
//  - ukiyo:   a Japanese woodblock print: flat tones pulled to a printer's inks, brushy sumi outlines,
//             the indigo "bokashi" fade at the top and washi paper (the default)
//  - anime:   crisp two-tone cel shading, vivid colour, outlines in a darker shade of the colour
//  - film:    warm grade, teal shadows, a touch of lens fringing, vignette and grain
//  - paper:   watercolour on rough paper: wobbly washes, pigment pooling at the edges, paper grain
//  - classic: the original soft, bright look
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const LOOKS = [
  { id: 'ukiyo', name: 'Ukiyo-e', desc: 'Grabado japonés: tinta, papel washi y cielo índigo', theme: '#22303F' },
  { id: 'anime', name: 'Anime', desc: 'Colores vivos y sombras limpias', theme: '#24305E' },
  { id: 'film', name: 'Atardecer', desc: 'Luz cálida de película y grano', theme: '#3B2A22' },
  { id: 'paper', name: 'Acuarela', desc: 'Pintado a mano sobre papel', theme: '#44546F' },
  { id: 'classic', name: 'Clásico', desc: 'El estilo original, suave y luminoso', theme: '#1E3B34' },
];

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const COMMON = `
uniform sampler2D tDiffuse; uniform vec2 res; uniform float dpr; uniform float time; varying vec2 vUv;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; } return v; }
// Sobel edge strength of the picture around uv, d pixels apart
float edge(vec2 uv, vec2 d) {
  float tl = lum(texture2D(tDiffuse, uv + d * vec2(-1, 1)).rgb), t = lum(texture2D(tDiffuse, uv + d * vec2(0, 1)).rgb), tr = lum(texture2D(tDiffuse, uv + d * vec2(1, 1)).rgb);
  float l = lum(texture2D(tDiffuse, uv + d * vec2(-1, 0)).rgb), r = lum(texture2D(tDiffuse, uv + d * vec2(1, 0)).rgb);
  float bl = lum(texture2D(tDiffuse, uv + d * vec2(-1, -1)).rgb), b = lum(texture2D(tDiffuse, uv + d * vec2(0, -1)).rgb), br = lum(texture2D(tDiffuse, uv + d * vec2(1, -1)).rgb);
  float gx = tr + 2.0 * r + br - tl - 2.0 * l - bl, gy = tl + 2.0 * t + tr - bl - 2.0 * b - br;
  return length(vec2(gx, gy));
}`;

const SHADERS = {
  ukiyo: `${COMMON}
uniform float aspect;
// a woodblock printer's inks
vec3 inkOf(vec3 c) {
  vec3 P[10] = vec3[10](vec3(0.18, 0.29, 0.48), vec3(0.78, 0.25, 0.17), vec3(0.85, 0.64, 0.25), vec3(0.55, 0.64, 0.49), vec3(0.95, 0.9, 0.81),
                      vec3(0.16, 0.15, 0.13), vec3(0.93, 0.7, 0.68), vec3(0.31, 0.55, 0.53), vec3(0.54, 0.35, 0.23), vec3(0.76, 0.52, 0.32));
  vec3 best = P[0]; float bd = 1e9;
  for (int i = 0; i < 10; i++) { vec3 d = (c - P[i]) * vec3(0.9, 1.2, 0.8); float k = dot(d, d); if (k < bd) { bd = k; best = P[i]; } }
  return best;
}
void main() {
  vec2 px = 1.0 / res, sp = gl_FragCoord.xy / dpr;
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = lum(c);
  // three flat tones per colour, like separate blocks of the print
  float x = l * 3.0, q = (floor(x) + smoothstep(0.42, 0.58, fract(x))) / 3.0;
  c *= (q * 0.88 + 0.14) / max(l, 0.04);
  c = mix(vec3(lum(c)), c, 0.92);
  c = mix(c, inkOf(c), 0.34);
  c *= vec3(0.97, 0.96, 0.99);
  // bokashi: the indigo fade printed across the top of the sheet
  c = mix(c, c * 0.45 + vec3(0.18, 0.29, 0.48) * 0.55, smoothstep(0.7, 1.0, vUv.y) * 0.45);
  // sumi ink outlines whose width wavers like a brush
  // (a wide, high threshold so only shapes get a line, not the texture of cobbles or wood)
  float e = edge(vUv, px * max(1.0, dpr) * (1.1 + 0.6 * vnoise(sp / 6.0)));
  c = mix(c, vec3(0.13, 0.11, 0.1), smoothstep(0.3, 0.55, e) * 0.85);
  // washi paper: fibres and grain, warm and slightly faded
  float fib = fbm(sp * 0.5) * 0.6 + fbm(sp * vec2(0.05, 0.9)) * 0.4;
  c *= mix(0.94, 1.03, fib);
  c = mix(c, vec3(0.95, 0.91, 0.82), smoothstep(0.84, 1.0, l) * 0.5);
  c = mix(c, c * vec3(1.03, 0.99, 0.9), 0.6);
  float v = length((vUv - 0.5) * vec2(aspect, 1.0));
  c = mix(c, c * vec3(0.84, 0.78, 0.7), smoothstep(0.55, 1.1, v));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
  anime: `${COMMON}
void main() {
  vec2 px = 1.0 / res;
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = lum(c);
  // crisp two-tone cel shading with a small highlight band
  float lit = smoothstep(0.28, 0.33, l), hi = smoothstep(0.8, 0.85, l);
  vec3 hue = c / max(l, 0.04);
  c = mix(c, hue * (mix(0.5, 0.8, lit) + hi * 0.12), 0.65);
  c += vec3(-0.02, 0.0, 0.05) * (1.0 - lit);   // cool shadows
  c = mix(vec3(lum(c)), c, 1.12);
  // outlines in a darker shade of the colour underneath
  float e = edge(vUv, px * max(1.0, dpr * 0.8));
  c = mix(c, c * 0.32, smoothstep(0.16, 0.38, e));
  c = pow(max(c, 0.0), vec3(0.9));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
  film: `${COMMON}
uniform float aspect;
void main() {
  vec2 q = vUv - 0.5, dir = q * 0.006;
  vec3 c = vec3(texture2D(tDiffuse, vUv + dir).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - dir).b);
  float l = lum(c);
  c = mix(c, c * vec3(1.1, 1.0, 0.84), smoothstep(0.25, 1.0, l));      // warm highlights
  c += vec3(-0.015, 0.012, 0.035) * (1.0 - smoothstep(0.0, 0.5, l));  // teal shadows
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.4);                           // gentle S-curve
  float v = length(q * vec2(aspect, 1.0));
  c *= mix(1.0, 0.58, smoothstep(0.35, 0.95, v));                     // vignette
  c += (hash(floor(gl_FragCoord.xy / max(1.0, dpr)) + fract(time * 13.7) * 91.0) - 0.5) * 0.05; // grain
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
  paper: `${COMMON}
void main() {
  vec2 px = 1.0 / res, sp = gl_FragCoord.xy / dpr;
  // the wash wobbles a little, like water spreading the paint
  vec2 w = vec2(vnoise(sp / 38.0), vnoise(sp / 38.0 + 17.3)) - 0.5;
  vec2 uv = vUv + w * px * 5.0 * dpr;
  vec2 b = px * 1.6 * dpr;
  vec3 c = (texture2D(tDiffuse, uv).rgb * 2.0 + texture2D(tDiffuse, uv + vec2(b.x, 0)).rgb + texture2D(tDiffuse, uv - vec2(b.x, 0)).rgb
          + texture2D(tDiffuse, uv + vec2(0, b.y)).rgb + texture2D(tDiffuse, uv - vec2(0, b.y)).rgb) / 6.0;
  float l = lum(c);
  // softer, lighter colours, with a few gentle tone steps
  c = mix(vec3(l), c, 0.88);
  float x = l * 5.0, q = (floor(x) + smoothstep(0.2, 0.8, fract(x))) / 5.0;
  c *= mix(1.0, (q + 0.05) / max(l, 0.04), 0.5);
  c = 1.0 - (1.0 - c) * 0.86;
  // pigment pools along the edges of each wash
  float e = edge(uv, px * 1.3 * dpr);
  c = mix(c, c * vec3(0.55, 0.52, 0.6), smoothstep(0.08, 0.4, e) * 0.75);
  // rough paper: grain and fibres, and the brightest parts turn to bare paper
  float paper = fbm(sp * 0.45) * 0.7 + fbm(sp * vec2(0.08, 1.2)) * 0.3;
  c *= mix(0.9, 1.05, paper);
  c = mix(c, vec3(0.985, 0.965, 0.92), smoothstep(0.86, 1.0, l) * 0.7);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
};

export class Looks {
  constructor(game) {
    this.game = game; this.id = 'classic';
    this.passes = {};
    for (const [id, frag] of Object.entries(SHADERS)) {
      this.passes[id] = new ShaderPass(new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1, 1) }, dpr: { value: 1 }, time: { value: 0 }, aspect: { value: 1 } },
        vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false,
      }));
    }
  }
  get first() { return this.game.renderPass; }
  // rebuild the chain: [scene] → bloom → output → [style]
  apply(id) {
    const g = this.game, c = g.composer;
    if (!LOOKS.some((l) => l.id === id)) id = LOOKS[0].id;
    this.id = id;
    c.passes = [this.first, g.bloom, g.outputPass];
    if (this.passes[id]) c.passes.push(this.passes[id]);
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
    const p = this.passes[this.id]; if (p) p.material.uniforms.time.value = t;
  }
}
