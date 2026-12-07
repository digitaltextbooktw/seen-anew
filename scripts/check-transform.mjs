// Two small real requests through the same authenticated, budgeted API path.
// Never print environment variables, credentials, upstream bodies or student data.
import { createApp } from '../server/app.mjs';
import { readConfig } from '../server/config.mjs';
import { hasFeatures } from '../site_v2/js/transforms/rules.js';
import { writeFileSync } from 'node:fs';

const config = readConfig();
if (!config.localTest || config.production || !config.enabled) throw new Error('Requires enabled local test mode');
const { server, ledger } = await createApp(config);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
config.origin = `http://127.0.0.1:${server.address().port}`;
config.host = new URL(config.origin).host;
let cookie, csrf;
async function request(path, method = 'GET', body) {
  return fetch(config.origin + '/api/' + path, {
    method, headers: { Origin: config.origin, 'Sec-Fetch-Site': 'same-origin', 'X-Requested-With': 'xiangshenme', 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie, 'X-CSRF-Token': csrf } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
try {
  const session = await request('session');
  csrf = (await session.json()).csrf;
  cookie = session.headers.get('set-cookie')?.split(';')[0];
  if (!cookie || !csrf) throw new Error('Local session unavailable');
  const creative = process.argv.includes('--creative');
  const results = [];
  const samples = creative ? [
    ['garden-whale', { baseId: 'eraser', like: '背著花園的鯨魚', because: '背上長花，尾巴像葉子' }],
    ['rainbow-volcano', { baseId: 'softserve', like: '噴出彩虹的火山', because: '山頂噴出彩色泡泡' }],
    ['space-jellyfish', { baseId: 'cup', like: '太空水母', because: '杯子下面長出觸手，周圍有小星球' }],
  ] : [
    ['eraser-car', { baseId: 'eraser', like: '紅色小汽車', because: '長方形的身體像車身' }],
    ['softserve-rocket', { baseId: 'softserve', like: '飛上天空的火箭', because: '尖尖的頂端像火箭頭' }],
  ];
  for (const [label, input] of samples) {
    const result = await request('transform', 'POST', input);
    const data = await result.json();
    console.log(JSON.stringify({ sample: label, status: result.status, source: data.source, parts: data.recipe?.parts, primitives: data.recipe?.primitives?.length || 0, error: data.error }));
    if (!result.ok || !hasFeatures(data.recipe)) process.exitCode = 1;
    if (result.ok) results.push({ id: input.baseId, name: input.like, recipe: data.recipe });
  }
  if (creative) writeFileSync(new URL('../.runtime/creative-recipes.json', import.meta.url), JSON.stringify(results));
} catch { console.error('Diagnostic could not complete; no credential or upstream details displayed.'); process.exitCode = 1; }
finally {
  if (cookie && csrf) await request('session', 'DELETE').catch(() => {});
  await new Promise(resolve => server.close(resolve));
  ledger.close();
}
