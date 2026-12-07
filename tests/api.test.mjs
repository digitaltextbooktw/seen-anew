import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { request as httpRequest } from 'node:http';
import { createApp, canAutoLogin } from '../server/app.mjs';
import { readConfig } from '../server/config.mjs';
import { Ledger } from '../server/ledger.mjs';
import { openaiRecipe } from '../server/provider.mjs';

const CODE = 'test-class-code-with-at-least-24-characters';
const INPUT = { baseId: 'sponge', like: '長了翅膀的探測器', because: '' };
const RECIPE = { version: 1, baseId: 'sponge', parts: ['wings','antenna'] };
async function fixture(t, options = {}) {
  let calls = 0;
  const config = { ...readConfig({}), enabled: true, apiKey: 'server-secret-test-only', model: 'gpt-5.4-mini-2026-03-17', codeHash: createHash('sha256').update(CODE).digest('hex'), dbPath: ':memory:', ...options.config };
  const app = await createApp(config, { clock: options.clock, provider: async (...args) => { calls++; return options.provider ? options.provider(...args) : RECIPE; } });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  config.origin = `http://127.0.0.1:${app.server.address().port}`; config.host = new URL(config.origin).host;
  t.after(async () => { await new Promise(resolve => app.server.close(resolve)); app.ledger.close(); });
  const request = async (path, { method = 'GET', body, headers = {}, auth, raw } = {}) => {
    const payload = raw ?? (body !== undefined ? JSON.stringify(body) : undefined);
    return new Promise((resolve, reject) => {
      const req = httpRequest({ hostname: '127.0.0.1', port: app.server.address().port, path, method,
        headers: { Origin: config.origin, 'Content-Type': 'application/json', 'X-Requested-With': 'xiangshenme', ...(payload === undefined ? {} : { 'Content-Length': Buffer.byteLength(payload) }), ...(auth ? { Cookie: auth.cookie, 'X-CSRF-Token': auth.csrf } : {}), ...headers },
      }, response => {
        const chunks = []; response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString();
          let data; try { data = JSON.parse(text); } catch { data = text; }
          resolve({ status: response.statusCode, headers: { get: key => { const h = response.headers[key.toLowerCase()]; return Array.isArray(h) ? h.join(', ') : h; } }, data });
        });
      });
      req.on('error', reject); req.end(payload);
    });
  };
  const login = async () => {
    const r = await request('/api/session', { method: 'POST', body: { code: CODE } });
    assert.equal(r.status, 200);
    return { cookie: r.headers.get('set-cookie').split(';')[0], csrf: r.data.csrf };
  };
  return { ...app, config, request, login, calls: () => calls };
}

test('AI disabled by default and incomplete or insecure configuration fails closed', () => {
  assert.equal(readConfig({}).enabled, false);
  for (const env of [{ ENABLE_AI: 'true' }, { APP_ORIGIN: 'http://public.example' }, { NODE_ENV: 'production', SESSION_SECRET: 'x'.repeat(32) }, { AI_MONTHLY_BUDGET_TWD: '701' }, { AI_MONTHLY_BUDGET_TWD: 'NaN' }]) assert.throws(() => readConfig(env));
  assert.throws(() => readConfig({ NODE_ENV: 'production', APP_ORIGIN: 'https://example.test', LOCAL_TEST_MODE: 'true' }), /LOCAL_TEST_MODE/);
});

test('local test mode creates a protected session without a classroom code', async t => {
  const f = await fixture(t, { config: { localTest: true, codeHash: '' } });
  const info = await f.request('/api/session', { headers: { 'Sec-Fetch-Site': 'same-origin' } });
  assert.equal(info.status, 200);
  assert.equal(info.data.localTest, true);
  assert.ok(info.data.csrf);
  const auth = { cookie: info.headers.get('set-cookie').split(';')[0], csrf: info.data.csrf };
  assert.equal((await f.request('/api/transform', { method: 'POST', auth, body: INPUT })).status, 200);
  assert.equal((await f.request('/api/transform', { method: 'POST', body: INPUT })).status, 401);
  assert.equal((await f.request('/api/transform', { method: 'POST', auth, body: INPUT, headers: { 'X-CSRF-Token': '' } })).status, 403);
});

test('automatic local sessions reject cross-origin, forwarded and non-loopback requests', async t => {
  const f = await fixture(t, { config: { localTest: true } });
  for (const headers of [{}, { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-origin', 'X-Requested-With': '' }, { 'Sec-Fetch-Site': 'same-origin', 'X-Forwarded-For': '127.0.0.1' }, { 'Sec-Fetch-Site': 'same-origin', Forwarded: 'for=127.0.0.1' }, { 'Sec-Fetch-Site': 'same-origin', Origin: 'https://evil.test' }]) {
    const info = await f.request('/api/session', { headers });
    assert.equal(info.headers.get('set-cookie'), undefined);
    assert.equal(info.data.csrf, undefined);
  }
  const req = { headers: { 'sec-fetch-site': 'same-origin', 'x-requested-with': 'xiangshenme' }, socket: { remoteAddress: '192.0.2.10' } };
  assert.equal(canAutoLogin(f.config, req), false);
  req.socket.remoteAddress = '127.0.0.1';
  assert.equal(canAutoLogin({ ...f.config, production: true }, req), false);
  assert.equal(canAutoLogin({ ...f.config, localTest: false }, req), false);
});
test('auth, CSRF, origin, method, input, and cookie protections precede provider calls', async t => {
  const f = await fixture(t);
  assert.equal((await f.request('/api/transform', { method: 'POST', body: INPUT })).status, 401);
  const auth = await f.login();
  const info = await f.request('/api/session', { auth });
  assert.equal(info.data.csrf, auth.csrf);
  const loginResponse = await f.request('/api/session', { method: 'POST', body: { code: CODE } });
  assert.match(loginResponse.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  for (const headers of [{ Origin: 'https://evil.test' }, { Origin: '' }, { 'X-CSRF-Token': '' }, { 'X-CSRF-Token': 'é'.repeat(64) }, { 'Sec-Fetch-Site': 'cross-site' }, { Host: 'evil.test' }, { 'X-Requested-With': '' }]) {
    assert.equal((await f.request('/api/transform', { method: 'POST', auth, body: INPUT, headers })).status, 403, JSON.stringify(headers));
  }
  assert.equal((await f.request('/api/transform', { method: 'POST', auth, body: { ...INPUT, url: 'http://localhost' } })).status, 400);
  assert.equal((await f.request('/api/transform', { method: 'POST', auth, raw: '{' })).status, 400);
  assert.equal((await f.request('/api/transform', { method: 'POST', auth, body: INPUT, headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await f.request('/api/transform', { method: 'POST', auth, raw: 'x'.repeat(4097) })).status, 413);
  assert.equal((await f.request('/api/transform', { method: 'PUT', auth })).status, 405);
  assert.equal(f.calls(), 0);
});
test('session logout and expiry invalidate access; forged forwarding headers do not bypass login limits', async t => {
  let now = Date.now(); const f = await fixture(t, { clock: () => now });
  const auth = await f.login();
  assert.equal((await f.request('/api/session', { method: 'DELETE', auth })).status, 200);
  assert.equal((await f.request('/api/transform', { method: 'POST', body: INPUT, auth })).status, 401);
  const second = await f.login(); now += 8 * 3600000 + 1;
  assert.equal((await f.request('/api/transform', { method: 'POST', body: INPUT, auth: second })).status, 401);
  for (let i = 0; i < 60; i++) assert.equal((await f.request('/api/session', { method: 'POST', body: { code: 'wrong'.repeat(6) }, headers: { 'X-Forwarded-For': `192.0.2.${i}` } })).status, 401);
  assert.equal((await f.request('/api/session', { method: 'POST', body: { code: CODE } })).status, 429);
});
test('presets are free, cache is shared, and distinct constraints have distinct cache keys', async t => {
  const f = await fixture(t); const auth = await f.login();
  const send = body => f.request('/api/transform', { method: 'POST', auth, body });
  assert.equal((await send({ baseId: 'sponge', like: '汽車', because: '' })).data.source, 'preset');
  assert.equal(f.calls(), 0);
  assert.equal((await send(INPUT)).data.source, 'ai');
  assert.equal((await send(INPUT)).data.source, 'cache');
  assert.equal(f.calls(), 1);
  assert.equal((await send({ ...INPUT, because: '有觸角' })).data.source, 'ai');
  assert.equal(f.calls(), 2);
  const rows = f.ledger.db.prepare('SELECT * FROM jobs').all();
  assert.ok(!JSON.stringify(rows).includes(INPUT.like), 'student descriptions are not stored');
});

test('empty recipes expire after a short cooldown instead of blocking retries for a month', async t => {
  let now = Date.now();
  const f = await fixture(t, { clock: () => now, provider: async () => ({ ...RECIPE, parts: [] }) });
  const auth = await f.login();
  const send = () => f.request('/api/transform', { method: 'POST', auth, body: INPUT });
  assert.equal((await send()).data.source, 'ai');
  assert.equal((await send()).data.source, 'cache');
  assert.equal(f.calls(), 1);
  now += 60001;
  assert.equal((await send()).data.source, 'ai');
  assert.equal(f.calls(), 2);
});

test('custom-only recipes are cached as successful geometry, not empty failures', async t => {
  let now = Date.now();
  const recipe = { version: 2, baseId: 'sponge', parts: [], primitives: [{ shape: 'cone', anchor: 'top', position: [0,0,0], size: [0.2,0.3,0.2], rotation: [0,0,0], color: '#cc9966' }] };
  const f = await fixture(t, { clock: () => now, provider: async () => recipe });
  const auth = await f.login();
  const send = () => f.request('/api/transform', { method: 'POST', auth, body: INPUT });
  assert.deepEqual((await send()).data.recipe, recipe);
  now += 60001;
  assert.equal((await send()).data.source, 'cache');
  assert.equal(f.calls(), 1);
});
test('30 simultaneous students share one in-flight provider call and one reservation', async t => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const f = await fixture(t, { provider: async () => { await gate; return RECIPE; } });
  const sessions = await Promise.all(Array.from({ length: 30 }, () => f.login()));
  const responses = sessions.map(auth => f.request('/api/transform', { method: 'POST', body: INPUT, auth }));
  await new Promise(resolve => setTimeout(resolve, 100)); release();
  const results = await Promise.all(responses);
  assert.ok(results.every(r => r.status === 200));
  assert.equal(f.calls(), 1);
  assert.equal(f.ledger.db.prepare('SELECT SUM(reserved) AS cost FROM budget').get().cost, f.config.callCost);
});
test('distinct bursts are bounded; monthly budget and provider failure cannot be bypassed', async t => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const f = await fixture(t, { config: { monthlyCap: 3000000 }, provider: async () => { await gate; return RECIPE; } });
  const sessions = await Promise.all(Array.from({ length: 30 }, () => f.login()));
  const pending = sessions.map((auth, i) => f.request('/api/transform', { method: 'POST', body: { ...INPUT, like: `探測器${i}` }, auth }));
  await new Promise(resolve => setTimeout(resolve, 100)); release();
  const results = await Promise.all(pending);
  assert.equal(results.filter(r => r.status === 200).length, 3);
  assert.equal(f.calls(), 3);
  const denied = await f.request('/api/transform', { method: 'POST', auth: sessions[0], body: { ...INPUT, like: '全新物件' } });
  assert.equal(denied.data.error, 'budget_exhausted');
  const failed = await fixture(t, { provider: async () => { throw new Error('secret key or upstream text'); } });
  const auth = await failed.login();
  for (let i = 0; i < 2; i++) {
    const response = await failed.request('/api/transform', { method: 'POST', auth, body: INPUT });
    assert.deepEqual(response.data, { error: 'unavailable' });
  }
  assert.equal(failed.calls(), 1);
  assert.equal(failed.ledger.db.prepare('SELECT SUM(reserved) AS cost FROM budget').get().cost, failed.config.callCost);
});
test('SQLite budget survives restart and is shared across independent connections', () => {
  const parent = resolve(tmpdir()); const dir = mkdtempSync(join(parent, 'xiang-budget-'));
  assert.ok(resolve(dir).startsWith(parent + sep));
  const file = join(dir, 'state.sqlite'); let a, b;
  try {
    a = new Ledger(file); b = new Ledger(file);
    a.reserve('one', '2026-12', 1, 2, 1000);
    b.reserve('two', '2026-12', 1, 2, 1000);
    assert.throws(() => b.reserve('three', '2026-12', 1, 2, 1000), /budget_exhausted/);
    a.close(); a = new Ledger(file);
    assert.equal(a.db.prepare('SELECT reserved FROM budget').get().reserved, 2);
    assert.throws(() => a.reserve('four', '2026-12', 1, 2, 100000), /budget_exhausted/);
  } finally { a?.close(); b?.close(); rmSync(dir, { recursive: true }); }
});
test('static serving cannot expose repository, server, database, or secrets', async t => {
  const f = await fixture(t);
  for (const path of ['/.env', '/.git/config', '/server/app.mjs', '/.runtime/transform.sqlite', '/%2e%2e/server/app.mjs', '/js/../../package.json', '/%2eenv', '/js/%5c..%5c.env']) assert.notEqual((await f.request(path)).status, 200, path);
  const page = await f.request('/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(!page.data.includes(f.config.apiKey));
});
test('provider only uses fixed HTTPS destination, structured output, bounded responses, and strict validation', async () => {
  const config = { model: 'gpt-5.4-mini-2026-03-17', apiKey: 'server-only' };
  const providerRecipe = { ...RECIPE, version: 2, primitives: [] };
  const wrap = value => new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] }));
  const result = await openaiRecipe(INPUT, config, async (url, opts) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.headers.Authorization, 'Bearer server-only');
    assert.equal(JSON.parse(opts.body).max_output_tokens, 3200);
    assert.ok(!opts.body.includes('server-only'));
    assert.equal(JSON.parse(opts.body).store, false);
    assert.equal(JSON.parse(opts.body).text.format.strict, true);
    assert.equal(JSON.parse(opts.body).reasoning.effort, 'low');
    return wrap(providerRecipe);
  });
  assert.deepEqual(result, providerRecipe);
  for (const reply of [() => wrap({ ...RECIPE, parts: ['javascript:alert(1)'] }), () => wrap({ ...RECIPE, script: 'eval()' }), () => new Response('x'.repeat(32769)), () => new Response('{}'), () => new Response('secret detail', { status: 429 })]) await assert.rejects(openaiRecipe(INPUT, config, async () => reply()));
});

test('production cookies are Secure and host-scoped; login rotates the previous token', async t => {
  const f = await fixture(t, { config: { production: true } });
  const old = await f.login();
  const rotated = await f.request('/api/session', { method: 'POST', auth: old, body: { code: CODE } });
  assert.equal(rotated.status, 200);
  const cookie = rotated.headers.get('set-cookie');
  assert.match(cookie, /^__Host-xiang-session=/);
  assert.match(cookie, /; Secure/);
  assert.ok(!cookie.includes('Domain='));
  assert.equal(rotated.headers.get('strict-transport-security'), 'max-age=31536000');
  assert.equal((await f.request('/api/transform', { method: 'POST', auth: old, body: INPUT })).status, 401);
});

test('per-session limits apply to cached traffic and malformed AI responses stay private', async t => {
  const f = await fixture(t); const auth = await f.login();
  for (let i = 0; i < 10; i++) assert.equal((await f.request('/api/transform', { method: 'POST', auth, body: INPUT })).status, 200);
  assert.equal((await f.request('/api/transform', { method: 'POST', auth, body: INPUT })).data.error, 'rate_limited');
  assert.equal(f.calls(), 1);
  const invalid = await fixture(t, { provider: async () => ({ ...RECIPE, script: 'malicious-script' }) });
  const invalidAuth = await invalid.login();
  const result = await invalid.request('/api/transform', { method: 'POST', auth: invalidAuth, body: INPUT });
  assert.deepEqual(result.data, { error: 'unavailable' });
  assert.equal(invalid.ledger.db.prepare("SELECT count(*) AS n FROM jobs WHERE state='ready'").get().n, 0);
});

test('budget rolls over at Taipei midnight and disabled AI makes no upstream call', async t => {
  let now = Date.parse('2026-12-31T15:59:00Z');
  const f = await fixture(t, { clock: () => now, config: { monthlyCap: 1000000 } });
  const auth = await f.login();
  const send = like => f.request('/api/transform', { method: 'POST', auth, body: { ...INPUT, like } });
  assert.equal((await send('探測器一')).status, 200);
  assert.equal((await send('探測器二')).data.error, 'budget_exhausted');
  now += 60000;
  assert.equal((await send('探測器二')).status, 200);
  assert.deepEqual(f.ledger.db.prepare('SELECT month FROM budget ORDER BY month').all().map(r => r.month), ['2026-12','2027-01']);
  const disabled = await fixture(t, { config: { enabled: false } });
  assert.deepEqual((await disabled.request('/api/session')).data, { enabled: false });
  assert.equal((await disabled.request('/api/session', { method: 'POST', body: { code: CODE } })).status, 503);
  assert.equal(disabled.calls(), 0);
});
