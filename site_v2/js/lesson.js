import * as THREE from 'three';
import { createMachine, makeSpoon, HOLE_Y } from './models/machine.js';
import { TAGS, LESSON_STEPS, CAPTIONS, LIKES, FEATURES } from './data/lesson.js';
import { LIKE_ICONS } from './data/lesson-icons.js';
import { store, esc } from './store.js';

/**
 * 課文入口〈童年‧夏日‧棉花糖〉：
 * 做棉花糖：拖勺子倒糖 → 按住加熱頭（機器接著自己轉出糖絲）→ 拿木棒在鍋裡繞圈收集。
 *   每做完一段，畫面下方只出現一小句課文，劃線的詞直接標出課本的分類。
 * 像什麼：作者寫「若雲」，換學生說自己的棉花糖像什麼、哪裡像，再到素材庫。
 */

const BG = '#f1efea';
const SHADOW = '#e2ded6';
const TILT = 0.5;
const DONE = { pour: 1, heat: 1, spin: 1, collect: 1 };
const TIME = { pour: 1.6, heat: 1.3, spin: 2.4 };
const LAPS = 2; // 木棒要繞的圈數
const SPOON_REST = new THREE.Vector3(1.15, -0.3, 2.6);
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 課文句子：劃線的詞上方直接標分類 */
function captionHTML(segs) {
  return segs.map((x) => {
    if (!Array.isArray(x)) return esc(x);
    const [text, tag] = x;
    return `<span class="u t-${tag}" data-label="${TAGS[tag]}">${esc(text)}</span>`;
  }).join('');
}

export function createLesson(stage, { el }) {
  const machine = createMachine();
  const holder = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.rotation.x = TILT;
  tilt.add(machine.group);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.45, 32), new THREE.MeshBasicMaterial({ color: SHADOW }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  tilt.add(shadow);
  // 拖動的勺子不跟著機器傾斜，放在機器前方
  const { spoon: hand } = makeSpoon();
  hand.rotation.set(0.35, 0, -0.8);
  hand.scale.setScalar(1.35);
  hand.position.copy(SPOON_REST);
  holder.add(tilt, hand);
  holder.visible = false;
  stage.scene.add(holder);

  const prog = { pour: 0, heat: 0, spin: 0, collect: 0 };
  let lift = 0;
  let step = 'make';
  let pouring = false;
  let auto = null;        // 鍵盤操作時自動完成的那一段
  let grab = null;        // 拖勺子：{ dx, dy }
  let heating = false;
  let stir = null;        // 攪動：{ a }
  let stickAngle = 0.6;
  let shownCap = null;
  const target = { x: 0, y: 0, size: 1 };
  const cur = { x: 0, y: 0, size: 1 };

  if (!store.data.lesson) store.data.lesson = { like: '', why: '' };
  const answer = store.data.lesson;

  const phase = () => {
    if (prog.pour < 1) return 'pour';
    if (prog.heat < 1) return 'heat';
    if (prog.spin < 1) return 'spin';
    if (prog.collect < 1) return 'collect';
    return 'done';
  };
  const lastCaption = () => (prog.collect >= 1 ? 'collect' : prog.spin >= 1 ? 'spin' : prog.pour >= 1 ? 'pour' : null);

  /* ---------- 位置換算 ---------- */

  const pxPerUnit = () => cur.size * (stage.H / stage.viewH);
  const _v = new THREE.Vector3();
  /** 機器上的一點在螢幕上的位置 */
  function machineToScreen(x, y, z) {
    holder.updateMatrixWorld(true);
    _v.set(x, y, z);
    machine.group.localToWorld(_v);
    return stage.toScreen(_v.x, _v.y, _v.z);
  }
  function holderToScreen(p) {
    return stage.toScreen(cur.x + p.x * cur.size, cur.y + p.y * cur.size, 0);
  }
  function screenToHolder(cx, cy) {
    const wx = (cx / stage.W - 0.5) * stage.viewW;
    const wy = (0.5 - cy / stage.H) * stage.viewH;
    return { x: (wx - cur.x) / cur.size, y: (wy - cur.y) / cur.size };
  }
  /** 螢幕上一點換成鍋子平面上的角度與距離（機器單位） */
  function bowlPolar(cx, cy) {
    const c = machineToScreen(0, 0.95, 0);
    const k = pxPerUnit();
    const dx = (cx - c.x) / k;
    const dz = (cy - c.y) / (k * Math.sin(TILT));
    return { a: Math.atan2(dz, dx), r: Math.hypot(dx, dz) };
  }

  /* ---------- 機器的位置 ---------- */

  function place(snap) {
    const narrow = stage.W < 760;
    const unit = stage.viewH / stage.H;
    const like = step === 'like';
    // 做棉花糖：機器置中，下方留給課文句子；像什麼：機器在面板左邊（窄螢幕在上半部）
    const top = narrow ? 68 : 88;
    const bottom = like ? (narrow ? stage.H * 0.42 : stage.H - 64) : stage.H - 64 - (narrow ? 150 : 130);
    const roomW = (like && !narrow ? stage.W * 0.5 : stage.W * 0.92) * unit;
    const roomH = (bottom - top) * unit;
    const spanW = like ? 3.1 : 4.4; // 做棉花糖時右邊要放得下勺子
    const size = Math.min(roomH / 3.6, roomW / spanW);
    const cy = (0.5 - (top + bottom) / 2 / stage.H) * stage.viewH;
    target.x = like && !narrow ? -stage.viewW * 0.2 : 0;
    target.y = cy - 1.15 * size;
    target.size = size;
    if (snap || stage.reduced) Object.assign(cur, target);
  }

  /* ---------- 畫面 ---------- */

  function viewMake() {
    const p = phase();
    const keyAct = { pour: '倒糖', heat: '加熱', collect: '收集' }[p];
    return `
      <div class="ls-make">
        <p class="ls-cap" aria-live="polite"></p>
        <div class="ls-next"${p === 'done' ? '' : ' hidden'}>
          <a class="btn solid" href="#/lesson/like">像什麼</a>
          <button type="button" class="btn" data-remake>再做一支</button>
        </div>
        ${keyAct ? `<button type="button" class="sr-act" data-auto="${p}">${keyAct}</button>` : ''}
      </div>
      <svg class="ls-guide" aria-hidden="true" hidden><ellipse/></svg>`;
  }

  function viewLike() {
    const card = (w) => {
      const on = answer.like === w;
      return `<button type="button" class="lk${on ? ' on' : ''}" aria-pressed="${on}" data-like="${esc(w)}">${LIKE_ICONS[w]}<span>${esc(w)}</span></button>`;
    };
    const chip = (w, tag) => {
      const on = answer.why.split('、').includes(w);
      return `<button type="button" class="chip t-${tag}${on ? ' on' : ''}" aria-pressed="${on}" data-why="${esc(w)}">${esc(w)}</button>`;
    };
    return `
      <section class="panel lesson" aria-label="像什麼">
        <p class="ls-cap small">${captionHTML(CAPTIONS.collect)}</p>
        <p class="ls-frame">我的棉花糖像<input class="ls-in" data-field="like" maxlength="12" value="${esc(answer.like)}" aria-label="像什麼">，</p>
        <div class="likes">${LIKES.map(card).join('')}</div>
        <p class="ls-frame">因為它<input class="ls-in wide" data-field="why" maxlength="24" value="${esc(answer.why)}" aria-label="哪裡像">。</p>
        <div class="chips">${FEATURES.flatMap(([tag, ws]) => ws.map((w) => chip(w, tag))).join('')}</div>
        <div class="ls-next"><a class="btn solid" href="#/">素材庫</a></div>
      </section>`;
  }

  function render() {
    el.innerHTML = step === 'like' ? viewLike() : viewMake();
    shownCap = null;
    syncMake();
  }

  /** 做棉花糖畫面：換課文句子、出現下一步、換鍵盤按鈕 */
  function syncMake() {
    if (step !== 'make') return;
    const cap = lastCaption();
    const capEl = el.querySelector('.ls-cap');
    if (capEl && cap !== shownCap) {
      shownCap = cap;
      capEl.innerHTML = cap ? captionHTML(CAPTIONS[cap]) : '';
      capEl.classList.remove('in');
      void capEl.offsetWidth;
      if (cap) capEl.classList.add('in');
    }
    const p = phase();
    const next = el.querySelector('.ls-next');
    if (next) next.hidden = p !== 'done';
    const sr = el.querySelector('.sr-act');
    const keyAct = { pour: '倒糖', heat: '加熱', collect: '收集' }[p];
    if (sr && sr.dataset.auto !== p) {
      if (keyAct) { sr.dataset.auto = p; sr.textContent = keyAct; sr.hidden = false; } else sr.hidden = true;
    }
  }

  /* ---------- 面板事件 ---------- */

  function onClick(ev) {
    if (ev.target.closest('[data-remake]')) {
      Object.assign(prog, { pour: 0, heat: 0, spin: 0, collect: 0 });
      lift = 0;
      stickAngle = 0.6;
      hand.position.copy(SPOON_REST);
      render();
      return;
    }
    const a = ev.target.closest('[data-auto]');
    if (a) {
      const p = phase();
      if (p === 'pour') pouring = true;
      else if (p === 'heat' || p === 'collect') auto = p;
      return;
    }
    const lk = ev.target.closest('[data-like]');
    if (lk) {
      answer.like = answer.like === lk.dataset.like ? '' : lk.dataset.like;
      store.save();
      render();
      return;
    }
    const why = ev.target.closest('[data-why]');
    if (why) {
      const list = answer.why.split('、').filter(Boolean);
      const i = list.indexOf(why.dataset.why);
      if (i >= 0) list.splice(i, 1); else list.push(why.dataset.why);
      answer.why = list.join('、');
      store.save();
      render();
    }
  }

  function onInput(ev) {
    const f = ev.target.dataset.field;
    if (!f) return;
    answer[f] = ev.target.value;
    store.save();
    el.querySelectorAll('[data-like]').forEach((b) => {
      const on = answer.like === b.dataset.like;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    el.querySelectorAll('[data-why]').forEach((b) => {
      const on = answer.why.split('、').includes(b.dataset.why);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);

  /* ---------- 在機器上操作 ---------- */

  function hitSpoon(ev) {
    const s = holderToScreen(hand.position);
    return Math.hypot(ev.clientX - s.x, ev.clientY - s.y) < Math.max(56, pxPerUnit() * 0.45);
  }
  function hitHead(ev) {
    const s = machineToScreen(0, HOLE_Y, 0);
    return Math.hypot(ev.clientX - s.x, ev.clientY - s.y) < Math.max(48, pxPerUnit() * 0.5);
  }
  function inBowl(ev) {
    return bowlPolar(ev.clientX, ev.clientY).r < 1.7;
  }

  function cDown(ev) {
    if (step !== 'make') return;
    const p = phase();
    if (p === 'pour' && !pouring && hitSpoon(ev)) {
      const h = screenToHolder(ev.clientX, ev.clientY);
      grab = { dx: hand.position.x - h.x, dy: hand.position.y - h.y };
    } else if (p === 'heat' && hitHead(ev)) {
      heating = true;
    } else if (p === 'collect' && inBowl(ev)) {
      stir = { a: bowlPolar(ev.clientX, ev.clientY).a };
      stickAngle = stir.a;
    } else return;
    stage.canvas.setPointerCapture(ev.pointerId);
    cursor(ev);
  }

  function cMove(ev) {
    if (grab) {
      const h = screenToHolder(ev.clientX, ev.clientY);
      hand.position.set(h.x + grab.dx, h.y + grab.dy, SPOON_REST.z);
    } else if (stir) {
      const { a } = bowlPolar(ev.clientX, ev.clientY);
      const d = wrap(a - stir.a);
      stir.a = a;
      stickAngle = a;
      prog.collect = Math.min(1, prog.collect + Math.abs(d) / (Math.PI * 2 * LAPS));
      if (prog.collect >= 1) { stir = null; syncMake(); }
    }
    cursor(ev);
  }

  function cUp() {
    if (grab) {
      grab = null;
      // 勺子放到加熱頭上方就倒糖，放在別處就回到原位
      const s = holderToScreen(hand.position);
      const h = machineToScreen(0, HOLE_Y, 0);
      if (Math.hypot(s.x - h.x, s.y - h.y) < Math.max(70, pxPerUnit() * 0.7)) pouring = true;
    }
    heating = false;
    stir = null;
  }

  function cursor(ev) {
    let c = '';
    const p = phase();
    if (step === 'make') {
      if (grab || stir) c = 'grabbing';
      else if (p === 'pour' && !pouring && hitSpoon(ev)) c = 'grab';
      else if (p === 'heat' && hitHead(ev)) c = 'pointer';
      else if (p === 'collect' && inBowl(ev)) c = 'grab';
    }
    stage.canvas.style.cursor = c;
  }
  const cHover = (ev) => { if (!grab && !stir) cursor(ev); };

  /* ---------- 繞圈的提示環 ---------- */

  function placeGuide(t) {
    const g = el.querySelector('.ls-guide');
    if (!g) return;
    const show = step === 'make' && phase() === 'collect' && !stir && prog.collect < 0.15;
    g.toggleAttribute('hidden', !show);
    if (!show) return;
    const c = machineToScreen(0, 0.95, 0);
    const rx = pxPerUnit() * 0.95;
    const e = g.firstElementChild;
    e.setAttribute('cx', c.x);
    e.setAttribute('cy', c.y);
    e.setAttribute('rx', rx);
    e.setAttribute('ry', rx * Math.sin(TILT));
    e.style.strokeDashoffset = String(-t * 40);
  }

  /* ---------- 每一格 ---------- */

  function update(dt, t) {
    const before = phase();
    if (pouring) {
      prog.pour = Math.min(1, prog.pour + dt / TIME.pour);
      if (prog.pour >= 1) pouring = false;
    }
    if ((heating || auto === 'heat') && prog.pour >= 1 && prog.heat < 1) {
      prog.heat = Math.min(1, prog.heat + dt / TIME.heat);
      if (prog.heat >= 1) { heating = false; auto = null; }
    }
    // 加熱好，機器自己轉起來，糖絲甩出來
    if (prog.heat >= 1 && prog.spin < 1) prog.spin = Math.min(1, prog.spin + dt / TIME.spin);
    if (auto === 'collect' && prog.spin >= 1) {
      stickAngle += dt * 6;
      prog.collect = Math.min(1, prog.collect + (dt * 6) / (Math.PI * 2 * LAPS));
      if (prog.collect >= 1) auto = null;
    }
    if (prog.collect >= 1) lift = Math.min(1, lift + dt / 0.9);
    if (phase() !== before) syncMake();

    const like = step === 'like';
    const p = like ? 'done' : phase();
    // 要操作的地方一閃一閃：倒糖、加熱時是加熱頭，收集時是木棒
    machine.setHighlight(p === 'pour' || (p === 'heat' && !heating && auto !== 'heat') ? 'spinner' : p === 'collect' && !stir && auto !== 'collect' ? 'stick' : null);
    const active = heating || auto === 'heat' ? 'heat' : p === 'spin' ? 'spin' : stir || auto === 'collect' ? 'collect' : null;
    machine.update(dt, t, {
      ...(like ? DONE : prog),
      lift: like ? 1 : lift,
      active,
      stickAngle: like ? null : stickAngle,
      stickReady: p === 'collect',
    });

    // 勺子：等著被拿時輕輕上下浮動，放開沒倒糖就飄回原位
    hand.visible = !like && p === 'pour' && !pouring;
    if (hand.visible && !grab) {
      const bob = stage.reduced ? 0 : Math.sin(t * 2.4) * 0.05;
      hand.position.x = lerp(hand.position.x, SPOON_REST.x, Math.min(dt * 8, 1));
      hand.position.y = lerp(hand.position.y, SPOON_REST.y + bob, Math.min(dt * 8, 1));
    }

    const k = Math.min(dt * 8, 1);
    cur.x = lerp(cur.x, target.x, k);
    cur.y = lerp(cur.y, target.y, k);
    cur.size = lerp(cur.size, target.size, k);
    holder.position.set(cur.x, cur.y, 0);
    holder.scale.setScalar(cur.size);
    placeGuide(t);
  }

  return {
    update,
    resize: () => place(false),
    enter(next) {
      const first = !holder.visible;
      step = LESSON_STEPS.some((s) => s.id === next) ? next : 'make';
      grab = null; heating = false; stir = null; auto = null;
      if (step !== 'make' && pouring) { prog.pour = 1; pouring = false; }
      if (first) {
        stage.flat();
        stage.scene.background.set(BG);
        stage.light(1);
        holder.visible = true;
        const c = stage.canvas;
        c.addEventListener('pointerdown', cDown);
        c.addEventListener('pointermove', cMove);
        c.addEventListener('pointermove', cHover);
        c.addEventListener('pointerup', cUp);
        c.addEventListener('pointercancel', cUp);
      }
      place(first);
      render();
    },
    leave() {
      cUp();
      holder.visible = false;
      el.innerHTML = '';
      const c = stage.canvas;
      c.style.cursor = '';
      c.removeEventListener('pointerdown', cDown);
      c.removeEventListener('pointermove', cMove);
      c.removeEventListener('pointermove', cHover);
      c.removeEventListener('pointerup', cUp);
      c.removeEventListener('pointercancel', cUp);
      stage.resetLook();
    },
  };
}
