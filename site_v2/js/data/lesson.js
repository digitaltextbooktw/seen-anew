/**
 * 課文入口〈童年‧夏日‧棉花糖〉（陳幸蕙）。文字照錄課本。
 * 劃線用課本「語文讀寫」的分類：數量、顏色、外形、大小，另加感覺、比喻。
 * 句子是字串與 [文字, 標籤] 的陣列。
 */

export const TAGS = { num: '數量', color: '顏色', shape: '外形', size: '大小', sense: '感覺', meta: '比喻' };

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
};

/**
 * 做完一段先問學生看到什麼（可選詞、可自己打），再出現作者寫的句子。
 * thing 是看的東西，聯想時排在觀察前面。
 */
export const OBSERVE = {
  pour: {
    thing: '砂糖粒', q: '砂糖粒是什麼樣子？', options: ['白白的', '一粒一粒', '亮晶晶'],
    author: [['一小勺', 'num'], ['雪白晶瑩', 'color'], '的砂糖粒'],
  },
  spin: {
    thing: '糖絲', q: '糖絲是什麼樣子？', options: ['細細的', '一絲一絲', '飄來飄去'],
    author: [['纖纖裊裊', 'shape'], '、', ['若有若無', 'shape'], '的糖絲'],
  },
  collect: {
    thing: '棉花糖', q: '棉花糖是什麼樣子？', options: ['蓬蓬的', '軟綿綿', '圓圓的'],
    author: [['一朵一朵', 'num'], ['蓬鬆', 'shape'], ['若雲', 'meta'], '的棉花糖'],
  },
};
export const OBS_KEYS = ['pour', 'spin', 'collect'];

/** 聯想的示範：作者看到棉花糖蓬鬆，想到雲 */
export const AUTHOR_LINK = { thing: '棉花糖', seen: '蓬鬆', like: '雲' };
