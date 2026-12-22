/**
 * 觀察的五個角度。學生先自由說，AI 把每一句歸到它在描寫的角度；
 * 學生說不出來時點一個角度，才看到這個角度的問句。id 存進紀錄，改名字不影響舊資料。
 * 紀錄的 source 標出這句是眼前看到的（seen）還是回想起來的（recalled）。
 */
export const ANGLES = [
  { id: 'shape', name: '外形' },
  { id: 'action', name: '動作' },
  { id: 'texture', name: '感覺' },
  { id: 'change', name: '變化' },
  { id: 'feeling', name: '心情' },
];

export const SOURCES = { seen: '看到', recalled: '記得' };

const BUILDINGS = ['conveniencestore', 'school', 'factory', 'hospital'];
const VEHICLES = ['bicycle', 'bus', 'car', 'motorcycle'];

/** 問句依「怎麼問才通」分組：同一組的素材，動作、感覺、變化的問法一樣 */
export function questionGroup(asset) {
  if (asset.id === 'tree') return 'plant';
  if (BUILDINGS.includes(asset.id)) return 'building';
  if (VEHICLES.includes(asset.id)) return 'vehicle';
  if (asset.cat === 'animal' || asset.cat === 'people') return 'living';
  if (asset.cat === 'food') return 'food';
  return 'item';
}

/**
 * 每個角度的問句，從「看著模型就答得出來」排到「要回想經驗」。按一次角度出現第一句，再按換下一句。
 * all 是每個素材都一樣的問句；各組的問句排在 all 後面。
 */
export const QUESTIONS = {
  all: {
    shape: ['它是什麼形狀？各部分長什麼樣子？', '它有哪些顏色？', '轉到另一面看，有哪裡不一樣？'],
    feeling: ['現在看著它，你的心情怎麼樣？', '它讓你想起什麼事情？'],
  },
  living: {
    action: ['它現在在做什麼？', '它平常都在做什麼？', '它開心或害怕的時候，會怎麼動？'],
    texture: ['它的身體看起來是滑滑的、毛毛的，還是粗粗的？', '摸起來是什麼感覺？'],
    change: ['它長大以後，會變成什麼樣子？', '它累了、餓了的時候，有什麼改變？'],
  },
  food: {
    action: ['吃它的時候，要怎麼拿、怎麼吃？', '咬下去或切開的時候，它會怎麼樣？'],
    texture: ['它的表面看起來是滑滑的、粗粗的，還是黏黏的？', '摸起來、咬起來是什麼感覺？', '聞起來、吃起來是什麼味道？'],
    change: ['放久了，它會變成什麼樣子？', '加熱或冰過之後，會怎麼樣？', '吃到一半的時候，它變成什麼樣子？'],
    feeling: ['吃到它的時候，你的心情怎麼樣？'],
  },
  item: {
    action: ['用它的時候，哪些部分會動？', '你都怎麼用它？'],
    texture: ['它摸起來是硬的還是軟的？', '拿在手上是輕的還是重的？', '用力壓或敲它，會怎麼樣？'],
    change: ['用久了，它會變成什麼樣子？', '新的時候和舊的時候，有什麼不一樣？'],
  },
  vehicle: {
    action: ['它是怎麼前進的？哪些部分會動？', '它開動、停下來或轉彎的時候，會怎麼樣？'],
    texture: ['它的外殼摸起來是什麼感覺？', '坐在上面是什麼感覺？'],
    change: ['下雨或晚上的時候，它有什麼不一樣？', '用了很多年以後，它會變成什麼樣子？'],
  },
  building: {
    action: ['它裡面和旁邊，有誰在做什麼？', '一天裡，什麼時候最熱鬧？'],
    texture: ['牆壁和門摸起來是什麼感覺？', '走進去，聞得到什麼味道？'],
    change: ['早上和晚上，它有什麼不一樣？', '很多年以後，它會變成什麼樣子？'],
    feeling: ['走進去的時候，你的心情怎麼樣？'],
  },
  plant: {
    action: ['風吹過來的時候，它怎麼動？', '有哪些動物會在它身上活動？'],
    texture: ['樹幹和葉子摸起來是什麼感覺？'],
    change: ['春夏秋冬，它有什麼不一樣？', '它是怎麼從小樹長大的？'],
  },
};

export function questionsFor(angle, asset) {
  return [...(QUESTIONS.all[angle] || []), ...(QUESTIONS[questionGroup(asset)][angle] || [])];
}

/**
 * 聯想卡住時換上的問句，按一次換一句。
 * 各角度的問句排前面：改變尺度、尋找共同關係、轉換身分、連回生活經驗。
 * 聯想存成「像＋輸入的字」，問句要讓學生填得進一個名詞。
 * common 是跨類別聯想（Creative Comparisons）：指定一個類別，縮小要找的範圍。
 * skip 列出素材類別或素材 id：素材本身就在這一類時跳過，免得只想到同類的東西。
 */
export const LINK_HINTS = {
  shape: ['像什麼的縮小版…', '像什麼的放大版…', '倒過來看像什麼…'],
  action: ['還有什麼也在做這件事…', '像誰正在做什麼…'],
  texture: ['還有什麼也是這種感覺…', '像以前摸過、吃過的什麼東西…'],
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
