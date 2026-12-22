import { getAsset } from './models/index.js';
import { store, uid, esc } from './store.js';
import { createSceneView, newScene, canPeek } from './scene.js';
import { findSpots, interleave } from './spots.js';
import { apiState, refreshSession, findQuestions } from './api.js';
import { createRecognizer, speechSupported } from './speech.js';
import { ICON } from './icons.js';

/**
 * 發現：擺完場景後再看一次。場景是活的，選「整個畫面」或其中一個物件，鏡頭滑過去對準它；
 * 面板一次問一句：整體畫面、大小比較、物件關係、延伸名牌的比喻、感官、視角，輪流換方向。
 * AI 開著時由 AI 照場景和先前的觀察出題，否則用 spots.js 的固定題。
 * 說出來的句子存在 project.finds，寫作頁排在最前面。
 */
export function createFind(stage, { el }) {
  const view = createSceneView(stage);
  let asset = null;
  let project = null;
  let tabs = [];       // [{ key, name, uids, asks: [{ q, uids }] }]
  let open = 'all';
  let asked = {};      // 每一頁問到第幾句
  let spoken = '';
  let heardAt = 'all'; // 開始收音時選的那一頁
  let down = null;
  let waiting = false; // 正在等 AI 出題，問句先不顯示
  const seen = new Set(); // 問句已經出現在學生眼前的那幾頁

  const tabOf = (key) => tabs.find((t) => t.key === key);
  // 場景改過以後對不上的句子，歸回整個畫面
  const keyOf = (f) => (tabOf(f.spot) ? f.spot : 'all');
  const askOf = (tab) => tab.asks[(asked[tab.key] || 0) % tab.asks.length];

  const notesOf = (id) => (store.data.notes[id] || []).map((n) => n.text);
  const likesOf = (id) => (store.data.notes[id] || []).flatMap((n) => n.links.map((l) => l.like));

  /** 每一頁的問句先用固定的那一批（spots.js），AI 出的題到了再換上 */
  function buildTabs() {
    const objects = project.scene.objects.filter((o) => getAsset(o.assetId));
    const spots = findSpots(project.scene, { assetOf: getAsset, notesOf, canPeek });
    const nameOf = (o) => (o.as || '').trim() || getAsset(o.assetId).name;
    const group = (list, uidsOf) => interleave(list.map((s) => s.qs.map((q) => ({ q, uids: uidsOf(s) }))));
    const both = (s) => [...new Set(s.parts.map((p) => p.uid))];
    const shared = spots.filter((s) => s.kind !== 'all' && both(s).length > 1);
    tabs = [{
      key: 'all', name: '整個畫面', uids: null,
      // 整個畫面：先問整體，再輪流問兩個東西之間的事（鏡頭把那兩個一起框進來）
      asks: group([spots[0], ...shared], (s) => (s.kind === 'all' ? null : both(s))),
    }];
    objects.forEach((o) => {
      // 物件那一頁鏡頭只對準它自己：名牌的延伸、它跟別人的關係、大小、視角、感官輪流問
      const mine = spots.filter((s) => s.kind !== 'all' && s.parts.some((p) => p.uid === o.uid));
      tabs.push({ key: `o:${o.uid}`, name: nameOf(o), uids: [o.uid], asks: group(mine, () => [o.uid]) });
    });
    return { objects, spots };
  }

  /** 交給 AI 出題的資料：物件、名牌、先前的觀察、場景裡發生的事。控制在伺服器收得下的大小 */
  function aiInput({ objects, spots }) {
    const cut = (t, n) => [...String(t).trim()].slice(0, n).join('');
    const factsOf = (test) => [...new Set(spots.filter((s) => s.fact && test(s)).map((s) => cut(s.fact, 30)))];
    const list = objects.slice(0, 6);
    const input = {
      objects: list.map((o, i) => {
        const as = cut(o.as || '', 12);
        const likes = [...new Set(likesOf(o.assetId).map((t) => cut(t, 12)).filter((t) => t && t !== as))].slice(0, 3);
        const notes = [...new Set(notesOf(o.assetId).map((t) => cut(t, 40)).filter(Boolean))].slice(0, 3);
        const kinds = spots.filter((s) => s.parts.some((p) => p.uid === o.uid)).map((s) => s.kind);
        const has = (...k) => k.some((x) => kinds.includes(x));
        // 這個物件各出哪幾個方向的題：先問畫面上看得到的事，名牌和聯想有才問、而且排在後面
        const ask = [
          has('near', 'on', 'contrast', 'hold', 'many') && 'relation',
          (has('big', 'small', 'tilt') || notes.length) && 'detail',
          notes.length && 'sense',
          has('eye') && 'view',
          (as || likes.length) && 'extend',
        ].filter(Boolean);
        ['detail', 'sense', 'change'].forEach((d) => { if (ask.length < 3 && !ask.includes(d)) ask.push(d); });
        return {
          id: `o${i}`, name: cut(getAsset(o.assetId).name, 20), as, likes, notes,
          facts: factsOf((s) => s.parts.length === 1 && s.parts[0].uid === o.uid).slice(0, 3),
          ask: ask.slice(0, 4),
        };
      }),
      facts: factsOf((s) => s.parts.length > 1).slice(0, 6),
      ask: [],
      said: project.finds.slice(-4).map((f) => cut(f.text, 60)),
    };
    input.ask = [
      'detail',
      input.facts.length && 'relation',
      spots.some((s) => s.kind === 'eye') && 'view',
      'sense',
      input.objects.some((o) => o.as || o.likes.length) && 'extend',
    ].filter(Boolean);
    const big = () => new TextEncoder().encode(JSON.stringify(input)).length > 3800;
    while (big() && input.said.length) input.said.shift();
    while (big() && input.objects.some((o) => o.notes.length)) input.objects.forEach((o) => o.notes.pop());
    return { input, keys: list.map((o) => `o:${o.uid}`) };
  }

  const hash = (text) => { let h = 5381; for (const c of text) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

  /** AI 的題排到固定題前面。已經出現在學生眼前的那一題不換，AI 的題排在它後面 */
  function useAI(found, keys) {
    const apply = (tab, qs, uids) => {
      if (!tab || !qs.length) return;
      const fresh = qs.map((q) => ({ q, uids }));
      const rest = tab.asks.filter((a) => !qs.includes(a.q));
      if (seen.has(tab.key)) {
        const now = askOf(tab);
        tab.asks = [now, ...fresh, ...rest.filter((a) => a !== now)];
      } else {
        tab.asks = [...fresh, ...rest];
      }
      asked[tab.key] = 0;
    };
    apply(tabOf('all'), found.all, null);
    found.objects.forEach((o) => {
      const tab = tabOf(keys[Number(o.id.slice(1))]);
      apply(tab, o.questions, tab ? tab.uids : null);
    });
  }

  /** 等 AI 出題的時候問句先空著；題目到了、或確定等不到，才把問句放上去 */
  async function askAI(ctx) {
    const { input, keys } = aiInput(ctx);
    // 場景、名牌、觀察都沒變就用上次出的題，不重複花額度
    const sig = hash(JSON.stringify({ ...input, said: [] }));
    const saved = project.findAsks;
    if (saved && saved.sig === sig) { useAI(saved, keys); return; }
    const forAsset = asset;
    waiting = true;
    const show = () => {
      if (asset !== forAsset || !waiting) return;
      waiting = false;
      renderPanel(true, true);
      view.focus(askOf(tabOf(open)).uids);
    };
    // 等太久就先用固定題；之後 AI 的題到了只排在後面
    const giveUp = setTimeout(show, 9000);
    try {
      await refreshSession();
      if (apiState.enabled && apiState.signedIn && asset === forAsset) {
        const found = await findQuestions(input);
        if (asset === forAsset) {
          project.findAsks = { sig, all: found.all, objects: found.objects };
          store.save();
          useAI(found, keys);
          if (!waiting) refreshNext();
        }
      }
    } catch { /* 出題失敗就用固定題 */ }
    clearTimeout(giveUp);
    show();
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

  function renderPanel(fresh, keep) {
    const tab = tabOf(open);
    const ask = askOf(tab);
    const typed = el.querySelector('.say textarea')?.value || '';
    if (!waiting) seen.add(open);
    const mic = speechSupported ? `
        <button type="button" class="mic${rec.on ? ' on' : ''}" data-mic aria-pressed="${rec.on}" aria-label="${rec.on ? '停止' : '說'}" title="${rec.on ? '停止' : '說'}">${rec.on ? ICON.stop : ICON.mic}</button>` : '';
    el.querySelector('.find-panel').innerHTML = `
      <div class="find-body${fresh ? ' fresh' : ''}">
        <div class="prompt"${waiting ? ' aria-busy="true"' : ''}>
          ${waiting ? '<p class="ask-q ask-wait" aria-label="出題中"><i></i><i></i></p>' : `<p class="ask-q">${esc(ask.q)}</p>`}
          <button type="button" class="icon-btn" aria-label="換一題" title="換一題" data-ask-next${!waiting && tab.asks.length > 1 ? '' : ' hidden'}>${ICON.shuffle}</button>
        </div>
      </div>
      <form class="say${rec.on ? ' live' : ''}" data-form="find">${mic}
        <textarea name="text" rows="1" aria-label="${esc(waiting ? '' : ask.q)}"${rec.on ? ' readonly' : ''}></textarea>
        <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
      </form>
      ${project.finds.length ? `<ul class="finds">${project.finds.map((f) => `
        <li${keyOf(f) === open ? ' class="here"' : ''}><button type="button" class="find-text" data-tab="${esc(keyOf(f))}">${esc(f.text)}</button><button type="button" class="icon-btn ghost" data-del="${f.id}" aria-label="刪除" title="刪除">${ICON.close}</button></li>`).join('')}</ul>` : ''}
      <a class="btn solid find-next" href="#/a/${asset.id}/write">寫作</a>`;
    // 重畫面板不清掉打到一半的字（送出、換頁時由呼叫的地方自己清）
    if (keep && !rec.on) el.querySelector('.say textarea').value = typed;
  }

  /** AI 的題晚到時，眼前的問句不動，只讓「換一題」出現 */
  function refreshNext() {
    const b = el.querySelector('[data-ask-next]');
    if (b) b.hidden = tabOf(open).asks.length < 2;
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
      asked[open] = (asked[open] || 0) + 1;
      renderPanel(true, true);
      view.focus(askOf(tabOf(open)).uids);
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
      waiting = false;
      seen.clear();
      el.innerHTML = '<div class="find-tabs" role="radiogroup" aria-label="發現"></div><section class="panel find-panel"></section>';
      // 先把場景擺好，疊放的高度才會寫回場景資料，再認看點
      view.enter(project.scene);
      const ctx = buildTabs();
      void askAI(ctx); // 有上次的題就直接用；要等 AI 的話 waiting 在這裡變成 true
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
