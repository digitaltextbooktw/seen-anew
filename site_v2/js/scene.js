import * as THREE from 'three';
import { ASSETS, getAsset, buildAsset, defaultPose } from './models/index.js';
import { BACKGROUNDS, STICKERS } from './data/prompts.js';
import { store, uid, esc } from './store.js';
import { thumb } from './thumbs.js';
import { ICON, STICKER_ICON } from './icons.js';

const BASE = 2.1;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const groundGeo = new THREE.PlaneGeometry(400, 120);
const shadowGeo = new THREE.CircleGeometry(1, 28);
const Z = new THREE.Vector3(0, 0, 1);

/* ---------- 貼紙 ---------- */

const flat = (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
const INK = flat('#1a1a1a');
const WHITE = flat('#ffffff');
const RED = flat('#b8323a');
const PINK = flat('#f29bb4');

function disc(r, m, x = 0, y = 0, z = 0, sx = 1, sy = 1) {
  const o = new THREE.Mesh(new THREE.CircleGeometry(r, 20), m);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, 1);
  return o;
}

function bar(w, h, m, x, y, rz = 0) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  o.position.set(x, y, 0);
  o.rotation.z = rz;
  return o;
}

// 看不見的感應墊：整張貼紙（含兩眼之間的空隙）都抓得到
const PAD = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
const padGeo = new THREE.PlaneGeometry(0.4, 0.24);

function buildSticker(type) {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(padGeo, PAD);
  pad.position.z = 0.006;
  g.add(pad);
  if (type === 'eyes') {
    [-1, 1].forEach((s) => g.add(disc(0.075, INK, s * 0.085, 0, 0), disc(0.066, WHITE, s * 0.085, 0, 0.002), disc(0.032, INK, s * 0.085 + 0.012, 0, 0.004)));
  } else if (type === 'sleepy') {
    [-1, 1].forEach((s) => {
      const arc = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.068, 16, 1, Math.PI, Math.PI), INK);
      arc.position.set(s * 0.085, 0.02, 0);
      g.add(arc);
    });
  } else if (type === 'mouth') {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20, Math.PI, Math.PI), RED);
    m.position.y = 0.04;
    g.add(m);
  } else if (type === 'brows') {
    g.add(bar(0.11, 0.028, INK, -0.085, 0, -0.4), bar(0.11, 0.028, INK, 0.085, 0, 0.4));
  } else {
    g.add(disc(0.055, PINK, -0.12, 0, 0, 1, 0.65), disc(0.055, PINK, 0.12, 0, 0, 1, 0.65));
  }
  return g;
}

/* ---------- 場景內容（編輯與截圖共用） ---------- */

function createWorld() {
  const root = new THREE.Group();
  const shadows = new THREE.Group();
  const objects = new THREE.Group();
  const groundMat = new THREE.MeshBasicMaterial({ color: '#f3f3f3' });
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#e0e0e0' });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 52); // 遠端邊緣在 z = -8，形成地平線
  root.add(ground, shadows, objects);
  const nodes = new Map();
  let light = 1;

  function applySticker(node, st) {
    const n = new THREE.Vector3(...st.n).normalize();
    st.node.position.set(st.p[0], st.p[1], st.p[2]).addScaledVector(n, 0.012);
    st.node.quaternion.setFromUnitVectors(Z, n);
    st.node.rotateZ(st.rot || 0);
    st.node.scale.setScalar(st.s);
  }

  function refresh(node) {
    const d = node.data;
    const asset = getAsset(d.assetId);
    const s = asset.size * BASE * d.scale;
    node.wrap.position.set(d.x, d.y || 0, d.z);
    node.wrap.rotation.y = d.rotY;
    node.wrap.scale.setScalar(s);
    const r = node.model.userData.r * s * 1.15;
    const low = 1 - light;
    node.shadow.position.set(d.x + low * r * 0.7, (d.y || 0) + 0.012, d.z);
    node.shadow.scale.set(r * (1 + low * 0.9), r * 0.8, 1);
    node.shadow.visible = !d.y; // 放在別的東西上時不畫地面的影子
    d.stickers.forEach((st) => {
      const sn = node.stickers.get(st.id);
      if (sn) applySticker(node, { ...st, node: sn });
    });
  }

  /* 疊放：東西可以放在家具上，也可以放在比自己大的東西上。
     只往「排序較高」的物件上放，兩個物件就不會互相墊高。 */
  const rank = (d) => {
    const a = getAsset(d.assetId);
    return (a.cat === 'furniture' ? 1000 : 0) + a.size * d.scale;
  };
  const down = new THREE.Raycaster();
  const _from = new THREE.Vector3();
  const DOWN_DIR = new THREE.Vector3(0, -1, 0);

  /** 可以讓這個物件放上去的模型 */
  function supports(d) {
    const r = rank(d);
    const out = [];
    nodes.forEach((n) => { if (n.data !== d && rank(n.data) > r) out.push(n.model); });
    return out;
  }

  /** 這個物件正下方最高的表面高度 */
  function restY(d) {
    const under = supports(d);
    if (!under.length) return 0;
    down.set(_from.set(d.x, 60, d.z), DOWN_DIR);
    const hit = down.intersectObjects(under, true)[0];
    return hit ? Math.max(0, Math.round(hit.point.y * 1000) / 1000) : 0;
  }

  /** 全部重新落定：底下的東西被移走或縮小時，上面的跟著落下 */
  function settle() {
    [...nodes.values()].sort((a, b) => rank(b.data) - rank(a.data)).forEach((n) => {
      n.wrap.updateMatrixWorld(true);
      n.data.y = restY(n.data);
      refresh(n);
      n.wrap.updateMatrixWorld(true);
    });
  }

  function setModel(node) {
    if (node.model) {
      node.wrap.remove(node.model);
      node.model.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const asset = getAsset(node.data.assetId);
    node.model = buildAsset(asset.id, node.data.pose || defaultPose(asset), { joints: node.data.joints, held: node.data.held });
    node.wrap.add(node.model);
    // 手上物件原本貼的貼紙照樣畫出來（只顯示，選不到）
    Object.entries(node.model.userData.held).forEach(([k, item]) => {
      (node.data.held[k].stickers || []).forEach((st) => {
        const sn = buildSticker(st.type);
        item.add(sn);
        applySticker(node, { ...st, node: sn });
      });
    });
  }

  function addNode(data) {
    const wrap = new THREE.Group();
    wrap.userData.uid = data.uid;
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    const node = { data, wrap, shadow, model: null, stickers: new Map() };
    setModel(node);
    data.stickers.forEach((st) => {
      const sn = buildSticker(st.type);
      sn.userData.stickerId = st.id;
      wrap.add(sn);
      node.stickers.set(st.id, sn);
    });
    objects.add(wrap);
    shadows.add(shadow);
    nodes.set(data.uid, node);
    refresh(node);
    return node;
  }

  function clear() {
    nodes.forEach((n) => {
      objects.remove(n.wrap);
      shadows.remove(n.shadow);
      n.wrap.traverse((o) => o.geometry && o.geometry.dispose());
    });
    nodes.clear();
  }

  function look(stage, data) {
    const bg = BACKGROUNDS.find((b) => b.id === data.bg) || BACKGROUNDS[0];
    light = data.light;
    const f = 0.3 + 0.7 * light;
    stage.scene.background.set(bg.sky).multiplyScalar(f);
    groundMat.color.set(bg.ground).multiplyScalar(f);
    shadowMat.color.set(bg.ground).multiplyScalar(f * (0.9 - (1 - light) * 0.25));
    stage.light(light);
    stage.dir.position.set(4 - (1 - light) * 12, 8 - (1 - light) * 4, 6);
    nodes.forEach(refresh);
  }

  function load(stage, data) {
    clear();
    data.objects = data.objects.filter((o) => getAsset(o.assetId)); // 已下架的素材不再載入
    data.objects.forEach((o) => {
      const a = getAsset(o.assetId);
      if (a.poses && !a.poses.some((p) => p.id === o.pose)) o.pose = defaultPose(a); // 已下架的姿勢
    });
    data.objects.forEach(addNode);
    look(stage, data);
  }

  return { root, objects, nodes, addNode, setModel, refresh, load, look, clear, buildSticker, applySticker, supports, restY, settle };
}

export function newScene(assetId, pose) {
  return { bg: 'white', light: 1, objects: [{ uid: uid(), assetId, pose: pose || null, x: 0, z: 0, rotY: 0.4, scale: 1, stickers: [] }] };
}

/** 把場景資料畫成一張圖（JPEG dataURL） */
export function captureScene(stage, data, maxW = 1280) {
  const world = createWorld();
  const was = stage.active;
  stage.scene.add(world.root);
  const hidden = stage.scene.children.filter((c) => c.isGroup && c !== world.root && c.visible);
  hidden.forEach((c) => { c.visible = false; });
  const cam = { p: stage.camera.position.clone(), q: stage.camera.quaternion.clone() };
  const bg = stage.scene.background.clone();
  stage.pitched();
  world.load(stage, data);
  stage.render();
  const src = stage.canvas;
  const w = Math.min(maxW, src.width);
  const h = Math.round((w * src.height) / src.width);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d').drawImage(src, 0, 0, w, h);
  const url = out.toDataURL('image/jpeg', 0.86);
  world.clear();
  stage.scene.remove(world.root);
  hidden.forEach((c) => { c.visible = true; });
  stage.camera.position.copy(cam.p);
  stage.camera.quaternion.copy(cam.q);
  stage.camera.updateMatrixWorld();
  if (was && was.keepsLook) stage.scene.background.copy(bg);
  else stage.resetLook();
  return url;
}

/* ---------- 場景編輯 ---------- */

export function createSceneEditor(stage, { el, onChange }) {
  const world = createWorld();
  world.root.visible = false;
  stage.scene.add(world.root);

  let asset = null;
  let data = null;
  let sel = null;          // { uid, stickerId? }
  let action = null;
  let history = [];
  let hIndex = -1;
  let sub = null;          // 'pose' | 'sticker' | 'hold' | null
  let overlay = false;
  const pointers = new Map();
  let pinch = null;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const _p = new THREE.Vector3();
  const _box = new THREE.Box3();
  const _up = new THREE.Vector3();

  let gizmo, tools, bar, jointsEl;

  const node = () => (sel ? world.nodes.get(sel.uid) : null);
  const stickerData = () => {
    const n = node();
    return n && sel.stickerId ? n.data.stickers.find((s) => s.id === sel.stickerId) : null;
  };

  function commit() {
    world.settle();
    const snap = JSON.stringify(data);
    if (history[hIndex] === snap) return;
    history = history.slice(0, hIndex + 1);
    history.push(snap);
    if (history.length > 60) history.shift();
    hIndex = history.length - 1;
    store.project(asset.id).scene = data;
    store.save();
    onChange();
  }

  function restore(i) {
    if (i < 0 || i >= history.length) return;
    hIndex = i;
    data = JSON.parse(history[i]);
    store.project(asset.id).scene = data;
    store.save();
    world.load(stage, data);
    if (sel && !world.nodes.has(sel.uid)) sel = null;
    if (sel && sel.stickerId && !stickerData()) sel = { uid: sel.uid };
    renderBar();
    renderTools();
    onChange();
  }

  function groundPoint(ev) {
    stage.raycaster.setFromCamera(stage.ndc(ev), stage.camera);
    return stage.raycaster.ray.intersectPlane(plane, _p) ? _p.clone() : null;
  }

  function hitTest(ev) {
    stage.raycaster.setFromCamera(stage.ndc(ev), stage.camera);
    const hits = stage.raycaster.intersectObjects(world.objects.children, true);
    if (!hits.length) return null;
    const owner = (h) => {
      let o = h.object;
      let stickerId = null;
      let sticker = null;
      while (o && !o.userData.uid) {
        if (o.userData.stickerId) { stickerId = o.userData.stickerId; sticker = o; }
        o = o.parent;
      }
      return o ? { uid: o.userData.uid, stickerId, sticker, hit: h } : null;
    };
    const first = owner(hits[0]);
    if (first && first.stickerId) return first;
    // 貼紙貼在曲面上會有一部分陷進物件裡，射線先碰到物件表面。
    // 只要貼紙面向鏡頭、又緊貼在最前面那個表面後方，就算點到貼紙。
    const dir = stage.raycaster.ray.direction;
    for (const h of hits) {
      const s = owner(h);
      if (!s || !s.stickerId) continue;
      const slack = 0.14 * world.nodes.get(s.uid).wrap.scale.x;
      if (h.distance - hits[0].distance > slack) break;
      if (s.sticker.getWorldDirection(_p).dot(dir) < 0) return s;
    }
    return first;
  }

  function surfaceHit(n, ndc) {
    stage.raycaster.setFromCamera(ndc, stage.camera);
    const hits = stage.raycaster.intersectObject(n.model, true);
    if (!hits.length) return null;
    const h = hits[0];
    const p = n.wrap.worldToLocal(h.point.clone());
    const normal = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    normal.applyQuaternion(n.wrap.quaternion.clone().invert());
    return { p: p.toArray(), n: normal.toArray() };
  }

  function select(s) {
    sel = s;
    sub = null;
    renderTools();
  }

  /* --- 物件操作 --- */

  function addObject(assetId, x, z) {
    const a = getAsset(assetId);
    const d = { uid: uid(), assetId, pose: defaultPose(a), x: x ?? clamp((Math.random() - 0.5) * 4, -4, 4), z: z ?? 1.2, rotY: 0.4, scale: 1, stickers: [] };
    data.objects.push(d);
    world.addNode(d);
    select({ uid: d.uid });
    commit();
  }

  function removeSelected() {
    const n = node();
    if (!n) return;
    if (sel.stickerId) {
      n.data.stickers = n.data.stickers.filter((s) => s.id !== sel.stickerId);
      n.wrap.remove(n.stickers.get(sel.stickerId));
      n.stickers.delete(sel.stickerId);
      select({ uid: sel.uid });
    } else {
      data.objects = data.objects.filter((o) => o.uid !== sel.uid);
      world.load(stage, data);
      select(null);
    }
    commit();
  }

  function duplicate() {
    const n = node();
    if (!n) return;
    const d = JSON.parse(JSON.stringify(n.data));
    d.uid = uid();
    d.x += 0.9;
    d.z += 0.5;
    d.stickers.forEach((s) => { s.id = uid(); });
    data.objects.push(d);
    world.addNode(d);
    select({ uid: d.uid });
    commit();
  }

  function addSticker(type) {
    const n = node();
    if (!n) return;
    const c = screenBox(n.wrap);
    const ndc = new THREE.Vector2(((c.x + c.w / 2) / stage.W) * 2 - 1, -((c.y + c.h * 0.36) / stage.H) * 2 + 1);
    const at = surfaceHit(n, ndc) || { p: [0, n.model.userData.h * 0.65, n.model.userData.r], n: [0, 0, 1] };
    const st = { id: uid(), type, p: at.p, n: at.n, s: 1, rot: 0 };
    n.data.stickers.push(st);
    const sn = world.buildSticker(type);
    sn.userData.stickerId = st.id;
    n.wrap.add(sn);
    n.stickers.set(st.id, sn);
    world.refresh(n);
    sel = { uid: n.data.uid, stickerId: st.id };
    sub = 'sticker';
    renderTools();
    commit();
  }

  /* --- 拿與放 --- */

  const canHold = (o) => !!getAsset(o.assetId).grip;

  function holdable(n) {
    const held = n.data.held || {};
    return !!(held.l || held.r) || data.objects.some((o) => o.uid !== n.data.uid && canHold(o));
  }

  function take(id) {
    const n = node();
    const o = data.objects.find((x) => x.uid === id);
    if (!n || !o || !canHold(o)) return;
    const held = n.data.held || (n.data.held = {});
    const k = !held.r ? 'r' : !held.l ? 'l' : null;
    if (!k) return;
    data.objects = data.objects.filter((x) => x !== o);
    held[k] = { assetId: o.assetId, pose: o.pose, scale: o.scale, rotY: o.rotY, stickers: o.stickers };
    world.load(stage, data);
    renderTools();
    commit();
  }

  function putDown(k) {
    const n = node();
    const h = n && n.data.held && n.data.held[k];
    if (!h) return;
    delete n.data.held[k];
    const side = k === 'r' ? 1 : -1;
    const reach = getAsset(n.data.assetId).size * BASE * n.data.scale * 0.35 + 0.4;
    data.objects.push({
      uid: uid(), assetId: h.assetId, pose: h.pose || null, scale: h.scale || 1, rotY: h.rotY ?? 0.4, stickers: h.stickers || [],
      x: clamp(n.data.x + side * reach * Math.cos(n.data.rotY), -stage.viewW / 2, stage.viewW / 2),
      z: clamp(n.data.z - side * reach * Math.sin(n.data.rotY) + 0.3, -7.5, 8.5),
    });
    world.load(stage, data);
    renderTools();
    commit();
  }

  /* --- 四肢 --- */

  // 把手放在每段肢體的末端：拖手肘轉上臂、拖手轉前臂，腿同理
  const LIMBS = [
    { key: 'lSh', end: (u) => u.joints.lEl, name: '右手肘' }, { key: 'lEl', end: (u) => u.hands.l, name: '右手' },
    { key: 'rSh', end: (u) => u.joints.rEl, name: '左手肘' }, { key: 'rEl', end: (u) => u.hands.r, name: '左手' },
    { key: 'lHip', end: (u) => u.joints.lKnee, name: '右膝' }, { key: 'lKnee', end: (u) => u.feet.l, name: '右腳' },
    { key: 'rHip', end: (u) => u.joints.rKnee, name: '左膝' }, { key: 'rKnee', end: (u) => u.feet.r, name: '左腳' },
  ];
  const DOWN = new THREE.Vector3(0, -1, 0);
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const facing = new THREE.Plane();

  /** 讓某段肢體指向世界座標的方向 */
  function aimLimb(n, key, worldDir) {
    const j = n.model.userData.joints[key];
    j.parent.getWorldQuaternion(_q).invert();
    const local = worldDir.clone().applyQuaternion(_q).normalize();
    j.quaternion.setFromUnitVectors(DOWN, local);
    (n.data.joints || (n.data.joints = {}))[key] = local.toArray().map((v) => Math.round(v * 1000) / 1000);
  }

  function limbDrag(ev) {
    const b = ev.target.closest('.joint');
    const n = node();
    if (!b || !n) return;
    ev.preventDefault();
    const key = b.dataset.joint;
    b.setPointerCapture(ev.pointerId);
    const move = (e) => {
      // 游標投影到「通過關節、面向鏡頭」的平面
      n.model.userData.joints[key].getWorldPosition(_a);
      facing.setFromNormalAndCoplanarPoint(stage.camera.getWorldDirection(_b), _a);
      stage.raycaster.setFromCamera(stage.ndc(e), stage.camera);
      if (!stage.raycaster.ray.intersectPlane(facing, _b)) return;
      if (_b.sub(_a).lengthSq() < 1e-6) return;
      aimLimb(n, key, _b);
    };
    const up = () => {
      b.removeEventListener('pointermove', move);
      b.removeEventListener('pointerup', up);
      b.removeEventListener('pointercancel', up);
      commit();
    };
    b.addEventListener('pointermove', move);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
  }

  function limbKey(ev) {
    const b = ev.target.closest('.joint');
    const n = node();
    const turn = { ArrowLeft: -0.12, ArrowDown: -0.12, ArrowRight: 0.12, ArrowUp: 0.12 }[ev.key];
    if (!b || !n) return;
    ev.stopPropagation(); // 把手有焦點時，方向鍵不移動整個人
    if (!turn) return;
    ev.preventDefault();
    const key = b.dataset.joint;
    const dir = DOWN.clone().applyQuaternion(n.model.userData.joints[key].getWorldQuaternion(_q));
    dir.applyAxisAngle(stage.camera.getWorldDirection(_b), turn);
    aimLimb(n, key, dir);
    commit();
  }

  function setPose(p) {
    const n = node();
    if (!n) return;
    n.data.pose = p;
    delete n.data.joints;
    world.setModel(n);
    world.refresh(n);
    renderTools();
    commit();
  }

  /* --- 畫布指標 --- */

  function onDown(ev) {
    stage.canvas.setPointerCapture(ev.pointerId);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2 && node() && !sel.stickerId) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), scale: node().data.scale, rotY: node().data.rotY };
      action = null;
      return;
    }
    const h = hitTest(ev);
    if (!h) { select(null); return; }
    if (!sel || sel.uid !== h.uid || sel.stickerId !== (h.stickerId || undefined)) {
      select(h.stickerId ? { uid: h.uid, stickerId: h.stickerId } : { uid: h.uid });
    }
    const n = node();
    if (h.stickerId) {
      // 記下指標與貼紙中心的距離，拖曳時貼紙維持在原本被抓住的位置
      const c = n.stickers.get(h.stickerId).getWorldPosition(new THREE.Vector3());
      const sc = stage.toScreen(c.x, c.y, c.z);
      action = { type: 'sticker', moved: false, ox: ev.clientX - sc.x, oy: ev.clientY - sc.y };
    } else {
      // 記下指標與物件底部的距離，拖曳時底部跟著指標走
      const base = stage.toScreen(n.data.x, n.data.y || 0, n.data.z);
      action = { type: 'move', ox: ev.clientX - base.x, oy: ev.clientY - base.y, moved: false };
    }
    stage.canvas.style.cursor = 'grabbing';
  }

  function onMove(ev) {
    const p = pointers.get(ev.pointerId);
    if (p) { p.x = ev.clientX; p.y = ev.clientY; }
    const n = node();
    if (pinch && pointers.size === 2 && n) {
      const [a, b] = [...pointers.values()];
      n.data.scale = clamp(pinch.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), 0.1, 12);
      n.data.rotY = pinch.rotY - (Math.atan2(b.y - a.y, b.x - a.x) - pinch.ang);
      world.refresh(n);
      return;
    }
    if (!action || !n) {
      if (ev.pointerType === 'mouse' && !pointers.size) stage.canvas.style.cursor = hitTest(ev) ? 'grab' : '';
      return;
    }
    action.moved = true;
    if (action.type === 'move') {
      // 指到別的物件朝上的面（桌面、椅面、箱頂）就放上去，否則放在地上
      stage.raycaster.setFromCamera(stage.ndc({ clientX: ev.clientX - action.ox, clientY: ev.clientY - action.oy }), stage.camera);
      const hit = stage.raycaster.intersectObjects(world.supports(n.data), true)[0];
      let g = null;
      if (hit && hit.face) {
        // 指到側面（桌腳、桌緣）時停在那個面的前方，不會穿到物件後面去
        g = hit.point;
        if (_up.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).y <= 0.5) g.addScaledVector(_up.setY(0), 0.05);
      } else {
        g = stage.raycaster.ray.intersectPlane(plane, _p);
      }
      if (!g) return;
      n.data.x = clamp(g.x, -stage.viewW / 2 - 1, stage.viewW / 2 + 1);
      n.data.z = clamp(g.z, -7.5, 8.5);
      n.data.y = world.restY(n.data);
      world.refresh(n);
    } else if (action.type === 'sticker') {
      const st = stickerData();
      const at = surfaceHit(n, stage.ndc({ clientX: ev.clientX - action.ox, clientY: ev.clientY - action.oy }));
      if (st && at) { st.p = at.p; st.n = at.n; world.refresh(n); }
    }
  }

  function onUp(ev) {
    pointers.delete(ev.pointerId);
    stage.canvas.style.cursor = '';
    if (pinch && pointers.size < 2) { pinch = null; commit(); return; }
    if (action && action.moved) commit();
    action = null;
  }

  function onWheel(ev) {
    const n = node();
    if (!n) return;
    ev.preventDefault();
    const f = ev.deltaY > 0 ? 0.93 : 1.07;
    const st = stickerData();
    if (st) st.s = clamp(st.s * f, 0.3, 5);
    else n.data.scale = clamp(n.data.scale * f, 0.1, 12);
    world.refresh(n);
    clearTimeout(onWheel.t);
    onWheel.t = setTimeout(commit, 300);
  }

  function onKey(ev) {
    if (ev.target.closest('input, textarea, [contenteditable]')) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
      ev.preventDefault();
      restore(hIndex + (ev.shiftKey ? 1 : -1));
      return;
    }
    if (ev.key === 'Escape') { if (overlay) { overlay = false; renderBar(); } else select(null); return; }
    const n = node();
    if (!n) return;
    const st = stickerData();
    const d = n.data;
    const step = ev.shiftKey ? 0.5 : 0.15;
    let used = true;
    switch (ev.key) {
      case 'ArrowLeft': d.x -= step; break;
      case 'ArrowRight': d.x += step; break;
      case 'ArrowUp': d.z -= step; break;
      case 'ArrowDown': d.z += step; break;
      case '+': case '=': if (st) st.s = clamp(st.s * 1.1, 0.3, 5); else d.scale = clamp(d.scale * 1.1, 0.1, 12); break;
      case '-': case '_': if (st) st.s = clamp(st.s / 1.1, 0.3, 5); else d.scale = clamp(d.scale / 1.1, 0.1, 12); break;
      case '[': if (st) st.rot += 0.15; else d.rotY -= 0.15; break;
      case ']': if (st) st.rot -= 0.15; else d.rotY += 0.15; break;
      case 'Delete': case 'Backspace': removeSelected(); ev.preventDefault(); return;
      default: used = false;
    }
    if (used) { ev.preventDefault(); world.refresh(n); commit(); }
  }

  /* --- 控制框 --- */

  function screenBox(obj) {
    _box.setFromObject(obj);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      const s = stage.toScreen(i & 1 ? _box.max.x : _box.min.x, i & 2 ? _box.max.y : _box.min.y, i & 4 ? _box.max.z : _box.min.z);
      x0 = Math.min(x0, s.x); y0 = Math.min(y0, s.y); x1 = Math.max(x1, s.x); y1 = Math.max(y1, s.y);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  function target() {
    const n = node();
    if (!n) return null;
    return sel.stickerId ? n.stickers.get(sel.stickerId) : n.model;
  }

  function handleDrag(kind, ev) {
    const n = node();
    if (!n) return;
    ev.preventDefault();
    ev.stopPropagation();
    const st = stickerData();
    const b = screenBox(target());
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const start = {
      x: ev.clientX,
      d: Math.max(Math.hypot(ev.clientX - cx, ev.clientY - cy), 8),
      a: Math.atan2(ev.clientY - cy, ev.clientX - cx),
      scale: st ? st.s : n.data.scale,
      rot: st ? st.rot || 0 : n.data.rotY,
    };
    const handle = ev.currentTarget;
    handle.setPointerCapture(ev.pointerId);
    const move = (e) => {
      if (kind === 'scale') {
        const k = Math.hypot(e.clientX - cx, e.clientY - cy) / start.d;
        if (st) st.s = clamp(start.scale * k, 0.3, 5);
        else n.data.scale = clamp(start.scale * k, 0.1, 12);
      } else if (st) {
        st.rot = start.rot - (Math.atan2(e.clientY - cy, e.clientX - cx) - start.a);
      } else {
        n.data.rotY = start.rot + (e.clientX - start.x) * 0.012;
      }
      world.refresh(n);
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      commit();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  function renderTools() {
    const n = node();
    if (!n) { gizmo.hidden = true; tools.hidden = true; jointsEl.hidden = true; return; }
    gizmo.hidden = false;
    tools.hidden = false;
    const a = getAsset(n.data.assetId);
    const isSticker = !!sel.stickerId;
    let row = '';
    if (sub === 'pose' && a.poses) {
      row = a.poses.map((p) => {
        const on = (n.data.pose || defaultPose(a)) === p.id;
        return `<button type="button" class="pose${on ? ' on' : ''}" aria-pressed="${on}" data-pose="${p.id}"><img src="${thumb(a.id, p.id)}" alt=""><span>${p.name}</span></button>`;
      }).join('');
    } else if (sub === 'hold' && a.hands) {
      const held = n.data.held || {};
      const full = held.l && held.r;
      const item = (id, attr, on) => `<button type="button" class="pose${on ? ' on' : ''}" aria-pressed="${on}" ${attr}${!on && full ? ' disabled' : ''}><img src="${thumb(id)}" alt=""><span>${esc(getAsset(id).name)}</span></button>`;
      row = ['r', 'l'].filter((k) => held[k]).map((k) => item(held[k].assetId, `data-drop="${k}"`, true)).join('')
        + data.objects.filter((o) => o.uid !== n.data.uid && canHold(o)).map((o) => item(o.assetId, `data-take="${o.uid}"`, false)).join('');
    } else if (sub === 'sticker') {
      row = STICKERS.map((s) => `<button type="button" class="sticker" aria-label="${s.name}" title="${s.name}" data-sticker="${s.id}">${STICKER_ICON[s.id]}</button>`).join('');
    }
    tools.innerHTML = `
      <div class="tool-row">
        ${!isSticker && a.poses ? `<button type="button" class="icon-btn${sub === 'pose' ? ' on' : ''}" aria-label="姿勢" title="姿勢" aria-expanded="${sub === 'pose'}" data-tool="pose">${ICON.pose}</button>` : ''}
        ${!isSticker && a.hands ? `<button type="button" class="icon-btn${sub === 'hold' ? ' on' : ''}" aria-label="拿" title="拿" aria-expanded="${sub === 'hold'}" data-tool="hold"${holdable(n) ? '' : ' disabled'}>${ICON.hold}</button>` : ''}
        <button type="button" class="icon-btn${sub === 'sticker' ? ' on' : ''}" aria-label="貼紙" title="貼紙" aria-expanded="${sub === 'sticker'}" data-tool="sticker">${ICON.sticker}</button>
        ${!isSticker ? `<button type="button" class="icon-btn" aria-label="複製" title="複製" data-tool="copy">${ICON.copy}</button>` : ''}
        <button type="button" class="icon-btn" aria-label="刪除" title="刪除" data-tool="delete">${ICON.trash}</button>
      </div>
      ${row ? `<div class="tool-row sub">${row}</div>` : ''}`;
    const limbs = !isSticker && sub === 'pose' && !!a.hands;
    jointsEl.hidden = !limbs;
    jointsEl.innerHTML = limbs ? LIMBS.map((l) => `<button type="button" class="joint" data-joint="${l.key}" aria-label="${l.name}" title="${l.name}"></button>`).join('') : '';
  }

  function onToolsClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.take) { take(d.take); return; }
    if (d.drop) { putDown(d.drop); return; }
    if (d.tool === 'pose' || d.tool === 'sticker' || d.tool === 'hold') { sub = sub === d.tool ? null : d.tool; renderTools(); return; }
    if (d.tool === 'copy') duplicate();
    if (d.tool === 'delete') removeSelected();
    if (d.pose) setPose(d.pose);
    if (d.sticker) addSticker(d.sticker);
  }

  /* --- 底部列 --- */

  function trayItems() {
    return ASSETS.map((a) => `<button type="button" class="tray-item" data-add="${a.id}" aria-label="${a.name}" title="${a.name}"><img src="${thumb(a.id)}" alt="" draggable="false"></button>`).join('');
  }

  function renderBar() {
    bar.innerHTML = `
      <div class="swatches" role="radiogroup" aria-label="背景">
        ${BACKGROUNDS.map((b) => `<button type="button" role="radio" aria-checked="${data.bg === b.id}" class="swatch${data.bg === b.id ? ' on' : ''}" data-bg="${b.id}" aria-label="${b.name}" title="${b.name}"><i style="background:${b.sky}"></i><i style="background:${b.ground}"></i></button>`).join('')}
      </div>
      <label class="light">${ICON.sun}<input type="range" min="0.2" max="1" step="0.01" value="${data.light}" aria-label="光線"></label>
      <div class="tray"><div class="tray-run${stage.reduced ? ' still' : ''}">${trayItems()}${stage.reduced ? '' : trayItems().replaceAll('<button', '<button tabindex="-1" aria-hidden="true"')}</div></div>
      <button type="button" class="icon-btn solid" aria-label="素材庫" title="素材庫" data-open="1">${ICON.plus}</button>
      ${overlay ? `
        <div class="sheet" role="dialog" aria-label="素材庫">
          <button type="button" class="icon-btn ghost sheet-close" aria-label="關閉" title="關閉" data-close="1">${ICON.close}</button>
          <div class="sheet-grid">
            ${ASSETS.map((a) => `<button type="button" class="sheet-item" data-add="${a.id}"><img src="${thumb(a.id)}" alt=""><span>${esc(a.name)}</span></button>`).join('')}
          </div>
        </div>` : ''}`;
  }

  let trayDrag = null;

  function onBarDown(ev) {
    const b = ev.target.closest('.tray-item');
    if (!b) return;
    trayDrag = { id: b.dataset.add, x: ev.clientX, y: ev.clientY, ghost: null, src: b.querySelector('img').src };
    window.addEventListener('pointermove', onTrayMove);
    window.addEventListener('pointerup', onTrayUp, { once: true });
  }

  function onTrayMove(ev) {
    if (!trayDrag) return;
    if (!trayDrag.ghost && Math.hypot(ev.clientX - trayDrag.x, ev.clientY - trayDrag.y) > 10) {
      const g = document.createElement('img');
      g.src = trayDrag.src;
      g.className = 'ghost';
      g.alt = '';
      document.body.appendChild(g);
      trayDrag.ghost = g;
    }
    if (trayDrag.ghost) trayDrag.ghost.style.transform = `translate(${ev.clientX - 48}px, ${ev.clientY - 48}px)`;
  }

  function onTrayUp(ev) {
    window.removeEventListener('pointermove', onTrayMove);
    const d = trayDrag;
    trayDrag = null;
    if (!d) return;
    if (d.ghost) {
      d.ghost.remove();
      const overBar = bar.contains(document.elementFromPoint(ev.clientX, ev.clientY));
      const g = overBar ? null : groundPoint(ev);
      if (g) addObject(d.id, clamp(g.x, -stage.viewW / 2, stage.viewW / 2), clamp(g.z, -7.5, 8.5));
      d.dragged = true;
      bar.dataset.skip = '1';
      setTimeout(() => { delete bar.dataset.skip; }, 0);
    }
  }

  function onBarClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.bg) {
      if (d.bg === 'night' && data.light > 0.6) data.light = 0.5;
      else if (data.bg === 'night' && d.bg !== 'night' && data.light === 0.5) data.light = 1;
      data.bg = d.bg;
      world.look(stage, data);
      renderBar();
      commit();
      return;
    }
    if (d.open) { overlay = true; renderBar(); bar.querySelector('.sheet-item').focus(); return; }
    if (d.close) { overlay = false; renderBar(); return; }
    if (d.add) {
      if (bar.dataset.skip) return;
      addObject(d.add);
      if (overlay) { overlay = false; renderBar(); }
    }
  }

  function onBarInput(ev) {
    if (ev.target.type !== 'range') return;
    data.light = parseFloat(ev.target.value);
    world.look(stage, data);
  }

  function onBarChange(ev) {
    if (ev.target.type === 'range') commit();
  }

  /* --- 生命週期 --- */

  function build() {
    el.innerHTML = `
      <div class="gizmo" hidden>
        <div class="frame"></div>
        <button type="button" class="handle rot" aria-label="旋轉" title="旋轉">${ICON.rotate}</button>
        <button type="button" class="handle size" aria-label="放大縮小" title="放大縮小"></button>
      </div>
      <div class="joints" hidden></div>
      <div class="tools" hidden></div>
      <div class="scene-bar"></div>`;
    gizmo = el.querySelector('.gizmo');
    tools = el.querySelector('.tools');
    bar = el.querySelector('.scene-bar');
    gizmo.querySelector('.rot').addEventListener('pointerdown', (e) => handleDrag('rot', e));
    gizmo.querySelector('.size').addEventListener('pointerdown', (e) => handleDrag('scale', e));
    jointsEl = el.querySelector('.joints');
    jointsEl.addEventListener('pointerdown', limbDrag);
    jointsEl.addEventListener('keydown', limbKey);
    tools.addEventListener('click', onToolsClick);
    bar.addEventListener('click', onBarClick);
    bar.addEventListener('pointerdown', onBarDown);
    bar.addEventListener('input', onBarInput);
    bar.addEventListener('change', onBarChange);
  }

  return {
    keepsLook: true,
    update() {
      const t = target();
      if (!t) return;
      const b = screenBox(t);
      const pad = sel.stickerId ? 6 : 10;
      // 控制框與工具列留在頂列與底部列之間，物件再大也碰得到把手
      const top = 126;
      const bottom = stage.H - bar.offsetHeight - 76;
      const x0 = clamp(b.x - pad, 16, stage.W - 72);
      const y0 = clamp(b.y - pad, top, bottom - 56);
      const x1 = clamp(b.x + b.w + pad, x0 + 56, stage.W - 16);
      const y1 = clamp(b.y + b.h + pad, y0 + 56, bottom);
      gizmo.style.transform = `translate(${x0}px, ${y0}px)`;
      gizmo.style.width = `${x1 - x0}px`;
      gizmo.style.height = `${y1 - y0}px`;
      const tw = tools.offsetWidth;
      const floor = stage.H - bar.offsetHeight - 68 - tools.offsetHeight;
      let tx = clamp((x0 + x1) / 2 - tw / 2, 8, stage.W - tw - 8);
      let ty = Math.min(y1 + 20, floor);
      if (!jointsEl.hidden) {
        // 擺四肢時工具列移到旁邊，腳上的把手才不會被蓋住
        tx = x1 + 28 + tw <= stage.W - 8 ? x1 + 28 : Math.max(8, x0 - 28 - tw);
        ty = clamp((y0 + y1) / 2 - tools.offsetHeight / 2, top, floor);
      }
      tools.style.transform = `translate(${tx}px, ${ty}px)`;
      if (!jointsEl.hidden) {
        const u = node().model.userData;
        LIMBS.forEach((l, i) => {
          const p = l.end(u).getWorldPosition(_a);
          const s = stage.toScreen(p.x, p.y, p.z);
          jointsEl.children[i].style.transform = `translate(${s.x}px, ${s.y}px)`;
        });
      }
    },
    resize() {},
    undo: () => restore(hIndex - 1),
    redo: () => restore(hIndex + 1),
    canUndo: () => hIndex > 0,
    canRedo: () => hIndex < history.length - 1,
    enter(a) {
      asset = a;
      const project = store.project(a.id);
      if (!project.scene) project.scene = newScene(a.id, project.pose);
      data = project.scene;
      history = [JSON.stringify(data)];
      hIndex = 0;
      sel = null;
      sub = null;
      overlay = false;
      build();
      stage.pitched();
      world.root.visible = true;
      world.load(stage, data);
      renderBar();
      const c = stage.canvas;
      c.addEventListener('pointerdown', onDown);
      c.addEventListener('pointermove', onMove);
      c.addEventListener('pointerup', onUp);
      c.addEventListener('pointercancel', onUp);
      c.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('keydown', onKey);
    },
    leave() {
      world.root.visible = false;
      world.clear();
      pointers.clear();
      action = null;
      const c = stage.canvas;
      c.style.cursor = '';
      c.removeEventListener('pointerdown', onDown);
      c.removeEventListener('pointermove', onMove);
      c.removeEventListener('pointerup', onUp);
      c.removeEventListener('pointercancel', onUp);
      c.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      el.innerHTML = '';
      stage.resetLook();
    },
  };
}
