import { G, box, cyl, ball, put, add } from './kit.js';

export function chair() {
  const g = G();
  const wood = '#d9a066';
  const dark = '#b9804a';
  add(g, put(box(0.8, 0.08, 0.8, wood), 0, 0.8, 0));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => {
    add(g, put(box(0.07, z < 0 ? 1.6 : 0.8, 0.07, dark), x * 0.36, z < 0 ? 0.8 : 0.4, z * 0.36));
  });
  add(g,
    put(box(0.8, 0.3, 0.06, wood), 0, 1.42, -0.36),
    put(box(0.8, 0.1, 0.06, wood), 0, 1.1, -0.36),
  );
  return g;
}

export function table() {
  const g = G();
  add(g, put(box(1.8, 0.1, 1.0, '#c98f55'), 0, 1.0, 0));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => {
    add(g, put(box(0.1, 0.95, 0.1, '#a97440'), x * 0.8, 0.475, z * 0.4));
  });
  return g;
}

export function lamp() {
  const g = G();
  add(g,
    put(cyl(0.3, 0.34, 0.07, '#3a3a3a', 14), 0, 0.035, 0),
    put(cyl(0.03, 0.03, 1.0, '#3a3a3a', 6), 0, 0.55, 0),
    put(cyl(0.17, 0.42, 0.42, '#f2b632', 12), 0, 1.2, 0),
    put(ball(0.11, '#fff6d0', 1), 0, 1.02, 0),
  );
  return g;
}

export function sofa() {
  const g = G();
  const base = '#6f9fc0';
  const light = '#8db6d3';
  add(g,
    put(box(1.9, 0.34, 0.86, base), 0, 0.3, 0),
    put(box(1.9, 0.62, 0.22, base), 0, 0.72, -0.32),
    put(box(0.24, 0.62, 0.86, base), -0.95, 0.44, 0),
    put(box(0.24, 0.62, 0.86, base), 0.95, 0.44, 0),
    put(box(0.8, 0.14, 0.6, light), -0.42, 0.54, 0.1),
    put(box(0.8, 0.14, 0.6, light), 0.42, 0.54, 0.1),
  );
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => {
    add(g, put(box(0.08, 0.13, 0.08, '#4a4a4a'), x * 0.9, 0.065, z * 0.34));
  });
  return g;
}
