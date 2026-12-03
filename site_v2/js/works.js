import { store, esc } from './store.js';
import { samples } from './data/samples.js';
import { captureScene } from './scene.js';
import { ICON } from './icons.js';

function wrap(ctx, text, maxWidth) {
  const lines = [];
  text.split('\n').forEach((para) => {
    let line = '';
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    lines.push(line);
  });
  return lines;
}

async function download(work) {
  const img = new Image();
  img.src = work.thumb;
  await img.decode();
  await document.fonts.ready;
  const W = 1200;
  const pad = 72;
  const ih = Math.round((W * img.height) / img.width);
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  ctx.font = `400 30px ${font}`;
  const lines = wrap(ctx, work.text, W - pad * 2);
  c.width = W;
  c.height = ih + pad + 64 + 40 + lines.length * 50 + pad;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, W, ih);
  ctx.fillStyle = '#1a1a1a';
  ctx.textBaseline = 'top';
  ctx.font = `700 56px ${font}`;
  ctx.fillText(work.title, pad, ih + pad);
  ctx.font = `400 30px ${font}`;
  lines.forEach((l, i) => ctx.fillText(l, pad, ih + pad + 64 + 40 + i * 50));
  const a = document.createElement('a');
  a.download = `${work.title || '作品'}.png`;
  a.href = c.toDataURL('image/png');
  a.click();
}

/* ---------- 流動的作品列：和首頁素材一樣由右往左，各列速度不同，循環 ---------- */

const SPEEDS = [18, 24, 30, 21]; // px / 秒，同首頁
const GAP_X = 28;                // 同一列作品的間距
const GAP_Y = 44;                // 列距，留給懸停時的標題
const START = 48;                // 第一件作品一開始離左緣的距離
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mod = (v, L) => ((v % L) + L) % L;

/** 讓 a 的位置與大小看起來像 b（FLIP 的起點） */
function from(a, b) {
  return `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`;
}

export function createWorks(stage, { el, go }) {
  let gen = 0;
  let queue = Promise.resolve();
  let ready = null;
  let mounted = false;

  const pieces = new Map();
  let dom = null;
  let blankRatio = 0.75;

  let lanes = [];
  let lead = 0;
  let mult = 1;
  let velocity = 0;
  let hovered = false;
  let focused = false;
  let drag = null;
  let suppress = false;
  let raf = 0;
  let last = 0;

  let current = null;
  let armed = false;

  /** 學生自己的作品排前面，接著是範例；範例的圖第一次用到時才畫 */
  function all() {
    const list = samples();
    list.forEach((w) => { if (!w.thumb) w.thumb = captureScene(stage, w.scene, 960); });
    return [...store.data.works, ...list];
  }

  /* ---------- 桌面 ---------- */

  async function mount() {
    const t = gen;
    const works = all();
    el.innerHTML = `
      <div class="desk">
        ${works.map((w) => `
          <a class="piece" href="#/works/${encodeURIComponent(w.id)}" data-id="${esc(w.id)}" draggable="false">
            <img src="${w.thumb}" alt="" draggable="false">
            <span class="piece-title">${esc(w.title)}</span>
          </a>`).join('')}
      </div>
      <div class="viewer" hidden>
        <div class="viewer-shade"></div>
        <div class="viewer-inner">
          <figure class="viewer-fig"><img alt=""></figure>
          <div class="viewer-panel"></div>
        </div>
        <button type="button" class="icon-btn viewer-close" aria-label="關閉" title="關閉">${ICON.close}</button>
      </div>`;

    dom = {
      desk: el.querySelector('.desk'),
      viewer: el.querySelector('.viewer'),
      shade: el.querySelector('.viewer-shade'),
      img: el.querySelector('.viewer-fig img'),
      panel: el.querySelector('.viewer-panel'),
      close: el.querySelector('.viewer-close'),
    };

    const imgs = [...dom.desk.querySelectorAll('img')];
    await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
    if (t !== gen) return;

    pieces.clear();
    dom.desk.querySelectorAll('.piece').forEach((a, i) => {
      const img = imgs[i];
      const ratio = img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.75;
      pieces.set(works[i].id, { id: works[i].id, work: works[i], el: a, ratio, w: 0 });
    });
    // 灰色空位沿用第一件作品的比例，排起來才整齊
    const first = pieces.values().next().value;
    if (first) blankRatio = first.ratio;

    layout();
    draw();
    dom.desk.classList.add('ready');
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  /** 作品輪流分到各列，每列再用灰色空位補到比視窗寬，循環時才不會露出空白 */
  function layout() {
    const W = dom.desk.clientWidth;
    const H = dom.desk.clientHeight;
    const n = W / H < 0.7 ? 3 : 2;
    const h = Math.round(Math.max(72, Math.min(360, (H - 88 - (n - 1) * GAP_Y) / n)));
    const top = Math.round((H - n * h - (n - 1) * GAP_Y) / 2 - 12);

    dom.desk.querySelectorAll('.blank').forEach((b) => b.remove());
    const old = lanes;
    lanes = Array.from({ length: n }, (_, i) => ({
      y: top + i * (h + GAP_Y),
      speed: SPEEDS[i % SPEEDS.length],
      scroll: old[i] ? old[i].scroll : -i * 90,
      cards: [],
      L: 0,
    }));
    const add = (lane, c) => { c.off = lane.L; lane.cards.push(c); lane.L += c.w + GAP_X; };

    const list = [...pieces.values()];
    list.forEach((p) => {
      p.w = Math.round(h / p.ratio);
      p.el.style.width = `${p.w}px`;
      p.el.style.height = `${h}px`;
    });

    const bw = Math.round(h / blankRatio);
    const maxW = Math.max(bw, ...list.map((p) => p.w));
    lead = maxW + GAP_X;
    const blank = () => {
      const b = document.createElement('span');
      b.className = 'piece blank';
      b.setAttribute('aria-hidden', 'true');
      b.style.width = `${bw}px`;
      b.style.height = `${h}px`;
      dom.desk.appendChild(b);
      return { el: b, w: bw };
    };

    // 每列至少兩個視窗寬：作品少時有足夠的灰卡，作品才能分散開；作品多了灰卡自然消失
    const need = Math.max(W + lead, W * 2);
    lanes.forEach((lane, i) => {
      const real = list.filter((_, j) => j % n === i);
      let len = real.reduce((s, p) => s + p.w + GAP_X, 0);
      let blanks = 0;
      while (len < need) { blanks++; len += bw + GAP_X; }
      // 作品平均穿插在灰卡之間；奇數列錯開半格，上下兩列的作品不會疊在同一直線上
      const m = real.length + blanks;
      const step = m / Math.max(1, real.length);
      const slots = new Array(m).fill(null);
      real.forEach((p, j) => { slots[Math.floor(j * step + (i % 2 ? step / 2 : 0))] = p; });
      slots.forEach((c) => add(lane, c || blank()));
    });
  }

  function draw() {
    lanes.forEach((lane) => lane.cards.forEach((c) => {
      const x = mod(c.off + lane.scroll + START + lead, lane.L) - lead;
      c.el.style.transform = `translate(${x.toFixed(1)}px, ${lane.y}px)`;
    }));
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const stop = hovered || focused || drag || !dom.viewer.hidden || still();
    mult += ((stop ? 0 : 1) - mult) * Math.min(dt * 6, 1);
    if (!drag && Math.abs(velocity) > 1) {
      lanes.forEach((l) => { l.scroll += velocity * dt; });
      velocity *= Math.pow(0.04, dt);
    }
    lanes.forEach((l) => { l.scroll -= l.speed * mult * dt; });
    draw();
  }

  /* ---------- 左右拖曳、滾輪：和首頁一樣可以自己捲 ---------- */

  function onDown(ev) {
    suppress = false;
    if (!dom || ev.button !== 0 || !dom.viewer.hidden) return;
    drag = { x: ev.clientX, sx: ev.clientX, moved: false, t: performance.now() };
    velocity = 0;
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onUp);
  }

  function onMove(ev) {
    const dx = ev.clientX - drag.x;
    drag.x = ev.clientX;
    if (!drag.moved && Math.abs(ev.clientX - drag.sx) > 6) {
      drag.moved = true;
      dom.desk.classList.add('panning');
    }
    lanes.forEach((l) => { l.scroll += dx; });
    const now = performance.now();
    velocity = dx / Math.max((now - drag.t) / 1000, 0.008);
    drag.t = now;
  }

  function onUp() {
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onUp);
    const d = drag;
    drag = null;
    if (!dom) return;
    dom.desk.classList.remove('panning');
    if (d && d.moved) suppress = true;
    else velocity = 0;
  }

  function onWheel(ev) {
    if (!dom || !dom.viewer.hidden) return;
    ev.preventDefault();
    const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
    lanes.forEach((l) => { l.scroll -= d * 0.6; });
  }

  // 滑鼠停在作品上、或用鍵盤選到作品時，整面牆慢慢停下來
  function onOver(ev) { if (ev.pointerType === 'mouse') hovered = !!ev.target.closest('a.piece'); }
  function onLeave() { hovered = false; }
  function onFocusIn(ev) { focused = !!ev.target.closest('a.piece'); }
  function onFocusOut() { focused = false; }

  function onResize() {
    if (!dom || !pieces.size) return;
    layout();
    draw();
  }

  /* ---------- 展開作品 ---------- */

  function fill(w) {
    dom.img.src = w.thumb;
    dom.panel.innerHTML = `
      <h2>${esc(w.title)}</h2>
      <p>${esc(w.text)}</p>
      <div class="work-actions">
        ${w.sample ? '' : '<button type="button" class="btn" data-act="edit">修改</button>'}
        <button type="button" class="icon-btn" data-act="download" aria-label="下載圖片" title="下載圖片">${ICON.download}</button>
        ${w.sample ? '' : `<button type="button" class="btn${armed ? ' solid' : ''}" data-act="delete">${armed ? '確定刪除' : '刪除'}</button>`}
      </div>`;
  }

  const fade = (els, a, b, opts) => Promise.all(els.map((e) => e.animate([{ opacity: a }, { opacity: b }], { fill: 'both', ...opts }).finished));
  const clear = () => [dom.img, dom.img.parentElement, dom.panel, dom.shade, dom.close].forEach((e) => e.getAnimations().forEach((x) => x.cancel()));
  const onScreen = (r) => r.right > 0 && r.left < innerWidth;

  async function open(id) {
    const p = pieces.get(id);
    current = p.work;
    armed = false;
    fill(current);
    clear();
    await dom.img.decode().catch(() => {});
    dom.viewer.hidden = false;
    dom.close.focus({ preventScroll: true });
    const a = p.el.querySelector('img').getBoundingClientRect();
    p.el.classList.add('away');
    if (still()) return;
    const b = dom.img.getBoundingClientRect();
    if (onScreen(a)) dom.img.animate([{ transform: from(a, b) }, { transform: 'none' }], { duration: 400, easing: EASE });
    else fade([dom.img], 0, 1, { duration: 300 });
    fade([dom.shade], 0, 1, { duration: 300, easing: 'ease-out' });
    await fade([dom.panel, dom.close], 0, 1, { duration: 260, delay: 120, easing: 'ease-out' });
    clear();
  }

  async function close() {
    if (!dom || dom.viewer.hidden) return;
    const p = current && pieces.get(current.id);
    if (!still()) {
      const b = p && p.el.querySelector('img').getBoundingClientRect();
      fade([dom.panel, dom.close], 1, 0, { duration: 140 });
      fade([dom.shade], 1, 0, { duration: 360, easing: 'ease-in' });
      if (b && onScreen(b)) {
        const a = dom.img.getBoundingClientRect();
        await dom.img.animate([{ transform: 'none' }, { transform: from(b, a) }], { duration: 360, easing: EASE, fill: 'forwards' }).finished;
      } else {
        await fade([dom.img], 1, 0, { duration: 300 });
      }
    }
    dom.viewer.hidden = true;
    clear();
    if (p) {
      p.el.classList.remove('away');
      p.el.focus({ preventScroll: true });
    }
    current = null;
  }

  async function swap(id) {
    const before = pieces.get(current.id);
    const p = pieces.get(id);
    const els = [dom.img.parentElement, dom.panel];
    if (!still()) await fade(els, 1, 0, { duration: 120 });
    before.el.classList.remove('away');
    p.el.classList.add('away');
    current = p.work;
    armed = false;
    fill(current);
    await dom.img.decode().catch(() => {});
    if (!still()) await fade(els, 0, 1, { duration: 180 });
    els.forEach((e) => e.getAnimations().forEach((x) => x.cancel()));
  }

  async function show(id) {
    if (!dom) { if (id) go('#/works'); return; }
    if (!id) { await close(); return; }
    if (!pieces.has(id)) { go('#/works'); return; }
    if (dom.viewer.hidden) await open(id);
    else if (current.id !== id) await swap(id);
  }

  /* ---------- 事件 ---------- */

  function onClick(ev) {
    if (ev.target.closest('.piece') && suppress) { ev.preventDefault(); suppress = false; return; }
    if (!dom) return;
    if (ev.target === dom.shade || ev.target.closest('.viewer-close')) { go('#/works'); return; }

    const b = ev.target.closest('button[data-act]');
    if (!b || !current) return;
    const act = b.dataset.act;
    if (act === 'download') download(current);
    if (current.sample) return;
    if (act === 'edit') {
      const p = store.project(current.assetId);
      Object.assign(p, { scene: JSON.parse(JSON.stringify(current.scene)), title: current.title, text: current.text, workId: current.id });
      store.save();
      go(`#/a/${current.assetId}/write`);
    }
    if (act === 'delete') {
      if (!armed) {
        armed = true;
        b.classList.add('solid');
        b.textContent = '確定刪除';
        b.focus();
        return;
      }
      const id = current.id;
      store.data.works = store.data.works.filter((w) => w.id !== id);
      Object.values(store.data.projects).forEach((p) => { if (p.workId === id) p.workId = null; });
      store.save();
      pieces.get(id).el.remove();
      pieces.delete(id);
      layout();
      draw();
      go('#/works');
    }
  }

  function onKey(ev) {
    if (!dom || dom.viewer.hidden || ev.target.closest('input, textarea')) return;
    if (ev.key === 'Escape') go('#/works');
  }

  const listeners = [
    ['click', onClick], ['pointerdown', onDown], ['pointerover', onOver],
    ['pointerleave', onLeave], ['focusin', onFocusIn], ['focusout', onFocusOut],
  ];

  return {
    title: () => (current ? current.title : '作品'),
    enter(id) {
      if (!mounted) {
        mounted = true;
        hovered = focused = false;
        ready = mount();
        listeners.forEach(([k, f]) => el.addEventListener(k, f));
        el.addEventListener('wheel', onWheel, { passive: false });
        addEventListener('keydown', onKey);
        addEventListener('resize', onResize);
      }
      const t = gen;
      queue = queue.then(() => ready).then(() => (t === gen ? show(id) : null)).catch(console.error);
    },
    leave() {
      gen++;
      mounted = false;
      queue = Promise.resolve();
      cancelAnimationFrame(raf);
      listeners.forEach(([k, f]) => el.removeEventListener(k, f));
      el.removeEventListener('wheel', onWheel);
      removeEventListener('keydown', onKey);
      removeEventListener('resize', onResize);
      onUp();
      pieces.clear();
      lanes = [];
      dom = null;
      current = null;
      el.innerHTML = '';
    },
  };
}
