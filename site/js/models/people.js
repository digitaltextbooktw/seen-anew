import { G, box, ball, put, add } from './kit.js';
import { knifeShape } from './daily.js';

const ADULT = {
  leg: 0.42, tw: 0.44, th: 0.62, td: 0.24, head: 0.2, arm: 0.3,
  colors: { skin: '#f0c9a4', shirt: '#3d6fd1', pants: '#3a3f4a', hair: '#2f2a26', shoe: '#f6f6f1' },
};

const KID = {
  leg: 0.3, tw: 0.4, th: 0.48, td: 0.24, head: 0.24, arm: 0.24,
  colors: { skin: '#f0c9a4', shirt: '#f2b632', pants: '#e2483d', hair: '#4a3324', shoe: '#f6f6f1' },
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
    put(box(o.tw, o.th, o.td, c.shirt), 0, o.th / 2, 0),
    put(ball(o.head, c.skin, 2), 0, o.th + o.head * 1.05, 0),
    put(ball(o.head * 1.06, c.hair, 2), 0, o.th + o.head * 1.28, -o.head * 0.2, 0, 0, 0, 1, 0.8, 1),
    put(ball(0.028, '#2a2a2a'), o.head * 0.36, o.th + o.head * 1.0, o.head * 0.93),
    put(ball(0.028, '#2a2a2a'), -o.head * 0.36, o.th + o.head * 1.0, o.head * 0.93),
  );

  [-1, 1].forEach((side) => {
    const k = side < 0 ? 'l' : 'r';

    const hip = G();
    hip.position.set(side * o.tw * 0.27, hipY, 0);
    hip.rotation.x = pose[k + 'Hip'] || 0;
    root.add(hip);
    hip.add(put(box(0.15, o.leg, 0.15, c.pants), 0, -o.leg / 2, 0));
    const knee = G();
    knee.position.y = -o.leg;
    knee.rotation.x = pose[k + 'Knee'] || 0;
    hip.add(knee);
    add(knee,
      put(box(0.14, o.leg, 0.14, c.pants), 0, -o.leg / 2, 0),
      put(box(0.15, 0.07, 0.27, c.shoe), 0, -o.leg - 0.035, 0.05),
    );

    const sh = G();
    sh.position.set(side * (o.tw / 2 + 0.06), o.th - 0.07, 0);
    sh.rotation.set(pose[k + 'Sh'] || 0, 0, side * (pose.out ?? 0.1));
    body.add(sh);
    sh.add(put(box(0.11, o.arm, 0.11, c.shirt), 0, -o.arm / 2, 0));
    const el = G();
    el.position.y = -o.arm;
    el.rotation.x = pose[k + 'El'] || 0;
    sh.add(el);
    add(el,
      put(box(0.1, o.arm, 0.1, c.skin), 0, -o.arm / 2, 0),
      put(ball(0.07, c.skin, 1), 0, -o.arm - 0.04, 0),
    );
    if (poseId === 'swing' && k === 'r') {
      el.add(put(knifeShape(), 0, -o.arm - 0.05, 0, Math.PI + 0.7, 0, 0, 0.75));
    }
  });

  return root;
}

export const person = (pose = 'stand') => human(ADULT, pose);
export const kid = (pose = 'stand') => human(KID, pose);
