import * as THREE from 'three';
import { buildAsset, defaultPose } from './models/index.js';
import { ANGLES, SOURCES, LINK_HINTS } from './data/prompts.js';
import { store, uid, esc } from './store.js';
import { thumb } from './thumbs.js';
import { ICON } from './icons.js';

const shadowGeo = new THREE.CircleGeometry(1, 32);
const shadowMat = new THREE.MeshBasicMaterial({ color: '#ededed' });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TURN = (Math.PI * 2) / 90; // 環每 90 秒轉一圈
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

/** 環狀畫面裡物件的位置與大小；素材庫的點選動畫以這裡為終點 */
export function ringPose(stage) {
  const narrow = stage.W < 760;
  return { x: 0, y: narrow ? 0.6 : 0.1, size: narrow ? 2.1 : 3.2 };
}

const sourceName =(id) => (SOURCES.find((s) => s.id === id) || SOURCES[0]).name;

export function createObserve(stage, { el, go }) {
  const root = new THREE.Group();
  root.visible = false;
  stage.scene.add(root);

  const holder = new THREE.Group();
  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  tilt.add(spin);
  holder.add(tilt, shadow);
  root.add(holder);

  let asset = null;
  let step = 'observe';
  let angle = null; // null：環狀
  let source = 'seen';
  let hint = null; // 聯想提示：{ note, i }，把「像…」換成第 i 句問句
  let model = null;
  let zoom = 1;
  let touched = false;
  let phase = -1.9;
  let open = 1; // 環展開的進度 0→1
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
    model = buildAsset(asset.id, p.pose || defaultPose(asset));
    model.position.y = -model.userData.h / 2;
    spin.add(model);
  }

  /* ---------- 物件位置 ---------- */

  function apply() {
    holder.position.set(cur.x, cur.y, 0);
    holder.scale.setScalar(cur.size);
    shadow.position.set(0, -0.72, -3 / cur.size);
    shadow.scale.set(0.42, 0.06, 1);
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

  // 這個角度自己的問句排前面，接著是跨類別的問句
  const hintList = () => [...(LINK_HINTS[angle] || []), ...LINK_HINTS.common];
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
    const current = ANGLES.find((a) => a.id === angle);
    const list = notes.filter((n) => n.angle === angle);

    const entry = step === 'observe' ? `
      <form class="entry" data-form="note">
        <div class="field">
          <div class="stem" role="radiogroup" aria-label="來源">
            ${SOURCES.map((s) => `<button type="button" role="radio" aria-checked="${source === s.id}" data-source="${s.id}">${s.name}</button>`).join('')}
          </div>
          <textarea name="text" rows="2" placeholder="${esc(current[source])}" aria-label="${esc(current[source])}"></textarea>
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
              <label><span>像</span><input name="like" placeholder="${esc(likeHint(n.id))}" aria-label="像什麼" autocomplete="off"></label>
              <label><span>因為</span><input name="because" placeholder="因為…" aria-label="哪裡像" autocomplete="off"></label>
              <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
            </form>
          </li>
        </ul>` : '';
      return `
        <li class="note">
          <div class="note-line">
            <span class="note-src">${sourceName(n.source)}</span>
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

    el.dataset.view = angle ? 'focus' : 'ring';
    el.innerHTML = (angle ? renderFocus(notes, project) : renderRing(notes)) + poses;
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
    store.notes(asset.id).push({ id: uid(), angle, text, source, links: [] });
    store.save();
  }

  function onSubmit(ev) {
    ev.preventDefault();
    const f = ev.target;
    const notes = store.notes(asset.id);
    if (f.dataset.form === 'note') {
      const text = f.text.value.trim();
      if (!text) return;
      notes.push({ id: uid(), angle, text, source, links: [] });
      store.save();
      render();
      el.querySelector('.entry textarea').focus();
    } else if (f.dataset.form === 'link') {
      const like = f.like.value.trim().replace(/^像/, '');
      if (!like) { f.like.focus(); return; }
      const because = f.because.value.trim().replace(/^因為/, '');
      const note = notes.find((n) => n.id === f.dataset.note);
      const link = { id: uid(), like, because };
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

  function setSource(id) {
    source = id;
    const current = ANGLES.find((a) => a.id === angle);
    el.querySelectorAll('.stem button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.source === id)));
    const ta = el.querySelector('.entry textarea');
    ta.placeholder = current[id];
    ta.setAttribute('aria-label', current[id]);
    ta.focus();
  }

  function onClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    const notes = store.notes(asset.id);
    const project = store.project(asset.id);
    if (d.source) { setSource(d.source); return; }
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
      step = s;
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
