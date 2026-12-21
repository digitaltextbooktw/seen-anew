import { esc } from './store.js';
import { ICON } from './icons.js';
import { apiState, refreshSession, askQuestion, weaveAnswer } from './api.js';

/**
 * 寫作時的追問：學生寫完一句，文字框下面出現一個對著他畫面問的問題；
 * 他回幾個字，回答就接進剛才那一句，新接上的部分用粗體標出來，可以復原。
 * AI 用不了的時候，這一塊完全不出現，寫作照舊。
 */
const STOP = /[。！？!?\n]/;
const PAUSE = 4000;   // 沒打句號時，停這麼久才問
const MIN = 3;        // 太短的句子不問
const bare = (s) => s.replace(/[\s\p{P}\p{S}]/gu, '');

/** 游標前面的那一句：{ start, end, text, closed: 後面已經有句號 } */
export function lastSentence(value, cursor) {
  let end = Math.min(cursor, value.length);
  let closed = false;
  while (end > 0 && (STOP.test(value[end - 1]) || /\s/.test(value[end - 1]))) { if (STOP.test(value[end - 1])) closed = true; end--; }
  let start = end;
  while (start > 0 && !STOP.test(value[start - 1])) start--;
  while (start < end && /\s/.test(value[start])) start++;
  return { start, end, text: value.slice(start, end), closed };
}

/** 新句子比舊句子多出來的那一段，前後相同的部分照原樣 */
export function diff(before, after) {
  const a = [...before], b = [...after];
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return [b.slice(0, i).join(''), b.slice(i, b.length - j).join(''), b.slice(b.length - j).join('')];
}

export function createAsk({ el, field, scene }) {
  let cur = null;       // { start, sentence, asked, question, phase, was }
  let timer = 0;
  let token = 0;
  let quiet = false;    // 自己改文字框時，不當成學生打字
  const seen = new Set();

  const inPlace = () => cur && field.value.slice(cur.start, cur.start + cur.sentence.length) === cur.sentence;

  function render() {
    if (!cur) { el.innerHTML = ''; el.hidden = true; return; }
    el.hidden = false;
    const close = `<button type="button" class="icon-btn ghost" data-ask="close" aria-label="收起" title="收起">${ICON.minus}</button>`;
    if (cur.phase === 'asking' || cur.phase === 'weaving') {
      el.innerHTML = `<p class="ask-q tidying" aria-busy="true">${esc(cur.phase === 'weaving' ? cur.question : '…')}</p>`;
    } else if (cur.phase === 'question') {
      el.innerHTML = `
        <div class="ask-head"><p class="ask-q">${esc(cur.question)}</p>
          <button type="button" class="icon-btn ghost" data-ask="other" aria-label="換一題" title="換一題">${ICON.shuffle}</button>${close}</div>
        <form class="ask-form"><input name="answer" aria-label="回答" autocomplete="off" maxlength="60"><button type="submit" class="btn solid" disabled>接上去</button></form>`;
    } else {
      const [head, added, tail] = diff(cur.was, cur.sentence);
      el.innerHTML = `
        <div class="ask-head"><p class="ask-new">${esc(head)}<b>${esc(added)}</b>${esc(tail)}</p>
          <button type="button" class="icon-btn ghost" data-ask="undo" aria-label="復原" title="復原">${ICON.undo}</button>${close}</div>
        <div class="ask-form"><button type="button" class="btn" data-ask="other">再問一題</button></div>`;
    }
  }

  function setField(start, length, text) {
    quiet = true;
    field.setRangeText(text, start, start + length, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    quiet = false;
  }

  async function ask(start, sentence, asked = []) {
    const mine = ++token;
    cur = { start, sentence, asked, question: '', phase: 'asking', was: sentence };
    seen.add(sentence);
    render();
    let q = null;
    try { q = await askQuestion({ sentence, scene: scene(), asked }); } catch { q = null; }
    if (mine !== token) return;
    if (!q || !inPlace()) { cur = null; render(); return; }
    cur.question = q; cur.phase = 'question';
    render();
  }

  async function weave(answer) {
    const mine = ++token;
    cur.phase = 'weaving';
    render();
    let next = null;
    try { next = await weaveAnswer({ sentence: cur.sentence, question: cur.question, answer }); } catch { next = null; }
    if (mine !== token) return;
    if (!inPlace()) { cur = null; render(); return; }
    // AI 接不起來時，先把回答接在後面，學生自己再改
    if (!next) next = `${cur.sentence}，${answer}`;
    const was = cur.sentence;
    setField(cur.start, was.length, next);
    seen.add(next);
    cur = { ...cur, was, sentence: next, asked: [...cur.asked, cur.question], phase: 'done' };
    render();
  }

  async function consider() {
    if (cur && cur.phase !== 'done') return;
    const s = lastSentence(field.value, field.selectionStart ?? field.value.length);
    if ([...bare(s.text)].length < MIN || s.text.length > 80 || seen.has(s.text)) return;
    await refreshSession();
    if (!apiState.enabled || !apiState.signedIn) return;
    // 等連線的時候學生可能又打了字
    const now = lastSentence(field.value, field.selectionStart ?? field.value.length);
    if (now.text !== s.text) return;
    void ask(s.start, s.text);
  }

  function onType() {
    if (quiet) return;
    clearTimeout(timer);
    // 被問的那一句改掉了，問題就收起來
    if (cur && !inPlace()) { token++; cur = null; render(); }
    const s = lastSentence(field.value, field.selectionStart ?? field.value.length);
    timer = setTimeout(consider, s.closed ? 0 : PAUSE);
  }

  function onClick(ev) {
    const b = ev.target.closest('[data-ask]');
    if (!b || !cur) return;
    const act = b.dataset.ask;
    if (act === 'close') { token++; cur = null; render(); }
    else if (act === 'other') void ask(cur.start, cur.sentence, cur.question && !cur.asked.includes(cur.question) ? [...cur.asked, cur.question].slice(-6) : cur.asked);
    else if (act === 'undo' && inPlace()) {
      const back = cur.was;
      setField(cur.start, cur.sentence.length, back);
      token++; cur = null; render();
    }
  }

  function onSubmit(ev) {
    ev.preventDefault();
    const a = el.querySelector('[name="answer"]')?.value.trim();
    if (a && cur?.phase === 'question') void weave(a);
  }

  function onAnswer(ev) {
    if (ev.target.name !== 'answer') return;
    el.querySelector('.ask-form button').disabled = !ev.target.value.trim();
  }

  return {
    /** 點紀錄放進文章是一個完整的動作，不用等那麼久 */
    nudge() { clearTimeout(timer); timer = setTimeout(consider, 800); },
    mount() {
      field.addEventListener('input', onType);
      el.addEventListener('click', onClick);
      el.addEventListener('submit', onSubmit);
      el.addEventListener('input', onAnswer);
      render();
    },
    unmount() {
      token++; clearTimeout(timer); cur = null;
      field.removeEventListener('input', onType);
      el.removeEventListener('click', onClick);
      el.removeEventListener('submit', onSubmit);
      el.removeEventListener('input', onAnswer);
    },
  };
}
