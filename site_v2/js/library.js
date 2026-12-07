import * as THREE from 'three';
import { ASSETS, buildAsset } from './models/index.js';
import { ringPose } from './observe.js';

const ITEM = 1.55;      // 素材顯示大小（世界單位）
const SPACING = 3.3;    // 同一航道的間距
const SPEEDS = [18, 24, 30, 21]; // px / 秒
const TILT = 0.32;

const shadowGeo = new THREE.CircleGeometry(1, 28);
const SHADOW = new THREE.Color('#ededed');
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);

export function createLibrary(stage, { label, onPick }) {
  const root = new THREE.Group();
  root.visible = false;
  stage.scene.add(root);

  const items = ASSETS.map((asset, i) => {
    const holder = new THREE.Group();
    const tilt = new THREE.Group();
    const spin = new THREE.Group();
    const model = buildAsset(asset.id);
    model.position.y = -model.userData.h / 2;
    spin.add(model);
    spin.rotation.y = i * 0.9;
    tilt.rotation.x = TILT;
    tilt.add(spin);
    // 每個素材各用一份材質：點選後只讓飛出去的那個影子淡掉
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: SHADOW }));
    shadow.position.set(0, -0.78, -2);
    holder.add(tilt, shadow);
    root.add(holder);
    return { asset, holder, tilt, spin, shadow, lane: 0, idx: 0, k: 0, kTarget: 0, hover: 0, phase: i * 1.7, x: 0, y: 0, shown: false };
  });

  let lanes = [];
  let filter = null;
  let pendingLayout = 0;
  let mult = 1;
  let hovered = null;
  let picking = null;
  let drag = null;
  let velocity = 0;
  let pointerIn = false;

  function laneCount() {
    return stage.W / stage.H < 0.7 ? 4 : 3;
  }

  function layout() {
    const n = laneCount();
    const visible = items.filter((it) => !filter || it.asset.cat === filter);
    const top = stage.viewH / 2 - 2.6;
    const bottom = -stage.viewH / 2 + 1.9;
    lanes = Array.from({ length: n }, (_, i) => ({
      y: n === 1 ? 0 : lerp(top, bottom, i / (n - 1)),
      count: 0,
      scroll: lanes[i] ? lanes[i].scroll : i * 1.4,
      speed: SPEEDS[i % SPEEDS.length],
    }));
    items.forEach((it) => { it.shown = false; it.kTarget = 0; });
    visible.forEach((it, i) => {
      const l = i % n;
      it.lane = l;
      it.idx = lanes[l].count++;
      it.shown = true;
      it.kTarget = 1;
    });
  }

  function laneLength(lane) {
    return Math.max(lane.count * SPACING, stage.viewW + SPACING);
  }

  function setFilter(cat) {
    filter = cat;
    items.forEach((it) => { it.kTarget = 0; });
    pendingLayout = 0.22;
  }

  function itemAt(ev) {
    const wx = (ev.clientX / stage.W - 0.5) * stage.viewW;
    const wy = (0.5 - ev.clientY / stage.H) * stage.viewH;
    let best = null;
    let bestD = 1.0;
    for (const it of items) {
      if (!it.shown || it.k < 0.5) continue;
      const d = Math.hypot(it.x - wx, it.y - wy);
      if (d < bestD) { bestD = d; best = it; }
    }
    return best;
  }

  function onDown(ev) {
    if (picking) return;
    drag = { x: ev.clientX, startX: ev.clientX, startY: ev.clientY, moved: false, t: performance.now() };
    velocity = 0;
    stage.canvas.setPointerCapture(ev.pointerId);
  }

  function onMove(ev) {
    pointerIn = true;
    if (picking) return;
    if (drag) {
      const dx = ev.clientX - drag.x;
      drag.x = ev.clientX;
      if (Math.abs(ev.clientX - drag.startX) > 6) drag.moved = true;
      const du = (dx / stage.H) * stage.viewH;
      lanes.forEach((l) => { l.scroll += du; });
      const now = performance.now();
      velocity = du / Math.max((now - drag.t) / 1000, 0.008);
      drag.t = now;
      return;
    }
    if (ev.pointerType === 'mouse') {
      hovered = itemAt(ev);
      stage.canvas.style.cursor = hovered ? 'pointer' : 'grab';
    }
  }

  function onUp(ev) {
    if (!drag) return;
    const wasDrag = drag.moved;
    drag = null;
    if (wasDrag) return;
    velocity = 0;
    const it = itemAt(ev);
    if (it) pick(it);
  }

  function onLeave() {
    pointerIn = false;
    if (!drag) hovered = null;
  }

  function onWheel(ev) {
    if (picking) return;
    const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
    const du = (-d / stage.H) * stage.viewH * 0.6;
    lanes.forEach((l) => { l.scroll += du; });
  }

  function pick(it) {
    hovered = null;
    label.classList.remove('on');
    const to = ringPose(stage);
    picking = {
      it, t: 0,
      fromX: it.x, fromY: it.y,
      fromS: ITEM * (1 + it.hover * 0.15),
      toX: to.x, toY: to.y, toS: to.size,
    };
    items.forEach((o) => { if (o !== it) o.kTarget = 0; });
  }

  function update(dt, t) {
    const still = stage.reduced;
    if (pendingLayout > 0) {
      pendingLayout -= dt;
      if (pendingLayout <= 0) layout();
    }

    const wantStop = hovered || drag || picking;
    mult = lerp(mult, wantStop || still ? 0 : 1, Math.min(dt * 6, 1));
    if (!drag && Math.abs(velocity) > 0.01) {
      lanes.forEach((l) => { l.scroll += velocity * dt; });
      velocity *= Math.pow(0.04, dt);
    }

    const unitsPerPx = stage.viewH / stage.H;
    lanes.forEach((l) => { l.scroll -= l.speed * unitsPerPx * mult * dt; });

    for (const it of items) {
      it.k = lerp(it.k, it.kTarget, Math.min(dt * 10, 1));
      if (it.k < 0.004 && it.kTarget === 0) { it.holder.visible = false; continue; }
      it.holder.visible = true;
      const isHover = it === hovered;
      it.hover = lerp(it.hover, isHover ? 1 : 0, Math.min(dt * 10, 1));

      if (picking && picking.it === it) {
        const e = ease(Math.min(picking.t / 0.55, 1));
        it.x = lerp(picking.fromX, picking.toX, e);
        it.y = lerp(picking.fromY, picking.toY, e);
        const s = lerp(picking.fromS, picking.toS, e);
        it.holder.position.set(it.x, it.y, 5);
        it.holder.scale.setScalar(s);
        it.tilt.position.y = lerp(it.tilt.position.y, 0, e);
        it.shadow.position.set(0, lerp(-0.78, -0.72, e), -3 / s);
        it.shadow.scale.set(lerp(it.shadow.scale.x, 0.42, e), lerp(it.shadow.scale.y, 0.06, e), 1);
        // 圓形影子在飛行途中淡成背景色，到觀察頁再換成照輪廓投影的影子
        it.shadow.material.color.copy(SHADOW).lerp(stage.scene.background, e);
        if (!still) it.spin.rotation.y += dt * 0.25;
        continue;
      }

      const lane = lanes[it.lane];
      if (!lane || !lane.count) continue;
      const L = laneLength(lane);
      const raw = it.idx * (L / lane.count) + lane.scroll;
      it.x = ((((raw + L / 2) % L) + L) % L) - L / 2;
      const bob = still ? 0 : Math.sin(t * 0.9 + it.phase) * 0.09;
      it.y = lane.y;
      it.holder.position.set(it.x, it.y, 0);
      it.holder.scale.setScalar(ITEM * it.k * (1 + it.hover * 0.15));
      it.tilt.position.y = bob / ITEM;
      if (!still) it.spin.rotation.y += dt * (0.35 + it.hover * 1.4);
      const sh = 0.4 - bob * 0.5;
      it.shadow.scale.set(sh, sh * 0.15, 1);
    }

    if (picking) {
      picking.t += dt;
      if (picking.t >= 0.55) {
        const { it } = picking;
        picking = null;
        onPick(it.asset, it.spin.rotation.y);
      }
    }

    if (hovered && hovered.shown && pointerIn && !picking) {
      label.textContent = hovered.asset.name;
      label.style.transform = `translate(${(hovered.x / stage.viewW + 0.5) * stage.W}px, ${(0.5 - (hovered.y - ITEM * 0.98) / stage.viewH) * stage.H}px) translate(-50%, 0)`;
      label.classList.add('on');
    } else {
      label.classList.remove('on');
    }
  }

  return {
    update,
    setFilter,
    get filter() { return filter; },
    resize: layout,
    enter() {
      stage.resetLook();
      stage.flat();
      root.visible = true;
      picking = null;
      hovered = null;
      velocity = 0;
      items.forEach((it) => {
        it.k = 0;
        it.hover = 0;
        it.shadow.position.set(0, -0.78, -2);
        it.shadow.material.color.copy(SHADOW);
      });
      layout();
      const c = stage.canvas;
      c.style.cursor = 'grab';
      c.addEventListener('pointerdown', onDown);
      c.addEventListener('pointermove', onMove);
      c.addEventListener('pointerup', onUp);
      c.addEventListener('pointerleave', onLeave);
      c.addEventListener('wheel', onWheel, { passive: true });
    },
    leave() {
      root.visible = false;
      label.classList.remove('on');
      const c = stage.canvas;
      c.style.cursor = '';
      c.removeEventListener('pointerdown', onDown);
      c.removeEventListener('pointermove', onMove);
      c.removeEventListener('pointerup', onUp);
      c.removeEventListener('pointerleave', onLeave);
      c.removeEventListener('wheel', onWheel);
    },
  };
}
