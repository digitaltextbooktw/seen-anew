import { G, box, cyl, ball, torus, cap, put, add } from './kit.js';

const PI = Math.PI;

export function broccoli() {
  const g = G();
  const stem = '#a9c96f';
  const head = '#4c9a3d';
  const dark = '#3f8733';
  add(g, put(cyl(0.17, 0.24, 0.72, stem, 8), 0, 0.36, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + 0.4;
    add(g, put(cyl(0.07, 0.09, 0.36, stem, 6), Math.cos(a) * 0.2, 0.66, Math.sin(a) * 0.2, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6));
  }
  add(g, put(ball(0.4, head), 0, 1.05, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    add(g, put(ball(0.3, i % 2 ? head : dark), Math.cos(a) * 0.38, 0.9, Math.sin(a) * 0.38));
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + 0.5;
    add(g, put(ball(0.26, i % 2 ? dark : head), Math.cos(a) * 0.2, 1.28, Math.sin(a) * 0.2));
  }
  return g;
}

export function toast() {
  const g = G();
  const crust = '#b9783a';
  const crumb = '#f6e6c0';
  add(g,
    put(box(0.96, 0.8, 0.14, crust), 0, 0.4, 0),
    put(cyl(0.5, 0.5, 0.14, crust, 14), 0, 0.78, 0, PI / 2, 0, 0, 1, 1, 0.55),
    put(box(0.82, 0.72, 0.17, crumb), 0, 0.42, 0),
    put(cyl(0.42, 0.42, 0.17, crumb, 14), 0, 0.78, 0, PI / 2, 0, 0, 1, 1, 0.5),
  );
  return g;
}

export function baguette() {
  const g = G();
  add(g, put(cap(0.2, 1.5, '#d49a52'), 0, 0.2, 0, 0, 0, PI / 2, 1, 1, 0.85));
  for (let i = 0; i < 5; i++) {
    add(g, put(box(0.2, 0.03, 0.12, '#f0d29a'), -0.6 + i * 0.3, 0.385, 0, 0, 0.6, 0));
  }
  return g;
}

export function onigiri() {
  const g = G();
  add(g,
    put(cyl(0.56, 0.56, 0.36, '#fbfbf7', 3), 0, 0.3, 0, -PI / 2, 0, 0),
    put(ball(0.2, '#fbfbf7', 2), 0, 0.72, 0, 0, 0, 0, 1, 0.9, 0.9),
    put(ball(0.2, '#fbfbf7', 2), -0.38, 0.08, 0, 0, 0, 0, 1, 0.9, 0.9),
    put(ball(0.2, '#fbfbf7', 2), 0.38, 0.08, 0, 0, 0, 0, 1, 0.9, 0.9),
    put(box(0.4, 0.34, 0.4, '#2c3a2e'), 0, 0.05, 0),
  );
  return g;
}

export function donut() {
  const g = G();
  add(g,
    put(torus(0.4, 0.2, '#d9a066', 8, 18), 0, 0.2, 0, PI / 2, 0, 0),
    put(torus(0.4, 0.17, '#f29bb4', 8, 18), 0, 0.27, 0, PI / 2, 0, 0),
  );
  const sprinkle = ['#ffffff', '#f2cf3b', '#5aa7d8'];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    add(g, put(box(0.09, 0.03, 0.03, sprinkle[i % 3]), Math.cos(a) * 0.4, 0.45, Math.sin(a) * 0.4, 0, a * 2.3, 0));
  }
  return g;
}

export function apple() {
  const g = G();
  add(g,
    put(ball(0.5, '#d8402f', 2), 0, 0.46, 0, 0, 0, 0, 1, 0.92, 1),
    put(cyl(0.025, 0.03, 0.22, '#6b4a2b', 5), 0.02, 0.98, 0, 0, 0, -0.2),
    put(ball(0.14, '#5fa844', 1), 0.16, 1.0, 0, 0, 0, 0.5, 1.3, 0.3, 0.7),
  );
  return g;
}

export function banana() {
  const g = G();
  const arc = PI * 0.62;
  const r = 0.7;
  const rz = -PI / 2 - arc / 2;
  add(g, put(torus(r, 0.14, '#f2cf3b', 6, 12, arc), 0, r + 0.14, 0, 0, 0, rz));
  [0, arc].forEach((t, i) => {
    const a = t + rz;
    add(g, put(ball(i ? 0.07 : 0.08, i ? '#6b4a2b' : '#8a6a2b'), Math.cos(a) * r, r + 0.14 + Math.sin(a) * r, 0));
  });
  return g;
}
