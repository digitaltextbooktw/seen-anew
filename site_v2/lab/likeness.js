import * as THREE from 'three';
import { buildAsset, ASSETS } from '../js/models/index.js';
import { addLikeness, LIKENESS_PARTS, LIKENESS_PART_IDS } from '../js/models/likeness.js';

const S = 320;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(S, S, false);
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, 0.1, 50);
camera.position.set(0, 0, 10);
const dir = new THREE.DirectionalLight(0xffffff, 1.6);
dir.position.set(-4, 8, 6);
scene.add(new THREE.HemisphereLight(0xffffff, 0xdcdcdc, 2.4), dir);

/** 物件加上零件後拍一張：整組縮到畫面裡，從右前方往下看 */
function shot(id, recipe, pose) {
  const model = buildAsset(id, pose);
  addLikeness(model, recipe);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const s = 1.05 / Math.max(size.x, size.y, size.z);
  const wrap = new THREE.Group();
  model.position.sub(c);
  wrap.add(model);
  wrap.scale.setScalar(s);
  const spin = new THREE.Group(), tilt = new THREE.Group();
  spin.rotation.y = -0.65;
  tilt.rotation.x = 0.35;
  spin.add(wrap); tilt.add(spin); scene.add(tilt);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(tilt);
  return url;
}

function cell(target, img, title, sub, skip) {
  const f = document.createElement('figure');
  if (skip) f.className = 'skip';
  f.innerHTML = `<img src="${img}" alt=""><figcaption><b></b><span></span></figcaption>`;
  f.querySelector('b').textContent = title;
  f.querySelector('span').textContent = sub;
  document.getElementById(target).append(f);
}

for (const target of ['sponge', 'cup']) {
  for (const id of LIKENESS_PART_IDS) {
    cell(target, shot(target, { parts: [{ id, count: 0, color: '', size: 'medium' }] }), LIKENESS_PARTS[id].label, id);
  }
}

const name = (id) => ASSETS.find((a) => a.id === id)?.name || id;
try {
  const results = await (await fetch('./results.json', { cache: 'no-store' })).json();
  for (const r of results) {
    const skip = r.result?.kind !== 'parts';
    const parts = (r.result?.parts || []).map((p) => LIKENESS_PARTS[p.id]?.label + (p.count ? `×${p.count}` : '')).join('、');
    cell('ai', shot(r.asset, skip ? { parts: [] } : r.result, r.pose), `${name(r.asset)}${r.pose ? '（' + r.pose + '）' : ''}：${r.text}`, skip ? `不生成（${r.result?.kind || r.error}）` : `${r.result.target}｜${parts}`, skip);
  }
} catch { /* 還沒跑 AI 就只顯示零件 */ }
document.body.dataset.ready = '1';
