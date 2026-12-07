import * as THREE from 'three';
import { buildAsset, defaultPose } from './models/index.js';
import { ANGLES, linkHints } from './data/prompts.js';
import { store, uid, esc } from './store.js';
import { thumb } from './thumbs.js';
import { ICON } from './icons.js';
import { shadowMaterial, fillShadow, castOnFloor } from './shadow.js';
import { validateRecipe, presetRecipe, hasFeatures } from './transforms/rules.js';
import { apiState, refreshSession, login, logout, generateRecipe } from './transforms/client.js';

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

/** 環狀畫面裡物件的位置與大小；素材庫的點選動畫以這裡為終點 */
export function ringPose(stage) {
  const narrow = stage.W < 760;
  return { x: 0, y: narrow ? 0.6 : 0.1, size: narrow ? 2.1 : 3.2 };
}

const angleOf = (id) => ANGLES.find((a) => a.id === id);
/** 紀錄前的小標：只有一句的角度不標；舊資料的來源對不上現在的切換鈕也不標 */
const tagOf = (a, id) => (a.asks.length > 1 ? a.asks.find((x) => x.id === id)?.name : '') || '';

export function createObserve(stage, { el, go }) {
  const root = new THREE.Group();
  root.visible = false;
  stage.scene.add(root);

  const holder = new THREE.Group();
  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  const shadow = new THREE.Group();
  tilt.add(spin);
  holder.add(tilt, shadow);
  root.add(holder);

  let asset = null;
  let transformMessage = '';
  const pendingTransforms = new Map();
  refreshSession().then(() => {
    if (!root.visible) return;
    const waiting = store.pickedLink(asset.id);
    if (apiState.enabled && apiState.signedIn && waiting && !waiting.transform && !pendingTransforms.has(waiting.id)) void transformWithAI(waiting);
    else render();
  });
  let step = 'observe';
  let angle = null; // null：環狀
  let source = 'seen';
  // source 是上次選的切換鈕；換到沒有這個鈕的角度，就用該角度的第一句
  const askOf = (a) => a.asks.find((x) => x.id === source) || a.asks[0];
  const noteSource = () => askOf(angleOf(angle)).id;
  let hint = null; // 聯想提示：{ note, i }，把「像…」換成第 i 句問句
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

  function setModel() {
    if (model) {
      spin.remove(model);
      model.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const p = store.project(asset.id);
    model = buildAsset(asset.id, p.pose || defaultPose(asset), { transform: step === 'link' ? store.pickedLink(asset.id)?.transform : undefined });
    model.position.y = -model.userData.h / 2;
    spin.add(model);
    fillShadow(shadow, model, shadowMat);
  }

  /* ---------- 物件位置 ---------- */

  function apply() {
    holder.position.set(cur.x, cur.y, 0);
    const fit = Math.max(1, model?.userData.h || 1, (model?.userData.r || 0.5) * 2);
    holder.scale.setScalar(cur.size / fit);
    // 轉到平視或從下面看時，地面只剩一條線或在物件上方，不畫影子
    shadow.visible = !!model && tilt.rotation.x > 0.02;
    if (shadow.visible) castOnFloor(shadow, floorOf(_floor, tilt, model, 0.004));
  }

  function place(snap) {
    const narrow = stage.W < 760;
    if (angle) {
      target.x = narrow ? 0 : -stage.viewW * 0.2;
      target.y = narrow ? 2.6 : 0.1;
      target.size = (narrow ? 2.3 : 4.0) * zoom;
    } else {
      const p = ringPose(stage);
      target.x = p.x;
      target.y = p.y;
      target.size = p.size * zoom;
    }
    if (snap === true || stage.reduced) Object.assign(cur, target);
    apply();
    placeRing(0);
  }

  function placeRing(t) {
    if (!ringEl) return;
    const narrow = stage.W < 760;
    const c = stage.toScreen(target.x, target.y, 0);
    const e = easeOut(open);
    const rx = (narrow ? stage.W * 0.36 : Math.min(stage.W * 0.34, 480)) * e;
    const ry = (narrow ? stage.H * 0.25 : Math.min(stage.H * 0.3, 290)) * e;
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
          const dim = step === 'link' && !own.length;
          // 聯想步驟顯示這個角度的聯想數，看得出聯想集中在哪幾個角度
          const n = step === 'link' ? own.reduce((sum, x) => sum + x.links.length, 0) : own.length;
          const href = `#/a/${asset.id}/${dim ? 'observe' : step}/${a.id}`;
          return `<a class="node${n ? ' has' : ''}${dim ? ' dim' : ''}" href="${href}">${a.name}${n ? `<span class="num">${n}</span>` : ''}</a>`;
        }).join('')}
      </nav>`;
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

  /* ---------- 填寫 ---------- */

  function renderFocus(notes, project) {
    const current = angleOf(angle);
    const ask = askOf(current);
    const list = notes.filter((n) => n.angle === angle);

    const entry = step === 'observe' ? `
      <form class="entry" data-form="note">
        <div class="field">
          ${current.asks.length > 1 ? `<div class="stem" role="radiogroup" aria-label="${current.name}">
            ${current.asks.map((s) => `<button type="button" role="radio" aria-checked="${ask.id === s.id}" data-source="${s.id}">${s.name}</button>`).join('')}
          </div>` : ''}
          <textarea name="text" rows="2" placeholder="${esc(ask.q)}" aria-label="${esc(ask.q)}"></textarea>
        </div>
        <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
      </form>` : '';

    const rows = list.map((n) => {
      const links = step === 'link' ? `
        <ul class="links">
          ${n.links.map((l) => `
            <li class="link${project.pick === l.id ? ' picked' : ''}">
              <button type="button" class="radio" role="radio" aria-checked="${project.pick === l.id}" aria-label="${esc('像' + l.like)}" data-pick="${l.id}"></button>
              <span class="like">像${esc(l.like)}</span>${l.because ? `<span class="because">因為${esc(l.because)}</span>` : ''}
              <button type="button" class="icon-btn ghost del" aria-label="刪除" title="刪除" data-del-link="${l.id}" data-note="${n.id}">${ICON.close}</button>
            </li>`).join('')}
          <li>
            <form class="link-form" data-form="link" data-note="${n.id}">
              <button type="button" class="icon-btn" aria-label="換個方向" title="換個方向" data-hint="${n.id}">${ICON.shuffle}</button>
              <label><span>像</span><input name="like" maxlength="120" placeholder="${esc(likeHint(n.id))}" aria-label="像什麼" autocomplete="off"></label>
              <label><span>因為</span><input name="because" maxlength="240" placeholder="因為…" aria-label="哪裡像" autocomplete="off"></label>
              <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
            </form>
          </li>
        </ul>` : '';
      return `
        <li class="note">
          <div class="note-line">
            ${tagOf(current, n.source) ? `<span class="note-src">${tagOf(current, n.source)}</span>` : ''}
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
          <a class="icon-btn" href="${ringHash()}" aria-label="關閉" title="關閉">${ICON.close}</a>
        </header>
        ${entry}
        <ul class="notes">${rows}</ul>
        ${empty}
        ${step === 'link' ? renderTransform() : ''}
      </section>`;
  }

  function renderTransform() {
    // Keep successful transformations silent. No cards, accent colors or coaching copy.
    const link = store.pickedLink(asset.id);
    if (!link) return '';
    const recipe = validateRecipe(link.transform, asset.id);
    const busy = pendingTransforms.has(link.id);
    const message = busy ? '變身中…' : transformMessage || (recipe && !hasFeatures(recipe) ? '尚無對應造型' : !recipe && !apiState.enabled ? '未連線' : '');
    const lead = store.project(asset.id).scene?.objects.find(o => o.assetId === asset.id);
    const needsApply = recipe && lead && JSON.stringify(lead.transform || null) !== JSON.stringify(recipe);
    return `${message ? `<div class="transform-status" role="status" aria-live="polite">${esc(message)}${!busy && apiState.enabled && apiState.signedIn ? ' <button type="button" data-transform-ai="1">重試</button>' : ''}</div>` : ''}
      ${needsApply ? '<button type="button" class="transform-action" data-transform-scene="1">更新場景</button>' : ''}
      ${apiState.enabled && !apiState.signedIn ? `<form class="transform-login" data-form="transform-login"><input name="code" type="password" aria-label="班級碼" placeholder="班級碼" autocomplete="off" maxlength="128" required><button class="icon-btn" type="submit" aria-label="登入">${ICON.enter}</button></form>` : ''}
      ${apiState.signedIn && !apiState.localTest ? '<button type="button" class="transform-action" data-transform-logout="1">登出</button>' : ''}`;
  }

  function cancelTransform(link) {
    pendingTransforms.get(link.id)?.abort();
    pendingTransforms.delete(link.id);
  }
  async function transformWithAI(link) {
    const sourceId = asset.id;
    cancelTransform(link);
    const controller = new AbortController();
    pendingTransforms.set(link.id, controller);
    const timer = setTimeout(() => controller.abort(), 33000);
    transformMessage = ''; render();
    try {
      const recipe = await generateRecipe({ baseId: sourceId, like: link.like, because: link.because || '' }, controller.signal);
      if (pendingTransforms.get(link.id) !== controller || !store.notes(sourceId).some(n => n.links.includes(link))) return;
      link.transform = recipe;
      const saved = store.save();
      if (asset.id === sourceId && store.pickedLink(sourceId) === link) transformMessage = !saved ? '儲存失敗' : hasFeatures(recipe) ? '' : '尚無對應造型';
    } catch (error) {
      if (pendingTransforms.get(link.id) === controller && asset.id === sourceId && store.pickedLink(sourceId) === link) transformMessage = error.name === 'AbortError' ? '連線逾時' : error.name === 'TypeError' ? '連線失敗' : error.message;
    } finally {
      clearTimeout(timer);
      if (pendingTransforms.get(link.id) === controller) pendingTransforms.delete(link.id);
      if (root.visible && asset.id === sourceId) { setModel(); render(); }
    }
  }

  function render() {
    const context = `${asset.id}/${step}/${angle}`;
    const draftKey = e => `${e.form?.dataset.form}/${e.form?.dataset.note || e.form?.dataset.link || ''}/${e.name}`;
    const drafts = new Map();
    if (el.dataset.draftContext === context) el.querySelectorAll('input:not([type="password"]), textarea').forEach(e => {
      if (e.name) drafts.set(draftKey(e), { value: e.value, focus: document.activeElement === e, start: e.selectionStart, end: e.selectionEnd });
    });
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

    el.dataset.view = angle ? 'focus' : 'ring';
    el.innerHTML = (angle ? renderFocus(notes, project) : renderRing(notes)) + poses;
    el.dataset.draftContext = context;
    el.querySelectorAll('input:not([type="password"]), textarea').forEach(e => {
      const draft = drafts.get(draftKey(e));
      if (!draft) return;
      e.value = draft.value;
      if (draft.focus) { e.focus({ preventScroll: true }); e.setSelectionRange(draft.start, draft.end); }
    });
    ringEl = el.querySelector('.ring');
    nodes = ringEl ? [...ringEl.children] : [];
    placeRing(0);
  }

  /** 離開填寫畫面前，把還沒送出的文字存成紀錄 */
  function flush() {
    if (!asset || !angle) return;
    const ta = el.querySelector('.entry textarea');
    const text = ta ? ta.value.trim() : '';
    if (!text) return;
    store.notes(asset.id).push({ id: uid(), angle, text, source: noteSource(), links: [] });
    store.save();
  }

  async function onSubmit(ev) {
    ev.preventDefault();
    const f = ev.target;
    if (f.dataset.form === 'transform-login') {
      const code = f.code.value;
      f.code.value = '';
      f.querySelector('button').disabled = true;
      try {
        await login(code); transformMessage = '';
        if (root.visible) {
          const waiting = store.pickedLink(asset.id);
          if (waiting && !waiting.transform && !pendingTransforms.has(waiting.id)) void transformWithAI(waiting);
        }
      }
      catch (error) { transformMessage = error.message; }
      if (root.visible) render();
      return;
    }
    const notes = store.notes(asset.id);
    if (f.dataset.form === 'note') {
      const text = f.text.value.trim();
      if (!text) return;
      notes.push({ id: uid(), angle, text, source: noteSource(), links: [] });
      f.text.value = '';
      store.save();
      render();
      el.querySelector('.entry textarea').focus();
    } else if (f.dataset.form === 'link') {
      const like = f.like.value.trim().replace(/^像/, '');
      if (!like) { f.like.focus(); return; }
      const because = f.because.value.trim().replace(/^因為/, '');
      f.like.value = ''; f.because.value = '';
      const note = notes.find((n) => n.id === f.dataset.note);
      const link = { id: uid(), like, because };
      link.transform = presetRecipe({ baseId: asset.id, like, because });
      note.links.push(link);
      const project = store.project(asset.id);
      project.pick = link.id;
      transformMessage = '';
      hint = null;
      store.save();
      setModel();
      render();
      const again = el.querySelector(`.link-form[data-note="${note.id}"] input`);
      if (again) again.focus();
      if (!link.transform && apiState.enabled && apiState.signedIn) void transformWithAI(link);
    }
  }

  function setSource(id) {
    source = id;
    const { q } = askOf(angleOf(angle));
    el.querySelectorAll('.stem button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.source === id)));
    const ta = el.querySelector('.entry textarea');
    ta.placeholder = q;
    ta.setAttribute('aria-label', q);
    ta.focus();
  }

  async function onClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    const notes = store.notes(asset.id);
    const project = store.project(asset.id);
    const selectedLink = store.pickedLink(asset.id);
    if (d.transformLogout) {
      try { await logout(); transformMessage = ''; }
      catch (error) { transformMessage = error.message; }
      if (root.visible) render(); return;
    }
    if (selectedLink && d.transformAI) { void transformWithAI(selectedLink); return; }
    if (selectedLink && d.transformScene) {
      const lead = project.scene?.objects.find(o => o.assetId === asset.id);
      if (lead) {
        lead.transform = validateRecipe(selectedLink.transform, asset.id);
        lead.as = selectedLink.like.slice(0, 8);
        transformMessage = store.save() ? '' : '儲存失敗';
      } else transformMessage = '找不到物件';
      render(); return;
    }
    if (d.source) { setSource(d.source); return; }
    if (d.hint) { nextHint(d.hint); return; }
    if (d.pick) { project.pick = d.pick; transformMessage = ''; store.save(); setModel(); render(); return; }
    if (d.pose) { project.pose = d.pose; store.save(); setModel(); render(); return; }
    if (d.delNote) {
      const i = notes.findIndex((n) => n.id === d.delNote);
      if (i >= 0) {
        notes[i].links.forEach(cancelTransform);
        if (notes[i].links.some((l) => l.id === project.pick)) project.pick = null;
        notes.splice(i, 1);
      }
      store.save(); setModel(); render(); return;
    }
    if (d.delLink) {
      const note = notes.find((n) => n.id === d.note);
      const removed = note.links.find(l => l.id === d.delLink);
      if (removed) cancelTransform(removed);
      note.links = note.links.filter((l) => l.id !== d.delLink);
      if (project.pick === d.delLink) project.pick = null;
      store.save(); setModel(); render();
    }
  }

  function onKey(ev) {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      if (ev.target.matches('.entry textarea')) { ev.preventDefault(); ev.target.form.requestSubmit(); }
      if (ev.target.matches('.note-text')) { ev.preventDefault(); ev.target.blur(); }
    }
  }

  function onEsc(ev) {
    if (ev.key !== 'Escape' || ev.isComposing || !angle) return;
    if (document.activeElement && document.activeElement.matches('.note-text')) document.activeElement.blur();
    go(ringHash());
  }

  function onBlur(ev) {
    const t = ev.target;
    if (!t.dataset || !t.dataset.edit) return;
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
        const held = ringEl.matches(':hover') || ringEl.contains(document.activeElement);
        if (!held) phase += dt * TURN;
        placeRing(t);
      }
    },
    resize: () => place(true),
    enter(a, s, yaw, ang) {
      const same = asset && asset.id === a.id && root.visible;
      if (same) flush();
      const wasRing = same && !angle;
      asset = a;
      const changedStep = step !== s;
      step = s;
      if (same && changedStep) setModel();
      if ((ang || null) !== angle || !same) hint = null;
      angle = ang || null;
      if (!angle && !wasRing) open = stage.reduced ? 1 : 0;
      if (!same) {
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
        el.addEventListener('focusout', onBlur);
        document.addEventListener('keydown', onEsc);
      }
      render();
      place(!same);
      if (angle && step === 'observe') el.querySelector('.entry textarea').focus();
    },
    leave() {
      flush();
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
      el.removeEventListener('focusout', onBlur);
      document.removeEventListener('keydown', onEsc);
      el.innerHTML = '';
      ringEl = null;
      nodes = [];
    },
  };
}
