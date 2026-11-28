import { G, box, cyl, ball, torus, extrude, rod, put, add } from './kit.js';

const PI = Math.PI;

export function tree() {
  const g = G();
  const bark = '#8a5a36';
  const a = '#4c9a3d';
  const b = '#3f8733';
  const c = '#5fae4a';
  add(g,
    put(cyl(0.15, 0.25, 1.1, bark, 8), 0, 0.55, 0),
    put(cyl(0.06, 0.09, 0.5, bark, 6), 0.2, 1.0, 0, 0, 0, -0.8),
    put(cyl(0.06, 0.09, 0.5, bark, 6), -0.2, 0.95, 0.05, 0, 0, 0.8),
    put(ball(0.62, a, 1), 0, 1.65, 0),
    put(ball(0.46, b, 1), -0.48, 1.35, 0.1),
    put(ball(0.46, b, 1), 0.5, 1.4, -0.1),
    put(ball(0.42, c, 1), 0.05, 1.4, 0.45),
    put(ball(0.42, a, 1), -0.05, 1.45, -0.45),
    put(ball(0.42, c, 1), 0.12, 2.12, 0.05),
    put(ball(0.36, b, 1), -0.32, 1.95, -0.08),
  );
  return g;
}

export function factory() {
  const g = G();
  const wall = '#c9ced6';
  const roof = '#8e98a6';
  const brick = '#b5533c';
  add(g, put(box(1.6, 0.7, 0.9, wall), 0, 0.35, 0));
  [-0.8, -0.27, 0.26].forEach((x) => {
    add(g, put(extrude([[0, 0], [0.54, 0], [0, 0.3]], 0.9, roof), x, 0.7, 0));
  });
  add(g,
    put(box(0.3, 0.42, 0.02, '#555555'), -0.45, 0.21, 0.455),
    put(box(0.22, 0.17, 0.02, '#8fc7e8'), 0.05, 0.42, 0.455),
    put(box(0.22, 0.17, 0.02, '#8fc7e8'), 0.4, 0.42, 0.455),
    put(cyl(0.1, 0.14, 1.5, brick, 8), 1.0, 0.75, 0),
    put(cyl(0.115, 0.115, 0.1, '#f6f6f1', 8), 1.0, 1.36, 0),
    put(ball(0.15, '#eeeeee', 1), 1.04, 1.68, 0),
    put(ball(0.2, '#eeeeee', 1), 1.18, 1.92, 0.03),
    put(ball(0.26, '#eeeeee', 1), 1.38, 2.2, -0.02),
  );
  return g;
}

export function school() {
  const g = G();
  const wall = '#f1e3c4';
  const roof = '#b5533c';
  const glass = '#8fc7e8';
  add(g,
    put(box(1.8, 0.8, 0.7, wall), 0, 0.4, 0),
    put(box(1.88, 0.06, 0.78, roof), 0, 0.83, 0),
    put(box(0.5, 1.2, 0.76, wall), 0, 0.6, 0),
    put(extrude([[-0.33, 0], [0.33, 0], [0, 0.3]], 0.82, roof), 0, 1.2, 0),
    put(cyl(0.13, 0.13, 0.02, '#ffffff', 14), 0, 0.98, 0.385, PI / 2, 0, 0),
    put(box(0.015, 0.09, 0.01, '#2b2b2b'), 0, 1.015, 0.398),
    put(box(0.07, 0.015, 0.01, '#2b2b2b'), 0.03, 0.98, 0.398),
    put(box(0.26, 0.42, 0.02, '#8a5a36'), 0, 0.21, 0.385),
    put(cyl(0.015, 0.015, 0.5, '#888888', 5), 0, 1.72, 0),
    put(box(0.22, 0.13, 0.012, '#e2483d'), 0.11, 1.9, 0),
  );
  [-1, 1].forEach((s) => {
    [0.38, 0.58, 0.78].forEach((x) => {
      [0.24, 0.57].forEach((y) => {
        add(g, put(box(0.14, 0.18, 0.02, glass), s * x, y, 0.355));
      });
    });
  });
  return g;
}

export function bicycle() {
  const g = G();
  const frame = '#e2483d';
  const dark = '#333333';
  const steel = '#8e98a6';
  const R = [-0.55, 0.4, 0];   // 後輪軸
  const F = [0.55, 0.4, 0];    // 前輪軸
  const B = [-0.08, 0.38, 0];  // 踏板軸
  const S = [-0.2, 0.9, 0];    // 座管頂
  const H = [0.38, 0.9, 0];    // 車頭
  [R, F].forEach((w) => {
    add(g,
      put(torus(0.36, 0.04, dark, 6, 20), w[0], w[1], 0),
      put(cyl(0.05, 0.05, 0.1, steel, 8), w[0], w[1], 0, PI / 2, 0, 0),
    );
    for (let i = 0; i < 4; i++) {
      add(g, put(box(0.7, 0.012, 0.012, steel), w[0], w[1], 0, 0, 0, (i * PI) / 4));
    }
  });
  add(g,
    rod(R, B, 0.03, frame),
    rod(B, S, 0.03, frame),
    rod(S, R, 0.025, frame),
    rod(S, H, 0.03, frame),
    rod(B, H, 0.03, frame),
    rod(H, F, 0.028, steel),
    rod(S, [-0.23, 1.02, 0], 0.02, steel),
    put(box(0.28, 0.05, 0.13, dark), -0.25, 1.04, 0),
    rod(H, [0.34, 1.1, 0], 0.022, steel),
    put(cyl(0.022, 0.022, 0.52, steel, 6), 0.34, 1.1, 0, PI / 2, 0, 0),
    put(cyl(0.03, 0.03, 0.09, dark, 6), 0.34, 1.1, 0.24, PI / 2, 0, 0),
    put(cyl(0.03, 0.03, 0.09, dark, 6), 0.34, 1.1, -0.24, PI / 2, 0, 0),
    put(cyl(0.09, 0.09, 0.03, steel, 10), B[0], B[1], 0.04, PI / 2, 0, 0),
    rod([B[0], B[1], 0.07], [B[0] + 0.12, B[1] - 0.14, 0.07], 0.015, steel),
    put(box(0.12, 0.025, 0.09, dark), B[0] + 0.12, B[1] - 0.14, 0.12),
    rod([B[0], B[1], -0.07], [B[0] - 0.12, B[1] + 0.14, -0.07], 0.015, steel),
    put(box(0.12, 0.025, 0.09, dark), B[0] - 0.12, B[1] + 0.14, -0.12),
  );
  return g;
}
