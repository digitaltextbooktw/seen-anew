import { store, esc } from './store.js';
import { samples } from './data/samples.js';
import { captureScene } from './scene.js';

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

export function createWorks(stage, { el, go }) {
  let armed = false;
  let current = null;

  /** 學生自己的作品排前面，接著是範例；範例的圖第一次用到時才畫 */
  function all() {
    const list = samples();
    list.forEach((w) => { if (!w.thumb) w.thumb = captureScene(stage, w.scene, 960); });
    return [...store.data.works, ...list];
  }

  function renderList() {
    const works = all();
    if (!works.length) {
      el.innerHTML = `<div class="empty page"><p>尚無作品</p><a class="btn solid" href="#/">素材庫</a></div>`;
      return;
    }
    el.innerHTML = `
      <ul class="works">
        ${works.map((w) => `
          <li><a class="work" href="#/works/${w.id}">
            <img src="${w.thumb}" alt="">
            <h2>${esc(w.title)}</h2>
            <p>${esc(w.text)}</p>
          </a></li>`).join('')}
      </ul>`;
  }

  function renderOne() {
    el.innerHTML = `
      <article class="work-one">
        <img src="${current.thumb}" alt="">
        <div class="work-body">
          <h2>${esc(current.title)}</h2>
          <p>${esc(current.text)}</p>
          <div class="work-actions">
            ${current.sample ? '' : '<button type="button" class="btn" data-act="edit">修改</button>'}
            <button type="button" class="btn" data-act="download">下載圖片</button>
            ${current.sample ? '' : `<button type="button" class="btn${armed ? ' solid' : ''}" data-act="delete">${armed ? '確定刪除' : '刪除'}</button>`}
          </div>
        </div>
      </article>`;
  }

  function onClick(ev) {
    const b = ev.target.closest('button');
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
      if (!armed) { armed = true; renderOne(); el.querySelector('[data-act="delete"]').focus(); return; }
      store.data.works = store.data.works.filter((w) => w.id !== current.id);
      Object.values(store.data.projects).forEach((p) => { if (p.workId === current.id) p.workId = null; });
      store.save();
      go('#/works');
    }
  }

  return {
    title: () => (current ? current.title : '作品'),
    enter(id) {
      armed = false;
      current = id ? all().find((w) => w.id === id) : null;
      if (id && !current) { go('#/works'); return; }
      if (current) renderOne(); else renderList();
      el.addEventListener('click', onClick);
    },
    leave() {
      el.removeEventListener('click', onClick);
      el.innerHTML = '';
    },
  };
}
