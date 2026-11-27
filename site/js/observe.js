import * as THREE from 'three';
import { buildAsset, defaultPose } from './models/index.js';
import { ANGLES } from './data/prompts.js';
import { store, uid, esc } from './store.js';
import { thumb } from './thumbs.js';
import { ICON } from './icons.js';

const shadowGeo = new THREE.CircleGeometry(1, 32);
const shadowMat = new THREE.MeshBasicMaterial({ color: '#ededed' });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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
  let angle = ANGLES[0].id;
  let source = 'seen';
  let model = null;
  let zoom = 1;
  let touched = false;
  const pointers = new Map();
  let pinch = null;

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

  function place() {
    const narrow = stage.W < 760;
    const size = (narrow ? 2.3 : 4.0) * zoom;
    holder.position.set(narrow ? 0 : -stage.viewW * 0.2, narrow ? 2.6 : 0.1, 0);
    holder.scale.setScalar(size);
    shadow.position.set(0, -0.72, -3 / size);
    shadow.scale.set(0.42, 0.06, 1);
  }

  /* ---------- 紀錄欄 ---------- */

  function render() {
    const notes = store.notes(asset.id);
    const project = store.project(asset.id);
    const current = ANGLES.find((a) => a.id === angle);
    const list = notes.filter((n) => n.angle === angle);

    const tabs = ANGLES.map((a) => `
      <button type="button" role="tab" class="tab${a.id === angle ? ' on' : ''}${notes.some((n) => n.angle === a.id) ? ' has' : ''}"
        aria-selected="${a.id === angle}" data-angle="${a.id}">${a.name}</button>`).join('');

    const entry = step === 'observe' ? `
      <form class="entry" data-form="note">
        <textarea name="text" rows="2" placeholder="${esc(current.q)}" aria-label="${esc(current.q)}"></textarea>
        <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
      </form>
      <div class="seg" role="radiogroup" aria-label="來源">
        <button type="button" role="radio" aria-checked="${source === 'seen'}" class="${source === 'seen' ? 'on' : ''}" data-source="seen"><i class="dot full"></i>看到的</button>
        <button type="button" role="radio" aria-checked="${source === 'recalled'}" class="${source === 'recalled' ? 'on' : ''}" data-source="recalled"><i class="dot"></i>想起的</button>
      </div>` : '';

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
              <label><span>像</span><input name="like" placeholder="像…" aria-label="像什麼" autocomplete="off"></label>
              <label><span>因為</span><input name="because" placeholder="因為…" aria-label="哪裡像" autocomplete="off"></label>
              <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
            </form>
          </li>
        </ul>` : '';
      return `
        <li class="note">
          <div class="note-line">
            <i class="dot${n.source === 'seen' ? ' full' : ''}" title="${n.source === 'seen' ? '看到的' : '想起的'}"></i>
            <span class="note-text" contenteditable="plaintext-only" spellcheck="false" data-edit="${n.id}">${esc(n.text)}</span>
            <button type="button" class="icon-btn ghost del" aria-label="刪除" title="刪除" data-del-note="${n.id}">${ICON.close}</button>
          </div>
          ${links}
        </li>`;
    }).join('');

    const empty = step === 'link' && !list.length ? `
      <div class="empty"><p>尚無紀錄</p><a class="btn" href="#/a/${asset.id}/observe">觀察</a></div>` : '';

    const poses = asset.poses ? `
      <div class="poses" role="radiogroup" aria-label="姿勢">
        ${asset.poses.map((p) => {
          const on = (project.pose || defaultPose(asset)) === p.id;
          return `<button type="button" role="radio" aria-checked="${on}" class="pose${on ? ' on' : ''}" data-pose="${p.id}">
            <img src="${thumb(asset.id, p.id)}" alt=""><span>${p.name}</span></button>`;
        }).join('')}
      </div>` : '';

    el.innerHTML = `
      <section class="panel" aria-label="紀錄">
        <div class="tabs" role="tablist">${tabs}</div>
        ${entry}
        <ul class="notes">${rows}</ul>
        ${empty}
      </section>
      ${poses}`;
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
    const notes = store.notes(asset.id);
    const project = store.project(asset.id);
    if (d.angle) { angle = d.angle; render(); el.querySelector('.tab.on').focus(); return; }
    if (d.source) { source = d.source; render(); return; }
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
      place();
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
    place();
  }

  return {
    update(dt) {
      if (!touched && !stage.reduced) spin.rotation.y += dt * 0.25;
    },
    resize: place,
    setStep(s) { step = s; render(); },
    enter(a, s, yaw) {
      const same = asset && asset.id === a.id && root.visible;
      asset = a;
      step = s;
      if (!same) {
        zoom = 1;
        touched = false;
        tilt.rotation.x = 0.32;
        spin.rotation.y = yaw ?? 0.5;
        setModel();
        stage.resetLook();
        stage.flat();
        root.visible = true;
        place();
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
      }
      render();
    },
    leave() {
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
      el.innerHTML = '';
    },
  };
}
