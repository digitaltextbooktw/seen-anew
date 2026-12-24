/**
 * 接點：零件要接在物件的哪裡。每個素材、每個狀態各有一組，座標是 buildAsset 結果的座標
 * （最長邊 1、底部在 y=0、水平置中）。
 *
 * 先由程式從實際的面算一版（打線找表面），算錯的再用 anchor-fix.js 手動修；
 * 修正用 site_v2/lab/anchors.html 在模型表面上點選產生。
 *
 * 每個接點是 { p: 表面上的點, n: 朝外的方向 }：
 *   face 臉／正面　top 頭頂　back 尾端　bottom 底部　left、right 兩側
 * front 是物件「往前」的水平方向，臉在這一側；兩側、頭頂的位置都跟著它算。
 */
import * as THREE from 'three';
import { ANCHOR_FIX } from './anchor-fix.js';
import { likenessProfile } from './likeness-profiles.js';

export const ANCHOR_NAMES = ['face', 'top', 'back', 'bottom', 'left', 'right'];
export const ANCHOR_LABELS = { face: '臉', top: '頭頂', back: '尾端', bottom: '底部', left: '左側', right: '右側' };

const _ray = new THREE.Raycaster();
const _n = new THREE.Vector3();
const _m = new THREE.Matrix3();

export const anchorKey = (id, pose) => (pose ? `${id}:${pose}` : id);

/** model 裡所有實心的網格（零件外框、透明的東西不算） */
export function solidMeshes(root) {
  const out = [];
  root.traverse((o) => { if (o.isMesh && o.visible && !o.userData.anchorMarker) out.push(o); });
  return out;
}

/** 從 from 往 dir 打線，回傳第一個碰到的表面點和朝外的法線；沒碰到回傳 null */
export function cast(meshes, from, dir) {
  _ray.set(from, dir.clone().normalize());
  const h = _ray.intersectObjects(meshes, false)[0];
  if (!h) return null;
  _n.copy(h.face.normal);
  _m.getNormalMatrix(h.object.matrixWorld);
  _n.applyMatrix3(_m).normalize();
  // 雙面材質從背面打到時法線朝內，翻過來
  if (_n.dot(dir) > 0) _n.negate();
  // color：碰到的那一塊的顏色，從身體長出來的零件（尾巴、耳朵）拿來配色
  return { p: h.point.clone(), n: _n.clone(), color: h.object.material?.color ? '#' + h.object.material.color.getHexString() : null };
}

/** 依 front 算出這組物件的三個方向：前 F、上 U、側 S（右手邊） */
export function frameOf(front) {
  const F = new THREE.Vector3(front[0], 0, front[2]).normalize();
  const U = new THREE.Vector3(0, 1, 0);
  const S = new THREE.Vector3().crossVectors(F, U).normalize();
  return { F, U, S };
}

/** 程式猜的 front：明顯橫躺的物件朝最長的水平邊，其餘朝 +z（對著鏡頭） */
function guessFront(size) {
  const lying = Math.max(size.x, size.z) >= size.y * 1.3;
  if (lying && size.x >= size.z) return [1, 0, 0];
  return [0, 0, 1];
}

/**
 * 算一組接點。model 是 buildAsset 的結果（不能有額外的位移旋轉）。
 * frontOverride：這一次改用別的前方（方盒形的東西變成站著的角色時）。
 * 回傳 { front, size: [長, 高, 寬], center, anchors: { face: { p, n }, ... }, fixed: [手動修過的接點名稱] }
 */
export function computeAnchors(model, id, pose, frontOverride) {
  model.updateMatrixWorld(true);
  const meshes = solidMeshes(model);
  const box = new THREE.Box3();
  meshes.forEach((m) => box.expandByObject(m));
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const fix = ANCHOR_FIX[anchorKey(id, pose)] || ANCHOR_FIX[id] || {};
  const front = frontOverride || fix.front || likenessProfile(id, pose).front || guessFront(size);
  const { F, U, S } = frameOf(front);

  // 物件在 F、S 方向的半長，用外框的角點投影算
  const corners = [];
  for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, 0, z));
  const half = (axis) => Math.max(...corners.map((p) => Math.abs(p.clone().sub(c).dot(axis))));
  let hf = half(F), hs = half(S);
  const H = size.y, far = 3;
  const lying = hf >= H * 0.65; // 橫躺還是直立，看整個外形

  // 本體的中心：外框會被單邊凸出去的東西拉偏（杯子的把手、工廠的煙囪、坐著的人往前伸的腳）。
  // 在幾個高度、幾個位置橫向打線穿過物件，取「兩邊表面的中點」的中位數當本體中心；
  // 中心往哪邊移多少，那個方向的半寬就扣掉多少（凸出去的那一段不算本體）。
  const median = (list) => [...list].sort((p, q) => p - q)[Math.floor(list.length / 2)];
  const scan = (axis, other, ho) => {
    const mids = [], widths = [];
    for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) for (const o of [-0.3, 0, 0.3]) {
      const base = c.clone().addScaledVector(other, o * ho).setY(box.min.y + H * t);
      const a = cast(meshes, base.clone().addScaledVector(axis, far), axis.clone().negate());
      const b = cast(meshes, base.clone().addScaledVector(axis, -far), axis.clone());
      if (!a || !b) continue;
      const pa = a.p.clone().sub(c).dot(axis), pb = b.p.clone().sub(c).dot(axis);
      mids.push((pa + pb) / 2); widths.push(pa - pb);
    }
    return mids.length >= 4 ? { mid: median(mids), half: median(widths) / 2 } : null;
  };
  const bodyF = scan(F, S, hs), bodyS = scan(S, F, hf);
  // 太細的東西（檯燈的桿子、電腦的螢幕）量出來的中點不可靠，維持外框中心
  if (bodyS && Math.abs(bodyS.mid) > 0.04 && bodyS.half > hs * 0.3) { c.addScaledVector(S, bodyS.mid); hs -= Math.abs(bodyS.mid); }
  if (bodyF && Math.abs(bodyF.mid) > 0.04 && bodyF.half > hf * 0.3) { c.addScaledVector(F, bodyF.mid); hf -= Math.abs(bodyF.mid); }

  /** 沿著 dir 往物件打線，試幾個位置，取第一個碰到的 */
  const probe = (dir, starts) => {
    for (const s of starts) {
      const hit = cast(meshes, s.clone().addScaledVector(dir, -far), dir);
      if (hit) return hit;
    }
    return null;
  };
  const at = (f, s, y) => c.clone().addScaledVector(F, f).addScaledVector(S, s).setY(y);
  const ys = (list) => list.map((t) => box.min.y + H * t);

  const anchors = {};
  anchors.face = probe(F.clone().negate(), ys([0.62, 0.5, 0.75, 0.35]).map((y) => at(0, 0, y)));
  anchors.back = probe(F.clone(), ys([0.5, 0.62, 0.35, 0.75]).map((y) => at(0, 0, y)));
  // 頭頂：橫躺的物件偏向頭那一端；正中間打不到（例如甜甜圈的洞）就往旁邊找
  const topF = lying ? [hf * 0.45, hf * 0.25, 0, hf * 0.6] : [0, hf * 0.3, -hf * 0.3, hf * 0.5];
  anchors.top = probe(U.clone().negate(), topF.flatMap((f) => [at(f, 0, box.max.y), at(f, hs * 0.3, box.max.y)]));
  const verts = [];
  const v = new THREE.Vector3();
  for (const m of meshes) {
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) verts.push(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).clone());
  }
  // 底部的中心看「最下面那一段」的範圍，不看整個外框：玉米的葉子、杯子的把手會讓外框偏一邊
  const low = new THREE.Box3();
  for (const p of verts) if (p.y <= box.min.y + H * 0.1) low.expandByPoint(p);
  const lc = low.getCenter(new THREE.Vector3()).setY(box.min.y);
  anchors.bottom = probe(U.clone(), [lc, ...[0, hf * 0.3, -hf * 0.3].flatMap((f) => [at(f, 0, box.min.y), at(f, hs * 0.3, box.min.y)])]);
  anchors.right = probe(S.clone().negate(), ys([0.55, 0.45, 0.7, 0.3]).flatMap((y) => [at(0, 0, y), at(hf * 0.3, 0, y)]));
  anchors.left = probe(S.clone(), ys([0.55, 0.45, 0.7, 0.3]).flatMap((y) => [at(0, 0, y), at(hf * 0.3, 0, y)]));
  // 外側朝向用標準方向（表面的法線可能歪向一邊），零件比較整齊
  const out = { face: F, back: F.clone().negate(), top: U, bottom: U.clone().negate(), right: S, left: S.clone().negate() };
  // 打線都沒碰到（又細又斜的東西）：改用最靠那個方向的頂點
  for (const k of ANCHOR_NAMES) {
    if (anchors[k] || !verts.length) continue;
    let best = verts[0];
    for (const p of verts) if (p.dot(out[k]) > best.dot(out[k])) best = p;
    anchors[k] = { p: best.clone(), n: out[k].clone() };
  }
  for (const k of ANCHOR_NAMES) {
    if (!anchors[k]) anchors[k] = { p: c.clone().addScaledVector(out[k], k === 'top' || k === 'bottom' ? H / 2 : (k === 'left' || k === 'right' ? hs : hf)), n: out[k].clone(), miss: true };
  }
  const fixed = [];
  for (const k of ANCHOR_NAMES) {
    if (fix[k]) {
      anchors[k] = { p: new THREE.Vector3(...fix[k].p), n: new THREE.Vector3(...fix[k].n).normalize() };
      fixed.push(k);
    }
  }
  return { front, frame: { F, U, S }, half: { f: hf, s: hs, h: H }, center: c, box, anchors, fixed, lying };
}
