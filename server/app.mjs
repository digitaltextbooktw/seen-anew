import { createServer } from 'node:http';
import { createHash, createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep, extname } from 'node:path';
import { Ledger, ApiError } from './ledger.mjs';
import { openaiNotes, validateNotesInput, validateSentences, openaiFix, validateFixInput, validateFixed } from './notes.mjs';
import { openaiFind, validateFindInput, validateQuestions } from './find.mjs';
import { openaiLikeness, validateLikenessInput, validateLikeness, likenessWithoutAi } from './likeness.mjs';

const ROOT = fileURLToPath(new URL('../site_v2/', import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const sha = s => createHash('sha256').update(s).digest('hex');
const equal = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};
const monthTaipei = now => new Date(now + 8 * 3600000).toISOString().slice(0, 7);

async function jsonBody(req) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || req.headers['content-encoding']) throw new ApiError(415, 'invalid_input');
  if (Number(req.headers['content-length'] || 0) > 4096) throw new ApiError(413, 'invalid_input');
  let bytes = 0; const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 4096) throw new ApiError(413, 'invalid_input');
    chunks.push(chunk);
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { throw new ApiError(400, 'invalid_input'); }
}

export function canAutoLogin(config, req) {
  return config.localTest === true && !config.production && config.enabled &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(config.origin).hostname) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
    req.headers['sec-fetch-site'] === 'same-origin' && req.headers['x-requested-with'] === 'xiangshenme' &&
    !Object.keys(req.headers).some(h => h === 'forwarded' || h === 'x-real-ip' || h.startsWith('x-forwarded-'));
}

export async function createApp(config, { notesProvider = openaiNotes, findProvider = openaiFind, fixProvider = openaiFix, likenessProvider = openaiLikeness, clock = Date.now } = {}) {
  const ledger = new Ledger(config.dbPath);
  // 像什麼零件：同一個素材、同一句話的結果記起來（全班很多人會寫一樣的），之後不再問 AI、不再扣額度；重開伺服器會清掉
  const likenessCache = new Map();
  let running = 0; // 正在等 AI 回覆的整理數
  const staticRoot = await realpath(ROOT);
  const index = await readFile(resolve(staticRoot, 'index.html'), 'utf8');
  // 瀏覽器算 hash 前會把 CRLF 轉成 LF，這裡照做，Windows 上的檔案才對得上
  const importMap = (index.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] || '').replace(/\r\n?/g, '\n');
  const inlineHash = createHash('sha256').update(importMap).digest('base64');
  const digest = (scope, value) => createHmac('sha256', config.secret).update(`${scope}:${value}`).digest('hex');
  const cookieName = config.production ? '__Host-xiang-session' : 'xiang-session';
  const csrfFor = token => digest('csrf', token);
  const getToken = req => {
    const match = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(`${cookieName}=`));
    const token = match?.slice(cookieName.length + 1);
    return /^[a-f0-9]{64}$/.test(token || '') ? token : null;
  };
  const cookie = (token, age = 28800) => `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${config.production ? '; Secure' : ''}`;
  function headers(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self' https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js 'sha256-${inlineHash}'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`);
    if (config.production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  }
  function send(res, status, data) {
    if (res.destroyed) return;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  }
  async function handle(req, res) {
    headers(res);
    if (req.headers.host !== config.host) throw new ApiError(403, 'forbidden');
    if (!req.url?.startsWith('/') || req.url.startsWith('//') || /[\\\u0000]/u.test(req.url)) throw new ApiError(400, 'invalid_input');
    const url = new URL(req.url, config.origin);
    if (url.pathname.startsWith('/api/')) {
      if (url.search) throw new ApiError(400, 'invalid_input');
      const now = clock(); ledger.cleanup(now);
      // Global first: attackers cannot grow the per-IP table without a bound.
      ledger.limit('api-global', 1200, 60000, now);
      // Never trust client-supplied X-Forwarded-For; a school can share one IP.
      const ip = digest('ip', req.socket.remoteAddress || 'unknown');
      ledger.limit(`api:${ip}`, 600, 60000, now);
      if (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) throw new ApiError(403, 'forbidden');
      if (req.headers.origin && req.headers.origin !== config.origin) throw new ApiError(403, 'forbidden');
      if (!['GET', 'POST', 'DELETE'].includes(req.method)) throw new ApiError(405, 'method_not_allowed');
      if (req.method !== 'GET' && (req.headers.origin !== config.origin || req.headers['x-requested-with'] !== 'xiangshenme')) throw new ApiError(403, 'forbidden');
      const token = getToken(req), id = token ? digest('session', token) : null;
      const signedIn = ledger.session(id, now);
      if (url.pathname === '/api/session' && req.method === 'GET') {
        const localTest = canAutoLogin(config, req);
        if (!signedIn && localTest) {
          ledger.limit(`local-login:${ip}`, 30, 60000, now);
          const nextToken = randomBytes(32).toString('hex');
          ledger.login(digest('session', nextToken), id, now);
          res.setHeader('Set-Cookie', cookie(nextToken));
          send(res, 200, { enabled: true, localTest: true, csrf: csrfFor(nextToken) }); return;
        }
        send(res, 200, { enabled: config.enabled, ...(localTest ? { localTest: true } : {}), ...(signedIn ? { csrf: csrfFor(token) } : {}) }); return;
      }
      if (url.pathname === '/api/session' && req.method === 'POST') {
        if (!config.enabled) throw new ApiError(503, 'unavailable');
        ledger.limit('login-global', 120, 600000, now);
        ledger.limit(`login:${ip}`, 60, 600000, now);
        const body = await jsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || typeof body.code !== 'string' || body.code.length > 128 || body.code.length < 24 || !equal(sha(body.code), config.codeHash)) throw new ApiError(401, 'unauthorized');
        const nextToken = randomBytes(32).toString('hex');
        ledger.login(digest('session', nextToken), id, now);
        res.setHeader('Set-Cookie', cookie(nextToken));
        send(res, 200, { csrf: csrfFor(nextToken) }); return;
      }
      if (!signedIn) throw new ApiError(401, 'unauthorized');
      if (req.method !== 'GET' && !equal(req.headers['x-csrf-token'], csrfFor(token))) throw new ApiError(403, 'forbidden');
      if (url.pathname === '/api/session' && req.method === 'DELETE') {
        ledger.logout(id); res.setHeader('Set-Cookie', cookie('', 0)); send(res, 200, { ok: true }); return;
      }
      if (!['/api/notes', '/api/find', '/api/fix', '/api/likeness'].includes(url.pathname) || req.method !== 'POST') throw new ApiError(404, 'not_found');
      if (!config.enabled) throw new ApiError(503, 'unavailable');
      if (url.pathname === '/api/likeness') {
        // 像什麼零件：名牌改了才呼叫一次；一個場景最多十幾個物件
        ledger.limit(`likeness-minute:${id}`, 12, 60000, now);
        ledger.limit(`likeness-day:${id}`, 150, 86400000, now);
        ledger.limit('likeness-class-day', 2000, 86400000, now);
        const input = validateLikenessInput(await jsonBody(req));
        if (!input) throw new ApiError(400, 'invalid_input');
        const key = `${input.asset}|${input.pose}|${input.text}`;
        const known = likenessWithoutAi(input) || likenessCache.get(key);
        if (known) { send(res, 200, known); return; }
        if (running >= 20) throw new ApiError(429, 'busy');
        ledger.charge(monthTaipei(now), config.likenessCost, config.monthlyCap);
        running++;
        try {
          let result;
          try { result = validateLikeness(await likenessProvider(input, config), input); }
          catch { result = null; }
          if (!result) throw new ApiError(503, 'unavailable');
          if (likenessCache.size >= 500) likenessCache.delete(likenessCache.keys().next().value);
          likenessCache.set(key, result);
          send(res, 200, result);
        } finally { running--; }
        return;
      }
      if (url.pathname === '/api/fix') {
        // 發現步驟修字：語音的回答累積幾句才送一次，次數算在整理句子的額度裡
        ledger.limit(`notes-minute:${id}`, 20, 60000, now);
        ledger.limit(`notes-day:${id}`, 300, 86400000, now);
        ledger.limit('notes-class-day', 3000, 86400000, now);
        const input = validateFixInput(await jsonBody(req));
        if (!input) throw new ApiError(400, 'invalid_input');
        if (running >= 20) throw new ApiError(429, 'busy');
        ledger.charge(monthTaipei(now), config.notesCost, config.monthlyCap);
        running++;
        try {
          let texts;
          try { texts = validateFixed(await fixProvider(input, config), input); }
          catch { texts = null; }
          if (!texts) throw new ApiError(503, 'unavailable');
          send(res, 200, { texts });
        } finally { running--; }
        return;
      }
      if (url.pathname === '/api/find') {
        // 發現步驟出題：進這一步、場景或觀察有變才呼叫一次
        ledger.limit(`find-minute:${id}`, 6, 60000, now);
        ledger.limit(`find-day:${id}`, 80, 86400000, now);
        ledger.limit('find-class-day', 1500, 86400000, now);
        const input = validateFindInput(await jsonBody(req));
        if (!input) throw new ApiError(400, 'invalid_input');
        if (running >= 20) throw new ApiError(429, 'busy');
        ledger.charge(monthTaipei(now), config.findCost, config.monthlyCap);
        running++;
        try {
          let questions;
          try { questions = validateQuestions(await findProvider(input, config), input); }
          catch { questions = null; }
          if (!questions) throw new ApiError(503, 'unavailable');
          send(res, 200, questions);
        } finally { running--; }
        return;
      }
      // 一題一次呼叫：一個學生一分鐘答不到 20 題，一節課全班約數百次
      ledger.limit(`notes-minute:${id}`, 20, 60000, now);
      ledger.limit(`notes-day:${id}`, 300, 86400000, now);
      ledger.limit('notes-class-day', 3000, 86400000, now);
      const input = validateNotesInput(await jsonBody(req));
      if (!input) throw new ApiError(400, 'invalid_input');
      if (running >= 20) throw new ApiError(429, 'busy');
      // 呼叫前先扣額度；失敗或斷線不退回，重試不會讓花費失控，重開伺服器也不會歸零
      ledger.charge(monthTaipei(now), config.notesCost, config.monthlyCap);
      running++;
      try {
        let sentences;
        try { sentences = validateSentences(await notesProvider(input, config), input); }
        catch { sentences = null; }
        if (!sentences) throw new ApiError(503, 'unavailable');
        send(res, 200, { sentences });
      } finally { running--; }
      return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) throw new ApiError(405, 'method_not_allowed');
    let path;
    try { path = decodeURIComponent(url.pathname); } catch { throw new ApiError(400, 'invalid_input'); }
    if (path === '/') path = '/index.html';
    if (path.split('/').some(p => p.startsWith('.')) || path.includes('\\') || path.includes('\0') || !MIME[extname(path)]) throw new ApiError(404, 'not_found');
    let file;
    try { file = await realpath(resolve(staticRoot, '.' + path)); } catch { throw new ApiError(404, 'not_found'); }
    if (!file.startsWith(staticRoot + sep)) throw new ApiError(404, 'not_found');
    const info = await stat(file);
    if (!info.isFile() || info.size > 8 * 1024 * 1024) throw new ApiError(404, 'not_found');
    const content = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)], 'Content-Length': content.length, 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : content);
  }
  const server = createServer({ maxHeaderSize: 8192, requestTimeout: 10000, headersTimeout: 10000, connectionsCheckingInterval: 1000 }, (req, res) => {
    handle(req, res).catch(error => {
      // Never expose upstream responses, keys, student text, stack traces or cookies.
      if (!res.headersSent) {
        if (error.status === 429 || error.code === 'pending') res.setHeader('Retry-After', '10');
        send(res, error instanceof ApiError ? error.status : 503, { error: error instanceof ApiError ? error.code : 'unavailable' });
      } else res.destroy();
      req.resume();
    });
  });
  server.maxConnections = 100;
  server.maxRequestsPerSocket = 100;
  server.keepAliveTimeout = 5000;
  server.on('clientError', (_error, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); });
  return { server, ledger };
}
