// WebGL renderer, cameras, quality tiers and (optional) bloom post-processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GradeShader } from './materials.js';

export const QUALITY = {
  low: { pixelRatio: 1.0, shadows: false, shadowSize: 0, bloom: false, draw: 95, snow: 900 },
  medium: { pixelRatio: 1.5, shadows: true, shadowSize: 1024, bloom: false, grade: true, draw: 110, snow: 1600 },
  high: { pixelRatio: 2.0, shadows: true, shadowSize: 2048, bloom: true, grade: true, draw: 160, snow: 2600 },
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 900);
    this.camera.rotation.order = 'YXZ';
    // First-person hands & tool live in their own scene so they never clip into ice.
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(58, 16 / 9, 0.01, 10);

    this.quality = 'medium';
    this.dynamicScale = 1;
    this.composer = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
  }

  setQuality(q) {
    this.quality = q in QUALITY ? q : 'medium';
    const Q = QUALITY[this.quality];
    this.renderer.shadowMap.enabled = Q.shadows;
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.setupComposer();
    this.resize();
    return Q;
  }

  setupComposer() {
    const Q = QUALITY[this.quality];
    if (this.composer) { this.composer.dispose(); this.composer = null; }
    if (!Q.bloom && !Q.grade) return;
    const c = new EffectComposer(this.renderer);
    const main = new RenderPass(this.scene, this.camera);
    const vm = new RenderPass(this.vmScene, this.vmCamera);
    vm.clear = false;
    vm.clearDepth = true;
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.82);
    this.bloom = bloom;
    c.addPass(main);
    c.addPass(vm);
    if (Q.bloom) c.addPass(bloom); else this.bloom = null;
    c.addPass(new OutputPass());
    if (Q.grade) c.addPass(new ShaderPass(GradeShader));
    this.composer = c;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].pixelRatio) * this.dynamicScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h;
    this.vmCamera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      if (this.bloom) this.bloom.resolution.set(w * 0.5, h * 0.5);
    }
  }

  render(withViewModel) {
    const r = this.renderer;
    if (this.composer) {
      this.composer.passes[1].enabled = withViewModel;
      this.composer.render();
      return;
    }
    r.autoClear = false;
    r.clear();
    r.render(this.scene, this.camera);
    if (withViewModel) {
      r.clearDepth();
      r.render(this.vmScene, this.vmCamera);
    }
  }
}
