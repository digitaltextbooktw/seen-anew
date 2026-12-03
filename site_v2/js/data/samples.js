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
      text: '媽媽切花椰菜，就像伐木工在砍一棵大樹。刀子一落下，整棵樹從樹幹上分開，慢慢倒下來。',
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
        bg: 'white',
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

    /* 以下三件取自課文〈童年‧夏日‧棉花糖〉（陳幸蕙），內文照錄課文 */
    {
      id: 'sample-d',
      sample: true,
      assetId: 'bicycle',
      title: '腳踏車上的工廠',
      text: '其實，做棉花糖的機器，出人意料的簡單。一塊長形呈帶狀的鋁製薄片，圍繞成圓形劇場的形狀，再加上透明的防風玻璃板和必要的零件，一座被安置在腳踏車後座的小型流動工廠，就算是配備齊全了。',
      scene: {
        bg: 'day',
        light: 1,
        objects: [
          obj('s-d-bike', 'bicycle', { x: 0, z: 0, rotY: 0.35, scale: 1.4 }),
          // 工廠擺在後座架正上方，截圖時會落到架子上
          obj('s-d-factory', 'factory', { x: -1.43, z: 0.52, rotY: 0.35, scale: 0.16 }),
        ],
      },
    },
    {
      id: 'sample-e',
      sample: true,
      assetId: 'cottoncandy',
      title: '停在人間的雲',
      text: '一根一根新鮮潔白的棉花糖，不，一朵一朵柔軟甜蜜的祥雲，不徘徊在山巔，不流浪在天上，卻只戀戀不捨的停駐在人間，停駐在巷底，停駐在每一個快樂的男孩、女孩的手中，為綠蔭深濃的小巷，增添了幾分生動的童話氣息。',
      scene: {
        bg: 'day',
        light: 1,
        objects: [
          obj('s-e-tree', 'tree', { x: 0.5, z: -3, scale: 1.1 }),
          // 棉花糖放大到比小孩的頭還大，像從天上摘下來的雲
          ...[[-2.8, 0.8, 0.4, 1.7], [0, 1.6, 0, 2.0], [2.8, 0.6, -0.4, 1.5]].map(([x, z, rotY, s], i) => obj(`s-e-kid${i + 1}`, 'kid', {
            x, z, rotY, scale: 0.6, pose: 'stand',
            held: { r: { assetId: 'cottoncandy', pose: null, scale: s, rotY: 0.4, stickers: [], as: '雲' } },
          })),
        ],
      },
    },
    {
      id: 'sample-f',
      sample: true,
      assetId: 'crown',
      title: '巷子裡的君王',
      text: '清寂的午後或晴朗的早晨，當賣棉花糖的老人，悠閒的騎著腳踏車進入巷口，手裡的響鈴一搖，沙啞的嗓音一揚：「賣棉花糖唷——」成群的孩子便著了魔似的，紛紛推開自家紗門衝出，緊跟在老人身後，喜孜孜的簇擁著他，像簇擁一位君王，直到把他送到巷底那涼涼翠翠的鳳凰樹下為止。',
      scene: {
        bg: 'day',
        light: 1,
        objects: [
          obj('s-f-tree', 'tree', { x: 4.2, z: -2.5, scale: 1.1 }),
          obj('s-f-bike', 'bicycle', { x: 1.2, z: -0.6, rotY: 0.1, scale: 0.62 }),
          obj('s-f-factory', 'factory', { x: 0.53, z: -0.53, rotY: 0.1, scale: 0.075 }),
          obj('s-f-man', 'person', {
            x: 1.0, z: 0.6, rotY: 1.35, scale: 0.55, pose: 'walk', as: '君王',
            held: { r: { assetId: 'crown', pose: null, scale: 1, rotY: 0, stickers: [], as: '' } },
          }),
          obj('s-f-kid1', 'kid', { x: -1.3, z: 1.2, rotY: 1.3, scale: 0.55, pose: 'run' }),
          obj('s-f-kid2', 'kid', { x: -2.6, z: 0.2, rotY: 1.3, scale: 0.55, pose: 'run' }),
          obj('s-f-kid3', 'kid', { x: -3.6, z: 1.6, rotY: 1.3, scale: 0.55, pose: 'run' }),
        ],
      },
    },
  ];
  return cache;
}
