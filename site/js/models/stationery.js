import { G, box, cyl, cone, torus, tube, extrude, put, add } from './kit.js';

const PI = Math.PI;

export function pencil() {
  const p = G();
  add(p,
    put(cyl(0.1, 0.1, 1.3, '#f2b632', 6), 0, 0, 0),
    put(cone(0.1, 0.26, '#e8c9a0', 6), 0, -0.78, 0, PI, 0, 0),
    put(cone(0.04, 0.1, '#333333', 6), 0, -0.86, 0, PI, 0, 0),
    put(cyl(0.105, 0.105, 0.12, '#c9ced6', 8), 0, 0.71, 0),
    put(cyl(0.108, 0.108, 0.014, '#929da5', 8), 0, 0.675, 0),
    put(cyl(0.108, 0.108, 0.014, '#929da5', 8), 0, 0.745, 0),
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
    put(box(0.5, 0.36, 0.48, '#537b89'), 0.1, 0.17, 0),
    put(box(0.24, 0.008, 0.16, '#eee5d2'), 0.1, 0.354, 0),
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
  // 兩片各自從握環一路延伸到刀尖，在軸釘交叉：握環在右的那片，刀尖偏左
  [1, -1].forEach((s) => {
    const half = G();
    add(half,
      put(extrude([[-0.11 * s, -0.14], [0.03 * s, -0.14], [0.03 * s, 0.95], [-0.11 * s, 0.6]], 0.03, steel), 0, 0, 0),
      put(extrude([[-0.11 * s, -0.1], [0.03 * s, -0.1], [0.24 * s, -0.52], [0.1 * s, -0.56]], 0.05, red), 0, 0, 0),
      put(torus(0.17, 0.05, red, 6, 14), 0.2 * s, -0.72, 0, 0, 0, 0, 1, 1.25, 1),
    );
    put(half, 0, 1.0, s * 0.02, 0, 0, s * 0.22);
    g.add(half);
  });
  add(g, put(cyl(0.045, 0.045, 0.1, '#555555', 8), 0, 1.0, 0, PI / 2, 0, 0));
  return g;
}

export function book() {
  const g = G();
  const cover = '#597c87';
  add(g,
    put(box(0.66, 0.9, 0.14, '#f6f6f1'), 0.02, 0.47, 0),
    put(box(0.7, 0.94, 0.02, cover), 0, 0.47, 0.08),
    put(box(0.7, 0.94, 0.02, cover), 0, 0.47, -0.08),
    put(box(0.03, 0.94, 0.18, cover), -0.35, 0.47, 0),
    put(box(0.36, 0.16, 0.01, '#f2c230'), 0.02, 0.68, 0.094),
    put(box(0.36, 0.03, 0.01, '#f2c230'), 0.02, 0.2, 0.094),
  );
  [-0.04, 0, 0.04].forEach(z => {
    g.add(put(box(0.005, 0.81, 0.005, '#d5ccb8'), 0.352, 0.47, z));
  });
  g.add(put(extrude([[-0.04,0], [0.04,0], [0.04,-0.14], [0,-0.1], [-0.04,-0.14]], 0.012, '#b9644f'), 0.17, 0.06, 0.035));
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
