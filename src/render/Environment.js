// Sky dome with sunset + aurora, lighting, fog, distant mountains, snowfall and pine forests.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Noise, smoothstep } from '../core/noise.js';
import { GLSL_NOISE, shared } from './materials.js';

export const SUN_DIR = new THREE.Vector3(-0.55, 0.62, -0.56).normalize();
export const FOG_COLOR = new THREE.Color(0xb3c9e6);

const skyVert = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0);
  gl_Position = p.xyww;
}`;

const skyFrag = /* glsl */ `
uniform vec3 uSun; uniform float uTime; uniform vec3 uFog; uniform float uAurora;
varying vec3 vDir;
${GLSL_NOISE}
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  float sd = max(dot(d, uSun), 0.0);
  vec3 zenith = vec3(0.22,0.42,0.78);
  vec3 mid = vec3(0.55,0.72,0.95);
  vec3 horizon = uFog;
  vec3 warm = vec3(1.0,0.72,0.58);
  vec3 col = mix(horizon, mid, smoothstep(0.0,0.25,h));
  col = mix(col, zenith, smoothstep(0.2,0.85,h));
  // warm glow around the low sun
  float glow = pow(sd, 6.0);
  col = mix(col, warm, glow * (1.0 - smoothstep(0.0,0.5,h)) * 0.85);
  col += vec3(1.0,0.86,0.7) * pow(sd, 350.0) * 6.0;
  col += vec3(1.0,0.8,0.6) * pow(sd, 40.0) * 0.5;
  // stars in the darker half
  float dark = (1.0 - glow) * smoothstep(0.15,0.6,h);
  vec3 sp = floor(d*380.0);
  float st = step(0.9975, ib_hash(sp));
  col += vec3(0.85,0.9,1.0) * st * dark * (0.6+0.4*sin(uTime*3.0+ib_hash(sp)*30.0));
  // aurora curtains, opposite to the sun
  float away = smoothstep(0.2, -0.6, dot(normalize(vec2(d.x,d.z)), normalize(vec2(uSun.x,uSun.z))));
  if (h > 0.05 && away > 0.0) {
    float az = atan(d.z, d.x);
    float band = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float wave = sin(az*3.0 + fi*1.7 + uTime*0.05) * 0.06 + ib_fbm(vec3(az*2.0+fi, uTime*0.03, fi))*0.12;
      float center = 0.32 + fi*0.09 + wave;
      float dist = h - center;
      float curtain = smoothstep(0.16, 0.0, abs(dist + 0.05)) * smoothstep(-0.12, 0.02, dist);
      float rays = 0.55 + 0.45*ib_vnoise(vec3(az*38.0 + uTime*0.25, fi*7.0, uTime*0.08));
      band += curtain * rays * (0.6 - fi*0.12);
    }
    vec3 aur = mix(vec3(0.15,1.0,0.65), vec3(0.45,0.4,1.0), smoothstep(0.3,0.6,h));
    col += aur * band * away * 0.55 * uAurora;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Environment {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.objects = [];
    scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0085);
    scene.background = FOG_COLOR.clone();

    this.skyUniforms = {
      uSun: { value: SUN_DIR.clone() },
      uTime: shared.time,
      uFog: { value: FOG_COLOR.clone() },
      uAurora: { value: 1 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms, vertexShader: skyVert, fragmentShader: skyFrag,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    // Lights: warm low sun vs cold sky fill.
    this.hemi = new THREE.HemisphereLight(0xc4dcff, 0x6a7d9c, 0.75);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0dc, 1.9);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    const sc = this.sun.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 220;
    scene.add(this.sun);
    scene.add(this.sun.target);
    this.fill = new THREE.DirectionalLight(0x7aa6ff, 0.5);
    this.fill.position.set(0.5, 0.6, 0.8);
    scene.add(this.fill);
  }

  // Bake an environment map from the sky for ice reflections.
  bakeEnvMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const s = new THREE.Scene();
    const sky = this.sky.clone();
    sky.material = this.sky.material.clone();
    sky.material.uniforms = { ...this.skyUniforms, uTime: { value: 10 } };
    s.add(sky);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({ color: 0x7d90ad }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -40;
    s.add(ground);
    const rt = pmrem.fromScene(s, 0.02, 1, 900);
    pmrem.dispose();
    this.envMap = rt.texture;
    return this.envMap;
  }

  setShadowSize(size) {
    if (!size) { this.sun.castShadow = false; return; }
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(size, size);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }

  // Shadow frustum and sky follow the camera.
  update(camPos, focus) {
    this.sky.position.copy(camPos);
    const center = focus || camPos;
    const sp = SUN_DIR.clone().multiplyScalar(120).add(center);
    const texel = 52 / (this.sun.shadow.mapSize.x || 1024);
    sp.x = Math.round(sp.x / texel) * texel;
    sp.z = Math.round(sp.z / texel) * texel;
    this.sun.position.copy(sp);
    this.sun.target.position.set(Math.round(center.x / texel) * texel, center.y, Math.round(center.z / texel) * texel);
    if (this.snow) {
      this.snow.position.copy(camPos);
      this.snow.material.uniforms.uCam.value.copy(camPos);
    }
  }

  // Huge mountain ring outside the playable region.
  buildMountains(cx, cz, seed = 9) {
    const n = new Noise(seed);
    const segA = 160, segR = 26;
    const r0 = 95, r1 = 520;
    const pos = [], col = [], idx = [];
    for (let j = 0; j <= segR; j++) {
      const t = j / segR;
      const r = r0 + (r1 - r0) * Math.pow(t, 1.4);
      for (let i = 0; i <= segA; i++) {
        const a = (i / segA) * Math.PI * 2;
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        const ridge = n.ridge2(x / 120, z / 120, 5);
        const big = n.fbm2(x / 300, z / 300, 3) * 0.5 + 0.5;
        let h = Math.pow(ridge, 2.2) * (70 + 120 * big) * smoothstep(0, 0.18, t) + 30;
        h *= 1 - smoothstep(0.85, 1, t) * 0.6;
        h += smoothstep(0.0, 0.1, t) * 25;
        pos.push(x, h, z);
        col.push(0, 0, 0);
      }
    }
    const row = segA + 1;
    for (let j = 0; j < segR; j++) for (let i = 0; i < segA; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nr = g.attributes.normal.array;
    const cl = new Float32Array(col.length);
    for (let i = 0; i < pos.length / 3; i++) {
      const ny = nr[i * 3 + 1];
      const hy = pos[i * 3 + 1];
      const snow = smoothstep(0.62, 0.8, ny) * smoothstep(40, 70, hy) + smoothstep(0.85, 0.95, ny);
      const rock = [0.24, 0.29, 0.38], ice = [0.48, 0.62, 0.8], sn = [0.92, 0.95, 1.0];
      const k = Math.min(1, snow);
      const iceK = smoothstep(0.35, 0.6, ny) * (1 - k);
      for (let c = 0; c < 3; c++) cl[i * 3 + c] = rock[c] * (1 - k - iceK) + ice[c] * iceK + sn[c] * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = false;
    this.scene.add(mesh);
    this.mountains = mesh;
  }

  buildSnowfall(count) {
    if (this.snow) { this.scene.remove(this.snow); this.snow.geometry.dispose(); }
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) p[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: shared.time, uCam: { value: new THREE.Vector3() }, uSize: { value: window.devicePixelRatio * 2.2 } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform vec3 uCam; uniform float uSize;
        varying float vA;
        void main(){
          vec3 box = vec3(36.0, 22.0, 36.0);
          vec3 p = position * box;
          p.y -= uTime * (1.0 + position.x*0.8);
          p.x += sin(uTime*0.6 + position.z*20.0) * 1.2 + uTime*0.6;
          p.z += cos(uTime*0.5 + position.x*20.0) * 1.2;
          vec3 world = mod(p - uCam + box*0.5, box) - box*0.5;
          vec4 mv = modelViewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          vA = smoothstep(30.0, 6.0, d) * smoothstep(0.2, 1.5, d);
          gl_PointSize = uSize * (6.0 / max(d, 0.5)) + 1.0;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.1, length(c)) * vA * 0.85;
          gl_FragColor = vec4(0.95,0.97,1.0,a);
        }`,
    });
    this.snow = new THREE.Points(g, m);
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  buildTrees(trees) {
    const parts = [];
    const colorize = (geo, c) => {
      const n = geo.attributes.position.count;
      const arr = new Float32Array(n * 3);
      const pa = geo.attributes.position.array;
      for (let i = 0; i < n; i++) {
        const y = pa[i * 3 + 1];
        const snowy = c.snowAbove !== undefined && y > c.snowAbove ? 1 : 0;
        const col = snowy ? [0.9, 0.94, 1.0] : c.rgb;
        arr.set(col, i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return geo;
    };
    const trunk = new THREE.CylinderGeometry(0.12, 0.2, 1.6, 6);
    trunk.translate(0, 0.8, 0);
    parts.push(colorize(trunk, { rgb: [0.26, 0.17, 0.12] }));
    const layers = [[1.6, 1.4, 1.0], [1.25, 1.2, 1.9], [0.9, 1.0, 2.7], [0.55, 0.9, 3.4]];
    for (const [r, h, y] of layers) {
      const cone = new THREE.ConeGeometry(r, h, 7, 1);
      cone.translate(0, y + h / 2, 0);
      // snow sits on the upper part of each layer
      parts.push(colorize(cone, { rgb: [0.1, 0.2, 0.2], snowAbove: y + h * 0.42 }));
    }
    const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    const inst = new THREE.InstancedMesh(geo, mat, trees.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    trees.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot);
      s.set(t.s, t.s * (0.9 + (i % 5) * 0.08), t.s);
      p.set(t.x, t.y, t.z);
      m4.compose(p, q, s);
      inst.setMatrixAt(i, m4);
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    this.scene.add(inst);
    this.trees = inst;
    // Outer forest ring on the far slopes (decor only, no collision).
    const outer = [];
    const n = new Noise(77);
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * Math.PI * 2, r = 110 + Math.random() * 90;
      const x = 80 + Math.cos(a) * r, z = 80 + Math.sin(a) * r;
      if (n.noise2(x / 40, z / 40) < -0.1) continue;
      outer.push({ x, z, s: 1.2 + Math.random() * 1.4, rot: Math.random() * 6 });
    }
    this.outerTreeData = outer;
    return inst;
  }

  // Place the outer forest using the mountain mesh height (raycast once at build time).
  placeOuterForest() {
    if (!this.mountains || !this.outerTreeData) return;
    const ray = new THREE.Raycaster();
    const list = [];
    for (const t of this.outerTreeData) {
      ray.set(new THREE.Vector3(t.x, 400, t.z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(this.mountains)[0];
      if (!hit || hit.face.normal.y < 0.75 || hit.point.y > 90) continue;
      list.push({ ...t, y: hit.point.y - 0.4 });
    }
    const inst = new THREE.InstancedMesh(this.trees.geometry, this.trees.material, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    list.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot);
      s.setScalar(t.s); p.set(t.x, t.y, t.z);
      m4.compose(p, q, s); inst.setMatrixAt(i, m4);
    });
    this.scene.add(inst);
    this.outerForest = inst;
  }

  // Per-region atmosphere: fog, light levels, sky visibility.
  setMood(mood, offset = { x: 0, z: 0 }) {
    const fog = new THREE.Color(mood.fog);
    this.scene.fog.color.copy(fog);
    this.scene.fog.density = mood.density;
    this.scene.background = fog.clone();
    this.skyUniforms.uFog.value.copy(fog);
    this.skyUniforms.uAurora.value = mood.violet ? 1.6 : 1;
    this.sky.visible = mood.sky;
    this.hemi.intensity = mood.hemi;
    this.hemi.color.set(mood.violet ? 0xb49cff : 0x9cc0ff);
    this.sun.intensity = mood.sun;
    this.fill.intensity = mood.cave ? 0.15 : 0.5;
    if (this.mountains) { this.mountains.visible = !mood.cave; this.mountains.position.set(offset.x, 0, offset.z); }
    if (this.snow) this.snow.visible = !mood.cave;
    this.mood = mood;
  }
}
