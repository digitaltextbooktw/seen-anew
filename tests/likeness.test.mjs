import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLikeness, validateLikenessInput, openaiLikeness } from '../server/likeness.mjs';
import { allowedParts } from '../site_v2/js/models/likeness-profiles.js';

const sponge = { asset: 'sponge', pose: '', object: '菜瓜布', text: '菜瓜布像汽車' };
const part = (id, more = {}) => ({ id, count: 0, color: '', size: 'medium', ...more });

test('抽象或零件表現不出來時一律不變形', () => {
  assert.deepEqual(validateLikeness({ kind: 'abstract', target: '心情', parts: [part('eyes')] }, sponge), { kind: 'abstract', target: '心情', parts: [] });
  assert.equal(validateLikeness({ kind: 'parts', target: '星星', parts: [part('laser')] }, sponge).kind, 'nofit');
});

test('零件要在清單裡、不重複，數量和顏色不合格就用預設', () => {
  const r = validateLikeness({ kind: 'parts', target: '汽車', parts: [
    part('wheels', { count: 5, color: 'red', size: 'huge' }),
    part('wheels', { count: 4 }),
    part('headlights', { count: 3, color: '#FFEE00', size: 'small' }),
  ] }, sponge);
  assert.deepEqual(r.parts, [part('wheels'), part('headlights', { color: '#ffee00', size: 'small' })]);
});

test('素材本身已經有的部位不再加', () => {
  const cat = { asset: 'cat', pose: 'sit', object: '貓', text: '貓像老虎' };
  for (const id of ['eyes', 'mouth', 'roundEars', 'pointyEars', 'legs', 'tail']) assert.ok(!allowedParts('cat', 'sit').includes(id), id);
  assert.equal(validateLikeness({ kind: 'parts', target: '老虎', parts: [part('eyes'), part('tail')] }, cat).kind, 'nofit');
  assert.ok(!allowedParts('car').includes('wheels'));
  assert.ok(!allowedParts('person', 'stand').includes('eyes'));
});

test('同一個位置只留先挑的那一種', () => {
  const r = validateLikeness({ kind: 'parts', target: '怪獸', parts: [part('legs'), part('wheels'), part('horns'), part('roundEars'), part('eyes')] }, sponge);
  assert.deepEqual(r.parts.map((p) => p.id), ['legs', 'horns', 'eyes']);
});

test('狀態有自己的清單：攤開的書不加翅膀', () => {
  assert.ok(allowedParts('book', 'closed').includes('wings'));
  assert.ok(!allowedParts('book', 'open').includes('wings'));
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
