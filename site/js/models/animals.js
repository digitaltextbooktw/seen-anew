import { G, box, cyl, ball, cone, cap, torus, extrude, put, add } from './kit.js';

const PI = Math.PI;
const EYE = '#2a2a2a';

function catHead(c) {
  const h = G();
  add(h,
    ball(0.21, c, 2),
    put(cone(0.075, 0.15, c, 4), 0.0, 0.2, 0.12),
    put(cone(0.075, 0.15, c, 4), 0.0, 0.2, -0.12),
    put(ball(0.03, EYE), 0.18, 0.04, 0.09),
    put(ball(0.03, EYE), 0.18, 0.04, -0.09),
    put(ball(0.028, '#e88a9a'), 0.21, -0.03, 0),
  );
  return h;
}

export function cat(pose = 'walk') {
  const c = '#e59a4a';
  const g = G();
  if (pose === 'loaf') {
    add(g,
      put(ball(0.42, c, 2), 0, 0.28, 0, 0, 0, 0, 1.15, 0.68, 0.85),
      put(catHead(c), 0.44, 0.44, 0),
      put(torus(0.34, 0.045, c, 6, 12, PI * 0.9), -0.1, 0.05, 0, PI / 2, 0, 2.1),
    );
    return g;
  }
  if (pose === 'sit') {
    add(g,
      put(cap(0.2, 0.3, c), 0, 0.46, 0, 0, 0, -0.28),
      put(ball(0.25, c, 2), -0.12, 0.23, 0, 0, 0, 0, 1, 0.9, 1.1),
      put(cyl(0.05, 0.05, 0.42, c, 6), 0.2, 0.21, 0.09),
      put(cyl(0.05, 0.05, 0.42, c, 6), 0.2, 0.21, -0.09),
      put(catHead(c), 0.16, 0.9, 0),
      put(cap(0.04, 0.42, c), -0.38, 0.05, 0.16, 0, 0.7, PI / 2),
    );
    return g;
  }
  add(g,
    put(cap(0.2, 0.62, c), 0, 0.52, 0, 0, 0, PI / 2),
    put(catHead(c), 0.56, 0.74, 0),
    put(cap(0.04, 0.46, c), -0.6, 0.78, 0, 0, 0, 0.55),
  );
  [[0.3, 0.1, 0.3], [0.3, -0.1, -0.25], [-0.3, 0.1, -0.3], [-0.3, -0.1, 0.25]].forEach(([x, z, r]) => {
    const leg = G();
    leg.position.set(x, 0.42, z);
    leg.rotation.z = r;
    leg.add(put(cyl(0.05, 0.045, 0.42, c, 6), 0, -0.21, 0));
    g.add(leg);
  });
  return g;
}

function dogHead(c, ear) {
  const h = G();
  add(h,
    ball(0.2, c, 2),
    put(box(0.22, 0.14, 0.16, c), 0.2, -0.05, 0),
    put(ball(0.04, EYE), 0.32, -0.01, 0),
    put(ball(0.028, EYE), 0.16, 0.07, 0.1),
    put(ball(0.028, EYE), 0.16, 0.07, -0.1),
    put(box(0.12, 0.24, 0.05, ear), -0.02, 0.0, 0.2, 0.25, 0, 0),
    put(box(0.12, 0.24, 0.05, ear), -0.02, 0.0, -0.2, -0.25, 0, 0),
  );
  return h;
}

export function dog(pose = 'walk') {
  const c = '#c79a64';
  const ear = '#7a5636';
  const g = G();
  if (pose === 'sit') {
    add(g,
      put(box(0.74, 0.36, 0.34, c), 0, 0.52, 0, 0, 0, 0.95),
      put(ball(0.26, c, 2), -0.2, 0.24, 0, 0, 0, 0, 1, 0.9, 1.1),
      put(cyl(0.06, 0.06, 0.5, c, 6), 0.26, 0.25, 0.1),
      put(cyl(0.06, 0.06, 0.5, c, 6), 0.26, 0.25, -0.1),
      put(dogHead(c, ear), 0.34, 1.02, 0),
      put(cap(0.04, 0.28, c), -0.5, 0.06, 0, 0, 0, PI / 2 - 0.2),
    );
    return g;
  }
  add(g,
    put(box(0.9, 0.36, 0.34, c), 0, 0.66, 0),
    put(dogHead(c, ear), 0.56, 0.9, 0),
    put(cap(0.04, 0.28, c), -0.52, 0.9, 0, 0, 0, 0.7),
  );
  [[0.34, 0.11, 0.32], [0.34, -0.11, -0.25], [-0.34, 0.11, -0.32], [-0.34, -0.11, 0.25]].forEach(([x, z, r]) => {
    const leg = G();
    leg.position.set(x, 0.52, z);
    leg.rotation.z = r;
    leg.add(put(cyl(0.06, 0.055, 0.52, c, 6), 0, -0.26, 0));
    g.add(leg);
  });
  return g;
}

export function fish() {
  const g = G();
  const c = '#f08a3c';
  add(g,
    put(ball(0.4, c, 2), 0, 0.3, 0, 0, 0, 0, 1.25, 0.72, 0.4),
    put(extrude([[0, 0], [-0.34, 0.26], [-0.26, 0], [-0.34, -0.26]], 0.04, '#f6b26b'), -0.44, 0.3, 0),
    put(extrude([[-0.12, 0], [0.16, 0], [-0.08, 0.2]], 0.03, '#f6b26b'), 0, 0.56, 0),
    put(ball(0.045, '#ffffff'), 0.3, 0.36, 0.13),
    put(ball(0.045, '#ffffff'), 0.3, 0.36, -0.13),
    put(ball(0.025, EYE), 0.32, 0.36, 0.16),
    put(ball(0.025, EYE), 0.32, 0.36, -0.16),
    put(box(0.04, 0.5, 0.36, '#ffffff'), -0.02, 0.3, 0, 0, 0, 0.1, 1, 1, 0.9),
  );
  return g;
}

export function bird() {
  const g = G();
  const c = '#5aa7d8';
  add(g,
    put(ball(0.3, c, 2), 0, 0.42, 0, 0, 0, 0.25, 1.2, 0.9, 0.9),
    put(ball(0.19, c, 2), 0.28, 0.7, 0),
    put(cone(0.06, 0.18, '#f2b632', 5), 0.5, 0.68, 0, 0, 0, -PI / 2),
    put(ball(0.028, EYE), 0.36, 0.75, 0.13),
    put(ball(0.028, EYE), 0.36, 0.75, -0.13),
    put(ball(0.2, '#3f86b8', 1), -0.04, 0.46, 0.24, 0, 0, 0.3, 1.2, 0.7, 0.25),
    put(ball(0.2, '#3f86b8', 1), -0.04, 0.46, -0.24, 0, 0, 0.3, 1.2, 0.7, 0.25),
    put(box(0.34, 0.04, 0.2, '#3f86b8'), -0.44, 0.38, 0, 0, 0, 0.35),
    put(ball(0.2, '#f6f6f1', 1), 0.1, 0.34, 0, 0, 0, 0, 1, 0.7, 0.8),
    put(cyl(0.015, 0.015, 0.2, '#f2b632', 4), 0.04, 0.1, 0.08),
    put(cyl(0.015, 0.015, 0.2, '#f2b632', 4), 0.04, 0.1, -0.08),
    put(box(0.14, 0.02, 0.05, '#f2b632'), 0.08, 0.01, 0.08),
    put(box(0.14, 0.02, 0.05, '#f2b632'), 0.08, 0.01, -0.08),
  );
  return g;
}
