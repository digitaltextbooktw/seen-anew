import { getAsset } from './models/index.js';
import { store, uid, esc } from './store.js';
import { captureScene, newScene, canPeek } from './scene.js';

export function createWrite(stage, { el, go }) {
  let asset = null;
  let project = null;
  let image = '';
  let eyeImage = '';   // 從物件的位置看出去的那一張
  let eyeName = '';
  let view = 'main';   // 'main' | 'eye'
  const shown = () => (view === 'eye' && eyeImage ? eyeImage : image);
  let lastField = null;
  let full = false;

  /** 場景裡出現的素材與名牌：主角排最前面，手上拿的也算 */
  function sceneItems() {
    const out = [];
    const add = (assetId, as) => {
      if (!getAsset(assetId)) return;
      const name = (as || '').trim();
      if (!out.some((x) => x.assetId === assetId && x.as === name)) out.push({ assetId, as: name });
    };
    project.scene.objects.forEach((o) => {
      add(o.assetId, o.as);
      Object.values(o.held || {}).forEach((h) => h && add(h.assetId, h.as));
    });
    if (!out.some((x) => x.assetId === asset.id)) add(asset.id, '');
    // 同一種素材已經有名牌時，沒填名牌的那一筆就不重複列
    return out
      .filter((x) => x.as || !out.some((y) => y.assetId === x.assetId && y.as))
      .sort((a, b) => (b.assetId === asset.id) - (a.assetId === asset.id));
  }

  const sceneIds = () => [...new Set(sceneItems().map((x) => x.assetId))];

  function nameChips() {
    const chip = (text, cls) => `<button type="button" class="chip ${cls}" data-insert="${esc(text)}">${esc(text)}</button>`;
    return sceneItems().map((x) => {
      const name = getAsset(x.assetId).name;
      return x.as ? `<span class="pair">${chip(name, 'name')}${chip(x.as, 'as')}</span>` : chip(name, 'name');
    }).join('');
  }

  function chips() {
    const out = [];
    sceneIds().forEach((id) => {
      (store.data.notes[id] || []).forEach((n) => {
        // 有聯想的觀察句只出現在整句裡：「蛋糕是三角形的，像披薩」
        if (!n.links.length) { out.push(n.text); return; }
        const text = n.text.trim().replace(/[。，、！？；：.,!?;:\s]+$/, '');
        n.links.forEach((l) => out.push(`${text}，像${l.like}`));
      });
    });
    return [...new Set(out)];
  }

  /** 擺完場景後說的新比喻，排在觀察紀錄前面 */
  const finds = () => [...new Set((project.finds || []).map((f) => f.text))];

  const findChips = () => finds().map((t) => `<button type="button" class="chip find" data-insert="${esc(t)}">${esc(t)}</button>`).join('');
  // 語音的句子離開發現頁後才修好字：只換這一排字塊，不動正在寫的文章
  function onFinds() {
    const row = el.querySelector('.chips[aria-label="發現"]');
    if (row) row.innerHTML = findChips();
  }

  function render() {
    const list = chips();
    el.innerHTML = `
      <div class="write">
        <div class="write-left">
          <a class="shot" href="#/a/${asset.id}/scene" aria-label="想像"><img src="${shown()}" alt="${esc(project.title || asset.name)}"></a>
          ${eyeImage ? `
          <div class="views" role="radiogroup" aria-label="視角">
            <button type="button" role="radio" aria-checked="${view === 'main'}" aria-label="全景" title="全景" data-view="main"><img src="${image}" alt=""></button>
            <button type="button" role="radio" aria-checked="${view === 'eye'}" aria-label="${esc(eyeName)}的視角" title="${esc(eyeName)}的視角" data-view="eye"><img src="${eyeImage}" alt=""></button>
          </div>` : ''}
          <div class="chips" aria-label="物件">${nameChips()}</div>
          ${finds().length ? `<div class="chips" aria-label="發現">${findChips()}</div>` : ''}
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
    if (d.view) {
      view = d.view;
      project.view = view;
      store.save();
      el.querySelector('.shot img').src = shown();
      el.querySelectorAll('.views button').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.view === view)));
      return;
    }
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
      thumb: shown(),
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
      const from = project.scene.objects.find((o) => o.uid === project.scene.eye && canPeek(o));
      eyeImage = from ? captureScene(stage, project.scene, 960, { eye: from.uid }) : '';
      eyeName = from ? from.as || getAsset(from.assetId).name : '';
      view = eyeImage && project.view === 'eye' ? 'eye' : 'main';
      full = false;
      lastField = 'text';
      render();
      el.addEventListener('input', onInput);
      el.addEventListener('focusin', onFocus);
      el.addEventListener('click', onClick);
      window.addEventListener('xsm:finds', onFinds);
    },
    leave() {
      el.removeEventListener('input', onInput);
      el.removeEventListener('focusin', onFocus);
      el.removeEventListener('click', onClick);
      window.removeEventListener('xsm:finds', onFinds);
      el.innerHTML = '';
    },
  };
}

export { getAsset };
