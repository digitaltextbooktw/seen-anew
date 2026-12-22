import * as THREE from 'three';
import { buildAsset, defaultPose, getAsset } from './models/index.js';
import { ANGLES, SOURCES, questionsFor, linkHints } from './data/prompts.js';
import { store, uid, esc } from './store.js';
import { thumb } from './thumbs.js';
import { ICON } from './icons.js';
import { shadowMaterial, fillShadow, castOnFloor } from './shadow.js';
import { segment, createRecognizer, speechSupported } from './speech.js';
import { apiState, refreshSession, tidyNotes } from './api.js';

const SHADOW = new THREE.Color('#ededed');
const shadowMat = shadowMaterial(SHADOW.clone());
const FADE_IN = 0.35; // 換到新物件時，影子從背景色淡入的秒數
const _floor = new THREE.Matrix4();
const _down = new THREE.Matrix4();

/** 物件站著的地面：跟著 tilt 一起傾斜（等於鏡頭從上往下看的角度），高度在模型底部 */
export function floorOf(out, tilt, model, gap = 0) {
  return out.makeRotationX(tilt.rotation.x)
    .multiply(_down.makeTranslation(0, -model.userData.h / 2 - gap, 0));
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TURN = (Math.PI * 2) / 90; // 環每 90 秒轉一圈
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const PAUSE = 2000; // 收音時停這麼久，就把這一段話送去整理
const NUDGE = 15; // 這麼多秒沒說話，讓一個還空著的角度亮一下

/**
 * 環狀畫面可用的空間：標題列以下、底部（觀察步驟是說話列和兩排句子，聯想步驟是步驟列）以上。
 * 數字跟 app.css 的 --top、--bottom、.talk、.tray、.mic 對齊。
 */
function ringSpace(stage, talk, poses) {
  const narrow = stage.W < 760;
  let top = (narrow ? 60 : 76) + 8;
  // 窄螢幕的姿勢鈕在標題列下方
  if (narrow && talk && poses) top += 76;
  const bottom = stage.H - 64 - (talk ? 12 + (narrow ? 56 : 64) + 12 + 92 + 12 : 8);
  const cy = (top + bottom) / 2;
  // 角度按鈕半高 26、上下浮動 6，整顆按鈕都要留在空間內
  const ry = Math.max(40, Math.min(narrow ? stage.H * 0.21 : Math.min(stage.H * 0.26, 250), (bottom - top) / 2 - 32));
  const rx = narrow ? stage.W * 0.36 : Math.min(stage.W * 0.34, 480);
  return { cy, ry, rx };
}

/** 環狀畫面裡物件的位置與大小：物件在環的正中間，大小不超過環的高度；素材庫的點選動畫以這裡為終點 */
export function ringPose(stage, talk = true, poses = false) {
  const narrow = stage.W < 760;
  const { cy, ry } = ringSpace(stage, talk, poses);
  const unit = stage.viewH / stage.H; // 一個螢幕像素是多少世界單位
  const size = Math.min(narrow ? 2.1 : 2.8, ry * 1.25 * unit);
  return { x: 0, y: (0.5 - cy / stage.H) * stage.viewH, size };
}

/** 單一角度的畫面：物件在左半邊（窄螢幕在上半部），右邊是問句和這個角度的紀錄 */
function focusPose(stage) {
  const narrow = stage.W < 760;
  return { x: narrow ? 0 : -stage.viewW * 0.2, y: narrow ? 2.6 : 0.1, size: narrow ? 2.3 : 4.0 };
}

const angleOf = (id) => ANGLES.find((a) => a.id === id);

export function createObserve(stage, { el, go }) {
  const root = new THREE.Group();
  root.visible = false;
  // 有本機伺服器且已登入，說的話才交給 AI 整理
  void refreshSession();
  stage.scene.add(root);

  const holder = new THREE.Group();
  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  const shadow = new THREE.Group();
  tilt.add(spin);
  holder.add(tilt, shadow);
  root.add(holder);

  let asset = null;
  let step = 'observe';
  let angle = null; // null：環狀
  let lastT = 0;
  let hint = null; // 聯想提示：{ note, i }，把「像…」換成第 i 句問句
  const asked = {}; // 每個角度現在顯示第幾句問句
  let model = null;
  let zoom = 1;
  let touched = false;
  let phase = -1.9;
  let open = 1; // 環展開的進度 0→1
  let fade = 1; // 影子淡入的進度 0→1
  let ringEl = null;
  let nodes = [];
  const target = { x: 0, y: 0, size: 1 };
  const cur = { x: 0, y: 0, size: 1 };
  const pointers = new Map();
  let pinch = null;

  const ringHash = () => `#/a/${asset.id}/${step}`;
  const talking = () => root.visible && step === 'observe';

  function setModel() {
    if (model) {
      spin.remove(model);
      model.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const p = store.project(asset.id);
    model = buildAsset(asset.id, p.pose || defaultPose(asset));
    model.position.y = -model.userData.h / 2;
    spin.add(model);
    fillShadow(shadow, model, shadowMat);
  }

  /* ---------- 物件位置 ---------- */

  function apply() {
    holder.position.set(cur.x, cur.y, 0);
    holder.scale.setScalar(cur.size);
    // 轉到平視或從下面看時，地面只剩一條線或在物件上方，不畫影子
    shadow.visible = !!model && tilt.rotation.x > 0.02;
    if (shadow.visible) castOnFloor(shadow, floorOf(_floor, tilt, model, 0.004));
  }

  function place(snap) {
    const p = angle ? focusPose(stage) : ringPose(stage, step === 'observe', !!asset.poses);
    target.x = p.x;
    target.y = p.y;
    target.size = p.size * zoom;
    if (snap === true || stage.reduced) Object.assign(cur, target);
    apply();
    placeRing(0);
  }

  function placeRing(t) {
    if (!ringEl) return;
    const c = stage.toScreen(target.x, target.y, 0);
    const e = easeOut(open);
    const space = ringSpace(stage, step === 'observe', !!asset.poses);
    const rx = space.rx * e;
    const ry = space.ry * e;
    ringEl.style.opacity = Math.min(open * 2, 1);
    nodes.forEach((n, i) => {
      const a = phase - (1 - e) * 1.4 + (i * Math.PI * 2) / nodes.length;
      const bob = stage.reduced ? 0 : Math.sin(t * 0.7 + i * 1.3) * 6;
      const x = c.x + Math.cos(a) * rx;
      const y = c.y + Math.sin(a) * ry + bob;
      n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    });
  }

  /* ---------- 環狀 ---------- */

  function renderRing(notes) {
    return `
      <nav class="ring" aria-label="角度">
        ${ANGLES.map((a) => {
          const own = notes.filter((x) => x.angle === a.id);
          const dim = !own.length;
          // 聯想步驟顯示這個角度的聯想數，看得出聯想集中在哪幾個角度
          const n = step === 'link' ? own.reduce((sum, x) => sum + x.links.length, 0) : own.length;
          const href = `#/a/${asset.id}/${dim ? 'observe' : step}/${a.id}`;
          return `<a class="node${n ? ' has' : ''}${dim ? ' dim' : ''}" data-angle="${a.id}" href="${href}">${a.name}${n ? `<span class="num">${n}</span>` : ''}</a>`;
        }).join('')}
      </nav>`;
  }

  /* ---------- 說：自由說或打字，句子交給 AI 歸到角度 ---------- */

  const landing = new Set(); // 正要飛進角度的句子：飛完就從說話列上方收走
  let draft = ''; // 打字框裡還沒送出的字
  const tidying = new Set(); // 等 AI 整理中的句子 id
  let idle = 0; // 多久沒說話

  /** 一段話先照標點切成句子存起來；在環狀畫面說的還沒分角度，在單一角度裡說的先放進這個角度。能連上 AI 就再交給 AI 整理 */
  function commit(text, ctx, via) {
    const added = segment(text).map((t) => ({ id: uid(), angle: ctx.angle, text: t, source: null, via, links: [] }));
    if (!added.length) return;
    store.notes(ctx.assetId).push(...added);
    store.save();
    awake();
    if (apiState.enabled && apiState.signedIn) void tidy(added, text, ctx, via);
  }

  async function tidy(added, text, ctx, via) {
    const before = added.map((n) => [n.text, n.angle]);
    added.forEach((n) => tidying.add(n.id));
    let sentences = null;
    try {
      sentences = await tidyNotes({ asset: getAsset(ctx.assetId)?.name || ctx.assetId, angle: ctx.angle || '', text: text.trim().slice(0, 400), fix: via === 'voice' });
    } catch { /* 連不上或額度用完：保留原本切好的句子 */ }
    added.forEach((n) => tidying.delete(n.id));
    const notes = store.notes(ctx.assetId);
    const at = added.map((n) => notes.indexOf(n));
    // 等待期間學生改過、刪掉、拖到別的角度或拿去聯想的句子，一律保留學生的版本
    const untouched = at.every((i, k) => i >= 0 && notes[i].text === before[k][0] && notes[i].angle === before[k][1] && !notes[i].links.length);
    let fresh = [];
    if (sentences && untouched) {
      fresh = sentences.map((s) => ({ id: uid(), angle: s.angle, text: s.text, source: s.source, via, ...(via === 'voice' ? { heard: text.trim() } : {}), links: [] }));
      at.sort((a, b) => b - a).forEach((i) => notes.splice(i, 1));
      notes.splice(Math.min(...at), 0, ...fresh);
      store.save();
    }
    // 在環狀畫面說的話：句子先留在說話列上方，飛進角度後收走
    const ids = fresh.map((n) => n.id);
    const show = ids.length && !ctx.angle && talking() && !angle && asset.id === ctx.assetId;
    if (show) ids.forEach((id) => landing.add(id));
    refresh();
    if (show) fly(ids, () => { ids.forEach((id) => landing.delete(id)); refresh(); });
  }

  /** 背景整理完重畫，打到一半的字和游標留著；正在改句子時先不重畫 */
  function refresh() {
    if (!talking()) return;
    const active = document.activeElement;
    if (active && active.matches('.note-text')) return;
    const ta = el.querySelector('.say textarea');
    const typing = ta && active === ta;
    if (ta && !rec.on) draft = ta.value;
    render();
    if (typing) {
      const next = el.querySelector('.say textarea');
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  }

  /** 句子從說話列飛進它歸到的角度，全部飛完再呼叫 done */
  function fly(ids, done) {
    const notes = store.notes(asset.id);
    let left = ids.length;
    const finish = () => { if (--left === 0) done(); };
    ids.forEach((id, i) => {
      const note = notes.find((n) => n.id === id);
      const chip = el.querySelector(`.chip[data-note="${id}"]`);
      const node = note && el.querySelector(`.ring .node[data-angle="${note.angle}"]`);
      if (!chip || !node) { finish(); return; }
      if (stage.reduced) { got(node); finish(); return; }
      const a = chip.getBoundingClientRect();
      const b = node.getBoundingClientRect();
      const ghost = chip.cloneNode(true);
      ghost.className = 'chip ghost';
      Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px` });
      document.body.appendChild(ghost);
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      const anim = ghost.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(.35)`, opacity: 0.2 },
      ], { duration: 650, delay: i * 140, easing: 'cubic-bezier(.45, 0, .7, .2)', fill: 'both' });
      // 原本的句子先停在原位，輪到它飛時才藏起來
      setTimeout(() => { chip.style.visibility = 'hidden'; }, i * 140);
      anim.onfinish = () => {
        ghost.remove();
        const now = el.querySelector(`.ring .node[data-angle="${note.angle}"]`);
        if (now) got(now);
        finish();
      };
    });
  }

  function got(node) {
    node.classList.remove('got');
    void node.offsetWidth;
    node.classList.add('got');
  }

  /** 有動靜就重新計時，亮著的提示收起來 */
  function awake() {
    idle = 0;
    el.querySelectorAll('.node.nudge').forEach((n) => n.classList.remove('nudge'));
  }

  function showSpoken(text) {
    const ta = el.querySelector('.say textarea');
    if (!ta) return;
    ta.value = text;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 168)}px`;
    ta.scrollTop = ta.scrollHeight;
  }

  // 收音中的話：停一下就送出這一段，麥克風繼續開著
  let spoken = '';
  let listening = null; // 開始收音時的畫面：{ assetId, angle }
  let pauseTimer = null;

  function sendSpoken() {
    clearTimeout(pauseTimer);
    const text = spoken;
    spoken = '';
    if (listening && text.trim()) commit(text, listening, 'voice');
    showSpoken('');
    refresh();
  }

  const rec = createRecognizer({
    onInterim(text) {
      if (!rec.on) return;
      if (text) { clearTimeout(pauseTimer); awake(); }
      showSpoken(spoken + text);
    },
    onFinal(text) {
      spoken += text;
      showSpoken(spoken);
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(sendSpoken, PAUSE);
    },
    onState(on) {
      if (on) { refresh(); return; }
      sendSpoken();
      listening = null;
      refresh();
    },
  });

  /** 打字框裡的字送出 */
  function sendTyped() {
    const ta = el.querySelector('.say textarea');
    const text = ta ? ta.value : draft;
    draft = '';
    if (ta) ta.value = '';
    if (text.trim()) commit(text, { assetId: asset.id, angle }, 'typed');
  }

  function renderSay(label, hint = '') {
    const mic = speechSupported ? `
        <button type="button" class="mic${rec.on ? ' on' : ''}" data-mic aria-pressed="${rec.on}" aria-label="${rec.on ? '停止' : '說'}" title="${rec.on ? '停止' : '說'}">${rec.on ? ICON.stop : ICON.mic}</button>` : '';
    return `
      <form class="say${rec.on ? ' live' : ''}" data-form="say">${mic}
        <textarea name="text" rows="1" placeholder="${esc(hint)}" aria-label="${esc(label)}"${rec.on ? ' readonly' : ''}></textarea>
        <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
      </form>`;
  }

  function renderTalk(notes) {
    // 說話列上方只放還沒分到角度的句子（包括等 AI 整理中的）和正要飛進角度的句子
    const tray = notes.filter((n) => !n.angle || landing.has(n.id));
    return `
      <section class="talk" aria-label="說">
        ${tray.length ? `<ul class="tray">${tray.map((n) => `
          <li class="chip${n.angle ? '' : ' loose'}${tidying.has(n.id) ? ' tidying' : ''}" data-note="${n.id}"${tidying.has(n.id) ? ' aria-busy="true"' : ''}>
            <span class="chip-tag">${n.angle ? angleOf(n.angle).name : '未分類'}</span>
            <span class="chip-text">${esc(n.text)}</span>
            <button type="button" class="icon-btn ghost del" aria-label="刪除" title="刪除" data-del-note="${n.id}">${ICON.close}</button>
          </li>`).join('')}</ul>` : ''}
        ${renderSay(asset.name, `看看${asset.name}，你最先注意到什麼？`)}
      </section>`;
  }

  /* ---------- 把句子拖到別的角度 ---------- */

  let drag = null; // { id, x, y, ghost }

  function onChipDown(ev) {
    const chip = ev.target.closest('.chip');
    if (!chip || ev.target.closest('button') || ev.button > 0) return;
    drag = { id: chip.dataset.note, chip, x: ev.clientX, y: ev.clientY, ghost: null };
    document.addEventListener('pointermove', onChipMove);
    document.addEventListener('pointerup', onChipUp);
    document.addEventListener('pointercancel', onChipCancel);
  }

  function nodeAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    return hit && hit.closest('.ring .node[data-angle]');
  }

  function onChipMove(ev) {
    if (!drag) return;
    if (!drag.ghost) {
      if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 6) return;
      const r = drag.chip.getBoundingClientRect();
      drag.dx = drag.x - r.left;
      drag.dy = drag.y - r.top;
      drag.ghost = drag.chip.cloneNode(true);
      drag.ghost.className = 'chip ghost';
      drag.ghost.style.width = `${r.width}px`;
      document.body.appendChild(drag.ghost);
      drag.chip.classList.add('lifted');
      ringEl && ringEl.classList.add('drop');
    }
    drag.ghost.style.left = `${ev.clientX - drag.dx}px`;
    drag.ghost.style.top = `${ev.clientY - drag.dy}px`;
    const over = nodeAt(ev.clientX, ev.clientY);
    nodes.forEach((n) => n.classList.toggle('over', n === over));
  }

  function endDrag() {
    document.removeEventListener('pointermove', onChipMove);
    document.removeEventListener('pointerup', onChipUp);
    document.removeEventListener('pointercancel', onChipCancel);
    if (drag && drag.ghost) drag.ghost.remove();
    if (ringEl) ringEl.classList.remove('drop');
    nodes.forEach((n) => n.classList.remove('over'));
    const was = drag;
    drag = null;
    return was;
  }

  function onChipUp(ev) {
    const d = endDrag();
    if (!d) return;
    const note = store.notes(asset.id).find((n) => n.id === d.id);
    if (!note) return;
    if (!d.ghost) {
      // 沒拖動：打開這句所在的角度
      if (note.angle) go(`#/a/${asset.id}/observe/${note.angle}`);
      return;
    }
    const node = nodeAt(ev.clientX, ev.clientY);
    if (node && node.dataset.angle !== note.angle) {
      note.angle = node.dataset.angle;
      store.save();
    }
    render();
    if (node) got(el.querySelector(`.ring .node[data-angle="${node.dataset.angle}"]`));
  }

  function onChipCancel() {
    endDrag();
    render();
  }

  /* ---------- 聯想提示：按了才出現的類別問句 ---------- */

  const hintList = () => linkHints(angle, asset);
  const likeHint = (noteId) => (hint && hint.note === noteId ? hintList()[hint.i] : '像…');

  function nextHint(noteId) {
    const same = hint && hint.note === noteId;
    hint = { note: noteId, i: same ? (hint.i + 1) % hintList().length : 0 };
    // 只改 placeholder，輸入到一半的字留著
    el.querySelectorAll('.link-form').forEach((f) => { f.like.placeholder = likeHint(f.dataset.note); });
    el.querySelector(`.link-form[data-note="${noteId}"]`).like.focus();
  }

  /* ---------- 單一角度 ---------- */

  const questionOf = () => {
    const qs = questionsFor(angle, asset);
    return { q: qs[(asked[angle] || 0) % qs.length], more: qs.length > 1 };
  };

  function renderFocus(notes, project) {
    const current = angleOf(angle);
    const list = notes.filter((n) => n.angle === angle);
    const { q, more } = questionOf();

    const entry = step === 'observe' ? `
      <div class="prompt">
        <p class="ask-q">${esc(q)}</p>
        ${more ? `<button type="button" class="icon-btn" aria-label="換一題" title="換一題" data-ask-next>${ICON.shuffle}</button>` : ''}
      </div>
      ${renderSay(q)}` : '';

    const rows = list.map((n) => {
      const links = step === 'link' ? `
        <ul class="links">
          ${n.links.map((l) => `
            <li class="link${project.pick === l.id ? ' picked' : ''}">
              <button type="button" class="radio" role="radio" aria-checked="${project.pick === l.id}" aria-label="${esc('像' + l.like)}" data-pick="${l.id}"></button>
              <span class="like">像${esc(l.like)}</span>
              <button type="button" class="icon-btn ghost del" aria-label="刪除" title="刪除" data-del-link="${l.id}" data-note="${n.id}">${ICON.close}</button>
            </li>`).join('')}
          <li>
            <form class="link-form" data-form="link" data-note="${n.id}">
              <button type="button" class="icon-btn" aria-label="換個方向" title="換個方向" data-hint="${n.id}">${ICON.shuffle}</button>
              <label><span>像</span><input name="like" placeholder="${esc(likeHint(n.id))}" aria-label="像什麼" autocomplete="off"></label>
              <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
            </form>
          </li>
        </ul>` : '';
      return `
        <li class="note${tidying.has(n.id) ? ' tidying' : ''}"${tidying.has(n.id) ? ' aria-busy="true"' : ''}>
          <div class="note-line">
            ${SOURCES[n.source] ? `<span class="note-src">${SOURCES[n.source]}</span>` : ''}
            <span class="note-text" contenteditable="plaintext-only" spellcheck="false" data-edit="${n.id}">${esc(n.text)}</span>
            <button type="button" class="icon-btn ghost del" aria-label="刪除" title="刪除" data-del-note="${n.id}">${ICON.close}</button>
          </div>
          ${links}
        </li>`;
    }).join('');

    const empty = step === 'link' && !list.length ? `
      <div class="empty"><p>尚無紀錄</p><a class="btn" href="#/a/${asset.id}/observe/${angle}">觀察</a></div>` : '';

    return `
      <section class="panel" aria-label="${current.name}">
        <header class="panel-head">
          <h2 class="node on">${current.name}</h2>
          <a class="icon-btn" href="${ringHash()}" aria-label="收起" title="收起">${ICON.minus}</a>
        </header>
        ${entry}
        <ul class="notes">${rows}</ul>
        ${empty}
      </section>`;
  }

  function render() {
    const notes = store.notes(asset.id);
    const project = store.project(asset.id);

    const poses = asset.poses ? `
      <div class="poses" role="radiogroup" aria-label="姿勢">
        ${asset.poses.map((p) => {
          const on = (project.pose || defaultPose(asset)) === p.id;
          return `<button type="button" role="radio" aria-checked="${on}" class="pose${on ? ' on' : ''}" data-pose="${p.id}">
            <img src="${thumb(asset.id, p.id)}" alt=""><span>${p.name}</span></button>`;
        }).join('')}
      </div>` : '';

    el.dataset.view = angle ? 'focus' : step === 'observe' ? 'talk' : 'ring';
    // 重畫會移除正在編輯的句子，這時觸發的 focusout 不要拿舊字蓋掉剛改好的資料
    quiet = true;
    if (angle) el.innerHTML = renderFocus(notes, project) + poses;
    else if (step === 'observe') el.innerHTML = renderRing(notes) + renderTalk(notes) + poses;
    else el.innerHTML = renderRing(notes) + poses;
    quiet = false;
    showSpoken(rec.on ? spoken : draft);
    ringEl = el.querySelector('.ring');
    nodes = ringEl ? [...ringEl.children] : [];
    placeRing(lastT);
  }
  let quiet = false;

  /** 離開畫面前，打字框裡的字送出；還在收音就停下來，停止後送出 */
  function flush() {
    if (!asset) return;
    if (rec.on) rec.stop();
    else if (step === 'observe') sendTyped();
  }

  function onSubmit(ev) {
    ev.preventDefault();
    const f = ev.target;
    const notes = store.notes(asset.id);
    if (f.dataset.form === 'say') {
      if (rec.on) { rec.stop(); return; }
      sendTyped();
      render();
      el.querySelector('.say textarea').focus();
    } else if (f.dataset.form === 'link') {
      const like = f.like.value.trim().replace(/^像/, '');
      if (!like) { f.like.focus(); return; }
      const note = notes.find((n) => n.id === f.dataset.note);
      const link = { id: uid(), like };
      note.links.push(link);
      const project = store.project(asset.id);
      if (!project.pick) project.pick = link.id;
      hint = null;
      store.save();
      render();
      const again = el.querySelector(`.link-form[data-note="${note.id}"] input`);
      if (again) again.focus();
    }
  }

  function onClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('mic' in d) {
      if (rec.on) { rec.stop(); return; }
      // 打到一半的字先送出，再開始收音
      sendTyped();
      listening = { assetId: asset.id, angle };
      spoken = '';
      awake();
      rec.start();
      return;
    }
    if ('askNext' in d) {
      asked[angle] = (asked[angle] || 0) + 1;
      const { q } = questionOf();
      el.querySelector('.prompt .ask-q').textContent = q;
      el.querySelector('.say textarea').setAttribute('aria-label', q);
      return;
    }
    const notes = store.notes(asset.id);
    const project = store.project(asset.id);
    if (d.hint) { nextHint(d.hint); return; }
    if (d.pick) { project.pick = d.pick; store.save(); render(); return; }
    if (d.pose) { project.pose = d.pose; store.save(); setModel(); render(); return; }
    if (d.delNote) {
      const i = notes.findIndex((n) => n.id === d.delNote);
      if (i >= 0) {
        if (notes[i].links.some((l) => l.id === project.pick)) project.pick = null;
        notes.splice(i, 1);
      }
      store.save(); render(); return;
    }
    if (d.delLink) {
      const note = notes.find((n) => n.id === d.note);
      note.links = note.links.filter((l) => l.id !== d.delLink);
      if (project.pick === d.delLink) project.pick = null;
      store.save(); render();
    }
  }

  function onKey(ev) {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      if (ev.target.matches('.say textarea')) { ev.preventDefault(); ev.target.form.requestSubmit(); }
      if (ev.target.matches('.note-text')) { ev.preventDefault(); ev.target.blur(); }
    }
  }

  function onInput(ev) {
    if (ev.target.matches('.say textarea')) awake();
  }

  function onEsc(ev) {
    if (ev.key !== 'Escape' || ev.isComposing || !angle) return;
    if (document.activeElement && document.activeElement.matches('.note-text')) document.activeElement.blur();
    go(ringHash());
  }

  function onBlur(ev) {
    const t = ev.target;
    if (quiet || !t.dataset) return;
    if (!t.dataset.edit) return;
    const note = store.notes(asset.id).find((n) => n.id === t.dataset.edit);
    if (!note) return;
    const text = t.textContent.trim();
    if (text) { note.text = text; store.save(); } else { t.textContent = note.text; }
  }

  /* ---------- 旋轉與縮放 ---------- */

  function onDown(ev) {
    stage.canvas.setPointerCapture(ev.pointerId);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    touched = true;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
    stage.canvas.style.cursor = 'grabbing';
  }

  function onMove(ev) {
    const p = pointers.get(ev.pointerId);
    if (!p) return;
    const dx = ev.clientX - p.x;
    const dy = ev.clientY - p.y;
    p.x = ev.clientX;
    p.y = ev.clientY;
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      zoom = clamp(pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), 0.5, 2.4);
      place(true);
      return;
    }
    spin.rotation.y += dx * 0.01;
    tilt.rotation.x = clamp(tilt.rotation.x + dy * 0.008, -0.5, 1.3);
  }

  function onUp(ev) {
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) stage.canvas.style.cursor = 'grab';
  }

  function onWheel(ev) {
    ev.preventDefault();
    zoom = clamp(zoom * (ev.deltaY > 0 ? 0.92 : 1.08), 0.5, 2.4);
    place(true);
  }

  return {
    update(dt, t) {
      lastT = t;
      if (!touched && !stage.reduced) spin.rotation.y += dt * 0.25;

      const k = 1 - Math.exp(-dt * 9);
      cur.x += (target.x - cur.x) * k;
      cur.y += (target.y - cur.y) * k;
      cur.size += (target.size - cur.size) * k;
      if (fade < 1) {
        // 影子不透明，淡入用「從背景色變到影子色」來做，重疊的零件才不會疊出深色
        fade = Math.min(fade + dt / FADE_IN, 1);
        shadowMat.color.copy(stage.scene.background).lerp(SHADOW, fade);
      }
      apply();

      if (ringEl && !stage.reduced) {
        open = Math.min(open + dt / 0.7, 1);
        const held = drag || ringEl.matches(':hover') || ringEl.contains(document.activeElement);
        if (!held) phase += dt * TURN;
        placeRing(t);
      }

      // 一段時間沒說話，讓一個還空著的角度亮一下
      if (ringEl && step === 'observe' && !angle && !rec.on) {
        idle += dt;
        if (idle > NUDGE && !ringEl.querySelector('.nudge')) {
          const empty = ringEl.querySelector('.node.dim');
          if (empty) empty.classList.add('nudge');
        }
      }
    },
    resize: () => place(true),
    enter(a, s, yaw, ang) {
      const same = asset && asset.id === a.id && root.visible;
      if (same) flush();
      const wasRing = same && !angle;
      asset = a;
      step = s;
      if ((ang || null) !== angle || !same) hint = null;
      angle = ang || null;
      if (!angle && !wasRing) open = stage.reduced ? 1 : 0;
      idle = 0;
      if (!same) {
        draft = '';
        landing.clear();
        zoom = 1;
        touched = false;
        tilt.rotation.x = 0.32;
        spin.rotation.y = yaw ?? 0.5;
        setModel();
        stage.resetLook();
        fade = stage.reduced ? 1 : 0;
        shadowMat.color.copy(fade ? SHADOW : stage.scene.background);
        stage.flat();
        root.visible = true;
        const c = stage.canvas;
        c.style.cursor = 'grab';
        c.addEventListener('pointerdown', onDown);
        c.addEventListener('pointermove', onMove);
        c.addEventListener('pointerup', onUp);
        c.addEventListener('pointercancel', onUp);
        c.addEventListener('wheel', onWheel, { passive: false });
        el.addEventListener('submit', onSubmit);
        el.addEventListener('click', onClick);
        el.addEventListener('keydown', onKey);
        el.addEventListener('input', onInput);
        el.addEventListener('focusout', onBlur);
        el.addEventListener('pointerdown', onChipDown);
        document.addEventListener('keydown', onEsc);
      }
      render();
      place(!same);
    },
    leave() {
      flush();
      endDrag();
      root.visible = false;
      pointers.clear();
      const c = stage.canvas;
      c.style.cursor = '';
      c.removeEventListener('pointerdown', onDown);
      c.removeEventListener('pointermove', onMove);
      c.removeEventListener('pointerup', onUp);
      c.removeEventListener('pointercancel', onUp);
      c.removeEventListener('wheel', onWheel);
      el.removeEventListener('submit', onSubmit);
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('input', onInput);
      el.removeEventListener('focusout', onBlur);
      el.removeEventListener('pointerdown', onChipDown);
      document.removeEventListener('keydown', onEsc);
      el.innerHTML = '';
      ringEl = null;
      nodes = [];
    },
  };
}
