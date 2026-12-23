import * as THREE from 'three';
import { createMachine, makeSpoon, HOLE_Y } from './models/machine.js';
import { TAGS, LESSON_STEPS, HOW, OBSERVE, OBS_KEYS, AUTHOR_LINKS } from './data/lesson.js';
import { store, esc } from './store.js';
import { ICON } from './icons.js';

/**
 * 課文入口〈童年‧夏日‧棉花糖〉，步驟跟素材庫一樣是「觀察 → 聯想」：
 * 觀察：拖勺子倒糖（外形）→ 長按加熱頭，機器自己轉出糖絲（動作）→ 拿木棒繞圈收集（變化）→ 咬一口（感覺）。
 *   每做完一段，學生先說看到什麼（選詞或自己打），再出現作者寫的句子對照，按下一步繼續。
 * 聯想：先一頁看課文裡作者的聯想（棉花糖像雲……），按下一步換學生替自己的每個觀察各想一個「像什麼」。
 */

const SHADOW = '#ededed';
const TILT = 0.5;
const DONE = { pour: 1, heat: 1, spin: 1, collect: 1, bite: 1 };
const TIME = { pour: 1.6, heat: 1.3, spin: 2.4 };
const LAPS = 2; // 木棒要繞的圈數
const SPOON_REST = new THREE.Vector3(0.8, -0.72, 2.6);
const KEY_ACT = { pour: '倒糖', heat: '加熱', collect: '收集', bite: '咬一口' };
const LIBRARY_ID = 'cottoncandy';
// 存檔格式：第 2 版起四段各看一種類型，舊版的糖絲、棉花糖題目不同，答案不沿用
const VERSION = 2;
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
  // 跟機器一樣往前傾，看得到勺裡的糖；握柄朝右、稍微朝向畫面
  hand.rotation.set(TILT, -0.35, 0.08);
  hand.scale.setScalar(1.35);
  hand.position.copy(SPOON_REST);
  holder.add(tilt, hand);
  holder.visible = false;
  stage.scene.add(holder);

  const prog = { pour: 0, heat: 0, spin: 0, collect: 0, bite: 0 };
  let lift = 0;
  let step = 'observe';
  let pouring = false;
  let auto = null;        // 鍵盤操作時自動完成的那一段
  let grab = null;        // 拖勺子：{ dx, dy }
  let heating = false;
  let stir = null;        // 攪動：{ a }
  let turn = null;        // 按著棉花糖：{ x, moved }，沒拖動就放開算咬一口
  let stickAngle = 0.6;
  let shown = null;       // 畫面下方目前顯示的是哪一段
  let mine = false;       // 聯想：false 看作者的，true 換自己想
  const said = { pour: false, spin: false, collect: false, bite: false }; // 這一段學生說過看到什麼了
  const ack = { pour: false, spin: false, collect: false };              // 對照過作者的句子、按了下一步
  const target = { x: 0, y: 0, size: 1 };
  const cur = { x: 0, y: 0, size: 1 };

  const blank = () => ({ pour: '', spin: '', collect: '', bite: '' });
  const answer = loadAnswer();

  /** 讀存檔；舊版只留題目沒變的倒糖，其他段的答案和素材庫裡對應的紀錄一起清掉 */
  function loadAnswer() {
    const old = store.data.lesson;
    if (old && old.v === VERSION) return old;
    const next = { v: VERSION, obs: blank(), links: blank() };
    if (old && old.obs) {
      next.obs.pour = old.obs.pour || '';
      next.links.pour = (old.links && old.links.pour) || '';
      const keep = new Set(['lesson-pour']);
      const notes = store.notes(LIBRARY_ID);
      const project = store.project(LIBRARY_ID);
      for (let i = notes.length - 1; i >= 0; i--) {
        if (notes[i].via === 'lesson' && !keep.has(notes[i].id)) {
          if (project.pick === `${notes[i].id}-like`) project.pick = null;
          notes.splice(i, 1);
        }
      }
    }
    store.data.lesson = next;
    store.save();
    return next;
  }

  const phase = () => {
    if (prog.pour < 1) return 'pour';
    if (prog.heat < 1) return 'heat';
    if (prog.spin < 1) return 'spin';
    if (prog.collect < 1) return 'collect';
    if (prog.bite < 1) return 'bite';
    return 'done';
  };

  /**
   * 畫面下方該顯示什麼：
   * how 操作說明、obs 問學生看到什麼、cmp 學生的觀察對照作者的句子、spin 機器自己在轉。
   */
  const ui = () => {
    const p = phase();
    const after = (k) => (!said[k] ? { key: `obs-${k}`, obs: k } : { key: `cmp-${k}`, cmp: k });
    if (p === 'pour') return { key: 'how-pour', how: 'pour' };
    if (p === 'heat') return ack.pour ? { key: 'how-heat', how: 'heat' } : after('pour');
    if (p === 'spin') return { key: 'spin' };
    if (p === 'collect') return ack.spin ? { key: 'how-collect', how: 'collect' } : after('spin');
    if (p === 'bite') return ack.collect ? { key: 'how-bite', how: 'bite' } : after('collect');
    return { ...after('bite'), done: true };
  };
  /** 現在可以做這個動作嗎：要先說完看到什麼、看過作者的句子 */
  const can = (k) => step === 'observe' && ui().how === k;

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
    const link = step === 'link';
    // 觀察：機器置中，下方留給問句和句子；聯想：機器在面板左邊（窄螢幕在上半部）
    const top = narrow ? 68 : 88;
    const bottom = link ? (narrow ? stage.H * 0.42 : stage.H - 64) : stage.H - 64 - (narrow ? 200 : 190);
    const roomW = (link && !narrow ? stage.W * 0.5 : stage.W * 0.92) * unit;
    const roomH = (bottom - top) * unit;
    const spanW = link ? 3.1 : 4.4; // 觀察時右邊要放得下勺子
    const size = Math.min(roomH / 3.6, roomW / spanW);
    const cy = (0.5 - (top + bottom) / 2 / stage.H) * stage.viewH;
    target.x = link && !narrow ? -stage.viewW * 0.2 : 0;
    target.y = cy - 1.15 * size;
    target.size = size;
    if (snap || stage.reduced) Object.assign(cur, target);
  }

  /* ---------- 畫面 ---------- */

  function viewObserve() {
    return `
      <div class="ls-make">
        <div class="ls-bottom" aria-live="polite"></div>
        <button type="button" class="sr-act" hidden></button>
      </div>
      <svg class="ls-guide" aria-hidden="true" hidden><ellipse/></svg>`;
  }

  /** 問學生看到什麼：三個詞，或自己打 */
  function obsHTML(k) {
    const o = OBSERVE[k];
    return `
      <p class="ls-q">${o.q}</p>
      <div class="ls-pick">
        ${o.options.map((w) => `<button type="button" class="chip" data-obs="${esc(w)}">${esc(w)}</button>`).join('')}
        <form class="ls-own" data-own>
          <input class="ls-own-in" maxlength="16" placeholder="……" aria-label="${o.q}">
          <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
        </form>
      </div>`;
  }

  /** 學生的觀察對照作者的句子 */
  function cmpHTML(k, done) {
    const o = OBSERVE[k];
    const next = done
      ? `<button type="button" class="btn sq" data-remake aria-label="再一次" title="再一次">${ICON.again}</button><a class="btn solid sq" href="#/lesson/link" aria-label="下一步" title="下一步">${ICON.next}</a>`
      : `<button type="button" class="btn solid sq" data-ack="${k}" aria-label="下一步" title="下一步">${ICON.next}</button>`;
    return `
      <dl class="ls-cmp">
        <div><dt>我</dt><dd>${esc(o.thing)}　${esc(answer.obs[k])}</dd></div>
        <div><dt>作者</dt><dd class="ls-cap">${captionHTML(o.author)}</dd></div>
      </dl>
      <div class="ls-next">${next}</div>`;
  }

  function viewLink() {
    const rows = OBS_KEYS.filter((k) => answer.obs[k]).map((k) => `
      <li class="ls-row">
        <span class="ls-thing">${esc(OBSERVE[k].thing)}</span>
        <span class="ls-seen">${esc(answer.obs[k])}</span>
        <label class="ls-like">像<input class="ls-in" data-link="${k}" maxlength="12" value="${esc(answer.links[k])}" aria-label="${esc(OBSERVE[k].thing + answer.obs[k])}，像什麼"></label>
      </li>`).join('');
    if (!mine) {
      const author = AUTHOR_LINKS.map((a) => `
        <li class="ls-row author">
          <span class="ls-thing">${esc(a.thing)}</span>
          <span class="ls-seen">${esc(a.seen)}</span>
          <span class="ls-like">像<b>${esc(a.like)}</b></span>
        </li>`).join('');
      return `
        <section class="panel lesson" aria-label="作者的聯想">
          <ul class="ls-rows">
            <li class="ls-who">作者</li>
            ${author}
          </ul>
          <div class="ls-next"><button type="button" class="btn solid sq" data-mine aria-label="下一步" title="下一步">${ICON.next}</button></div>
        </section>`;
    }
    return `
      <section class="panel lesson" aria-label="我的聯想">
        <ul class="ls-rows">
          ${rows ? `<li class="ls-who">我</li>${rows}` : ''}
        </ul>
        ${rows ? '<div class="ls-next"><a class="btn solid" href="#/">一起來觀察更多東西吧！</a></div>'
          : '<div class="empty"><p>尚無觀察</p><a class="btn" href="#/lesson/observe">觀察</a></div>'}
      </section>`;
  }

  function render() {
    el.innerHTML = step === 'link' ? viewLink() : viewObserve();
    shown = null;
    syncObserve();
  }

  /** 觀察畫面下方：操作說明、問句、對照，換段時淡入 */
  function syncObserve() {
    if (step !== 'observe') return;
    const u = ui();
    if (u.key === shown) return;
    shown = u.key;
    const box = el.querySelector('.ls-bottom');
    const sr = el.querySelector('.sr-act');
    box.innerHTML = u.how ? `<p class="ls-how">${HOW[u.how]}</p>`
      : u.obs ? obsHTML(u.obs)
      : u.cmp ? cmpHTML(u.cmp, u.done)
      : '';
    box.classList.remove('in');
    void box.offsetWidth;
    if (box.innerHTML) box.classList.add('in');
    sr.hidden = !u.how;
    sr.textContent = u.how ? KEY_ACT[u.how] : '';
  }

  /* ---------- 寫進素材庫的棉花糖 ---------- */

  /**
   * 課文裡的一段觀察和它的聯想，同步成素材庫棉花糖的一筆紀錄。
   * 每段用固定的 id，重做或改字時更新同一筆；聯想填了就設為想像步驟要用的那一個（原本沒選的話）。
   */
  function syncLibrary(k) {
    const notes = store.notes(LIBRARY_ID);
    const project = store.project(LIBRARY_ID);
    const id = `lesson-${k}`;
    const linkId = `${id}-like`;
    const i = notes.findIndex((n) => n.id === id);
    if (!answer.obs[k]) {
      if (i >= 0) notes.splice(i, 1);
      if (project.pick === linkId) project.pick = null;
      return;
    }
    const note = i >= 0 ? notes[i] : { id, angle: OBSERVE[k].angle, text: '', source: 'seen', via: 'lesson', links: [] };
    if (i < 0) notes.push(note);
    note.angle = OBSERVE[k].angle;
    note.text = OBSERVE[k].thing + answer.obs[k];
    const like = (answer.links[k] || '').trim();
    note.links = note.links.filter((l) => l.id !== linkId);
    if (like) note.links.unshift({ id: linkId, like });
    if (like && !project.pick) project.pick = linkId;
    if (!like && project.pick === linkId) project.pick = null;
  }

  /* ---------- 面板事件 ---------- */

  function saveObs(k, text) {
    const t = text.trim();
    if (!t) return;
    answer.obs[k] = t;
    said[k] = true;
    syncLibrary(k);
    store.save();
    syncObserve();
  }

  function onClick(ev) {
    const pick = ev.target.closest('[data-obs]');
    if (pick) { saveObs(ui().obs, pick.dataset.obs); return; }
    if (ev.target.closest('[data-mine]')) {
      mine = true;
      render();
      // 游標放進第一個還沒填的「像」，都填過就放第一格的字尾
      const ins = [...el.querySelectorAll('.ls-in')];
      const first = ins.find((x) => !x.value) || ins[0];
      if (first) {
        first.focus({ preventScroll: true });
        first.setSelectionRange(first.value.length, first.value.length);
      }
      return;
    }
    const ok = ev.target.closest('[data-ack]');
    if (ok) { ack[ok.dataset.ack] = true; syncObserve(); return; }
    if (ev.target.closest('[data-remake]')) {
      Object.assign(prog, { pour: 0, heat: 0, spin: 0, collect: 0, bite: 0 });
      Object.assign(said, { pour: false, spin: false, collect: false, bite: false });
      Object.assign(ack, { pour: false, spin: false, collect: false });
      lift = 0;
      stickAngle = 0.6;
      hand.position.copy(SPOON_REST);
      render();
      return;
    }
    if (ev.target.closest('.sr-act')) {
      const k = ui().how;
      if (k === 'pour') pouring = true;
      else if (k === 'bite') bite();
      else if (k) auto = k;
    }
  }

  function onSubmit(ev) {
    const f = ev.target.closest('[data-own]');
    if (!f) return;
    ev.preventDefault();
    saveObs(ui().obs, f.querySelector('input').value);
  }

  function onInput(ev) {
    const k = ev.target.dataset.link;
    if (!k) return;
    answer.links[k] = ev.target.value;
    syncLibrary(k);
    store.save();
  }

  el.addEventListener('click', onClick);
  el.addEventListener('submit', onSubmit);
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
  function hitCandy(ev) {
    const w = machine.candyWorld();
    const s = stage.toScreen(w.x, w.y, w.z);
    return Math.hypot(ev.clientX - s.x, ev.clientY - s.y) < Math.max(56, pxPerUnit() * 0.6);
  }
  /** 棉花糖拿到上方之後才能咬 */
  const canBite = () => can('bite') && lift >= 1;
  /** 棉花糖做好拿在上方，可以按著轉來看（咬之前、咬之後、聯想時都行） */
  const candyUp = () => step === 'link' || lift >= 1;
  /** ev 是點在棉花糖上的那一下，咬痕出現在點的位置；鍵盤操作沒有 ev，咬預設位置 */
  function bite(ev) {
    if (!canBite()) return;
    if (ev) {
      stage.raycaster.setFromCamera(stage.ndc(ev), stage.camera);
      machine.biteAt(stage.raycaster);
    } else machine.biteAt(null);
    prog.bite = 1;
    syncObserve();
  }

  function cDown(ev) {
    if (candyUp() && hitCandy(ev)) {
      turn = { x: ev.clientX, moved: false };
    } else if (can('pour') && !pouring && hitSpoon(ev)) {
      const h = screenToHolder(ev.clientX, ev.clientY);
      grab = { dx: hand.position.x - h.x, dy: hand.position.y - h.y };
    } else if (can('heat') && hitHead(ev)) {
      heating = true;
    } else if (can('collect') && inBowl(ev)) {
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
      if (prog.collect >= 1) { stir = null; syncObserve(); }
    } else if (turn) {
      const dx = ev.clientX - turn.x;
      if (turn.moved) {
        machine.turnCandy(dx / (pxPerUnit() * 0.5));
        turn.x = ev.clientX;
      } else if (Math.abs(dx) > 5) {
        turn.moved = true;
        turn.x = ev.clientX;
      }
    }
    cursor(ev);
  }

  function cUp(ev) {
    if (turn) {
      // 按一下沒拖動：咬一口
      if (!turn.moved && ev && ev.type === 'pointerup') bite(ev);
      turn = null;
    }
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
    if (grab || stir || (turn && turn.moved)) c = 'grabbing';
    else if (can('pour') && !pouring && hitSpoon(ev)) c = 'grab';
    else if (can('heat') && hitHead(ev)) c = 'pointer';
    else if (can('collect') && inBowl(ev)) c = 'grab';
    else if (canBite() && hitCandy(ev)) c = 'pointer';
    else if (candyUp() && hitCandy(ev)) c = 'grab';
    stage.canvas.style.cursor = c;
  }
  const cHover = (ev) => { if (!grab && !stir && !turn) cursor(ev); };

  /* ---------- 繞圈的提示環 ---------- */

  function placeGuide(t) {
    const g = el.querySelector('.ls-guide');
    if (!g) return;
    const show = can('collect') && !stir && prog.collect < 0.15;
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
    if (phase() !== before) syncObserve();

    const link = step === 'link';
    const p = link ? 'done' : phase();
    // 要操作的地方一閃一閃：倒糖、加熱時是加熱頭，收集時是木棒，咬一口時是棉花糖
    const how = link ? null : ui().how;
    const busy = heating || stir || auto || pouring || turn;
    const part = { pour: 'spinner', heat: 'spinner', collect: 'stick', bite: 'candy' }[how] || null;
    machine.setHighlight(busy || (how === 'bite' && lift < 1) ? null : part);
    const active = heating || auto === 'heat' ? 'heat' : p === 'spin' ? 'spin' : stir || auto === 'collect' ? 'collect' : null;
    machine.update(dt, t, {
      ...(link ? DONE : prog),
      lift: link ? 1 : lift,
      active,
      stickAngle: link ? null : stickAngle,
      // 木棒等說完糖絲怎麼動、看過作者的句子，要開始繞圈時才出現
      stickReady: how === 'collect',
      candyHeld: !!turn,
    });

    // 勺子：等著被拿時輕輕上下浮動，放開沒倒糖就飄回原位
    hand.visible = !link && p === 'pour' && !pouring;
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
      step = LESSON_STEPS.some((s) => s.id === next) ? next : 'observe';
      mine = false;
      grab = null; heating = false; stir = null; auto = null; turn = null;
      if (step !== 'observe' && pouring) { prog.pour = 1; pouring = false; }
      if (first) {
        stage.resetLook();
        stage.flat();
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
