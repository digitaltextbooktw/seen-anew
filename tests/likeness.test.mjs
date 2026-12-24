import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLikeness, validateLikenessInput } from '../server/likeness.mjs';

test('抽象或零件表現不出來時一律不變形', () => {
  assert.deepEqual(validateLikeness({ kind: 'abstract', target: '心情', parts: [{ id: 'eyes', count: 0, color: '', size: 'medium' }] }), { kind: 'abstract', target: '心情', parts: [] });
  assert.equal(validateLikeness({ kind: 'parts', target: '星星', parts: [{ id: 'laser', count: 0, color: '', size: 'medium' }] }).kind, 'nofit');
});

test('零件要在清單裡、不重複，數量和顏色不合格就用預設', () => {
  const r = validateLikeness({ kind: 'parts', target: '汽車', parts: [
    { id: 'wheels', count: 5, color: 'red', size: 'huge' },
    { id: 'wheels', count: 4, color: '', size: 'medium' },
    { id: 'headlights', count: 3, color: '#FFEE00', size: 'small' },
  ] });
  assert.deepEqual(r.parts, [
    { id: 'wheels', count: 0, color: '', size: 'medium' },
    { id: 'headlights', count: 0, color: '#ffee00', size: 'small' },
  ]);
});

test('輸入只收物件名稱和一句話', () => {
  assert.deepEqual(validateLikenessInput({ object: '菜瓜布', text: ' 菜瓜布像汽車 ' }), { object: '菜瓜布', text: '菜瓜布像汽車' });
  assert.equal(validateLikenessInput({ object: '菜瓜布', text: 'x'.repeat(81) }), null);
  assert.equal(validateLikenessInput({ object: '菜瓜布', text: '像汽車', extra: 1 }), null);
});
