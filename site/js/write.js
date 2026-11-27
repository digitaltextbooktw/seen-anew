import { getAsset } from './models/index.js';
import { store, uid, esc } from './store.js';
import { captureScene, newScene } from './scene.js';
import { ICON } from './icons.js';

export function createWrite(stage, { el, go }) {
  let asset = null;
  let project = null;
  let image = '';
  let adding = null;
  let lastField = null;

  function chips() {
    const ids = new Set([asset.id, ...project.scene.objects.map((o) => o.assetId)]);
    const out = [];
    ids.forEach((id) => {
      (store.data.notes[id] || []).forEach((n) => {
        out.push(n.text);
        n.links.forEach((l) => out.push('像' + l.like));
      });
    });
    return [...new Set(out)];
  }

  function row(key, name) {
    const words = project[key];
    return `
      <div class="word-row">
        <span class="word-name">${esc(name)}</span>
        ${words.map((w, i) => `<button type="button" class="chip" data-word="${esc(w)}">${esc(w)}</button><button type="button" class="chip-x" aria-label="${esc('刪除 ' + w)}" data-del="${key}:${i}">${ICON.close}</button>`).join('')}
        ${adding === key
          ? `<form class="word-form" data-key="${key}"><input name="w" aria-label="${esc(name)}" autocomplete="off" maxlength="12"><button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button></form>`
          : `<button type="button" class="icon-btn" aria-label="${esc('加入 ' + name)}" title="加入" data-adding="${key}">${ICON.plus}</button>`}
      </div>`;
  }

  function render() {
    const link = store.pickedLink(asset.id);
    const list = chips();
    el.innerHTML = `
      <div class="write">
        <div class="write-left">
          <a class="shot" href="#/a/${asset.id}/scene" aria-label="想像"><img src="${image}" alt="${esc(project.title || asset.name)}"></a>
          ${list.length ? `<div class="chips" aria-label="紀錄">${list.map((t) => `<button type="button" class="chip" data-insert="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
        </div>
        <div class="write-right">
          ${row('wordsA', asset.name)}
          ${row('wordsB', link ? link.like : '畫面')}
          <input class="title-input" name="title" placeholder="標題" aria-label="標題" value="${esc(project.title)}" maxlength="24" autocomplete="off">
          <textarea class="text-input" name="text" placeholder="寫下這個畫面…" aria-label="描寫">${esc(project.text)}</textarea>
          <div class="write-foot">
            <span class="count">${[...project.text.replace(/\s/g, '')].length} 字</span>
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

  function onSubmit(ev) {
    ev.preventDefault();
    const f = ev.target;
    const w = f.w.value.trim();
    const key = f.dataset.key;
    if (w) { project[key].push(w); store.save(); }
    adding = w ? key : null;
    render();
    const again = el.querySelector('.word-form input');
    if (again) again.focus();
  }

  function onKey(ev) {
    if (ev.key === 'Escape' && adding) { adding = null; render(); }
  }

  function onClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.adding) { adding = d.adding; render(); el.querySelector('.word-form input').focus(); return; }
    if (d.del) {
      const [key, i] = d.del.split(':');
      project[key].splice(Number(i), 1);
      store.save();
      render();
      return;
    }
    if (d.word) { insert(el.querySelector('.title-input'), d.word); return; }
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
    store.save();
    go(`#/works/${work.id}`);
  }

  return {
    enter(a) {
      asset = a;
      project = store.project(a.id);
      if (!project.scene) project.scene = newScene(a.id, project.pose);
      image = captureScene(stage, project.scene);
      adding = null;
      lastField = 'text';
      render();
      el.addEventListener('input', onInput);
      el.addEventListener('focusin', onFocus);
      el.addEventListener('submit', onSubmit);
      el.addEventListener('click', onClick);
      el.addEventListener('keydown', onKey);
    },
    leave() {
      el.removeEventListener('input', onInput);
      el.removeEventListener('focusin', onFocus);
      el.removeEventListener('submit', onSubmit);
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKey);
      el.innerHTML = '';
    },
  };
}

export { getAsset };
