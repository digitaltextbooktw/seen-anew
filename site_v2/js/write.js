import { getAsset } from './models/index.js';
import { store, uid, esc } from './store.js';
import { captureScene, newScene } from './scene.js';

export function createWrite(stage, { el, go }) {
  let asset = null;
  let project = null;
  let image = '';
  let lastField = null;
  let full = false;

  /** 場景裡出現的素材：主角排最前面，手上拿的也算 */
  function sceneIds() {
    const ids = [asset.id];
    project.scene.objects.forEach((o) => {
      ids.push(o.assetId);
      Object.values(o.held || {}).forEach((h) => h && ids.push(h.assetId));
    });
    return [...new Set(ids)].filter((id) => getAsset(id));
  }

  function chips() {
    const out = [];
    sceneIds().forEach((id) => {
      (store.data.notes[id] || []).forEach((n) => {
        out.push(n.text);
        n.links.forEach((l) => out.push('像' + l.like));
      });
    });
    return [...new Set(out)];
  }

  function render() {
    const list = chips();
    el.innerHTML = `
      <div class="write">
        <div class="write-left">
          <a class="shot" href="#/a/${asset.id}/scene" aria-label="想像"><img src="${image}" alt="${esc(project.title || asset.name)}"></a>
          <div class="chips" aria-label="物件">${sceneIds().map((id) => `<button type="button" class="chip name" data-insert="${esc(getAsset(id).name)}">${esc(getAsset(id).name)}</button>`).join('')}</div>
          ${list.length ? `<div class="chips" aria-label="紀錄">${list.map((t) => `<button type="button" class="chip" data-insert="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
        </div>
        <div class="write-right">
          <input class="title-input" name="title" placeholder="標題" aria-label="標題" value="${esc(project.title)}" maxlength="24" autocomplete="off">
          <textarea class="text-input" name="text" placeholder="寫下這個畫面…" aria-label="描寫">${esc(project.text)}</textarea>
          <div class="write-foot">
            <span class="count">${[...project.text.replace(/\s/g, '')].length} 字</span>
            ${full ? '<span class="full" role="alert">儲存空間已滿</span><a class="btn" href="#/works">作品</a>' : ''}
            <button type="button" class="btn solid" data-done="1"${project.title.trim() && project.text.trim() ? '' : ' disabled'}>完成</button>
          </div>
        </div>
      </div>`;
  }

  function refreshFoot() {
    el.querySelector('.count').textContent = `${[...project.text.replace(/\s/g, '')].length} 字`;
    el.querySelector('[data-done]').disabled = !(project.title.trim() && project.text.trim());
  }

  function insert(field, text) {
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? field.value.length;
    field.setRangeText(text, start, end, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
  }

  function onInput(ev) {
    const t = ev.target;
    if (t.name === 'title') project.title = t.value;
    else if (t.name === 'text') project.text = t.value;
    else return;
    store.save();
    refreshFoot();
  }

  function onFocus(ev) {
    if (ev.target.name === 'title' || ev.target.name === 'text') lastField = ev.target.name;
  }

  function onClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.insert) {
      const field = el.querySelector(lastField === 'title' ? '.title-input' : '.text-input');
      insert(field, d.insert);
      return;
    }
    if (d.done) finish();
  }

  function finish() {
    const works = store.data.works;
    let work = works.find((w) => w.id === project.workId);
    const created = !work;
    if (!work) {
      work = { id: uid(), assetId: asset.id, createdAt: Date.now() };
      works.unshift(work);
      project.workId = work.id;
    }
    Object.assign(work, {
      title: project.title.trim(),
      text: project.text.trim(),
      scene: JSON.parse(JSON.stringify(project.scene)),
      thumb: image,
      updatedAt: Date.now(),
    });
    if (!store.save()) {
      // 存不進去就留在這一頁，剛建立的那筆收回
      if (created) { works.shift(); project.workId = null; }
      full = true;
      render();
      return;
    }
    go(`#/works/${work.id}`);
  }

  return {
    enter(a) {
      asset = a;
      project = store.project(a.id);
      if (!project.scene) project.scene = newScene(a.id, project.pose);
      image = captureScene(stage, project.scene, 960);
      full = false;
      lastField = 'text';
      render();
      el.addEventListener('input', onInput);
      el.addEventListener('focusin', onFocus);
      el.addEventListener('click', onClick);
    },
    leave() {
      el.removeEventListener('input', onInput);
      el.removeEventListener('focusin', onFocus);
      el.removeEventListener('click', onClick);
      el.innerHTML = '';
    },
  };
}

export { getAsset };
