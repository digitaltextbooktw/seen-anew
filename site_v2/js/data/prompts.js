/**
 * 每個角度的問句。有兩句以上的角度，輸入框旁可以切換，紀錄會標上切換鈕的名稱：
 * 外觀分外形、顏色（對應課本的觀察項目）；材質分材料、觸感；動作、感受分看到的和記得的。
 * 只有一句的角度不顯示切換。id 存進紀錄，改名字不影響舊資料。
 */
const SEEN = { id: 'seen', name: '看到' };
const RECALLED = { id: 'recalled', name: '記得' };

export const ANGLES = [
  { id: 'shape', name: '外觀', asks: [
    { id: 'form', name: '外形', q: '它是什麼形狀？各部分長什麼樣子？' },
    { id: 'color', name: '顏色', q: '它有哪些顏色？' },
  ] },
  { id: 'action', name: '動作', asks: [
    { ...SEEN, q: '它現在是什麼姿勢？' },
    { ...RECALLED, q: '平常它都在做什麼？' },
  ] },
  { id: 'texture', name: '材質', asks: [
    { id: 'made', name: '材料', q: '它是用什麼做的？' },
    { id: 'touch', name: '觸感', q: '摸起來是什麼感覺？' },
  ] },
  { id: 'change', name: '變化', asks: [{ id: 'time', q: '過了一段時間，它會變成什麼樣子？' }] },
  { id: 'feeling', name: '感受', asks: [
    { ...SEEN, q: '現在看著它，有什麼感覺？' },
    { ...RECALLED, q: '它讓我想起什麼事情？' },
  ] },
];

/**
 * 聯想卡住時換上的問句，按一次換一句。
 * 各角度的問句排前面：改變尺度、尋找共同關係、轉換身分、連回生活經驗。
 * 聯想存成「像＋輸入的字」，問句要讓學生填得進一個名詞。
 * common 是跨類別聯想（Creative Comparisons）：指定一個類別，縮小要找的範圍。
 * skip 列出素材類別或素材 id：素材本身就在這一類時跳過，免得只想到同類的東西。
 */
const BUILDINGS = ['conveniencestore', 'school', 'factory', 'hospital'];
const VEHICLES = ['bicycle', 'bus', 'car', 'motorcycle'];

export const LINK_HINTS = {
  shape: ['像什麼的縮小版…', '像什麼的放大版…', '倒過來看像什麼…'],
  action: ['還有什麼也在做這件事…', '像誰正在做什麼…'],
  texture: ['像什麼東西摸起來也這樣…', '像誰身上的哪個地方…'],
  change: ['還有什麼也會這樣變…', '變了以後像什麼…'],
  feeling: ['像之前發生過的事…', '像什麼時候的心情…'],
  common: [
    { q: '像哪一種動物…', skip: ['animal'] },
    { q: '像哪一種植物…', skip: ['tree'] },
    { q: '像哪一種食物…', skip: ['food'] },
    { q: '像哪一種交通工具…', skip: VEHICLES },
    { q: '像哪一種職業…', skip: ['people'] },
    { q: '像家裡的什麼東西…', skip: ['daily', 'furniture'] },
    { q: '像哪一種建築…', skip: BUILDINGS },
    { q: '像城市裡的什麼…', skip: ['outdoor'] },
    { q: '像什麼樣的人…', skip: ['people'] },
  ],
};

/** 某個素材在某個角度的聯想問句：角度自己的排前面，接著是素材不屬於的類別 */
export function linkHints(angle, asset) {
  const common = LINK_HINTS.common
    .filter((h) => !h.skip.includes(asset.cat) && !h.skip.includes(asset.id))
    .map((h) => h.q);
  return [...(LINK_HINTS[angle] || []), ...common];
}

export const STEPS = [
  { id: 'observe', name: '觀察' },
  { id: 'link', name: '聯想' },
  { id: 'scene', name: '想像' },
  { id: 'write', name: '寫作' },
];

export const BACKGROUNDS = [
  { id: 'white', name: '空白', sky: '#ffffff', ground: '#f3f3f3' },
  { id: 'day', name: '白天', sky: '#d9ebf7', ground: '#f1eee4' },
  // Keep the saved background ID so existing scenes use the replacement too.
  { id: 'dusk', name: '教室', sky: '#eee9dc', ground: '#d3c6af', decor: 'classroom' },
  { id: 'grass', name: '草地', sky: '#e4f1f7', ground: '#9bc67a' },
  { id: 'night', name: '夜晚', sky: '#20242e', ground: '#343a46' },
];

export const STICKERS = [
  { id: 'happy', name: '開心' },
  { id: 'angry', name: '生氣' },
  { id: 'sad', name: '難過' },
  { id: 'sleepy', name: '瞇瞇眼' },
];
