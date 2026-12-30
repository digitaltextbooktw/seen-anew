// 多角度檢查：每一組「素材＋零件」從右前、左後、側面、正上方各拍一張，並用程式量幾件事：
//   浮空（零件沒有碰到本體）、埋住（零件大半在本體裡面）、零件互相穿過、左右少一個、零件比本體還大。
// 網址參數：
//   ?src=results（預設）AI 測試結果裡有加零件的句子，同樣的素材和零件只畫一次
//   ?src=matrix  每個素材、每個狀態，可以加的零件各接一次（一格一種零件）
//   ?flag=1 只列程式量到有問題的　?only=cup,apple　?parts=legs,wheels　?page=1&per=24　?s=180（每張圖的邊長）
// 量到的結果放在 window.__audit，可以整份讀出來。
import * as THREE from 'three';
import { ASSETS, buildAsset } from '../js/models/index.js';
import { addLikeness, LIKENESS_PARTS, allowedParts } from '../js/models/likeness.js';

const q = new URLSearchParams(location.search);
const src = q.get('src') || 'results';
const only = q.get('only')?.split(',');
const S = Number(q.get('s') || 180);
document.documentElement.style.setProperty('--s', S + 'px');
document.documentElement.style.setProperty('--cols', q.get('cols') || 2);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(S * 2, S * 2, false);
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, 0.1, 50);
camera.position.set(0, 0, 10);
const dir = new THREE.DirectionalLight(0xffffff, 1.6);
dir.position.set(-4, 8, 6);
scene.add(new THREE.HemisphereLight(0xffffff, 0xdcdcdc, 2.4), dir);

// 右前、左後、側面、正上方
const VIEWS = [[0.5, 0.35], [0.5 + Math.PI, 0.35], [0.5 + Math.PI / 2, 0.12], [0.5, 1.4]];

function shots(model) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  const hold = new THREE.Group();
  hold.position.copy(c).negate();
  hold.add(model);
  wrap.add(hold);
  wrap.scale.setScalar(1.05 / Math.max(size.x, size.y, size.z));
  const spin = new THREE.Group(), tilt = new THREE.Group();
  spin.add(wrap); tilt.add(spin); scene.add(tilt);
  const urls = VIEWS.map(([yaw, pitch]) => {
    spin.rotation.y = -yaw;
    tilt.rotation.x = pitch;
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  });
  scene.remove(tilt);
  hold.remove(model);
  return urls;
}

/* ---------- 程式量的部分 ---------- */

const ray = new THREE.Raycaster();
const PROBE = new THREE.Vector3(0.31, 0.87, 0.38).normalize();
const _v = new THREE.Vector3();

/** 點在不在本體裡面：往固定方向打線，穿過某一塊的面奇數次就算在那一塊裡面 */
function inside(p, body) {
  ray.set(p, PROBE);
  for (const m of body) if (ray.intersectObject(m, false).length % 2 === 1) return true;
  return false;
}

/** 零件的頂點（世界座標），最多取 max 個 */
function samples(part, max = 90) {
  const pts = [];
  part.traverse((o) => {
    const pos = o.isMesh && o.geometry.attributes.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
  });
  if (pts.length <= max) return pts;
  const step = pts.length / max;
  return Array.from({ length: max }, (_, i) => pts[Math.floor(i * step)]);
}

const PAIRED = ['eyes', 'headlights', 'roundEars', 'pointyEars', 'antenna', 'arms', 'wings', 'windows', 'wheels', 'legs'];

function audit(model, bodyBox, recipe, report) {
  const out = model.children.find((o) => o.userData.likeness);
  const flags = [];
  if (!out) return flags;
  model.updateMatrixWorld(true);
  const body = [];
  model.children.forEach((o) => { if (o !== out) o.traverse((m) => { if (m.isMesh && m.visible) body.push(m); }); });
  const sides = body.map((m) => m.material.side);
  body.forEach((m) => { m.material.side = THREE.DoubleSide; });
  const bodyMax = Math.max(...bodyBox.getSize(_v).toArray());
  const boxes = [];
  const counts = {};
  for (const part of out.children) {
    const id = part.userData.part;
    counts[id] = (counts[id] || 0) + 1;
    const pts = samples(part);
    const inFrac = pts.filter((p) => inside(p, body)).length / (pts.length || 1);
    const box = new THREE.Box3().setFromObject(part);
    boxes.push({ id, box });
    // 最靠近本體的距離：每個取樣點往本體中心打線，取最短的
    let gap = Infinity;
    if (inFrac === 0) {
      const c = bodyBox.getCenter(new THREE.Vector3());
      for (const p of pts) {
        ray.set(p, c.clone().sub(p).normalize());
        const h = ray.intersectObjects(body, false)[0];
        if (h) gap = Math.min(gap, h.distance);
      }
    } else gap = 0;
    const label = LIKENESS_PARTS[id]?.label || id;
    if (id !== 'halo' && id !== 'petals' && gap > 0.02) flags.push(`${label}浮空 ${gap === Infinity ? '' : gap.toFixed(3)}`);
    // 鳥嘴的頂點大多在接合的那一圈，照頂點算一定偏高，不列
    if (inFrac > 0.75 && id !== 'beak') flags.push(`${label}埋住 ${Math.round(inFrac * 100)}%`);
    const big = Math.max(...box.getSize(_v).toArray()) / bodyMax;
    if (big > 1.05 && id !== 'roof' && id !== 'petals') flags.push(`${label}比本體大 ${big.toFixed(2)}`);
  }
  body.forEach((m, i) => { m.material.side = sides[i]; });
  // 不同種的零件互相穿過：外框重疊的體積占較小那個的三成以上
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.id === b.id || !a.box.intersectsBox(b.box)) continue;
    const x = a.box.clone().intersect(b.box).getSize(new THREE.Vector3());
    const vol = (bx) => { const s = bx.getSize(new THREE.Vector3()); return s.x * s.y * s.z; };
    const share = (x.x * x.y * x.z) / Math.min(vol(a.box), vol(b.box));
    if (share > 0.3) flags.push(`${LIKENESS_PARTS[a.id].label}和${LIKENESS_PARTS[b.id].label}重疊 ${Math.round(share * 100)}%`);
  }
  for (const id of PAIRED) if (counts[id] % 2 === 1) flags.push(`${LIKENESS_PARTS[id].label}只有 ${counts[id]} 個`);
  if (report.dropped) flags.push(`沒接上 ${report.dropped}`);
  if (!report.placed) flags.push('全部沒接上');
  return [...new Set(flags)];
}

/* ---------- 要檢查哪些 ---------- */

const name = (id) => ASSETS.find((a) => a.id === id)?.name || id;
const poseName = (id, pose) => ASSETS.find((a) => a.id === id)?.poses?.find((p) => p.id === pose)?.name;
let cases = [];
if (src === 'matrix') {
  for (const a of ASSETS) for (const pose of (a.poses ? a.poses.map((p) => p.id) : [undefined])) {
    for (const id of allowedParts(a.id, pose)) {
      const counts = LIKENESS_PARTS[id].count || [0];
      for (const count of counts) cases.push({ asset: a.id, pose, parts: [{ id, count }], title: LIKENESS_PARTS[id].label + (count ? `×${count}` : '') });
    }
  }
} else {
  const results = await (await fetch('./results.json', { cache: 'no-store' })).json();
  const seen = new Map();
  for (const r of results) {
    if (r.result?.kind !== 'parts') continue;
    const key = `${r.asset}:${r.pose}|` + r.result.parts.map((p) => `${p.id}${p.count || ''}${p.size || ''}`).sort().join(',');
    if (seen.has(key)) { seen.get(key).title += `／${r.text}`; continue; }
    const c = { asset: r.asset, pose: r.pose || undefined, parts: r.result.parts, title: r.text };
    seen.set(key, c);
    cases.push(c);
  }
}
if (only) cases = cases.filter((c) => only.includes(c.asset));
// ?parts=legs,wheels：只看有這幾種零件的組合
const partFilter = q.get('parts')?.split(',');
if (partFilter) cases = cases.filter((c) => c.parts.some((p) => partFilter.includes(p.id)));

const list = document.getElementById('list');
const all = [];
const per = Number(q.get('per') || 0), page = Number(q.get('page') || 1);
let shown = 0;
let index = 0;
for (const c of cases) {
  // 分頁而且不是只看有問題的：不在這一頁的就不用算
  const i = index++;
  if (per && !q.get('flag') && (i < (page - 1) * per || i >= page * per)) continue;
  const model = buildAsset(c.asset, c.pose);
  model.updateMatrixWorld(true);
  const bodyBox = new THREE.Box3().setFromObject(model);
  const report = addLikeness(model, { parts: c.parts });
  const flags = audit(model, bodyBox, c, report);
  const entry = { asset: c.asset, pose: c.pose || '', parts: c.parts.map((p) => p.id + (p.count || '')).join(','), title: c.title, flags };
  all.push(entry);
  const skip = q.get('flag') && (!flags.length || (per && (shown < (page - 1) * per || shown >= page * per)));
  if (!(q.get('flag') && !flags.length)) shown++;
  if (!skip) {
    const f = document.createElement('figure');
    if (flags.length) f.classList.add('warn');
    const views = document.createElement('div');
    views.className = 'views';
    for (const url of shots(model)) { const img = document.createElement('img'); img.src = url; views.append(img); }
    const cap = document.createElement('figcaption');
    const b = document.createElement('b');
    b.textContent = name(c.asset) + (poseName(c.asset, c.pose) ? `・${poseName(c.asset, c.pose)}` : '');
    cap.append(b, document.createTextNode(`${c.title}｜${c.parts.map((p) => LIKENESS_PARTS[p.id]?.label + (p.count ? `×${p.count}` : '')).join('、')}`));
    if (flags.length) { const n = document.createElement('small'); n.textContent = flags.join('；'); cap.append(n); }
    f.append(views, cap);
    list.append(f);
  }
  model.traverse((o) => o.geometry && o.geometry.dispose());
}
window.__audit = all;
document.body.dataset.ready = '1';
document.title = `檢查 ${all.length} 組，有問題 ${all.filter((e) => e.flags.length).length} 組`;
