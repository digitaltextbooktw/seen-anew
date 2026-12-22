import { getAsset } from './models/index.js';
import { store, uid, esc } from './store.js';
import { createSceneView, newScene } from './scene.js';
import { findSpots } from './spots.js';
import { createRecognizer, speechSupported } from './speech.js';
import { ICON } from './icons.js';

/**
 * 發現：擺完場景後再看一次。場景是活的，選「整個畫面」或其中一個物件，鏡頭滑過去對準它；
 * 面板帶出這個物件先前的觀察和聯想，問「這樣擺起來，又像什麼」。
 * 說出來的句子存在 project.finds，寫作頁排在最前面。
 */
export function createFind(stage, { el }) {
  const view = createSceneView(stage);
  let asset = null;
  let project = null;
  let tabs = [];       // [{ key, name, uids, assetIds, asks: [{ q, uids }] }]
  let open = 'all';
  let asked = {};      // 每一頁問到第幾句
  let spoken = '';
  let heardAt = 'all'; // 開始收音時選的那一頁
  let down = null;

  const tabOf = (key) => tabs.find((t) => t.key === key);
  // 場景改過以後對不上的句子，歸回整個畫面
  const keyOf = (f) => (tabOf(f.spot) ? f.spot : 'all');
  const askOf = (tab) => tab.asks[(asked[tab.key] || 0) % tab.asks.length];

  function buildTabs() {
    const objects = project.scene.objects.filter((o) => getAsset(o.assetId));
    const spots = findSpots(project.scene, { assetOf: getAsset });
    const nameOf = (o) => (o.as || '').trim() || getAsset(o.assetId).name;
    const heldIds = (o) => Object.values(o.held || {}).filter(Boolean).map((h) => h.assetId);
    const ask = (s) => ({ q: s.q, uids: [...new Set(s.parts.map((p) => p.uid))] });
    // 物件那一頁鏡頭只對準它自己；兩個東西的關係在整個畫面那一頁才一起入鏡
    const pairs = spots.filter((s) => s.parts.length > 1);
    tabs = [{
      key: 'all', name: '整個畫面', uids: null,
      assetIds: [...new Set(objects.flatMap((o) => [o.assetId, ...heldIds(o)]))],
      asks: [{ q: spots[0].q, uids: null }, ...pairs.map(ask)],
    }];
    objects.forEach((o) => {
      const mine = spots.filter((s) => s.parts.some((p) => p.uid === o.uid));
      tabs.push({
        key: `o:${o.uid}`, name: nameOf(o), uids: [o.uid],
        assetIds: [...new Set([o.assetId, ...heldIds(o)])],
        asks: mine.length ? mine.map((s) => ({ q: s.q, uids: [o.uid] })) : [{ q: `現在的${nameOf(o)}，又像什麼？哪裡像？`, uids: [o.uid] }],
      });
    });
  }

  /** 這一頁的物件先前留下的觀察（obs）和聯想（like） */
  function chipsOf(tab) {
    const out = [];
    const seen = new Set();
    const push = (text, kind) => { if (text && !seen.has(text)) { seen.add(text); out.push({ text, kind }); } };
    tab.assetIds.forEach((id) => {
      (store.data.notes[id] || []).forEach((n) => {
        push(n.text.trim().replace(/[。，、！？；：.,!?;:\s]+$/, ''), 'obs');
        n.links.forEach((l) => push(`像${l.like}`, 'like'));
      });
    });
    return out;
  }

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
      if (asset) renderPanel();
    },
  });

  /** 面板以外、上下列之間的區域留給場景，鏡頭把目標擺在這一塊中間 */
  function layout() {
    const panel = el.querySelector('.find-panel');
    if (!panel) return;
    const r = panel.getBoundingClientRect();
    // 上下列的高度照 app.css 的 --top、--bottom（進場時步驟列還沒顯示，量不到）
    const css = getComputedStyle(document.documentElement);
    const top = parseFloat(css.getPropertyValue('--top')) || 76;
    const bottom = parseFloat(css.getPropertyValue('--bottom')) || 64;
    const strip = 76; // 選單那一列
    const side = r.left > stage.W * 0.3;
    const x1 = side ? r.left : stage.W;
    const y1 = (side ? stage.H - bottom : r.top) - strip;
    el.style.setProperty('--free', `${x1}px`);
    el.style.setProperty('--free-bottom', `${stage.H - y1 - strip}px`);
    view.setFree({ x: 0, y: top / stage.H, w: x1 / stage.W, h: Math.max(80, y1 - top) / stage.H });
  }

  function moveThumb() {
    const on = el.querySelector('.find-tabs [aria-checked="true"]');
    const thumb = el.querySelector('.find-tabs i');
    if (!on || !thumb) return;
    thumb.style.width = `${on.offsetWidth}px`;
    thumb.style.transform = `translateX(${on.offsetLeft}px)`;
    on.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: stage.reduced ? 'auto' : 'smooth' });
  }

  function renderTabs() {
    el.querySelector('.find-tabs').innerHTML = `<i aria-hidden="true"></i>${tabs.map((t) => `
      <button type="button" role="radio" aria-checked="${t.key === open}" data-tab="${esc(t.key)}">${esc(t.name)}</button>`).join('')}`;
    moveThumb();
  }

  function renderPanel(fresh) {
    const tab = tabOf(open);
    const ask = askOf(tab);
    const chips = chipsOf(tab);
    const mic = speechSupported ? `
        <button type="button" class="mic${rec.on ? ' on' : ''}" data-mic aria-pressed="${rec.on}" aria-label="${rec.on ? '停止' : '說'}" title="${rec.on ? '停止' : '說'}">${rec.on ? ICON.stop : ICON.mic}</button>` : '';
    el.querySelector('.find-panel').innerHTML = `
      <div class="find-body${fresh ? ' fresh' : ''}">
        <div class="prompt">
          <p class="ask-q">${esc(ask.q)}</p>
          ${tab.asks.length > 1 ? `<button type="button" class="icon-btn" aria-label="換一題" title="換一題" data-ask-next>${ICON.shuffle}</button>` : ''}
        </div>
        ${chips.length ? `<div class="chips" aria-label="${esc(tab.name)}的紀錄">${chips.map((c) => `<button type="button" class="chip ${c.kind}" data-insert="${esc(c.text)}">${esc(c.text)}</button>`).join('')}</div>` : ''}
      </div>
      <form class="say${rec.on ? ' live' : ''}" data-form="find">${mic}
        <textarea name="text" rows="1" placeholder="像…" aria-label="${esc(ask.q)}"${rec.on ? ' readonly' : ''}></textarea>
        <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
      </form>
      ${project.finds.length ? `<ul class="finds">${project.finds.map((f) => `
        <li${keyOf(f) === open ? ' class="here"' : ''}><button type="button" class="find-text" data-tab="${esc(keyOf(f))}">${esc(f.text)}</button><button type="button" class="icon-btn ghost" data-del="${f.id}" aria-label="刪除" title="刪除">${ICON.close}</button></li>`).join('')}</ul>` : ''}
      <a class="btn solid find-next" href="#/a/${asset.id}/write">寫作</a>`;
  }

  function sendTyped() {
    const ta = el.querySelector('.say textarea');
    if (ta && !rec.on) add(ta.value);
  }

  function select(key) {
    if (key === open || !tabOf(key)) return;
    if (rec.on) rec.stop();
    else sendTyped();
    open = key;
    el.querySelectorAll('.find-tabs button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tab === open)));
    moveThumb();
    renderPanel(true);
    view.focus(askOf(tabOf(open)).uids);
  }

  function onSubmit(ev) {
    ev.preventDefault();
    if (rec.on) { rec.stop(); return; }
    sendTyped();
    renderPanel();
    el.querySelector('.say textarea').focus({ preventScroll: true });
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
    if (d.tab) { select(d.tab); return; }
    if ('askNext' in d) {
      const typed = el.querySelector('.say textarea').value;
      asked[open] = (asked[open] || 0) + 1;
      renderPanel(true);
      el.querySelector('.say textarea').value = typed;
      view.focus(askOf(tabOf(open)).uids);
      return;
    }
    if (d.insert) {
      const ta = el.querySelector('.say textarea');
      if (rec.on) return;
      ta.setRangeText(d.insert, ta.selectionStart ?? ta.value.length, ta.selectionEnd ?? ta.value.length, 'end');
      ta.focus({ preventScroll: true });
      return;
    }
    if (d.del) {
      project.finds = project.finds.filter((f) => f.id !== d.del);
      store.save();
      renderPanel();
    }
  }

  // 直接按場景裡的東西，等於選它那一頁；按空地回到整個畫面
  function onDown(ev) { down = { x: ev.clientX, y: ev.clientY }; }
  function onUp(ev) {
    if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 8) { down = null; return; }
    down = null;
    const hit = view.pick(ev);
    select(hit ? `o:${hit}` : 'all');
  }
  function onHover(ev) {
    stage.canvas.style.cursor = view.pick(ev) ? 'pointer' : '';
  }

  return {
    keepsLook: true,
    update(dt) { view.update(dt); },
    resize() { layout(); moveThumb(); },
    enter(a) {
      asset = a;
      project = store.project(a.id);
      if (!project.scene) project.scene = newScene(a.id, project.pose);
      if (!project.finds) project.finds = [];
      open = 'all';
      asked = {};
      spoken = '';
      el.innerHTML = '<div class="find-tabs" role="radiogroup" aria-label="發現"></div><section class="panel find-panel"></section>';
      // 先把場景擺好，疊放的高度才會寫回場景資料，再認看點
      view.enter(project.scene);
      buildTabs();
      renderPanel();
      layout();
      renderTabs();
      view.focus(null, true);
      el.addEventListener('submit', onSubmit);
      el.addEventListener('keydown', onKey);
      el.addEventListener('click', onClick);
      const c = stage.canvas;
      c.addEventListener('pointerdown', onDown);
      c.addEventListener('pointerup', onUp);
      c.addEventListener('pointermove', onHover);
    },
    leave() {
      if (rec.on) rec.stop();
      else sendTyped();
      el.removeEventListener('submit', onSubmit);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('click', onClick);
      const c = stage.canvas;
      c.style.cursor = '';
      c.removeEventListener('pointerdown', onDown);
      c.removeEventListener('pointerup', onUp);
      c.removeEventListener('pointermove', onHover);
      view.leave();
      asset = null;
      el.innerHTML = '';
    },
  };
}
