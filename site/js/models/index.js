import * as THREE from 'three';
import { broccoli, toast, baguette, onigiri, donut, apple, banana, cottonCandy, bokChoy } from './food.js';
import { pencil, eraser, ruler, scissors, clip, book } from './stationery.js';
import { cardboard, cup, toothbrush, sponge, knife, bowl, crown, phone, laptop } from './daily.js';
import { tree, factory, school, bicycle } from './outdoor.js';
import { chair, table, lamp, sofa } from './furniture.js';
import { cat, dog, fish, bird } from './animals.js';
import { person, kid } from './people.js';

export const CATEGORIES = [
  { id: 'food', name: '食物' },
  { id: 'stationery', name: '文具' },
  { id: 'daily', name: '日用品' },
  { id: 'furniture', name: '家具' },
  { id: 'animal', name: '動物' },
  { id: 'people', name: '人物' },
  { id: 'outdoor', name: '戶外' },
];

/** size：放進場景時的自然大小（最長邊，世界單位） */
export const ASSETS = [
  { id: 'broccoli', name: '花椰菜', cat: 'food', size: 0.8, build: broccoli },
  { id: 'cat', name: '貓', cat: 'animal', size: 1.0, build: cat, poses: [{ id: 'walk', name: '走' }, { id: 'sit', name: '坐' }, { id: 'loaf', name: '縮' }] },
  { id: 'pencil', name: '鉛筆', cat: 'stationery', size: 0.8, build: pencil },
  { id: 'cardboard', name: '紙箱', cat: 'daily', size: 1.0, build: cardboard },
  { id: 'chair', name: '椅子', cat: 'furniture', size: 1.6, build: chair },
  { id: 'person', name: '人', cat: 'people', size: 2.0, build: person, poses: [{ id: 'stand', name: '站' }, { id: 'walk', name: '走' }, { id: 'sit', name: '坐' }, { id: 'hold', name: '拿' }, { id: 'swing', name: '揮刀' }] },
  { id: 'toast', name: '吐司', cat: 'food', size: 0.5, build: toast },
  { id: 'cup', name: '杯子', cat: 'daily', size: 0.45, build: cup },
  { id: 'fish', name: '魚', cat: 'animal', size: 0.6, build: fish },
  { id: 'scissors', name: '剪刀', cat: 'stationery', size: 0.7, build: scissors },
  { id: 'sofa', name: '沙發', cat: 'furniture', size: 2.0, build: sofa },
  { id: 'onigiri', name: '飯糰', cat: 'food', size: 0.5, build: onigiri },
  { id: 'knife', name: '刀', cat: 'daily', size: 0.7, build: knife },
  { id: 'dog', name: '狗', cat: 'animal', size: 1.2, build: dog, poses: [{ id: 'walk', name: '走' }, { id: 'sit', name: '坐' }] },
  { id: 'baguette', name: '長條麵包', cat: 'food', size: 1.0, build: baguette },
  { id: 'eraser', name: '橡皮擦', cat: 'stationery', size: 0.35, build: eraser },
  { id: 'lamp', name: '檯燈', cat: 'furniture', size: 1.3, build: lamp },
  { id: 'kid', name: '小孩', cat: 'people', size: 1.4, build: kid, poses: [{ id: 'stand', name: '站' }, { id: 'run', name: '跑' }] },
  { id: 'sponge', name: '海綿', cat: 'daily', size: 0.45, build: sponge },
  { id: 'apple', name: '蘋果', cat: 'food', size: 0.45, build: apple },
  { id: 'bird', name: '鳥', cat: 'animal', size: 0.5, build: bird },
  { id: 'book', name: '書', cat: 'stationery', size: 0.55, build: book },
  { id: 'tree', name: '大樹', cat: 'outdoor', size: 3.0, build: tree },
  { id: 'ruler', name: '尺', cat: 'stationery', size: 0.9, build: ruler },
  { id: 'donut', name: '甜甜圈', cat: 'food', size: 0.45, build: donut },
  { id: 'table', name: '桌子', cat: 'furniture', size: 1.8, build: table },
  { id: 'toothbrush', name: '牙刷', cat: 'daily', size: 0.7, build: toothbrush },
  { id: 'banana', name: '香蕉', cat: 'food', size: 0.6, build: banana },
  { id: 'clip', name: '迴紋針', cat: 'stationery', size: 0.3, build: clip },
  { id: 'cottoncandy', name: '棉花糖', cat: 'food', size: 0.9, build: cottonCandy },
  { id: 'bicycle', name: '腳踏車', cat: 'outdoor', size: 1.7, build: bicycle },
  { id: 'phone', name: '手機', cat: 'daily', size: 0.32, build: phone },
  { id: 'bokchoy', name: '青菜', cat: 'food', size: 0.6, build: bokChoy },
  { id: 'school', name: '學校', cat: 'outdoor', size: 3.6, build: school },
  { id: 'crown', name: '王冠', cat: 'daily', size: 0.5, build: crown },
  { id: 'bowl', name: '鐵碗', cat: 'daily', size: 0.5, build: bowl },
  { id: 'laptop', name: '電腦', cat: 'daily', size: 0.7, build: laptop },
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
 * userData: { assetId, pose, h, r }
 */
export function buildAsset(id, pose) {
  const asset = byId.get(id);
  const p = pose || defaultPose(asset);
  const model = asset.build(p);
  model.updateMatrixWorld(true);
  _box.setFromObject(model);
  _box.getSize(_size);
  _box.getCenter(_center);
  if (!norm.has(id)) norm.set(id, 1 / Math.max(_size.x, _size.y, _size.z));
  const s = norm.get(id);
  model.scale.setScalar(s);
  model.position.set(-_center.x * s, -_box.min.y * s, -_center.z * s);
  const g = new THREE.Group();
  g.add(model);
  g.userData = { assetId: id, pose: p, h: _size.y * s, r: (Math.max(_size.x, _size.z) * s) / 2 };
  return g;
}
