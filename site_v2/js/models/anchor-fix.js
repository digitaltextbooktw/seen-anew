/**
 * 接點的手動修正（程式算錯的才放這裡）。由 site_v2/lab/anchors.html 匯出後貼上。
 * 鍵是素材 id，有狀態的素材可以用 `id:狀態`；front 是往前的水平方向，其餘是 { p, n }。
 */
export const ANCHOR_FIX = {
  cup: { front: [0, 0, 1] }, // 把手不算臉
};
