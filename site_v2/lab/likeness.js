// AI 挑零件的測試結果（scripts/test-likeness.mjs 產生的 results.json）：每一句畫出變形後的樣子。
// 預設只畫有加零件的；網址加 ?all=1 連不變形的也列出來，?bad=1 只看和預期不同的。
import * as THREE from 'three';
import { buildAsset, ASSETS } from '../js/models/index.js';
import { addLikeness, LIKENESS_PARTS } from '../js/models/likeness.js';

const q = new URLSearchParams(location.search);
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

/** 物件加上零件後拍一張：整組縮到畫面裡，從右前方往下看。回傳圖和接上、沒接上的件數 */
function shot(id, recipe, pose) {
  const model = buildAsset(id, pose || undefined);
  const report = addLikeness(model, recipe);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  model.position.sub(c);
  wrap.add(model);
  wrap.scale.setScalar(1.05 / Math.max(size.x, size.y, size.z));
  const spin = new THREE.Group(), tilt = new THREE.Group();
  spin.rotation.y = -Number(q.get('yaw') ?? 0.5);
  tilt.rotation.x = 0.35;
  spin.add(wrap); tilt.add(spin); scene.add(tilt);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(tilt);
  return { url, report };
}

const name = (id) => ASSETS.find((a) => a.id === id)?.name || id;
const results = await (await fetch('./results.json', { cache: 'no-store' })).json();
const root = document.getElementById('ai');
let group = '';
for (const r of results) {
  const skip = r.result?.kind !== 'parts';
  if (q.get('bad') ? !r.note : (skip && !q.get('all'))) continue;
  if (r.group && r.group !== group) {
    group = r.group;
    const h = document.createElement('h3');
    h.textContent = group;
    root.append(h);
  }
  const { url, report } = shot(r.asset, skip ? { parts: [] } : r.result, r.pose);
  const parts = (r.result?.parts || []).map((p) => LIKENESS_PARTS[p.id]?.label + (p.count ? `×${p.count}` : '') + (p.color ? '●' : '')).join('、');
  const f = document.createElement('figure');
  if (skip) f.classList.add('skip');
  if (r.note || report.dropped) f.classList.add('warn');
  const img = document.createElement('img');
  img.src = url;
  const cap = document.createElement('figcaption');
  const b = document.createElement('b');
  b.textContent = `${name(r.asset)}｜${r.text}`;
  const line = document.createElement('span');
  line.textContent = skip ? `不變形（${r.result?.kind || r.error}）` : parts + (report.dropped ? `｜沒接上 ${report.dropped}` : '');
  cap.append(b, line);
  if (r.note) { const n = document.createElement('small'); n.textContent = r.note; cap.append(n); }
  f.append(img, cap);
  root.append(f);
}
document.body.dataset.ready = '1';
