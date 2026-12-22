import test from 'node:test';
import assert from 'node:assert/strict';
import { findSpots, interleave } from '../site_v2/js/spots.js';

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
const of = (list, kind) => list.find((s) => s.kind === kind);

test('只有一個沒動過的物件：整個畫面和感官，不問「擺在一起」', () => {
  const list = spots([obj('a', 'broccoli')]);
  assert.deepEqual(kinds(list), ['all', 'sense']);
  assert.equal(list[0].qs[0], '這樣擺起來，讓你想到什麼畫面？');
  assert.ok(!list[0].qs.some((q) => q.includes('擺在一起')));
  assert.ok(list[0].qs.includes('原本的花椰菜，現在變成了什麼？'));
});

test('每一種看點的問句方向不同，沒有一句是「像什麼？哪裡像？」', () => {
  const list = spots([
    obj('a', 'broccoli', { scale: 5, as: '大樹' }), obj('b', 'rabbit', { x: 1.5 }), obj('c', 'milk', { x: 6, scale: 0.4, q: [0.7, 0, 0, 0.7] }),
  ], { notesOf: (id) => (id === 'broccoli' ? ['上面一團一團的。'] : []), canPeek: (o) => o.assetId === 'rabbit' });
  assert.ok(list.every((s) => s.qs.length && s.qs.every((q) => q.endsWith('？') && !q.includes('哪裡像'))));
  assert.equal(new Set(list.map((s) => s.qs[0])).size, list.length);
});

test('取了名牌的物件：延伸原本的比喻，帶一句先前的觀察', () => {
  const list = spots([obj('a', 'broccoli', { as: '大樹' })], { notesOf: () => ['上面一團一團的。', '莖又粗又短', '第三句不帶'] });
  const extend = of(list, 'extend');
  assert.equal(extend.qs[0], '你覺得花椰菜哪個地方最像大樹？');
  assert.ok(extend.qs.includes('你說過「上面一團一團的」，變成大樹以後呢？'));
  assert.ok(!extend.qs.some((q) => q.includes('第三句')));
  // 名牌跟原名一樣，或沒取名牌，就沒有這一類
  assert.equal(of(spots([obj('a', 'broccoli', { as: '花椰菜' })]), 'extend'), undefined);
});

test('靠在一起的兩個物件問關係，用學生取的名牌', () => {
  const near = of(spots([obj('a', 'broccoli', { as: '大樹' }), obj('b', 'rabbit', { x: 0.6 })]), 'near');
  assert.equal(near.qs[0], '大樹和兔子在一起，看起來像在做什麼？');
  assert.equal(near.fact, '大樹和兔子靠在一起');
});

test('離得遠的物件不成對', () => {
  assert.equal(of(spots([obj('a', 'broccoli'), obj('b', 'rabbit', { x: 4 })]), 'near'), undefined);
});

test('靠在一起又差很多倍，改問大小比較；放大、縮小各有自己的問法', () => {
  const list = spots([obj('a', 'broccoli', { scale: 5, as: '大樹' }), obj('b', 'rabbit', { x: 1.5 }), obj('c', 'milk', { x: 9, scale: 0.3 })]);
  const contrast = of(list, 'contrast');
  assert.equal(contrast.qs[0], '跟大樹比起來，兔子有多小？');
  assert.deepEqual(contrast.parts.map((p) => p.name), ['大樹', '兔子']);
  assert.equal(of(list, 'big').qs[0], '放大後的大樹，哪個地方最吸引你的注意？');
  assert.equal(of(list, 'small').qs[0], '牛奶現在小到可以放在哪裡？');
  assert.equal(of(list, 'small').fact, '牛奶被縮小了');
});

test('疊在上面的物件問「在做什麼」，不再重複算靠在一起', () => {
  const list = spots([obj('a', 'milk'), obj('b', 'rabbit', { y: 0.6 })]);
  assert.equal(of(list, 'on').qs[0], '兔子在牛奶上面，看起來像在做什麼？');
  assert.equal(of(list, 'near'), undefined);
});

test('手上拿著的、倒下來的、同一種擺很多個', () => {
  const list = spots([
    obj('a', 'rabbit', { held: { r: { assetId: 'spoon', as: '船槳' }, l: null } }),
    obj('b', 'milk', { x: 5, q: [0.7, 0, 0, 0.7] }), obj('c', 'milk', { x: 7 }), obj('d', 'milk', { x: 9 }),
  ]);
  assert.equal(of(list, 'hold').qs[0], '兔子拿著船槳，看起來要去做什麼？');
  assert.equal(of(list, 'tilt').qs[0], '牛奶倒下來了，發生了什麼事？');
  assert.equal(of(list, 'many').qs[0], '這麼多牛奶擺在一起，像什麼？');
  assert.equal(of(list, 'many').fact, '擺了3個牛奶');
});

test('有眼睛的物件多一組視角問句；畫面裡只有它自己就不問', () => {
  const canPeek = (o) => o.assetId === 'rabbit';
  assert.equal(of(spots([obj('a', 'rabbit'), obj('b', 'milk', { x: 5 })], { canPeek }), 'eye').qs[0], '如果你是兔子，第一眼會看到什麼？');
  assert.equal(of(spots([obj('a', 'rabbit')], { canPeek }), 'eye'), undefined);
});

test('每一個看點的 key 都不一樣；已下架的素材略過', () => {
  const list = spots([
    obj('a', 'broccoli', { scale: 3 }), obj('b', 'rabbit', { x: 0.5 }), obj('c', 'milk', { x: -0.5, scale: 0.4 }), obj('d', 'gone'),
  ]);
  assert.equal(new Set(list.map((s) => s.key)).size, list.length);
  assert.ok(list.every((s) => s.parts.every((p) => p.name)));
});

test('幾組問句輪流取，每換一題就換一個方向', () => {
  assert.deepEqual(interleave([['a1', 'a2', 'a3'], ['b1'], ['c1', 'c2']]), ['a1', 'b1', 'c1', 'a2', 'c2', 'a3']);
});
