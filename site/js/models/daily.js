import { G, box, cyl, torus, extrude, put, add } from './kit.js';

const PI = Math.PI;

export function cardboard() {
  const g = G();
  add(g,
    put(box(1.0, 0.78, 0.8, '#c99a62'), 0, 0.39, 0),
    put(box(0.14, 0.02, 0.82, '#e3c594'), 0, 0.785, 0),
    put(box(0.14, 0.3, 0.02, '#e3c594'), 0, 0.64, 0.405),
    put(box(0.14, 0.3, 0.02, '#e3c594'), 0, 0.64, -0.405),
    put(box(1.02, 0.015, 0.02, '#a97c48'), 0, 0.78, 0.2),
    put(box(1.02, 0.015, 0.02, '#a97c48'), 0, 0.78, -0.2),
  );
  return g;
}

export function cup() {
  const g = G();
  add(g,
    put(cyl(0.32, 0.25, 0.6, '#f6f6f1', 14), 0, 0.3, 0),
    put(cyl(0.27, 0.27, 0.02, '#6b4a35', 14), 0, 0.6, 0),
    put(torus(0.16, 0.045, '#f6f6f1', 6, 12, PI), 0.3, 0.32, 0, 0, 0, -PI / 2),
  );
  return g;
}

export function toothbrush() {
  const t = G();
  add(t,
    put(box(0.1, 1.2, 0.07, '#3db6c9'), 0, 0, 0),
    put(box(0.13, 0.32, 0.07, '#3db6c9'), 0, 0.72, 0),
    put(box(0.11, 0.27, 0.12, '#ffffff'), 0, 0.72, 0.09),
    put(box(0.11, 0.09, 0.121, '#3db6c9'), 0, 0.72, 0.09),
  );
  const g = G();
  t.rotation.z = -0.55;
  g.add(t);
  return g;
}

export function sponge() {
  const g = G();
  add(g,
    put(box(0.9, 0.28, 0.55, '#f5d442'), 0, 0.14, 0),
    put(box(0.9, 0.1, 0.55, '#4c9a55'), 0, 0.33, 0),
  );
  [[-0.25, 0.1], [0.1, -0.12], [0.3, 0.14], [-0.05, 0.16]].forEach(([x, z]) => {
    add(g, put(cyl(0.045, 0.045, 0.02, '#d9b92e', 6), x, 0.14, 0.28, PI / 2, 0, 0, 1, 1, 1));
    add(g, put(cyl(0.035, 0.035, 0.02, '#d9b92e', 6), x * 0.8, 0.14 + z * 0.3, -0.28, PI / 2, 0, 0));
  });
  return g;
}

export function washboard() {
  const g = G();
  const wood = '#b98850';
  add(g,
    put(box(0.09, 1.6, 0.09, wood), -0.42, 0.8, 0),
    put(box(0.09, 1.6, 0.09, wood), 0.42, 0.8, 0),
    put(box(0.84, 0.36, 0.07, '#c99a62'), 0, 1.38, 0),
    put(box(0.84, 0.09, 0.07, wood), 0, 0.28, 0),
    put(box(0.76, 0.86, 0.02, '#aab2bd'), 0, 0.76, -0.02),
  );
  for (let i = 0; i < 10; i++) {
    add(g, put(cyl(0.035, 0.035, 0.76, '#d5d9df', 6), 0, 0.38 + i * 0.085, 0.01, 0, 0, PI / 2));
  }
  return g;
}

/** 握柄中心在原點，刀刃朝 +y */
export function knifeShape() {
  const g = G();
  add(g,
    put(box(0.12, 0.4, 0.06, '#3a3a3a'), 0, 0, 0),
    put(box(0.16, 0.04, 0.08, '#8e98a6'), 0, 0.22, 0),
    put(extrude([[-0.08, 0], [0.08, 0], [0.08, 0.62], [-0.08, 0.9]], 0.02, '#d5d9df'), 0, 0.24, 0),
  );
  return g;
}

export function knife() {
  const g = G();
  const k = knifeShape();
  k.rotation.z = -0.5;
  g.add(k);
  return g;
}
