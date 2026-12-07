import * as THREE from 'three';
import { G, box, cyl, ball, cone, rod, put, mat } from './kit.js';
import { validateRecipe, hasFeatures } from '../transforms/rules.js';

// Attachment anchors come from the original geometry; generated offsets are bounded.
export function addTransform(model, baseId, value) {
  const recipe = validateRecipe(value, baseId);
  if (!hasFeatures(recipe)) return;
  let wool = null;
  if (baseId === 'cottoncandy' && recipe.parts.includes('sheepHead')) {
    const body = G();
    [...model.children].forEach(o => body.add(o));
    body.rotation.z = -Math.PI / 2;
    model.add(body);
    wool = body.children.slice(1); // The stick remains a tail, not a leg anchor.
    model.userData.gripAt = [0.15, 0, 0]; // Rotate the original stick grip with the body.
  }
  model.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(model);
  if (wool) { b.makeEmpty(); wool.forEach(o => b.expandByObject(o)); }
  const size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const unit = Math.max(size.x, size.y, size.z), r = unit * 0.12;
  const group = G();
  group.userData.transformParts = true;
  const add = (...items) => items.forEach(o => group.add(o));
  for (const part of recipe.parts) {
    if (part === 'wheels' || part === 'sixWheels') {
      const xs = part === 'sixWheels' ? [-0.33, 0, 0.33] : [-0.32, 0.32];
      for (const x of xs) for (const side of [-1, 1]) {
        const z = c.z + side * (size.z / 2 + r * 0.2), y = b.min.y + r * 0.3;
        add(put(cyl(r, r, r * 0.55, '#353b42', 10), c.x + size.x * x, y, z, Math.PI / 2),
          put(cyl(r * 0.45, r * 0.45, r * 0.58, '#c7d0d5', 8), c.x + size.x * x, y, z, Math.PI / 2));
      }
    } else if (part === 'lights') {
      for (const side of [-1, 1]) add(put(box(r * 0.25, r * 0.65, r * 0.65, '#fff2aa'), b.max.x + r * 0.08, c.y, c.z + side * size.z * 0.28));
    } else if (part === 'water') {
      // Replace the original drink surface; do not recolor its shared material.
      const liquids = [];
      model.traverse(o => { if (o.userData.liquid) liquids.push(o); });
      liquids.forEach(o => { o.removeFromParent(); o.geometry.dispose(); });
      const water = put(cyl(baseId === 'cup' ? 0.259 : 0.493, baseId === 'cup' ? 0.259 : 0.493, 0.012, '#65c8dc', 12), 0, baseId === 'cup' ? 0.53 : 0.49, 0);
      water.userData.liquid = true;
      add(water);
    } else if (part === 'ladder') {
      // On the -x side of cups, clear of the handle on +x.
      const x = b.min.x - r * 0.55, top = b.max.y + r * 0.4;
      for (const z of [-r * 0.65, r * 0.65]) {
        add(rod([x, b.min.y, c.z + z], [x, top, c.z + z], r * 0.09, '#d8e3e8'));
        add(rod([x, top, c.z + z], [x + r, top, c.z + z], r * 0.09, '#d8e3e8'));
      }
      for (let i = 1; i <= 5; i++) add(rod([x, b.min.y + size.y * i / 6, c.z - r * 0.65], [x, b.min.y + size.y * i / 6, c.z + r * 0.65], r * 0.075, '#c1d1da'));
    } else if (part === 'fins') {
      for (const side of [-1, 1]) add(put(cone(r, r * 2, '#549bb0', 3), c.x + side * (size.x * 0.45 + r * 0.4), b.min.y + r, c.z, 0, 0, -side * 0.4));
    } else if (part === 'flame') {
      add(rod([c.x - size.x * 0.3, b.min.y + r * 0.35, c.z], [c.x + size.x * 0.3, b.min.y + r * 0.35, c.z], r * 0.09, '#b96852'),
        put(cyl(r * 0.5, r * 0.6, r * 0.5, '#64727d', 8), c.x, b.min.y + r * 0.15, c.z));
      add(put(cone(r * 0.75, r * 2.8, '#ef9850', 7), c.x, b.min.y - r * 1.2, c.z, Math.PI),
        put(cone(r * 0.4, r * 1.8, '#f9d576', 6), c.x, b.min.y - r * 0.7, c.z, Math.PI));
    } else if (part === 'sheepHead') {
      const x = b.max.x - r * 0.4, y = c.y + size.y * 0.1;
      add(put(ball(r * 0.95, '#efe9dc'), x, y, c.z, 0, 0, 0, 1.2, 1, 0.8));
      for (const side of [-1, 1]) {
        add(put(ball(r * 0.48, '#e7d3ca'), x - r * 0.25, y + r * 0.35, c.z + side * r * 0.95, 0, 0, 0, 1, 0.4, 1));
        add(put(ball(r * 0.09, '#34383e', 0), x + r * 0.65, y + r * 0.12, c.z + side * r * 0.58));
      }
    } else if (part === 'legs') {
      const bottom = b.min.y - r * 1.35, top = c.y;
      for (const x of [-0.26, 0.26]) for (const z of [-0.28, 0.28]) {
        add(put(cyl(r * 0.22, r * 0.27, top - bottom, '#eee5d5', 7), c.x + size.x * x, (top + bottom) / 2, c.z + size.z * z),
          put(box(r * 0.62, r * 0.35, r * 0.6, '#585453'), c.x + size.x * x, bottom, c.z + size.z * z));
      }
    } else if (part === 'wings') {
      for (const side of [-1, 1]) add(put(ball(r * 1.8, '#eee5c8', 0), c.x, c.y + size.y * 0.2, c.z + side * (size.z * 0.5 + r), 0, side * 0.2, 0, 1, 0.15, 1.5));
    } else if (part === 'antenna') {
      for (const side of [-1, 1]) {
        const start = [c.x + side * r * 0.5, b.max.y, c.z], end = [c.x + side * r, b.max.y + r * 1.8, c.z];
        add(rod(start, end, r * 0.08, '#566974'), put(ball(r * 0.25, '#dc9d67', 0), ...end));
      }
    } else if (part === 'roof') {
      add(put(cone(Math.max(size.x, size.z) * 0.8, r * 2.5, '#bd715e', 4), c.x, b.max.y + r * 1.25, c.z, 0, Math.PI / 4));
    }
  }
  const anchors = {
    center: c, top: new THREE.Vector3(c.x, b.max.y, c.z), bottom: new THREE.Vector3(c.x, b.min.y, c.z),
    left: new THREE.Vector3(b.min.x, c.y, c.z), right: new THREE.Vector3(b.max.x, c.y, c.z),
    front: new THREE.Vector3(c.x, c.y, b.max.z), back: new THREE.Vector3(c.x, c.y, b.min.z),
  };
  const geometry = {
    box: () => new THREE.BoxGeometry(1, 1, 1),
    ellipsoid: () => new THREE.IcosahedronGeometry(0.5, 1),
    cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
    cone: () => new THREE.ConeGeometry(0.5, 1, 8),
    torus: () => new THREE.TorusGeometry(0.38, 0.12, 6, 12).rotateX(Math.PI / 2),
  };
  for (const p of recipe.primitives || []) {
    const geo = geometry[p.shape]();
    geo.computeBoundingBox();
    const dimensions = geo.boundingBox.getSize(new THREE.Vector3());
    // Existing render/disposal paths cache materials. Quantize the palette to at
    // most 216 colors so many generated objects cannot grow it without a bound.
    const color = '#' + [1, 3, 5].map(i => (Math.round(parseInt(p.color.slice(i, i + 2), 16) / 51) * 51).toString(16).padStart(2, '0')).join('');
    const mesh = new THREE.Mesh(geo, mat(color));
    mesh.position.copy(anchors[p.anchor]).add(new THREE.Vector3(...p.position).multiplyScalar(unit));
    mesh.scale.set(p.size[0] * unit / dimensions.x, p.size[1] * unit / dimensions.y, p.size[2] * unit / dimensions.z);
    mesh.rotation.set(...p.rotation.map(THREE.MathUtils.degToRad));
    if (p.anchor !== 'center') {
      // Keep surface-attached features visible: at most ~22% of their extent
      // may sink into the original body. Offsets tangential to it stay intact.
      const axis = ['left','right'].includes(p.anchor) ? 'x' : ['top','bottom'].includes(p.anchor) ? 'y' : 'z';
      const sign = ['right','top','front'].includes(p.anchor) ? 1 : -1;
      const extent = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3())[axis];
      const contact = anchors[p.anchor][axis] + sign * extent * 0.28;
      mesh.position[axis] = sign > 0 ? Math.max(mesh.position[axis], contact) : Math.min(mesh.position[axis], contact);
    }
    mesh.userData.generatedFeature = true;
    group.add(mesh);
  }
  model.add(group);
}
