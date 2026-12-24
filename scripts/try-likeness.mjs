// 原型測試：拿幾句學生可能寫的話問 AI 挑零件，結果存到 site_v2/lab/results.json 給預覽頁畫。
// 用法：node --env-file=.env scripts/try-likeness.mjs
import { writeFile } from 'node:fs/promises';
import { openaiLikeness, validateLikeness, validateLikenessInput } from '../server/likeness.mjs';

const CASES = [
  ['sponge', '', '菜瓜布', '菜瓜布像一台汽車'],
  ['sponge', '', '菜瓜布', '菜瓜布像一隻毛毛的小狗，尾巴翹起來'],
  ['cup', '', '杯子', '杯子像一個機器人'],
  ['cup', '', '杯子', '杯子像一隻水母'],
  ['apple', '', '蘋果', '蘋果像一隻小鳥'],
  ['banana', '', '香蕉', '香蕉像一艘帆船'],
  ['cardboard', '', '紙箱', '紙箱像一間房子'],
  ['pencil', '', '鉛筆', '鉛筆像一支火箭'],
  ['cottoncandy', '', '棉花糖', '棉花糖像一隻綿羊'],
  ['book', 'closed', '書', '書像一隻蝴蝶'],
  ['book', 'open', '書', '書像一隻蝴蝶'],
  ['cat', 'sit', '貓', '貓像一隻小老虎'],
  ['dog', 'walk', '狗', '狗像一隻恐龍'],
  ['person', 'stand', '人', '他像一個天使'],
  ['kid', 'run', '小孩', '小孩像一隻貓咪'],
  ['bus', '', '公車', '公車像一隻毛毛蟲'],
  ['car', '', '汽車', '汽車像一架直升機'],
  ['hospital', '', '醫院', '醫院像一個大巨人'],
  ['chair', '', '椅子', '椅子像一隻長頸鹿'],
  ['sponge', '', '菜瓜布', '菜瓜布像一塊蛋糕'],
  ['sponge', '', '菜瓜布', '菜瓜布像我的心情'],
  ['apple', '', '蘋果', '蘋果像宇宙'],
];

const config = { apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || 'gpt-5.4-mini-2026-03-17' };
const usage = { input: 0, output: 0 };
const counting = async (url, init) => {
  const res = await fetch(url, init);
  res.clone().json().then((d) => { usage.input += d.usage?.input_tokens || 0; usage.output += d.usage?.output_tokens || 0; }).catch(() => {});
  return res;
};

const results = await Promise.all(CASES.map(async ([asset, pose, object, text]) => {
  const input = validateLikenessInput({ asset, pose, object, text });
  try {
    return { asset, pose, text, result: validateLikeness(await openaiLikeness(input, config, counting), input) };
  } catch (e) {
    return { asset, pose, text, error: e.message };
  }
}));
await new Promise((r) => setTimeout(r, 300));
await writeFile(new URL('../site_v2/lab/results.json', import.meta.url), JSON.stringify(results, null, 2) + '\n');
for (const r of results) console.log(r.text, '→', r.error || `${r.result.kind} ${r.result.target} ${r.result.parts.map((p) => p.id + (p.count ? '×' + p.count : '')).join(',')}`);
console.log('tokens', usage, 'per call', Math.round(usage.input / CASES.length), Math.round(usage.output / CASES.length));
