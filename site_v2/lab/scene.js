// 加了零件的物件放進真正的場景（js/scene.js）：縮放、轉向、傾倒、疊放、放進容器、拿在手上、貼紙、影子。
// 每一格是一個場景資料，用 captureScene 畫出來。網址加 ?only=3 只畫第 3 格。
import * as THREE from 'three';
import { createStage } from '../js/stage.js';
import { captureScene } from '../js/scene.js';

const stage = createStage(document.getElementById('stage'));
const q = new URLSearchParams(location.search);

let n = 0;
const P = (...ids) => ({ parts: ids.map((x) => (typeof x === 'string' ? { id: x } : x)) });
const obj = (assetId, x, z, more = {}) => ({ uid: `o${++n}`, assetId, pose: null, x, z, rotY: 0.4, scale: 1, stickers: [], ...more });
/** 繞 axis 轉 angle 的四元數（傾倒用） */
const tilt = (axis, angle, yaw = 0.4) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), angle)
  .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)).toArray();

const CAR = P({ id: 'wheels', count: 4 }, 'headlights', { id: 'windows', count: 2 });
const BIRD = P('eyes', 'beak', 'wings', { id: 'legs', count: 2 });
const ELEPHANT = P('eyes', 'mouth', { id: 'legs', count: 4 }, 'tail');
const ROBOT = P('eyes', 'mouth', 'arms', { id: 'legs', count: 2 });
const ANGEL = P('wings', 'halo');
const eyes = (y, z) => [{ id: 's1', type: 'eyes', p: [0, y, z], n: [0, 0, 1], s: 1, rot: 0 }];

const SCENES = [
  { name: '縮放：菜瓜布像汽車 0.4、1、2.5 倍；杯子像大象 0.5、1、2 倍', zoom: 1.3, objects: [
    obj('sponge', -3.6, 1.5, { like: CAR, scale: 0.4 }), obj('sponge', -2.4, 1.5, { like: CAR }), obj('sponge', -0.2, 1.2, { like: CAR, scale: 2.5 }),
    obj('cup', 2.2, 2, { like: ELEPHANT, scale: 0.5 }), obj('cup', 3.2, 1.6, { like: ELEPHANT }), obj('cup', 4.8, 0.8, { like: ELEPHANT, scale: 2 }),
  ] },
  { name: '轉向：蘋果像小鳥、公車像飛機，各四個方向', zoom: 1.3, objects: [
    ...[0, 1.57, 3.14, 4.71].map((r, i) => obj('apple', -4.5 + i * 1.5, 2.2, { like: BIRD, rotY: r })),
    ...[0, 1.57, 3.14, 4.71].map((r, i) => obj('bus', -3.6 + i * 2.6, -0.6, { like: P('planeWings'), rotY: r, scale: 0.6 })),
  ] },
  { name: '傾倒：牛奶像機器人躺下、長條麵包像鱷魚立起來、人像天使往前倒、紙箱像房子側翻', zoom: 1.3, objects: [
    obj('milk', -4, 1.5, { like: ROBOT, q: tilt([1, 0, 0], 1.57) }),
    obj('baguette', -1.6, 1.5, { like: P('eyes', 'mouth', { id: 'legs', count: 4 }, 'tail'), q: tilt([0, 0, 1], 1.3) }),
    obj('person', 1.2, 1, { like: ANGEL, q: tilt([1, 0, 0], 1.2) }),
    obj('cardboard', 3.8, 1.2, { like: P('roof', { id: 'windows', count: 2 }), q: tilt([0, 0, 1], 0.9) }),
  ] },
  { name: '疊放：桌上的菜瓜布車和杯子大象；橡皮擦放在紙箱房子的屋頂上；蘋果放在人像天使的頭上（光環不承重）；吐司放在公車飛機的機翼上', zoom: 1.15, objects: [
    obj('table', -3.4, 0.5), obj('sponge', -3.8, 0.5, { like: CAR }), obj('cup', -2.9, 0.6, { like: ELEPHANT }),
    obj('cardboard', -0.6, 1.2, { like: P('roof', { id: 'windows', count: 2 }), scale: 1.6 }), obj('eraser', -0.6, 1.2),
    obj('person', 1.6, 1.2, { like: ANGEL }), obj('apple', 1.6, 1.2, { scale: 0.7 }),
    obj('bus', 4.2, 0.8, { like: P('planeWings'), rotY: 1.2 }), obj('toast', 4.9, 1.9, { scale: 0.8 }),
  ] },
  { name: '容器：長了腳的杯子、長了腳的鐵碗，裡面放橡皮擦和蘋果；長了翅膀的蘋果放不進杯子（架在杯緣）', zoom: 1.6, objects: [
    obj('cup', -3, 1.5, { like: ROBOT, scale: 2.4 }), obj('eraser', -3, 1.5, { scale: 0.5, like: P('eyes') }),
    obj('bowl', 0, 1.5, { like: P('eyes', 'mouth', { id: 'legs', count: 4 }), scale: 2 }), obj('apple', 0, 1.5, { scale: 0.9 }),
    obj('cup', 3, 1.5, { scale: 2.4 }), obj('apple', 3, 1.5, { scale: 0.45, like: P('wings', 'eyes') }),
  ] },
  { name: '拿在手上：人拿著蘋果小鳥和菜瓜布車；小孩拿著杯子大象；人像天使拿著書；小孩像蜜蜂戴王冠', zoom: 1.5, objects: [
    obj('person', -3.4, 1.2, { pose: 'hold', held: { r: { assetId: 'apple', like: BIRD }, l: { assetId: 'sponge', like: CAR } } }),
    obj('kid', -1.2, 1.4, { held: { r: { assetId: 'cup', like: ELEPHANT } } }),
    obj('person', 1.2, 1.2, { like: ANGEL, pose: 'hold', held: { r: { assetId: 'book' } } }),
    obj('kid', 3.4, 1.4, { like: P('wings', 'antenna'), held: { r: { assetId: 'crown' } } }),
  ] },
  { name: '貼紙：原本貼了眼睛貼紙的杯子和牛奶，再加腳（貼紙要跟著抬高）；最右邊同時有貼紙眼睛和零件眼睛（只留貼紙）', zoom: 1.7, objects: [
    obj('cup', -3.4, 1.5, { scale: 2, stickers: eyes(0.5, 0.33) }), obj('cup', -1.4, 1.5, { scale: 2, stickers: eyes(0.5, 0.33), like: P({ id: 'legs', count: 2 }, 'arms') }),
    obj('milk', 0.8, 1.5, { scale: 2, stickers: eyes(0.75, 0.2), like: P({ id: 'legs', count: 2 }) }),
    obj('cup', 3.2, 1.5, { scale: 2, stickers: eyes(0.3, 0.33), like: P('eyes', { id: 'legs', count: 2 }) }),
  ] },
  { name: '教室背景、光線變暗：影子（翅膀、觸手、光環、噴火）', zoom: 1.3, bg: 'classroom', light: 0.45, objects: [
    obj('cup', -3.6, 1.5, { like: P('eyes', { id: 'tentacles', count: 8 }), scale: 2 }),
    obj('person', -1.2, 1, { like: ANGEL }),
    obj('waterbottle', 1.2, 1.5, { like: P('flame', 'rocketFins'), scale: 1.6 }),
    obj('cat', 3.6, 1.5, { like: ANGEL, pose: 'sit' }),
  ] },
  { name: '擠在一起：零件會不會穿進旁邊的物件', zoom: 1.7, objects: [
    obj('apple', -2.2, 1.5, { like: BIRD, scale: 1.6 }), obj('cup', -1.2, 1.5, { like: ELEPHANT, scale: 1.6 }), obj('sponge', -0.1, 1.5, { like: CAR, scale: 1.6 }),
    obj('person', 2, 1.2, { like: ANGEL }), obj('kid', 2.9, 1.3, { like: P('wings', 'antenna') }),
  ] },
  { name: '手上的貼紙：右手、左手各拿貼了眼睛的杯子；左邊兩個沒有零件，右邊兩個杯子加了腳', zoom: 1.7, objects: [
    obj('person', -3.6, 1.2, { pose: 'hold', held: { r: { assetId: 'cup', stickers: eyes(0.5, 0.33) } } }),
    obj('person', -1.2, 1.2, { pose: 'hold', held: { l: { assetId: 'cup', stickers: eyes(0.5, 0.33) } } }),
    obj('person', 1.2, 1.2, { pose: 'hold', held: { r: { assetId: 'cup', stickers: eyes(0.5, 0.33), like: P({ id: 'legs', count: 2 }) } } }),
    obj('person', 3.6, 1.2, { pose: 'hold', held: { l: { assetId: 'cup', stickers: eyes(0.5, 0.33), like: P({ id: 'legs', count: 2 }) } } }),
  ] },
];

const list = document.getElementById('list');
const only = q.get('only');
if (only) list.style.gridTemplateColumns = '1fr';
SCENES.forEach((sc, i) => {
  if (only && Number(only) !== i + 1) return;
  stage.camera.zoom = sc.zoom || 1;
  stage.camera.updateProjectionMatrix();
  const url = captureScene(stage, { bg: sc.bg || 'white', light: sc.light ?? 1, objects: sc.objects }, 1400);
  const f = document.createElement('figure');
  const img = document.createElement('img');
  img.src = url;
  const cap = document.createElement('figcaption');
  cap.textContent = `${i + 1}. ${sc.name}`;
  f.append(img, cap);
  list.append(f);
});
document.body.dataset.ready = '1';
