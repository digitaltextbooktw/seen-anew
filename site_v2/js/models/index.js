import * as THREE from 'three';
import { broccoli, toast, baguette, donut, apple, banana, cottonCandy, bokChoy } from './food.js';
import { pencil, eraser, ruler, scissors, clip, book } from './stationery.js';
import { cardboard, cup, toothbrush, sponge, knife, bowl, crown, phone, laptop } from './daily.js';
import { tree, factory, school, bicycle } from './outdoor.js';
import { bus, car, motorcycle } from './vehicles.js';
import { chair, table, lamp, sofa } from './furniture.js';
import { cat, dog, fish, bird } from './animals.js';
import { person, kid } from './people.js';
import { convenienceStore, bubbleTea, corn, waterBottle, ballpointPen, rabbit } from './additions.js';

import { softServe } from './icecream.js';
import { cake, spoon, fork, chopsticks, rice, hospital, schoolbag } from './meal.js';
import { sunflower, grass, milkCarton, taiwan } from './nature.js';
import { addLikeness } from './likeness.js';

export const CATEGORIES = [
  { id: 'food', name: '食物' },
  { id: 'stationery', name: '文具' },
  { id: 'daily', name: '日用品' },
  { id: 'furniture', name: '家具' },
  { id: 'animal', name: '動物' },
  { id: 'people', name: '人物' },
  { id: 'outdoor', name: '戶外' },
];

const UP = Math.PI / 2;

/**
 * size：放進場景時的自然大小（最長邊，世界單位）
 * grip：可以被人拿著。at 是握點（素材 build 的原始座標），rot 是放進手裡的旋轉；
 *       預設把素材的 +y 對到手背方向，前臂平舉時物件就是直立的。
 *       sided 表示物件有左右方向，換到另一隻手時要鏡射
 *       wear: 'head' 表示「拿」的時候改成戴在頭上；band 是帽圈半徑占物件外框半徑的比例
 * hands：有手，可以拿東西、可以擺四肢
 */
export const ASSETS = [
  { id: 'flower', name: '向日葵', cat: 'outdoor', size: 1.1, build: sunflower, grip: { at: [0.008, 0.4, 0] }, previewYaw: 0.25 },
  { id: 'grass', name: '草', cat: 'outdoor', size: 0.65, build: grass },
  { id: 'milk', name: '牛奶', cat: 'food', size: 0.6, build: milkCarton, grip: { at: [0, 0.42, 0] } },
  { id: 'taiwan', name: '臺灣', cat: 'outdoor', size: 2.2, build: taiwan, previewYaw: 0.15 },
  { id: 'softserve', name: '霜淇淋', cat: 'food', size: 0.65, build: softServe, grip: { at: [0, 0.32, 0] } },
  { id: 'cake', name: '蛋糕', cat: 'food', size: 0.5, build: cake, grip: { at: [0, 0.05, 0] } },
  { id: 'rice', name: '白飯', cat: 'food', size: 0.45, build: rice, grip: { at: [0, 0.04, 0] } },
  { id: 'spoon', name: '湯匙', cat: 'daily', size: 0.5, build: spoon, grip: { at: [0, 0, 0], rot: [UP, 0, 0.5] } },
  { id: 'chopsticks', name: '筷子', cat: 'daily', size: 0.6, build: chopsticks, grip: { at: [0, 0, 0], rot: [UP, 0, 0.5] } },
  { id: 'fork', name: '叉子', cat: 'daily', size: 0.5, build: fork, grip: { at: [0, 0, 0], rot: [UP, 0, 0.5] } },
  { id: 'schoolbag', name: '書包', cat: 'daily', size: 0.9, build: schoolbag, grip: { at: [0, 1.13, -0.04] } },
  { id: 'hospital', name: '醫院', cat: 'outdoor', size: 3.8, build: hospital },
  { id: 'conveniencestore', name: '便利商店', cat: 'outdoor', size: 3.6, build: convenienceStore },
  { id: 'bubbletea', name: '珍珠奶茶', cat: 'food', size: 0.55, build: bubbleTea, grip: { at: [0, 0.4, 0] } },
  { id: 'corn', name: '玉米', cat: 'food', size: 0.65, build: corn, grip: { at: [0, 0.13, 0] } },
  { id: 'waterbottle', name: '水壺', cat: 'daily', size: 0.6, build: waterBottle, grip: { at: [0, 0.5, 0] } },
  { id: 'ballpointpen', name: '原子筆', cat: 'stationery', size: 0.65, build: ballpointPen, grip: { at: [0, -0.35, 0] } },
  { id: 'rabbit', name: '兔子', cat: 'animal', size: 0.85, build: rabbit },
  { id: 'broccoli', name: '花椰菜', cat: 'food', size: 0.8, build: broccoli, grip: { at: [0, 0.2, 0] } },
  { id: 'cat', name: '貓', cat: 'animal', size: 1.0, build: cat, poses: [{ id: 'walk', name: '走' }, { id: 'sit', name: '坐' }, { id: 'loaf', name: '縮' }] },
  { id: 'pencil', name: '鉛筆', cat: 'stationery', size: 0.8, build: pencil, grip: { at: [-0.235, -0.186, 0], rot: [UP, 0, 0.9] } },
  { id: 'cardboard', name: '紙箱', cat: 'daily', size: 1.0, build: cardboard },
  { id: 'chair', name: '椅子', cat: 'furniture', size: 1.6, build: chair },
  { id: 'person', name: '人', cat: 'people', size: 2.0, build: person, poses: [{ id: 'stand', name: '站' }, { id: 'walk', name: '走' }, { id: 'sit', name: '坐' }, { id: 'hold', name: '拿' }], hands: true },
  { id: 'toast', name: '吐司', cat: 'food', size: 0.5, build: toast, grip: { at: [0, 0.1, 0] } },
  { id: 'cup', name: '杯子', cat: 'daily', size: 0.45, build: cup, grip: { at: [0.4, 0.32, 0], sided: true }, inside: { r: 0.265, top: 0.6 } },
  { id: 'fish', name: '魚', cat: 'animal', size: 0.6, build: fish },
  { id: 'scissors', name: '剪刀', cat: 'stationery', size: 0.7, build: scissors, grip: { at: [0, 0.33, 0] } },
  { id: 'sofa', name: '沙發', cat: 'furniture', size: 2.0, build: sofa },
  { id: 'knife', name: '刀', cat: 'daily', size: 0.7, build: knife, grip: { at: [0, 0, 0], rot: [UP, 0, 0.5] } },
  { id: 'dog', name: '狗', cat: 'animal', size: 1.2, build: dog, poses: [{ id: 'walk', name: '走' }, { id: 'sit', name: '坐' }] },
  { id: 'baguette', name: '長條麵包', cat: 'food', size: 1.0, build: baguette, grip: { at: [-0.7, 0.2, 0], rot: [UP, 0, UP] } },
  { id: 'eraser', name: '橡皮擦', cat: 'stationery', size: 0.35, build: eraser, grip: {} },
  { id: 'lamp', name: '檯燈', cat: 'furniture', size: 1.3, build: lamp },
  { id: 'kid', name: '小孩', cat: 'people', size: 1.4, build: kid, poses: [{ id: 'stand', name: '站' }, { id: 'run', name: '跑' }], hands: true },
  { id: 'sponge', name: '菜瓜布', cat: 'daily', size: 0.45, build: sponge, grip: {} },
  { id: 'apple', name: '蘋果', cat: 'food', size: 0.45, build: apple, grip: { at: [0, 0.1, 0] } },
  { id: 'bird', name: '鴿子', cat: 'animal', size: 0.5, build: bird },
  { id: 'book', name: '書', cat: 'stationery', size: 0.55, build: book, grip: { at: [0, 0.15, 0] }, poses: [{ id: 'closed', name: '闔上' }, { id: 'open', name: '打開' }] },
  { id: 'tree', name: '大樹', cat: 'outdoor', size: 3.0, build: tree },
  { id: 'ruler', name: '尺', cat: 'stationery', size: 0.9, build: ruler, grip: { at: [-0.8, 0, 0], rot: [UP - 1, 0, 0], sided: true } },
  { id: 'donut', name: '甜甜圈', cat: 'food', size: 0.45, build: donut, grip: {} },
  { id: 'table', name: '桌子', cat: 'furniture', size: 1.8, build: table },
  { id: 'toothbrush', name: '牙刷', cat: 'daily', size: 0.7, build: toothbrush, grip: { at: [-0.209, -0.341, 0], rot: [UP, 0, 0.55] } },
  { id: 'banana', name: '香蕉', cat: 'food', size: 0.6, build: banana, grip: { at: [0, 0.2, 0] } },
  { id: 'clip', name: '迴紋針', cat: 'stationery', size: 0.3, build: clip, grip: { at: [0, 0.2, 0] } },
  { id: 'cottoncandy', name: '棉花糖', cat: 'food', size: 0.9, build: cottonCandy, grip: { at: [0, 0.15, 0] } },
  { id: 'bicycle', name: '腳踏車', cat: 'outdoor', size: 1.7, build: bicycle },
  { id: 'bus', name: '公車', cat: 'outdoor', size: 4.8, build: bus, previewYaw: -0.65 },
  { id: 'car', name: '汽車', cat: 'outdoor', size: 3.0, build: car, previewYaw: -0.65 },
  { id: 'motorcycle', name: '摩托車', cat: 'outdoor', size: 1.6, build: motorcycle, previewYaw: -0.65 },
  { id: 'phone', name: '手機', cat: 'daily', size: 0.32, build: phone, grip: { at: [0, 0.25, 0], rot: [UP + 0.14, 0, 0] } },
  { id: 'bokchoy', name: '青菜', cat: 'food', size: 0.6, build: bokChoy, grip: { at: [0, 0.12, 0] } },
  { id: 'school', name: '學校', cat: 'outdoor', size: 3.6, build: school },
  { id: 'crown', name: '王冠', cat: 'daily', size: 0.5, build: crown, grip: { wear: 'head', band: 0.9 } },
  { id: 'bowl', name: '鐵碗', cat: 'daily', size: 0.5, build: bowl, grip: { at: [0, 0.035, 0] }, inside: { r: 0.503, top: 0.58 } },
  { id: 'laptop', name: '電腦', cat: 'daily', size: 0.7, build: laptop, grip: {} },
  { id: 'factory', name: '工廠', cat: 'outdoor', size: 3.2, build: factory },
];

const byId = new Map(ASSETS.map((a) => [a.id, a]));
export const getAsset = (id) => byId.get(id);
export const defaultPose = (asset) => (asset.poses ? asset.poses[0].id : null);

const norm = new Map();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

/**
 * 回傳正規化後的模型：底部在 y=0、x/z 置中、最長邊約為 1。
 * opts.joints：四肢的自訂方向；opts.held：{ l, r } 手上拿的物件資料
 * opts.like：{ parts } 「像什麼」零件（likeness.js），手上的物件各自帶自己的
 * userData: { assetId, pose, h, r, joints?, hands?, feet?, held?, lift? }
 */
export function buildAsset(id, pose, opts = {}) {
  const asset = byId.get(id);
  const p = asset.poses && asset.poses.some((x) => x.id === pose) ? pose : defaultPose(asset);
  const worn = (h) => { const a = h && byId.get(h.assetId); return !!(a && a.grip && a.grip.wear); };
  // 戴在頭上的東西不算手上拿著，手臂不用抬起來
  const inHand = opts.held && Object.fromEntries(Object.entries(opts.held).filter(([, h]) => !worn(h)));
  const model = asset.build(p, { ...opts, held: inHand });
  model.updateMatrixWorld(true);
  _box.setFromObject(model);
  _box.getSize(_size);
  _box.getCenter(_center);
  if (!norm.has(id)) {
    // Loading an open book first must not change its scale when it is closed later.
    const reference = p === defaultPose(asset) ? model : asset.build(defaultPose(asset));
    const dimensions = new THREE.Box3().setFromObject(reference).getSize(new THREE.Vector3());
    norm.set(id, 1 / Math.max(dimensions.x, dimensions.y, dimensions.z));
    if (reference !== model) reference.traverse((o) => o.geometry && o.geometry.dispose());
  }
  const s = norm.get(id);
  model.scale.setScalar(s);
  model.position.set(-_center.x * s, -_box.min.y * s, -_center.z * s);
  const g = new THREE.Group();
  g.add(model);
  const { joints, hands, feet, head } = model.userData;
  g.userData = { assetId: id, pose: p, h: _size.y * s, r: (Math.max(_size.x, _size.z) * s) / 2, joints, hands, feet, held: {} };
  // 先接零件，再把手上的東西放上去：零件是照本體的表面打線定位的
  if (opts.like) g.userData.likePlaced = addLikeness(g, opts.like).placed;
  if (hands && opts.held) {
    ['l', 'r'].forEach((k) => {
      const h = opts.held[k];
      const ha = h && byId.get(h.assetId);
      if (!ha || !ha.grip) return;
      const item = buildAsset(ha.id, h.pose, { like: h.like });
      if (ha.grip.wear === 'head' && head) {
        // 帽圈對齊頭圍，物件底部落在額頭上方
        const holder = new THREE.Group();
        holder.scale.setScalar(head.userData.r / (item.userData.r * (ha.grip.band || 1)));
        holder.add(item);
        head.add(holder);
        g.userData.held[k] = item;
        return;
      }
      // 握點從原始座標換到正規化後的座標，再把它對到手心
      const inner = item.children[0];
      const at = ha.grip.at || [0, 0, 0];
      const k2 = inner.scale.x;
      const pivot = new THREE.Group();
      pivot.position.set(-(at[0] * k2 + inner.position.x), -(at[1] * k2 + inner.position.y), -(at[2] * k2 + inner.position.z));
      pivot.add(item);
      // 有左右方向的物件（杯子的把手、尺）換手時轉半圈，杯身才會在身體這一側
      const spin = new THREE.Group();
      if (ha.grip.sided && k === 'l') spin.rotation.y = Math.PI;
      spin.add(pivot);
      const holder = new THREE.Group();
      holder.rotation.set(...(ha.grip.rot || [UP, 0, 0]));
      holder.scale.setScalar((ha.size * (h.scale || 1)) / asset.size / s);
      holder.add(spin);
      hands[k].add(holder);
      g.userData.held[k] = item;
    });
  }
  return g;
}
