import * as THREE from 'three';

/**
 * 課文裡的棉花糖機：底座（裡面是馬達）、中央的加熱頭（課文的「神祕的黑洞」）、
 * 鋁片圍成的集糖槽（「圓形劇場」）、透明防風玻璃。
 * 每個部位用自己的材質，才能單獨亮起來。
 * update() 收到的進度都是 0→1：pour 倒糖、heat 加熱、spin 旋轉、collect 收集、lift 拿起來、bite 咬一口。
 */

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, metalness: 0, ...extra });
const lathe = (pts, m, seg = 32) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m);

export const HOLE_Y = 1.045; // 加熱頭頂面的高度
const SUGAR_N = 28;
const THREAD_N = 40;
const GLOW = new THREE.Color('#ffc93c');
const HEAT = new THREE.Color('#ff7a2a');
const BLACK = new THREE.Color('#000000');

/** 銅勺：勺面朝上，握柄往 +x */
export function makeSpoon(spoonMat = flat('#b98a5a', { side: THREE.DoubleSide }), sugarMat = flat('#ffffff')) {
  const spoon = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 6, 0, TAU, Math.PI / 2, Math.PI / 2), spoonMat);
  cup.scale.y = 0.6;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.8, 6), spoonMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.x = 0.55;
  const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), sugarMat);
  mound.scale.set(1, 0.42, 1);
  mound.position.y = -0.01;
  spoon.add(cup, handle, mound);
  return { spoon, mound };
}

/** 起伏：幾組不同頻率的波疊起來，給棉花糖表面一團一團的蓬鬆感 */
const bumps = (x, y, z) =>
  Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.9 - x * 1.3) * 0.55
  + Math.sin(y * 5.3 + z * 4.1 + x * 0.7) * 0.3
  + Math.sin(x * 9.1 - z * 7.7 + y * 3.3) * 0.15;

/**
 * 棉花糖：一整團粉紅色、平滑的蓬鬆雲朵，外面一層半透明的絨毛，再繞幾圈糖絲。
 * 木棒尖端在 y=0，埋在雲朵中間。
 */
function makeCandy() {
  const candy = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.42, 76, 54); // 面夠細，小口的齒痕才清楚
  const pos = geo.attributes.position;
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    // 上半部稍微寬一點，像剛從鍋裡捲起來的一大朵
    const r = 0.42 * (1 + 0.11 * bumps(d.x * 1.4, d.y * 1.4, d.z * 1.4) + 0.04 * bumps(d.z * 4, d.x * 4, d.y * 4)) * (1 + d.y * 0.06);
    pos.setXYZ(i, d.x * r, d.y * r * 1.12, d.z * r);
  }
  geo.computeVertexNormals();
  const whole = pos.array.slice();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f4c8d6', roughness: 1, metalness: 0 });
  const body = new THREE.Mesh(geo, bodyMat);
  const fuzz = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: '#fbe4ec', roughness: 1, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false,
  }));
  fuzz.scale.setScalar(1.07);
  const wisps = new THREE.Group();
  const wispMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 });
  for (let k = 0; k < 5; k++) {
    const pts = [];
    const rad = 0.44 + (k % 3) * 0.03;
    for (let j = 0; j <= 48; j++) {
      const a = (j / 48) * TAU;
      const wob = 1 + Math.sin(a * 5 + k) * 0.04;
      pts.push(new THREE.Vector3(Math.cos(a) * rad * wob, Math.sin(a * 3 + k) * 0.03, Math.sin(a) * rad * wob));
    }
    const loop = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wispMat);
    loop.rotation.set(k * 0.7, k * 1.3, k * 0.45);
    wisps.add(loop);
  }
  const fluff = new THREE.Group();
  fluff.position.y = 0.1; // 木棒尖端埋在雲朵中間
  fluff.add(body, fuzz, wisps);
  candy.add(fluff);

  /**
   * 咬一口：右上側挖掉三個上下並排的小球，輪廓上看得到一排齒痕。
   * 棉花糖拿起來時整支翻過來，所以這裡的方向是翻過來之前的（y、z 相反）。
   */
  const BITE_DIR = new THREE.Vector3(0.82, -0.3, -0.48).normalize();
  const DEFAULT_AT = BITE_DIR.clone().multiplyScalar(0.5);
  /** 以 at（雲朵表面外一點點）為中心，上下排三顆小球 */
  function makeCuts(at) {
    const dir = at.clone().normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(dir);
    if (side.length() < 0.2) side.set(1, 0, 0).cross(dir);
    side.normalize();
    const along = dir.clone().cross(side).normalize();
    return [-1, 0, 1].map((s) => ({
      c: at.clone().addScaledVector(along, s * 0.115),
      r: s ? 0.135 : 0.165,
    }));
  }
  let cuts = makeCuts(DEFAULT_AT);
  /** 下一口咬在哪裡：at 是雲朵自己座標裡的位置，不給就用預設的右上側 */
  const aimBite = (at) => { cuts = makeCuts(at || DEFAULT_AT); };
  let bitten = false;
  function setBitten(on) {
    if (on === bitten) return;
    bitten = on;
    const a = pos.array;
    a.set(whole);
    if (on) {
      const p = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        p.fromArray(a, i * 3);
        for (const { c, r } of cuts) {
          const d = p.distanceTo(c);
          if (d < r) p.sub(c).multiplyScalar(r / Math.max(d, 1e-4)).add(c);
        }
        p.toArray(a, i * 3);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    // 繞在外面的糖絲會橫過缺口，咬過就收起來
    wisps.visible = !on;
  }

  return { candy, body, bodyMat, setBitten, aimBite };
}

export function createMachine() {
  const group = new THREE.Group();

  const m = {
    base: flat('#bdb6aa'),
    panel: flat('#8f887d'),
    head: flat('#5d5853'),
    hole: flat('#151515'),
    bowl: flat('#c9cfd4', { side: THREE.DoubleSide }),
    shield: flat('#cfe6ee', { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }),
    sugar: flat('#ffffff'),
    liquid: flat('#f1dfa4', { transparent: true, opacity: 0.85 }),
    haze: flat('#ffffff', { transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    thread: new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }),
    stick: flat('#c9ac7e'),
    spoon: flat('#b98a5a', { side: THREE.DoubleSide }),
  };

  /* ---------- 底座與馬達 ---------- */
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.62, 20), m.base);
  base.position.y = 0.31;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.06), m.panel);
  panel.position.set(0, 0.3, 0.98);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), flat('#151515'));
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0.1, 0.3, 1.02);
  group.add(base, panel, knob);

  /* ---------- 集糖槽：鋁片圍成一圈 ---------- */
  const bowl = lathe([[0.3, 0.645], [1.28, 0.645], [1.33, 0.7], [1.38, 1.3], [1.44, 1.34]], m.bowl, 36);
  group.add(bowl);

  /* ---------- 加熱頭：會轉 ---------- */
  const spinner = new THREE.Group();
  spinner.position.y = 0.62;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.24, 10), m.head);
  column.position.y = 0.12;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.2, 14), m.head);
  head.position.y = 0.32;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 18), m.head);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.42;
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 18), m.hole);
  hole.position.y = 0.415;
  // 側面的小孔：轉起來看得出在轉
  for (let i = 0; i < 6; i++) {
    const dot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), m.hole);
    const a = (i / 6) * TAU;
    dot.position.set(Math.cos(a) * 0.315, 0.32, Math.sin(a) * 0.315);
    dot.rotation.y = -a + Math.PI / 2;
    spinner.add(dot);
  }
  spinner.add(column, head, rim, hole);
  group.add(spinner);

  /* ---------- 防風玻璃 ---------- */
  const shield = lathe([[1.46, 1.34], [1.53, 2.02]], m.shield, 36);
  shield.renderOrder = 2;
  group.add(shield);

  /* ---------- 糖：砂糖粒、糖液、糖絲、集糖槽裡的一圈糖絲 ---------- */
  const sugar = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.034, 0), m.sugar, SUGAR_N);
  sugar.frustumCulled = false;
  const grains = Array.from({ length: SUGAR_N }, (_, i) => {
    const a = i * 2.39996;
    const r = 0.04 + 0.15 * Math.sqrt((i + 0.5) / SUGAR_N);
    return {
      delay: 0.3 + (i / SUGAR_N) * 0.28,
      from: new THREE.Vector3(0.22 + Math.sin(i * 7.1) * 0.05, 1.42, Math.cos(i * 5.3) * 0.05),
      to: new THREE.Vector3(Math.cos(a) * r, HOLE_Y + 0.02 + (i % 3) * 0.012, Math.sin(a) * r),
      spin: i * 1.3,
    };
  });
  group.add(sugar);

  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 18), m.liquid);
  liquid.position.y = HOLE_Y + 0.01;
  liquid.visible = false;
  group.add(liquid);

  const threads = new THREE.Group();
  const threadLines = Array.from({ length: THREAD_N }, (_, i) => {
    const pts = [];
    const a0 = (i / THREAD_N) * TAU;
    const y0 = HOLE_Y - 0.06 + (i % 5) * 0.03;
    const steps = 24;
    for (let k = 0; k <= steps; k++) {
      const s = k / steps;
      const r = 0.34 + s * 0.98;
      // 甩出去的糖絲往後拖成螺旋，高度上下飄
      const a = a0 - s * 1.5;
      const y = y0 + Math.sin(s * 5 + i) * 0.05 + s * 0.04;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m.thread);
    line.userData = { at: (i * 0.618) % 1 * 0.7, n: steps + 1 };
    threads.add(line);
    return line;
  });
  threads.visible = false;
  group.add(threads);

  const haze = lathe([[0.62, 0.7], [1.12, 0.72], [1.33, 0.86], [1.34, 1.18], [1.12, 1.22], [0.85, 1.05], [0.62, 0.7]], m.haze, 36);
  haze.renderOrder = 1;
  group.add(haze);

  /* ---------- 木棒與棉花糖 ---------- */
  // 木棒尖端在 y=0，往上是手拿的地方；拿起來時整支翻過來，棉花糖朝上
  const stick = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 1.5, 6), m.stick);
  rod.position.y = 0.75;
  const { candy, body: candyBody, bodyMat: candyMat, setBitten, aimBite } = makeCandy();
  stick.add(rod, candy);
  let chomp = 1; // 咬下去那一下的縮放，0→1
  let facing = 0; // 剛咬下去：停一下的剩餘秒數
  let aimed = false;  // 這一口咬在學生點的地方
  let toFront = false; // 沒指定位置的一口，要把缺口轉到正面
  stick.visible = false;
  group.add(stick);

  /* ---------- 銅勺：倒糖時用，拖動的那支在 lesson.js ---------- */
  const { spoon, mound } = makeSpoon(m.spoon, m.sugar);
  spoon.visible = false;
  group.add(spoon);

  /* ---------- 亮起來的部位 ---------- */
  const PARTS = {
    spinner: [m.head, m.hole],
    bowl: [m.bowl],
    shield: [m.shield],
    stick: [m.stick],
    candy: [candyMat],
    all: [m.base, m.panel, m.head, m.bowl, m.shield],
  };
  const lit = [m.base, m.panel, m.head, m.hole, m.bowl, m.shield, m.stick, candyMat];
  let highlight = null;

  let speed = 0;
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _e = new THREE.Euler();

  function update(dt, t, st) {
    const { pour = 0, heat = 0, spin = 0, collect = 0, lift = 0, bite = 0, active = null, stickAngle = null, stickReady = false, candyHeld = false } = st;

    /* 部位亮起來：目標部位一明一暗；加熱時加熱頭泛紅 */
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    const on = new Set(highlight ? PARTS[highlight] : []);
    lit.forEach((mat) => {
      if (on.has(mat)) { mat.emissive.copy(GLOW); mat.emissiveIntensity = 0.2 + 0.35 * pulse; }
      else { mat.emissive.copy(BLACK); mat.emissiveIntensity = 0; }
    });
    const glow = active === 'heat' ? 0.35 + 0.25 * pulse : heat > 0 && spin === 0 ? 0.18 * heat : 0;
    if (glow && !on.has(m.head)) { m.head.emissive.copy(HEAT); m.head.emissiveIntensity = glow; }

    /* 加熱頭轉速：按住旋轉或收集時轉快，放開後慢下來；糖絲還在飛時保持慢轉 */
    const want = active === 'spin' || active === 'collect' ? 16 : spin > 0 && lift < 1 ? 2.5 : 0;
    speed = lerp(speed, want, Math.min(dt * 3, 1));
    spinner.rotation.y += speed * dt;

    /* 銅勺：移進來、傾倒、移出去 */
    spoon.visible = pour > 0 && pour < 1;
    if (spoon.visible) {
      const inP = ease(clamp01(pour / 0.2));
      const outP = ease(clamp01((pour - 0.78) / 0.22));
      const tip = clamp01((pour - 0.2) / 0.2) * (1 - outP);
      spoon.position.set(0.22 + outP * 0.9, lerp(1.9, 1.48, inP) + outP * 1.2, 0);
      spoon.rotation.set(tip * 1.5, 0, 0);
      mound.scale.setScalar(1 - clamp01((pour - 0.3) / 0.3));
      mound.scale.y *= 0.42;
    }

    /* 砂糖粒：從勺子落進加熱頭，加熱後縮小融化 */
    const melt = clamp01(heat);
    for (let i = 0; i < SUGAR_N; i++) {
      const g = grains[i];
      const f = clamp01((pour - g.delay) / 0.16);
      let sc = f > 0 ? 1 - melt : 0;
      if (spin > 0) sc = 0;
      if (f < 1) {
        _p.lerpVectors(g.from, g.to, f);
        _p.y += Math.sin(f * Math.PI) * 0.06;
      } else {
        _p.copy(g.to);
        _p.y -= melt * 0.015;
      }
      // 砂糖粒跟著加熱頭一起轉
      if (f >= 1) _p.applyAxisAngle(THREE.Object3D.DEFAULT_UP, spinner.rotation.y);
      _q.setFromEuler(_e.set(g.spin, g.spin * 0.7, 0));
      _s.setScalar(sc);
      _m.compose(_p, _q, _s);
      sugar.setMatrixAt(i, _m);
    }
    sugar.instanceMatrix.needsUpdate = true;

    /* 糖液：融化時出現，被甩成糖絲後變少 */
    liquid.visible = heat > 0 && spin < 1;
    if (liquid.visible) {
      const k = Math.max(0.05, melt * (1 - spin * 0.85));
      liquid.scale.set(k, 1, k);
    }

    /* 糖絲：轉起來一根一根甩出去，收集時被捲走 */
    threads.visible = spin > 0 && collect < 1;
    if (threads.visible) {
      threads.rotation.y += speed * dt * 0.55;
      threadLines.forEach((line) => {
        const { at, n } = line.userData;
        const k = clamp01((spin - at) / 0.3);
        line.visible = k > 0;
        line.geometry.setDrawRange(0, Math.max(2, Math.round(n * k)));
      });
      m.thread.opacity = 0.9 * (1 - collect);
    }
    m.haze.opacity = 0.62 * clamp01(spin * 1.2) * (1 - collect);
    haze.visible = m.haze.opacity > 0.01;

    /* 木棒：沿著槽邊繞三圈，棉花糖越捲越大；收好後翻過來拿到機器上方 */
    stick.visible = collect > 0 || active === 'collect' || stickReady;
    if (stick.visible) {
      const L = ease(clamp01(lift));
      const a = stickAngle ?? collect * TAU * 3 + 0.6;
      const r = 0.82 * (1 - L);
      stick.position.set(Math.cos(a) * r, lerp(0.95, 2.55, L), Math.sin(a) * r);
      stick.rotation.set(L * Math.PI, 0, (1 - L) * 0.22 * Math.cos(a));
      stick.rotation.x += (1 - L) * 0.22 * -Math.sin(a);
      /* 咬一口：缺口轉到正面，咬下去時整朵縮一下再彈回來 */
      const bit = bite >= 1;
      if (bit && candy.userData.bitten !== true) { chomp = 0; facing = aimed ? 1.2 : 1.6; toFront = !aimed; }
      candy.userData.bitten = bit;
      setBitten(bit);
      chomp = Math.min(1, chomp + dt / 0.35);
      const squash = 1 - 0.1 * Math.sin(chomp * Math.PI);
      candy.scale.setScalar((0.18 + 0.82 * Math.pow(clamp01(collect), 0.7)) * (1 + 0.2 * L) * squash);
      candy.visible = collect > 0;
      // 手按著時由學生轉，放開後繼續自己慢慢轉；剛咬下去先把缺口帶到正面停一下，再接著轉
      if (candyHeld) facing = 0;
      else if (facing > 0) {
        facing -= dt;
        if (toFront) candy.rotation.y = lerp(candy.rotation.y, Math.round(candy.rotation.y / TAU) * TAU, Math.min(dt * 5, 1));
      } else if (L >= 1) candy.rotation.y += dt * 0.4;
    }
  }

  const _c = new THREE.Vector3();
  return {
    group,
    update,
    /** 棉花糖中心在世界座標的位置（點棉花糖用） */
    candyWorld() {
      group.updateMatrixWorld(true);
      return candy.children[0].getWorldPosition(_c);
    },
    /**
     * 咬在點到的地方：射線打到雲朵就咬那一點，擦邊沒打到就咬最靠近的那一側。
     * 不給射線（鍵盤操作）就咬預設位置，再轉到正面。
     */
    biteAt(raycaster) {
      aimed = !!raycaster;
      if (!raycaster) { aimBite(null); return; }
      group.updateMatrixWorld(true);
      const hit = raycaster.intersectObject(candyBody, false)[0];
      let at;
      if (hit) {
        at = candyBody.worldToLocal(hit.point.clone());
        at.addScaledVector(at.clone().normalize(), 0.06);
      } else {
        const near = raycaster.ray.closestPointToPoint(candyBody.getWorldPosition(_c), new THREE.Vector3());
        at = candyBody.worldToLocal(near).normalize().multiplyScalar(0.5);
      }
      aimBite(at);
    },
    /** 拖曳轉動棉花糖：d 是弧度，正值讓正面往右轉（木棒拿起來時是翻過來的，所以取負） */
    turnCandy(d) {
      candy.rotation.y -= d;
    },
    setHighlight(key) { highlight = key && PARTS[key] ? key : null; },
    get highlight() { return highlight; },
  };
}
