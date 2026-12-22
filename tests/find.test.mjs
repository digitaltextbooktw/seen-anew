import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../server/app.mjs';
import { readConfig } from '../server/config.mjs';
import { validateFindInput, validateQuestions } from '../server/find.mjs';

const INPUT = {
  objects: [
    { id: 'o0', name: '蛋糕', as: '城堡', likes: ['城堡'], notes: ['一層又一層', '摸起來軟軟的'], facts: ['城堡被放大了'], ask: ['detail', 'sense', 'extend'] },
    { id: 'o1', name: '小人', as: '', likes: [], notes: [], facts: [], ask: ['relation', 'view', 'change'] },
  ],
  facts: ['小人在城堡旁邊，城堡比小人大很多'],
  ask: ['detail', 'relation'],
  said: ['城堡有堅固的城牆'],
};
const GOOD = {
  all: ['你把它們擺在一起，變成了什麼樣的地方？', '看著這個畫面，你最想介紹哪個地方？'],
  objects: [
    { id: 'o0', questions: ['蛋糕一層一層的地方，變成了城堡的哪一部分？', '用蛋糕做成的城牆，手指壓下去會怎麼樣？'] },
    { id: 'o1', questions: ['如果你是小人，城堡看起來有多高？'] },
  ],
};

test('輸入檢查：欄位、物件數、長度、id 都要對', () => {
  assert.deepEqual(validateFindInput(INPUT), INPUT);
  assert.equal(validateFindInput({ ...INPUT, extra: 1 }), null);
  assert.equal(validateFindInput({ ...INPUT, objects: [] }), null);
  assert.equal(validateFindInput({ ...INPUT, objects: Array.from({ length: 7 }, (_, i) => ({ ...INPUT.objects[1], id: `o${i}` })) }), null);
  assert.equal(validateFindInput({ ...INPUT, objects: [INPUT.objects[0], { ...INPUT.objects[1], id: 'o0' }] }), null);
  assert.equal(validateFindInput({ ...INPUT, objects: [{ ...INPUT.objects[0], id: 'O-1' }] }), null);
  assert.equal(validateFindInput({ ...INPUT, objects: [{ ...INPUT.objects[0], as: '字'.repeat(13) }] }), null);
  assert.equal(validateFindInput({ ...INPUT, objects: [{ ...INPUT.objects[0], notes: ['字'.repeat(41)] }] }), null);
  assert.equal(validateFindInput({ ...INPUT, said: ['a', 'b', 'c', 'd', 'e'] }), null);
  assert.equal(validateFindInput({ ...INPUT, facts: [1] }), null);
  // 出題方向：每個物件和整個畫面都要有，而且是認得的方向；名牌和聯想可以是空的
  assert.equal(validateFindInput({ ...INPUT, ask: [] }), null);
  assert.equal(validateFindInput({ ...INPUT, ask: ['praise'] }), null);
  assert.equal(validateFindInput({ ...INPUT, objects: [{ ...INPUT.objects[0], ask: ['detail', 'sense', 'extend', 'view', 'change', 'detail'] }] }), null);
  assert.equal(validateFindInput({ ...INPUT, objects: [{ ...INPUT.objects[0], likes: ['字'.repeat(13)] }] }), null);
  assert.ok(validateFindInput({ ...INPUT, objects: [INPUT.objects[1]] }));
  assert.deepEqual(validateFindInput({ ...INPUT, said: ['城\u200b堡', ' '] }).said, ['城 堡']);
});

test('AI 結果檢查：問號結尾、去重、物件要對得上，不合格的句子丟掉', () => {
  assert.deepEqual(validateQuestions(GOOD, INPUT), GOOD);
  const r = validateQuestions({
    all: ['這樣擺起來，讓你想到什麼畫面', '這樣擺起來，讓你想到什麼畫面？', '太短？', '字'.repeat(60)],
    objects: [{ id: 'o9', questions: ['不在場景裡的物件，問了也不收？'] }, { id: 'o1', questions: [42, '如果你是小人，城堡看起來有多高?'] }],
  }, INPUT);
  assert.deepEqual(r, { all: ['這樣擺起來，讓你想到什麼畫面？'], objects: [{ id: 'o1', questions: ['如果你是小人，城堡看起來有多高？'] }] });
  assert.equal(validateQuestions({ all: [], objects: [] }, INPUT), null);
  assert.equal(validateQuestions({ all: GOOD.all }, INPUT), null);
  assert.equal(validateQuestions({ ...GOOD, objects: [{ id: 'o0', questions: GOOD.all, extra: 1 }] }, INPUT), null);
});

async function fixture(t, provider, more = {}) {
  let calls = 0;
  const config = { ...readConfig({}), enabled: true, localTest: true, apiKey: 'server-secret-test-only', model: 'gpt-5.4-mini-2026-03-17', codeHash: createHash('sha256').update('x').digest('hex'), dbPath: ':memory:', notesCost: 300000, ...more };
  const app = await createApp(config, { findProvider: async (...a) => { calls++; return provider(...a); } });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  config.origin = origin; config.host = new URL(origin).host;
  t.after(async () => { await new Promise((resolve) => app.server.close(resolve)); app.ledger.close(); });
  const base = { Origin: origin, 'Content-Type': 'application/json', 'X-Requested-With': 'xiangshenme', 'Sec-Fetch-Site': 'same-origin' };
  const s = await fetch(`${origin}/api/session`, { headers: base });
  const auth = { Cookie: s.headers.get('set-cookie').split(';')[0], 'X-CSRF-Token': (await s.json()).csrf };
  const post = async (body, headers = auth) => {
    const r = await fetch(`${origin}/api/find`, { method: 'POST', headers: { ...base, ...headers }, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json() };
  };
  return { post, calls: () => calls };
}

test('/api/find：登入後出題；沒登入、輸入不對都在呼叫 AI 之前擋下', async (t) => {
  const f = await fixture(t, () => GOOD);
  assert.equal((await f.post(INPUT, {})).status, 401);
  assert.equal((await f.post({ ...INPUT, objects: [] })).status, 400);
  assert.equal(f.calls(), 0);
  const ok = await f.post(INPUT);
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data, GOOD);
  assert.equal(f.calls(), 1);
});

test('/api/find：AI 出錯或回了不合格的結果，網頁收到失敗，不帶出錯誤內容', async (t) => {
  const bad = await fixture(t, () => ({ all: [], objects: [] }));
  assert.deepEqual(await bad.post(INPUT), { status: 503, data: { error: 'unavailable' } });
  const boom = await fixture(t, () => { throw new Error('sk-secret upstream detail'); });
  const r = await boom.post(INPUT);
  assert.equal(r.status, 503);
  assert.ok(!JSON.stringify(r.data).includes('secret'));
});

test('/api/find：跟整理句子共用每月額度，用完就停', async (t) => {
  const f = await fixture(t, () => GOOD, { monthlyCap: 300000 });
  assert.equal((await f.post(INPUT)).status, 200);
  const second = await f.post(INPUT);
  assert.equal(second.status, 429);
  assert.equal(second.data.error, 'budget_exhausted');
  assert.equal(f.calls(), 1);
});
