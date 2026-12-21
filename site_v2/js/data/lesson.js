/**
 * 課文入口〈童年‧夏日‧棉花糖〉（陳幸蕙）。文字照錄課本。
 * 劃線用課本「語文讀寫」的分類：數量、顏色、外形、大小，另加感覺、比喻。
 * 句子是字串與 [文字, 標籤] 的陣列。
 */

export const TAGS = { num: '數量', color: '顏色', shape: '外形', size: '大小', sense: '感覺', meta: '比喻' };

export const LESSON = { title: '童年‧夏日‧棉花糖', author: '陳幸蕙' };

export const LESSON_STEPS = [
  { id: 'make', name: '做棉花糖' },
  { id: 'like', name: '像什麼' },
];

/** 做完每個動作出現的一小句課文 */
export const CAPTIONS = {
  pour: [['一小勺', 'num'], ['雪白晶瑩', 'color'], '的砂糖粒'],
  spin: [['纖纖裊裊', 'shape'], '、', ['若有若無', 'shape'], '的糖絲'],
  collect: [['一朵一朵', 'num'], ['蓬鬆', 'shape'], ['若雲', 'meta'], '的棉花糖'],
};

/** 像什麼的候選（圖示在 lesson-icons.js），和依課本分類排好的觀察詞 */
export const LIKES = ['白雲', '綿羊', '枕頭', '蒲公英', '毛線球', '雪花冰'];
export const FEATURES = [
  ['color', ['白白的']],
  ['shape', ['蓬鬆', '一絲一絲', '圓圓的']],
  ['sense', ['軟綿綿', '輕飄飄']],
];
