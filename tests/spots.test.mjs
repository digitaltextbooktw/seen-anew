import test from 'node:test';
import assert from 'node:assert/strict';
import { findSpots } from '../site_v2/js/spots.js';

const ASSETS = {
  broccoli: { name: '花椰菜', size: 0.8 },
  rabbit: { name: '兔子', size: 0.85 },
  milk: { name: '牛奶', size: 0.6 },
  spoon: { name: '湯匙', size: 0.5 },
};
const assetOf = (id) => ASSETS[id];
const obj = (uid, assetId, more = {}) => ({ uid, assetId, x: 0, z: 0, y: 0, scale: 1, rotY: 0.4, ...more });
const spots = (objects, opt = {}) => findSpots({ objects }, { assetOf, ...opt });
const kinds = (list) => list.map((s) => s.kind);

test('只有一個沒動過的物件時，只有整個畫面', () => {
  const list = spots([obj('a', 'broccoli')]);
  assert.deepEqual(kinds(list), ['all']);
  assert.equal(list[0].q, '這樣擺起來，又像什麼？哪裡像？');
});

test('靠在一起的兩個物件成一張卡，問句用學生取的名牌', () => {
  const list = spots([obj('a', 'broccoli', { as: '大樹' }), obj('b', 'rabbit', { x: 0.6 })]);
  const near = list.find((s) => s.kind === 'near');
  assert.ok(near);
  assert.equal(near.q, '大樹和兔子靠在一起，像什麼？哪裡像？');
});

test('離得遠的物件不成對', () => {
  const list = spots([obj('a', 'broccoli'), obj('b', 'rabbit', { x: 4 })]);
  assert.deepEqual(kinds(list), ['all']);
});

test('靠在一起又差很多倍，改問大小；放大的物件自己也有一張卡', () => {
  const list = spots([obj('a', 'broccoli', { scale: 5, as: '大樹' }), obj('b', 'rabbit', { x: 1.5 })]);
  const contrast = list.find((s) => s.kind === 'contrast');
  assert.equal(contrast.q, '大樹比兔子大這麼多，像什麼？哪裡像？');
  assert.deepEqual(contrast.parts.map((p) => p.name), ['大樹', '兔子']);
  assert.equal(list.find((s) => s.kind === 'big').q, '大樹變得這麼大，像什麼？哪裡像？');
});

test('縮小的物件', () => {
  const list = spots([obj('a', 'rabbit', { scale: 0.3 })]);
  assert.equal(list.find((s) => s.kind === 'small').q, '兔子變得這麼小，像什麼？哪裡像？');
});

test('疊在上面的物件只出一張「上面」的卡，不再重複算靠在一起', () => {
  const list = spots([obj('a', 'milk'), obj('b', 'rabbit', { y: 0.6 })]);
  assert.deepEqual(kinds(list), ['all', 'on']);
  assert.equal(list[1].q, '兔子在牛奶上面，像什麼？哪裡像？');
});

test('手上拿著的東西', () => {
  const list = spots([obj('a', 'rabbit', { held: { r: { assetId: 'spoon', as: '船槳' }, l: null } })]);
  assert.equal(list.find((s) => s.kind === 'hold').q, '兔子拿著船槳，像什麼？哪裡像？');
});

test('倒下來的物件、從眼睛看出去的視角', () => {
  const list = spots([obj('a', 'rabbit'), obj('b', 'milk', { x: 5, q: [0.7, 0, 0, 0.7] })], { eye: 'a' });
  assert.deepEqual(kinds(list), ['all', 'eye', 'tilt']);
  assert.equal(list[1].q, '從兔子的眼睛看出去，像什麼？哪裡像？');
});

test('每一張卡的 key 都不一樣；已下架的素材略過', () => {
  const list = spots([
    obj('a', 'broccoli', { scale: 3 }), obj('b', 'rabbit', { x: 0.5 }), obj('c', 'milk', { x: -0.5, scale: 0.4 }), obj('d', 'gone'),
  ]);
  assert.equal(new Set(list.map((s) => s.key)).size, list.length);
  assert.ok(list.every((s) => s.parts.every((p) => p.name)));
});
