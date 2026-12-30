// 「像什麼」變形的整批測試：把 likeness-cases.mjs 的句子都問一次 AI，對照預期，結果存到 site_v2/lab/results.json 給預覽頁畫。
// 用法：node --env-file=.env scripts/test-likeness.mjs            全部跑一次
//       node --env-file=.env scripts/test-likeness.mjs --repeat 3  每句問三次，看同一句的結果穩不穩（只跑預期要加零件的前 30 句）
//       node --env-file=.env scripts/test-likeness.mjs --group 抽象  只跑某一組
//       node --env-file=.env scripts/test-likeness.mjs --match 船,恐龍  只跑句子裡有這些字的
//       node --env-file=.env scripts/test-likeness.mjs --sample 40  每隔幾句抽一句，共約 40 句（改了提示或上限後先用這個，不會改 results.json）
import { writeFile } from 'node:fs/promises';
import { openaiLikeness, validateLikeness, validateLikenessInput } from '../server/likeness.mjs';
import { CASES } from './likeness-cases.mjs';

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : null; };
const repeat = Number(arg('repeat') || 1), group = arg('group'), sampleN = Number(arg('sample') || 0);
const match = arg('match')?.split(',');
const config = { apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || 'gpt-5.4-mini-2026-03-17' };
const usage = { calls: 0, input: 0, output: 0, maxOutput: 0, incomplete: 0 };
const counting = async (url, init) => {
  const res = await fetch(url, init);
  usage.calls++;
  res.clone().json().then((d) => { usage.input += d.usage?.input_tokens || 0; usage.output += d.usage?.output_tokens || 0; usage.maxOutput = Math.max(usage.maxOutput, d.usage?.output_tokens || 0); if (d.status !== 'completed') usage.incomplete++; }).catch(() => {});
  return res;
};

async function ask(c) {
  const input = validateLikenessInput({ asset: c.asset, pose: c.pose, object: c.object, text: c.text });
  if (!input) return { error: 'invalid_input' };
  const t = Date.now();
  try {
    const raw = await openaiLikeness(input, config, counting);
    const result = validateLikeness(raw, input);
    return result ? { result, category: raw.category, ms: Date.now() - t } : { error: 'invalid_output', ms: Date.now() - t };
  } catch (e) { return { error: e.message, ms: Date.now() - t }; }
}

/** 一次最多同時問 8 句 */
async function pool(list, fn) {
  const out = new Array(list.length); let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (next < list.length) { const i = next++; out[i] = await fn(list[i]); } }));
  return out;
}

const ids = (r) => (r.result?.parts || []).map((p) => p.id + (p.count ? '×' + p.count : '') + (p.color ? p.color : '')).join(',');
/** 對照預期：回傳哪裡不對，沒問題回傳空字串 */
function judge(c, r) {
  if (r.error) return `錯誤 ${r.error}`;
  const got = r.result.kind === 'parts' ? 'P' : 'N';
  const have = r.result.parts.map((p) => p.id);
  const notes = [];
  if (c.expect !== '?' && c.expect !== got) notes.push(c.expect === 'P' ? '該加卻沒加' : '不該加卻加了');
  if (got === 'P') {
    const miss = c.must.filter((x) => !have.includes(x)), extra = c.mustNot.filter((x) => have.includes(x));
    if (miss.length) notes.push(`少了 ${miss.join(',')}`);
    if (extra.length) notes.push(`多了 ${extra.join(',')}`);
  }
  return notes.join('；');
}

if (repeat > 1) {
  // 每隔幾句取一句，涵蓋各種素材
  const pool0 = CASES.filter((c) => c.expect === 'P');
  const sample = pool0.filter((_, i) => i % Math.ceil(pool0.length / 40) === 0);
  const runs = [];
  for (let i = 0; i < repeat; i++) runs.push(await pool(sample, ask));
  let stable = 0, flips = 0;
  sample.forEach((c, i) => {
    const sets = runs.map((run) => (run[i].result ? run[i].result.kind + ':' + run[i].result.parts.map((p) => p.id + (p.count || '')).sort().join(',') : 'error'));
    const kinds = new Set(runs.map((run) => run[i].result?.kind));
    if (kinds.size > 1) flips++;
    const same = new Set(sets).size === 1;
    if (same) stable++;
    else console.log(`不一致｜${c.object}：${c.text}\n   ${sets.join('\n   ')}`);
  });
  console.log(`\n${sample.length} 句各問 ${repeat} 次：每次零件完全一樣 ${stable} 句；有時變形有時不變形 ${flips} 句`);
} else {
  const picked = CASES.filter((c) => (!group || c.group === group) && (!match || match.some((m) => c.text.includes(m))));
  const cases = sampleN ? picked.filter((_, i) => i % Math.ceil(picked.length / sampleN) === 0) : picked;
  const answers = await pool(cases, ask);
  const rows = cases.map((c, i) => ({ ...c, ...answers[i], note: judge(c, answers[i]) }));
  if (!group && !sampleN && !match) await writeFile(new URL('../site_v2/lab/results.json', import.meta.url), JSON.stringify(rows, null, 1) + '\n');
  let last = '';
  for (const r of rows) {
    if (r.group !== last) { console.log(`\n── ${r.group} ──`); last = r.group; }
    console.log(`${r.note ? '✗' : ' '} ${r.object}${r.pose ? '(' + r.pose + ')' : ''}｜${r.text} → ${r.error || `${r.result.kind}［${r.category}］${r.result.target ? ' ' + r.result.target : ''}${r.result.parts.length ? ' ' + ids(r) : ''}`}${r.note ? `　← ${r.note}` : ''}`);
  }
  const bad = rows.filter((r) => r.note);
  const times = rows.filter((r) => r.ms > 50).map((r) => r.ms).sort((a, b) => a - b);
  console.log(`\n共 ${rows.length} 句，和預期不同 ${bad.length} 句；加零件 ${rows.filter((r) => r.result?.kind === 'parts').length}、nofit ${rows.filter((r) => r.result?.kind === 'nofit').length}、abstract ${rows.filter((r) => r.result?.kind === 'abstract').length}、錯誤 ${rows.filter((r) => r.error).length}`);
  if (times.length) console.log(`回應時間：中位數 ${times[Math.floor(times.length / 2)]} ms，最慢 ${times[times.length - 1]} ms（同時 8 句）`);
}
await new Promise((r) => setTimeout(r, 300));
console.log(`AI 呼叫 ${usage.calls} 次，輸入 ${usage.input} tokens，輸出 ${usage.output} tokens；單次輸出最多 ${usage.maxOutput} tokens，沒完成的 ${usage.incomplete} 次`);
