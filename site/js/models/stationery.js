import { G, box, cyl, cone, torus, tube, put, add } from './kit.js';

const PI = Math.PI;

export function pencil() {
  const p = G();
  add(p,
    put(cyl(0.1, 0.1, 1.3, '#f2b632', 6), 0, 0, 0),
    put(cone(0.1, 0.26, '#e8c9a0', 6), 0, -0.78, 0, PI, 0, 0),
    put(cone(0.04, 0.1, '#333333', 6), 0, -0.86, 0, PI, 0, 0),
    put(cyl(0.105, 0.105, 0.12, '#c9ced6', 8), 0, 0.71, 0),
    put(cyl(0.1, 0.1, 0.16, '#e88a9a', 8), 0, 0.85, 0),
  );
  const g = G();
  p.rotation.z = -0.9;
  g.add(p);
  return g;
}

export function eraser() {
  const g = G();
  add(g,
    put(box(0.9, 0.34, 0.46, '#f6f6f1'), 0, 0.17, 0),
    put(box(0.5, 0.36, 0.48, '#3d6fd1'), 0.1, 0.17, 0),
  );
  return g;
}

export function ruler() {
  const r = G();
  add(r, put(box(1.9, 0.05, 0.42, '#f0d98a'), 0, 0, 0));
  for (let i = 0; i <= 18; i++) {
    const long = i % 2 === 0;
    add(r, put(box(0.015, 0.012, long ? 0.16 : 0.09, '#555555'), -0.9 + i * 0.1, 0.03, -0.21 + (long ? 0.08 : 0.045)));
  }
  const g = G();
  r.rotation.x = 1.0;
  g.add(r);
  return g;
}

export function scissors() {
  const g = G();
  const steel = '#c9ced6';
  const red = '#e2483d';
  add(g,
    put(box(0.13, 1.0, 0.03, steel), 0.09, 0.75, 0.02, 0, 0, 0.17),
    put(box(0.13, 1.0, 0.03, steel), -0.09, 0.75, -0.02, 0, 0, -0.17),
    put(cyl(0.05, 0.05, 0.09, '#555555', 8), 0, 0.32, 0, PI / 2, 0, 0),
    put(torus(0.19, 0.055, red, 6, 14), 0.24, 0.02, 0, 0, 0, 0, 1, 1.25, 1),
    put(torus(0.19, 0.055, red, 6, 14), -0.24, 0.02, 0, 0, 0, 0, 1, 1.25, 1),
  );
  return g;
}

export function clip() {
  const g = G();
  const pts = [
    [0.12, 0.3], [0.12, -0.48], [0.0, -0.6], [-0.12, -0.48], [-0.12, 0.6], [0.04, 0.78],
    [0.2, 0.6], [0.2, -0.7], [0.0, -0.9], [-0.2, -0.7], [-0.2, 0.3],
  ];
  add(g, put(tube(pts, 0.035, '#8e98a6'), 0, 0.95, 0));
  return g;
}
