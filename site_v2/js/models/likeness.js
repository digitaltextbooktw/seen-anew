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
import { G } from './kit.js';
import { LIKENESS_PARTS, LIKENESS_SIZES } from './likeness-parts.js';
import * as art from './likeness-art.js';
import { computeAnchors, solidMeshes, cast } from './anchors.js';
import { likenessProfile, resolveParts } from './likeness-profiles.js';

export { allowedParts } from './likeness-profiles.js';

export { LIKENESS_PARTS, LIKENESS_PART_IDS, LIKENESS_SIZES } from './likeness-parts.js';

const PI = Math.PI;
const SHAPERS = ['roof']; // 會改變外形、要先接的零件
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 物件身上每種顏色占的面積；面積最大的那個顏色，零件沒有指定顏色時拿來配色 */
function colorAreas(root) {
  const area = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material?.color) return;
    const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    const key = '#' + o.material.color.getHexString();
    area.set(key, (area.get(key) || 0) + b.x * b.y + b.y * b.z + b.x * b.z);
  });
  return area;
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
  // 方盒形的東西（菜瓜布、橡皮擦）平常頭在長邊的一端，像車、像四隻腳的動物；
  // 只加臉和手腳、像一個站著的角色時（海綿寶寶、機器人、一張臉），臉改放在最寬、對著鏡頭的那一面
  const BODY = ['wheels', 'headlights', 'windows', 'tail', 'fins', 'spikes', 'flame', 'rocketFins', 'planeWings', 'sail', 'roof', 'chimney', 'propeller', 'roundEars', 'pointyEars', 'horns', 'tentacles'];
  const standing = P.upright && parts.some((x) => ['eyes', 'mouth', 'beak'].includes(x.id))
    && !parts.some((x) => BODY.includes(x.id) || (x.id === 'legs' && x.count !== 2));
  const A = computeAnchors(model, assetId, pose, standing ? [0, 0, 1] : undefined);
  const { F, U, S } = A.frame;
  const { f: hf, s: hs, h: H } = A.half;
  const minY = A.box.min.y;
  const meshes = solidMeshes(model);
  const areas = colorAreas(model);
  const base = [...areas].sort((a, b) => b[1] - a[1])[0]?.[0] || '#cccccc';
  const dark = shade(base, -0.25);
  const out = G();
  out.userData.likeness = true;
  model.add(out);

  // 每個接點在表面上的兩個切線方向，打線時沿著它們偏移
  const tangents = { face: [S, U], back: [S, U], top: [F, S], bottom: [F, S], left: [F, U], right: [F, U] };
  const outward = { face: F, back: F.clone().negate(), top: U, bottom: U.clone().negate(), right: S, left: S.clone().negate() };
  /** 接點 k 沿切線偏移 (a, b) 之後，往物件打線找表面；沒碰到回傳 null */
  // 偏移從哪裡算起：手動標的接點、底部（最下面那一段的中心）用接點本身；
  // 其餘用本體的中心線，輪子、窗戶、刺才會前後對稱（頭頂的接點偏向頭那一端，只給耳朵、角這些頭上的零件用）
  const origin = {};
  for (const k of Object.keys(tangents)) {
    const p = A.anchors[k].p;
    origin[k] = A.fixed.includes(k) || k === 'bottom' ? p.clone()
      : A.center.clone().setY(p.y).addScaledVector(outward[k], k === 'top' ? 0 : p.clone().sub(A.center).dot(outward[k]));
  }
  const surfFrom = (start, k, a, b) => {
    const [t1, t2] = tangents[k], o = outward[k];
    return cast(meshes, start.clone().addScaledVector(t1, a).addScaledVector(t2, b).addScaledVector(o, 2), o.clone().negate());
  };
  /** 接點 k 沿切線偏移 (a, b) 之後，往物件打線找表面；沒碰到回傳 null。atAnchor：從接點本身算起 */
  const surf = (k, a = 0, b = 0, atAnchor = false) => {
    const anchor = A.anchors[k], o = outward[k];
    const hit = surfFrom(atAnchor ? anchor.p : origin[k], k, a, b) || (!a && !atAnchor ? surfFrom(anchor.p, k, a, b) : null);
    // 又細又斜的東西從正中間打不到：接點本身就在表面上，直接用它
    return hit || (!a && !b && !anchor.miss ? { p: anchor.p.clone(), n: o.clone() } : null);
  };
  /** 從正下方往上打線，位置從本體的中心線算起（腳、觸手用；底部接點是最低那一段的中心，甜甜圈、攤開的書會偏到一邊） */
  const under = (a, b) => {
    // 線剛好打在兩片三角形的接縫上會穿過去（甜甜圈正中間那一圈）：旁邊再打兩條，取最低的那個
    let best = null;
    for (const e of [0, 0.007, -0.007]) {
      const h = cast(meshes, A.center.clone().setY(minY - 2).addScaledVector(F, a + e).addScaledVector(S, b + e), U);
      if (h && (!best || h.p.y < best.p.y)) best = h;
    }
    return best;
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
  /**
   * 扁平的零件（窗戶、車燈）要整片貼在表面上：四個角都要打得到表面，而且四個角和中心大致在同一個平面上。
   * 表面是斜的就順著斜面貼；彎得太厲害就縮小再試，還是貼不平就回傳 null（不接）。
   * 回傳 { p, n, scale }：貼的位置、朝外的方向、縮小的比例。
   */
  const flatSpot = (k, a, y, w, h) => {
    const center = surfAtY(k, a, y);
    if (!center) return null;
    const [t1] = tangents[k], o = outward[k], b0 = center.p.y - A.anchors[k].p.y;
    for (const scale of [1, 0.75, 0.55]) {
      const dx = (w * scale) / 2, dy = (h * scale) / 2;
      const corners = [[-dx, -dy], [dx, -dy], [dx, dy], [-dx, dy]].map(([u, v]) => surf(k, a + u, b0 + v));
      if (corners.some((c) => !c)) continue;
      const [bl, br, tr, tl] = corners.map((c) => c.p);
      // 四個角決定的平面
      const n = new THREE.Vector3().crossVectors(br.clone().add(tr).sub(bl).sub(tl), tl.clone().add(tr).sub(bl).sub(br)).normalize();
      if (n.dot(o) < 0) n.negate();
      if (n.dot(o) < 0.6) continue; // 斜得太厲害，已經不算這一面
      const mid = bl.clone().add(br).add(tr).add(tl).multiplyScalar(0.25);
      const offs = [...corners.map((c) => c.p), center.p].map((q) => q.clone().sub(mid).dot(n));
      const tol = Math.max(0.008, Math.max(w, h) * scale * 0.07);
      if (Math.max(...offs) - Math.min(...offs) > tol) continue;
      // 放在最凸的那一點的高度，整片都不會陷進去
      return { p: mid.addScaledVector(n, Math.max(...offs)), n, scale };
    }
    return null;
  };
  const stick = (obj, hit, n, ref, embed) => {
    if (!hit) { report.dropped++; return false; }
    out.add(place(obj, hit.p, n, ref, F, P.thin ? Math.min(embed, 0) : embed)); // 薄殼的東西（空碗）零件不插進去，才不會從另一面穿出來
    report.placed++;
    return true;
  };
  /** 成對、成組的零件：有一個接不上就整組不接，才不會只剩一邊。items 每一項是 [零件, 表面點, 朝外方向, 參考方向, 插進去多深] */
  const stickAll = (items) => {
    if (items.some((it) => !it[1])) { report.dropped += items.length; return false; }
    items.forEach((it) => stick(...it));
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
    : surf('top', 0, s, true));
  /** 臉上偏 (s, y) 的表面點 */
  const faceHit = (s, y) => (head
    ? cast(meshes, head.c.clone().addScaledVector(S, s).addScaledVector(U, y).addScaledVector(F, 2), F.clone().negate())
    : surfAtY('face', s, minY + H * (P.faceY ?? 0.62) + y));

  for (const part of parts) {
    const def = LIKENESS_PARTS[part.id];
    const k = LIKENESS_SIZES[part.size] || 1;
    const picked = !def.fixedColor && /^#[0-9a-f]{6}$/i.test(part.color || '') ? part.color : '';
    const color = picked || def.color || dark;
    const tint = picked || base; // 身體延伸出來的部位（耳朵、尾巴）預設跟身體同色
    // 沒指定數量：腳在直立的東西上預設兩隻、橫躺的四隻，其餘取中間的選項
    const auto = part.id === 'legs' ? (A.lying ? 4 : 2) : def.count?.[Math.floor(def.count.length / 2)];
    const n = def.count ? (def.count.includes(part.count) ? part.count : auto) : 1;

    switch (part.id) {
      case 'wheels': {
        const r = clamp(Math.min(H * 0.32, hf * 0.34), 0.06, 0.2) * k;
        for (const f of spread(n / 2)) {
          stickAll(['left', 'right'].map((side) => [art.wheel(r, color), surfAtY(side, f * hf * 0.62, minY + r * 0.3), outward[side], U, r * 0.04]));
        }
        break;
      }
      case 'headlights': {
        const s = clamp(Math.min(H, hs * 2) * 0.22, 0.045, 0.11) * k;
        const spots = [-1, 1].map((side) => flatSpot('face', side * hs * 0.55, minY + H * 0.35, s * 1.3, s));
        // 兩顆一樣大：一邊要縮小才貼得平，另一邊跟著縮
        const sc = Math.min(...spots.map((spot) => spot?.scale ?? 1));
        stickAll(spots.map((spot) => [art.headlight(s * sc, color), spot, spot?.n ?? F, U, 0]));
        break;
      }
      case 'windows': {
        const w = (hf * 1.4) / n, h = H * 0.28 * k;
        for (const f of spread(n)) {
          const spots = ['left', 'right'].map((side) => [side, flatSpot(side, f * (hf * 0.7 - w / 2), minY + H * 0.66, w * 0.8, h)]);
          const sc = Math.min(...spots.map(([, spot]) => spot?.scale ?? 1));
          stickAll(spots.map(([side, spot]) => [art.windowPane(w * 0.8 * sc, h * sc, color), spot, spot?.n ?? outward[side], U, 0]));
        }
        break;
      }
      case 'eyes': {
        const e = clamp(headW * 0.2, 0.03, 0.11) * k;
        const gap = Math.min(hs * 0.45, e * 1.25);
        // 又扁又長的東西：眼睛貼在寬的兩面、靠近頭那一端
        const flat = P.face === 'side';
        stickAll([-1, 1].map((side) => {
          const hit = flat ? surfAtY(side < 0 ? 'left' : 'right', hf * 0.6, minY + H * (P.faceY ?? 0.62)) : faceHit(side * gap, 0);
          // 眼球底部比接合點低一點：薄殼的東西往外挪同樣的距離
          return [art.eye(e, color), hit, flat ? sideways(side) : (hit ? blend(hit.n, F, 0.5) : F), U, e * (P.thin ? -0.15 : 0.15)];
        }));
        break;
      }
      case 'mouth': {
        const r = clamp(headW * 0.13, 0.02, 0.08) * k;
        const hit = P.face === 'side' ? surf('face', 0, 0) : faceHit(0, -r * 2.6);
        stick(art.mouth(r, color), hit, hit ? blend(hit.n, F, 0.5) : F, U, 0);
        break;
      }
      case 'roundEars':
      case 'pointyEars': {
        const e = clamp(headW * 0.32, 0.04, 0.18) * k;
        // 沒指定顏色時，跟接上去的那一塊同色（頭髮、毛皮、吐司邊）；兩邊碰到的顏色不同（一邊剛好在蘋果的葉子上）就用身體上面積大的那個
        const earHits = [-1, 1].map((side) => topHit(side * Math.min(head ? head.w * 0.32 : hs * 0.6, e * 1.1)));
        const earColors = earHits.map((h) => h?.color).filter(Boolean).sort((a, b) => (areas.get(b) || 0) - (areas.get(a) || 0));
        stickAll([-1, 1].map((side, i) => {
          const hit = earHits[i];
          const ec = picked || (P.earColor === 'body' ? tint : earColors[0]) || tint;
          const g = part.id === 'roundEars' ? art.roundEar(e, ec, shade(ec, 0.2)) : art.pointyEar(e, ec, shade(ec, 0.2));
          return [g, hit, blend(U, sideways(side), 0.25), F, e * 0.15];
        }));
        break;
      }
      case 'horns': {
        const e = clamp(headW * 0.3, 0.035, 0.16) * k;
        if (n === 1) {
          // 獨角獸：一支比較大的角，在頭頂正中間、稍微往前
          stick(art.horn(e * 1.3, color), topHit(0), blend(U, F, 0.2), F, e * 0.15);
          break;
        }
        stickAll([-1, 1].map((side) => [art.horn(e, color), topHit(side * Math.min(head ? head.w * 0.3 : hs * 0.55, e * 1.1)), blend(U, sideways(side), 0.35), F, e * 0.1]));
        break;
      }
      case 'halo': {
        // 光環浮在頭頂上方，這是唯一刻意懸空的零件
        const r = clamp(headW * 0.42, 0.05, 0.2) * k;
        stick(art.halo(r, color), topHit(0), U, F, 0);
        break;
      }
      case 'beak': {
        const e = clamp(headW * 0.2, 0.03, 0.11) * k;
        const hit = faceHit(0, -e * 1.5);
        stick(art.beak(e, color), hit, hit ? blend(hit.n, F, 0.6) : F, U, e * 0.25);
        break;
      }
      case 'antenna': {
        const len = clamp((head ? head.w * 1.1 : H * 0.5), 0.07, 0.26) * k;
        stickAll([-1, 1].map((side) => [art.antenna(len, color), topHit(side * Math.min(head ? head.w * 0.2 : hs * 0.35, 0.07)), blend(U, sideways(side), 0.35), F, 0]));
        break;
      }
      case 'legs': {
        const len = clamp(H * 0.5, 0.08, 0.28) * k, r = clamp(Math.min(hf, hs) * 0.12, 0.018, 0.05) * k;
        const lc = picked || dark;
        const TWO = [[0, -0.45], [0, 0.45]];
        const spotsFor = (m) => (m === 2 ? TWO : (m === 6 ? [-0.68, 0, 0.68] : [-0.6, 0.6]).flatMap((f) => [[f, -0.55], [f, 0.55]]));
        // 底面是圓的或很窄時，外側打不到：整組一起往中間靠再試，左右才會對稱
        // 腳要接在靠近底部的地方：上寬下窄的東西（珍珠奶茶、玉米）外側會打到上半身，也要往中間靠
        // 都不夠低就用接得最低的那一組（斜靠著的手機）；中間有洞的（甜甜圈）再試左右拉開一點
        const top = (hs_) => Math.max(...hs_.map((h) => h.p.y));
        const low = (hs_) => top(hs_) - minY < H * 0.3;
        const find = (spots) => {
          let best = null;
          for (const [tf, ts] of [[1, 1], [0.7, 0.7], [0.45, 0.45], [0.25, 0.25], [0.12, 0.12], [0.5, 1.3], [1, 1.5]]) {
            const tryHits = spots.map(([ff, ss]) => under(ff * hf * tf, ss * hs * ts));
            if (!tryHits.every(Boolean)) continue;
            if (!best || top(tryHits) < top(best) - 1e-3) best = tryHits;
            if (low(tryHits)) break;
          }
          return best;
        };
        // 六隻接不齊就改四隻，再不行兩隻；底部很窄（玉米的梗）腳只能擠在上半身旁邊時也減少
        let hits = null;
        for (const m of [6, 4, 2].filter((x) => x <= n)) {
          const tryHits = find(spotsFor(m));
          if (tryHits && (!hits || top(tryHits) < top(hits) - 1e-3)) hits = tryHits;
          if (hits && top(hits) - minY <= len * 0.5) break;
        }
        hits = hits || spotsFor(n).map(() => null);
        stickAll(hits.map((hit) => {
          // 腳一律垂直往下，長度要能碰到地面（例如棉花糖的棍子比身體低）
          const l = hit ? Math.max(len, hit.p.y - minY + len * 0.35) : len;
          return [art.leg(l, r, lc, shade(lc, -0.15)), hit, U.clone().negate(), F, r];
        }));
        break;
      }
      case 'arms': {
        const len = clamp(H * 0.6, 0.15, 0.35) * k, r = clamp(len * 0.1, 0.02, 0.035);
        const ac = picked || dark;
        stickAll(['left', 'right'].map((side) => [art.arm(len, r, ac), surfAtY(side, 0, minY + H * (P.bodyY ?? 0.55)), outward[side], U, r]));
        break;
      }
      case 'tail': {
        const len = clamp(Math.max(hf * 2, H) * 0.35, 0.12, 0.35) * k * (P.tailScale ?? 1);
        const joints = model.children[0]?.userData?.joints;
        let hit = null;
        if (joints?.lHip && joints?.rHip) {
          // 人物：尾巴接在屁股，用模型自己的髖關節找高度，從背後打線
          const mid = joints.lHip.getWorldPosition(new THREE.Vector3()).add(joints.rHip.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
          mid.addScaledVector(F, -2);
          for (const up of [0, 0.03, 0.06, 0.1]) { hit = cast(meshes, mid.clone().addScaledVector(U, up * H), F.clone()); if (hit) break; }
        } else hit = surf('back', 0, H * 0.05);
        // 沒指定顏色時，跟接上去的那一塊同色（褲子、毛皮）
        stick(art.tail(len, picked || hit?.color || tint), hit, F.clone().negate(), U, 0);
        break;
      }
      case 'wings': {
        const s = clamp(Math.max(hf * 2, H) * 0.6, 0.26, 0.5) * k * (P.wingScale ?? 1);
        stickAll(['left', 'right'].map((side) => {
          const g = art.wing(s, color, shade(color, -0.08));
          if (P.wings === 'back') {
            // 站著的人：翅膀從背後長出來，往兩邊張開
            const sgn = side === 'left' ? -1 : 1;
            const joints = model.children[0]?.userData?.joints;
            let hit = null;
            if (joints?.lSh && joints?.rSh) {
              // 人物：用模型自己的肩膀關節找肩胛骨，在兩肩中點和肩膀之間、比肩膀低一點，從背後打線
              const l = joints.lSh.getWorldPosition(new THREE.Vector3()), r = joints.rSh.getWorldPosition(new THREE.Vector3());
              const mid = l.clone().add(r).multiplyScalar(0.5), span = l.distanceTo(r);
              const from = mid.addScaledVector(S, sgn * span * 0.22).addScaledVector(U, -span * 0.3).addScaledVector(F, -2);
              hit = cast(meshes, from, F.clone());
            } else hit = surfAtY('back', sgn * hs * 0.25, minY + H * (P.bodyY ?? 0.68));
            return [g, hit, blend(F.clone().negate(), sideways(sgn), 0.65), U, s * 0.05];
          }
          if (P.wingAt) {
            // 動物：翅膀接在肩胛，位置是照每個模型、每個姿勢標的（離外框中心往前多少、多高）
            const o = outward[side];
            const from = A.box.getCenter(new THREE.Vector3()).addScaledVector(F, P.wingAt.f).setY(minY + H * P.wingAt.y).addScaledVector(o, 2);
            return [g, cast(meshes, from, o.clone().negate()), blend(o, U, 0.25), U, s * 0.06];
          }
          return [g, surfAtY(side, 0, minY + H * (P.bodyY ?? 0.68)), outward[side], U, s * 0.05];
        }));
        break;
      }
      case 'planeWings': {
        // 飛機：左右各一片機翼，機身頂部靠後面一支尾翼
        const s = clamp(hf * 0.9, 0.25, 0.55) * k;
        // 零件的 +X 在右邊是往後、在左邊是往前，機翼要往後掠
        const ok = stickAll(['left', 'right'].map((side) => [art.planeWing(s, color, side === 'right' ? 1 : -1), surfAtY(side, hf * 0.05, minY + H * 0.42), outward[side], U, s * 0.04]));
        if (ok) stick(art.planeTail(s, color), surf('top', -hf * 0.72, 0), U, F, s * 0.03);
        break;
      }
      case 'rocketFins': {
        const flatRocket = F.x > 0.5 || A.lying;
        // 橫躺的火箭：尾翼照機身的粗細（寬和高較小的那個）做，才不會比機身還大
        const s = clamp(flatRocket ? Math.min(H, hs * 2) * 0.32 : Math.min(hf, hs) * 0.9, 0.05, 0.3) * k;
        if (flatRocket) {
          // 橫躺的火箭：尾翼在尾端的兩側和上面，火箭頭是前方
          const ok = stickAll(['left', 'right'].map((side) => [art.rocketFin(s, color), surfAtY(side, -hf * 0.7, minY + H * 0.5), outward[side], F, s * 0.1]));
          if (ok) stick(art.rocketFin(s, color), surf('top', -hf * 0.7, 0), U, F, s * 0.1);
        } else {
          // 直立的火箭：尾翼圍著底部（兩側和背面），火箭頭朝上
          stickAll(['left', 'right', 'back'].map((side) => [art.rocketFin(s, color), surfAtY(side, 0, minY + s * 0.75), outward[side], U, s * 0.1]));
        }
        break;
      }
      case 'fins': {
        const s = clamp(Math.max(H, hs * 2) * 0.8, 0.18, 0.4) * k;
        const fc = picked || shade(base, -0.12);
        stick(art.tailFin(s, fc), surf('back', 0, 0), F.clone().negate(), U, s * 0.08);
        stick(art.dorsalFin(s, fc), surf('top', 0, 0), U, F, s * 0.05);
        break;
      }
      case 'propeller': {
        const s = clamp(hf * 1.5, 0.28, 0.6) * k;
        stick(art.propeller(s, color), surf('top', 0, 0), U, F, 0.005);
        break;
      }
      case 'flame': {
        // 有頭尾方向的（車子、橫躺的東西）往後噴，直立的（火箭）往下噴
        const s = clamp(Math.min(F.x > 0.5 || A.lying ? H : hf * 2, hs * 2) * 1.1, 0.07, 0.35) * k;
        const g = art.flame(s, color);
        if (A.fixed.includes('back')) stick(g, { p: A.anchors.back.p }, A.anchors.back.n, U, s * 0.05); // 手動標過尾端：照標的方向噴
        else if (F.x > 0.5 || A.lying) stick(g, surf('back', 0, 0), F.clone().negate(), U, s * 0.05);
        else stick(g, surf('bottom', 0, 0), U.clone().negate(), F, s * 0.05);
        break;
      }
      case 'sail': {
        const h = clamp(hf * 1.4, 0.25, 0.7) * k;
        stick(art.sail(h, color), surf('top', 0, 0), U, F, 0.01);
        break;
      }
      case 'leaves': {
        const s = clamp(Math.max(hf * 2, H) * 0.22, 0.06, 0.16) * k;
        stick(art.leaves(s, color), surf('top', 0, 0), U, F, 0.01);
        break;
      }
      case 'chimney': {
        const s = clamp(Math.min(H, hf * 2) * 0.3, 0.06, 0.16) * k;
        stick(art.chimney(s, color), surf('top', -hf * 0.45, -hs * 0.4), U, F, s * 0.3);
        break;
      }
      case 'roof': {
        const h = clamp(Math.min(hs, hf) * 1.0, 0.12, 0.4) * k, over = hs * 0.16;
        const r = art.roof(hs + over, h, hf * 2.16, color);
        r.position.set(A.center.x, A.box.max.y - 0.005, A.center.z);
        r.rotation.y = Math.atan2(F.x, F.z);
        out.add(r); report.placed++;
        r.updateMatrixWorld(true);
        r.traverse((o) => { if (o.isMesh) meshes.push(o); }); // 後面的零件接在屋頂上
        break;
      }
      case 'spikes': {
        const s = clamp(Math.min(H, hs * 2) * 0.22, 0.04, 0.1) * k;
        const sc = picked || shade(base, -0.18);
        const count = Math.max(3, Math.round((hf * 1.6) / (s * 1.4)));
        for (const f of spread(count)) {
          stick(art.spike(s, sc), surf('top', f * hf * 0.8, 0), U, F, s * 0.1);
        }
        break;
      }
      case 'petals': {
        // 一圈花瓣在物件後面，從身體邊緣往外長
        const R = Math.max(H / 2, hs) * 0.85, s = clamp(R * 0.6, 0.08, 0.3) * k;
        const mid = A.center.clone().setY(minY + H / 2).addScaledVector(F, -hf * 0.3);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * PI * 2, dir = S.clone().multiplyScalar(Math.cos(a)).addScaledVector(U, Math.sin(a));
          out.add(place(art.petal(s, color), mid.clone().addScaledVector(dir, R * 0.85), dir, F, U, 0));
        }
        report.placed++;
        break;
      }
      case 'tentacles': {
        const len = clamp(H * 0.8, 0.15, 0.45) * k, r = clamp(Math.min(hf, hs) * 0.09, 0.012, 0.03);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * PI * 2;
          let hit = null;
          for (const t of [0.55, 0.4, 0.7, 0.25]) { hit = under(Math.cos(a) * hf * t, Math.sin(a) * hs * t); if (hit) break; }
          const l = hit ? Math.max(len, hit.p.y - minY + len * 0.3) : len;
          stick(art.tentacle(l, r, tint), hit, U.clone().negate(), S.clone().multiplyScalar(Math.cos(a)).addScaledVector(F, -Math.sin(a)), r * 0.5);
        }
        break;
      }
    }
    // 每一件記下自己是哪種零件（檢查頁、之後場景裡要認零件時用）
    out.children.forEach((o) => { o.userData.part ??= part.id; });
  }

  // 輪子、腳、觸手會伸到地面以下：整組往上抬，讓最低點落在地上
  model.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(model);
  // 場景要用的：lift 是本體被抬高多少（貼紙跟著抬）；h 改成加上零件後的高度；零件的網格做記號（別的物件不會疊在翅膀、光環上）
  const lift = ground && all.min.y < -1e-4 ? -all.min.y : 0;
  if (lift) model.children.forEach((o) => { o.position.y += lift; });
  model.userData.lift = lift;
  // 零件眼睛的位置和看的方向（模型自己的座標）：場景「從物件的位置看」用
  model.updateMatrixWorld(true);
  const eyeParts = out.children.filter((c) => c.userData.part === 'eyes');
  if (eyeParts.length === 2) {
    const mid = eyeParts[0].getWorldPosition(new THREE.Vector3()).add(eyeParts[1].getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    // 眼睛貼在兩側的（長條麵包）往頭的方向看
    model.userData.look = { p: model.worldToLocal(mid).toArray(), dir: F.toArray() };
  }
  model.userData.h = all.max.y - all.min.y;
  out.children.forEach((c) => { if (!SHAPERS.includes(c.userData.part)) c.traverse((o) => { if (o.isMesh) o.userData.likenessPart = true; }); }); // 屋頂照樣可以放東西
  model.updateMatrixWorld(true);
  return report;
}
