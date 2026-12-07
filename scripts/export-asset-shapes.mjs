import { registerHooks } from 'node:module';
import { writeFileSync } from 'node:fs';
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { url: new URL('../artifacts/model-review/three.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const THREE = await import('../artifacts/model-review/three.mjs');
const { ASSETS, buildAsset } = await import('../site_v2/js/models/index.js');
const data = Object.fromEntries(ASSETS.map(a => {
  const model = buildAsset(a.id);
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).toArray();
  model.traverse(o => o.geometry?.dispose());
  return [a.id, { name: a.name, size: size.map(n => Math.round(n * 1000) / 1000) }];
}));
writeFileSync(new URL('../server/asset-shapes.json', import.meta.url), JSON.stringify(data, null, 2) + '\n');
console.log(`Exported shape context for ${ASSETS.length} original objects.`);
