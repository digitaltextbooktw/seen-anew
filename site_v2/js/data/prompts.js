export const ANGLES = [
  { id: 'shape', name: '外形', seen: '形狀、顏色、各部分長什麼樣子？', recalled: '以前看過的，跟這個哪裡不一樣？' },
  { id: 'action', name: '動作', seen: '它現在是怎麼擺的？', recalled: '平常它怎麼動，或怎麼被拿來用？' },
  { id: 'texture', name: '質地', seen: '表面看起來怎麼樣？', recalled: '摸起來是什麼感覺？' },
  { id: 'change', name: '變化', seen: '轉一轉、放大看，有什麼不一樣？', recalled: '過了一段時間，它會變成什麼樣子？' },
  { id: 'feeling', name: '感受', seen: '現在看著它，有什麼感覺？', recalled: '它讓我想起哪一次的事？' },
];

export const SOURCES = [
  { id: 'seen', name: '看到' },
  { id: 'recalled', name: '記得' },
];

/**
 * 聯想卡住時換上的問句，按一次換一句。
 * 各角度的問句排前面：改變尺度、尋找共同關係、轉換身分、連回生活經驗。
 * common 是跨類別聯想（Creative Comparisons）：指定一個類別，縮小要找的範圍。
 */
export const LINK_HINTS = {
  shape: ['像放得很大以後的什麼…', '像縮得很小以後的什麼…', '像倒過來看的什麼…'],
  action: ['還有什麼也這樣動…', '像誰正在做什麼…'],
  texture: ['還有什麼摸起來也這樣…', '像誰身上的哪個地方…'],
  change: ['還有什麼也會這樣變…', '像哪一種天氣來了以後…'],
  feeling: ['像我遇過的哪一件事…', '像哪一種心情…'],
  common: [
    '像哪一種動物…',
    '像哪一種植物…',
    '像哪一種交通工具…',
    '像哪一種樂器…',
    '像城市裡的什麼…',
    '像什麼樣的人…',
    '像哪一種天氣…',
    '像家裡的哪一樣東西…',
  ],
};

export const STEPS = [
  { id: 'observe', name: '觀察' },
  { id: 'link', name: '聯想' },
  { id: 'scene', name: '想像' },
  { id: 'write', name: '寫作' },
];

export const BACKGROUNDS = [
  { id: 'white', name: '白', sky: '#ffffff', ground: '#f3f3f3' },
  { id: 'day', name: '白天', sky: '#d9ebf7', ground: '#f1eee4' },
  { id: 'dusk', name: '黃昏', sky: '#f7cfa6', ground: '#dba882' },
  { id: 'grass', name: '草地', sky: '#e4f1f7', ground: '#9bc67a' },
  { id: 'night', name: '夜晚', sky: '#20242e', ground: '#343a46' },
];

/** 表情只有眼睛：喜、怒、哀、瞇。舊資料裡的嘴巴、眉毛、腮紅照樣畫得出來，只是不再列出 */
export const STICKERS = [
  { id: 'happy', name: '喜' },
  { id: 'angry', name: '怒' },
  { id: 'sad', name: '哀' },
  { id: 'sleepy', name: '瞇' },
];
