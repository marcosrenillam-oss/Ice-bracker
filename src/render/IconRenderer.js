// Renders the real 3D resource / discovery models into small PNG icons for the interface.
import * as THREE from 'three';
import { RESOURCES } from '../data/resources.js';
import { COLLECTION } from '../data/collection.js';
import { resourceGeometry, resourceMaterial, buildDiscoveryModel } from './resourceModels.js';

export function renderIcons(renderer, envMap, size = 128) {
  const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.environment = envMap;
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x404a60, 2.2));
  const key = new THREE.DirectionalLight(0xffe2c8, 3.2); key.position.set(1, 2, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fc8ff, 2.5); rim.position.set(-2, 1, -1.5); scene.add(rim);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
  const pixels = new Uint8Array(size * size * 4);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const img = g.createImageData(size, size);
  const prevClear = renderer.getClearAlpha();
  const prevColor = new THREE.Color(); renderer.getClearColor(prevColor);
  renderer.setClearColor(0x000000, 0);

  const snap = (obj) => {
    scene.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() * 0.5;
    obj.position.sub(c);
    cam.position.set(0.9, 0.7, 1.6).normalize().multiplyScalar(r / Math.sin((cam.fov * Math.PI) / 360) * 1.02);
    cam.lookAt(0, 0, 0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixels);
    renderer.setRenderTarget(null);
    for (let y = 0; y < size; y++) {
      const src = (size - 1 - y) * size * 4;
      img.data.set(pixels.subarray(src, src + size * 4), y * size * 4);
    }
    g.putImageData(img, 0, 0);
    scene.remove(obj);
    return canvas.toDataURL('image/png');
  };

  const icons = {};
  for (const id in RESOURCES) {
    const mesh = new THREE.Mesh(resourceGeometry(RESOURCES[id].shape), resourceMaterial(id, envMap));
    mesh.rotation.set(0.35, 0.6, 0.1);
    icons[id] = snap(mesh);
  }
  for (const id in COLLECTION) icons['item.' + id] = snap(buildDiscoveryModel(id));
  renderer.setClearColor(prevColor, prevClear);
  rt.dispose();
  return icons;
}
