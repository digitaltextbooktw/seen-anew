/**
 * Cloudflare Worker：提供 site_v2 網頁，以及唯一一個 AI 功能 /api/notes（整理觀察句子）。
 * 不用登入；OpenAI 金鑰存在 Worker 的 secret，網頁拿不到。
 * 防亂用：只開放這一種用途、模型和提示寫死、每個連線來源限頻率、每月花費上限存在 D1（重新部署不歸零）。
 */
import { openaiNotes, validateNotesInput, validateSentences } from '../server/notes.mjs';

const MODEL = 'gpt-5.4-mini-2026-03-17';
const MAX_BODY = 4096;

class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

const json = (status, data, extra = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
});

/** 新台幣金額轉成百萬分之一元的整數，避免小數誤差 */
function toMicro(value, name) {
  if (!/^\d+(\.\d{1,6})?$/.test(value || '')) throw new Error(`${name} must be a positive decimal TWD amount`);
  const n = Math.round(Number(value) * 1e6);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error(`${name} is out of range`);
  return n;
}

const monthTaipei = (now) => new Date(now + 8 * 3600000).toISOString().slice(0, 7);

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 計數器：視窗內超過 max 次就拒絕 */
async function limit(db, id, max, windowMs, now) {
  const row = await db.prepare(`INSERT INTO rates (id, count, expires) VALUES (?1, 1, ?2)
    ON CONFLICT(id) DO UPDATE SET
      count = CASE WHEN expires <= ?3 THEN 1 ELSE count + 1 END,
      expires = CASE WHEN expires <= ?3 THEN ?2 ELSE expires END
    RETURNING count`).bind(id, now + windowMs, now).first();
  if (!row || row.count > max) throw new ApiError(429, 'rate_limited');
}

/** 呼叫前先扣額度；超過每月上限就不扣、直接拒絕。失敗不退回，重試不會讓花費失控 */
async function charge(db, month, cost, cap) {
  const row = await db.prepare(`INSERT INTO budget (month, reserved) VALUES (?1, ?2)
    ON CONFLICT(month) DO UPDATE SET reserved = reserved + ?2 WHERE reserved + ?2 <= ?3
    RETURNING reserved`).bind(month, cost, cap).first();
  if (!row) throw new ApiError(429, 'budget_exhausted');
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type') || '') || request.headers.get('content-encoding')) throw new ApiError(415, 'invalid_input');
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) throw new ApiError(413, 'invalid_input');
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BODY) throw new ApiError(413, 'invalid_input');
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new ApiError(400, 'invalid_input'); }
}

async function api(request, env, ctx, url) {
  if (url.search) throw new ApiError(400, 'invalid_input');
  const enabled = typeof env.OPENAI_API_KEY === 'string' && env.OPENAI_API_KEY.trim() !== '';

  if (url.pathname === '/api/session' && request.method === 'GET') {
    // 不用登入：網頁只需要知道 AI 開著。csrf 欄位讓網頁照原本的流程送出
    return json(200, enabled ? { enabled: true, csrf: 'open' } : { enabled: false });
  }
  if (url.pathname !== '/api/notes') throw new ApiError(404, 'not_found');
  if (request.method !== 'POST') throw new ApiError(405, 'method_not_allowed');
  // 只接受從這個網站自己的網頁送出的請求
  if (request.headers.get('origin') !== url.origin || request.headers.get('x-requested-with') !== 'xiangshenme') throw new ApiError(403, 'forbidden');
  if (!enabled) throw new ApiError(503, 'unavailable');
  if (env.OPENAI_MODEL !== MODEL) throw new Error('unsupported model');

  const cap = toMicro(env.AI_MONTHLY_BUDGET_TWD, 'AI_MONTHLY_BUDGET_TWD');
  const cost = toMicro(env.NOTES_MAX_CALL_TWD, 'NOTES_MAX_CALL_TWD');
  if (cap > 700e6 || cost > cap) throw new Error('budget out of range');

  const now = Date.now();
  const db = env.DB;
  const ip = await sha256(`ip:${request.headers.get('cf-connecting-ip') || 'unknown'}`);
  // 一個人一分鐘說不到 20 段；全站一天 3000 次已遠超過自己用的量
  await limit(db, `notes-minute:${ip}`, 20, 60000, now);
  await limit(db, `notes-day:${ip}`, 300, 86400000, now);
  await limit(db, 'notes-site-day', 3000, 86400000, now);
  if (Math.random() < 0.02) ctx.waitUntil(db.prepare('DELETE FROM rates WHERE expires <= ?1').bind(now).run());

  const input = validateNotesInput(await readJson(request));
  if (!input) throw new ApiError(400, 'invalid_input');

  await charge(db, monthTaipei(now), cost, cap);
  // Workers 的 fetch 不支援 redirect: 'error'，改成 manual：被轉址時拿到 3xx，當成失敗
  const fetchNoRedirect = (u, init) => fetch(u, { ...init, redirect: 'manual' });
  let sentences = null;
  try { sentences = validateSentences(await openaiNotes(input, { apiKey: env.OPENAI_API_KEY, model: MODEL }, fetchNoRedirect), input); }
  catch { sentences = null; }
  if (!sentences) throw new ApiError(503, 'unavailable');
  return json(200, { sentences });
}

let inlineHash = null; // index.html 裡 importmap 的 hash，給 CSP 用
async function securityHeaders(env, url) {
  if (inlineHash === null) {
    const index = await (await env.ASSETS.fetch(new URL('/', url))).text();
    const importMap = index.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] || '';
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(importMap));
    inlineHash = btoa(String.fromCharCode(...new Uint8Array(buf)));
  }
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
    'Strict-Transport-Security': 'max-age=31536000',
    'Content-Security-Policy': `default-src 'self'; script-src 'self' https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js 'sha256-${inlineHash}'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`,
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(request, env, ctx, url); }
      catch (error) {
        // 不把上游回應、金鑰、學生的話或錯誤細節傳回網頁
        const status = error instanceof ApiError ? error.status : 503;
        return json(status, { error: error instanceof ApiError ? error.code : 'unavailable' }, status === 429 ? { 'Retry-After': '10' } : {});
      }
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(await securityHeaders(env, url))) out.headers.set(k, v);
    return out;
  },
};
