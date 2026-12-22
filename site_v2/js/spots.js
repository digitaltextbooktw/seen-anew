/**
 * 「發現」步驟的看點：從場景資料認出學生動過的地方（擺放、大小、位置、角度），
 * 每一處配一句問句。只讀資料、不碰畫面，node 測試可以直接跑。
 *
 * scene.objects 的每一筆：{ uid, assetId, x, z, y, scale, q, held: { l, r }, as }
 * assetOf(id) 回傳 { name, size }；size 是素材的自然大小（世界單位）。
 * 每個看點的 parts 帶著物件的 uid，畫面用它找出看點在圖上的位置。
 */

const BIG = 1.6;      // 放大到這個倍率以上算「變大」
const SMALL = 0.6;    // 縮小到這個倍率以下算「變小」
const CONTRAST = 2.5; // 靠在一起的兩個東西，大小差到這個倍數就改問大小
const MAX_NEAR = 3;
const MAX_SCALE = 2;
const MAX_TILT = 2;

const ASK = '哪裡像？';

export function findSpots(scene, { assetOf, eye } = {}) {
  const objects = (scene?.objects || []).filter((o) => assetOf(o.assetId));
  const name = (o) => (o.as || '').trim() || assetOf(o.assetId).name;
  const size = (o) => assetOf(o.assetId).size * (o.scale || 1);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const part = (o) => ({ uid: o.uid, assetId: o.assetId, pose: o.pose || null, name: name(o), size: size(o) });
  const spots = [{ key: 'all', kind: 'all', parts: [], label: '整個畫面', q: `這樣擺起來，又像什麼？${ASK}` }];

  const from = eye && objects.find((o) => o.uid === eye);
  if (from) {
    spots.push({ key: `eye:${from.uid}`, kind: 'eye', parts: [part(from)], label: `${name(from)}的眼睛`, q: `從${name(from)}的眼睛看出去，像什麼？${ASK}` });
  }

  // 手上拿著的
  objects.forEach((o) => {
    Object.entries(o.held || {}).forEach(([k, h]) => {
      if (!h || !assetOf(h.assetId)) return;
      const hp = { uid: o.uid, assetId: h.assetId, pose: h.pose || null, name: (h.as || '').trim() || assetOf(h.assetId).name, size: assetOf(h.assetId).size * (h.scale || 1) };
      spots.push({ key: `hold:${o.uid}:${k}`, kind: 'hold', parts: [part(o), hp], label: '拿著', q: `${name(o)}拿著${hp.name}，像什麼？${ASK}` });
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
    spots.push({ key: `on:${o.uid}:${under.uid}`, kind: 'on', parts: [part(o), part(under)], label: '疊在上面', q: `${name(o)}在${name(under)}上面，像什麼？${ASK}` });
  });

  // 靠在一起：越貼近的排越前面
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
    const contrast = size(big) / size(small) >= CONTRAST;
    spots.push({
      key: `near:${pairKey(a, b)}`,
      kind: contrast ? 'contrast' : 'near',
      parts: [part(big), part(small)],
      label: contrast ? '一大一小' : '靠在一起',
      q: contrast ? `${name(big)}比${name(small)}大這麼多，像什麼？${ASK}` : `${name(a)}和${name(b)}靠在一起，像什麼？${ASK}`,
    });
  });

  // 放大、縮小：改最多的排前面
  objects
    .filter((o) => (o.scale || 1) >= BIG || (o.scale || 1) <= SMALL)
    .sort((a, b) => Math.abs(Math.log(b.scale)) - Math.abs(Math.log(a.scale)))
    .slice(0, MAX_SCALE)
    .forEach((o) => {
      const big = o.scale >= BIG;
      spots.push({ key: `scale:${o.uid}`, kind: big ? 'big' : 'small', parts: [part(o)], label: big ? '變大' : '變小', q: `${name(o)}變得這麼${big ? '大' : '小'}，像什麼？${ASK}` });
    });

  // 被翻倒、轉成別的方向
  objects.filter((o) => o.q).slice(0, MAX_TILT).forEach((o) => {
    spots.push({ key: `tilt:${o.uid}`, kind: 'tilt', parts: [part(o)], label: '倒下來', q: `${name(o)}倒下來了，像什麼？${ASK}` });
  });

  return spots;
}
