import { G, box, ball, cyl, rings, put, add } from './kit.js';
import { knifeShape } from './daily.js';

const ADULT = {
  leg: 0.36, tw: 0.46, th: 0.57, td: 0.29, head: 0.235, arm: 0.26,
  colors: { skin: '#e7bb97', shirt: '#537b89', pants: '#3c4859', hair: '#493a32', shoe: '#f1e9d9' },
};

const KID = {
  leg: 0.25, tw: 0.4, th: 0.43, td: 0.27, head: 0.26, arm: 0.21,
  colors: { skin: '#e7bb97', shirt: '#d7aa4f', pants: '#68857b', hair: '#654a36', shoe: '#f1e9d9' },
};

const POSES = {
  stand: {},
  walk: { lHip: -0.5, rHip: 0.4, lKnee: 0.3, rKnee: 0.55, lSh: 0.45, rSh: -0.5, lEl: -0.3, rEl: -0.4 },
  run: { lHip: -0.95, rHip: 0.6, lKnee: 0.9, rKnee: 1.3, lSh: 0.9, rSh: -0.9, lEl: -1.3, rEl: -1.3, lean: 0.25 },
  sit: { lHip: -1.5, rHip: -1.5, lKnee: 1.5, rKnee: 1.5, lSh: -0.3, rSh: -0.3, lEl: -0.5, rEl: -0.5 },
  hold: { rSh: -1.25, rEl: -0.35, lSh: -1.25, lEl: -0.35, out: -0.12 },
  swing: { rSh: -2.5, rEl: -0.5, lSh: 0.3, lHip: -0.35, rHip: 0.3, rKnee: 0.25, lean: 0.12 },
};

function human(o, poseId) {
  const pose = POSES[poseId] || POSES.stand;
  const c = o.colors;
  const root = G();
  const hipY = o.leg * 2 + 0.07;

  const body = G();
  body.position.y = hipY;
  body.rotation.x = pose.lean || 0;
  root.add(body);

  add(body,
    rings([[0, 0, 0], [0, o.tw * 0.44, o.td * 0.46], [o.th * 0.18, o.tw * 0.46, o.td * 0.5], [o.th * 0.8, o.tw * 0.5, o.td * 0.5], [o.th, o.tw * 0.33, o.td * 0.36], [o.th, 0, 0]], c.shirt, 8),
    put(cyl(0.07, 0.075, 0.13, c.skin, 8), 0, o.th + 0.035, 0),
    put(ball(o.head, c.skin, 1), 0, o.th + o.head * 1.02, 0, 0, 0, 0, 0.93, 1.05, 0.9),
    put(rings([[0, 0, 0], [0, o.head * 0.94, o.head * 0.87], [o.head * 0.48, o.head * 0.88, o.head * 0.82], [o.head * 0.8, o.head * 0.5, o.head * 0.5], [o.head * 0.94, 0, 0]], c.hair, 10), 0, o.th + o.head * 1.32, -0.018),
    put(ball(o.head * 0.6, c.hair), -o.head * 0.25, o.th + o.head * 1.45, o.head * 0.48, 0, 0, 0.15, 1, 0.42, 0.7),
    put(ball(0.018, '#343338'), o.head * 0.34, o.th + o.head * 1.05, o.head * 0.815, 0, 0, 0, 1, 1.15, 0.55),
    put(ball(0.018, '#343338'), -o.head * 0.34, o.th + o.head * 1.05, o.head * 0.815, 0, 0, 0, 1, 1.15, 0.55),
    put(ball(0.034, c.skin, 0), 0, o.th + o.head * 0.9, o.head * 0.89, 0, 0, 0, 0.75, 0.9, 1),
    put(box(0.08, 0.095, 0.016, c.shirt), -o.tw * 0.23, o.th * 0.64, o.td * 0.49),
  );

  [-1, 1].forEach((side) => {
    const k = side < 0 ? 'l' : 'r';
    body.add(put(ball(0.046, c.skin), side * o.head * 0.9, o.th + o.head * 1.02, 0, 0, 0, 0, 0.65, 1, 0.8));

    const hip = G();
    hip.position.set(side * o.tw * 0.27, hipY, 0);
    hip.rotation.x = pose[k + 'Hip'] || 0;
    root.add(hip);
    hip.add(put(cyl(0.102, 0.086, o.leg, c.pants, 8), 0, -o.leg / 2, 0));
    const knee = G();
    knee.position.y = -o.leg;
    knee.rotation.x = pose[k + 'Knee'] || 0;
    hip.add(knee);
    add(knee,
      ball(0.084, c.pants),
      put(cyl(0.085, 0.07, o.leg, c.pants, 8), 0, -o.leg / 2, 0),
      put(box(0.17, 0.1, 0.28, c.shoe, 0.03), 0, -o.leg - 0.02, 0.055),
      put(box(0.174, 0.026, 0.284, '#c6baaa'), 0, -o.leg - 0.061, 0.055),
    );

    const sh = G();
    sh.position.set(side * (o.tw / 2 + 0.06), o.th - 0.07, 0);
    sh.rotation.set(pose[k + 'Sh'] || 0, 0, side * (pose.out ?? 0.1));
    body.add(sh);
    add(sh,
      ball(0.085, c.shirt),
      put(cyl(0.083, 0.068, o.arm, c.shirt, 8), 0, -o.arm / 2, 0),
    );
    const el = G();
    el.position.y = -o.arm;
    el.rotation.x = pose[k + 'El'] || 0;
    sh.add(el);
    add(el,
      ball(0.062, c.skin),
      put(cyl(0.06, 0.046, o.arm, c.skin, 8), 0, -o.arm / 2, 0),
      put(ball(0.065, c.skin, 1), 0, -o.arm - 0.025, 0, 0, 0, 0, 0.8, 1.1, 0.8),
    );
    if (poseId === 'swing' && k === 'r') {
      el.add(put(knifeShape(), 0, -o.arm - 0.05, 0, Math.PI + 0.7, 0, 0, 0.75));
    }
  });

  return root;
}

export const person = (pose = 'stand') => human(ADULT, pose);
export const kid = (pose = 'stand') => human(KID, pose);
