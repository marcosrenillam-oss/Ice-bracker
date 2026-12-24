// Wardrobe pictures: each costume and hat is photographed on Kiri with a small offscreen renderer, so the
// cards show exactly what you'll get. Pictures are made one at a time, when the wardrobe asks for them,
// and cached for the session.
import * as THREE from 'three';
import { Customer } from './customer.js';

const SIZE = 160;
const cache = new Map();
const queue = [];
let R = null, scene, cam, busy = false;
const chefs = {};

function setup() {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(SIZE, SIZE, false);
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NeutralToneMapping;
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#B9A58A', 2.0));
  const sun = new THREE.DirectionalLight('#FFF3DC', 2.2); sun.position.set(2, 4, 3); scene.add(sun);
  cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
}
// one model per animal (Kiri is the fox; the partner can be any of a few)
function chef(model) {
  if (!chefs[model]) { const c = (chefs[model] = new Customer({ model, apron: true, unique: true, hat: 'band', outfit: '#2B4C7E', scale: 1 })); c.mixer.setTime(0.2); }
  for (const k in chefs) chefs[k].group.removeFromParent();
  scene.add(chefs[model].group);
  return chefs[model];
}

function shoot({ hat, apron, costume, model = 'fox' }) {
  if (!R) setup();
  const kiri = chef(model);
  kiri.dress(hat, apron, costume);
  kiri.group.rotation.y = 0.45;
  kiri.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(kiri.group), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const r = Math.max(sz.y, sz.x * 1.05) * 0.5 * 1.12;
  const dist = r / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  cam.position.set(c.x, c.y + dist * 0.18, c.z + dist); cam.lookAt(c);
  R.render(scene, cam);
  return R.domElement.toDataURL('image/png');
}

function pump() {
  if (busy) return;
  const job = queue.shift(); if (!job) return;
  busy = true;
  requestAnimationFrame(() => {
    try {
      const url = shoot(job.look);
      cache.set(job.key, url);
      document.querySelectorAll(`img[data-thumb="${job.key}"]`).forEach((im) => { im.src = url; im.classList.add('in'); });
    } catch (e) { console.warn('thumb', e); cache.set(job.key, ''); }
    busy = false; pump();
  });
}

// the picture for a look, or '' while it is being made (the <img data-thumb=key> gets it when ready)
export function thumb(key, look) {
  if (cache.has(key)) return cache.get(key);
  if (!queue.some((j) => j.key === key)) { queue.push({ key, look }); pump(); }
  return '';
}
