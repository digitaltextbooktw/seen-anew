import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLikeness, validateLikenessInput, openaiLikeness } from '../server/likeness.mjs';
import { allowedParts } from '../site_v2/js/models/likeness-profiles.js';

const sponge = { asset: 'sponge', pose: '', object: '菜瓜布', text: '菜瓜布像汽車' };
const part = (id, more = {}) => ({ id, count: 0, color: '', size: 'medium', ...more });
const answer = (category, parts, more = {}) => ({ target: '東西', category, without: [], parts, ...more });
const ids = (r) => r.parts.map((p) => p.id);

test('只有生物、交通工具、建築、花會變形；其他類別一律不變形', () => {
  for (const c of ['creature', 'vehicle', 'building', 'flower']) assert.equal(validateLikeness(answer(c, [part('wheels')]), sponge).kind, 'parts', c);
  for (const c of ['thing', 'detail', 'improper']) assert.deepEqual(validateLikeness(answer(c, [part('wheels')]), sponge), { kind: 'nofit', target: '東西', parts: [] }, c);
  for (const c of ['abstract', 'unclear']) assert.deepEqual(validateLikeness(answer(c, [part('wheels')]), sponge), { kind: 'abstract', target: '', parts: [] }, c);
  assert.equal(validateLikeness(answer('weird', []), sponge), null);
});

test('挑不出零件就不變形', () => {
  assert.equal(validateLikeness(answer('vehicle', []), sponge).kind, 'nofit');
  assert.equal(validateLikeness(answer('vehicle', [part('laser')]), sponge).kind, 'nofit');
});

test('零件要在清單裡、不重複，數量和顏色不合格就用預設', () => {
  const r = validateLikeness(answer('vehicle', [
    part('wheels', { count: 5, color: 'red', size: 'huge' }),
    part('wheels', { count: 4 }),
    part('headlights', { count: 3, color: '#FFEE00', size: 'small' }),
  ]), sponge);
  assert.deepEqual(r.parts, [part('wheels'), part('headlights', { color: '#ffee00', size: 'small' })]);
});

test('生物一定有眼睛，眼睛和嘴巴不換顏色', () => {
  const r = validateLikeness(answer('creature', [part('tail'), part('eyes', { color: '#0000ff' }), part('mouth', { color: '#0000ff' })]), sponge);
  assert.deepEqual(ids(r), ['eyes', 'tail', 'mouth']);
  assert.ok(r.parts.every((p) => p.color === ''));
  assert.deepEqual(ids(validateLikeness(answer('creature', [part('tentacles')]), { ...sponge, asset: 'cup' })), ['eyes', 'tentacles']);
  // 交通工具不會自動長眼睛
  assert.deepEqual(ids(validateLikeness(answer('vehicle', [part('wheels')]), sponge)), ['wheels']);
});

test('學生說沒有的部位一定拿掉', () => {
  const r = validateLikeness(answer('creature', [part('eyes'), part('mouth'), part('legs')], { without: ['eyes'] }), sponge);
  assert.deepEqual(ids(r), ['mouth', 'legs']);
  assert.equal(validateLikeness(answer('building', [part('roof')], { without: ['roof'] }), sponge).kind, 'nofit');
});

test('素材本身已經有的部位不再加', () => {
  const cat = { asset: 'cat', pose: 'sit', object: '貓', text: '貓像老虎' };
  for (const id of ['eyes', 'mouth', 'beak', 'roundEars', 'pointyEars', 'legs', 'tail']) assert.ok(!allowedParts('cat', 'sit').includes(id), id);
  assert.equal(validateLikeness(answer('creature', [part('eyes'), part('tail')]), cat).kind, 'nofit');
  assert.deepEqual(ids(validateLikeness(answer('creature', [part('wings'), part('halo')]), cat)), ['wings', 'halo']);
  assert.ok(!allowedParts('car').includes('wheels'));
  assert.ok(!allowedParts('person', 'stand').includes('eyes'));
});

test('同一個位置只留先挑的那一種', () => {
  const r = validateLikeness(answer('creature', [part('legs'), part('wheels'), part('horns'), part('roundEars'), part('beak'), part('mouth'), part('wings'), part('planeWings')]), sponge);
  assert.deepEqual(ids(r), ['eyes', 'legs', 'horns', 'beak', 'wings']);
});

test('狀態有自己的清單：攤開的書不加翅膀', () => {
  assert.ok(allowedParts('book', 'closed').includes('wings'));
  assert.ok(!allowedParts('book', 'open').includes('wings'));
});

test('跟著別的零件一起開放的零件', () => {
  assert.ok(allowedParts('apple').includes('beak'));
  assert.ok(!allowedParts('banana').includes('beak')); // 眼睛貼在側面的扁長物件不加鳥嘴
  assert.ok(allowedParts('person', 'stand').includes('halo'));
  assert.ok(allowedParts('waterbottle').includes('rocketFins'));
  assert.ok(!allowedParts('car').includes('rocketFins'));
});

test('沒有零件可加的素材不呼叫 AI', async () => {
  const input = validateLikenessInput({ asset: 'chair', pose: '', object: '椅子', text: '椅子像長頸鹿' });
  const r = await openaiLikeness(input, {}, () => { throw new Error('不該呼叫'); });
  assert.equal(validateLikeness(r, input).kind, 'nofit');
});

test('輸入要是認得的素材和一句話', () => {
  assert.deepEqual(validateLikenessInput({ asset: 'sponge', pose: '', object: '菜瓜布', text: ' 菜瓜布像汽車 ' }), sponge);
  assert.equal(validateLikenessInput({ asset: 'spaceship', pose: '', object: '太空船', text: '像汽車' }), null);
  assert.equal(validateLikenessInput({ asset: 'sponge', pose: '', object: '菜瓜布', text: 'x'.repeat(81) }), null);
  assert.equal(validateLikenessInput({ asset: 'sponge', pose: '', object: '菜瓜布', text: '像汽車', extra: 1 }), null);
});

test('多角度檢查後訂的規則：魚鰭和尾巴擇一，接不住的零件不給', () => {
  const banana = { asset: 'banana', pose: '', object: '香蕉', text: '香蕉像海豚' };
  assert.deepEqual(ids(validateLikeness(answer('creature', [part('fins'), part('tail')]), banana)).filter((x) => ['fins', 'tail'].includes(x)), ['fins']);
  assert.ok(!allowedParts('cake').includes('roof'));
  assert.ok(!allowedParts('cake').includes('rocketFins'));
  assert.ok(!allowedParts('school').includes('arms'));
  assert.ok(!allowedParts('bowl').includes('wheels'));
  assert.ok(!allowedParts('schoolbag').includes('headlights'));
});

/* ---------- /api/likeness ---------- */

import { createHash } from 'node:crypto';
import { createApp } from '../server/app.mjs';
import { readConfig } from '../server/config.mjs';

async function fixture(t, provider, more = {}) {
  let calls = 0;
  const config = { ...readConfig({}), enabled: true, localTest: true, apiKey: 'server-secret-test-only', model: 'gpt-5.4-mini-2026-03-17', codeHash: createHash('sha256').update('x').digest('hex'), dbPath: ':memory:', ...more };
  const app = await createApp(config, { likenessProvider: async (...a) => { calls++; return provider(...a); } });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  config.origin = origin; config.host = new URL(origin).host;
  t.after(async () => { await new Promise((resolve) => app.server.close(resolve)); app.ledger.close(); });
  const base = { Origin: origin, 'Content-Type': 'application/json', 'X-Requested-With': 'xiangshenme', 'Sec-Fetch-Site': 'same-origin' };
  const s = await fetch(`${origin}/api/session`, { headers: base });
  const auth = { Cookie: s.headers.get('set-cookie').split(';')[0], 'X-CSRF-Token': (await s.json()).csrf };
  const post = async (body, headers = auth) => {
    const r = await fetch(`${origin}/api/likeness`, { method: 'POST', headers: { ...base, ...headers }, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json() };
  };
  return { post, calls: () => calls };
}

const CAR = answer('vehicle', [part('wheels', { count: 4 }), part('headlights')]);

test('/api/likeness：登入後挑零件；沒登入、輸入不對都在呼叫 AI 之前擋下', async (t) => {
  const f = await fixture(t, () => CAR);
  assert.equal((await f.post(sponge, {})).status, 401);
  assert.equal((await f.post({ ...sponge, asset: 'spaceship' })).status, 400);
  assert.equal(f.calls(), 0);
  const ok = await f.post(sponge);
  assert.equal(ok.status, 200);
  assert.equal(ok.data.kind, 'parts');
  assert.deepEqual(ok.data.parts.map((p) => p.id), ['wheels', 'headlights']);
});

test('/api/likeness：同一個素材、同一句話第二次不再問 AI、不再扣額度', async (t) => {
  assert.equal(readConfig({}).likenessCost, 400000);
  // 額度只夠一次
  const f = await fixture(t, () => CAR, { monthlyCap: 500000, likenessCost: 400000 });
  const first = await f.post(sponge);
  const again = await f.post(sponge);
  assert.equal(again.status, 200);
  assert.deepEqual(again.data, first.data);
  assert.equal(f.calls(), 1);
  // 換一句話就要再問，額度不夠了
  const other = await f.post({ ...sponge, text: '菜瓜布像烏龜' });
  assert.equal(other.status, 429);
  assert.equal(other.data.error, 'budget_exhausted');
  assert.equal(f.calls(), 1);
});

test('/api/likeness：AI 出錯時回失敗，不帶出錯誤內容，也不記住', async (t) => {
  let fail = true;
  const f = await fixture(t, () => { if (fail) throw new Error('sk-secret upstream detail'); return CAR; });
  const r = await f.post(sponge);
  assert.equal(r.status, 503);
  assert.ok(!JSON.stringify(r.data).includes('secret'));
  fail = false;
  assert.equal((await f.post(sponge)).status, 200);
  assert.equal(f.calls(), 2);
});

test('一次請求最多問 AI 兩次：連線失敗重試過，就不再因為沒挑零件多問一次', async () => {
  let calls = 0;
  const empty = { target: '汽車', category: 'vehicle', without: [], parts: [] };
  const body = (v) => new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(v) }] }] }), { status: 200 });
  const flaky = async () => { calls++; if (calls === 1) throw new Error('network'); return body(empty); };
  assert.deepEqual(await openaiLikeness(sponge, { apiKey: 'k', model: 'm' }, flaky), empty);
  assert.equal(calls, 2);
  // 不失敗時：沒挑零件會再問一次，一共兩次
  let n = 0;
  assert.deepEqual(await openaiLikeness(sponge, { apiKey: 'k', model: 'm' }, async () => { n++; return body(empty); }), empty);
  assert.equal(n, 2);
  // 每次的輸出上限是 600 tokens，預扣額照這個估
  let sent = null;
  await openaiLikeness(sponge, { apiKey: 'k', model: 'm' }, async (_u, init) => { sent = JSON.parse(init.body); return body({ ...empty, parts: [part('wheels', { count: 4 })] }); });
  assert.equal(sent.max_output_tokens, 600);
});

test('/api/likeness：沒有零件可加的素材不問 AI、不扣額度', async (t) => {
  const f = await fixture(t, () => CAR, { monthlyCap: 400000, likenessCost: 400000 });
  const chair = { asset: 'chair', pose: '', object: '椅子', text: '椅子像長頸鹿' };
  assert.deepEqual(await f.post(chair), { status: 200, data: { kind: 'nofit', target: '', parts: [] } });
  assert.equal(f.calls(), 0);
  // 額度還在，夠問一次
  assert.equal((await f.post(sponge)).status, 200);
});

test('記住結果的索引包含物件名稱：別人送假的名稱不會蓋掉正常的結果', async (t) => {
  const f = await fixture(t, (input) => (input.object === '菜瓜布' ? CAR : answer('thing', [])));
  const fake = await f.post({ ...sponge, object: '假的名稱' });
  assert.equal(fake.data.kind, 'nofit');
  const real = await f.post(sponge);
  assert.equal(real.data.kind, 'parts');
  assert.equal(f.calls(), 2);
});

test('會變形的類別卻沒挑到零件：前兩次不記，第三次才記住', async (t) => {
  const f = await fixture(t, () => answer('vehicle', []));
  for (let i = 0; i < 4; i++) assert.equal((await f.post(sponge)).data.kind, 'nofit');
  assert.equal(f.calls(), 3);
});

test('太陽的光芒一律是金黃色', () => {
  const apple = { asset: 'apple', pose: '', object: '蘋果', text: '蘋果像太陽' };
  const r = validateLikeness({ target: '太陽', category: 'flower', without: [], parts: [part('petals')] }, apple);
  assert.equal(r.parts[0].color, '#f6b93b');
});

test('生物只挑到臉：先不記住，下一個人問到比較完整的就記那個', async (t) => {
  let n = 0;
  const faceOnly = answer('creature', [part('eyes'), part('mouth')]);
  const full = answer('creature', [part('eyes'), part('mouth'), part('legs', { count: 4 }), part('tail')]);
  const f = await fixture(t, () => (++n === 1 ? faceOnly : full));
  const turtle = { ...sponge, text: '菜瓜布像烏龜' };
  assert.equal((await f.post(turtle)).data.parts.length, 2);
  assert.equal((await f.post(turtle)).data.parts.length, 4);
  assert.equal((await f.post(turtle)).data.parts.length, 4);
  assert.equal(f.calls(), 2);
});
