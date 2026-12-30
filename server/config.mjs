import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const origin = env.APP_ORIGIN || 'http://127.0.0.1:8080';
  const url = new URL(origin);
  if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol)) throw new Error('APP_ORIGIN must be one exact origin');
  if ((production && url.protocol !== 'https:') || (!production && !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) throw new Error('Public hosting requires NODE_ENV=production and HTTPS');
  const enabled = env.ENABLE_AI === 'true';
  const localTest = env.LOCAL_TEST_MODE === 'true';
  if (localTest && (production || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) throw new Error('LOCAL_TEST_MODE 僅限本機開發，正式環境不可啟用。');
  const secret = env.SESSION_SECRET || (enabled || production ? '' : randomBytes(32).toString('hex'));
  if (secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 random characters');
  const codeHash = env.CLASSROOM_CODE_SHA256 || '';
  const model = env.OPENAI_MODEL || 'gpt-5.4-mini-2026-03-17';
  const apiKey = env.OPENAI_API_KEY || '';
  if (enabled && !apiKey.trim()) throw new Error('OPENAI_API_KEY 尚未填寫：請在專案根目錄 .env 的 OPENAI_API_KEY= 後貼上金鑰，再執行 npm start。');
  const toMicro = (value, name) => {
    if (!/^\d+(\.\d{1,6})?$/.test(value)) throw new Error(`${name} must be a positive decimal TWD amount`);
    const n = Math.round(Number(value) * 1e6);
    if (!Number.isSafeInteger(n) || n <= 0) throw new Error(`${name} is out of range`);
    return n;
  };
  const monthlyCap = toMicro(env.AI_MONTHLY_BUDGET_TWD || '700', 'AI_MONTHLY_BUDGET_TWD');
  const callCost = enabled ? toMicro(env.AI_MAX_CALL_TWD || '', 'AI_MAX_CALL_TWD') : 1000000;
  // 整理一段觀察回答：輸入約 1,000 tokens、輸出上限 1,500 tokens，NT$0.3 已含匯率緩衝
  const notesCost = toMicro(env.NOTES_MAX_CALL_TWD || '0.3', 'NOTES_MAX_CALL_TWD');
  // 發現頁出題：輸入最多約 2,500 tokens（出題規則加場景資料）、輸出上限 1,500 tokens，比整理句子貴，另外預留
  const findCost = toMicro(env.FIND_MAX_CALL_TWD || '0.5', 'FIND_MAX_CALL_TWD');
  // 像什麼零件：一次請求最多問兩次，合計輸入約 3,800 tokens、輸出上限 1,200 tokens；同一句的結果伺服器會記住，不重複扣
  const likenessCost = toMicro(env.LIKENESS_MAX_CALL_TWD || '0.4', 'LIKENESS_MAX_CALL_TWD');
  if (monthlyCap > 700000000 || (enabled && (callCost > monthlyCap || notesCost > monthlyCap || findCost > monthlyCap || likenessCost > monthlyCap))) throw new Error('AI budget must stay within NT$700 and cover one call');
  if (enabled && ((!localTest && !/^[a-f0-9]{64}$/.test(codeHash)) || !apiKey || model !== 'gpt-5.4-mini-2026-03-17')) throw new Error('AI requires a classroom hash (except local testing), OpenAI API key, and supported pinned OpenAI model');
  return { production, localTest, origin, host: url.host, secret, codeHash, model, apiKey, enabled, monthlyCap, callCost, notesCost, findCost, likenessCost,
    port: Number(env.PORT || url.port || 8080), dbPath: resolve(env.STATE_DB || '.runtime/transform.sqlite') };
}
