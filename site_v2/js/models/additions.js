import { G, box, cyl, ball, torus, rings, extrude, rod, put, add } from './kit.js';

const PI = Math.PI;

export function convenienceStore() {
  const g = G();
  const wall = '#eee8d8', frame = '#e4e5dc', glass = '#8aaeb2';
  add(g,
    put(box(2.5, 0.09, 1.65, '#b9b7aa'), 0, 0.045, 0.13),
    put(box(2.3, 1.05, 1.25, wall), 0, 0.615, 0),
    put(box(2.44, 0.12, 1.39, '#758880'), 0, 1.2, 0),
    put(box(2.4, 0.28, 0.12, wall), 0, 1.03, 0.69),
    put(box(2.4, 0.045, 0.13, '#5c9571'), 0, 1.13, 0.7),
    put(box(2.4, 0.045, 0.13, '#d28b49'), 0, 0.93, 0.7),
  );
  // Broad display windows and a central pair of sliding doors.
  for (const side of [-1, 1]) {
    add(g,
      put(box(0.64, 0.67, 0.035, glass), side * 0.78, 0.51, 0.64),
      put(box(0.32, 0.76, 0.035, glass), side * 0.18, 0.47, 0.65),
      put(box(0.035, 0.8, 0.055, frame), side * 0.36, 0.49, 0.68),
      put(box(0.035, 0.76, 0.055, frame), side * 0.015, 0.47, 0.69),
      put(box(0.025, 0.16, 0.035, '#536e70'), side * 0.07, 0.48, 0.72),
      put(box(0.63, 0.035, 0.035, frame), side * 0.78, 0.5, 0.668),
      put(box(0.24, 0.27, 0.015, '#f1d690'), side * 0.84, 0.64, 0.67),
      put(box(0.16, 0.035, 0.02, '#bf795b'), side * 0.84, 0.69, 0.68),
      put(box(0.15, 0.015, 0.02, '#a4a084'), side * 0.84, 0.59, 0.68),
      put(box(0.035, 0.74, 0.055, frame), side * 1.1, 0.51, 0.68),
    );
    // Side windows also keep the shop recognizable when turned around.
    g.add(put(box(0.025, 0.53, 0.67, glass), side * 1.16, 0.56, 0));
  }
  add(g,
    put(box(0.45, 0.11, 0.02, '#5c9571'), 0, 1.03, 0.762),
    put(box(0.13, 0.065, 0.025, '#f5efdb'), 0, 1.03, 0.777),
    put(box(0.35, 0.48, 0.3, '#718e89'), 0.95, 0.33, 0.98),
    put(box(0.23, 0.06, 0.02, '#3e5653'), 0.95, 0.5, 1.14),
  );
  return g;
}

export function bubbleTea() {
  const g = G();
  const cup = put(cyl(0.28, 0.21, 0.75, '#ceb08a', 12), 0, 0.405, 0);
  // A tinted translucent cup reveals the pearls inside without breaking its silhouette.
  // Clone the shared material so transparency only affects this cup.
  cup.material = cup.material.clone();
  cup.material.transparent = true;
  cup.material.opacity = 0.68;
  cup.material.depthWrite = false;
  cup.renderOrder = 1;
  add(g,
    cup,
    put(cyl(0.213, 0.205, 0.045, '#ede2cd', 12), 0, 0.027, 0),
    put(cyl(0.295, 0.295, 0.045, '#f2e8d3', 12), 0, 0.8, 0),
    put(cyl(0.305, 0.305, 0.022, '#8c9d81', 12), 0, 0.828, 0),
    // Extend toward the cup bottom while keeping the upper end in place.
    put(cyl(0.035, 0.035, 1.18, '#b97765', 8),
      0.055 - 0.33 * Math.sin(0.13), 0.995 - 0.33 * Math.cos(0.13), 0, 0, 0, -0.13),
    put(cyl(0.024, 0.024, 0.004, '#674f47', 8), 0.089, 1.255, 0),
  );
  // Keep the whole pearl inside even the flat faces of the twelve-sided cup.
  for (let row = 0; row < 3; row++) {
    const y = 0.1 + row * 0.085, radius = 0.16 + row * 0.005;
    for (let i = 0; i < 10; i++) {
      const a = i * PI / 5 + row * 0.28;
      g.add(put(ball(0.037, i % 3 ? '#493a32' : '#635041', 0),
        Math.cos(a) * radius, y, Math.sin(a) * radius));
    }
  }
  return g;
}

export function corn() {
  const g = G();
  add(g, put(cyl(0.035, 0.045, 0.22, '#9baf65', 8), 0, 0.11, 0),
    put(ball(0.2, '#d5ac4d'), 0, 0.65, 0, 0, 0, 0, 0.86, 2.5, 0.86));
  for (let row = 0; row < 10; row++) {
    const y = 0.25 + row * 0.083;
    const radius = 0.17 * Math.sqrt(1 - ((y - 0.65) / 0.5) ** 2);
    for (let i = 0; i < 10; i++) {
      const a = i * PI / 5;
      g.add(put(ball(0.052, (i + row) % 3 ? '#e8bd55' : '#f2d075', 0),
        Math.cos(a) * radius, y, Math.sin(a) * radius, 0, -a, 0, 0.85, 0.77, 0.85));
    }
  }
  for (const a of [0, 2.1, 4.2]) {
    const leaf = extrude([[-0.025, 0.1], [-0.13, 0.33], [-0.19, 0.6],
      [-0.16, 0.84], [0.01, 0.55], [0.09, 0.31], [0.025, 0.1]], 0.025, '#78974f');
    g.add(put(leaf, 0, 0, 0, 0, a, -0.35));
  }
  return g;
}

export function waterBottle() {
  const g = G();
  add(g,
    rings([[0,0,0], [0.025,0.22,0.22], [0.1,0.245,0.245],
      [0.72,0.245,0.245], [0.85,0.15,0.15], [0.92,0.14,0.14], [0.92,0,0]], '#82aaa6', 12),
    put(cyl(0.16, 0.16, 0.13, '#476d70', 12), 0, 0.945, 0),
    put(torus(0.115, 0.025, '#476d70', 6, 12), 0, 1.085, 0),
  );
  return g;
}

export function ballpointPen() {
  const g = G();
  add(g,
    put(cyl(0.055, 0.055, 0.87, '#698b9c', 10), 0, 0.185, 0),
    put(cyl(0.061, 0.055, 0.32, '#3e5d70', 10), 0, -0.35, 0),
    put(cyl(0.054, 0.012, 0.16, '#c5c9c8', 10), 0, -0.59, 0),
    put(ball(0.015, '#39474f', 0), 0, -0.68, 0),
    put(cyl(0.058, 0.058, 0.045, '#d1d3c9', 10), 0, 0.62, 0),
    put(cyl(0.033, 0.033, 0.09, '#3e5d70', 8), 0, 0.685, 0),
    put(box(0.035, 0.3, 0.025, '#d1d3c9'), 0, 0.43, 0.078),
    put(box(0.035, 0.035, 0.065, '#d1d3c9'), 0, 0.575, 0.055),
  );
  for (const y of [-0.43, -0.36, -0.29]) {
    g.add(put(cyl(0.062, 0.062, 0.014, '#587789', 10), 0, y, 0));
  }
  return g;
}

export function rabbit() {
  const g = G(), fur = '#e8e1d2', pink = '#ce9e97';
  add(g,
    put(ball(0.34, fur), -0.1, 0.36, 0, 0, 0, -0.18, 1.1, 1.12, 0.85),
    put(ball(0.235, fur), 0.19, 0.68, 0, 0, 0, 0, 1, 0.96, 0.9),
    put(ball(0.12, '#f4efe3'), -0.44, 0.4, 0),
    put(ball(0.026, pink, 0), 0.423, 0.645, 0, 0, 0, 0, 0.65, 0.7, 1),
  );
  for (const s of [-1, 1]) {
    const ear = G();
    add(ear,
      extrude([[-0.065,0], [0.065,0], [0.08,0.26], [0.045,0.44],
        [0,0.49], [-0.045,0.44], [-0.08,0.26]], 0.075, fur, 0.008),
      put(extrude([[-0.033,0.06], [0.033,0.06], [0.04,0.27], [0,0.43],
        [-0.04,0.27]], 0.006, pink), 0, 0, 0.049),
    );
    g.add(put(ear, 0.13, 0.81, s * 0.12, s * 0.16, PI / 2, 0));
    add(g,
      put(ball(0.17, fur), -0.2, 0.19, s * 0.22, 0, 0, 0, 1.2, 1, 0.8),
      put(ball(0.105, '#f4efe3'), 0.01, 0.075, s * 0.22, 0, 0, 0, 1.65, 0.65, 0.85),
      rod([0.19,0.4,s * 0.12], [0.27,0.085,s * 0.13], 0.055, fur, 0.045),
      put(ball(0.07, '#f4efe3'), 0.29, 0.055, s * 0.13, 0, 0, 0, 1.3, 0.7, 1),
      put(ball(0.026, '#343338'), 0.335, 0.72, s * 0.14),
      put(ball(0.008, '#ffffff', 0), 0.35, 0.729, s * 0.149),
      put(ball(0.065, '#f4efe3'), 0.37, 0.615, s * 0.055, 0, 0, 0, 0.8, 0.7, 1),
    );
  }
  return g;
}
