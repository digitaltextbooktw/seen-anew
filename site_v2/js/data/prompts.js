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
  if (['tree', 'flower', 'grass'].includes(asset.id)) return 'plant';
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
    shape: ['哪個地方的形狀最特別？', '你看到了哪些顏色？', '仔細看，表面有哪些花紋或線條？', '換個角度看，哪裡看起來不一樣？'],
    feeling: ['看著眼前的畫面，你的心情怎麼樣？', '眼前的畫面讓你想起了什麼事？'],
  },
  living: {
    action: ['你看到了什麼動作？', '仔細看，身體的哪個部位在動？', '往前走的時候，身體怎麼動？'],
    texture: ['靠近一點，你可能會聽到什麼聲音？', '從你身邊跑過去時，你聽到什麼樣的腳步聲？'],
    change: ['跟小時候比，身體哪裡變得最多？', '累的時候，動作會有什麼變化？'],
  },
  food: {
    action: ['你平常怎麼吃它？', '吃第一口之前，你會先做什麼？'],
    texture: ['湊近聞一聞，有什麼味道？', '咬下第一口，嘴裡是什麼感覺？', '慢慢嚼，嚐得到哪些味道？'],
    change: ['放久了，外觀看起來有什麼不同？', '吃到嘴裡以後，它的形狀怎麼變？'],
    feeling: ['吃下第一口時，你的心情怎麼樣？'],
  },
  item: {
    action: ['用它的時候，你的手會怎麼動？', '使用時，哪些地方會跟著動？'],
    texture: ['手指滑過表面，是什麼感覺？', '你用它的時候，會聽到什麼聲音？'],
    change: ['用久了，哪個地方最容易磨損？', '常常用手碰的地方，顏色有什麼變化？'],
  },
  vehicle: {
    action: ['車子往前跑的時候，哪些地方在動？', '轉彎的時候，前輪怎麼動？'],
    texture: ['車子從你身邊經過時，你聽到什麼聲音？', '車子突然停下來時，你的身體有什麼感覺？'],
    change: ['天黑了，車上哪些地方會亮起來？', '車子從遠處慢慢靠近，聲音怎麼變？'],
  },
  building: {
    action: ['門口的人在忙什麼？', '走進去以後，大家通常先去哪裡？', '最熱鬧的時候，裡面的人都在做什麼？'],
    texture: ['一走進去，你最先聽到什麼聲音？', '裡面聞起來有什麼味道？', '一走進去，你覺得比外面熱還是涼？'],
    change: ['白天和晚上，從外面看有什麼不同？', '一天裡，什麼時候門口的人最多？'],
    feeling: ['站在門口，正要走進去時，你的心情怎麼樣？'],
  },
  plant: {
    action: ['一陣風吹過，它怎麼動？', '風變大時，哪個地方搖得最厲害？', '雨滴落在它身上，會往哪裡流？'],
    texture: ['看一看，你覺得它摸起來會是什麼感覺？', '哪個地方看起來最柔軟？', '靠近一點，你聞到什麼味道？'],
    change: ['換了季節，它的顏色有什麼變化？', '跟剛發芽的時候比，它多長出了什麼？'],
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
  shape: ['有什麼東西的形狀跟它很像？', '只看顏色，你會想到什麼東西？', '倒過來看，像什麼？'],
  action: ['你看過誰也這樣動？', '有什麼東西動起來也像這樣？'],
  texture: ['什麼東西也給你一樣的感覺？', '閉上眼睛想一想，這種感覺像什麼？'],
  change: ['還有什麼東西也會這樣變？', '變了以後，看起來像什麼？'],
  feeling: ['如果用天氣來形容，這種心情像什麼？', '這種心情像哪一種聲音？'],
  common: [
    { q: '像哪一種動物？', skip: ['animal'] },
    { q: '像哪一種植物？', skip: ['tree'] },
    { q: '像哪一種食物？', skip: ['food'] },
    { q: '像哪一種交通工具？', skip: VEHICLES },
    { q: '像哪個正在工作的人？', skip: ['people'] },
    { q: '像家裡的什麼東西？', skip: ['daily', 'furniture'] },
    { q: '像哪一種建築？', skip: BUILDINGS },
    { q: '像街上常看到的什麼東西？', skip: ['outdoor'] },
    { q: '像你認識的誰？', skip: ['people'] },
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
  { id: 'find', name: '發現' },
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
