/**
 * 課文入口〈童年‧夏日‧棉花糖〉（陳幸蕙）。文字照錄課本。
 * 劃線用課本「語文讀寫」的分類：數量、顏色、外形、大小，另加感覺、比喻、動作、變化。
 * 句子是字串與 [文字, 標籤] 的陣列。
 */

export const TAGS = {
  num: '數量', color: '顏色', shape: '外形', size: '大小', sense: '感覺', meta: '比喻', act: '動作', change: '變化',
};

export const LESSON = { title: '童年‧夏日‧棉花糖', author: '陳幸蕙' };

/** 步驟名稱跟素材庫的觀察、聯想一致 */
export const LESSON_STEPS = [
  { id: 'observe', name: '觀察' },
  { id: 'link', name: '聯想' },
];

/** 每個動作前的一句操作說明 */
export const HOW = {
  pour: '把湯匙拖到中央的加熱頭',
  heat: '長按中央的加熱頭',
  collect: '拿木棒沿著鍋邊繞圈',
  bite: '咬一口棉花糖',
};

/**
 * 做完一段先問學生看到什麼（可選詞、可自己打），再出現作者寫的句子。
 * thing 是看的東西，聯想時排在觀察前面。
 * angle 是寫進素材庫時歸的類型：每一段各看一種，做完一遍就把素材庫的類型走過一輪。
 */
export const OBSERVE = {
  pour: {
    angle: 'shape', thing: '砂糖粒', q: '仔細看，倒進去的砂糖是什麼樣子？', options: ['白白的', '一粒一粒的', '亮晶晶的'],
    author: [['一小勺', 'num'], ['雪白晶瑩', 'color'], '的砂糖粒'],
  },
  spin: {
    angle: 'action', thing: '糖絲', q: '機器一轉，糖絲怎麼動？', options: ['往外飛', '繞著圈子轉', '飄來飄去'],
    author: ['一顆顆透明細小的粒子，便被', ['抽成', 'act'], '纖纖裊裊、若有若無的糖絲'],
  },
  collect: {
    angle: 'change', thing: '棉花糖', q: '糖絲一圈圈繞上去，棉花糖怎麼變？', options: ['越來越大', '慢慢聚成一團', '變得蓬蓬的'],
    author: ['在細細的木棒上，', ['糾結聚集', 'act'], '成', ['另一種美好的形狀', 'change']],
  },
  bite: {
    angle: 'texture', thing: '棉花糖', q: '咬一口棉花糖，嘴裡是什麼感覺？', options: ['軟綿綿的', '甜甜的', '一下子就化了'],
    author: [['鬆鬆', 'sense'], '的棉花、', ['甜甜', 'sense'], '的棉花，', ['入口即化', 'sense'], '的那種感覺'],
  },
};
export const OBS_KEYS = ['pour', 'spin', 'collect', 'bite'];

/**
 * 聯想的示範：課文裡作者看到什麼、想到什麼，先看這一頁再換學生自己想。
 * 四列對應製作的四段，出處依序是：
 *   「緩緩倒入製糖機器中央那神祕的黑洞裡」（倒糖）
 *   「賣棉花糖的老者便成了捕雲、網雲、巧手織雲的人」（抽成糖絲）
 *   「神奇速成的立體編塑……也是極富喜劇效果的魔術」（變成棉花糖）
 *   「一朵一朵柔軟甜蜜的祥雲」（吃起來）
 */
export const AUTHOR_LINKS = [
  { thing: '加熱頭', seen: '中央黑黑的', like: '神祕的黑洞' },
  { thing: '老人', seen: '把糖抽成絲', like: '織雲的人' },
  { thing: '做棉花糖', seen: '很快變出來', like: '魔術' },
  { thing: '棉花糖', seen: '柔軟甜蜜', like: '祥雲' },
];
