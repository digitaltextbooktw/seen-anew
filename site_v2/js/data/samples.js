import { buildAsset } from '../models/index.js';

/* 企劃書「三個場景與核心句示例」做成的範例作品。
   場景資料的格式和學生自己擺的一樣，縮圖在作品頁第一次打開時才畫。 */

let cache = null;

const obj = (uid, assetId, o) => ({ uid, assetId, pose: null, x: 0, z: 0, rotY: 0.4, scale: 1, stickers: [], as: '', ...o });

export function samples() {
  if (cache) return cache;

  // 眼睛貼在花椰菜正面、花蕾的高度
  const b = buildAsset('broccoli').userData;
  const eyes = { id: 's-b-eyes', type: 'angry', p: [0, b.h * 0.62, b.r * 1.02], n: [0, 0, 1], s: 1.5, rot: 0 };

  const box = (i, x, z, scale, rotY) => obj(`s-c-box${i}`, 'cardboard', { x, z, scale, rotY, as: '大樓' });

  cache = [
    {
      id: 'sample-a',
      sample: true,
      assetId: 'broccoli',
      title: '廚房伐木場',
      text: '媽媽切花椰菜，就像伐木工在砍一棵大樹。刀子一落下，整棵樹從樹幹上分開，慢慢倒下來。廚房裡的森林，今天晚上又少了一棵。',
      scene: {
        bg: 'day',
        light: 1,
        objects: [
          obj('s-a-tree', 'broccoli', { x: 1.7, z: 0, scale: 3, as: '大樹' }),
          obj('s-a-man', 'person', {
            x: -2.1, z: 0.9, rotY: 1.25, scale: 0.55, pose: 'hold', as: '伐木工',
            held: { r: { assetId: 'knife', pose: null, scale: 1.4, rotY: 0.4, stickers: [], as: '斧頭' } },
          }),
        ],
      },
    },
    {
      id: 'sample-b',
      sample: true,
      assetId: 'broccoli',
      title: '爆炸頭怪物',
      text: '花椰菜變成一隻爆炸頭怪物，在黑暗裡追著我跑。牠頂著一頭捲捲的綠頭髮，眼睛瞪得好大，一步一步靠近。我拚命往前跑，鼻子裡全是牠的味道。',
      scene: {
        bg: 'night',
        light: 0.5,
        objects: [
          obj('s-b-monster', 'broccoli', { x: 2.5, z: -0.8, rotY: 0.1, scale: 3.2, as: '爆炸頭怪物', stickers: [eyes] }),
          obj('s-b-kid', 'kid', { x: -3.2, z: 2.2, rotY: -1.3, scale: 0.6, pose: 'run', as: '我' }),
        ],
      },
    },
    {
      id: 'sample-c',
      sample: true,
      assetId: 'cardboard',
      title: '紙箱城的霸王',
      text: '我家的貓走在紙箱堆裡，像霸王走在自己的城市，橫行霸道。每一棟大樓都只到牠的肚子，牠的尾巴一掃，整條街跟著搖晃。',
      scene: {
        bg: 'dusk',
        light: 1,
        objects: [
          box(1, -5.2, -1.8, 0.6, 0.2),
          box(2, -3.3, -2.2, 0.75, 0.5),
          box(3, -1.3, -1.9, 0.5, 0.1),
          box(4, 1.6, -2.3, 0.7, 0.35),
          box(5, 3.6, -1.8, 0.55, 0.6),
          box(6, 5.4, -2.2, 0.65, 0.15),
          box(7, -4.4, 3.0, 0.45, 0.4),
          box(8, -2.2, 3.4, 0.4, 0.1),
          box(9, 2.6, 3.2, 0.45, 0.55),
          box(10, 4.6, 3.5, 0.4, 0.25),
          obj('s-c-cat', 'cat', { x: 0, z: 0.6, rotY: 0.25, scale: 2, pose: 'walk', as: '霸王' }),
        ],
      },
    },
  ];
  return cache;
}
