import { G, box, cyl, ball, lathe, rod, put, add } from './kit.js';

const WOOD = '#bf9165';
const END = '#946d4c';

export function chair() {
  const g = G();
  add(g,
    put(box(0.82, 0.12, 0.8, WOOD, 0.035), 0, 0.8, 0),
    put(box(0.76, 0.28, 0.1, WOOD, 0.03), 0, 1.38, -0.38, -0.1),
    put(box(0.65, 0.07, 0.08, END), 0, 0.7, 0.29),
  );
  [-1, 1].forEach(x => [-1, 1].forEach(z => {
    g.add(rod([x * 0.38, 0.04, z * 0.38], [x * 0.31, 0.76, z * 0.3], 0.038, END, 0.052));
    if (z < 0) g.add(rod([x * 0.31, 0.76, -0.3], [x * 0.31, 1.5, -0.39], 0.043, END, 0.038));
  }));
  return g;
}

export function table() {
  const g = G();
  add(g,
    put(box(1.8, 0.12, 1.0, WOOD, 0.04), 0, 1.0, 0),
    put(box(1.48, 0.16, 0.7, END), 0, 0.88, 0),
  );
  [-1, 1].forEach(x => [-1, 1].forEach(z => {
    g.add(rod([x * 0.78, 0.035, z * 0.4], [x * 0.68, 0.91, z * 0.31], 0.045, END, 0.065));
  }));
  return g;
}

export function lamp() {
  const g = G();
  add(g,
    put(cyl(0.28, 0.32, 0.08, '#536d68', 12), 0, 0.04, 0),
    put(cyl(0.05, 0.055, 0.95, '#b6955d', 8), 0, 0.55, 0),
    lathe([[0.41,0.99],[0.19,1.42],[0.17,1.42],[0.38,0.99],[0.41,0.99]], '#dcb865', 12),
    put(ball(0.11, '#fff0c3', 1), 0, 1.08, 0),
    put(cyl(0.043, 0.043, 0.08, '#b6955d', 8), 0, 1.46, 0),
  );
  return g;
}

export function sofa() {
  const g = G();
  const base = '#698a87';
  const light = '#90aaa3';
  add(g,
    put(box(1.9, 0.28, 0.85, base, 0.06), 0, 0.31, 0),
    put(box(1.85, 0.65, 0.25, base, 0.07), 0, 0.73, -0.32, -0.08),
    put(box(0.25, 0.51, 0.89, base, 0.07), -0.93, 0.51, 0),
    put(box(0.25, 0.51, 0.89, base, 0.07), 0.93, 0.51, 0),
  );
  [-1, 1].forEach(s => add(g,
    put(box(0.77, 0.2, 0.64, light, 0.055), s * 0.4, 0.52, 0.1),
    put(box(0.77, 0.43, 0.19, light, 0.065), s * 0.4, 0.81, -0.17, -0.12),
  ));
  add(g, put(box(0.32, 0.32, 0.14, '#d6af72', 0.055), -0.55, 0.78, 0.025, -0.12, 0.12, -0.2));
  [-1, 1].forEach(x => [-1, 1].forEach(z => {
    g.add(rod([x * 0.84, 0.025, z * 0.33], [x * 0.8, 0.23, z * 0.3], 0.045, END, 0.055));
  }));
  return g;
}
