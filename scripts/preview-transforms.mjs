// Offline geometry export. No browser, network, or computer interface control.
import { registerHooks } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { url: new URL('../artifacts/model-review/three.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const THREE = await import('../artifacts/model-review/three.mjs');
const { buildAsset } = await import('../site_v2/js/models/index.js');
const { presetRecipe } = await import('../site_v2/js/transforms/rules.js');
const output = [];
const creative = process.argv.includes('--creative');
const samples = creative ? JSON.parse(readFileSync(new URL('../.runtime/creative-recipes.json', import.meta.url), 'utf8')) :
  [['sponge','汽車'],['cup','泳池'],['scissors','火箭'],['cottoncandy','綿羊']].map(([id, name]) => ({ id, name, recipe: presetRecipe({ baseId: id, like: name, because: '' }) }));
for (const { id: baseId, name: like, recipe } of samples) {
  const model = buildAsset(baseId, null, { transform: recipe });
  model.updateMatrixWorld(true);
  const faces = [];
  model.traverse(mesh => {
    if (!mesh.isMesh || !mesh.visible) return;
    const g = mesh.geometry, p = g.attributes.position, idx = g.index;
    const vertices = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).toArray());
    const color = mesh.material.color.clone().convertLinearToSRGB().toArray().map(v => Math.round(v * 255));
    for (let i = 0; i < (idx?.count || p.count); i += 3) faces.push([vertices[idx ? idx.getX(i) : i], vertices[idx ? idx.getX(i+1) : i+1], vertices[idx ? idx.getX(i+2) : i+2], color]);
  });
  output.push({ id: baseId, name: like, faces });
}
mkdirSync(new URL('../.runtime/', import.meta.url), { recursive: true });
writeFileSync(new URL(`../.runtime/${creative ? 'creative' : 'transform'}-preview.json`, import.meta.url), JSON.stringify(output));
console.log(`Exported ${samples.length} models to .runtime/${creative ? 'creative' : 'transform'}-preview.json`);
