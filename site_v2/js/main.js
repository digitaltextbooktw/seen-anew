import { createStage } from './stage.js';
import { createLibrary } from './library.js';
import { createObserve } from './observe.js';
import { createSceneEditor } from './scene.js';
import { createFind } from './find.js';
import { createWrite } from './write.js';
import { createWorks } from './works.js';
import { createLesson } from './lesson.js';
import { ASSETS, CATEGORIES, getAsset } from './models/index.js';
import { STEPS, ANGLES } from './data/prompts.js';
import { LESSON, LESSON_STEPS } from './data/lesson.js';
import { store, esc } from './store.js';
import { ICON } from './icons.js';

const $ = (s) => document.querySelector(s);
const stage = createStage($('#stage'));

const dom = {
  back: $('#back'), title: $('#title'), pick: $('#pick'), cats: $('#cats'),
  undo: $('#undo'), redo: $('#redo'), worksLink: $('#works-link'), lessonLink: $('#lesson-link'),
  steps: $('#steps'), assets: $('#assets'),
};

dom.back.innerHTML = ICON.back;
dom.undo.innerHTML = ICON.undo;
dom.redo.innerHTML = ICON.redo;
dom.lessonLink.textContent = LESSON.title;

function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

let pickYaw;

const library = createLibrary(stage, {
  label: $('#label'),
  onPick: (asset, yaw) => { pickYaw = yaw; go(`#/a/${asset.id}/observe`); },
});
const observe = createObserve(stage, { el: $('#ui-observe'), go });
const editor = createSceneEditor(stage, { el: $('#ui-scene'), onChange: syncUndo });
const find = createFind(stage, { el: $('#ui-find') });
const write = createWrite(stage, { el: $('#ui-write'), go });
const works = createWorks(stage, { el: $('#ui-works'), go });
const lesson = createLesson(stage, { el: $('#ui-lesson') });
const controllers = { library, observe, scene: editor, find, write, works, lesson };

let current = null;

function syncUndo() {
  dom.undo.disabled = !editor.canUndo();
  dom.redo.disabled = !editor.canRedo();
}

dom.undo.addEventListener('click', () => editor.undo());
dom.redo.addEventListener('click', () => editor.redo());

dom.cats.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  library.setFilter(library.filter === b.dataset.cat ? null : b.dataset.cat);
  renderCats();
});

function renderCats() {
  dom.cats.innerHTML = CATEGORIES.map((c) => `<button type="button" class="cat${library.filter === c.id ? ' on' : ''}" aria-pressed="${library.filter === c.id}" data-cat="${c.id}">${c.name}</button>`).join('');
}

function renderChrome(mode, asset, step, workId) {
  const inLesson = mode === 'lesson';
  const inAsset = !!asset;
  const count = store.data.works.length;

  dom.title.textContent = mode === 'library' ? '像什麼' : mode === 'works' ? '作品' : inLesson ? LESSON.title : asset.name;
  document.title = mode === 'library' ? '像什麼' : `${dom.title.textContent}｜像什麼`;

  dom.back.hidden = mode === 'library';
  dom.back.href = mode === 'works' && workId ? '#/works' : '#/';
  const backName = mode === 'works' && workId ? '作品' : '素材庫';
  dom.back.setAttribute('aria-label', backName);
  dom.back.title = backName;

  const link = mode === 'scene' ? store.pickedLink(asset.id) : null;
  dom.pick.hidden = !link;
  if (link) {
    dom.pick.textContent = '像' + link.like;
    dom.pick.href = `#/a/${asset.id}/link`;
  }

  dom.cats.hidden = mode !== 'library';
  if (mode === 'library') renderCats();

  dom.undo.hidden = dom.redo.hidden = mode !== 'scene';
  if (mode === 'scene') syncUndo();

  dom.lessonLink.hidden = mode !== 'library';
  dom.worksLink.hidden = mode === 'works';
  dom.worksLink.innerHTML = count ? `作品 <span class="num">${count}</span>` : '作品';

  dom.steps.hidden = !inAsset && !inLesson;
  if (inAsset) {
    dom.steps.innerHTML = STEPS.map((s) => `<a href="#/a/${asset.id}/${s.id}"${s.id === step ? ' aria-current="step"' : ''}>${s.name}</a>`).join('');
  } else if (inLesson) {
    dom.steps.innerHTML = LESSON_STEPS.map((s) => `<a href="#/lesson/${s.id}"${s.id === step ? ' aria-current="step"' : ''}>${s.name}</a>`).join('');
  }

  dom.assets.hidden = mode !== 'library';
}

dom.assets.innerHTML = ASSETS.map((a) => `<a href="#/a/${a.id}/observe">${esc(a.name)}</a>`).join('');

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  let mode = 'library';
  let asset = null;
  let step = null;
  let workId = null;
  let angle = null;

  if (parts[0] === 'a' && getAsset(parts[1])) {
    asset = getAsset(parts[1]);
    step = STEPS.some((s) => s.id === parts[2]) ? parts[2] : 'observe';
    mode = step === 'link' ? 'observe' : step;
    if (mode === 'observe' && ANGLES.some((a) => a.id === parts[3])) angle = parts[3];
  } else if (parts[0] === 'lesson') {
    mode = 'lesson';
    step = LESSON_STEPS.some((s) => s.id === parts[1]) ? parts[1] : 'observe';
  } else if (parts[0] === 'works') {
    mode = 'works';
    workId = parts[1] || null;
  }

  const ctrl = controllers[mode];
  // 同一個素材換觀察角度、作品桌面打開／收回作品時，畫面不重建
  const stay = current && current.ctrl === ctrl
    && ((mode === 'observe' && current.asset === asset) || mode === 'works' || mode === 'lesson');
  if (current && !stay) current.ctrl.leave();

  document.body.dataset.mode = mode;
  document.body.dataset.step = step || '';
  stage.active = mode === 'library' || mode === 'observe' || mode === 'scene' || mode === 'find' || mode === 'lesson' ? ctrl : null;
  current = { ctrl, asset };

  if (mode === 'library') library.enter();
  else if (mode === 'observe') { observe.enter(asset, step, pickYaw, angle); pickYaw = undefined; }
  else if (mode === 'scene') editor.enter(asset);
  else if (mode === 'find') find.enter(asset);
  else if (mode === 'write') write.enter(asset);
  else if (mode === 'lesson') lesson.enter(step);
  else works.enter(workId);

  if (current.ctrl === ctrl) renderChrome(mode, asset, step, workId);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
