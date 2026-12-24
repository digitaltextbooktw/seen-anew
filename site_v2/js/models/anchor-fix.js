/**
 * 接點的手動修正（程式算錯的才放這裡）。由 site_v2/lab/anchors.html 匯出後貼上。
 * 鍵是素材 id，有狀態的素材可以用 `id:狀態`；front 是往前的水平方向，其餘是 { p, n }。
 */
export const ANCHOR_FIX = {
  cup: { front: [0, 0, 1] },
  conveniencestore: { front: [0, 0, 1] },
  hospital: { front: [0, 0, 1] },
  // 斜放的鉛筆：尾端是橡皮擦那一頭，方向順著筆身
  pencil: { back: { p: [0.4, 0.805, 0], n: [0.749, 0.663, 0] } },
  'book:open': { front: [0, 0, 1], face: { p: [-0.061, 0.182, -0.006], n: [0.276, 0, 0.961] } },
};
