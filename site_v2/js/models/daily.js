import { G, box, cyl, cone, ball, torus, extrude, lathe, rings, put, add } from './kit.js';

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
    put(box(0.24, 0.16, 0.008, '#ede0c6'), -0.24, 0.44, 0.405),
    put(box(0.13, 0.015, 0.01, '#ac9371'), -0.26, 0.47, 0.411),
    put(box(0.09, 0.015, 0.01, '#ac9371'), -0.28, 0.42, 0.411),
  );
  return g;
}

export function cup() {
  const g = G();
  // 咖啡液面：放進杯子的東西會穿過它，落在杯底
  const coffee = put(cyl(0.263, 0.263, 0.012, '#76513c', 12), 0, 0.53, 0);
  coffee.userData.liquid = true;
  add(g,
    lathe([[0,0.015],[0.23,0.015],[0.27,0.07],[0.3,0.54],[0.3,0.6],[0.265,0.6],[0.265,0.54],[0.23,0.09],[0,0.09]], '#e8dfcb', 12),
    coffee,
    put(torus(0.165, 0.047, '#e8dfcb', 6, 12, PI * 1.25), 0.305, 0.32, 0, 0, 0, -PI * 0.625),
    put(cyl(0.25, 0.23, 0.035, '#bba98d', 12), 0, 0.025, 0),
  );
  return g;
}

export function toothbrush() {
  const t = G();
  add(t,
    // 各塊的面互相錯開或只在內部相接，避免同一平面疊兩個顏色
    put(box(0.1, 1.3, 0.07, '#3db6c9'), 0, 0, 0),
    put(box(0.14, 0.36, 0.05, '#3db6c9'), 0, 0.8, 0),
    put(box(0.11, 0.09, 0.1, '#ffffff'), 0, 0.71, 0.07),
    put(box(0.11, 0.09, 0.1, '#3db6c9'), 0, 0.8, 0.07),
    put(box(0.11, 0.09, 0.1, '#ffffff'), 0, 0.89, 0.07),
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
    add(g, put(cyl(0.03, 0.03, 0.004, '#c2a239', 6), x, 0.14 + z * 0.3, 0.276, PI / 2, 0, 0, 1, 1, 0.7));
    add(g, put(cyl(0.024, 0.024, 0.004, '#c2a239', 6), x * 0.8, 0.14 + z * 0.3, -0.276, PI / 2, 0, 0));
  });
  return g;
}

let bowlSteel = null;

export function bowl() {
  const g = G();
  // Continuous outer wall, rolled band, inner wall and floor keep the bowl hollow.
  const steel = lathe([
    [0, 0.035], [0.23, 0.035], [0.25, 0], [0.28, 0],
    [0.29, 0.055], [0.36, 0.095], [0.43, 0.17], [0.48, 0.27],
    [0.506, 0.39], [0.512, 0.425],
    [0.54, 0.435], [0.545, 0.46], [0.545, 0.56], [0.535, 0.58],
    [0.513, 0.58], [0.505, 0.56], [0.503, 0.44],
    [0.48, 0.29], [0.425, 0.19], [0.35, 0.125], [0.24, 0.09], [0, 0.09],
  ], '#c4cbd0', 20);
  // Separate cached finish so other assets' shared materials stay unchanged.
  if (!bowlSteel) {
    bowlSteel = steel.material.clone();
    bowlSteel.metalness = 0.38;
    bowlSteel.roughness = 0.34;
  }
  steel.material = bowlSteel;

  add(g,
    steel,
    put(torus(0.524, 0.012, '#e1e5e7', 4, 20), 0, 0.577, 0, PI / 2),
  );
  return g;
}

export function crown() {
  const g = G();
  const gold = '#f2c230';
  add(g,
    put(lathe([[0.5, 0], [0.5, 0.34], [0.44, 0.34], [0.44, 0]], gold, 12), 0, 0, 0),
    put(torus(0.5, 0.04, '#d9a514', 6, 12), 0, 0.04, 0, PI / 2, 0, 0),
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    const x = Math.cos(a) * 0.47;
    const z = Math.sin(a) * 0.47;
    add(g,
      put(cone(0.15, 0.38, gold, 4), x, 0.52, z, 0, PI / 2 - a, 0, 1, 1, 0.4),
      put(ball(0.06, i % 2 ? '#e2483d' : '#3d6fd1', 1), x, 0.74, z),
    );
    const b = a + PI / 6;
    add(g, put(ball(0.055, i % 2 ? '#3d6fd1' : '#e2483d', 1), Math.cos(b) * 0.5, 0.19, Math.sin(b) * 0.5));
  }
  return g;
}

export function phone() {
  const p = G();
  add(p,
    put(box(0.5, 1.0, 0.06, '#2b2b2b'), 0, 0.5, 0),
    put(box(0.44, 0.92, 0.012, '#8fc7e8'), 0, 0.5, 0.03),
    put(box(0.12, 0.025, 0.012, '#2b2b2b'), 0, 0.925, 0.036),
    put(cyl(0.035, 0.035, 0.02, '#555555', 8), 0.15, 0.86, -0.034, PI / 2, 0, 0),
  );
  const apps = ['#e2483d', '#f2c230', '#4c9a55', '#ffffff', '#f29bb4', '#3d6fd1', '#ffffff', '#f2b632', '#4c9a55'];
  apps.forEach((c, i) => {
    add(p, put(box(0.09, 0.09, 0.008, c), -0.13 + (i % 3) * 0.13, 0.74 - Math.floor(i / 3) * 0.14, 0.04));
  });
  const g = G();
  p.rotation.x = -0.14;
  g.add(p);
  return g;
}

export function laptop() {
  const g = G();
  const shell = '#c9ced6';
  add(g,
    put(box(1.0, 0.05, 0.7, shell), 0, 0.025, 0),
    put(box(0.84, 0.012, 0.34, '#555555'), 0, 0.052, -0.08),
    put(box(0.26, 0.012, 0.15, '#aab2bd'), 0, 0.052, 0.22),
  );
  const lid = G();
  add(lid,
    put(box(1.0, 0.66, 0.04, shell), 0, 0.33, 0),
    put(box(0.9, 0.56, 0.012, '#8fc7e8'), 0, 0.33, 0.02),
    put(box(0.5, 0.05, 0.008, '#ffffff'), -0.14, 0.48, 0.027),
    put(box(0.7, 0.03, 0.008, '#ffffff'), -0.04, 0.38, 0.027),
    put(box(0.6, 0.03, 0.008, '#ffffff'), -0.09, 0.31, 0.027),
  );
  put(lid, 0, 0.05, -0.35, -0.28, 0, 0);
  g.add(lid);
  return g;
}

/** 握柄中心在原點，刀刃朝 +y */
export function knifeShape() {
  const g = G();
  // 台式菜刀：刀背接續木柄，寬方刀面向右展開。
  add(g,
    rings([[-0.22, 0, 0], [-0.22, 0.065, 0.05], [-0.18, 0.075, 0.055],
      [0.12, 0.065, 0.05], [0.2, 0.055, 0.045], [0.2, 0, 0]], '#69452e', 10),
    put(cyl(0.06, 0.065, 0.065, '#9da4aa', 10), 0, 0.19, 0),
    extrude([[-0.055, 0.21], [0.065, 0.21], [0.09, 0.27],
      [0.43, 0.27], [0.45, 0.3], [0.45, 1.01], [0.43, 1.035],
      [-0.055, 1.035]], 0.035, '#bcc5ca', 0.006),
  );
  // 兩側的磨刃亮面，讓寬刀面在旋轉後仍有清楚的刃口。
  for (const side of [-1, 1]) {
    add(g, put(extrude([[0.385, 0.27], [0.43, 0.27], [0.45, 0.3],
      [0.45, 1.01], [0.43, 1.035], [0.385, 1.035]], 0.002, '#e6ebed'),
    0, 0, side * 0.024));
  }
  return g;
}

export function knife() {
  const g = G();
  const k = knifeShape();
  k.rotation.z = -0.5;
  g.add(k);
  return g;
}
