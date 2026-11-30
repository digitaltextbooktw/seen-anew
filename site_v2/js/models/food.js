import { G, box, cyl, ball, torus, cap, extrude, rings, rod, tube, put, add } from './kit.js';

const PI = Math.PI;

export function broccoli() {
  const g = G();
  const stem = '#a6bb77';
  add(g, rings([[0, 0, 0], [0, 0.2, 0.17], [0.12, 0.19, 0.16], [0.62, 0.12, 0.12], [0.79, 0.08, 0.08], [0.79, 0, 0]], stem, 8));
  const crowns = [[0, 1.15, 0, 0.35], [-0.33, 0.94, 0.03, 0.31], [0.32, 1, -0.05, 0.32], [0.02, 0.95, 0.3, 0.3], [-0.06, 0.97, -0.3, 0.29]];
  const greens = ['#477b46', '#54894a', '#61974e', '#3e703e'];
  crowns.forEach(([x, y, z, r], k) => {
    g.add(rod([0, 0.48, 0], [x, y - 0.1, z], 0.09, stem, 0.065));
    g.add(put(ball(r, greens[k % 4]), x, y, z, 0, k * 0.8, 0, 1, 0.82, 1));
    for (let i = 0; i < 7; i++) {
      const a = i * PI * 2 / 7 + k;
      g.add(put(ball(r * 0.44, greens[(i + k) % 4], 0), x + Math.cos(a) * r * 0.7, y + r * (0.35 + (i % 2) * 0.12), z + Math.sin(a) * r * 0.7));
    }
    g.add(put(ball(r * 0.5, greens[(k + 2) % 4], 0), x, y + r * 0.7, z));
  });
  return g;
}

export function toast() {
  const g = G();
  const outline = [[-0.4, 0], [0.4, 0], [0.43, 0.06], [0.43, 0.57], [0.52, 0.7], [0.5, 0.85], [0.39, 0.95], [0.2, 1], [0, 0.96], [-0.2, 1], [-0.39, 0.95], [-0.5, 0.85], [-0.52, 0.7], [-0.43, 0.57], [-0.43, 0.06]];
  add(g,
    extrude(outline, 0.21, '#b77d45', 0.025),
    put(extrude(outline.map(([x,y]) => [x * 0.85, y * 0.85 + 0.065]), 0.012, '#efdbb0', 0.018), 0, 0, 0.119),
    put(extrude(outline.map(([x,y]) => [x * 0.85, y * 0.85 + 0.065]), 0.012, '#efdbb0', 0.018), 0, 0, -0.119),
  );
  [-1, 1].forEach(side => [[-0.22,0.3,0.023],[0.17,0.58,0.018],[-0.11,0.75,0.026],[0.26,0.24,0.02],[0.02,0.43,0.015]].forEach(([x,y,r]) => {
    g.add(put(ball(r, '#d9bd8f', 0), x, y, side * 0.146, 0, 0, 0, 1, 0.7, 0.15));
  }));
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
  // 圓角三角形：三個角各走一段圓弧，連成一條輪廓
  const R = 0.34;
  const r = 0.2;
  const pts = [];
  for (let i = 0; i < 3; i++) {
    const a = PI / 2 + (i * PI * 2) / 3;
    for (let j = 0; j <= 6; j++) {
      const t = a - PI / 3 + (j / 6) * ((PI * 2) / 3);
      pts.push([Math.cos(a) * R + Math.cos(t) * r, Math.sin(a) * R + Math.sin(t) * r]);
    }
  }
  const bottom = R / 2 + r;
  add(g,
    put(extrude(pts, 0.26, '#fbfbf7', 0.06), 0, bottom, 0),
    put(box(0.36, 0.3, 0.42, '#2c3a2e'), 0, 0.14, 0),
  );
  return g;
}

export function cottonCandy() {
  const g = G();
  add(g,
    put(cyl(0.025, 0.035, 0.85, '#c9ac7e', 6), 0, 0.425, 0),
    put(ball(0.43, '#dfa5ba', 1), 0, 1.12, 0, 0, 0, -0.12, 0.9, 1.35, 0.86),
    put(ball(0.3, '#e8b4c6', 1), -0.18, 1.14, 0.07, 0, 0.3, -0.22, 0.85, 1.12, 0.9),
    put(ball(0.26, '#e8b4c6', 1), 0.15, 1.4, -0.02, 0, 0.2, 0.1, 0.9, 1.15, 0.88),
    put(ball(0.27, '#d99cb3', 1), 0.14, 0.94, -0.05),
    put(ball(0.22, '#e5adc1', 1), -0.03, 0.79, 0, 0, 0, 0, 0.9, 1, 0.85),
  );
  return g;
}

export function bokChoy() {
  const g = G();
  const stalk = '#e0eac5';
  // Each petiole grows from the same compact base; leaves wrap around the heart.
  add(g, put(ball(0.13, stalk, 1), 0, 0.105, 0, 0, 0, 0, 1, 0.8, 1));
  const leaves = [
    [0.15, 1, 0.38, '#477b3f'], [1.48, 0.92, 0.43, '#548947'],
    [2.72, 1.02, 0.35, '#42763b'], [4.02, 0.94, 0.42, '#508542'],
    [5.24, 0.88, 0.46, '#5d9149'],
    [0.85, 0.91, 0.12, '#709f51'], [3.65, 0.98, 0.09, '#659649'],
  ];
  leaves.forEach(([angle, scale, lean, green]) => {
    const s = G();
    const stem = rings([[0,0,0], [0.03,0.085,0.057], [0.14,0.105,0.06],
      [0.32,0.077,0.042], [0.49,0.045,0.025], [0.61,0.02,0.014], [0.64,0,0]], stalk, 8);
    const leaf = rings([[0.43,0,0], [0.51,0.09,0.018], [0.64,0.185,0.027],
      [0.81,0.25,0.033], [0.96,0.235,0.03], [1.08,0.17,0.022],
      [1.16,0.085,0.013], [1.19,0,0]], green, 12);
    // Bend the entire blade and petiole together, with a shallow cupped leaf surface.
    const bend = y => lean * y * y;
    for (const part of [stem, leaf]) {
      const p = part.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        p.setZ(i, p.getZ(i) + bend(y) + (part === leaf ? x * x * 0.8 : 0));
      }
      p.needsUpdate = true;
      part.geometry.computeVertexNormals();
    }
    add(s, stem, leaf);
    const veinPoint = (x, y) => [x, y, bend(y) + x * x * 0.8 + 0.034];
    add(s, tube([veinPoint(0,0.45), veinPoint(0,0.66), veinPoint(0,0.87), veinPoint(0,1.1)], 0.009, '#a6bf78'));
    for (const y of [0.65, 0.8]) {
      for (const side of [-1, 1]) {
        add(s, rod(veinPoint(0,y), veinPoint(side * 0.17,y + 0.105), 0.004, '#87ab60', 0.002));
      }
    }
    put(s, Math.sin(angle) * 0.025, 0.035, Math.cos(angle) * 0.025, 0, angle, 0, scale);
    g.add(s);
  });
  return g;
}

export function donut() {
  const g = G();
  add(g,
    put(torus(0.4, 0.2, '#c68e52', 8, 18), 0, 0.2, 0, PI / 2, 0, 0),
    put(torus(0.4, 0.17, '#d992a3', 8, 18), 0, 0.27, 0, PI / 2, 0, 0),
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
    rings([[0.04,0,0], [0.015,0.18,0.17], [0.12,0.34,0.33], [0.38,0.47,0.45], [0.65,0.46,0.44], [0.81,0.32,0.31], [0.85,0.15,0.14], [0.78,0,0]], '#bc5444', 12),
    rod([0,0.78,0], [0.055,1.02,0.02], 0.028, '#745039', 0.02),
    put(extrude([[0,0], [0.12,0.09], [0.32,0.04], [0.17,-0.05]], 0.012, '#6e914d', 0.008), 0.04, 0.97, 0.015, -0.4, 0.1, 0.22),
  );
  return g;
}

export function banana() {
  const g = G();
  const outline = [[-0.62,0.51], [-0.45,0.28], [-0.17,0.14], [0.15,0.16], [0.43,0.31], [0.6,0.59], [0.53,0.64], [0.3,0.47], [0.06,0.39], [-0.18,0.39], [-0.41,0.46], [-0.57,0.6]];
  add(g,
    extrude(outline, 0.18, '#e3bb54', 0.045),
    put(extrude([[-0.53,0.48],[-0.27,0.29],[0.03,0.26],[0.3,0.34],[0.49,0.52],[0.28,0.38],[0.02,0.31],[-0.25,0.34]], 0.008, '#efd077'), 0, 0, 0.137),
    rod([0.54,0.6,0], [0.58,0.77,0], 0.065, '#8d8642', 0.045),
    put(ball(0.054, '#69503a', 0), -0.62, 0.56, 0, 0, 0, -0.5, 0.65, 1, 1),
  );
  return g;
}
