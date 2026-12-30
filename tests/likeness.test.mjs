import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLikeness, validateLikenessInput, openaiLikeness } from '../server/likeness.mjs';
import { allowedParts } from '../site_v2/js/models/likeness-profiles.js';

const sponge = { asset: 'sponge', pose: '', object: '菜瓜布', text: '菜瓜布像汽車' };
const part = (id, more = {}) => ({ id, count: 0, color: '', size: 'medium', ...more });
const answer = (category, parts, more = {}) => ({ target: '東西', category, without: [], parts, ...more });
const ids = (r) => r.parts.map((p) => p.id);

test('只有生物、交通工具、建築、花會變形；其他類別一律不變形', () => {
  for (const c of ['creature', 'vehicle', 'building', 'flower']) assert.equal(validateLikeness(answer(c, [part('wheels')]), sponge).kind, 'parts', c);
  for (const c of ['thing', 'detail', 'improper']) assert.deepEqual(validateLikeness(answer(c, [part('wheels')]), sponge), { kind: 'nofit', target: '東西', parts: [] }, c);
  for (const c of ['abstract', 'unclear']) assert.deepEqual(validateLikeness(answer(c, [part('wheels')]), sponge), { kind: 'abstract', target: '', parts: [] }, c);
  assert.equal(validateLikeness(answer('weird', []), sponge), null);
});

test('挑不出零件就不變形', () => {
  assert.equal(validateLikeness(answer('vehicle', []), sponge).kind, 'nofit');
  assert.equal(validateLikeness(answer('vehicle', [part('laser')]), sponge).kind, 'nofit');
});

test('零件要在清單裡、不重複，數量和顏色不合格就用預設', () => {
  const r = validateLikeness(answer('vehicle', [
    part('wheels', { count: 5, color: 'red', size: 'huge' }),
    part('wheels', { count: 4 }),
    part('headlights', { count: 3, color: '#FFEE00', size: 'small' }),
  ]), sponge);
  assert.deepEqual(r.parts, [part('wheels'), part('headlights', { color: '#ffee00', size: 'small' })]);
});

test('生物一定有眼睛，眼睛和嘴巴不換顏色', () => {
  const r = validateLikeness(answer('creature', [part('tail'), part('eyes', { color: '#0000ff' }), part('mouth', { color: '#0000ff' })]), sponge);
  assert.deepEqual(ids(r), ['eyes', 'tail', 'mouth']);
  assert.ok(r.parts.every((p) => p.color === ''));
  assert.deepEqual(ids(validateLikeness(answer('creature', [part('tentacles')]), { ...sponge, asset: 'cup' })), ['eyes', 'tentacles']);
  // 交通工具不會自動長眼睛
  assert.deepEqual(ids(validateLikeness(answer('vehicle', [part('wheels')]), sponge)), ['wheels']);
});

test('學生說沒有的部位一定拿掉', () => {
  const r = validateLikeness(answer('creature', [part('eyes'), part('mouth'), part('legs')], { without: ['eyes'] }), sponge);
  assert.deepEqual(ids(r), ['mouth', 'legs']);
  assert.equal(validateLikeness(answer('building', [part('roof')], { without: ['roof'] }), sponge).kind, 'nofit');
});

test('素材本身已經有的部位不再加', () => {
  const cat = { asset: 'cat', pose: 'sit', object: '貓', text: '貓像老虎' };
  for (const id of ['eyes', 'mouth', 'beak', 'roundEars', 'pointyEars', 'legs', 'tail']) assert.ok(!allowedParts('cat', 'sit').includes(id), id);
  assert.equal(validateLikeness(answer('creature', [part('eyes'), part('tail')]), cat).kind, 'nofit');
  assert.deepEqual(ids(validateLikeness(answer('creature', [part('wings'), part('halo')]), cat)), ['wings', 'halo']);
  assert.ok(!allowedParts('car').includes('wheels'));
  assert.ok(!allowedParts('person', 'stand').includes('eyes'));
});

test('同一個位置只留先挑的那一種', () => {
  const r = validateLikeness(answer('creature', [part('legs'), part('wheels'), part('horns'), part('roundEars'), part('beak'), part('mouth'), part('wings'), part('planeWings')]), sponge);
  assert.deepEqual(ids(r), ['eyes', 'legs', 'horns', 'beak', 'wings']);
});

test('狀態有自己的清單：攤開的書不加翅膀', () => {
  assert.ok(allowedParts('book', 'closed').includes('wings'));
  assert.ok(!allowedParts('book', 'open').includes('wings'));
});

test('跟著別的零件一起開放的零件', () => {
  assert.ok(allowedParts('apple').includes('beak'));
  assert.ok(!allowedParts('banana').includes('beak')); // 眼睛貼在側面的扁長物件不加鳥嘴
  assert.ok(allowedParts('person', 'stand').includes('halo'));
  assert.ok(allowedParts('waterbottle').includes('rocketFins'));
  assert.ok(!allowedParts('car').includes('rocketFins'));
});

test('沒有零件可加的素材不呼叫 AI', async () => {
  const input = validateLikenessInput({ asset: 'chair', pose: '', object: '椅子', text: '椅子像長頸鹿' });
  const r = await openaiLikeness(input, {}, () => { throw new Error('不該呼叫'); });
  assert.equal(validateLikeness(r, input).kind, 'nofit');
});

test('輸入要是認得的素材和一句話', () => {
  assert.deepEqual(validateLikenessInput({ asset: 'sponge', pose: '', object: '菜瓜布', text: ' 菜瓜布像汽車 ' }), sponge);
  assert.equal(validateLikenessInput({ asset: 'spaceship', pose: '', object: '太空船', text: '像汽車' }), null);
  assert.equal(validateLikenessInput({ asset: 'sponge', pose: '', object: '菜瓜布', text: 'x'.repeat(81) }), null);
  assert.equal(validateLikenessInput({ asset: 'sponge', pose: '', object: '菜瓜布', text: '像汽車', extra: 1 }), null);
});

test('多角度檢查後訂的規則：魚鰭和尾巴擇一，接不住的零件不給', () => {
  const banana = { asset: 'banana', pose: '', object: '香蕉', text: '香蕉像海豚' };
  assert.deepEqual(ids(validateLikeness(answer('creature', [part('fins'), part('tail')]), banana)).filter((x) => ['fins', 'tail'].includes(x)), ['fins']);
  assert.ok(!allowedParts('cake').includes('roof'));
  assert.ok(!allowedParts('cake').includes('rocketFins'));
  assert.ok(!allowedParts('school').includes('arms'));
  assert.ok(!allowedParts('bowl').includes('wheels'));
  assert.ok(!allowedParts('schoolbag').includes('headlights'));
});
