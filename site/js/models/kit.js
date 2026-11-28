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
export const box = (w, h, d, c) => mesh(new THREE.BoxGeometry(w, h, d), c);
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
export const rod = (a, b, r, c) => tube([a, b], r, c);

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
