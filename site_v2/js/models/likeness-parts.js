/** 「像什麼」零件清單：網頁畫零件、伺服器給 AI 看清單都用這一份，所以這裡不能 import three */

/** 零件清單：id → 給 AI 看的說明；count 表示可以指定數量 */
export const LIKENESS_PARTS = {
  wheels: { label: '輪子', hint: '車子、推車、火車', count: [2, 4, 6], color: '#33383e' },
  headlights: { label: '車燈', hint: '車子、火車的前燈', color: '#fff1a6' },
  windows: { label: '窗戶', hint: '車窗、房子、船艙', count: [1, 2, 3, 4], color: '#a9dcef' },
  eyes: { label: '眼睛', hint: '動物、人物、機器人、任何有臉的東西', color: '#ffffff' },
  mouth: { label: '嘴巴', hint: '微笑的嘴', color: '#3a3236' },
  roundEars: { label: '圓耳朵', hint: '熊、老鼠、狗', color: '' },
  pointyEars: { label: '尖耳朵', hint: '貓、狐狸、兔子', color: '' },
  horns: { label: '角', hint: '牛、羊、恐龍、怪獸', color: '#efe6cf' },
  antenna: { label: '觸角', hint: '昆蟲、蝸牛、機器人、外星人', color: '#3a3236' },
  legs: { label: '腳', hint: '動物、桌子、機器人', count: [2, 4], color: '' },
  arms: { label: '手', hint: '人、機器人', color: '' },
  tail: { label: '尾巴', hint: '貓、狗、老鼠、恐龍', color: '' },
  wings: { label: '翅膀', hint: '鳥、蝴蝶、飛機、天使', color: '#ffffff' },
  fins: { label: '魚鰭和魚尾', hint: '魚、鯨魚、海豚、鯊魚', color: '' },
  propeller: { label: '螺旋槳', hint: '直升機、竹蜻蜓', color: '#d9534f' },
  flame: { label: '噴火', hint: '火箭的尾焰', color: '#f39c4a' },
  sail: { label: '船帆', hint: '帆船', color: '#fbf7ee' },
  leaves: { label: '葉子', hint: '植物、發芽、水果的蒂', color: '#5aa651' },
  chimney: { label: '煙囪', hint: '房子、工廠、火車頭', color: '#9b5b44' },
  roof: { label: '屋頂', hint: '房子、小屋', color: '#c4553f' },
  spikes: { label: '刺', hint: '刺蝟、恐龍背、仙人掌', color: '' },
  petals: { label: '花瓣', hint: '花', color: '#f4a3c0' },
  tentacles: { label: '觸手', hint: '章魚、水母', count: [4, 6, 8], color: '' },
};
export const LIKENESS_PART_IDS = Object.keys(LIKENESS_PARTS);
export const LIKENESS_SIZES = { small: 0.75, medium: 1, large: 1.3 };

