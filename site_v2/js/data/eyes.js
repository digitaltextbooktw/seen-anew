/**
 * 角色眼睛（原檔在 角色眼睛/），全部都是彩蛋：
 * 物件的名牌打上角色名字（英文名或 aliases 裡的中文名；不分大小寫、忽略符號，Aki、A-ki 都算），表情選項才會多出那個角色的眼睛。
 */
export const CHARACTER_EYES = [
  {
    id: 'nonnon', name: 'Non_Non', aliases: ['諾諾'], hidden: true,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="87" height="64" viewBox="0 0 87 64"><g fill="#fff" stroke="#111" stroke-width="3.5"><ellipse cx="23" cy="34" rx="15.5" ry="21" transform="rotate(-7 23 34)"/><ellipse cx="63" cy="29" rx="15.5" ry="21" transform="rotate(7 63 29)"/></g><g fill="#111"><ellipse cx="23" cy="34" rx="10.6" ry="15.9" transform="rotate(-7 23 34)"/><ellipse cx="63" cy="29" rx="10.6" ry="15.9" transform="rotate(7 63 29)"/></g></svg>',
  },
  {
    id: 'aki', name: 'A-ki', aliases: ['阿奇'], hidden: true,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="98" height="64" viewBox="0 0 98 64"><g stroke="#111" stroke-width="3.5" fill="#fff"><ellipse cx="26" cy="32" rx="17" ry="25" transform="rotate(22 26 32)"/><ellipse cx="73" cy="30" rx="17" ry="25" transform="rotate(22 73 30)"/></g><g fill="#111"><ellipse cx="26" cy="32" rx="11.7" ry="19" transform="rotate(22 26 32)"/><ellipse cx="73" cy="30" rx="11.7" ry="19" transform="rotate(22 73 30)"/></g></svg>',
  },
  {
    id: 'fern', name: 'Fern', aliases: ['小芬'], hidden: true,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="88" height="56" viewBox="0 0 88 56"><path d="M7 42 C3 31 7 12 20 9 C32 5 40 13 44 25 C48 13 56 6 67 9 C80 12 85 29 81 42 Q66 47 44 44 Q23 46 7 42Z" fill="#fff" stroke="#111" stroke-width="3.5" stroke-linejoin="round"/><g fill="#111"><path d="M18 43 C14 34 17 19 26 18 C36 17 41 33 37 44 Q28 46 18 43Z"/><path d="M52 44 C48 34 52 19 62 18 C71 18 76 32 72 44 Q62 46 52 44Z"/></g></svg>',
  },
  {
    id: 'mimo', name: 'Mimo', aliases: ['咪寶'], hidden: true,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="72" viewBox="0 0 100 72"><g fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"><path d="M18 19 Q11 14 10 9 M24 16 Q20 10 21 6 M64 17 Q57 12 56 7 M70 14 Q66 8 67 4"/></g><g fill="#fff" stroke="#111" stroke-width="3.5"><ellipse cx="29" cy="39" rx="17.5" ry="25"/><ellipse cx="75" cy="37" rx="17.5" ry="25"/></g><g fill="#111"><path d="M29 19 C39 19 42 29 37 39 C34 45 39 49 37 55 C35 62 23 62 20 55 C17 48 22 44 20 39 C15 28 19 19 29 19Z"/><path d="M75 17 C85 17 88 27 83 37 C80 43 85 47 83 53 C81 60 69 60 66 53 C63 46 68 42 66 37 C61 26 65 17 75 17Z"/></g></svg>',
  },
  {
    // 扁長，縮進框裡會偏小；1.15 倍時寬度剛好在貼紙邊緣內
    id: 'pebble', name: 'Pebble', aliases: ['大頭'], hidden: true, scale: 1.15,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="158" height="64" viewBox="0 0 158 64"><g stroke="#111" stroke-width="3.5" stroke-linejoin="round" fill="#fff"><path d="M7 19 Q36 17 61 25 Q51 48 30 49 Q11 49 7 19Z"/><path d="M91 24 Q117 14 149 17 Q143 39 122 47 Q98 51 91 24Z"/></g><g fill="#111"><path d="M7 19 Q21 18 36 19 Q44 33 34 48 Q12 52 7 19Z"/><path d="M91 24 Q105 19 118 18 Q128 31 118 47 Q100 50 91 24Z"/></g></svg>',
  },
];

/** 一般表情裡用 SVG 畫的眼睛。開心：笑到瞇起來、往上彎的兩道弧線（瞇瞇眼是往下彎） */
const STICKER_EYES = [
  {
    // 畫布變寬時整體會縮小，用 scale 把弧線拉回原本的大小
    id: 'happy', scale: 1.07,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="94" height="52" viewBox="0 0 94 52"><g fill="none" stroke="#111" stroke-width="7" stroke-linecap="round"><path d="M6 42 C8 12 34 12 36 42"/><path d="M58 42 C60 12 86 12 88 42"/></g></svg>',
  },
];

// 只留英數字與漢字，空白、底線、連字號等符號都不算
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\p{Script=Han}]/gu, '');
const byId = new Map([...STICKER_EYES, ...CHARACTER_EYES].map((e) => [e.id, e]));

export const eyeSvg = (id) => byId.get(id)?.svg;
/** 貼紙上的放大倍數（預設 1） */
export const eyeScale = (id) => byId.get(id)?.scale || 1;

/** 名牌打的是哪個彩蛋角色；不是就回傳 null */
export function hiddenEyesFor(as) {
  const k = key(as);
  return (k && CHARACTER_EYES.find((e) => e.hidden && [e.name, ...(e.aliases || [])].some((n) => key(n) === k))) || null;
}

/** 表情按鈕上的小圖：同一張 SVG 縮成按鈕大小 */
export function eyeIcon(id) {
  return eyeSvg(id).replace(/width="\d+" height="\d+"/, 'width="40" height="24" aria-hidden="true"');
}
