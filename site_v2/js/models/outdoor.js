import { G, box, cyl, ball, torus, extrude, rod, put, add } from './kit.js';

const PI = Math.PI;

export function tree() {
  const g = G();
  const bark = '#8a6748';
  add(g,
    put(cyl(0.12, 0.22, 1.25, bark, 7), 0, 0.625, 0),
    rod([0,0.67,0], [-0.38,1.34,0.02], 0.09, bark, 0.04),
    rod([0,0.87,0], [0.39,1.58,-0.08], 0.085, bark, 0.035),
    rod([0,0.95,0], [0.04,1.5,0.35], 0.075, bark, 0.035),
    put(ball(0.63, '#678c52', 1), 0.1, 1.85, 0, 0, 0.25, 0, 1, 1.08, 0.94),
    put(ball(0.48, '#547b48', 1), -0.38, 1.45, 0.03, 0.1, 0, -0.2, 1.05, 1, 1),
    put(ball(0.46, '#739957', 1), 0.4, 1.55, -0.08, 0, 0.4, 0, 1, 1.05, 1),
    put(ball(0.43, '#648b50', 1), 0, 1.5, 0.34, 0, 0.4, 0),
    put(ball(0.4, '#547b48', 1), -0.13, 1.6, -0.37),
  );
  [-1, 1].forEach(s => g.add(rod([0,0.18,0], [s * 0.29,0.035,s * 0.1], 0.08, bark, 0.025)));
  return g;
}

export function factory() {
  const g = G();
  const wall = '#c4c7bd';
  const roof = '#687b80';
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
    put(box(0.4, 0.055, 0.18, '#bcaf94'), 0, 0.0275, 0.44),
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
  const frame = '#b9644f';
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
