import { G, box, cyl, torus, extrude, rod, put, add } from './kit.js';

const PI = Math.PI;
const TYRE = '#343a3e';
const STEEL = '#aab6bc';
const GLASS = '#7eacbc';
const FRAME = '#3e555f';
const CREAM = '#ece6d4';

// All vehicles face +x. Axles run along z, with details on both visible sides.
function wheel(radius, width) {
  const g = G();
  const tread = radius * 0.24;
  add(g,
    put(torus(radius - tread, tread, TYRE, 6, 16), 0, 0, 0, 0, 0, 0, 1, 1, width / (tread * 2)),
    put(cyl(radius * 0.58, radius * 0.58, width * 0.86, STEEL, 12), 0, 0, 0, PI / 2),
  );
  [-1, 1].forEach(side => {
    g.add(put(cyl(radius * 0.22, radius * 0.22, 0.012, FRAME, 8), 0, 0, side * width * 0.46, PI / 2));
  });
  return g;
}

// Wheel openings are cut into the silhouette instead of painting circles on the body.
function arch(cx, cy, radius) {
  return Array.from({ length: 9 }, (_, i) => {
    const a = i / 8 * PI;
    return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius];
  });
}

export function car() {
  const g = G();
  const paint = '#bb6b55';
  const outline = [
    [-1.13, 0.23], [-1.13, 0.51], [-0.94, 0.64], [0.89, 0.64],
    [1.13, 0.51], [1.17, 0.32], [1.1, 0.23],
    ...arch(0.72, 0.23, 0.265), ...arch(-0.72, 0.23, 0.265),
  ];
  add(g,
    extrude(outline, 0.79, paint, 0.012),
    extrude([[-0.69,0.63], [-0.43,1.02], [0.37,1.02], [0.73,0.63]], 0.72, paint, 0.012),
    put(box(0.82, 0.045, 0.73, '#ce8268'), -0.03, 1.025, 0),
    put(box(0.018, 0.43, 0.61, GLASS), 0.557, 0.833, 0, 0, 0, 0.746),
    put(box(0.018, 0.36, 0.61, GLASS), -0.571, 0.827, 0, 0, 0, -0.588),
    put(box(0.04, 0.1, 0.75, STEEL), 1.152, 0.3, 0),
    put(box(0.04, 0.1, 0.75, STEEL), -1.144, 0.3, 0),
    put(box(0.017, 0.12, 0.32, FRAME), 1.16, 0.43, 0),
  );
  [-1, 1].forEach(side => {
    add(g,
      put(wheel(0.24, 0.13), -0.72, 0.24, side * 0.395),
      put(wheel(0.24, 0.13), 0.72, 0.24, side * 0.395),
      put(extrude([[-0.61,0.68],[-0.4,0.968],[-0.1,0.968],[-0.1,0.68]], 0.012, GLASS), 0, 0, side * 0.369),
      put(extrude([[-0.04,0.68],[-0.04,0.968],[0.335,0.968],[0.6,0.68]], 0.012, GLASS), 0, 0, side * 0.369),
      put(box(0.018, 0.12, 0.16, '#f2e9c2'), 1.135, 0.49, side * 0.28),
      put(box(0.018, 0.12, 0.14, '#953f3a'), -1.142, 0.47, side * 0.29),
      put(box(0.12, 0.025, 0.02, STEEL), 0.04, 0.59, side * 0.404),
      put(box(0.11, 0.025, 0.02, STEEL), -0.49, 0.59, side * 0.404),
      put(box(0.13, 0.075, 0.12, paint), 0.48, 0.71, side * 0.43),
    );
  });
  return g;
}

export function bus() {
  const g = G();
  const green = '#598d80';
  const body = [
    [-1.6,0.27], [-1.6,0.81], [1.6,0.81], [1.6,0.27],
    ...arch(1.02,0.27,0.31), ...arch(-1.02,0.27,0.31),
  ];
  add(g,
    extrude(body, 1.0, green, 0.012),
    put(box(3.2, 0.68, 1.0, CREAM, 0.045), 0, 1.15, 0),
    put(box(3.19, 0.09, 1.04, CREAM, 0.025), 0, 1.49, 0),
    put(box(0.018, 0.43, 0.84, GLASS), 1.607, 1.13, 0),
    put(box(0.018, 0.1, 0.61, FRAME), 1.607, 1.423, 0),
    put(box(0.023, 0.026, 0.28, '#e5ce8b'), 1.619, 1.423, 0),
    put(box(0.018, 0.38, 0.8, GLASS), -1.607, 1.17, 0),
    put(box(0.045, 0.09, 0.96, STEEL), 1.62, 0.36, 0),
    put(box(0.045, 0.09, 0.96, STEEL), -1.62, 0.36, 0),
    put(box(0.025, 0.11, 0.38, FRAME), 1.615, 0.61, 0),
    put(box(0.65, 0.065, 0.55, '#d3d4c8'), -0.35, 1.566, 0),
  );
  [-1, 1].forEach(side => {
    add(g,
      put(wheel(0.28, 0.16), -1.02, 0.28, side * 0.495),
      put(wheel(0.28, 0.16), 1.02, 0.28, side * 0.495),
      put(box(3.05, 0.045, 0.016, '#d7b568'), 0, 0.79, side * 0.508),
      put(box(0.024, 0.12, 0.18, '#f2e9c2'), 1.615, 0.7, side * 0.34),
      put(box(0.024, 0.16, 0.12, '#a84d42'), -1.615, 0.65, side * 0.36),
      rod([1.45,1.26,side * 0.48], [1.68,1.26,side * 0.62], 0.018, FRAME),
      put(box(0.08, 0.16, 0.045, FRAME), 1.68, 1.2, side * 0.62),
    );
    [-1.23, -0.7, -0.17, 0.36].forEach(x => {
      g.add(put(box(0.45, 0.43, 0.016, GLASS), x, 1.15, side * 0.506));
    });
    if (side < 0) {
      g.add(put(box(0.58, 0.43, 0.016, GLASS), 1.05, 1.15, side * 0.506));
    }
  });
  add(g,
    put(box(0.49, 0.94, 0.018, FRAME), 1.1, 0.85, 0.516),
    put(box(0.205, 0.81, 0.012, GLASS), 0.982, 0.88, 0.533),
    put(box(0.205, 0.81, 0.012, GLASS), 1.218, 0.88, 0.533),
    put(box(0.51, 0.035, 0.04, STEEL), 1.1, 0.385, 0.534),
  );
  return g;
}

export function motorcycle() {
  const g = G();
  const paint = '#6892a0';
  add(g,
    put(wheel(0.24, 0.16), -0.56, 0.24, 0),
    put(wheel(0.24, 0.16), 0.57, 0.24, 0),
    extrude([[-0.78,0.38],[-0.72,0.59],[-0.55,0.69],[-0.18,0.66],[-0.02,0.44],[-0.23,0.35]], 0.41, paint, 0.025),
    put(box(0.62, 0.095, 0.44, TYRE, 0.03), -0.4, 0.72, 0),
    put(box(0.48, 0.065, 0.38, FRAME), 0.03, 0.34, 0),
    extrude([[0.2,0.34],[0.2,0.51],[0.29,0.91],[0.4,0.96],[0.49,0.85],[0.44,0.5],[0.4,0.34]], 0.37, paint, 0.018),
    put(box(0.23, 0.17, 0.43, paint, 0.035), 0.42, 1.04, 0),
    put(cyl(0.083, 0.083, 0.03, '#f2e9c2', 12), 0.551, 1.055, 0, 0, 0, -PI / 2),
    rod([0.4,0.93,0], [0.57,0.24,0], 0.035, STEEL),
    put(torus(0.29, 0.035, paint, 4, 12, PI), 0.57, 0.24, 0, 0, 0, 0, 1, 1, 2.8),
    rod([-0.52,0.34,0], [-0.08,0.41,0], 0.045, FRAME),
    rod([-0.72,0.28,0.22], [-0.29,0.28,0.22], 0.045, STEEL),
    put(box(0.025, 0.085, 0.2, '#a84d42'), -0.782, 0.52, 0),
    put(box(0.025, 0.1, 0.16, CREAM), -0.78, 0.39, 0),
    rod([-0.15,0.36,0], [-0.24,0.025,0.24], 0.022, FRAME),
  );
  [-1, 1].forEach(side => add(g,
    rod([0.39,1.04,0], [0.34,1.04,side * 0.32], 0.023, STEEL),
    rod([0.34,1.04,side * 0.23], [0.34,1.04,side * 0.36], 0.032, TYRE),
    rod([0.43,1.1,side * 0.18], [0.4,1.29,side * 0.31], 0.014, STEEL),
    put(box(0.045, 0.09, 0.14, FRAME, 0.018), 0.4, 1.31, side * 0.32, 0, side * 0.2),
    put(box(0.012, 0.062, 0.11, '#b9d0d4'), 0.374, 1.31, side * 0.32, 0, side * 0.2),
  ));
  return g;
}
