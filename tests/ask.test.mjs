import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAskInput, validateQuestion, validateWeaveInput, validateWoven } from '../server/ask.mjs';
import { routeOf } from '../server/routes.mjs';
import { lastSentence, diff } from '../site_v2/js/ask.js';

const OBJ = { name: '花椰菜', as: '大樹', pose: '', size: 3.2, x: 0, z: 0, holds: [] };
const ASK = { sentence: '花椰菜很大。', scene: [OBJ, { name: '小孩', as: '', pose: '跑', size: 0.4, x: 0.6, z: 0.2, holds: ['斧頭'] }], asked: [] };
const WEAVE = { sentence: '花椰菜很大', question: '旁邊的小孩要怎麼樣才看得到它的頂端？', answer: '要抬頭' };

test('追問的輸入檢查：欄位、長度、場景物件', () => {
  assert.equal(validateAskInput(ASK).sentence, '花椰菜很大');
  assert.equal(validateAskInput({ ...ASK, more: 1 }), null);
  assert.equal(validateAskInput({ ...ASK, sentence: '。' }), null);
  assert.equal(validateAskInput({ ...ASK, sentence: '字'.repeat(81) }), null);
  assert.equal(validateAskInput({ ...ASK, scene: [{ ...OBJ, size: 'big' }] }), null);
  assert.equal(validateAskInput({ ...ASK, scene: [{ ...OBJ, extra: 1 }] }), null);
  assert.equal(validateAskInput({ ...ASK, scene: Array(17).fill(OBJ) }), null);
  assert.deepEqual(validateAskInput({ ...ASK, scene: [] }).scene, []);
});

test('問題檢查：長度有限，結尾補問號', () => {
  assert.deepEqual(validateQuestion({ question: '它旁邊的小孩到它哪裡' }), { question: '它旁邊的小孩到它哪裡？' });
  assert.deepEqual(validateQuestion({ question: '它有多高？' }), { question: '它有多高？' });
  assert.equal(validateQuestion({ question: '字'.repeat(40) }), null);
  assert.equal(validateQuestion({ question: '' }), null);
  assert.equal(validateQuestion({ question: 'x', more: 1 }), null);
});

test('接句檢查：只能用學生的字和少數虛詞，原句和回答都要留著', () => {
  const input = validateWeaveInput(WEAVE);
  assert.deepEqual(validateWoven({ sentence: '花椰菜很大，小孩要抬頭才看得到頂端。' }, input), { sentence: '花椰菜很大，小孩要抬頭才看得到頂端' });
  assert.equal(validateWoven({ sentence: '巨大的花椰菜聳立著，小孩要抬頭仰望' }, input), null);   // 學生沒說的字
  assert.equal(validateWoven({ sentence: '小孩要抬頭' }, input), null);                         // 原句不見了
  assert.equal(validateWoven({ sentence: '花椰菜很大，小孩看得到頂端' }, input), null);           // 回答不見了
  assert.equal(validateWoven({ sentence: '花椰菜很大' }, input), null);                         // 沒有變
  assert.equal(validateWeaveInput({ ...WEAVE, answer: ' ' }), null);
});

test('路由：只有列出來的 AI 功能', () => {
  assert.equal(routeOf('/api/ask'), 'ask');
  assert.equal(routeOf('/api/weave'), 'weave');
  assert.equal(routeOf('/api/notes'), 'notes');
  assert.equal(routeOf('/api/insert'), null);
  assert.equal(routeOf('/api/constructor'), null);
});

test('找出游標前面的那一句', () => {
  assert.deepEqual(lastSentence('貓很大。牠走過來', 8), { start: 4, end: 8, text: '牠走過來', closed: false });
  assert.deepEqual(lastSentence('貓很大。牠走過來。', 9), { start: 4, end: 8, text: '牠走過來', closed: true });
  assert.deepEqual(lastSentence('貓很大\n', 4), { start: 0, end: 3, text: '貓很大', closed: true });
  assert.equal(lastSentence('', 0).text, '');
});

test('標出新接上的那一段', () => {
  assert.deepEqual(diff('花椰菜很大', '花椰菜很大，小孩要抬頭'), ['花椰菜很大', '，小孩要抬頭', '']);
  assert.deepEqual(diff('貓走路', '貓翹著尾巴走路'), ['貓', '翹著尾巴', '走路']);
});
