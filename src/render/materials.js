// Shared materials and procedural shader extensions.
import * as THREE from 'three';

export const GLSL_NOISE = /* glsl */ `
float ib_hash(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float ib_vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(ib_hash(i+vec3(0,0,0)), ib_hash(i+vec3(1,0,0)),f.x),
                 mix(ib_hash(i+vec3(0,1,0)), ib_hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(ib_hash(i+vec3(0,0,1)), ib_hash(i+vec3(1,0,1)),f.x),
                 mix(ib_hash(i+vec3(0,1,1)), ib_hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float ib_fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*ib_vnoise(p); p*=2.03; a*=.5;} return s; }
// Voronoi edge distance (F2-F1), used for crack networks.
float ib_voronoiEdge(vec3 p){
  vec3 b = floor(p); vec3 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for(int k=-1;k<=1;k++) for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec3 g = vec3(float(i),float(j),float(k));
    vec3 o = vec3(ib_hash(b+g), ib_hash(b+g+19.1), ib_hash(b+g+47.7));
    vec3 r = g + o - f; float d = dot(r,r);
    if(d < d1){ d2 = d1; d1 = d; } else if(d < d2){ d2 = d; }
  }
  return sqrt(d2) - sqrt(d1);
}
`;

export const shared = {
  time: { value: 0 },
  detail: { value: null },
};

// Tileable 3-channel height texture: R fine grain, G crack network, B soft large-scale undulation.
export function makeDetailTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const vnoise = (x, y, period, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const P = (a, b) => rnd(((a % period) + period) % period, ((b % period) + period) % period, s);
    return (P(xi, yi) * (1 - u) + P(xi + 1, yi) * u) * (1 - v) + (P(xi, yi + 1) * (1 - u) + P(xi + 1, yi + 1) * u) * v;
  };
  const fbm = (x, y, base, oct, s) => { let a = 0.5, t = 0, f = 1; for (let i = 0; i < oct; i++) { t += a * vnoise(x * f * base, y * f * base, base * f, s + i); a *= 0.5; f *= 2; } return t; };
  // voronoi cracks
  const N = 14, pts = [];
  for (let i = 0; i < N * N; i++) pts.push([((i % N) + rnd(i, 1, 9)) / N, (Math.floor(i / N) + rnd(i, 2, 9)) / N]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let d1 = 9, d2 = 9;
    const cx = Math.floor(u * N), cy = Math.floor(v * N);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = ((cx + i) % N + N) % N, gy = ((cy + j) % N + N) % N;
      const p = pts[gx + gy * N];
      let dx = p[0] + (cx + i - gx) / N - u, dy = p[1] + (cy + j - gy) / N - v;
      const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const edge = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * N * 2.2);
    const o = (x + y * size) * 4;
    img.data[o] = fbm(u, v, 16, 4, 1) * 255;
    img.data[o + 1] = edge * 255;
    img.data[o + 2] = fbm(u, v, 4, 3, 5) * 255;
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  shared.detail.value = t;
  return t;
}

// GLSL: triplanar sample + screen-space bump (perturbNormalArb) usable after normal_fragment_maps.
export const GLSL_DETAIL = /* glsl */ `
uniform sampler2D uDetail;
vec3 ib_tri(vec3 p, vec3 n, float sc){
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-4);
  return texture2D(uDetail, p.zy * sc).rgb * w.x + texture2D(uDetail, p.xz * sc).rgb * w.y + texture2D(uDetail, p.xy * sc).rgb * w.z;
}
vec3 ib_bump(vec3 nrm, float h, float scale){
  vec3 pos = -vViewPosition;
  vec3 dpdx = dFdx(pos), dpdy = dFdy(pos);
  float dhx = dFdx(h), dhy = dFdy(h);
  vec3 r1 = cross(dpdy, nrm), r2 = cross(nrm, dpdx);
  float det = dot(dpdx, r1);
  vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
  return normalize(abs(det) * nrm - grad * scale);
}
`;

// Procedural surface detail for building materials (planks, corrugated metal, concrete, brick).
export function applySurface(material, kind) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = shared.detail;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n' + GLSL_DETAIL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 dt = ib_tri(vWP, vWN, ${kind === 'brick' ? '0.5' : '0.35'});
        float pat = 1.0;
        ${kind === 'wood' ? 'float plank = abs(fract(vWP.y * 3.2 + floor(vWP.x*0.7)*0.37) - 0.5); pat = mix(0.78, 1.0, smoothstep(0.02, 0.08, plank)) * (0.85 + 0.3 * dt.r);' : ''}
        ${kind === 'metal' ? 'float rib = sin((abs(vWN.x) > 0.5 ? vWP.z : vWP.x) * 18.0) * 0.5 + 0.5; pat = 0.86 + 0.18 * rib; pat *= 0.9 + 0.2 * dt.b; pat *= mix(0.75, 1.0, smoothstep(0.3, 0.7, dt.g));' : ''}
        ${kind === 'concrete' ? 'pat = 0.82 + 0.3 * dt.r; pat *= mix(0.85, 1.0, smoothstep(0.05, 0.25, dt.g));' : ''}
        ${kind === 'brick' ? 'vec2 bp = vec2((abs(vWN.x) > 0.5 ? vWP.z : vWP.x) * 3.0, vWP.y * 6.0); bp.x += step(1.0, mod(bp.y, 2.0)) * 0.5; vec2 bf = fract(bp); float mortar = step(0.06, bf.x) * step(0.1, bf.y); pat = mix(1.4, 0.9 + 0.25 * dt.r, mortar);' : ''}
        ${kind === 'paint' ? 'pat = 0.9 + 0.15 * dt.b; pat *= mix(0.8, 1.0, smoothstep(0.1, 0.4, dt.g));' : ''}
        diffuseColor.rgb *= pat;
        // snow dust settles on upward faces
        float snowUp = smoothstep(0.55, 0.95, vWN.y) * (0.55 + 0.45 * smoothstep(0.3, 0.7, dt.r));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 1.0), snowUp * 0.7);
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = ib_bump(normal, dt.r * 0.6 + dt.g * 0.4, ${kind === 'metal' ? '0.006' : kind === 'brick' ? '0.012' : '0.009'});
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.8 + 0.4 * dt.r), 0.05, 1.0);
      `);
  };
  material.customProgramCacheKey = () => 'surf-' + kind;
  material.needsUpdate = true;
  return material;
}

// Cinematic grade: split toning (cool shadows, warm highlights), contrast, saturation, vignette, grain.
export const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: shared.time, uStrength: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uStrength; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.92, 0.98, 1.08), highTint = vec3(1.06, 1.0, 0.94);
      col *= mix(shadowTint, highTint, smoothstep(0.15, 0.75, l));
      col = (col - 0.5) * 1.07 + 0.5;
      col = mix(vec3(l), col, 1.1);
      vec2 d = vUv - 0.5;
      col *= 1.0 - dot(d, d) * 0.55;
      float n = fract(sin(dot(vUv * (uTime + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * 0.018;
      gl_FragColor = vec4(mix(c.rgb, clamp(col, 0.0, 1.0), uStrength), c.a);
    }`,
};

// ---------------------------------------------------------------- Terrain
export function createTerrainMaterial(envMap) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.0,
    envMap,
    envMapIntensity: 0.9,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.time;
    sh.uniforms.uDetail = shared.detail;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aMat;\nvarying vec4 vMat;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvMat = aMat;\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;\nvWNrm = normalize(objectNormal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec4 vMat;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\n${GLSL_NOISE}\n${GLSL_DETAIL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float iceW = vMat.x, snowW = vMat.y, glowW = vMat.z, aoW = vMat.w;
        vec3 dFine = ib_tri(vWPos, vWNrm, 0.42);
        vec3 dWide = ib_tri(vWPos, vWNrm, 0.09);
        float rockW = clamp(1.0 - iceW - snowW, 0.0, 1.0);
        float nA = ib_fbm(vWPos*0.45);
        float nB = ib_vnoise(vWPos*3.1);
        // snow: soft drifts and blue shadows in crevices
        vec3 snowC = mix(vec3(0.86,0.91,1.0), vec3(1.0), smoothstep(0.25,0.75,nA));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*snowC, snowW);
        // ice: layered strata + dark fracture veins + trapped bubbles
        float strata = sin(vWPos.y*2.3 + nA*5.0)*0.5+0.5;
        float vein = 1.0 - smoothstep(0.0, 0.045, abs(ib_vnoise(vWPos*vec3(0.55,0.9,0.55)) - 0.5));
        vec3 iceC = diffuseColor.rgb * (0.7 + 0.45*strata) * (0.85 + 0.3*nB);
        iceC = mix(iceC, iceC*0.45 + vec3(0.02,0.08,0.16), vein*0.55);
        float bub = step(0.93, ib_hash(floor(vWPos*9.0)));
        iceC += bub * vec3(0.25,0.35,0.4) * 0.35;
        // micro-fractures and frosted patches from the detail texture
        iceC = mix(iceC * 0.62, iceC, smoothstep(0.0, 0.18, dWide.g));
        iceC = mix(iceC, iceC + vec3(0.1, 0.14, 0.16), smoothstep(0.55, 0.8, dFine.b) * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, iceC, iceW*(1.0-snowW));
        diffuseColor.rgb *= mix(1.0, 0.75 + 0.45 * dFine.r, rockW);
        diffuseColor.rgb *= mix(1.0, 0.93 + 0.1 * dFine.r, snowW);
        diffuseColor.rgb *= aoW * mix(1.0, aoW, iceW);
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.92, 0.16, iceW), 0.8, snowW) + nB*0.1 + (dWide.g < 0.12 ? 0.25 : 0.0) * iceW;
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float hgt = snowW * (dFine.r * 0.7 + dWide.b * 0.6) + iceW * (1.0 - snowW) * (dWide.g * 0.8 + dFine.r * 0.25) + rockW * (dFine.r * 1.2 + dWide.g * 0.6);
        normal = ib_bump(normal, hgt, 0.012 + rockW * 0.02);
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 vdir = normalize(vViewPosition);
        float fres = pow(1.0 - clamp(dot(normal, vdir), 0.0, 1.0), 3.0);
        // fake subsurface scattering for ice
        totalEmissiveRadiance += vec3(0.03,0.11,0.24) * iceW * (1.0-snowW) * (0.15 + 0.85*fres) * aoW * aoW;
        // glowing crystal / mineral veins
        float pulse = 0.75 + 0.25*sin(uTime*1.7 + vWPos.x*0.7 + vWPos.z*0.5);
        vec3 gcol = normalize(vColor.rgb + 0.001) * 1.25;
        totalEmissiveRadiance += gcol * glowW * (0.35 + 0.65*smoothstep(0.35,0.8,nB)) * pulse * 0.9;
        // snow sparkle
        vec3 cell = floor(vWPos*26.0);
        float sp = step(0.9965, ib_hash(cell + floor(vdir*6.0)));
        totalEmissiveRadiance += vec3(1.0,0.98,0.95) * sp * snowW * 1.1;
      `);
  };
  m.customProgramCacheKey = () => 'terrain-v4';
  return m;
}

// ---------------------------------------------------------------- Damageable props
// Instanced materials with an aDamage attribute that drives a crack network.
export function createPropMaterial(opts) {
  const m = new THREE.MeshStandardMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.2,
    metalness: opts.metalness ?? 0,
    flatShading: opts.flat ?? true,
    transparent: !!opts.opacity && opts.opacity < 1,
    opacity: opts.opacity ?? 1,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    envMap: opts.envMap,
    envMapIntensity: opts.envMapIntensity ?? 1,
  });
  const inner = opts.inner || [0.08, 0.25, 0.45];
  const veins = opts.veins || [0, 0, 0];
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aDamage;\nvarying float vDamage;\nvarying vec3 vOPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvDamage = aDamage;\nvOPos = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying float vDamage;\nvarying vec3 vOPos;\n${GLSL_NOISE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 vdir2 = normalize(vViewPosition);
        float fres2 = pow(1.0 - clamp(dot(normal, vdir2), 0.0, 1.0), 2.5);
        totalEmissiveRadiance += vec3(${inner.join(',')}) * (0.3 + 0.9*fres2);
        float vn = ib_fbm(vOPos*2.2);
        totalEmissiveRadiance += vec3(${veins.join(',')}) * smoothstep(0.55,0.75,vn) * (0.8+0.2*sin(uTime*2.0));
        if (vDamage > 0.001) {
          float e = ib_voronoiEdge(vOPos*2.6);
          float e2 = ib_voronoiEdge(vOPos*5.3+3.1);
          float crack = (1.0 - smoothstep(0.0, 0.06 + 0.06*vDamage, e)) * smoothstep(0.0, 0.35, vDamage);
          crack = max(crack, (1.0 - smoothstep(0.0, 0.05, e2)) * smoothstep(0.35, 0.8, vDamage));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92,0.97,1.0), crack*0.85);
          totalEmissiveRadiance += vec3(0.5,0.8,1.0) * crack * 0.35;
        }
      `);
  };
  m.customProgramCacheKey = () => 'prop-' + JSON.stringify(inner) + JSON.stringify(veins) + (opts.opacity ?? 1);
  return m;
}

// ---------------------------------------------------------------- Canvas textures
export function makeGlowTexture(size = 128, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Crack decal texture: branching fractures from the centre, drawn in 3 cumulative stages.
export function makeCrackTextures() {
  const stages = [];
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const branch = (x, y, a, len, w, depth) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    let cx = x, cy = y;
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      a += (rnd() - 0.5) * 0.7;
      cx += Math.cos(a) * len / steps;
      cy += Math.sin(a) * len / steps;
      g.lineTo(cx, cy);
    }
    g.stroke();
    if (depth > 0) {
      const nb = 1 + Math.floor(rnd() * 2);
      for (let i = 0; i < nb; i++) branch(cx, cy, a + (rnd() - 0.5) * 1.6, len * 0.6, w * 0.65, depth - 1);
    }
  };
  g.clearRect(0, 0, size, size);
  g.strokeStyle = 'rgba(235,248,255,0.95)';
  g.lineCap = 'round';
  g.shadowColor = 'rgba(20,60,110,0.9)';
  g.shadowBlur = 3;
  const counts = [5, 9, 14];
  let drawn = 0;
  for (let s = 0; s < 3; s++) {
    for (; drawn < counts[s]; drawn++) {
      const a = (drawn * 2.39996) + rnd() * 0.5; // golden-angle spread keeps branches radial
      branch(size / 2, size / 2, a, 34 + s * 20 + rnd() * 22, 3.2 - s * 0.6, 1 + s);
    }
    // impact frost in the centre
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, 18 + s * 10);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    // snapshot
    const snap = document.createElement('canvas');
    snap.width = snap.height = size;
    snap.getContext('2d').drawImage(c, 0, 0);
    const tex = new THREE.CanvasTexture(snap);
    tex.colorSpace = THREE.SRGBColorSpace;
    stages.push(tex);
  }
  return stages;
}
