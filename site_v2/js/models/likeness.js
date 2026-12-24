/**
 * 「像什麼」零件：學生說某個物件像什麼時，在原本的物件上接幾個預先做好的零件（輪子、眼睛、翅膀……）。
 * AI 只挑零件、數量、顏色、大小；位置由這裡算：
 *
 * 1. 從接點（anchors.js：臉、頭頂、尾端、底部、兩側）出發，在旁邊打線找到真正的表面。
 * 2. 每個零件都做成「接合端在原點、往 +Y 長出去」，貼上去時把 +Y 對準表面朝外的方向，再稍微插進去。
 *    零件自己的 +Z 對著表面上的「往上」方向（頂面、底面改對著「往前」），所以耳朵、嘴巴不會轉歪。
 * 3. 打線沒碰到表面的那一個就不接，寧可少一個也不要浮在半空中。
 * 4. 會改變外形的零件（屋頂）先接，後面的零件（煙囪）接在新的外形上。
 */
import * as THREE from 'three';
import { G, box, cyl, ball, cone, torus, tube, extrude, put, rod } from './kit.js';
import { LIKENESS_PARTS, LIKENESS_SIZES } from './likeness-parts.js';
import { computeAnchors, solidMeshes, cast } from './anchors.js';
import { likenessProfile, resolveParts } from './likeness-profiles.js';

export { allowedParts } from './likeness-profiles.js';

export { LIKENESS_PARTS, LIKENESS_PART_IDS, LIKENESS_SIZES } from './likeness-parts.js';

const PI = Math.PI;
const SHAPERS = ['roof']; // 會改變外形、要先接的零件
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 物件身上面積最大的顏色，零件沒有指定顏色時拿來配色 */
function bodyColor(root) {
  const area = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material?.color) return;
    const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    const key = '#' + o.material.color.getHexString();
    area.set(key, (area.get(key) || 0) + b.x * b.y + b.y * b.z + b.x * b.z);
  });
  return [...area].sort((a, b) => b[1] - a[1])[0]?.[0] || '#cccccc';
}

function shade(hex, amount) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, clamp(hsl.l + amount, 0.08, 0.95));
  return '#' + c.getHexString();
}

const _mat = new THREE.Matrix4();

/** 零件的 +Y 對準 n、+Z 對準 ref 在表面上的投影，原點放在 p 往內 embed 的地方 */
function place(obj, p, n, ref, fallbackRef, embed = 0) {
  const y = n.clone().normalize();
  let z = ref.clone().addScaledVector(y, -ref.dot(y));
  if (z.lengthSq() < 1e-4) z = fallbackRef.clone().addScaledVector(y, -fallbackRef.dot(y));
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  _mat.makeBasis(x, y, z);
  obj.quaternion.setFromRotationMatrix(_mat);
  obj.position.copy(p).addScaledVector(y, -embed);
  return obj;
}

/** 在 -1 到 1 之間均勻取 n 個位置 */
const spread = (n) => (n === 1 ? [0] : Array.from({ length: n }, (_, i) => -1 + (2 * i) / (n - 1)));

/**
 * 在 model（buildAsset 的結果：最長邊 1、底部在 y=0）上接零件。
 * recipe：{ parts: [{ id, count, color, size }] }；認不得的零件直接略過。
 * force：true 時不管這個素材適不適合，全部照接（檢查頁用）
 * ground：false 時不把整組抬到地面上（接點檢查頁要保持原本的座標）
 * 回傳 { placed: 接上的件數, dropped: 打線沒碰到表面而略過的件數 }
 */
export function addLikeness(model, recipe, { ground = true, force = false } = {}) {
  const { assetId, pose } = model.userData;
  const wanted = (recipe?.parts || []).filter((p) => LIKENESS_PARTS[p.id]);
  const parts = (force ? wanted : resolveParts(assetId, pose, wanted))
    .sort((a, b) => SHAPERS.includes(b.id) - SHAPERS.includes(a.id));
  const report = { placed: 0, dropped: 0 };
  if (!parts.length) return report;

  const P = likenessProfile(assetId, pose);
  const A = computeAnchors(model, assetId, pose);
  const { F, U, S } = A.frame;
  const { f: hf, s: hs, h: H } = A.half;
  const minY = A.box.min.y;
  const meshes = solidMeshes(model);
  const base = bodyColor(model);
  const dark = shade(base, -0.25);
  const out = G();
  out.userData.likeness = true;
  model.add(out);

  // 每個接點在表面上的兩個切線方向，打線時沿著它們偏移
  const tangents = { face: [S, U], back: [S, U], top: [F, S], bottom: [F, S], left: [F, U], right: [F, U] };
  const outward = { face: F, back: F.clone().negate(), top: U, bottom: U.clone().negate(), right: S, left: S.clone().negate() };
  /** 接點 k 沿切線偏移 (a, b) 之後，往物件打線找表面；沒碰到回傳 null */
  const surf = (k, a = 0, b = 0) => {
    const anchor = A.anchors[k], [t1, t2] = tangents[k], o = outward[k];
    const from = anchor.p.clone().addScaledVector(t1, a).addScaledVector(t2, b).addScaledVector(o, 2);
    const hit = cast(meshes, from, o.clone().negate());
    // 又細又斜的東西從正中間打不到：接點本身就在表面上，直接用它
    return hit || (!a && !b && !anchor.miss ? { p: anchor.p.clone(), n: o.clone() } : null);
  };
  /** 兩側、正面在高度 y 打線；沒碰到就往接點的高度移，再試幾次 */
  const surfAtY = (k, a, y) => {
    for (let i = 0; i < 4; i++) {
      const yy = y + (A.anchors[k].p.y - y) * (i / 3);
      const h = surf(k, a, yy - A.anchors[k].p.y);
      if (h) return h;
    }
    return null;
  };
  const stick = (obj, hit, n, ref, embed) => {
    if (!hit) { report.dropped++; return false; }
    out.add(place(obj, hit.p, n, ref, F, embed));
    report.placed++;
    return true;
  };
  const blend = (a, b, t) => a.clone().multiplyScalar(1 - t).addScaledVector(b, t).normalize();
  const sideways = (side) => S.clone().multiplyScalar(side);

  // 頭：人物用模型自己記的頭，其他素材用設定檔的 head；耳朵、角、觸角、眼睛照頭的位置和大小放
  let head = null;
  const headObj = model.children[0]?.userData?.head;
  if (headObj) {
    // 人物的頭頂記號：位置在頭頂，r 是頭圍半徑（模型原始單位）
    const r = (headObj.userData.r / 0.95) * headObj.getWorldScale(new THREE.Vector3()).x;
    head = { c: headObj.getWorldPosition(new THREE.Vector3()).addScaledVector(U, -r * 0.6), w: r * 2 };
  } else if (P.head) {
    head = { c: A.center.clone().addScaledVector(F, P.head.f * hf).addScaledVector(S, (P.head.s || 0) * hs).setY(minY + H * P.head.y), w: P.head.w };
  }
  const headW = head ? head.w : Math.min(H, hs * 2);
  /** 頭頂往旁邊偏 s 的表面點 */
  const topHit = (s) => (head
    ? cast(meshes, head.c.clone().addScaledVector(S, s).setY(A.box.max.y + 2), U.clone().negate())
    : surf('top', 0, s));
  /** 臉上偏 (s, y) 的表面點 */
  const faceHit = (s, y) => (head
    ? cast(meshes, head.c.clone().addScaledVector(S, s).addScaledVector(U, y).addScaledVector(F, 2), F.clone().negate())
    : surfAtY('face', s, minY + H * (P.faceY ?? 0.62) + y));

  for (const part of parts) {
    const def = LIKENESS_PARTS[part.id];
    const k = LIKENESS_SIZES[part.size] || 1;
    const picked = /^#[0-9a-f]{6}$/i.test(part.color || '') ? part.color : '';
    const color = picked || def.color || dark;
    const tint = picked || base; // 身體延伸出來的部位（耳朵、尾巴）預設跟身體同色
    // 沒指定數量：腳在直立的東西上預設兩隻、橫躺的四隻，其餘取中間的選項
    const auto = part.id === 'legs' ? (A.lying ? 4 : 2) : def.count?.[Math.floor(def.count.length / 2)];
    const n = def.count ? (def.count.includes(part.count) ? part.count : auto) : 1;

    switch (part.id) {
      case 'wheels': {
        const r = clamp(Math.min(H * 0.32, hf * 0.34), 0.06, 0.2) * k;
        for (const f of spread(n / 2)) for (const side of ['left', 'right']) {
          const g = G();
          g.add(put(cyl(r, r, r * 0.5, color, 14), 0, r * 0.25, 0), put(cyl(r * 0.45, r * 0.45, r * 0.54, '#c9d1d6', 8), 0, r * 0.27, 0));
          stick(g, surfAtY(side, f * hf * 0.62, minY + r * 0.3), outward[side], U, r * 0.04);
        }
        break;
      }
      case 'headlights': {
        const s = clamp(Math.min(H, hs * 2) * 0.22, 0.045, 0.11) * k;
        for (const side of [-1, 1]) {
          const g = G(); g.add(put(box(s * 1.3, s * 0.4, s, color), 0, s * 0.15, 0));
          stick(g, surfAtY('face', side * hs * 0.55, minY + H * 0.35), F, U, 0);
        }
        break;
      }
      case 'windows': {
        const w = (hf * 1.4) / n, h = H * 0.28 * k;
        for (const f of spread(n)) for (const side of ['left', 'right']) {
          const g = G(); g.add(put(box(w * 0.8, 0.014, h, color, 0.004), 0, 0.004, 0));
          stick(g, surfAtY(side, f * (hf * 0.7 - w / 2), minY + H * 0.66), outward[side], U, 0);
        }
        break;
      }
      case 'eyes': {
        const e = clamp(headW * 0.2, 0.03, 0.11) * k;
        const gap = Math.min(hs * 0.45, e * 1.25);
        for (const side of [-1, 1]) {
          // 又扁又長的東西：眼睛貼在寬的兩面、靠近頭那一端
          const flat = P.face === 'side';
          const hit = flat ? surfAtY(side < 0 ? 'left' : 'right', hf * 0.6, minY + H * (P.faceY ?? 0.62)) : faceHit(side * gap, 0);
          const g = G();
          g.add(put(ball(e, color, 1), 0, e * 0.55, 0, 0, 0, 0, 1, 0.7, 1), put(ball(e * 0.55, '#26292d', 1), 0, e * 0.95, 0, 0, 0, 0, 1, 0.6, 1));
          stick(g, hit, flat ? sideways(side) : (hit ? blend(hit.n, F, 0.5) : F), U, e * 0.15);
        }
        break;
      }
      case 'mouth': {
        const r = clamp(headW * 0.13, 0.02, 0.08) * k;
        const hit = P.face === 'side' ? surf('face', 0, 0) : faceHit(0, -r * 2.6);
        const g = G();
        // 弧線躺在表面上，開口朝上
        g.add(put(torus(r, r * 0.22, color, 6, 12, PI), 0, r * 0.12, r * 0.4, -PI / 2, 0, 0));
        stick(g, hit, hit ? blend(hit.n, F, 0.5) : F, U, 0);
        break;
      }
      case 'roundEars':
      case 'pointyEars': {
        const e = clamp(headW * 0.32, 0.04, 0.18) * k;
        for (const side of [-1, 1]) {
          const g = G();
          if (part.id === 'roundEars') {
            g.add(put(ball(e, tint, 1), 0, e * 0.7, 0, 0, 0, 0, 1, 1, 0.45), put(ball(e * 0.6, shade(tint, 0.2), 1), 0, e * 0.75, e * 0.2, 0, 0, 0, 1, 1, 0.35));
          } else {
            g.add(put(cone(e * 0.7, e * 1.7, tint, 4), 0, e * 0.75, 0, 0, PI / 4, 0, 1, 1, 0.55));
          }
          stick(g, topHit(side * Math.min(head ? head.w * 0.32 : hs * 0.6, e * 1.1)), blend(U, sideways(side), 0.25), F, e * 0.15);
        }
        break;
      }
      case 'horns': {
        const e = clamp(headW * 0.3, 0.035, 0.16) * k;
        for (const side of [-1, 1]) {
          const g = G(); g.add(put(cone(e * 0.4, e * 1.8, color, 8), 0, e * 0.8, 0));
          stick(g, topHit(side * Math.min(head ? head.w * 0.3 : hs * 0.55, e * 1.1)), blend(U, sideways(side), 0.35), F, e * 0.1);
        }
        break;
      }
      case 'antenna': {
        const len = clamp((head ? head.w * 1.1 : H * 0.5), 0.07, 0.26) * k;
        for (const side of [-1, 1]) {
          const g = G(); const end = [0, len, len * 0.2];
          g.add(rod([0, -0.01, 0], end, len * 0.045, color), put(ball(len * 0.12, '#f4c542', 1), ...end));
          stick(g, topHit(side * Math.min(head ? head.w * 0.2 : hs * 0.35, 0.07)), blend(U, sideways(side), 0.35), F, 0);
        }
        break;
      }
      case 'legs': {
        const len = clamp(H * 0.5, 0.08, 0.28) * k, r = clamp(Math.min(hf, hs) * 0.12, 0.018, 0.05) * k;
        const lc = picked || dark;
        const spots = n === 2 ? [[0, -0.45], [0, 0.45]] : [[-0.6, -0.55], [-0.6, 0.55], [0.6, -0.55], [0.6, 0.55]];
        for (const [ff, ss] of spots) {
          // 底面是圓的或很窄時，外側打不到：往中間靠再試
          let hit = null;
          for (const t of [1, 0.7, 0.45, 0.25]) { hit = surf('bottom', ff * hf * t, ss * hs * t); if (hit) break; }
          // 腳一律垂直往下，長度要能碰到地面（例如棉花糖的棍子比身體低）
          const l = hit ? Math.max(len, hit.p.y - minY + len * 0.35) : len;
          const g = G();
          g.add(put(cyl(r * 0.9, r, l, lc, 8), 0, l / 2, 0), put(box(r * 2.2, r * 1.1, r * 2.6, shade(lc, -0.15)), 0, l - r * 0.5, r * 0.4));
          stick(g, hit, U.clone().negate(), F, r);
        }
        break;
      }
      case 'arms': {
        const len = clamp(H * 0.6, 0.15, 0.35) * k, r = clamp(len * 0.1, 0.02, 0.035);
        const ac = picked || dark;
        for (const side of ['left', 'right']) {
          const g = G(); const end = [0, len * 0.75, -len * 0.55];
          g.add(rod([0, -r, 0], end, r, ac), put(ball(r * 2, ac, 1), ...end));
          stick(g, surfAtY(side, 0, minY + H * (P.bodyY ?? 0.55)), outward[side], U, r);
        }
        break;
      }
      case 'tail': {
        const len = clamp(Math.max(hf * 2, H) * 0.35, 0.12, 0.35) * k;
        const g = G();
        g.add(tube([[0, -0.01, 0], [0, len * 0.45, len * 0.2], [0, len * 0.6, len * 0.7], [0, len * 0.4, len]], clamp(len * 0.07, 0.012, 0.03), tint));
        stick(g, surf('back', 0, H * 0.05), F.clone().negate(), U, 0);
        break;
      }
      case 'wings': {
        const s = clamp(Math.max(hf * 2, H) * 0.6, 0.26, 0.5) * k;
        for (const side of ['left', 'right']) {
          const g = G(), tilt = G();
          tilt.add(put(ball(s * 0.5, color, 1), 0, s * 0.5, 0, 0, 0, 0, 1.1, 1, 0.18),
            put(ball(s * 0.33, shade(color, -0.08), 1), -s * 0.18, s * 0.36, -s * 0.06, 0, 0, 0, 1, 1, 0.15));
          tilt.rotation.x = 0.7; // 往上張開
          g.add(tilt);
          if (P.wings === 'back') {
            // 站著的人：翅膀從背後長出來，往兩邊張開
            const sgn = side === 'left' ? -1 : 1;
            stick(g, surfAtY('back', sgn * hs * 0.25, minY + H * (P.bodyY ?? 0.68)), blend(F.clone().negate(), sideways(sgn), 0.65), U, s * 0.05);
          } else stick(g, surfAtY(side, 0, minY + H * (P.bodyY ?? 0.68)), outward[side], U, s * 0.05);
        }
        break;
      }
      case 'fins': {
        const s = clamp(Math.max(H, hs * 2) * 0.8, 0.18, 0.4) * k;
        const fc = picked || shade(base, -0.12);
        const tail = G();
        for (const side of [-1, 1]) tail.add(put(cone(s * 0.35, s, fc, 4), 0, s * 0.45, side * s * 0.28, side * 0.6, 0, 0, 0.3, 1, 1));
        stick(tail, surf('back', 0, 0), F.clone().negate(), U, s * 0.08);
        const dorsal = G();
        dorsal.add(put(cone(s * 0.4, s * 0.7, fc, 4), 0, s * 0.3, 0, -0.35, 0, 0, 0.25, 1, 1));
        stick(dorsal, surf('top', 0, 0), U, F, s * 0.05);
        break;
      }
      case 'propeller': {
        const s = clamp(hf * 1.1, 0.2, 0.5) * k;
        const g = G();
        g.add(put(cyl(0.015, 0.015, s * 0.24, '#5a6168', 6), 0, s * 0.12, 0),
          put(box(s, 0.012, s * 0.1, color, 0.004), 0, s * 0.24, 0, 0, 0.4, 0),
          put(box(s, 0.012, s * 0.1, color, 0.004), 0, s * 0.24, 0, 0, 0.4 + PI / 2, 0));
        stick(g, surf('top', 0, 0), U, F, 0.005);
        break;
      }
      case 'flame': {
        // 橫躺的往後噴，直立的（火箭）往下噴
        const s = clamp(Math.min(A.lying ? H : hf * 2, hs * 2) * 1.1, 0.15, 0.35) * k;
        const g = G();
        g.add(put(cone(s * 0.45, s * 1.3, color, 8), 0, s * 0.6, 0), put(cone(s * 0.25, s * 0.8, '#fbd764', 8), 0, s * 0.35, 0));
        if (A.fixed.includes('back')) stick(g, { p: A.anchors.back.p }, A.anchors.back.n, U, s * 0.05); // 手動標過尾端：照標的方向噴
        else if (A.lying) stick(g, surf('back', 0, 0), F.clone().negate(), U, s * 0.05);
        else stick(g, surf('bottom', 0, 0), U.clone().negate(), F, s * 0.05);
        break;
      }
      case 'sail': {
        const h = clamp(hf * 1.4, 0.25, 0.7) * k;
        const g = G();
        g.add(put(cyl(0.012, 0.012, h, '#8a6a4a', 6), 0, h / 2, 0));
        // 帆面在「往上」和「往前」構成的平面上
        g.add(put(extrude([[0, 0], [h * 0.55, 0], [0, h * 0.85]], 0.01, color), 0, h * 0.12, 0.015, 0, -PI / 2, 0));
        stick(g, surf('top', 0, 0), U, F, 0.01);
        break;
      }
      case 'leaves': {
        const s = clamp(Math.max(hf * 2, H) * 0.22, 0.06, 0.16) * k;
        const g = G();
        g.add(put(cyl(0.012, 0.016, s * 0.6, '#7a5a3a', 6), 0, s * 0.3, 0));
        for (const side of [-1, 1]) g.add(put(ball(s * 0.5, color, 1), side * s * 0.45, s * 0.55, 0, 0, 0, -side * 0.6, 1, 0.3, 0.35));
        stick(g, surf('top', 0, 0), U, F, 0.01);
        break;
      }
      case 'chimney': {
        const s = clamp(Math.min(H, hf * 2) * 0.3, 0.06, 0.16) * k;
        const g = G();
        g.add(put(box(s * 0.6, s * 1.4, s * 0.6, color), 0, s * 0.5, 0));
        [0, 1, 2].forEach((i) => g.add(put(ball(s * (0.25 + i * 0.08), '#e7e9ec', 1), 0, s * (1.45 + i * 0.4), -i * s * 0.2)));
        stick(g, surf('top', -hf * 0.45, -hs * 0.4), U, F, s * 0.3);
        break;
      }
      case 'roof': {
        const h = clamp(Math.min(hs, hf) * 1.0, 0.12, 0.4) * k, over = hs * 0.16;
        const r = extrude([[-hs - over, 0], [hs + over, 0], [0, h]], hf * 2.16, color);
        r.position.set(A.center.x, A.box.max.y - 0.005, A.center.z);
        r.rotation.y = Math.atan2(F.x, F.z);
        out.add(r); report.placed++;
        r.updateMatrixWorld(true);
        meshes.push(r); // 後面的零件接在屋頂上
        break;
      }
      case 'spikes': {
        const s = clamp(Math.min(H, hs * 2) * 0.22, 0.04, 0.1) * k;
        const sc = picked || shade(base, -0.18);
        const count = Math.max(3, Math.round((hf * 1.6) / (s * 1.4)));
        for (const f of spread(count)) {
          const g = G(); g.add(put(cone(s * 0.45, s * 1.2, sc, 5), 0, s * 0.5, 0));
          stick(g, surf('top', f * hf * 0.8, 0), U, F, s * 0.1);
        }
        break;
      }
      case 'petals': {
        // 一圈花瓣在物件後面，從身體邊緣往外長
        const R = Math.max(H / 2, hs) * 0.85, s = clamp(R * 0.6, 0.08, 0.3) * k;
        const mid = A.center.clone().setY(minY + H / 2).addScaledVector(F, -hf * 0.3);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * PI * 2, dir = S.clone().multiplyScalar(Math.cos(a)).addScaledVector(U, Math.sin(a));
          const g = G(); g.add(put(ball(s, color, 1), 0, s * 0.9, 0, 0, 0, 0, 0.6, 1, 0.25));
          out.add(place(g, mid.clone().addScaledVector(dir, R * 0.85), dir, F, U, 0));
        }
        report.placed++;
        break;
      }
      case 'tentacles': {
        const len = clamp(H * 0.8, 0.15, 0.45) * k, r = clamp(Math.min(hf, hs) * 0.09, 0.012, 0.03);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * PI * 2;
          const hit = surf('bottom', Math.cos(a) * hf * 0.55, Math.sin(a) * hs * 0.55);
          const l = hit ? Math.max(len, hit.p.y - minY + len * 0.3) : len;
          const g = G();
          g.add(tube([[0, -0.01, 0], [l * 0.1, l * 0.35, 0], [-l * 0.05, l * 0.7, 0], [l * 0.12, l, 0]], r, tint));
          stick(g, hit, U.clone().negate(), S.clone().multiplyScalar(Math.cos(a)).addScaledVector(F, -Math.sin(a)), r * 0.5);
        }
        break;
      }
    }
  }

  // 輪子、腳、觸手會伸到地面以下：整組往上抬，讓最低點落在地上
  model.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(model);
  if (ground && all.min.y < -1e-4) model.children.forEach((o) => { o.position.y -= all.min.y; });
  return report;
}
