/**
 * 「像什麼」零件：學生說某個物件像什麼時，在原本的物件上接幾個預先做好的零件（輪子、眼睛、翅膀……）。
 * AI 只挑零件、數量、顏色、大小；位置一律由這裡從物件的外形算出來，所以 AI 不用、也不能寫座標。
 *
 * 座標約定（加零件前會把物件轉成這個方向）：+x 是頭／前方，±z 是兩側，+y 是上方。
 * 橫躺的物件（最長的水平邊明顯比高度長）把最長的水平邊轉到 x；直立的物件把原本的正面（+z）轉到 +x。
 */
import * as THREE from 'three';
import { G, box, cyl, ball, cone, torus, tube, extrude, put, rod } from './kit.js';
import { LIKENESS_PARTS, LIKENESS_SIZES } from './likeness-parts.js';

export { LIKENESS_PARTS, LIKENESS_PART_IDS, LIKENESS_SIZES } from './likeness-parts.js';

const PI = Math.PI;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const _ray = new THREE.Raycaster();

/** 物件身上最常見的顏色（面積最大的材質），零件沒有指定顏色時拿來配色 */
function bodyColor(root) {
  const area = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material?.color) return;
    const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    const a = b.x * b.y + b.y * b.z + b.x * b.z;
    const key = '#' + o.material.color.getHexString();
    area.set(key, (area.get(key) || 0) + a);
  });
  return [...area].sort((a, b) => b[1] - a[1])[0]?.[0] || '#cccccc';
}

/** 顏色調深或調淺，配色用 */
function shade(hex, amount) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, clamp(hsl.l + amount, 0.08, 0.95));
  return '#' + c.getHexString();
}

/**
 * 在 model（buildAsset 的結果：最長邊 1、底部在 y=0）上接零件。
 * recipe：{ parts: [{ id, count, color, size }] }；認不得的零件直接略過。
 */
export function addLikeness(model, recipe) {
  const parts = (recipe?.parts || []).filter((p) => LIKENESS_PARTS[p.id]);
  if (!parts.length) return model;

  // 先把本體轉到約定的方向，零件全部加在 frame 裡
  const body = G();
  [...model.children].forEach((o) => body.add(o));
  body.updateMatrixWorld(true);
  const raw = new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3());
  const lying = Math.max(raw.x, raw.z) >= raw.y * 1.3;
  // 本體外觀不動：本體轉一個角度、外層轉回來，零件就落在約定的方向上
  const turn = !lying || raw.z > raw.x ? PI / 2 : 0;
  body.rotation.y = turn;
  const frame = G();
  frame.rotation.y = -turn;
  frame.add(body);
  model.add(frame);
  frame.updateMatrixWorld(true);

  const meshes = [];
  body.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const b = new THREE.Box3().setFromObject(body);
  const size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const L = size.x, H = size.y, W = size.z;
  const base = bodyColor(body);
  const dark = shade(base, -0.25);

  /** 從 from 往 dir 打一條線，回傳碰到本體的第一個點；沒碰到就回傳 fallback */
  const hit = (from, dir, fallback) => {
    _ray.set(new THREE.Vector3(...from), new THREE.Vector3(...dir).normalize());
    const h = _ray.intersectObjects(meshes, false)[0];
    return h ? h.point.clone() : new THREE.Vector3(...fallback);
  };
  /** 正面（+x）在高度 y、側向 z 的表面點 */
  const front = (y, z) => hit([b.max.x + 1, y, z], [-1, 0, 0], [b.max.x, y, z]);
  const back = (y, z) => hit([b.min.x - 1, y, z], [1, 0, 0], [b.min.x, y, z]);
  /** 頂面在 (x, z) 的表面點；碰到的點太低（例如杯子裡的液面）就改用外框頂端 */
  const top = (x, z) => {
    const p = hit([x, b.max.y + 1, z], [0, -1, 0], [x, b.max.y, z]);
    if (p.y < b.max.y - H * 0.15) p.y = b.max.y;
    return p;
  };
  const headX = lying ? c.x + L * 0.28 : c.x;

  const out = G();
  out.userData.likeness = true;
  const add = (...items) => items.forEach((o) => out.add(o));

  for (const part of parts) {
    const def = LIKENESS_PARTS[part.id];
    const k = LIKENESS_SIZES[part.size] || 1;
    const color = /^#[0-9a-f]{6}$/i.test(part.color || '') ? part.color : (def.color || dark);
    const n = def.count ? (def.count.includes(part.count) ? part.count : def.count[Math.floor(def.count.length / 2)]) : 1;

    switch (part.id) {
      case 'wheels': {
        const r = clamp(Math.min(H * 0.32, L * 0.17), 0.06, 0.2) * k;
        const per = n / 2;
        const xs = per === 1 ? [0] : Array.from({ length: per }, (_, i) => c.x - L * 0.32 + (L * 0.64 * i) / (per - 1));
        for (const x of xs) for (const side of [-1, 1]) {
          const z = c.z + side * (W / 2 + r * 0.18), y = b.min.y + r * 0.3;
          add(put(cyl(r, r, r * 0.5, color, 14), x, y, z, PI / 2),
            put(cyl(r * 0.45, r * 0.45, r * 0.54, '#c9d1d6', 8), x, y, z, PI / 2));
        }
        break;
      }
      case 'headlights': {
        const s = clamp(Math.min(H, W) * 0.22, 0.045, 0.11) * k;
        for (const side of [-1, 1]) {
          const p = front(b.min.y + H * 0.35, c.z + side * W * 0.3);
          add(put(box(s * 0.4, s, s * 1.3, color), p.x + s * 0.1, p.y, p.z));
        }
        break;
      }
      case 'windows': {
        const w = (L * 0.7) / n, h = H * 0.3 * k;
        for (let i = 0; i < n; i++) {
          const x = c.x - L * 0.35 + w * (i + 0.5);
          for (const side of [-1, 1]) add(put(box(w * 0.8, h, 0.012, color, 0.004), x, b.min.y + H * 0.66, c.z + side * (W / 2 + 0.004)));
        }
        break;
      }
      case 'eyes': {
        const e = clamp(Math.min(H, W) * 0.2, 0.045, 0.11) * k;
        const gap = Math.min(W * 0.22, e * 2.4);
        for (const side of [-1, 1]) {
          const p = front(b.min.y + H * 0.66, c.z + side * gap);
          add(put(ball(e, color, 1), p.x + e * 0.3, p.y, p.z, 0, 0, 0, 0.7, 1, 1),
            put(ball(e * 0.55, '#26292d', 1), p.x + e * 0.75, p.y, p.z, 0, 0, 0, 0.6, 1, 1));
        }
        break;
      }
      case 'mouth': {
        const r = clamp(Math.min(H, W) * 0.17, 0.04, 0.1) * k;
        const p = front(b.min.y + H * 0.45, c.z);
        add(put(torus(r, r * 0.2, color, 6, 12, PI), p.x + r * 0.1, p.y + r * 0.2, p.z, 0, PI / 2, PI));
        break;
      }
      case 'roundEars':
      case 'pointyEars': {
        const e = clamp(Math.min(H, W) * 0.32, 0.07, 0.18) * k;
        const ec = part.color && color !== def.color ? color : base;
        for (const side of [-1, 1]) {
          const p = top(headX, c.z + side * Math.min(W * 0.3, e * 1.8));
          if (part.id === 'roundEars') {
            add(put(ball(e, ec, 1), p.x, p.y + e * 0.55, p.z, 0, 0, 0, 0.45, 1, 1),
              put(ball(e * 0.6, shade(ec, 0.2), 1), p.x + e * 0.18, p.y + e * 0.55, p.z, 0, 0, 0, 0.35, 1, 1));
          } else {
            add(put(cone(e * 0.75, e * 1.7, ec, 4), p.x, p.y + e * 0.7, p.z, 0, PI / 4, side * 0.25));
          }
        }
        break;
      }
      case 'horns': {
        const e = clamp(Math.min(H, W) * 0.3, 0.06, 0.16) * k;
        for (const side of [-1, 1]) {
          const p = top(headX, c.z + side * Math.min(W * 0.28, e * 1.6));
          add(put(cone(e * 0.4, e * 1.8, color, 8), p.x, p.y + e * 0.75, p.z, 0, 0, 0).rotateX(side * 0.45));
        }
        break;
      }
      case 'antenna': {
        const len = clamp(H * 0.5, 0.1, 0.25) * k;
        for (const side of [-1, 1]) {
          const p = top(headX, c.z + side * Math.min(W * 0.2, 0.08));
          const end = [p.x + len * 0.25, p.y + len, p.z + side * len * 0.4];
          add(rod([p.x, p.y - 0.01, p.z], end, len * 0.04, color), put(ball(len * 0.12, '#f4c542', 1), ...end));
        }
        break;
      }
      case 'legs': {
        const len = clamp(H * 0.5, 0.08, 0.28) * k, r = clamp(Math.min(L, W) * 0.06, 0.018, 0.05) * k;
        const lc = part.color && color !== def.color ? color : dark;
        const spots = n === 2 ? [[0, -0.22], [0, 0.22]] : [[-0.3, -0.28], [-0.3, 0.28], [0.3, -0.28], [0.3, 0.28]];
        for (const [fx, fz] of spots) {
          const x = c.x + L * fx, z = c.z + W * fz, topY = b.min.y + H * 0.12;
          add(put(cyl(r, r * 0.9, len + H * 0.12, lc, 8), x, topY - (len + H * 0.12) / 2, z),
            put(box(r * 2.6, r * 1.1, r * 2.2, shade(lc, -0.15)), x + r * 0.4, topY - len - H * 0.12 + r * 0.5, z));
        }
        break;
      }
      case 'arms': {
        const len = clamp(H * 0.6, 0.15, 0.35) * k, r = clamp(len * 0.1, 0.02, 0.035);
        const ac = part.color && color !== def.color ? color : dark;
        for (const side of [-1, 1]) {
          const z0 = c.z + side * (W / 2 - r), y0 = b.min.y + H * 0.55;
          const end = [c.x + len * 0.25, y0 - len * 0.6, z0 + side * len * 0.75];
          add(rod([c.x, y0, z0], end, r, ac), put(ball(r * 2, ac, 1), ...end));
        }
        break;
      }
      case 'tail': {
        const len = clamp(Math.max(L, H) * 0.35, 0.12, 0.35) * k;
        const tc = part.color && color !== def.color ? color : base;
        const p = back(b.min.y + H * 0.5, c.z);
        add(tube([[p.x + 0.01, p.y, p.z], [p.x - len * 0.45, p.y + len * 0.2, p.z], [p.x - len * 0.6, p.y + len * 0.7, p.z], [p.x - len * 0.4, p.y + len, p.z]], clamp(len * 0.07, 0.012, 0.03), tc));
        break;
      }
      case 'wings': {
        const s = clamp(Math.max(L, H) * 0.65, 0.28, 0.55) * k;
        for (const side of [-1, 1]) {
          // 扁的橢圓當翅膀：從身體兩側往外、往上張開，前緣稍微往前
          const z = c.z + side * (W / 2 + s * 0.35);
          add(put(ball(s * 0.5, color, 1), c.x - L * 0.05, b.min.y + H * 0.72 + s * 0.2, z, side * -1.0, 0, 0.25, 0.9, 0.18, 1.1));
          add(put(ball(s * 0.33, shade(color, -0.08), 1), c.x - L * 0.18, b.min.y + H * 0.62 + s * 0.1, z - side * s * 0.05, side * -0.8, 0, 0.5, 0.8, 0.15, 1));
        }
        break;
      }
      case 'fins': {
        const s = clamp(Math.max(H, W) * 0.8, 0.18, 0.4) * k;
        const fc = part.color && color !== def.color ? color : shade(base, -0.12);
        const p = back(c.y, c.z);
        for (const side of [-1, 1]) add(put(cone(s * 0.35, s, fc, 4), p.x - s * 0.35, p.y + side * s * 0.3, p.z, 0, 0, PI / 2 + side * 0.6, 1, 1, 0.3));
        const t = top(c.x, c.z);
        add(put(cone(s * 0.4, s * 0.7, fc, 4), t.x - s * 0.1, t.y + s * 0.22, t.z, 0, 0, 0.35, 1, 1, 0.25));
        break;
      }
      case 'propeller': {
        const s = clamp(L * 0.55, 0.2, 0.5) * k;
        const t = top(c.x, c.z);
        add(put(cyl(0.015, 0.015, s * 0.22, '#5a6168', 6), t.x, t.y + s * 0.11, t.z),
          put(box(s, 0.012, s * 0.1, color, 0.004), t.x, t.y + s * 0.23, t.z, 0, 0.4, 0),
          put(box(s, 0.012, s * 0.1, color, 0.004), t.x, t.y + s * 0.23, t.z, 0, 0.4 + PI / 2, 0));
        break;
      }
      case 'flame': {
        // 橫躺的往後噴，直立的（火箭）往下噴
        const s = clamp(Math.min(lying ? H : L, W) * 1.1, 0.15, 0.35) * k;
        if (lying) {
          const p = back(c.y, c.z);
          add(put(cone(s * 0.45, s * 1.3, color, 8), p.x - s * 0.6, p.y, p.z, 0, 0, PI / 2),
            put(cone(s * 0.25, s * 0.8, '#fbd764', 8), p.x - s * 0.35, p.y, p.z, 0, 0, PI / 2));
        } else {
          const p = hit([c.x, b.min.y - 1, c.z], [0, 1, 0], [c.x, b.min.y, c.z]);
          add(put(cone(s * 0.45, s * 1.3, color, 8), p.x, p.y - s * 0.6, p.z, PI),
            put(cone(s * 0.25, s * 0.8, '#fbd764', 8), p.x, p.y - s * 0.35, p.z, PI));
        }
        break;
      }
      case 'sail': {
        const h = clamp(L * 0.7, 0.25, 0.7) * k;
        const t = top(c.x, c.z);
        add(put(cyl(0.012, 0.012, h, '#8a6a4a', 6), t.x, t.y + h / 2, t.z));
        add(put(extrude([[0, 0], [h * 0.55, 0], [0, h * 0.85]], 0.01, color), t.x + 0.015, t.y + h * 0.12, t.z));
        break;
      }
      case 'leaves': {
        const s = clamp(Math.max(L, H) * 0.22, 0.06, 0.16) * k;
        const t = top(c.x, c.z);
        add(put(cyl(0.012, 0.016, s * 0.6, '#7a5a3a', 6), t.x, t.y + s * 0.25, t.z));
        for (const side of [-1, 1]) add(put(ball(s * 0.5, color, 1), t.x, t.y + s * 0.5, t.z + side * s * 0.45, side * 0.6, 0, 0, 0.35, 0.3, 1));
        break;
      }
      case 'chimney': {
        const s = clamp(Math.min(H, L) * 0.3, 0.06, 0.16) * k;
        const t = top(c.x - L * 0.25, c.z - W * 0.2);
        add(put(box(s * 0.6, s * 1.2, s * 0.6, color), t.x, t.y + s * 0.45, t.z));
        [0, 1, 2].forEach((i) => add(put(ball(s * (0.25 + i * 0.08), '#e7e9ec', 1), t.x - i * s * 0.2, t.y + s * (1.3 + i * 0.4), t.z)));
        break;
      }
      case 'roof': {
        const h = clamp(Math.min(W, L) * 0.5, 0.12, 0.4) * k, over = W * 0.08;
        const r = extrude([[-W / 2 - over, 0], [W / 2 + over, 0], [0, h]], L * 1.08, color);
        add(put(r, c.x, b.max.y - 0.005, c.z, 0, PI / 2, 0));
        break;
      }
      case 'spikes': {
        const s = clamp(Math.min(H, W) * 0.22, 0.04, 0.1) * k;
        const sc = part.color && color !== def.color ? color : shade(base, -0.18);
        const count = Math.max(3, Math.round(L / (s * 1.4)));
        for (let i = 0; i < count; i++) {
          const x = c.x - L * 0.4 + (L * 0.8 * i) / Math.max(1, count - 1);
          const t = top(x, c.z);
          add(put(cone(s * 0.45, s * 1.2, sc, 5), t.x, t.y + s * 0.45, t.z));
        }
        break;
      }
      case 'petals': {
        const R = Math.max(H, W) * 0.52, s = clamp(R * 0.55, 0.08, 0.3) * k;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * PI * 2;
          add(put(ball(s, color, 1), c.x - L * 0.1, c.y + Math.sin(a) * (R + s * 0.3), c.z + Math.cos(a) * (R + s * 0.3), a, 0, 0, 0.25, 1, 0.6));
        }
        break;
      }
      case 'tentacles': {
        const len = clamp(H * 0.8, 0.15, 0.45) * k, r = clamp(Math.min(L, W) * 0.045, 0.012, 0.03);
        const tc = part.color && color !== def.color ? color : base;
        const R = Math.min(L, W) * 0.32;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * PI * 2, x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R, y = b.min.y + H * 0.08;
          const dx = Math.cos(a) * len * 0.25, dz = Math.sin(a) * len * 0.25;
          add(tube([[x, y, z], [x + dx, y - len * 0.35, z + dz], [x + dx * 0.4, y - len * 0.7, z + dz * 0.4], [x + dx * 1.2, y - len, z + dz * 1.2]], r, tc));
        }
        break;
      }
    }
  }
  frame.add(out);

  // 輪子、腳、觸手會伸到地面以下：整組往上抬，讓最低點落在地上
  frame.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(frame);
  if (all.min.y < 0) frame.position.y -= all.min.y;
  return model;
}
