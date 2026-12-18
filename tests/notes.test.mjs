import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { createApp } from '../server/app.mjs';
import { readConfig } from '../server/config.mjs';
import { validateNotesInput, validateSentences } from '../server/notes.mjs';
import { ANGLES, QUESTIONS, questionsFor, questionGroup } from '../site_v2/js/data/prompts.js';

const CODE = 'test-class-code-with-at-least-24-characters';
const INPUT = { asset: '海綿', angle: '', text: '它是黃色的 然後摸起來軟軟的', fix: true };
const GOOD = { sentences: [{ text: '它是黃色的', angle: 'shape', source: 'seen' }, { text: '摸起來軟軟的', angle: 'texture', source: 'recalled' }] };

async function fixture(t, options = {}) {
  let calls = 0;
  const config = { ...readConfig({}), enabled: true, apiKey: 'server-secret-test-only', model: 'gpt-5.4-mini-2026-03-17', codeHash: createHash('sha256').update(CODE).digest('hex'), dbPath: ':memory:', notesCost: 300000, ...options.config };
  const app = await createApp(config, { notesProvider: async (...args) => { calls++; return options.provider ? options.provider(...args) : GOOD; } });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  config.origin = `http://127.0.0.1:${app.server.address().port}`; config.host = new URL(config.origin).host;
  t.after(async () => { await new Promise((resolve) => app.server.close(resolve)); app.ledger.close(); });
  const request = (path, { method = 'GET', body, headers = {}, auth } = {}) => {
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    return new Promise((resolve, reject) => {
      const req = httpRequest({ hostname: '127.0.0.1', port: app.server.address().port, path, method,
        headers: { Origin: config.origin, 'Content-Type': 'application/json', 'X-Requested-With': 'xiangshenme', ...(payload === undefined ? {} : { 'Content-Length': Buffer.byteLength(payload) }), ...(auth ? { Cookie: auth.cookie, 'X-CSRF-Token': auth.csrf } : {}), ...headers },
      }, (response) => {
        const chunks = []; response.on('data', (c) => chunks.push(c));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString();
          let data; try { data = JSON.parse(text); } catch { data = text; }
          resolve({ status: response.statusCode, headers: response.headers, data });
        });
      });
      req.on('error', reject); req.end(payload);
    });
  };
  const login = async () => {
    const r = await request('/api/session', { method: 'POST', body: { code: CODE } });
    assert.equal(r.status, 200);
    return { cookie: r.headers['set-cookie'][0].split(';')[0], csrf: r.data.csrf };
  };
  return { ...app, config, request, login, calls: () => calls };
}

test('每一組素材的每個角度都有問句', () => {
  const samples = [{ id: 'cat', cat: 'animal' }, { id: 'kid', cat: 'people' }, { id: 'cake', cat: 'food' }, { id: 'pencil', cat: 'stationery' }, { id: 'cup', cat: 'daily' }, { id: 'chair', cat: 'furniture' }, { id: 'bus', cat: 'outdoor' }, { id: 'school', cat: 'outdoor' }, { id: 'tree', cat: 'outdoor' }];
  assert.deepEqual(new Set(samples.map(questionGroup)), new Set(Object.keys(QUESTIONS).filter((k) => k !== 'all')));
  for (const a of samples) for (const angle of ANGLES) assert.ok(questionsFor(angle.id, a).length, `${a.id} ${angle.id}`);
  assert.equal(questionsFor('action', { id: 'cake', cat: 'food' })[0], '吃它的時候，要怎麼拿、怎麼吃？');
});

test('輸入檢查：欄位、項目、長度都要對', () => {
  assert.deepEqual(validateNotesInput(INPUT), INPUT);
  assert.equal(validateNotesInput({ ...INPUT, extra: 1 }), null);
  assert.equal(validateNotesInput({ ...INPUT, angle: 'smell' }), null);
  assert.deepEqual(validateNotesInput({ ...INPUT, angle: 'texture' }), { ...INPUT, angle: 'texture' });
  assert.equal(validateNotesInput({ ...INPUT, text: '，。 ' }), null);
  assert.equal(validateNotesInput({ ...INPUT, text: '字'.repeat(401) }), null);
  assert.equal(validateNotesInput({ ...INPUT, fix: 'true' }), null);
  assert.equal(validateNotesInput({ ...INPUT, text: '紅\u200b色' }).text, '紅 色');
});

test('AI 結果檢查：打字的回答不能改字，語音的回答不能多出一堆字', () => {
  const typed = { ...INPUT, fix: false };
  assert.deepEqual(validateSentences(GOOD, typed), GOOD.sentences);
  const S = (text, angle = 'shape', source = 'seen') => ({ sentences: [{ text, angle, source }] });
  assert.equal(validateSentences(S('它是黃顏色的'), typed), null);
  assert.deepEqual(validateSentences(S('它是黃顏色的。'), INPUT), [{ text: '它是黃顏色的', angle: 'shape', source: 'seen' }]);
  assert.equal(validateSentences(S('它是黃色的，而且散發著溫暖柔和的光芒，像是午後的陽光一樣'), INPUT), null);
  assert.equal(validateSentences({ sentences: [] }, INPUT), null);
  assert.equal(validateSentences(S('黃色', 'nope'), INPUT), null);
  assert.equal(validateSentences(S('黃色', 'shape', 'maybe'), INPUT), null);
  assert.equal(validateSentences({ sentences: [{ text: '黃色', angle: 'shape', source: 'seen', extra: 1 }] }, INPUT), null);
});

test('網站可以用麥克風，相機和定位照樣關閉', async (t) => {
  const f = await fixture(t);
  const r = await f.request('/api/session');
  assert.equal(r.headers['permissions-policy'], 'camera=(), microphone=(self), geolocation=()');
});

test('沒登入、少了 CSRF、跨站請求都在呼叫 AI 之前擋下', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.request('/api/notes', { method: 'POST', body: INPUT })).status, 401);
  const auth = await f.login();
  assert.equal((await f.request('/api/notes', { method: 'POST', body: INPUT, auth: { ...auth, csrf: 'x' } })).status, 403);
  assert.equal((await f.request('/api/notes', { method: 'POST', body: INPUT, auth, headers: { Origin: 'https://evil.test' } })).status, 403);
  assert.equal((await f.request('/api/notes', { method: 'POST', body: { ...INPUT, angle: 'x' }, auth })).status, 400);
  assert.equal(f.calls(), 0);
  const ok = await f.request('/api/notes', { method: 'POST', body: INPUT, auth });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data, GOOD);
  assert.equal(f.calls(), 1);
});

test('AI 回了不合格的結果，網頁收到失敗，保留原本切好的句子', async (t) => {
  const f = await fixture(t, { provider: () => ({ sentences: [{ text: '完全不同的一句話', angle: 'shape', source: 'seen' }] }) });
  const auth = await f.login();
  const r = await f.request('/api/notes', { method: 'POST', body: { ...INPUT, fix: false }, auth });
  assert.equal(r.status, 503);
  assert.deepEqual(r.data, { error: 'unavailable' });
});

test('AI 出錯時不把錯誤內容回給網頁', async (t) => {
  const f = await fixture(t, { provider: () => { throw new Error('sk-secret upstream detail'); } });
  const auth = await f.login();
  const r = await f.request('/api/notes', { method: 'POST', body: INPUT, auth });
  assert.equal(r.status, 503);
  assert.ok(!JSON.stringify(r.data).includes('secret'));
});

test('每月額度用完就停止呼叫 AI', async (t) => {
  const f = await fixture(t, { config: { monthlyCap: 600000, notesCost: 300000 } });
  const auth = await f.login();
  assert.equal((await f.request('/api/notes', { method: 'POST', body: INPUT, auth })).status, 200);
  assert.equal((await f.request('/api/notes', { method: 'POST', body: INPUT, auth })).status, 200);
  const third = await f.request('/api/notes', { method: 'POST', body: INPUT, auth });
  assert.equal(third.status, 429);
  assert.equal(third.data.error, 'budget_exhausted');
  assert.equal(f.calls(), 2);
});

test('AI 關閉時網頁看得出來，不呼叫 AI', async (t) => {
  const f = await fixture(t, { config: { enabled: false } });
  const s = await f.request('/api/session');
  assert.equal(s.data.enabled, false);
  assert.equal(f.calls(), 0);
});

test('本機測試模式自動登入後就能整理', async (t) => {
  const f = await fixture(t, { config: { localTest: true, codeHash: '' } });
  const info = await f.request('/api/session', { headers: { 'Sec-Fetch-Site': 'same-origin' } });
  assert.equal(info.data.localTest, true);
  const auth = { cookie: info.headers['set-cookie'][0].split(';')[0], csrf: info.data.csrf };
  assert.equal((await f.request('/api/notes', { method: 'POST', body: INPUT, auth })).status, 200);
});

test('額度設定：沒填就用 NT$0.3，超過每月上限的設定拒絕啟動', () => {
  assert.equal(readConfig({}).notesCost, 300000);
  assert.throws(() => readConfig({ NOTES_MAX_CALL_TWD: 'abc' }));
  assert.throws(() => readConfig({ NOTES_MAX_CALL_TWD: '0' }));
});
