/**
 * 觀察步驟的語音輸入：把一段話切成一句一句，以及包住瀏覽器的語音辨識。
 * 打字、鍵盤聽寫、網頁辨識三種來源，最後都交給 segment() 切句。
 */

// 句首的口語連接詞，切句後拿掉；「然後」這幾個出現在句中時也當成斷句的地方
const LEAD = /^(?:然後呢?|還有|而且|接著|再來|就是)+/;
const BREAK = /(?=然後|還有|而且|接著|再來)/;
const PUNCT = /[。！？；，、,.!?;\n\r]+/;
// 辨識結果常用空白隔開兩段話；只切中文字之間的空白，英文單字之間的留著
const GAP = /(?<=[一-鿿])\s+(?=[一-鿿])/;

export function segment(text) {
  const out = [];
  for (const piece of String(text).split(PUNCT)) {
    for (const part of piece.split(GAP)) {
      for (const raw of part.split(BREAK)) {
        const s = raw.trim().replace(LEAD, '').trim();
        if (!s) continue;
        // 只有一個字的碎片接回前一句
        if (s.length < 2 && out.length) out[out.length - 1] += s;
        else out.push(s);
      }
    }
  }
  return out;
}

const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const speechSupported = !!SR;

const nav = globalThis.navigator || {};
const IOS = /iPad|iPhone|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
const DENIED = ['not-allowed', 'service-not-allowed', 'audio-capture'];

/**
 * onInterim(text)：還在辨識中的字；onFinal(text)：一段話確定了；onState(on)：開始或停止收音。
 * 瀏覽器在靜音後會自己結束辨識，使用者還沒按停止就接著重開。
 */
export function createRecognizer({ onInterim, onFinal, onState }) {
  let rec = null;
  let wanted = false;
  let pending = '';
  let startedAt = 0;
  let empty = 0; // 連續幾次一開就結束、什麼都沒聽到

  function finish() {
    wanted = false;
    rec = null;
    onState(false);
  }

  function start() {
    let done = -1;
    let heard = false;
    pending = '';
    rec = new SR();
    rec.lang = 'zh-TW';
    rec.interimResults = true;
    // iOS 的連續模式會重複送出同一段字，改成一次聽一段、結束後重開
    rec.continuous = !IOS;
    rec.onresult = (ev) => {
      heard = true;
      if (IOS) {
        // iOS 會把還在變動的結果標成 final，全部當成辨識中，等這一段結束再送出
        pending = [...ev.results].map((r) => r[0].transcript).join('');
        onInterim(pending);
        return;
      }
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (!r.isFinal) interim += r[0].transcript;
        else if (i > done) { done = i; onFinal(r[0].transcript); }
      }
      pending = interim;
      onInterim(interim);
    };
    rec.onerror = (ev) => { if (DENIED.includes(ev.error)) wanted = false; };
    rec.onend = () => {
      if (pending) onFinal(pending);
      pending = '';
      onInterim('');
      empty = !heard && Date.now() - startedAt < 800 ? empty + 1 : 0;
      if (wanted && empty < 3) launch();
      else finish();
    };
    startedAt = Date.now();
    rec.start();
  }

  function launch() {
    try { start(); } catch { finish(); }
  }

  return {
    get on() { return wanted; },
    start() {
      if (!SR || wanted) return;
      wanted = true;
      empty = 0;
      onState(true);
      launch();
    },
    stop() {
      if (!wanted) return;
      wanted = false;
      if (rec) rec.stop();
    },
  };
}
