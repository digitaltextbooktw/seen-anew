import * as THREE from 'three';
import { mat, G, ball, cone, extrude, tube, rod, put, add } from './kit.js';

const PI = Math.PI;
const INK = '#343338';
const CREAM = '#f4e5cc';
const FUR = '#cd8b52';
const STRIPE = '#a4663d';

// Animals face +x. Details are repeated on both sides for the observation view.
function catHead() {
  const h = G();
  add(h, put(ball(0.24, FUR), 0, 0, 0, 0, 0, 0, 0.95, 0.94, 1.06));
  [-1, 1].forEach(s => {
    // The triangular ear faces +x, like the face, instead of facing sideways.
    const ear = G();
    add(ear,
      extrude([[-0.105, 0], [0.105, 0], [-s * 0.035, 0.205]], 0.065, FUR, 0.005),
      put(extrude([[-0.065, 0.025], [0.065, 0.025], [-s * 0.025, 0.163]], 0.006, '#d89988'), 0, 0, 0.04),
    );
    h.add(put(ear, -0.01, 0.145, s * 0.15, 0, PI / 2, 0));
    add(h,
      put(ball(0.075, CREAM), 0.175, -0.06, s * 0.06, 0, 0, 0, 0.8, 0.65, 1),
      put(ball(0.026, INK), 0.164, 0.045, s * 0.164, 0, 0, 0, 0.85, 1.2, 0.65),
      put(ball(0.008, '#fff8eb', 0), 0.18, 0.055, s * 0.171),
      put(ball(0.06, STRIPE, 0), -0.055, 0.01, s * 0.226, 0, 0, -0.3, 0.42, 1, 0.12),
    );
  });
  add(h,
    put(ball(0.027, '#bc7b74', 0), 0.237, -0.025, 0, 0, 0, 0, 0.6, 0.65, 1),
    put(ball(0.07, STRIPE, 0), 0.035, 0.214, 0, 0, 0, 0, 1.1, 0.16, 0.6),
  );
  return h;
}

function paw(g, x, y, z, color = CREAM) {
  g.add(put(ball(0.085, color), x, y, z, 0, 0, 0, 1.25, 0.65, 0.9));
}

export function cat(pose = 'walk') {
  const g = G();
  if (pose === 'loaf') {
    add(g,
      put(ball(0.42, FUR), -0.04, 0.29, 0, 0, 0, 0, 1.25, 0.68, 0.8),
      put(catHead(), 0.34, 0.48, 0),
      tube([[-0.43, 0.24, -0.12], [-0.47, 0.13, 0.24], [-0.1, 0.1, 0.32], [0.18, 0.12, 0.24]], 0.055, STRIPE),
    );
    [-1, 1].forEach(s => paw(g, 0.32, 0.09, s * 0.13));
  } else if (pose === 'sit') {
    add(g,
      put(ball(0.29, FUR), -0.12, 0.28, 0, 0, 0, 0, 1, 0.85, 1),
      put(ball(0.25, FUR), 0.025, 0.53, 0, 0, 0, -0.2, 0.84, 1.45, 0.84),
      put(ball(0.17, CREAM), 0.19, 0.53, 0, 0, 0, -0.15, 0.38, 1.35, 0.85),
      put(catHead(), 0.13, 0.92, 0),
      tube([[-0.29, 0.27, 0], [-0.46, 0.11, 0.15], [-0.32, 0.08, 0.35], [0.08, 0.08, 0.36]], 0.055, FUR),
    );
    [-1, 1].forEach(s => {
      g.add(rod([0.15, 0.53, s * 0.12], [0.22, 0.1, s * 0.12], 0.065, FUR, 0.048));
      paw(g, 0.25, 0.07, s * 0.12);
      paw(g, -0.06, 0.07, s * 0.22, FUR);
    });
  } else {
    add(g,
      put(ball(0.33, FUR), -0.03, 0.49, 0, 0, 0, 0, 1.5, 0.76, 0.74),
      put(ball(0.2, FUR), 0.31, 0.6, 0, 0, 0, -0.25, 0.82, 1.2, 0.85),
      put(catHead(), 0.43, 0.8, 0),
      tube([[-0.42, 0.56, 0], [-0.62, 0.75, 0.02], [-0.64, 1.01, 0.04], [-0.52, 1.09, 0.05]], 0.052, FUR),
    );
    [[0.28, 0.15, 0.13], [0.28, -0.15, -0.08], [-0.3, 0.15, -0.12], [-0.3, -0.15, 0.13]].forEach(([x, z, step]) => {
      g.add(rod([x, 0.46, z], [x + step, 0.1, z], 0.073, FUR, 0.045));
      paw(g, x + step + 0.02, 0.065, z);
    });
  }
  return g;
}

const SHIBA = '#c98546';
const SHIBA_WHITE = '#f5e8d1';

function dogHead() {
  const h = G();
  add(h,
    put(ball(0.265, SHIBA), 0, 0, 0, 0, 0, 0, 0.96, 0.95, 1.06),
    put(ball(0.17, SHIBA_WHITE), 0.12, -0.105, 0, 0, 0, 0, 1, 0.7, 1.2),
    put(ball(0.125, SHIBA_WHITE), 0.225, -0.065, 0, 0, 0, 0, 1.05, 0.66, 0.95),
    put(ball(0.046, INK), 0.337, -0.025, 0, 0, 0, 0, 0.65, 0.7, 1),
  );
  for (const side of [-1, 1]) {
    const ear = G();
    add(ear,
      extrude([[-0.09,0], [0.09,0], [-side*0.02,0.19]], 0.085, SHIBA, 0.009),
      put(extrude([[-0.052,0.035], [0.052,0.035], [-side*0.015,0.145]],
        0.008, '#a97055'), 0, 0, 0.054),
    );
    h.add(put(ear, -0.015, 0.17, side*0.165, 0, PI/2, 0.12));
    add(h,
      // Pale cheek fur meets the muzzle below the red forehead.
      put(ball(0.12, SHIBA_WHITE), 0.105, -0.085, side*0.15, 0, 0, 0.15, 1, 0.65, 0.9),
      put(ball(0.027, INK), 0.188, 0.055, side*0.166, 0, 0, -side*0.12, 0.75, 0.7, 1),
      put(ball(0.007, '#fff8eb', 0), 0.203, 0.063, side*0.178),
      put(ball(0.038, '#e9b77a', 0), 0.158, 0.111, side*0.172, 0, 0, 0, 1, 0.4, 0.65),
      tube([[0.318,-0.075,side*0.035], [0.279,-0.106,side*0.08],
        [0.224,-0.095,side*0.112]], 0.007, '#665044'),
    );
  }
  return h;
}

function shibaTail(sit) {
  const g = G();
  // Sitting tail curls beside the haunch; walking tail rolls over the rump.
  const points = sit
    ? [[-0.31,0.33,0],[-0.49,0.32,0.06],[-0.55,0.29,0.24],
      [-0.43,0.27,0.41],[-0.24,0.29,0.39],[-0.19,0.33,0.24],[-0.3,0.36,0.2]]
    : [[-0.43,0.69,0],[-0.54,0.84,0],[-0.49,1.04,0],
      [-0.26,1.08,0],[-0.14,0.93,0],[-0.23,0.82,0],[-0.35,0.88,0]];
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const steps = 48, sides = 8, split = 36;
  const frames = curve.computeFrenetFrames(steps, false);
  const vertices = [], brown = [], white = [];
  // Both colors use exactly the same boundary ring, with no overlapping skin.
  // Taper the final rings to a closed tip instead of leaving an open tube.
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, center = curve.getPointAt(t);
    const radius = (sit ? 0.088 : 0.085) * (t < 0.72 ? 1 : Math.sqrt((1-t)/0.28));
    for (let j = 0; j < sides; j++) {
      const a = j / sides * PI * 2;
      const v = center.clone()
        .addScaledVector(frames.normals[i], Math.cos(a)*radius)
        .addScaledVector(frames.binormals[i], Math.sin(a)*radius);
      vertices.push(v.x,v.y,v.z);
    }
  }
  for (let i = 0; i < steps; i++) {
    const indices = i < split ? brown : white;
    for (let j = 0; j < sides; j++) {
      const a = i*sides+j, b = i*sides+(j+1)%sides;
      const c = a+sides, d = b+sides;
      indices.push(a,b,c,b,d,c);
    }
  }
  // Close the root, which sits inside the body.
  for (let j = 1; j < sides-1; j++) brown.push(0,j+1,j);
  for (const [indices,color] of [[brown,SHIBA],[white,SHIBA_WHITE]]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    g.add(new THREE.Mesh(geometry,mat(color)));
  }
  return g;
}

export function dog(pose = 'walk') {
  const g = G();
  const sit = pose === 'sit';
  add(g,
    put(ball(0.36, SHIBA), sit ? -0.08 : -0.04, sit ? 0.44 : 0.57, 0,
      0, 0, sit ? -0.55 : 0, sit ? 0.95 : 1.35, sit ? 1.4 : 0.91, 0.85),
    put(ball(0.25, SHIBA), sit ? 0.13 : 0.3, sit ? 0.73 : 0.75, 0,
      0, 0, -0.2, 0.92, 1.1, 0.94),
    put(ball(0.23, SHIBA_WHITE), sit ? 0.205 : 0.36, sit ? 0.59 : 0.64, 0,
      0, 0, -0.25, 0.57, 1.24, 0.9),
    put(ball(0.25, SHIBA_WHITE), -0.025, sit ? 0.33 : 0.4, 0,
      0, 0, 0, sit ? 0.75 : 1.35, 0.45, 0.87),
    put(dogHead(), sit ? 0.24 : 0.43, sit ? 1.02 : 0.95, 0),
    shibaTail(sit),
  );
  for (const side of [-1, 1]) {
    const z = side*0.19;
    const frontX = sit ? 0.28 : 0.31+side*0.07;
    add(g,
      rod([sit ? 0.16 : 0.28,0.59,z], [frontX,0.16,z], 0.087, SHIBA, 0.061),
      rod([frontX-0.008,0.23,z], [frontX,0.1,z], 0.065, SHIBA_WHITE, 0.06),
    );
    paw(g, frontX+0.025, 0.075, z, SHIBA_WHITE);
    if (sit) {
      g.add(put(ball(0.22, SHIBA), -0.21,0.24,z,0,0,0,1.05,1,0.83));
    } else {
      add(g,
        put(ball(0.16, SHIBA),-0.32,0.48,z,0,0,0,0.9,1.18,0.75),
        rod([-0.32,0.48,z],[-0.32-side*0.07,0.12,z],0.085,SHIBA,0.057),
      );
    }
    paw(g, sit ? -0.16 : -0.29-side*0.07, 0.075, z, SHIBA_WHITE);
  }
  return g;
}

export function fish() {
  const g = G();
  add(g,
    put(ball(0.4, '#dd8a47'), 0, 0.36, 0, 0, 0, 0, 1.3, 0.73, 0.48),
    put(extrude([[0.04, 0], [-0.35, 0.27], [-0.27, 0], [-0.35, -0.27]], 0.065, '#d46b41', 0.015), -0.44, 0.36, 0),
    put(extrude([[-0.25, 0], [0.2, 0], [0.04, 0.21], [-0.13, 0.16]], 0.035, '#eaa75c'), -0.04, 0.59, 0),
    put(extrude([[-0.17, 0], [0.1, 0], [-0.06, -0.14]], 0.03, '#d46b41'), -0.06, 0.13, 0),
  );
  [-1, 1].forEach(s => add(g,
    put(ball(0.055, CREAM), 0.31, 0.43, s * 0.144, 0, 0, 0, 1, 1, 0.4),
    put(ball(0.029, INK), 0.327, 0.433, s * 0.165, 0, 0, 0, 1, 1, 0.4),
    put(extrude([[0.08, 0.03], [-0.13, 0.06], [-0.18, -0.1], [-0.03, -0.05]], 0.025, '#f1ba75'), -0.05, 0.33, s * 0.17, 0, s * 0.3, 0),
  ));
  return g;
}

export function bird() {
  const g = G();
  const grey = '#a5adb5', slate = '#687681', dark = '#424d59', feet = '#b77575';
  add(g,
    put(ball(0.32, grey), -0.07, 0.43, 0, 0, 0, 0.22, 1.24, 1, 0.87),
    put(ball(0.235, '#929daa'), 0.16, 0.48, 0, 0, 0, -0.25, 0.85, 1.25, 0.94),
    put(ball(0.175, slate), 0.2, 0.72, 0, 0, 0, -0.12, 0.85, 1.5, 0.87),
    put(ball(0.165, slate), 0.245, 0.91, 0, 0, 0, 0, 1.07, 0.94, 0.95),
    // Short dark bill with the pale cere typical of pigeons.
    put(cone(0.038, 0.13, dark, 6), 0.438, 0.884, 0, 0, 0, -PI/2-0.12),
    put(ball(0.047, '#dddcd1'), 0.387, 0.909, 0, 0, 0, 0, 0.8, 0.55, 0.78),
    // A broad, flat tail with a dark terminal band.
    put(extrude([[-0.23,-0.1],[-0.64,-0.17],[-0.7,-0.13],[-0.7,0.13],
      [-0.64,0.17],[-0.23,0.1]],0.045,slate,0.008),0,0.3,0,-PI/2,0,-0.12),
    put(extrude([[-0.61,-0.165],[-0.69,-0.14],[-0.69,0.14],[-0.61,0.165]],
      0.049,dark,0.004),0,0.3,0,-PI/2,0,-0.12),
  );
  for (const side of [-1,1]) {
    const wing = [[-0.46,0.29],[-0.35,0.5],[-0.14,0.59],[0.04,0.56],
      [0.1,0.44],[-0.04,0.3],[-0.29,0.245]];
    add(g,
      put(ball(0.105,'#567e76'),0.235,0.725,side*0.112,0,0,-0.12,0.8,1.15,0.4),
      put(ball(0.085,'#807087'),0.231,0.625,side*0.127,0,0,-0.2,0.8,0.65,0.35),
      put(ball(0.034,'#ce9561'),0.31,0.932,side*0.132,0,0,0,1,1,0.38),
      put(ball(0.018,INK),0.318,0.934,side*0.143,0,0,0,1,1,0.4),
      put(ball(0.005,CREAM,0),0.325,0.94,side*0.15),
      put(extrude(wing,0.052,'#b4bcc2',0.02),0,0,side*0.235),
      // Two charcoal wing bars on each side, embedded in the wing surface.
      put(extrude([[-0.3,0.502],[-0.254,0.525],[-0.165,0.3],[-0.212,0.275]],
        0.009,dark,0.003),0,0,side*0.285),
      put(extrude([[-0.405,0.38],[-0.374,0.431],[-0.29,0.27],[-0.339,0.275]],
        0.009,dark,0.003),0,0,side*0.285),
      rod([0.015,0.23,side*0.105],[0.045,0.065,side*0.105],0.022,feet,0.018),
    );
    for (const spread of [-1,0,1]) {
      g.add(rod([0.045,0.06,side*0.105],
        [0.18-Math.abs(spread)*0.025,0.022,side*0.105+spread*0.045],0.013,feet,0.009));
    }
    g.add(rod([0.045,0.055,side*0.105],[-0.045,0.022,side*0.12],0.012,feet,0.008));
  }
  return g;
}
