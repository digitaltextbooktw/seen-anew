/**
 * 「發現」步驟的看點：從場景資料認出學生動過的地方（擺放、大小、位置、角度），
 * 每一種看點有自己的提問方向，不重複問「像什麼」：
 *   整個畫面 → 整體聯想；大小 → 比較、誇飾；疊放、靠近、拿著 → 關係與動態；
 *   名牌（蛋糕＝城堡）→ 延伸原本的比喻，帶一句先前的觀察；另有感官和視角。
 * 只讀資料、不碰畫面，node 測試可以直接跑。
 *
 * scene.objects 的每一筆：{ uid, assetId, x, z, y, scale, q, held: { l, r }, as }
 * assetOf(id) 回傳 { name, size }；size 是素材的自然大小（世界單位）。
 * notesOf(id) 回傳這個素材先前的觀察句；canPeek(o) 說這個物件有沒有眼睛。
 * 每個看點：{ key, kind, parts: [{ uid, name, … }], qs: [問句…], fact }，qs[0] 是最先出現的那一句。
 * 這些問句是 AI 關閉或出題失敗時的備援；AI 開著時由 server/find.mjs 依 fact 出題。
 */

const BIG = 1.6;      // 放大到這個倍率以上算「變大」
const SMALL = 0.6;    // 縮小到這個倍率以下算「變小」
const CONTRAST = 2.5; // 靠在一起的兩個東西，大小差到這個倍數就改問大小
const MANY = 3;       // 同一種素材擺了這麼多個，算「排列」
const MAX_NEAR = 3;
const MAX_SCALE = 2;
const MAX_TILT = 2;
const MAX_NOTES = 2;  // 延伸比喻最多帶幾句先前的觀察

const tidy = (s) => String(s).trim().replace(/[。，、！？；：.,!?;:\s]+$/, '');

export function findSpots(scene, { assetOf, notesOf = () => [], canPeek = () => false } = {}) {
  const objects = (scene?.objects || []).filter((o) => assetOf(o.assetId));
  const raw = (o) => assetOf(o.assetId).name;
  const name = (o) => (o.as || '').trim() || raw(o);
  const size = (o) => assetOf(o.assetId).size * (o.scale || 1);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const part = (o) => ({ uid: o.uid, assetId: o.assetId, pose: o.pose || null, name: name(o), size: size(o) });
  const lead = objects[0];

  const spots = [{
    key: 'all', kind: 'all', parts: [],
    qs: [
      '這樣擺起來，讓你想到什麼畫面？',
      ...(objects.length > 1 ? ['你把它們擺在一起，變成了什麼樣的地方？'] : []),
      '看著這個畫面，你最想介紹哪個地方？',
      ...(lead ? [`原本的${raw(lead)}，現在變成了什麼？`] : []),
      '你最喜歡自己擺的哪個部分？為什麼？',
    ],
  }];
  // fact：這個看點用一句話說是什麼事，交給 AI 出題時用
  const push = (key, kind, parts, qs, fact = '') => spots.push({ key, kind, parts, qs, fact });

  // 延伸比喻：學生替它取了名牌，帶著先前的觀察再看一次
  objects.forEach((o) => {
    const as = (o.as || '').trim();
    const r = raw(o);
    if (!as || as === r) return;
    const notes = [...new Set(notesOf(o.assetId).map(tidy).filter(Boolean))].slice(0, MAX_NOTES);
    push(`extend:${o.uid}`, 'extend', [part(o)], [
      `你覺得${r}哪個地方最像${as}？`,
      ...notes.map((t) => `你說過「${t}」，變成${as}以後呢？`),
      `如果${r}是${as}，上面的東西會變成什麼？`,
      `這個${as}和平常看到的${as}，有什麼不一樣？`,
      `你會怎麼介紹這個特別的${as}？`,
    ]);
  });

  // 手上拿著的
  objects.forEach((o) => {
    Object.entries(o.held || {}).forEach(([k, h]) => {
      if (!h || !assetOf(h.assetId)) return;
      const hp = { uid: o.uid, assetId: h.assetId, pose: h.pose || null, name: (h.as || '').trim() || assetOf(h.assetId).name, size: assetOf(h.assetId).size * (h.scale || 1) };
      const [a, b] = [name(o), hp.name];
      push(`hold:${o.uid}:${k}`, 'hold', [part(o), hp], [
        `${a}拿著${b}，看起來要去做什麼？`,
        `${b}在${a}手上，變成了什麼？`,
        `${a}為什麼需要${b}？`,
      ], `${a}拿著${b}`);
    });
  });

  // 疊在別的東西上面：底下那個是水平距離最近、位置比較低的
  const paired = new Set();
  const pairKey = (a, b) => [a.uid, b.uid].sort().join('+');
  objects.forEach((o) => {
    if (!((o.y || 0) > 0.05)) return;
    const under = objects
      .filter((b) => b !== o && (b.y || 0) < (o.y || 0) - 0.01)
      .sort((a, b) => dist(o, a) - dist(o, b))[0];
    if (!under || paired.has(pairKey(o, under))) return;
    paired.add(pairKey(o, under));
    const [a, b] = [name(o), name(under)];
    push(`on:${o.uid}:${under.uid}`, 'on', [part(o), part(under)], [
      `${a}在${b}上面，看起來像在做什麼？`,
      `${a}待在什麼樣的地方？`,
      `如果你也在${b}上面，會是什麼感覺？`,
      `多了${a}以後，${b}看起來有什麼不同？`,
    ], `${a}在${b}上面`);
  });

  // 靠在一起：越貼近的排越前面。大小差很多就改問大小
  const near = [];
  objects.forEach((a, i) => {
    objects.slice(i + 1).forEach((b) => {
      if (paired.has(pairKey(a, b))) return;
      const reach = (size(a) + size(b)) * 0.6;
      const d = dist(a, b);
      if (d < reach) near.push({ a, b, closeness: d / reach });
    });
  });
  near.sort((p, q) => p.closeness - q.closeness).slice(0, MAX_NEAR).forEach(({ a, b }) => {
    const [big, small] = size(a) >= size(b) ? [a, b] : [b, a];
    const [B, S] = [name(big), name(small)];
    if (size(big) / size(small) >= CONTRAST) {
      push(`near:${pairKey(a, b)}`, 'contrast', [part(big), part(small)], [
        `跟${B}比起來，${S}有多小？`,
        `如果你是${S}，${B}看起來有多高？`,
        `${S}在${B}旁邊，看起來像什麼？`,
        `要幾個${S}疊起來，才跟${B}一樣高？`,
      ], `${S}在${B}旁邊，${B}比${S}大很多`);
    } else {
      const [A, C] = [name(a), name(b)];
      push(`near:${pairKey(a, b)}`, 'near', [part(a), part(b)], [
        `${A}和${C}在一起，看起來像在做什麼？`,
        `${A}和${C}靠得這麼近，看起來像什麼？`,
        `你為什麼想把${A}和${C}放在一起？`,
        `如果把${A}和${C}看成一個東西，會像什麼？`,
      ], `${A}和${C}靠在一起`);
    }
  });

  // 同一種素材擺了很多個
  const groups = new Map();
  objects.forEach((o) => groups.set(o.assetId, [...(groups.get(o.assetId) || []), o]));
  groups.forEach((list, id) => {
    if (list.length < MANY) return;
    const n = assetOf(id).name;
    push(`many:${id}`, 'many', list.map(part), [
      `這麼多${n}擺在一起，像什麼？`,
      `這些${n}排成了什麼形狀？`,
      `從遠處看，這些${n}像什麼？`,
      `原本只有一個${n}，現在多了這麼多，有什麼不同？`,
    ], `擺了${list.length}個${n}`);
  });

  // 放大、縮小：改最多的排前面
  objects
    .filter((o) => (o.scale || 1) >= BIG || (o.scale || 1) <= SMALL)
    .sort((a, b) => Math.abs(Math.log(b.scale)) - Math.abs(Math.log(a.scale)))
    .slice(0, MAX_SCALE)
    .forEach((o) => {
      const a = name(o);
      if (o.scale >= BIG) {
        push(`scale:${o.uid}`, 'big', [part(o)], [
          `放大後的${a}，哪個地方最吸引你的注意？`,
          `${a}現在大到什麼程度？`,
          `${a}原本小小的地方，現在看起來像什麼？`,
          `如果${a}真的有這麼大，你可以在上面做什麼？`,
        ], `${a}被放大了`);
      } else {
        push(`scale:${o.uid}`, 'small', [part(o)], [
          `${a}現在小到可以放在哪裡？`,
          `縮小以後，${a}看起來像什麼？`,
          `有什麼東西可以把${a}藏起來？`,
          `跟旁邊的東西比起來，${a}有多小？`,
        ], `${a}被縮小了`);
      }
    });

  // 被翻倒
  objects.filter((o) => o.q).slice(0, MAX_TILT).forEach((o) => {
    push(`tilt:${o.uid}`, 'tilt', [part(o)], [`${name(o)}倒下來了，發生了什麼事？`, `倒下來的${name(o)}，看起來像什麼？`], `${name(o)}倒下來了`);
  });

  // 視角：有眼睛的物件，站到它的位置看
  if (objects.length > 1) {
    objects.filter(canPeek).forEach((o) => {
      const a = name(o);
      push(`eye:${o.uid}`, 'eye', [part(o)], [
        `如果你是${a}，第一眼會看到什麼？`,
        `${a}抬頭看，會看到什麼？`,
        `從${a}那裡看，什麼東西變得特別大？`,
      ]);
    });
  }

  // 感官：每個物件都能問
  objects.forEach((o) => {
    const a = name(o);
    push(`sense:${o.uid}`, 'sense', [part(o)], [
      `如果你伸手摸一摸${a}，會發生什麼事？`,
      `走近${a}，你可能會聞到什麼？`,
      `靠近一點看${a}，你發現了什麼？`,
    ]);
  });

  return spots;
}

/** 幾組問句輪流取：每換一題就換一個方向，不連著問同一種 */
export function interleave(groups) {
  const out = [];
  for (let i = 0; groups.some((g) => i < g.length); i++) groups.forEach((g) => { if (i < g.length) out.push(g[i]); });
  return out;
}
