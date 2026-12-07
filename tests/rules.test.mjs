import test from 'node:test';
import assert from 'node:assert/strict';
import { validateInput, validateRecipe, presetRecipe, allowedParts, hasFeatures } from '../site_v2/js/transforms/rules.js';

test('four examples and explicit six-wheel recipe; quantities are not swallowed', () => {
  for (const [baseId, like, parts] of [['sponge','汽車',['wheels','lights']], ['cup','游泳池',['water','ladder']], ['scissors','火箭',['fins','flame']], ['cottoncandy','綿羊',['sheepHead','legs']], ['sponge','六輪車',['sixWheels','lights']]]) {
    assert.deepEqual(presetRecipe({ baseId, like, because: '' }).parts, parts);
  }
  for (const like of ['有六個輪子的汽車', '不要輪子的汽車', '像火箭的車', '__proto__']) assert.equal(presetRecipe({ baseId: 'sponge', like, because: '' }), null);
  assert.equal(presetRecipe({ baseId: 'sponge', like: '汽車', because: '有六個輪子' }), null);
  assert.equal(presetRecipe({ baseId: 'sponge', like: '汽車', because: '兩邊長翅膀，能飛起來' }), null);
  assert.equal(presetRecipe({ baseId: 'sponge', like: '汽車', because: '可以飛' }), null);
});

test('generative recipes accept bounded geometry and reject unsafe resource/coordinate values', () => {
  const primitive = { shape: 'cone', anchor: 'top', position: [0,0.1,0], size: [0.2,0.3,0.2], rotation: [0,0,0], color: '#bb9966' };
  const value = { version: 2, baseId: 'eraser', parts: [], primitives: [primitive] };
  assert.deepEqual(validateRecipe(value, 'eraser'), value);
  assert.ok(hasFeatures(value));
  for (const change of [
    { shape: 'script' }, { shape: '__proto__' }, { anchor: 'https://evil.test' }, { position: [2,0,0] },
    { position: [NaN,0,0] }, { position: [Infinity,0,0] }, { position: [0,0] }, { position: ['0',0,0] },
    { size: [-1,1,1] }, { size: [0,1,1] }, { size: [1e9,1,1] }, { rotation: [181,0,0] },
    { color: 'url(https://evil.test)' }, { color: '#fff' }, { code: 'eval()' }, { segments: 1000000 },
  ]) assert.equal(validateRecipe({ ...value, primitives: [{ ...primitive, ...change }] }, 'eraser'), null);
  assert.equal(validateRecipe({ ...value, primitives: Array(13).fill(primitive) }, 'eraser'), null);
  assert.equal(validateRecipe({ ...value, url: 'http://localhost' }, 'eraser'), null);
  assert.equal(validateRecipe({ version: 1, baseId: 'eraser', parts: [], primitives: [] }, 'eraser'), null);
});
test('strict shared input and recipe boundaries reject executable or oversized data', () => {
  const valid = { baseId: 'cup', like: '泳池', because: '' };
  assert.deepEqual(validateInput(valid), valid);
  for (const bad of [null, [], { ...valid, endpoint: 'https://evil.test' }, { ...valid, baseId: '__proto__' }, { ...valid, like: 'a'.repeat(121) }, { ...valid, because: '\0' }, { ...valid, like: 1 }]) assert.equal(validateInput(bad), null);
  const recipe = { version: 1, baseId: 'sponge', parts: ['wheels'] };
  assert.deepEqual(validateRecipe(recipe, 'sponge'), recipe);
  for (const bad of [{ ...recipe, code: 'alert(1)' }, { ...recipe, version: 2 }, { ...recipe, parts: ['water'] }, { ...recipe, parts: ['wheels','sixWheels'] }, { ...recipe, parts: ['wheels','legs'] }, { ...recipe, parts: ['wheels','wheels'] }, { ...recipe, parts: ['https://evil.test'] }, { ...recipe, parts: [{ kind: 'wheels', count: 1e9 }] }]) assert.equal(validateRecipe(bad, 'sponge'), null);
  assert.equal(validateRecipe(recipe, 'cup'), null);
  assert.ok(!allowedParts('sponge').includes('water'));
});
