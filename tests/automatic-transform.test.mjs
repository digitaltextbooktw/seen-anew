import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { parseEnv } from 'node:util';
import { setupLocal } from '../scripts/setup-local.mjs';
import { readConfig } from '../server/config.mjs';

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { url: new URL('../artifacts/model-review/three.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const THREE = await import('../artifacts/model-review/three.mjs');
const { createObserve } = await import('../site_v2/js/observe.js');
const { store } = await import('../site_v2/js/store.js');
const { getAsset } = await import('../site_v2/js/models/index.js');
const { ANGLES } = await import('../site_v2/js/data/prompts.js');
const { apiState } = await import('../site_v2/js/transforms/client.js');
const tick = () => new Promise(resolve => setImmediate(resolve));

// An event/DOM stub exercises the actual submit handlers, without any browser UI.
async function harness(t, signedIn = true, generatedRecipe = { version: 1, baseId: 'sponge', parts: ['wings','antenna'] }) {
  const originals = { fetch: globalThis.fetch, document: globalThis.document, localStorage: globalThis.localStorage };
  t.after(() => { Object.assign(globalThis, originals); });
  const calls = [];
  globalThis.fetch = async (url, options) => {
    if (url === '/api/session') {
      if (options.method === 'POST') signedIn = true;
      return Response.json({ enabled: true, ...(signedIn ? { csrf: 'test-csrf' } : {}) });
    }
    calls.push(JSON.parse(options.body));
    return Response.json({ recipe: generatedRecipe });
  };
  globalThis.document = { activeElement: null, addEventListener() {}, removeEventListener() {} };
  globalThis.localStorage = { setItem() {} };
  const listeners = {};
  const el = { dataset: {}, innerHTML: '', querySelectorAll: () => [], querySelector: () => null,
    addEventListener: (name, handler) => { listeners[name] = handler; }, removeEventListener() {} };
  const stage = { scene: new THREE.Scene(), W: 1200, H: 800, viewW: 15, reduced: true, flat() {}, resetLook() {},
    toScreen: () => ({ x: 200, y: 200 }), canvas: { style: {}, addEventListener() {}, removeEventListener() {} } };
  store.data.notes.sponge = [{ id: 'auto-note', angle: ANGLES[0].id, text: '長方形', source: ANGLES[0].asks[0].id, links: [] }];
  store.data.projects.sponge = { pose: null, pick: null, scene: null };
  const observe = createObserve(stage, { el, go() {} });
  await tick();
  observe.enter(getAsset('sponge'), 'link', 0, ANGLES[0].id);
  const submit = async (like, because = '', form = 'link', linkId) => {
    await listeners.submit({ preventDefault() {}, target: { dataset: { form, note: 'auto-note', link: linkId }, like: { value: like, focus() {} }, because: { value: because } } });
    await tick();
  };
  return { calls, el, listeners, submit };
}

test('student text automatically invokes AI; no parts menu or second action is required', async t => {
  const h = await harness(t);
  await h.submit('可以飛的菜瓜布車', '兩側有翅膀，頭上有觸角');
  assert.deepEqual(h.calls, [{ baseId: 'sponge', like: '可以飛的菜瓜布車', because: '兩側有翅膀，頭上有觸角' }]);
  assert.deepEqual(store.pickedLink('sponge').transform.parts, ['wings','antenna']);
  assert.ok(!h.el.innerHTML.includes('data-transform-part'));
  assert.ok(!h.el.innerHTML.includes('變身完成'));
  assert.ok(!h.el.innerHTML.includes('transform-card'));
  assert.ok(!h.el.innerHTML.includes('transform-revise'));
  assert.ok(!h.el.innerHTML.includes('transform-status'));
  await h.submit('飛行探測器', '我想讓它帶著觸角飛');
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1].like, '飛行探測器');
});

test('joining the class automatically resumes the previously submitted imagination', async t => {
  const h = await harness(t, false);
  await h.submit('飛行探測器');
  assert.equal(h.calls.length, 0);
  assert.equal(apiState.signedIn, false);
  await h.listeners.submit({ preventDefault() {}, target: { dataset: { form: 'transform-login' }, code: { value: 'classroom-code' }, querySelector: () => ({ disabled: false }) } });
  await tick();
  assert.equal(h.calls.length, 1);
  assert.deepEqual(store.pickedLink('sponge').transform.parts, ['wings','antenna']);
});

test('plain preset stays instant, but added explanation is sent intact to AI', async t => {
  const h = await harness(t);
  await h.submit('汽車');
  assert.equal(h.calls.length, 0);
  assert.deepEqual(store.pickedLink('sponge').transform.parts, ['wheels','lights']);
  await h.submit('汽車', '可以飛');
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].because, '可以飛');
});

test('previously saved empty recipes keep a minimal retry action after reopening', async t => {
  const h = await harness(t);
  await h.submit('汽車');
  const link = store.pickedLink('sponge');
  link.transform = { version: 1, baseId: 'sponge', parts: [] };
  await h.listeners.click({ target: { closest: () => ({ dataset: { pick: link.id } }) } });
  assert.ok(h.el.innerHTML.includes('data-transform-ai'));
  assert.ok(h.el.innerHTML.includes('尚無對應造型'));
  assert.ok(!h.el.innerHTML.includes('transform-card'));
});

test('a custom-only AI result is shown as success without adding UI guidance', async t => {
  const recipe = { version: 2, baseId: 'sponge', parts: [], primitives: [{ shape: 'torus', anchor: 'top', position: [0,0.2,0], size: [0.4,0.4,0.1], rotation: [0,0,0], color: '#aa66cc' }] };
  const h = await harness(t, true, recipe);
  await h.submit('一座夢的傳送門');
  assert.deepEqual(store.pickedLink('sponge').transform, recipe);
  assert.ok(!h.el.innerHTML.includes('尚無對應造型'));
  assert.ok(!h.el.innerHTML.includes('transform-status'));
});

test('setup prepares all settings except the user key and never replaces existing credentials', () => {
  const parent = resolve(tmpdir()), dir = mkdtempSync(join(parent, 'xiang-setup-'));
  assert.ok(resolve(dir).startsWith(parent + sep));
  try {
    assert.equal(setupLocal(dir), true);
    const original = readFileSync(join(dir, '.env'), 'utf8');
    const env = parseEnv(original);
    const code = readFileSync(join(dir, '.runtime', 'classroom-code.txt'), 'utf8').trim();
    assert.equal(env.OPENAI_API_KEY, '');
    assert.equal(env.CLASSROOM_CODE_SHA256, createHash('sha256').update(code).digest('hex'));
    assert.equal(env.SESSION_SECRET.length, 64);
    assert.throws(() => readConfig(env), /OPENAI_API_KEY/);
    assert.equal(readConfig({ ...env, OPENAI_API_KEY: 'test-only-no-network' }).enabled, true);
    assert.equal(setupLocal(dir), false);
    assert.equal(readFileSync(join(dir, '.env'), 'utf8'), original);
  } finally { rmSync(dir, { recursive: true }); }
});
