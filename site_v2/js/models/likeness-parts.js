/** 「像什麼」零件清單：網頁畫零件、伺服器給 AI 看清單都用這一份，所以這裡不能 import three */

/** 零件清單：id → 給 AI 看的說明；count 表示可以指定數量；fixedColor 表示顏色固定，不照學生說的換 */
export const LIKENESS_PARTS = {
  wheels: { label: '輪子', hint: '車子、推車、火車', count: [2, 4, 6], color: '#33383e' },
  headlights: { label: '車燈', hint: '車子、火車的前燈', color: '#fff1a6' },
  windows: { label: '窗戶', hint: '車窗、房子、船艙', count: [1, 2, 3, 4], color: '#a9dcef' },
  eyes: { label: '眼睛', hint: '動物、人物、怪獸、機器人、卡通角色，任何有臉的東西', color: '#ffffff', fixedColor: true },
  mouth: { label: '嘴巴', hint: '微笑的嘴；鳥類改用鳥嘴', color: '#3a3236', fixedColor: true },
  beak: { label: '鳥嘴', hint: '鳥、雞、鴨、企鵝、貓頭鷹', color: '#f2a93b' },
  roundEars: { label: '圓耳朵', hint: '熊、老鼠、狗', color: '' },
  pointyEars: { label: '尖耳朵', hint: '貓、狐狸、兔子', color: '' },
  horns: { label: '角', hint: '牛、羊、鹿、恐龍、怪獸、惡魔選 2；獨角獸、犀牛選 1', count: [1, 2], color: '#efe6cf' },
  halo: { label: '光環', hint: '天使', color: '#f6cf4a' },
  antenna: { label: '觸角', hint: '昆蟲、蝸牛、機器人、外星人', color: '#3a3236' },
  legs: { label: '腳', hint: '人、鳥、機器人選 2；四隻腳的動物選 4；昆蟲選 6', count: [2, 4, 6], color: '' },
  arms: { label: '手', hint: '人、機器人', color: '' },
  tail: { label: '尾巴', hint: '貓、狗、老鼠、恐龍', color: '' },
  wings: { label: '翅膀', hint: '鳥、蝴蝶、蜜蜂、蝙蝠、天使（有羽毛的翅膀）', color: '#ffffff' },
  planeWings: { label: '機翼', hint: '飛機、戰鬥機、滑翔機（一對機翼加尾翼）', color: '#e6ebee' },
  fins: { label: '魚鰭和魚尾', hint: '魚、鯨魚、海豚、鯊魚', color: '' },
  propeller: { label: '螺旋槳', hint: '直升機、竹蜻蜓', color: '#d9534f' },
  flame: { label: '噴火', hint: '火箭、太空船、噴射機、噴射背包的尾焰', color: '#f39c4a' },
  rocketFins: { label: '火箭尾翼', hint: '火箭、太空船底部的幾片尾翼', color: '#d9534f' },
  sail: { label: '船帆', hint: '船、帆船、海盜船', color: '#fbf7ee' },
  leaves: { label: '葉子', hint: '頭上長出來的一小株芽：發芽的種子、蘿蔔、水果的蒂。樹、花、聖誕樹不用它', color: '#5aa651' },
  chimney: { label: '煙囪', hint: '房子、工廠、火車頭', color: '#9b5b44' },
  roof: { label: '屋頂', hint: '房子、小屋', color: '#c4553f' },
  spikes: { label: '刺', hint: '刺蝟、恐龍背、仙人掌', color: '' },
  petals: { label: '花瓣', hint: '花；太陽的光芒也可以用（選黃色或橘色）', color: '#f4a3c0' },
  tentacles: { label: '觸手', hint: '章魚、水母', count: [4, 6, 8], color: '' },
};
export const LIKENESS_PART_IDS = Object.keys(LIKENESS_PARTS);
export const LIKENESS_SIZES = { small: 0.75, medium: 1, large: 1.3 };

