import * as THREE from 'three';

const mats = new Map();
export function mat(color) {
  if (!mats.has(color)) {
    mats.set(color, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, metalness: 0 }));
  }
  return mats.get(color);
}

const mesh = (geo, color) => new THREE.Mesh(geo, mat(color));

export const G = () => new THREE.Group();
/** One bevel cut keeps the silhouette faceted and gives edges a little light. */
export function box(w, h, d, c, bevel = Math.min(w, h, d) * 0.13) {
  const b = Math.min(bevel, Math.min(w, h, d) * 0.45);
  if (!b) return mesh(new THREE.BoxGeometry(w, h, d), c);
  const x = w / 2 - b, y = h / 2 - b;
  const shape = new THREE.Shape([
    new THREE.Vector2(-x, -y), new THREE.Vector2(x, -y),
    new THREE.Vector2(x, y), new THREE.Vector2(-x, y),
  ]);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d - b * 2, steps: 1, bevelEnabled: true,
    bevelThickness: b, bevelSize: b, bevelSegments: 1,
  });
  geo.translate(0, 0, -d / 2 + b);
  return mesh(geo, c);
}
export const cyl = (rt, rb, h, c, seg = 10) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), c);
export const ball = (r, c, detail = 1) => mesh(new THREE.IcosahedronGeometry(r, detail), c);
export const cone = (r, h, c, seg = 10) => mesh(new THREE.ConeGeometry(r, h, seg), c);
export const torus = (r, t, c, rs = 8, ts = 16, arc = Math.PI * 2) => mesh(new THREE.TorusGeometry(r, t, rs, ts, arc), c);
export const cap = (r, len, c) => mesh(new THREE.CapsuleGeometry(r, len, 3, 8), c);

export function tube(points, r, c) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2] || 0)));
  return mesh(new THREE.TubeGeometry(curve, points.length * 6, r, 6, false), c);
}

export function extrude(points, depth, c, bevel = 0) {
  const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(p[0], p[1])));
  const geo = new THREE.ExtrudeGeometry(shape, bevel
    ? { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 }
    : { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return mesh(geo, c);
}

/** 兩點之間的直桿 */
export function rod(a, b, r, c, endRadius = r) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const delta = end.clone().sub(start);
  const m = cyl(endRadius, r, delta.length(), c, 8);
  m.position.copy(start.add(end).multiplyScalar(0.5));
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  return m;
}

/** Closed faceted form defined by horizontal elliptical rings. */
export function rings(profile, color, segments = 12) {
  const positions = [];
  const ring = ([y, rx, rz], i) => {
    const a = i / segments * Math.PI * 2;
    return [Math.cos(a) * rx, y, Math.sin(a) * rz];
  };
  for (let j = 0; j < profile.length - 1; j++) {
    for (let i = 0; i < segments; i++) {
      const a = ring(profile[j], i), b = ring(profile[j], i + 1);
      const c = ring(profile[j + 1], i), d = ring(profile[j + 1], i + 1);
      positions.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return mesh(geo, color);
}

/** 繞 y 軸旋轉的剖面（[半徑, 高度]），內外兩面都畫 */
const latheMats = new Map();
export function lathe(points, c, seg = 16) {
  if (!latheMats.has(c)) {
    latheMats.set(c, new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
  }
  return new THREE.Mesh(new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), seg), latheMats.get(c));
}

export function put(o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.scale.set(sx, sy, sz);
  return o;
}

export function add(g, ...children) {
  children.forEach((c) => g.add(c));
  return g;
}
