// 接點檢查頁：看程式算的接點對不對，不對就選一個接點、在模型表面上點一下改掉。
// 改過的存在這台電腦的瀏覽器裡（localStorage），「複製」拿到的內容貼進 site_v2/js/models/anchor-fix.js。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ASSETS, buildAsset } from '../js/models/index.js';
import { ANCHOR_FIX } from '../js/models/anchor-fix.js';
import { computeAnchors, anchorKey, ANCHOR_NAMES, ANCHOR_LABELS, cast } from '../js/models/anchors.js';
import { addLikeness, LIKENESS_PARTS, LIKENESS_PART_IDS } from '../js/models/likeness.js';

const COLORS = { face: '#e0533d', top: '#3f8fd8', back: '#8a5cd0', bottom: '#2b2b2b', left: '#3aa46a', right: '#e3a72f' };
const STORE = 'likeness-anchor-fix';

// 檔案裡的修正加上這台電腦上還沒貼回去的修正；computeAnchors 讀的就是這個物件
Object.assign(ANCHOR_FIX, JSON.parse(localStorage.getItem(STORE) || '{}'));
const save = () => {
  localStorage.setItem(STORE, JSON.stringify(ANCHOR_FIX));
  document.getElementById('out').value = 'export const ANCHOR_FIX = ' + JSON.stringify(ANCHOR_FIX, null, 2).replace(/\[\s+([^\]]+?)\s+\]/g, (m, a) => '[' + a.replace(/\s+/g, ' ') + ']') + ';\n';
};

const view = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setClearColor(0xf6f4ef);
view.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
camera.position.set(1.6, 1.3, 2.3);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.35, 0);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-4, 8, 6);
scene.add(new THREE.HemisphereLight(0xffffff, 0xdcdcdc, 2.4), sun);
scene.add(new THREE.GridHelper(2, 20, 0xc9c3b6, 0xe2ded5));

const items = ASSETS.flatMap((a) => (a.poses ? a.poses.map((p) => ({ id: a.id, pose: p.id, name: `${a.name}・${p.name}` })) : [{ id: a.id, pose: undefined, name: a.name }]));
let current = items[0], selected = 'face', shown = new Set(['eyes', 'legs']), model = null, markers = null;
const keyOf = (it) => anchorKey(it.id, it.pose);
const isPosed = (it) => !!ASSETS.find((a) => a.id === it.id).poses;

function resize() {
  const { clientWidth: w, clientHeight: h } = view;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function arrow(p, n, color, len = 0.14) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, depthTest: false });
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), mat);
  dot.position.copy(p);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, len, 6), mat);
  stick.position.copy(p).addScaledVector(n, len / 2);
  stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  g.add(dot, stick);
  g.renderOrder = 10;
  g.traverse((o) => { o.renderOrder = 10; o.userData.anchorMarker = true; });
  return g;
}

function draw() {
  if (model) scene.remove(model);
  if (markers) scene.remove(markers);
  const fixKey = isPosed(current) ? keyOf(current) : current.id;
  // 有狀態的素材，只修這個狀態；沒有就修整個素材
  const fixTarget = () => (ANCHOR_FIX[fixKey] ||= {});
  draw.fixTarget = fixTarget;
  draw.fixKey = fixKey;
  model = buildAsset(current.id, current.pose);
  const info = computeAnchors(model, current.id, current.pose);
  draw.info = info;
  draw.body = [];
  model.traverse((o) => { if (o.isMesh) draw.body.push(o); });
  addLikeness(model, { parts: [...shown].map((id) => ({ id, count: 0, color: '', size: 'medium' })) }, { ground: false });
  scene.add(model);
  markers = new THREE.Group();
  for (const k of ANCHOR_NAMES) markers.add(arrow(info.anchors[k].p, info.anchors[k].n, COLORS[k], k === selected ? 0.22 : 0.12));
  const F = info.frame.F;
  markers.add(arrow(new THREE.Vector3(0, 0.002, 0), F, '#999999', 0.5));
  scene.add(markers);

  document.querySelectorAll('#assets button').forEach((b, i) => b.classList.toggle('on', items[i] === current));
  const fix = ANCHOR_FIX[fixKey] || {};
  document.getElementById('anchors').innerHTML = ANCHOR_NAMES.map((k) => `<button type="button" data-k="${k}" class="${k === selected ? 'on' : ''} ${fix[k] ? 'fixed' : ''}"><b style="background:${COLORS[k]}"></b>${ANCHOR_LABELS[k]}</button>`).join('');
  document.getElementById('parts').innerHTML = LIKENESS_PART_IDS.map((id) => `<button type="button" data-p="${id}" class="${shown.has(id) ? 'on' : ''}">${LIKENESS_PARTS[id].label}</button>`).join('');
}

function list() {
  const nav = document.getElementById('assets');
  nav.innerHTML = items.map((it) => `<button type="button">${it.name}<i>${ANCHOR_FIX[isPosed(it) ? keyOf(it) : it.id] ? '已修' : ''}</i></button>`).join('');
  nav.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => { current = items[i]; draw(); }));
}

document.getElementById('anchors').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  selected = b.dataset.k; draw();
});
document.getElementById('parts').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.p;
  shown.has(id) ? shown.delete(id) : shown.add(id);
  draw();
});
document.getElementById('turn').addEventListener('click', () => {
  const [x, , z] = draw.info.front;
  draw.fixTarget().front = [Math.round(-z), 0, Math.round(x)];
  save(); list(); draw();
});
document.getElementById('reset').addEventListener('click', () => {
  delete ANCHOR_FIX[draw.fixKey];
  save(); list(); draw();
});
document.getElementById('copy').addEventListener('click', () => navigator.clipboard.writeText(document.getElementById('out').value));

// 在模型上點一下：選中的接點移到那裡，方向是那個面朝外的方向。拖曳旋轉視角時不算點擊。
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  const r = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const hit = cast(draw.body, ray.ray.origin, ray.ray.direction);
  if (!hit) return;
  const round = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000);
  draw.fixTarget()[selected] = { p: round(hit.p), n: round(hit.n) };
  save(); list(); draw();
});

addEventListener('resize', resize);
resize(); save(); list(); draw();
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
document.body.dataset.ready = '1';
