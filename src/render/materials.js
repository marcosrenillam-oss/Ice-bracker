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
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aMat;\nvarying vec4 vMat;\nvarying vec3 vWPos;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvMat = aMat;\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec4 vMat;\nvarying vec3 vWPos;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float iceW = vMat.x, snowW = vMat.y, glowW = vMat.z, aoW = vMat.w;
        float nA = ib_fbm(vWPos*0.45);
        float nB = ib_vnoise(vWPos*3.1);
        // snow: soft drifts and blue shadows in crevices
        vec3 snowC = mix(vec3(0.72,0.8,0.95), vec3(0.97,0.98,1.0), smoothstep(0.25,0.75,nA));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*snowC, snowW);
        // ice: layered strata + dark fracture veins + trapped bubbles
        float strata = sin(vWPos.y*2.3 + nA*5.0)*0.5+0.5;
        float vein = 1.0 - smoothstep(0.0, 0.045, abs(ib_vnoise(vWPos*vec3(0.55,0.9,0.55)) - 0.5));
        vec3 iceC = diffuseColor.rgb * (0.7 + 0.45*strata) * (0.85 + 0.3*nB);
        iceC = mix(iceC, iceC*0.45 + vec3(0.02,0.08,0.16), vein*0.55);
        float bub = step(0.93, ib_hash(floor(vWPos*9.0)));
        iceC += bub * vec3(0.25,0.35,0.4) * 0.35;
        diffuseColor.rgb = mix(diffuseColor.rgb, iceC, iceW*(1.0-snowW));
        diffuseColor.rgb *= aoW * mix(1.0, aoW, iceW);
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.92, 0.16, iceW), 0.8, snowW) + nB*0.1;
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
  m.customProgramCacheKey = () => 'terrain-v3';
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
