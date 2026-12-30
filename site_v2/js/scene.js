import * as THREE from 'three';
import { ASSETS, getAsset, buildAsset, defaultPose } from './models/index.js';
import { BACKGROUNDS, STICKERS } from './data/prompts.js';
import { store, uid, esc } from './store.js';
import { thumb } from './thumbs.js';
import { classroomBackdrop } from './models/classroom.js';
import { ICON, STICKER_ICON } from './icons.js';
import { SUN, planarShadow, shadowMaterial, fillShadow } from './shadow.js';
import { CHARACTER_EYES, eyeSvg, eyeScale, hiddenEyesFor, eyeIcon } from './data/eyes.js';
import { PROFILES, allowedParts } from './models/likeness-profiles.js';
import { apiState, refreshSession, likeParts } from './api.js';

const BASE = 2.1;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const groundGeo = new THREE.PlaneGeometry(400, 120);
const Z = new THREE.Vector3(0, 0, 1);
const SHADOW_Y = 0.012; // 影子浮在地面上一點點，才不會跟地面搶深度

/* ---------- 方向 ----------
   只繞垂直軸轉的物件用 rotY 記；傾倒過的物件另外用四元數 q 記完整方向。 */

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const _tq = new THREE.Quaternion();
const _tv = new THREE.Vector3();

/** 物件目前的方向，寫進 out */
function orient(d, out) {
  return d.q ? out.fromArray(d.q).normalize() : out.setFromAxisAngle(AXIS_Y, d.rotY || 0);
}

/** 以 base 為起點，繞世界座標的 axis 轉 angle，結果記到 d.q */
function turnFrom(d, base, axis, angle) {
  _tq.setFromAxisAngle(axis, angle).multiply(base).normalize();
  d.q = _tq.toArray().map((v) => Math.round(v * 1e4) / 1e4);
}

/** 幾乎站直的物件改回只記 rotY，之後轉向、疊放都照原本的方式 */
function settleUpright(d) {
  if (!d.q) return;
  orient(d, _tq);
  if (_tv.set(0, 1, 0).applyQuaternion(_tq).y < 0.992) return;
  _tv.set(0, 0, 1).applyQuaternion(_tq);
  d.rotY = Math.atan2(_tv.x, _tv.z);
  delete d.q;
}

/* ---------- 貼紙 ---------- */

/* 每種表情先畫成一張圖，再貼在一片平面上。
   整張只有一片，疊層之間就不會互相搶深度；眼皮裁在眼睛輪廓裡，不會凸出去。 */

const INK = '#1a1a1a';
const STICKER_W = 0.46;
const STICKER_H = 0.32;
const STICKER_PX = 1600; // 每單位的像素數
const EYE_X = 0.085;     // 兩眼中心到貼紙中心的距離
const EYE_R = 0.075;
const stickerGeo = new THREE.PlaneGeometry(STICKER_W, STICKER_H);

function circle(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}

/** 一顆睜開的眼睛：黑框、眼白、瞳孔 */
function openEye(c, x, px, py, pr) {
  circle(c, x, 0, EYE_R, INK);
  circle(c, x, 0, 0.066, '#ffffff');
  circle(c, x + px, py, pr, INK);
}

/* 角色眼睛：照 SVG 畫進貼紙（只認得 g、ellipse、path 和 rotate）。
   同步畫完，截圖時不用等圖片載入。整張縮到貼紙中間 0.38 × 0.27 的範圍裡。 */
const SVG_W = 0.38;
const SVG_H = 0.27;

function drawSvg(c, src, scale = 1) {
  const svg = new DOMParser().parseFromString(src, 'image/svg+xml').documentElement;
  const [, , W, H] = svg.getAttribute('viewBox').split(/[\s,]+/).map(Number);
  const k = Math.min(SVG_W / W, SVG_H / H) * scale;
  c.save();
  c.scale(k, -k); // 貼紙的 y 朝上，SVG 的 y 朝下
  c.translate(-W / 2, -H / 2);
  const paint = (el, inherited) => {
    const st = { ...inherited };
    ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin'].forEach((a) => {
      if (el.hasAttribute(a)) st[a] = el.getAttribute(a);
    });
    const tag = el.tagName.toLowerCase();
    if (tag === 'g' || tag === 'svg') {
      [...el.children].forEach((ch) => paint(ch, st));
      return;
    }
    const n = (a) => Number(el.getAttribute(a) || 0);
    let path;
    if (tag === 'ellipse') {
      path = new Path2D();
      path.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, Math.PI * 2);
    } else if (tag === 'path') {
      path = new Path2D(el.getAttribute('d'));
    } else return;
    c.save();
    const r = /rotate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+)[\s,]+([-\d.]+))?\s*\)/.exec(el.getAttribute('transform') || '');
    if (r) {
      const [ox, oy] = [Number(r[2] || 0), Number(r[3] || 0)];
      c.translate(ox, oy);
      c.rotate((Number(r[1]) * Math.PI) / 180);
      c.translate(-ox, -oy);
    }
    if (st.fill !== 'none') {
      c.fillStyle = st.fill || '#000';
      c.fill(path);
    }
    if (st.stroke && st.stroke !== 'none') {
      c.strokeStyle = st.stroke;
      c.lineWidth = Number(st['stroke-width'] || 1);
      c.lineCap = st['stroke-linecap'] || 'butt';
      c.lineJoin = st['stroke-linejoin'] || 'miter';
      c.stroke(path);
    }
    c.restore();
  };
  paint(svg, {});
  c.restore();
}

function drawSticker(c, type) {
  c.lineCap = 'round';
  c.strokeStyle = INK;
  // 開心和角色眼睛都照 data/eyes.js 的 SVG 畫；角色眼睛用自己的 id 當種類
  const svg = eyeSvg(type);
  if (svg) {
    drawSvg(c, svg, eyeScale(type));
    return;
  }
  [-1, 1].forEach((s) => {
    const x = s * EYE_X;
    if (type === 'eyes') {
      openEye(c, x, 0.012, 0, 0.032);
    } else if (type === 'angry' || type === 'sad') {
      // 怒：眉毛往中間壓低；哀：眉毛往外側垂下
      const k = type === 'angry' ? 1 : -1;
      openEye(c, x, -s * k * 0.008, -0.018, 0.03);
      c.save();
      c.translate(x, 0.058);
      c.rotate(s * k * 0.45);
      c.fillStyle = INK;
      c.fillRect(-0.1, -0.035, 0.2, 0.07);
      c.restore();
    } else if (type === 'sleepy') {
      c.lineWidth = 0.018;
      c.beginPath();
      c.arc(x, 0.02, 0.059, Math.PI * 1.08, Math.PI * 1.92);
      c.stroke();
    } else if (type === 'brows') {
      c.save();
      c.translate(x, 0);
      c.rotate(s * 0.4);
      c.fillStyle = INK;
      c.fillRect(-0.055, -0.014, 0.11, 0.028);
      c.restore();
    } else if (type === 'blush') {
      c.save();
      c.translate(s * 0.12, 0);
      c.scale(1, 0.65);
      circle(c, 0, 0, 0.055, '#f29bb4');
      c.restore();
    }
  });
  if (type === 'mouth') {
    c.beginPath();
    c.arc(0, 0.04, 0.1, Math.PI, Math.PI * 2);
    c.closePath();
    c.fillStyle = '#b8323a';
    c.fill();
  }
}

const stickerMaps = new Map();

function stickerMap(type) {
  if (stickerMaps.has(type)) return stickerMaps.get(type);
  const canvas = document.createElement('canvas');
  canvas.width = STICKER_W * STICKER_PX;
  canvas.height = STICKER_H * STICKER_PX;
  const c = canvas.getContext('2d');
  // 之後的座標都用貼紙自己的單位，原點在中心、y 朝上
  c.setTransform(STICKER_PX, 0, 0, -STICKER_PX, canvas.width / 2, canvas.height / 2);
  drawSticker(c, type);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  stickerMaps.set(type, map);
  return map;
}

/* 貼紙是平的，物件表面是彎的：照實際深度畫，貼紙的邊會陷進表面被切掉。
   所以畫的時候把貼紙往鏡頭方向挪一點（bias，單位是裁剪空間的深度），
   它就一直浮在自己貼的那個面前面；背面的貼紙隔著整個物件，照樣被擋住。 */
function stickerMaterial(type) {
  const mat = new THREE.MeshBasicMaterial({ map: stickerMap(type), transparent: true, alphaTest: 0.02, depthWrite: false }); // 只畫正面：轉到背面的貼紙不會從杯口透出來
  mat.userData.bias = { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBias = mat.userData.bias;
    shader.vertexShader = `uniform float uBias;
${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  gl_Position.z -= uBias * gl_Position.w;`)}`;
  };
  mat.customProgramCacheKey = () => 'sticker-bias';
  return mat;
}

function buildSticker(type) {
  const g = new THREE.Group();
  // 整片平面都抓得到，兩眼之間的空隙也算
  g.add(new THREE.Mesh(stickerGeo, stickerMaterial(type)));
  return g;
}

/* ---------- 場景內容（編輯與截圖共用） ---------- */

function createWorld() {
  const root = new THREE.Group();
  const shadows = new THREE.Group();
  const objects = new THREE.Group();
  const groundMat = new THREE.MeshBasicMaterial({ color: '#f3f3f3' });
  // 地面的遠端邊緣在 z = -8（地平線），超出去的影子裁掉
  const shadowMat = shadowMaterial('#e0e0e0', { clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 0, 1), 8)] });
  const sun = SUN.clone(); // 光源方向，跟著場景的平行光
  const _proj = new THREE.Matrix4();
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 52); // 遠端邊緣在 z = -8，形成地平線
  root.add(ground, shadows, objects);
  let classroom = null;
  const nodes = new Map();
  const _fit = new THREE.Box3();
  let light = 1;

  /** host：貼紙貼在哪個模型上（手上的物件是那個物件自己）；模型加了腳、輪子被抬高時，貼紙跟著抬 */
  const _ws = new THREE.Vector3();
  function applySticker(node, st, host = node.model) {
    const n = new THREE.Vector3(...st.n).normalize();
    st.node.position.set(st.p[0], st.p[1] + (host.userData.lift || 0), st.p[2]).addScaledVector(n, 0.012);
    st.node.quaternion.setFromUnitVectors(Z, n);
    st.node.rotateZ(st.rot || 0);
    st.node.scale.setScalar(st.s);
    // 往鏡頭挪「貼紙寬度的一半」左右；正交鏡頭的深度範圍是 400 個單位
    const face = st.node.children[0];
    // 手上的物件比拿著它的人小很多，要照物件自己在畫面上的大小算
    host.updateWorldMatrix(true, false);
    if (face && face.material.userData.bias) face.material.userData.bias.value = (0.2 * st.s * host.getWorldScale(_ws).x * 2) / 400;
  }

  function refresh(node) {
    const d = node.data;
    const asset = getAsset(d.assetId);
    const s = asset.size * BASE * d.scale;
    node.wrap.scale.setScalar(s);
    if (d.q) {
      // 傾倒：繞物件的中心轉，再讓最低點落回地面（或它站著的那個面）
      node.wrap.quaternion.fromArray(d.q).normalize();
      const half = (node.model.userData.h * s) / 2;
      _tv.set(0, half, 0).applyQuaternion(node.wrap.quaternion);
      node.wrap.position.set(d.x - _tv.x, (d.y || 0) + half - _tv.y, d.z - _tv.z);
      node.wrap.updateMatrixWorld(true);
      _fit.setFromObject(node.model);
      node.wrap.position.y += (d.y || 0) - _fit.min.y;
    } else {
      node.wrap.position.set(d.x, d.y || 0, d.z);
      node.wrap.rotation.set(0, d.rotY, 0);
    }
    d.stickers.forEach((st) => {
      const sn = node.stickers.get(st.id);
      if (sn) applySticker(node, { ...st, node: sn });
    });
    // 手上物件的貼紙：大小跟著拿的人變，往鏡頭挪的距離要重算
    (node.heldStickers || []).forEach(({ st, sn, item }) => applySticker(node, { ...st, node: sn }, item));
    castShadow(node);
  }

  function castShadow(node) {
    // 放在別的東西上時不畫地面的影子；從物件的位置看出去時，自己也不畫
    node.shadow.visible = !node.data.y && node.wrap.visible;
    if (!node.shadow.visible) return;
    node.wrap.updateMatrixWorld(true);
    planarShadow(_proj, sun, SHADOW_Y);
    node.shadow.children.forEach((m) => {
      const src = m.userData.src;
      m.visible = src.visible;
      m.matrix.multiplyMatrices(_proj, src.matrixWorld);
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

  /* 容器（杯子、碗）：開口放得下的東西可以放進去，不管兩者的排序。
     內部的形狀照實際模型算，東西會落在容器底部，杯壁擋住下半身。 */
  const _inv = new THREE.Matrix4();
  const _rel = new THREE.Matrix4();
  const _v = new THREE.Vector3();

  /** 物件離中心軸最遠的那一點有多遠（照實際的頂點算，方形的角也算進去） */
  function footprint(n) {
    const m = n.model;
    if (m.userData.reach === undefined) {
      n.wrap.updateMatrixWorld(true);
      _inv.copy(m.matrixWorld).invert();
      let reach = 0;
      m.traverse((o) => {
        const pos = o.isMesh && o.geometry.attributes.position;
        if (!pos) return;
        _rel.multiplyMatrices(_inv, o.matrixWorld);
        for (let i = 0; i < pos.count; i++) {
          _v.fromBufferAttribute(pos, i).applyMatrix4(_rel);
          reach = Math.max(reach, Math.hypot(_v.x, _v.z));
        }
      });
      m.userData.reach = reach;
    }
    return m.userData.reach * n.wrap.scale.x;
  }
  function opening(n) {
    const a = getAsset(n.data.assetId);
    return a.inside && !n.data.q ? a.inside.r * n.model.children[0].scale.x * n.wrap.scale.x : 0;
  }
  /** d 放得進 n 裡面 */
  function fits(d, n) {
    const m = nodes.get(d.uid);
    return !!m && m !== n && footprint(m) <= opening(n);
  }

  /** 可以讓這個物件放上去的模型 */
  function supports(d) {
    const r = rank(d);
    const me = nodes.get(d.uid);
    const out = [];
    nodes.forEach((n) => {
      if (n.data === d) return;
      // 放得進我裡面的東西不能反過來墊高我
      if (fits(d, n) || (rank(n.data) > r && !(me && fits(n.data, me)))) out.push(n.model);
    });
    return out;
  }

  /** 模型裡某個零件屬於哪個物件 */
  function ownerOf(obj) {
    while (obj && !obj.userData.uid) obj = obj.parent;
    return obj ? nodes.get(obj.userData.uid) : null;
  }

  /** 容器開口的中心（世界座標，高度在杯緣） */
  function mouth(n) {
    n.wrap.updateMatrixWorld(true);
    return n.model.children[0].localToWorld(new THREE.Vector3(0, getAsset(n.data.assetId).inside.top, 0));
  }

  /** 指到容器的上半部：放進容器，整個物件留在開口內。回傳要放的位置，不放進去就回傳 null */
  function into(d, obj, p) {
    const n = ownerOf(obj);
    if (!n || !fits(d, n)) return null;
    const c = mouth(n);
    const base = n.wrap.position.y;
    if (p.y < base + (c.y - base) * 0.4) return null;
    const room = Math.max(0, opening(n) - footprint(nodes.get(d.uid)));
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const k = Math.min(1, room / (Math.hypot(dx, dz) || 1));
    return c.set(c.x + dx * k, c.y, c.z + dz * k);
  }

  const FLOAT = 0.5; // 浮在液面上的東西，有多少比例的高度泡在液體裡

  /** 這個物件正下方最高的表面高度。
      容器：放不進開口的東西架在杯緣上（杯子、碗都一樣）；
      放得進的碰到液面就浮著、泡進一半，太深的就碰到底 */
  function restY(d) {
    const under = supports(d);
    if (!under.length) return 0;
    down.set(_from.set(d.x, 60, d.z), DOWN_DIR);
    // 「像什麼」零件（翅膀、光環、耳朵）不承重
    const hits = down.intersectObjects(under, true).filter((h) => !h.object.userData.likenessPart);
    const solid = hits.find((h) => !h.object.userData.liquid);
    let y = solid ? solid.point.y : 0;
    const first = hits[0];
    const c = first && ownerOf(first.object);
    const m = c && opening(c) ? mouth(c) : null;
    // 只管開口範圍內（含杯緣）；指在把手上就照一般表面處理
    if (m && Math.hypot(d.x - m.x, d.z - m.z) <= opening(c) * 1.15) {
      const me = nodes.get(d.uid);
      if (!fits(d, c)) y = Math.max(y, m.y);
      else if (first.object.userData.liquid && me) y = Math.max(y, first.point.y - me.model.userData.h * me.wrap.scale.x * FLOAT);
    }
    return Math.max(0, Math.round(y * 1000) / 1000);
  }

  /** 全部重新落定：底下的東西被移走或縮小時，上面的跟著落下。
      容器可能比裡面的東西排序低，所以跑兩輪，容器先落定、裡面的再跟上 */
  function settle() {
    const order = [...nodes.values()].sort((a, b) => rank(b.data) - rank(a.data));
    for (let i = 0; i < 2; i++) {
      order.forEach((n) => {
        n.wrap.updateMatrixWorld(true);
        n.data.y = restY(n.data);
        refresh(n);
        n.wrap.updateMatrixWorld(true);
      });
    }
  }

  function setModel(node) {
    if (node.model) {
      node.wrap.remove(node.model);
      node.model.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const asset = getAsset(node.data.assetId);
    node.model = buildAsset(asset.id, node.data.pose || defaultPose(asset), { held: heldOf(node.data.held), like: likeOf(node.data) });
    node.wrap.add(node.model);
    fillShadow(node.shadow, node.model, shadowMat);
    // 手上物件原本貼的貼紙照樣畫出來（只顯示，選不到）
    node.heldStickers = [];
    Object.entries(node.model.userData.held).forEach(([k, item]) => {
      (node.data.held[k].stickers || []).forEach((st) => {
        const sn = buildSticker(st.type);
        item.add(sn);
        node.heldStickers.push({ st, sn, item });
        applySticker(node, { ...st, node: sn }, item);
      });
    });
  }

  function addNode(data) {
    const wrap = new THREE.Group();
    wrap.userData.uid = data.uid;
    const shadow = new THREE.Group();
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
    if (bg.decor === 'classroom' && !classroom) {
      classroom = classroomBackdrop();
      root.add(classroom);
    }
    if (classroom) classroom.visible = bg.decor === 'classroom';
    light = data.light;
    const f = 0.3 + 0.7 * light;
    stage.scene.background.set(bg.sky).multiplyScalar(f);
    groundMat.color.set(bg.ground).multiplyScalar(f);
    shadowMat.color.set(bg.ground).multiplyScalar(f * (0.9 - (1 - light) * 0.25));
    stage.light(light);
    // 光從左前方來；變暗時光源往左、往下移，影子往右拉長
    stage.dir.position.set(-4 - (1 - light) * 8, 8 - (1 - light) * 4, 6);
    sun.copy(stage.dir.position).normalize();
    stage.renderer.localClippingEnabled = true;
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

  /* 從物件的位置看：有眼睛貼紙就從貼紙的位置、朝貼紙面對的方向看；
     否則從頭部高度朝正面看（動物的頭在 +X，其餘朝 +Z）。 */
  const _eyeBox = new THREE.Box3();
  function eyePose(node) {
    node.wrap.updateMatrixWorld(true);
    const pos = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const st = node.data.stickers.find((s) => EYES.includes(s.type) && node.stickers.get(s.id));
    const look = node.model.userData.look;
    if (st) {
      const sn = node.stickers.get(st.id);
      sn.getWorldPosition(pos);
      sn.getWorldDirection(dir);
    } else if (look) {
      // 「像什麼」零件的眼睛：從兩眼中間、朝臉的方向看
      node.model.localToWorld(pos.fromArray(look.p));
      dir.fromArray(look.dir).transformDirection(node.model.matrixWorld);
    } else {
      const front = getAsset(node.data.assetId).cat === 'animal' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      dir.copy(front).applyQuaternion(node.wrap.quaternion);
      _eyeBox.setFromObject(node.model);
      const half = node.model.userData.r * node.wrap.scale.x;
      _eyeBox.getCenter(pos);
      pos.y = _eyeBox.min.y + (_eyeBox.max.y - _eyeBox.min.y) * 0.85;
      pos.addScaledVector(dir, half * 0.6);
    }
    dir.y = clamp(dir.y, -0.25, 0.25);
    dir.normalize();
    pos.y = Math.max(pos.y, 0.06);
    return { pos, dir };
  }

  /** 把透視鏡頭擺到物件的眼睛位置；yaw、pitch 是轉頭的角度 */
  function aimEye(stage, node, yaw = 0, pitch = 0) {
    const { pos, dir } = eyePose(node);
    const a = Math.atan2(dir.x, dir.z) + yaw;
    const p = clamp(Math.asin(dir.y) + pitch, -0.9, 0.9);
    stage.eye.position.copy(pos);
    stage.eye.lookAt(pos.x + Math.sin(a) * Math.cos(p), pos.y + Math.sin(p), pos.z + Math.cos(a) * Math.cos(p));
    stage.eye.updateMatrixWorld();
  }

  return { root, objects, nodes, addNode, setModel, refresh, load, look, clear, buildSticker, applySticker, supports, into, restY, settle, aimEye };
}

const EYES = ['eyes', 'happy', 'angry', 'sad', 'sleepy', ...CHARACTER_EYES.map((e) => e.id)];
const hasEyeSticker = (d) => (d.stickers || []).some((s) => EYES.includes(s.type));

/** 這個物件要接的「像什麼」零件：已經貼了表情貼紙就不再接零件的眼睛、嘴巴，才不會有兩張臉 */
function likeOf(d) {
  if (!d.like || !hasEyeSticker(d)) return d.like;
  return { ...d.like, parts: (d.like.parts || []).filter((p) => !['eyes', 'mouth', 'beak'].includes(p.id)) };
}

/** 手上的物件也一樣：貼了表情貼紙的不接零件的臉 */
const heldOf = (held) => held && Object.fromEntries(Object.entries(held).map(([k, h]) => [k, h && { ...h, like: likeOf(h) }]));

/** 人和動物本來就有臉，不再貼表情 */
const hasFace = (a) => !!a && (a.cat === 'animal' || a.cat === 'people');

/** 這個物件有沒有「眼睛」可以看出去 */
export function canPeek(d) {
  const a = getAsset(d.assetId);
  return !!a && (a.cat === 'animal' || a.cat === 'people' || hasEyeSticker(d) || !!(d.like && (d.like.parts || []).some((p) => p.id === 'eyes')));
}

export function newScene(assetId, pose) {
  return { bg: 'white', light: 1, objects: [{ uid: uid(), assetId, pose: pose || null, x: 0, z: 0, rotY: 0.4, scale: 1, stickers: [] }] };
}

/** 把場景資料畫成一張圖（JPEG dataURL） */
export function captureScene(stage, data, maxW = 1280, { eye } = {}) {
  const world = createWorld();
  const was = stage.active;
  stage.scene.add(world.root);
  const hidden = stage.scene.children.filter((c) => c.isGroup && c !== world.root && c.visible);
  hidden.forEach((c) => { c.visible = false; });
  const cam = { p: stage.camera.position.clone(), q: stage.camera.quaternion.clone() };
  const bg = stage.scene.background.clone();
  stage.pitched();
  world.load(stage, data);
  world.settle(); // 範例只寫了 x、z，疊在別的東西上的高度在這裡算
  const from = eye ? world.nodes.get(eye) : null;
  if (from) {
    // 從這個物件的位置看出去，自己不入鏡
    world.aimEye(stage, from);
    from.wrap.visible = false;
    from.shadow.visible = false;
    stage.render(stage.eye);
  } else {
    stage.render(stage.camera);
  }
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

/* ---------- 場景檢視：只看不改，鏡頭滑到指定的物件 ---------- */

/**
 * 「發現」用的場景：照場景資料擺好，鏡頭可以滑到整個畫面或其中幾個物件。
 * free 是畫面上沒被面板蓋住的區域（0–1 的比例），鏡頭把目標擺在這一塊的中間。
 */
export function createSceneView(stage) {
  const world = createWorld();
  world.root.visible = false;
  stage.scene.add(world.root);
  const base = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  const cur = { x: 0, y: 0, zoom: 1 };
  const goal = { x: 0, y: 0, zoom: 1 };
  let free = { x: 0, y: 0, w: 1, h: 1 };
  let target = null;
  let live = false;
  let eyeNode = null; // 正從這個物件的眼睛看出去
  let eyeYaw = 0;
  let eyePitch = 0;

  /** 透視鏡頭的畫面中心也挪到 free 的中間，正前方的東西不會被面板蓋住 */
  function offsetEye() {
    const fx = (free.x + free.w / 2) * stage.W;
    const fy = (free.y + free.h / 2) * stage.H;
    stage.eye.setViewOffset(stage.W, stage.H, stage.W / 2 - fx, stage.H / 2 - fy, stage.W, stage.H);
  }
  function unpeek() {
    if (!eyeNode) return;
    eyeNode.wrap.visible = true;
    world.refresh(eyeNode);
    eyeNode = null;
    stage.eye.clearViewOffset();
    stage.view = stage.camera;
  }

  function apply() {
    stage.camera.position.copy(base).addScaledVector(right, cur.x).addScaledVector(up, cur.y);
    stage.camera.zoom = cur.zoom;
    stage.camera.updateProjectionMatrix();
    stage.camera.updateMatrixWorld();
  }

  /** 算出把這幾個物件（null 是全部）放進 free 的鏡頭位置與倍率 */
  function aim() {
    const picked = target ? target.map((id) => world.nodes.get(id)).filter(Boolean) : [];
    const nodes = picked.length ? picked : [...world.nodes.values()];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    nodes.forEach((n) => {
      n.wrap.updateMatrixWorld(true);
      box.setFromObject(n.wrap);
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(base);
        const x = corner.dot(right);
        const y = corner.dot(up);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    });
    if (!nodes.length) { x0 = y0 = -1; x1 = y1 = 1; }
    const whole = !picked.length;
    const pad = whole ? 1.3 : picked.length > 1 ? 1.5 : 2.4; // 單一物件留多一點周圍，看得到它旁邊有什麼
    const fit = Math.min((free.w * stage.viewW) / ((x1 - x0) * pad), (free.h * stage.viewH) / ((y1 - y0) * pad));
    goal.zoom = clamp(fit, 0.3, whole ? 1.15 : 4);
    // free 的中心離畫面中心多遠（世界單位，倍率 1 時）
    const ox = (free.x + free.w / 2 - 0.5) * stage.viewW;
    const oy = (0.5 - (free.y + free.h / 2)) * stage.viewH;
    goal.x = (x0 + x1) / 2 - ox / goal.zoom;
    goal.y = (y0 + y1) / 2 - oy / goal.zoom;
  }

  return {
    keepsLook: true,
    enter(data) {
      stage.pitched();
      base.copy(stage.camera.position);
      right.set(1, 0, 0).applyQuaternion(stage.camera.quaternion);
      up.set(0, 1, 0).applyQuaternion(stage.camera.quaternion);
      world.root.visible = true;
      world.load(stage, data);
      world.settle();
      live = true;
      target = null;
      aim();
      Object.assign(cur, goal);
      apply();
    },
    leave() {
      unpeek();
      live = false;
      world.root.visible = false;
      world.clear();
      stage.camera.zoom = 1;
      stage.camera.updateProjectionMatrix();
      stage.pitched();
      stage.resetLook();
    },
    /** uids：要看的物件；null 看整個畫面。jump 為 true 時直接到位 */
    focus(uids, jump) {
      target = uids && uids.length ? uids : null;
      aim();
      if (jump || stage.reduced) { Object.assign(cur, goal); apply(); }
    },
    setFree(rect) { free = rect; if (live) { aim(); Object.assign(cur, goal); apply(); if (eyeNode) offsetEye(); } },
    /** 從這個物件的眼睛看出去，自己不入鏡；回傳有沒有成功 */
    peek(uid) {
      unpeek();
      const n = world.nodes.get(uid);
      if (!n) return false;
      eyeNode = n;
      eyeYaw = eyePitch = 0;
      n.wrap.visible = false;
      n.shadow.visible = false;
      world.aimEye(stage, n);
      offsetEye();
      stage.view = stage.eye;
      return true;
    },
    unpeek,
    get peeking() { return !!eyeNode; },
    /** 拖曳轉頭 */
    turn(dx, dy) {
      if (!eyeNode) return;
      eyeYaw += dx * 0.005;
      eyePitch = clamp(eyePitch + dy * 0.004, -0.7, 0.7);
      world.aimEye(stage, eyeNode, eyeYaw, eyePitch);
    },
    update(dt) {
      if (!live) return;
      const k = 1 - Math.exp(-dt * 5.5);
      cur.x += (goal.x - cur.x) * k;
      cur.y += (goal.y - cur.y) * k;
      cur.zoom *= Math.pow(goal.zoom / cur.zoom, k);
      apply();
    },
    /** 這個位置按到哪個物件 */
    pick(ev) {
      stage.raycaster.setFromCamera(stage.ndc(ev), stage.camera);
      const hit = stage.raycaster.intersectObjects(world.objects.children, true)[0];
      for (let o = hit && hit.object; o; o = o.parent) if (o.userData.uid && world.nodes.has(o.userData.uid)) return o.userData.uid;
      return null;
    },
  };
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
  let peek = null;         // 從物件的位置看：{ uid, yaw, pitch }
  const tagEls = new Map(); // 名牌：uid → 元素
  const pointers = new Map();
  let pinch = null;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const _p = new THREE.Vector3();
  const _box = new THREE.Box3();
  const _up = new THREE.Vector3();

  let gizmo, tools, bar, tagsEl, peekEl;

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
    if (i < 0 || i >= history.length || peek) return;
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
    p.y -= n.model.userData.lift || 0; // 貼紙的位置記在本體上，模型被腳、輪子抬高多少要扣回來
    const normal = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    normal.applyQuaternion(n.wrap.quaternion.clone().invert());
    return { p: p.toArray(), n: normal.toArray(), d: h.distance };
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
      if (n.data.like) { world.setModel(n); world.refresh(n); } // 撕掉表情貼紙，零件的眼睛回來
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
    if (!n || hasFace(getAsset(n.data.assetId))) return;
    if (n.data.like) {
      // 貼表情貼紙時，零件的眼睛、嘴巴先收起來，貼紙才會貼在本體的表面上
      n.data.stickers.push({ type });
      world.setModel(n);
      world.refresh(n);
      n.data.stickers.pop();
    }
    const c = screenBox(n.wrap);
    // 先試偏上的位置（臉通常在上半部）；往下有明顯更靠近鏡頭的面，就改貼在那裡
    let at = null;
    [0.36, 0.5, 0.64].forEach((f) => {
      const ndc = new THREE.Vector2(((c.x + c.w / 2) / stage.W) * 2 - 1, -((c.y + c.h * f) / stage.H) * 2 + 1);
      const hit = surfaceHit(n, ndc);
      if (hit && (!at || hit.d < at.d - 0.2 * n.wrap.scale.x)) at = hit;
    });
    at = at || { p: [0, n.model.userData.h * 0.65, n.model.userData.r], n: [0, 0, 1] };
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
    held[k] = { assetId: o.assetId, pose: o.pose, scale: o.scale, rotY: o.rotY, stickers: o.stickers, as: o.as || '', like: o.like, likeFor: o.likeFor };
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
      uid: uid(), assetId: h.assetId, pose: h.pose || null, scale: h.scale || 1, rotY: h.rotY ?? 0.4, stickers: h.stickers || [], as: h.as || '', like: h.like, likeFor: h.likeFor,
      x: clamp(n.data.x + side * reach * Math.cos(n.data.rotY), -stage.viewW / 2, stage.viewW / 2),
      z: clamp(n.data.z - side * reach * Math.sin(n.data.rotY) + 0.3, -7.5, 8.5),
    });
    world.load(stage, data);
    renderTools();
    commit();
  }

  function setPose(p) {
    const n = node();
    if (!n) return;
    const before = allowedParts(n.data.assetId, n.data.pose).join();
    n.data.pose = p;
    delete n.data.joints;
    world.setModel(n);
    world.refresh(n);
    renderTools();
    commit();
    // 新姿勢能加的零件不一樣（書攤開）：照新的姿勢重新挑
    if (allowedParts(n.data.assetId, p).join() !== before) { delete n.data.likeFor; void syncLike(n.data.uid); }
  }

  /* --- 從物件的位置看 --- */

  function startPeek() {
    const n = node();
    if (!n || !canPeek(n.data)) return;
    peek = { uid: n.data.uid, yaw: 0, pitch: 0 };
    n.wrap.visible = false;
    n.shadow.visible = false;
    world.aimEye(stage, n);
    stage.view = stage.eye;
    el.dataset.peek = '1';
    pointers.clear();
    action = null;
    pinch = null;
    stage.canvas.style.cursor = 'grab';
    peekEl.focus();
  }

  function endPeek() {
    if (!peek) return;
    const n = world.nodes.get(peek.uid);
    if (n) { n.wrap.visible = true; world.refresh(n); }
    const seen = peek.uid;
    peek = null;
    stage.view = stage.camera;
    delete el.dataset.peek;
    stage.canvas.style.cursor = '';
    if (n && data.eye !== seen) { data.eye = seen; commit(); }
  }

  /* --- 畫布指標 --- */

  function onDown(ev) {
    stage.canvas.setPointerCapture(ev.pointerId);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (peek) { stage.canvas.style.cursor = 'grabbing'; return; }
    if (pointers.size === 2 && node() && !sel.stickerId) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), scale: node().data.scale, rotY: node().data.rotY, q: node().data.q ? orient(node().data, new THREE.Quaternion()) : null };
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
    if (peek) {
      // 拖曳＝轉頭
      const from = world.nodes.get(peek.uid);
      if (p && from) {
        peek.yaw += (ev.clientX - p.x) * 0.005;
        peek.pitch = clamp(peek.pitch + (ev.clientY - p.y) * 0.004, -0.7, 0.7);
        p.x = ev.clientX;
        p.y = ev.clientY;
        world.aimEye(stage, from, peek.yaw, peek.pitch);
      }
      return;
    }
    if (p) { p.x = ev.clientX; p.y = ev.clientY; }
    const n = node();
    if (pinch && pointers.size === 2 && n) {
      const [a, b] = [...pointers.values()];
      n.data.scale = clamp(pinch.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), 0.1, 12);
      const turn = -(Math.atan2(b.y - a.y, b.x - a.x) - pinch.ang);
      n.data.rotY = pinch.rotY + turn;
      if (pinch.q) turnFrom(n.data, pinch.q, AXIS_Y, turn);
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
        // 指到放得下自己的容器上半部（杯口、碗口）就放進去；
        // 指到其他側面（桌腳、桌緣）時停在那個面的前方，不會穿到物件後面去
        g = world.into(n.data, hit.object, hit.point);
        if (!g) {
          g = hit.point;
          if (_up.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).y <= 0.5) g.addScaledVector(_up.setY(0), 0.05);
        }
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
    if (peek) { stage.canvas.style.cursor = 'grab'; return; }
    stage.canvas.style.cursor = '';
    if (pinch && pointers.size < 2) { pinch = null; commit(); return; }
    if (action && action.moved) commit();
    action = null;
  }

  function onWheel(ev) {
    const n = node();
    if (!n || peek) return;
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
    if (ev.target.closest('input, textarea, [contenteditable]')) {
      if (ev.key === 'Enter' && !ev.isComposing && ev.target.matches('.as-input')) ev.target.blur();
      return;
    }
    if (peek) { if (ev.key === 'Escape') endPeek(); return; }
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
      case '[': case ']': {
        const turn = ev.key === '[' ? -0.15 : 0.15;
        if (st) st.rot -= turn;
        else {
          if (d.q) turnFrom(d, orient(d, new THREE.Quaternion()), AXIS_Y, turn);
          d.rotY += turn;
        }
        break;
      }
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
      y: ev.clientY,
      q: orient(n.data, new THREE.Quaternion()),
      tilted: !!n.data.q,
      axis: null, // 上方把手：先看拖曳方向，左右＝轉向，上下＝前後傾倒
    };    const handle = ev.currentTarget;
    handle.setPointerCapture(ev.pointerId);
    const move = (e) => {
      if (kind === 'scale') {
        const k = Math.hypot(e.clientX - cx, e.clientY - cy) / start.d;
        if (st) st.s = clamp(start.scale * k, 0.3, 5);
        else n.data.scale = clamp(start.scale * k, 0.1, 12);
      } else if (st) {
        st.rot = start.rot - (Math.atan2(e.clientY - cy, e.clientX - cx) - start.a);
      } else {
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (!start.axis) {
          if (Math.hypot(dx, dy) < 8) return;
          start.axis = Math.abs(dx) >= Math.abs(dy) ? 'yaw' : 'tip';
        }
        if (start.axis === 'yaw') {
          n.data.rotY = start.rot + dx * 0.012;
          if (start.tilted) turnFrom(n.data, start.q, AXIS_Y, dx * 0.012);
        } else {
          turnFrom(n.data, start.q, AXIS_X, dy * 0.012);
        }
      }
      world.refresh(n);
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      if (!st) { settleUpright(n.data); world.refresh(n); renderTools(); }
      commit();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  function renderTools() {
    const n = node();
    if (!n) { gizmo.hidden = true; tools.hidden = true; return; }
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
      // 縮圖畫出物件現在的樣子（姿勢、像什麼零件），場景裡有兩個一樣的素材時才分得出來
      const item = (o, attr, on) => `<button type="button" class="pose${on ? ' on' : ''}" aria-pressed="${on}" ${attr}${!on && full ? ' disabled' : ''}><img src="${thumb(o.assetId, o.pose || undefined, likeOf(o))}" alt=""><span>${esc(getAsset(o.assetId).name)}</span></button>`;
      row = ['r', 'l'].filter((k) => held[k]).map((k) => item(held[k], `data-drop="${k}"`, true)).join('')
        + data.objects.filter((o) => o.uid !== n.data.uid && canHold(o)).map((o) => item(o, `data-take="${o.uid}"`, false)).join('');
    } else if (sub === 'sticker' && !hasFace(a)) {
      row = stickerRow(n);
    }
    gizmo.dataset.kind = isSticker ? 'sticker' : 'object';
    tools.innerHTML = `
      <div class="tool-row">
        ${!isSticker ? `<input class="as-input" value="${esc(n.data.as || '')}" placeholder="像…" aria-label="像什麼" maxlength="8" autocomplete="off" data-uid="${n.data.uid}">` : ''}
        ${!isSticker && canPeek(n.data) ? `<button type="button" class="icon-btn" aria-label="視角" title="視角" data-tool="peek">${ICON.eye}</button>` : ''}
        ${!isSticker && a.poses ? `<button type="button" class="icon-btn${sub === 'pose' ? ' on' : ''}" aria-label="姿勢" title="姿勢" aria-expanded="${sub === 'pose'}" data-tool="pose">${ICON.pose}</button>` : ''}
        ${!isSticker && a.hands ? `<button type="button" class="icon-btn${sub === 'hold' ? ' on' : ''}" aria-label="拿" title="拿" aria-expanded="${sub === 'hold'}" data-tool="hold"${holdable(n) ? '' : ' disabled'}>${ICON.hold}</button>` : ''}
        ${hasFace(a) ? '' : `<button type="button" class="icon-btn${sub === 'sticker' ? ' on' : ''}" aria-label="表情" title="表情" aria-expanded="${sub === 'sticker'}" data-tool="sticker">${ICON.sticker}</button>`}
        ${!isSticker ? `<button type="button" class="icon-btn" aria-label="複製" title="複製" data-tool="copy">${ICON.copy}</button>` : ''}
        <button type="button" class="icon-btn" aria-label="刪除" title="刪除" data-tool="delete">${ICON.trash}</button>
      </div>
      ${row ? `<div class="tool-row sub">${row}</div>` : ''}`;
  }

  /** 表情選項；名牌打了角色名字，就多一個那個角色的眼睛 */
  function stickerRow(n) {
    const btn = (id, name, icon) => `<button type="button" class="sticker" aria-label="${esc(name)}" title="${esc(name)}" data-sticker="${id}">${icon}</button>`;
    const extra = hiddenEyesFor(n.data.as);
    return STICKERS.map((s) => btn(s.id, s.name, STICKER_ICON[s.id])).join('')
      + (extra ? btn(extra.id, extra.name, eyeIcon(extra.id)) : '');
  }

  function onToolsClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.take) { take(d.take); return; }
    if (d.drop) { putDown(d.drop); return; }
    if (d.tool === 'pose' || d.tool === 'sticker' || d.tool === 'hold') { sub = sub === d.tool ? null : d.tool; renderTools(); return; }
    if (d.tool === 'peek') { startPeek(); return; }
    if (d.tool === 'copy') duplicate();
    if (d.tool === 'delete') removeSelected();
    if (d.pose) setPose(d.pose);
    if (d.sticker) addSticker(d.sticker);
  }

  /* --- 名牌：這個物件在場景裡變成什麼 --- */

  let nameTimer = 0;

  /* --- 像什麼零件：名牌寫了像什麼，就請 AI 挑零件接到物件上 --- */

  const likeTimers = new Map();
  const likeWaiting = new Set(); // 正在等 AI 挑零件的物件：等的時候輕輕縮放
  const likePops = new Map();    // 零件剛接上的物件 → 開始的時間：彈一下

  /** 等待和接上零件的動態。不用文字：物件自己動，學生就知道它正在變 */
  function animateLike(now) {
    if (stage.reduced) return;
    likeWaiting.forEach((id) => {
      const n = world.nodes.get(id);
      if (n) n.model.scale.setScalar(1 + 0.035 * Math.sin(now * 9));
    });
    likePops.forEach((t0, id) => {
      const n = world.nodes.get(id);
      const p = (now - t0) / 0.35;
      if (!n || p >= 1) { if (n) n.model.scale.setScalar(1); likePops.delete(id); return; }
      n.model.scale.setScalar(1 + 0.14 * Math.sin(p * Math.PI) * (1 - p));
    });
  }
  function stopWaiting(id) {
    if (!likeWaiting.delete(id)) return;
    const n = world.nodes.get(id);
    if (n) n.model.scale.setScalar(1);
  }
  const likeSeen = new Map(); // 這次開網頁問過的：素材、姿勢、名牌 → 結果

  /** 名牌停下來一會兒才問，打到一半的字不送 */
  function scheduleLike(id) {
    clearTimeout(likeTimers.get(id));
    likeTimers.set(id, setTimeout(() => { likeTimers.delete(id); void syncLike(id); }, 1500));
  }

  /** 把物件的零件換成 parts（null 是拿掉）；一件都接不上就當成沒有 */
  function applyLike(o, parts) {
    if (parts) o.like = { parts }; else delete o.like;
    const n = world.nodes.get(o.uid);
    if (n) {
      world.setModel(n);
      if (o.like && !n.model.userData.likePlaced) { delete o.like; world.setModel(n); }
      world.refresh(n);
      // 正在打名牌時不重畫工具列，輸入框才不會跳掉
      if (sel && sel.uid === o.uid && !(document.activeElement && document.activeElement.matches('.as-input'))) renderTools();
      commit();
    } else {
      store.save();
    }
  }

  async function syncLike(id) {
    const find = () => data && data.objects.find((x) => x.uid === id);
    const o = find();
    if (!o) return;
    const text = (o.as || '').trim();
    if ((o.likeFor || '') === text) return;
    if (!text) { delete o.likeFor; applyLike(o, null); return; }
    if (!Object.hasOwn(PROFILES, o.assetId) || !allowedParts(o.assetId, o.pose).length) return;
    const key = `${o.assetId}|${o.pose || ''}|${text}`;
    let result = likeSeen.get(key);
    if (!result) {
      await refreshSession();
      if (!apiState.enabled || !apiState.signedIn) return;
      likeWaiting.add(id);
      try { result = await likeParts({ asset: o.assetId, pose: o.pose || '', object: getAsset(o.assetId).name, text: `像${text}` }); }
      catch { return; }
      finally { stopWaiting(id); }
      likeSeen.set(key, result);
    }
    // 等的時候名牌又改了、姿勢換了、物件不在了：這次的結果不用
    const now = find();
    if (!now || `${now.assetId}|${now.pose || ''}|${(now.as || '').trim()}` !== key) return;
    now.likeFor = text;
    applyLike(now, result.kind === 'parts' && result.parts.length ? result.parts : null);
    if (now.like) likePops.set(id, performance.now() / 1000);
  }

  function onToolsInput(ev) {
    const t = ev.target;
    if (!t.matches('.as-input')) return;
    const o = data.objects.find((x) => x.uid === t.dataset.uid);
    if (!o) return;
    o.as = t.value.trim();
    // 表情選項開著的話，只換那一排，輸入框保持在打字的狀態
    const row = sub === 'sticker' && tools.querySelector('.tool-row.sub');
    const n = world.nodes.get(o.uid);
    if (row && n) row.innerHTML = stickerRow(n);
    // 邊打邊存進資料，換選別的物件時輸入到一半的字不會掉
    clearTimeout(nameTimer);
    nameTimer = setTimeout(commit, 400);
    // 注音還在選字時不算打完
    if (!ev.isComposing) scheduleLike(o.uid);
  }

  function syncTags() {
    world.nodes.forEach((n, id) => {
      const text = (!sel || sel.uid !== id) && n.data.as ? n.data.as : '';
      let t = tagEls.get(id);
      if (!text) { if (t) { t.remove(); tagEls.delete(id); } return; }
      if (!t) {
        t = document.createElement('span');
        t.className = 'tag';
        tagsEl.appendChild(t);
        tagEls.set(id, t);
      }
      if (t.textContent !== text) t.textContent = text;
      const b = screenBox(n.model);
      t.style.transform = `translate(${(b.x + b.w / 2).toFixed(1)}px, ${Math.max(b.y - 8, 110).toFixed(1)}px) translate(-50%, -100%)`;
    });
    tagEls.forEach((t, id) => { if (!world.nodes.has(id)) { t.remove(); tagEls.delete(id); } });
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
    if (d.open) { select(null); overlay = true; renderBar(); bar.querySelector('.sheet-item').focus(); return; }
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
      <div class="tags" aria-hidden="true"></div>
      <div class="tools" hidden></div>
      <div class="scene-bar"></div>
      <button type="button" class="icon-btn solid peek-exit" aria-label="返回" title="返回">${ICON.back}</button>`;
    tagsEl = el.querySelector('.tags');
    tagEls.clear();
    peekEl = el.querySelector('.peek-exit');
    peekEl.addEventListener('click', endPeek);
    gizmo = el.querySelector('.gizmo');
    tools = el.querySelector('.tools');
    bar = el.querySelector('.scene-bar');
    gizmo.querySelector('.rot').addEventListener('pointerdown', (e) => handleDrag('rot', e));
    gizmo.querySelector('.size').addEventListener('pointerdown', (e) => handleDrag('scale', e));
    tools.addEventListener('click', onToolsClick);
    tools.addEventListener('input', onToolsInput);
    // iPad 的 Safari 選完字時，最後一個 input 事件還算在選字中，要等 compositionend 才知道打完了
    tools.addEventListener('compositionend', (ev) => { if (ev.target.matches('.as-input')) scheduleLike(ev.target.dataset.uid); });
    bar.addEventListener('click', onBarClick);
    bar.addEventListener('pointerdown', onBarDown);
    bar.addEventListener('input', onBarInput);
    bar.addEventListener('change', onBarChange);
  }

  return {
    keepsLook: true,
    update() {
      animateLike(performance.now() / 1000);
      if (peek) return;
      syncTags();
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
      tools.style.transform = `translate(${tx}px, ${ty}px)`;
    },
    resize() {},
    undo: () => restore(hIndex - 1),
    redo: () => restore(hIndex + 1),
    canUndo: () => !peek && hIndex > 0,
    canRedo: () => !peek && hIndex < history.length - 1,
    enter(a) {
      asset = a;
      const project = store.project(a.id);
      if (!project.scene) project.scene = newScene(a.id, project.pose);
      data = project.scene;
      // 主角的名牌先帶入選好的聯想；改過或清空之後就照學生填的
      const lead = data.objects.find((o) => o.assetId === a.id);
      const link = store.pickedLink(a.id);
      const filled = !!(lead && lead.as === undefined && link);
      if (filled) { lead.as = link.like.slice(0, 8); store.save(); }
      peek = null;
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
      // 名牌剛帶入聯想的那一次，順便照它挑零件；之後只有學生改名牌才會再挑
      if (filled) void syncLike(lead.uid);
      const c = stage.canvas;
      c.addEventListener('pointerdown', onDown);
      c.addEventListener('pointermove', onMove);
      c.addEventListener('pointerup', onUp);
      c.addEventListener('pointercancel', onUp);
      c.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('keydown', onKey);
    },
    leave() {
      clearTimeout(nameTimer);
      likeTimers.forEach((t) => clearTimeout(t));
      likeTimers.clear();
      likeWaiting.clear();
      likePops.clear();
      if (peek) endPeek();
      store.project(asset.id).scene = data;
      store.save();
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
