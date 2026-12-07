import * as THREE from 'three';
import { ASSETS, buildAsset } from './models/index.js';

const cache = new Map();
let rig = null;

function getRig() {
  if (rig) return rig;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(160, 160, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-0.72, 0.72, 0.72, -0.72, 0.1, 50);
  camera.position.set(0, 0, 10);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xdcdcdc, 2.4);
  const dir = new THREE.DirectionalLight(0xffffff, 1.6);
  dir.position.set(-4, 8, 6);
  scene.add(hemi, dir);
  rig = { canvas, renderer, scene, camera };
  return rig;
}

/** 素材縮圖（透明底 PNG dataURL），依素材與姿勢快取 */
export function thumb(id, pose) {
  const key = id + ':' + (pose || '');
  if (cache.has(key)) return cache.get(key);
  const { canvas, renderer, scene, camera } = getRig();
  const model = buildAsset(id, pose);
  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  model.position.y = -model.userData.h / 2;
  // Face-led assets and vehicles get a view of their front as well as their side.
  const asset = ASSETS.find((a) => a.id === id);
  spin.rotation.y = asset?.previewYaw ?? (asset?.cat === 'animal' ? -0.65 : 0.6);
  tilt.rotation.x = 0.3;
  spin.add(model);
  tilt.add(spin);
  scene.add(tilt);
  renderer.render(scene, camera);
  const url = canvas.toDataURL('image/png');
  scene.remove(tilt);
  model.traverse((o) => o.geometry && o.geometry.dispose());
  cache.set(key, url);
  return url;
}

export function warmThumbs() {
  ASSETS.forEach((a) => thumb(a.id));
}
