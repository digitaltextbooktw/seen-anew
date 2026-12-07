// Node-only geometry validation and export. Uses the site's pinned Three.js release.
import { registerHooks } from 'node:module';
import { writeFileSync } from 'node:fs';
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { url: new URL('./three.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
} });
const THREE = await import('./three.mjs');
const { ASSETS, buildAsset } = await import('../../site_v2/js/models/index.js');
const output = [];
let total = 0;
for (const asset of ASSETS) {
  for (const pose of asset.poses || [{ id: null }]) {
    const model = buildAsset(asset.id, pose.id);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    if (Math.abs(bounds.min.y) > 1e-6) throw Error(`${asset.id}: not grounded`);
    if (Math.abs(bounds.min.x + bounds.max.x) > 1e-6 || Math.abs(bounds.min.z + bounds.max.z) > 1e-6) throw Error(`${asset.id}: not centered`);
    // Test the actual thumbnail transform against its existing 1.44-unit viewport.
    const thumbnailBounds = new THREE.Box3();
    const spin = new THREE.Matrix4().makeRotationY(asset.previewYaw ?? (asset.cat === 'animal' ? -0.65 : 0.6));
    const tilt = new THREE.Matrix4().makeRotationX(0.3);
    const center = new THREE.Matrix4().makeTranslation(0, -model.userData.h / 2, 0);
    const thumbnailMatrix = tilt.multiply(spin).multiply(center);
    const faces = [];
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry;
      const pos = geometry.attributes.position;
      const idx = geometry.index;
      const vertices = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).toArray());
      vertices.forEach(v => thumbnailBounds.expandByPoint(new THREE.Vector3(...v).applyMatrix4(thumbnailMatrix)));
      if (!vertices.flat().every(Number.isFinite)) throw Error(`${asset.id}: invalid vertex`);
      if (!Array.from(geometry.attributes.normal.array).every(Number.isFinite)) throw Error(`${asset.id}: invalid normal`);
      const color = mesh.material.color.clone().convertLinearToSRGB().toArray().map(v => Math.round(v * 255));
      for (let i = 0; i < (idx ? idx.count : pos.count); i += 3) {
        faces.push([vertices[idx ? idx.getX(i) : i], vertices[idx ? idx.getX(i + 1) : i + 1], vertices[idx ? idx.getX(i + 2) : i + 2], color]);
      }
    });
    if (Math.max(Math.abs(thumbnailBounds.min.x), Math.abs(thumbnailBounds.max.x), Math.abs(thumbnailBounds.min.y), Math.abs(thumbnailBounds.max.y)) > 0.72) throw Error(`${asset.id}/${pose.id}: thumbnail clipped`);
    if (faces.length > 5000) throw Error(`${asset.id}/${pose.id}: low-poly budget exceeded`);
    // Actual Three.js ray intersections verify that the edited meshes remain selectable.
    const target = bounds.getCenter(new THREE.Vector3());
    const ray = new THREE.Raycaster();
    let hits = 0;
    for (const angle of [-0.8, 0.6, Math.PI]) {
      const camera = new THREE.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, 0.1, 50);
      camera.position.set(Math.sin(angle) * 10, target.y + 3, Math.cos(angle) * 10);
      camera.lookAt(target); camera.updateMatrixWorld(true);
      for (let x = -0.6; x <= 0.6; x += 0.15) for (let y = -0.6; y <= 0.6; y += 0.15) {
        ray.setFromCamera(new THREE.Vector2(x, y), camera);
        hits += ray.intersectObject(model, true).length;
      }
    }
    if (!hits) throw Error(`${asset.id}/${pose.id}: not selectable`);
    total += faces.length;
    output.push({ id: asset.id, name: asset.name, pose: pose.id, faces });
  }
}
const filename = process.argv[2] || 'after.json';
writeFileSync(new URL(filename, import.meta.url), JSON.stringify(output));
console.log(`${ASSETS.length} assets / ${output.length} pose variants validated; ${total} triangles. Exported ${filename}`);
