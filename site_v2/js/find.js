import { getAsset } from './models/index.js';
import { store, uid, esc } from './store.js';
import { createSceneView, newScene, canPeek } from './scene.js';
import { findSpots, interleave } from './spots.js';
import { apiState, refreshSession, findQuestions, tidyNotes } from './api.js';
import { createRecognizer, speechSupported } from './speech.js';
import { ICON } from './icons.js';

/**
 * 發現：擺完場景後再看一次。場景是活的，選「整個畫面」或其中一個物件，鏡頭滑過去對準它；
 * 面板一次問一句：整體畫面、大小比較、物件關係、延伸名牌的比喻、感官、視角，輪流換方向。
 * 每一頁的第一題是 spots.js 預先寫好的，進來就看得到；AI 在背景照場景、先前的觀察和學生剛說的話出後面的題。
 * 語音說的話由 AI 修正聽錯的字。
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
  let ctx = null;      // 這次進來認出的物件和看點，出題時用
  let assetName = '';  // 離開後才收到的語音也要知道在講哪個素材
  let asking = false;  // 背景正在請 AI 出題
  let again = false;   // 出題途中學生又回答了，結束後再出一輪
  let rounds = 0;      // 這次進來已經請 AI 出了幾輪
  const MAX_ROUNDS = 6;
  const fixing = new Set(); // 正在修字的那幾句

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

  /**
   * AI 的題接在後面：每一頁的第一題是預先寫好的，已經出現過的題也留在原位，
   * AI 的題排在眼前這一題之後，「換一題」時才出現。
   */
  function useAI(found, keys) {
    const apply = (tab, qs, uids) => {
      if (!tab || !qs.length) return;
      const at = (asked[tab.key] || 0) % tab.asks.length;
      const head = tab.asks.slice(0, at + 1);
      const fresh = qs.filter((q) => !head.some((a) => a.q === q)).map((q) => ({ q, uids }));
      const rest = tab.asks.slice(at + 1).filter((a) => !qs.includes(a.q));
      tab.asks = [...head, ...fresh, ...rest];
      asked[tab.key] = at;
    };
    apply(tabOf('all'), found.all, null);
    found.objects.forEach((o) => {
      const tab = tabOf(keys[Number(o.id.slice(1))]);
      apply(tab, o.questions, tab ? tab.uids : null);
    });
    refreshNext();
  }

  /**
   * 在背景請 AI 出題，學生不用等：進頁面先出一輪，之後每答一題再出一輪（帶著他剛說的話）。
   * 一次只跑一個請求；跑的時候又有新回答，結束後再補一輪。
   */
  async function askAI() {
    if (!ctx) return;
    if (asking) { again = true; return; }
    const { input, keys } = aiInput(ctx);
    // 場景、名牌、觀察、說過的話都沒變就用上次出的題，不重複花額度
    const sig = hash(JSON.stringify(input));
    const saved = project.findAsks;
    if (saved && saved.sig === sig) { useAI(saved, keys); return; }
    if (rounds >= MAX_ROUNDS) return;
    const forAsset = asset;
    asking = true;
    rounds++;
    try {
      await refreshSession();
      if (apiState.enabled && apiState.signedIn && asset === forAsset) {
        const found = await findQuestions(input);
        if (asset === forAsset) {
          project.findAsks = { sig, all: found.all, objects: found.objects };
          store.save();
          useAI(found, keys);
        }
      }
    } catch { /* 出題失敗就繼續用預先寫好的題 */ }
    asking = false;
    if (again && asset === forAsset) { again = false; void askAI(); }
  }

  /** 語音說的話交給 AI 修正聽錯的字；修好前這一句先淡淡地閃 */
  async function fixSpoken(find, name) {
    await refreshSession();
    if (!apiState.enabled || !apiState.signedIn) return;
    const forProject = project;
    fixing.add(find.id);
    if (asset) renderPanel(false, true);
    try {
      const sentences = await tidyNotes({ asset: name, angle: '', text: find.text.slice(0, 400), fix: true });
      const text = sentences.map((x) => x.text).join('，');
      if (text && forProject.finds.includes(find)) { find.text = text; store.save(); }
    } catch { /* 修不了就留原本的字 */ }
    fixing.delete(find.id);
    if (asset && project === forProject) { renderPanel(false, true); void askAI(); }
  }

  function add(text, spot = open, via = 'typed') {
    const t = text.trim();
    if (!t) return;
    const find = { id: uid(), spot, text: t };
    project.finds.push(find);
    store.save();
    if (via === 'voice') void fixSpoken(find, (tabOf(spot)?.uids && tabOf(spot).name) || assetName);
    else void askAI();
  }

  const rec = createRecognizer({
    onInterim(text) {
      const ta = el.querySelector('.say textarea');
      if (rec.on && ta) ta.value = spoken + text;
    },
    onFinal(text) { spoken += text; },
    onState(on) {
      const said = !on && spoken.trim() && heardAt === open;
      if (!on) { add(spoken, heardAt, 'voice'); spoken = ''; }
      if (!asset) return;
      // 說完一句就換下一題
      if (said) next();
      else renderPanel();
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
    const mic = speechSupported ? `
        <button type="button" class="mic${rec.on ? ' on' : ''}" data-mic aria-pressed="${rec.on}" aria-label="${rec.on ? '停止' : '說'}" title="${rec.on ? '停止' : '說'}">${rec.on ? ICON.stop : ICON.mic}</button>` : '';
    el.querySelector('.find-panel').innerHTML = `
      <div class="find-body${fresh ? ' fresh' : ''}">
        <div class="prompt">
          <p class="ask-q">${esc(ask.q)}</p>
          <button type="button" class="icon-btn" aria-label="換一題" title="換一題" data-ask-next${tab.asks.length > 1 ? '' : ' hidden'}>${ICON.shuffle}</button>
        </div>
      </div>
      <form class="say${rec.on ? ' live' : ''}" data-form="find">${mic}
        <textarea name="text" rows="1" aria-label="${esc(ask.q)}"${rec.on ? ' readonly' : ''}></textarea>
        <button type="submit" class="icon-btn solid" aria-label="加入" title="加入">${ICON.enter}</button>
      </form>
      ${project.finds.length ? `<ul class="finds">${project.finds.map((f) => `
        <li class="${keyOf(f) === open ? 'here' : ''}${fixing.has(f.id) ? ' tidying' : ''}"><button type="button" class="find-text" data-tab="${esc(keyOf(f))}">${esc(f.text)}</button><button type="button" class="icon-btn ghost" data-del="${f.id}" aria-label="刪除" title="刪除">${ICON.close}</button></li>`).join('')}</ul>` : ''}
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

  /** 換到這一頁的下一題；keep 為 true 時留著打到一半的字 */
  function next(keep) {
    const tab = tabOf(open);
    if (tab.asks.length > 1) asked[open] = (asked[open] || 0) + 1;
    renderPanel(tab.asks.length > 1, keep);
    view.focus(askOf(tab).uids);
  }

  function onSubmit(ev) {
    ev.preventDefault();
    if (rec.on) { rec.stop(); return; }
    const before = project.finds.length;
    sendTyped();
    if (project.finds.length > before) next();
    else renderPanel();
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
      next(true);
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
      assetName = a.name;
      project = store.project(a.id);
      if (!project.scene) project.scene = newScene(a.id, project.pose);
      if (!project.finds) project.finds = [];
      open = 'all';
      asked = {};
      spoken = '';
      ctx = null;
      asking = false;
      again = false;
      rounds = 0;
      fixing.clear();
      el.innerHTML = '<div class="find-tabs" role="radiogroup" aria-label="發現"></div><section class="panel find-panel"></section>';
      // 先把場景擺好，疊放的高度才會寫回場景資料，再認看點
      view.enter(project.scene);
      ctx = buildTabs();
      renderPanel();
      layout();
      renderTabs();
      view.focus(null, true);
      void askAI(); // 背景出題，畫面不等
      el.addEventListener('submit', onSubmit);
      el.addEventListener('keydown', onKey);
      el.addEventListener('click', onClick);
      const c = stage.canvas;
      c.addEventListener('pointerdown', onDown);
      c.addEventListener('pointerup', onUp);
      c.addEventListener('pointermove', onHover);
    },
    leave() {
      ctx = null; // 離開時送出的最後一句不再觸發出題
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
