import { getAsset } from './models/index.js';
import { store, uid, esc } from './store.js';
import { captureScene, newScene, canPeek } from './scene.js';
import { thumb } from './thumbs.js';
import { findSpots } from './spots.js';
import { createRecognizer, speechSupported } from './speech.js';
import { ICON } from './icons.js';

/**
 * 發現：擺完場景後再看一次。畫面裡動過的地方（靠在一起、變大變小、拿著、倒下來）標在圖上，
 * 學生選一處，對著它說「這樣擺起來，又像什麼」。說出來的句子存在 project.finds，寫作頁排在最前面。
 */
export function createFind(stage, { el }) {
  let asset = null;
  let project = null;
  let image = '';
  let eyeImage = '';
  let spots = [];
  let marks = {};      // 每個物件在圖上的位置（0–1）
  let open = 'all';
  let spoken = '';
  let heardAt = 'all'; // 開始收音時選的那一處

  const spotOf = (key) => spots.find((s) => s.key === key);
  // 場景改過以後對不上的句子，歸回整個畫面
  const keyOf = (f) => (spotOf(f.spot) ? f.spot : 'all');
  const findsOf = (key) => project.finds.filter((f) => keyOf(f) === key);
  const shown = () => (spotOf(open)?.kind === 'eye' && eyeImage ? eyeImage : image);

  function add(text, spot = open) {
    const t = text.trim();
    if (!t) return;
    project.finds.push({ id: uid(), spot, text: t });
    store.save();
  }

  const rec = createRecognizer({
    onInterim(text) {
      const ta = el.querySelector('.say textarea');
      if (rec.on && ta) ta.value = spoken + text;
    },
    onFinal(text) { spoken += text; },
    onState(on) {
      if (!on) { add(spoken, heardAt); spoken = ''; }
      if (asset) render();
    },
  });

  /** 看點的小圖：兩個東西照實際大小的比例放 */
  function figure(spot) {
    if (!spot.parts.length) return `<img class="spot-shot" src="${image}" alt="">`;
    if (spot.kind === 'eye') return `<img class="spot-shot" src="${eyeImage}" alt="">`;
    const max = Math.max(...spot.parts.map((p) => p.size));
    return spot.parts.map((p) => {
      const k = Math.max(0.42, Math.min(1, p.size / max));
      const grow = spot.kind === 'big' ? ' grow' : spot.kind === 'small' ? ' shrink' : spot.kind === 'tilt' ? ' tilt' : '';
      return `<img class="spot-thumb${grow}" style="--k:${k.toFixed(2)}" src="${thumb(p.assetId, p.pose)}" alt="">`;
    }).join('');
  }

  const title = (spot) => (spot.parts.length && spot.kind !== 'eye' ? `${spot.parts.map((p) => p.name).join('、')}　${spot.label}` : spot.label);

  /** 看點在圖上的位置：幾個物件取中間；疊到別的看點就往右挪開 */
  function place() {
    const used = [];
    spots.forEach((s) => {
      s.at = null;
      if (!s.parts.length || s.kind === 'eye') return;
      const pts = s.parts.map((p) => marks[p.uid]).filter(Boolean);
      if (!pts.length) return;
      let x = pts.reduce((n, p) => n + p[0], 0) / pts.length;
      const y = pts.reduce((n, p) => n + p[1], 0) / pts.length;
      while (used.some((u) => Math.hypot(u[0] - x, (u[1] - y) * 0.6) < 0.05)) x += 0.055;
      s.at = [Math.min(0.97, Math.max(0.03, x)), Math.min(0.95, Math.max(0.05, y))];
      used.push(s.at);
    });
  }

  function render() {
    const spot = spotOf(open) || spots[0];
    const main = shown() === image;
    const mic = speechSupported ? `
          <button type="button" class="mic${rec.on ? ' on' : ''}" data-mic aria-pressed="${rec.on}" aria-label="${rec.on ? '停止' : '說'}" title="${rec.on ? '停止' : '說'}">${rec.on ? ICON.stop : ICON.mic}</button>` : '';
    el.innerHTML = `
      <div class="write find">
        <div class="write-left">
          <div class="find-frame">
            <img src="${shown()}" alt="${esc(asset.name)}">
            ${main ? spots.filter((s) => s.at).map((s) => `
            <button type="button" class="dot${s.key === open ? ' on' : ''}${findsOf(s.key).length ? ' has' : ''}" style="left:${(s.at[0] * 100).toFixed(1)}%;top:${(s.at[1] * 100).toFixed(1)}%" data-spot="${esc(s.key)}" aria-pressed="${s.key === open}" aria-label="${esc(title(s))}" title="${esc(title(s))}"></button>`).join('') : ''}
          </div>
          ${spots.length > 1 ? `
          <div class="spots" role="radiogroup" aria-label="發現">
            ${spots.map((s) => `
            <button type="button" class="spot${findsOf(s.key).length ? ' has' : ''}" role="radio" aria-checked="${s.key === open}" data-spot="${esc(s.key)}" aria-label="${esc(title(s))}" title="${esc(title(s))}">${figure(s)}</button>`).join('')}
          </div>` : ''}
        </div>
        <div class="write-right">
          <p class="ask-q">${esc(spot.q)}</p>
          <form class="say${rec.on ? ' live' : ''}" data-form="find">${mic}
            <textarea name="text" rows="1" placeholder="像…" aria-label="${esc(spot.q)}"${rec.on ? ' readonly' : ''}></textarea>
            <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
          </form>
          ${project.finds.length ? `<ul class="finds">${project.finds.map((f) => `
            <li${keyOf(f) === open ? ' class="here"' : ''}><button type="button" class="find-text" data-spot="${esc(keyOf(f))}">${esc(f.text)}</button><button type="button" class="icon-btn ghost" data-del="${f.id}" aria-label="刪除" title="刪除">${ICON.close}</button></li>`).join('')}</ul>` : ''}
          <a class="btn solid find-next" href="#/a/${asset.id}/write">寫作</a>
        </div>
      </div>`;
  }

  function focusSay() {
    const ta = el.querySelector('.say textarea');
    if (ta) ta.focus({ preventScroll: true });
  }

  function sendTyped() {
    const ta = el.querySelector('.say textarea');
    if (ta && !rec.on) add(ta.value);
  }

  function onSubmit(ev) {
    ev.preventDefault();
    if (rec.on) { rec.stop(); return; }
    sendTyped();
    render();
    focusSay();
  }

  function onKey(ev) {
    // Enter 送出，Shift+Enter 換行；選字中的 Enter 留給輸入法
    if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || !ev.target.matches('.say textarea')) return;
    ev.preventDefault();
    ev.target.form.requestSubmit();
  }

  function onClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('mic' in d) {
      if (rec.on) { rec.stop(); return; }
      sendTyped();
      spoken = '';
      heardAt = open;
      rec.start();
      return;
    }
    if (d.spot) {
      if (d.spot === open) return;
      if (rec.on) rec.stop();
      else sendTyped();
      open = d.spot;
      render();
      return;
    }
    if (d.del) {
      project.finds = project.finds.filter((f) => f.id !== d.del);
      store.save();
      render();
    }
  }

  return {
    enter(a) {
      asset = a;
      project = store.project(a.id);
      if (!project.scene) project.scene = newScene(a.id, project.pose);
      if (!project.finds) project.finds = [];
      // 先畫一次，疊放的高度才會寫回場景資料
      marks = {};
      image = captureScene(stage, project.scene, 960, { marks });
      const from = project.scene.objects.find((o) => o.uid === project.scene.eye && canPeek(o));
      eyeImage = from ? captureScene(stage, project.scene, 960, { eye: from.uid }) : '';
      spots = findSpots(project.scene, { assetOf: getAsset, eye: from ? from.uid : null });
      place();
      open = 'all';
      spoken = '';
      render();
      el.addEventListener('submit', onSubmit);
      el.addEventListener('keydown', onKey);
      el.addEventListener('click', onClick);
    },
    leave() {
      if (rec.on) rec.stop();
      else sendTyped();
      el.removeEventListener('submit', onSubmit);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('click', onClick);
      asset = null;
      el.innerHTML = '';
    },
  };
}
