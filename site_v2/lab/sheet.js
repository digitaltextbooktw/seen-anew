// 素材總覽：每個素材、每個狀態一格，檢查方向和零件用。
// 網址參數：?mode=axes 只畫方向（紅線 +x、藍線 +z、黑線是算出來的前方）
//          ?mode=parts 接上這個素材可以加的全部零件（預設）
//          ?p=eyes,mouth 只看可以加這些零件的素材，每個素材只接這幾個
//          ?only=cup,apple 只看幾個素材　?parts=eyes,legs 指定要接的零件
import * as THREE from 'three';
import { ASSETS, buildAsset } from '../js/models/index.js';
import { computeAnchors } from '../js/models/anchors.js';
import { addLikeness, LIKENESS_PARTS, allowedParts } from '../js/models/likeness.js';
import { PART_GROUPS } from '../js/models/likeness-profiles.js';

const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'parts';
const only = q.get('only')?.split(',');
const forced = q.get('parts')?.split(',');
const yaw = Number(q.get('yaw') ?? 0.5);

const S = 284;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(S, S, false);
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, 0.1, 50);
camera.position.set(0, 0, 10);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-4, 8, 6);
scene.add(new THREE.HemisphereLight(0xffffff, 0xdcdcdc, 2.4), sun);

const line = (to, color) => {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.003, 0), to]);
  return new THREE.Line(g, new THREE.LineBasicMaterial({ color }));
};

function shot(model, extra) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  wrap.add(model);
  if (extra) wrap.add(extra);
  wrap.position.copy(c).negate();
  const fit = new THREE.Group();
  fit.add(wrap);
  fit.scale.setScalar(1.0 / Math.max(size.x, size.y, size.z, 0.9));
  const spin = new THREE.Group(), tilt = new THREE.Group();
  spin.rotation.y = -yaw;
  tilt.rotation.x = 0.4;
  spin.add(fit); tilt.add(spin); scene.add(tilt);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(tilt);
  return url;
}

const items = ASSETS.flatMap((a) => (a.poses ? a.poses.map((p) => ({ a, pose: p.id, name: `${a.name}・${p.name}` })) : [{ a, pose: undefined, name: a.name }]))
  .filter((it) => !only || only.includes(it.a.id));
const grid = document.getElementById('grid');
const report = [];
const cell = (name, sub, model, extra, warn) => {
  const f = document.createElement('figure');
  if (warn) f.className = 'warn';
  const img = document.createElement('img');
  img.src = shot(model, extra);
  const cap = document.createElement('figcaption');
  const b = document.createElement('b');
  b.textContent = name;
  cap.append(b, document.createElement('br'), sub);
  f.append(img, cap);
  grid.append(f);
};
/** 可以加的零件分成幾組，每組裡沒有搶同一個位置的零件 */
function combos(ids) {
  const out = [];
  for (const id of ids) {
    const group = PART_GROUPS.find((g) => g.includes(id));
    let c = out.find((x) => x.length < 5 && !(group && x.some((y) => group.includes(y))));
    if (!c) out.push(c = []);
    c.push(id);
  }
  return out;
}
for (const it of items) {
  if (mode === 'axes') {
    const model = buildAsset(it.a.id, it.pose);
    const info = computeAnchors(model, it.a.id, it.pose);
    const sz = info.box.getSize(new THREE.Vector3());
    const extra = new THREE.Group();
    extra.add(line(new THREE.Vector3(0.75, 0.003, 0), 0xe0533d), line(new THREE.Vector3(0, 0.003, 0.75), 0x3f6fd8), line(info.frame.F.clone().multiplyScalar(0.55).setY(0.02), 0x000000));
    cell(it.name, `${it.a.id} ${sz.x.toFixed(2)}×${sz.y.toFixed(2)}×${sz.z.toFixed(2)}`, model, extra);
    continue;
  }
  const ok = allowedParts(it.a.id, it.pose);
  const pick = q.get('p')?.split(',');
  if (pick && !pick.some((x) => ok.includes(x))) continue;
  const sets = forced ? [forced] : pick ? [pick.filter((x) => ok.includes(x))] : combos(ok);
  if (!sets.length) { cell(it.name, '不加零件', buildAsset(it.a.id, it.pose)); continue; }
  for (const ids of sets) {
    const model = buildAsset(it.a.id, it.pose);
    const r = addLikeness(model, { parts: ids.map((id) => ({ id, count: 0, color: '', size: 'medium' })) }, { force: !!forced });
    report.push({ id: it.a.id, pose: it.pose, ids, ...r });
    cell(it.name, `${ids.map((id) => LIKENESS_PARTS[id]?.label).join(' ')}${r.dropped ? `｜沒接上 ${r.dropped}` : ''}`, model, null, r.dropped > 0);
  }
}
window.sheetReport = report;
document.body.dataset.ready = '1';
