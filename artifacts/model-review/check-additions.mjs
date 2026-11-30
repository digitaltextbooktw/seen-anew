import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { url: new URL('./three.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const THREE = await import('./three.mjs');
const normal = await import('../../site/js/models/index.js?closed-first');
const alternate = await import('../../site/js/models/index.js?open-first');
const closed = normal.buildAsset('book', 'closed');
const open = normal.buildAsset('book', 'open');
const openFirst = alternate.buildAsset('book', 'open');
const closedSecond = alternate.buildAsset('book', 'closed');
assert.equal(closed.children[0].scale.x, closedSecond.children[0].scale.x, 'Closed book scale depends on first state');
assert.equal(open.children[0].scale.x, openFirst.children[0].scale.x, 'Open book scale depends on first state');
const dimensions = obj => new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
assert.ok(dimensions(open).x > dimensions(closed).x * 1.6, 'Open book should have two visible page halves');
assert.equal(normal.buildAsset('book').userData.pose, 'closed', 'Existing books must still start closed');
assert.equal(normal.buildAsset('book', 'invalid').userData.pose, 'closed');
for (const pose of ['open', 'closed']) {
  const saved = JSON.parse(JSON.stringify({ assetId: 'book', pose }));
  assert.equal(normal.buildAsset(saved.assetId, saved.pose).userData.pose, pose);
  const person = normal.buildAsset('person', 'hold', { held: { r: saved } });
  assert.equal(person.userData.held.r.userData.pose, pose, 'Held books must preserve their chosen state');
}
for (const id of ['bus', 'car', 'motorcycle']) {
  const asset = normal.getAsset(id);
  assert.equal(asset.cat, 'outdoor');
  assert.ok(normal.buildAsset(id).children.length);
}
console.log('Passed: book state order, persistence data, held states and vehicle registration.');
