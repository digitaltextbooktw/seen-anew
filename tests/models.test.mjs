import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { url: new URL('../artifacts/model-review/three.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const THREE = await import('../artifacts/model-review/three.mjs');
const { ASSETS, buildAsset } = await import('../site_v2/js/models/index.js');
const { ASSET_IDS, allowedParts, presetRecipe } = await import('../site_v2/js/transforms/rules.js');
const recipe = (id, parts) => ({ version: 1, baseId: id, parts });
const generated = { version: 2, baseId: 'eraser', parts: [], primitives: ['box','ellipsoid','cone','cylinder','torus'].map((shape, i) => ({ shape, anchor: 'top', position: [(i-2)*0.12,0.14,0], size: [0.15,0.3,0.15], rotation: [0,0,15], color: '#aa99cc' })) };
function inspect(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  assert.ok(Math.abs(bounds.min.y) < 1e-6, 'grounded');
  assert.ok(Math.abs(bounds.min.x + bounds.max.x) < 1e-6, 'centered x');
  assert.ok(Math.abs(bounds.min.z + bounds.max.z) < 1e-6, 'centered z');
  let triangles = 0;
  model.traverse(o => {
    if (!o.isMesh) return;
    assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite));
    assert.ok([...o.geometry.attributes.normal.array].every(Number.isFinite));
    triangles += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3;
  });
  assert.ok(triangles < 15000, `triangle budget ${triangles}`);
  const center = bounds.getCenter(new THREE.Vector3());
  const hits = [];
  // Sample rays across the silhouette: scissors and cups have hollow centers.
  for (const x of [-0.2, 0, 0.2]) for (const y of [-0.2, 0, 0.2]) {
    const target = center.clone().add(new THREE.Vector3(x, y, 0));
    const ray = new THREE.Raycaster(target.clone().add(new THREE.Vector3(4,4,5)), new THREE.Vector3(-4,-4,-5).normalize());
    hits.push(...ray.intersectObject(model, true));
  }
  return { bounds, hits, triangles };
}
test('all catalog models accept each supported part with finite, grounded geometry', () => {
  assert.deepEqual([...ASSET_IDS].sort(), ASSETS.map(a => a.id).sort(), 'update server allowlist with catalog changes');
  for (const a of ASSETS) {
    inspect(buildAsset(a.id));
    for (const part of allowedParts(a.id)) inspect(buildAsset(a.id, null, { transform: recipe(a.id, [part]) }));
  }
});
test('preset models remain selectable; JSON reload preserves geometry; original scale stays stable', () => {
  for (const [baseId, like] of [['sponge','汽車'],['cup','泳池'],['scissors','火箭'],['cottoncandy','綿羊']]) {
    const transform = presetRecipe({ baseId, like, because: '' });
    const before = inspect(buildAsset(baseId)).bounds;
    const first = inspect(buildAsset(baseId, null, { transform }));
    assert.ok(first.hits.length, `${baseId} selectable`);
    const restored = inspect(buildAsset(baseId, null, { transform: JSON.parse(JSON.stringify(transform)) }));
    assert.deepEqual(restored.bounds, first.bounds);
    assert.deepEqual(inspect(buildAsset(baseId)).bounds, before);
    assert.deepEqual(inspect(buildAsset(baseId, null, { transform: recipe(baseId, []) })).bounds, before);
  }
});
test('pool replaces coffee, preserves opening coordinate, and held transforms survive', () => {
  const transform = recipe('cup', ['water','ladder']);
  const cup = buildAsset('cup', null, { transform });
  const liquids = []; cup.traverse(o => { if (o.userData.liquid) liquids.push(o); });
  assert.equal(liquids.length, 1);
  assert.equal(liquids[0].material.color.getHexString(), '65c8dc');
  const mouth = cup.children[0].localToWorld(new THREE.Vector3(0,0.6,0));
  assert.ok(Number.isFinite(mouth.y));
  const person = buildAsset('person', 'hold', { held: { r: { assetId: 'cup', transform } } });
  let decorations = 0; person.traverse(o => { if (o.userData.transformParts) decorations++; });
  assert.equal(decorations, 1);
  const sheep = buildAsset('cottoncandy', null, { transform: recipe('cottoncandy', ['sheepHead','legs']) });
  assert.deepEqual(sheep.children[0].userData.gripAt, [0.15, 0, 0]);
});

test('scene snapshots carry the selected recipe without mutating old scenes or links', async () => {
  const { store } = await import('../site_v2/js/store.js');
  const { newScene } = await import('../site_v2/js/scene.js');
  const transform = recipe('sponge', ['wheels','lights']);
  const link = { id: 'snapshot-test', like: '汽車', because: '', transform };
  store.data.notes.sponge = [{ id: 'note-test', links: [link] }];
  store.project('sponge').pick = link.id;
  const first = newScene('sponge');
  assert.deepEqual(first.objects[0].transform, transform);
  first.objects[0].transform.parts.pop();
  assert.deepEqual(link.transform.parts, ['wheels','lights']);
  link.transform = recipe('sponge', ['wings']);
  assert.deepEqual(first.objects[0].transform.parts, ['wheels']);
  assert.deepEqual(newScene('sponge').objects[0].transform.parts, ['wings']);
  store.project('sponge').pick = null;
  assert.equal(newScene('sponge').objects[0].transform, undefined);
});

test('loading a transformed model first cannot poison original model normalization', async () => {
  const fresh = await import('../site_v2/js/models/index.js?normalization-test');
  fresh.buildAsset('sponge', null, { transform: recipe('sponge', ['wheels','antenna']) });
  assert.deepEqual(inspect(fresh.buildAsset('sponge')).bounds, inspect(buildAsset('sponge')).bounds);
});

test('custom-only shapes render, remain grounded, and survive scene/held serialization', () => {
  const original = inspect(buildAsset('eraser')).bounds;
  const model = buildAsset('eraser', null, { transform: generated });
  const first = inspect(model);
  let count = 0; model.traverse(o => { if (o.userData.generatedFeature) count++; });
  assert.equal(count, 5);
  assert.ok(first.bounds.max.y > original.max.y);
  assert.deepEqual(inspect(buildAsset('eraser', null, { transform: JSON.parse(JSON.stringify(generated)) })).bounds, first.bounds);
  assert.deepEqual(inspect(buildAsset('eraser')).bounds, original);
  const held = buildAsset('person', 'hold', { held: { r: { assetId: 'eraser', transform: generated } } });
  count = 0; held.traverse(o => { if (o.userData.generatedFeature) count++; });
  assert.equal(count, 5);
  const worst = { version: 2, baseId: 'eraser', parts: [], primitives: Array.from({ length: 12 }, () => ({ shape: 'torus', anchor: 'center', position: [1.5,-1.5,1.5], size: [1.5,0.02,1.5], rotation: [180,-180,180], color: '#abcdef' })) };
  inspect(buildAsset('eraser', null, { transform: worst }));
});

test('surface anchors prevent generated details from being entirely buried in the body', () => {
  const primitive = { shape: 'ellipsoid', anchor: 'top', position: [0,-0.3,0], size: [0.15,0.2,0.15], rotation: [0,0,0], color: '#cc9966' };
  const model = buildAsset('eraser', null, { transform: { version: 2, baseId: 'eraser', parts: [], primitives: [primitive] } });
  inspect(model);
  const original = new THREE.Box3();
  for (const child of model.children[0].children) if (!child.userData.transformParts) original.expandByObject(child);
  let detail;
  model.traverse(o => { if (o.userData.generatedFeature) detail = o; });
  assert.ok(new THREE.Box3().setFromObject(detail).max.y > original.max.y);
});
