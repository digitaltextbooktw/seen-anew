/**
 * 每個素材適合加哪些零件、頭朝哪裡。網頁接零件、伺服器給 AI 看清單都用這一份，所以這裡不能 import three。
 *
 * 原則：
 * 1. 素材本身已經有的部位不再加（貓已經有眼睛、耳朵、腳、尾巴；汽車已經有輪子、車燈、車窗）。
 * 2. 形狀接不住的零件不給（細長的筷子、鐵絲彎成的迴紋針什麼都不加；屋頂只給方盒形的東西）。
 * 3. 同一個位置只接一種（輪子、腳、觸手擇一；圓耳朵、尖耳朵、角擇一）。
 *
 * 欄位：
 *   front  頭／正面朝哪個水平方向。X 是素材的長邊方向（動物、車子的頭），Z 是對著鏡頭的那一面。
 *   face   'side' 表示又扁又長的東西：眼睛貼在寬的那兩面、靠近頭那一端（像從側面看一條魚）。
 *   only   只能加這些零件（已經很完整的素材用）；沒寫就是一般清單。
 *   no     一般清單裡這個素材不適合的零件。
 *   add    一般清單以外、這個素材另外可以加的零件（屋頂、窗戶、花瓣要點名才給）。
 *   has    素材本身已經有的部位，講給 AI 聽用。
 *   head   頭的位置和大小 { f: 沿著前方的位置（-1 到 1）, s: 往右手邊的位置（-1 到 1）, y: 高度（0 到 1）, w: 頭的寬度 }，
 *          耳朵、角、觸角、眼睛照這個放；沒寫就用整個物件的頂面和正面。
 *   faceY  眼睛的高度（0 到 1），預設 0.62。
 *   bodyY  翅膀、手的高度（0 到 1），預設翅膀 0.68、手 0.55。
 *   wingAt 動物的翅膀接在哪裡 { f: 離外框中心往前多少（最長邊是 1）, y: 高度（0 到 1） }，照模型逐一標的。
 *   wingScale、tailScale 翅膀、尾巴的大小倍率。
 *   wings  'back' 表示翅膀從背後長出來（站著的人）。
 *   rocket false 表示可以噴火但不加火箭尾翼（車子、斜放的鉛筆）。
 *   earColor 'body' 表示耳朵用本體的顏色（書的頂面是白色的書頁，耳朵要跟封面同色）；沒寫就跟接上去的那一塊同色。
 *   thin   true 表示薄殼、裡面是空的（空碗）：零件貼在表面，不往裡插。
 *   upright true 表示方盒形的東西：平常頭在長邊的一端（像車、像狗），
 *          只加臉和手腳、像一個站著的角色時（海綿寶寶、機器人），臉改放在最寬的那一面。
 *
 * 跟著別的零件一起開放的零件（不用一個一個寫）：
 *   能加嘴巴的也能加鳥嘴；能加角的也能加光環；能噴火的也能加火箭尾翼。
 */
const X = [1, 0, 0], Z = [0, 0, 1];

/** 一般清單：大部分沒有臉、沒有腳的東西都可以加 */
export const COMMON_PARTS = ['wheels', 'headlights', 'eyes', 'mouth', 'roundEars', 'pointyEars', 'horns', 'antenna', 'legs', 'arms', 'tail', 'wings', 'fins', 'propeller', 'flame', 'sail', 'leaves', 'spikes', 'tentacles'];

/** 同一個位置只接一種，先挑到的留下 */
export const PART_GROUPS = [
  ['wheels', 'legs', 'tentacles'],
  ['roundEars', 'pointyEars', 'horns'],
  ['sail', 'propeller', 'leaves', 'fins', 'spikes'],
  ['mouth', 'beak'],
  ['wings', 'planeWings'],
  ['fins', 'tail'], // 魚鰭已經包含魚尾
];

const FACE = ['eyes', 'mouth'];
const HEADTOP = ['roundEars', 'pointyEars', 'horns', 'antenna']; // 接在頭頂的零件：頂面是空的、尖的或已經有東西時不給
const LIMBS = ['arms', 'legs'];
const CREATURE = '眼睛、嘴巴、耳朵、腳、尾巴';

export const PROFILES = {
  // 食物
  milk: { front: Z, faceY: 0.74, no: ['fins', 'tentacles', 'spikes'] },
  softserve: { front: Z, no: ['legs', 'spikes', 'wheels', 'headlights', 'fins', 'sail', 'propeller', 'tentacles'], faceY: 0.42 },
  cake: { front: X, upright: true, rocket: false, bodyY: 0.38, add: ['planeWings'], no: ['fins', 'tentacles', 'leaves'] },
  rice: { front: Z, no: ['fins', 'flame', 'leaves', 'headlights'], faceY: 0.4 },
  bubbletea: { front: Z, no: ['wheels', 'headlights', 'fins', 'sail', 'spikes', 'leaves'], faceY: 0.5 },
  corn: { front: Z, head: { f: 0, s: 0, y: 0.5, w: 0.3 }, has: '葉子', no: [...HEADTOP, 'spikes', 'wheels', 'headlights', 'leaves', 'sail', 'fins', 'tentacles', 'tail'] },
  broccoli: { front: Z, has: '葉子和粗粗的莖', only: [...FACE, 'arms'], faceY: 0.3 },
  toast: { front: Z, add: ['petals'], no: ['fins', 'tentacles', 'spikes', 'flame', 'headlights'] },
  baguette: { front: X, face: 'side', add: ['windows', 'planeWings'], no: ['tentacles', 'leaves', 'roundEars', 'pointyEars', 'horns', 'antenna', 'arms'] },
  donut: { front: Z, add: ['petals'], no: [...HEADTOP, 'fins', 'flame', 'sail', 'leaves', 'spikes', 'headlights', 'propeller'] },
  apple: { front: Z, has: '蒂和葉子', add: ['petals'], no: ['leaves', 'sail', 'headlights', 'fins', 'propeller', 'spikes'] },
  banana: { front: X, face: 'side', add: ['planeWings'], no: ['wheels', 'headlights', 'tentacles', 'leaves', 'roundEars', 'pointyEars', 'horns', 'antenna', 'arms', 'spikes', 'propeller'] },
  cottoncandy: { front: Z, has: '一根棍子', add: ['petals'], no: ['legs', 'spikes', 'wheels', 'headlights', 'fins', 'sail', 'flame', 'tentacles', 'leaves', 'propeller'], faceY: 0.72, bodyY: 0.58 },
  bokchoy: { front: Z, has: '葉子', only: [...FACE, 'arms'], faceY: 0.25 },

  // 文具
  pencil: { front: X, only: ['flame'], rocket: false },
  ballpointpen: { front: Z, only: ['flame'] },
  eraser: { front: X, upright: true, add: ['windows', 'roof', 'chimney', 'planeWings'], no: ['fins', 'tentacles', 'leaves'] },
  ruler: { front: X, face: 'side', add: ['planeWings'], no: ['wheels', 'headlights', 'spikes', 'tentacles', 'leaves', 'roundEars', 'pointyEars', 'horns', 'antenna', 'arms', 'propeller'] },
  scissors: { only: [] },
  clip: { only: [] },
  book: { front: Z, earColor: 'body', no: ['wheels', 'headlights', 'fins', 'tentacles', 'leaves', 'sail', 'spikes', 'propeller', 'flame'] },
  'book:open': { front: Z, only: [...FACE, 'antenna', 'legs', 'tail'], has: '左右兩片攤開的書頁（像一對翅膀）' },

  // 日用品
  spoon: { front: Z, only: FACE, head: { f: 0, s: -0.6, y: 0.85, w: 0.22 } },
  fork: { only: [] },
  chopsticks: { only: [] },
  knife: { front: Z, only: FACE, faceY: 0.7 },
  toothbrush: { only: [] },
  schoolbag: { front: Z, has: '背帶和口袋', rocket: false, no: ['headlights', 'fins', 'sail', 'leaves', 'spikes', 'tentacles'] },
  waterbottle: { front: Z, no: ['fins', 'sail', 'leaves', 'spikes', 'headlights'], faceY: 0.5 },
  cardboard: { front: Z, add: ['windows', 'roof', 'chimney'], no: ['fins', 'tentacles', 'leaves'] },
  cup: { front: Z, has: '把手', no: [...HEADTOP, 'propeller', 'fins', 'leaves', 'spikes', 'headlights', 'flame', 'arms'] },
  sponge: { front: X, upright: true, add: ['windows', 'roof', 'chimney', 'planeWings'], no: ['tentacles', 'leaves'] },
  phone: { front: Z, only: [...FACE, ...LIMBS, 'wings', 'antenna'] },
  crown: { front: Z, has: '尖角和寶石', only: FACE },
  bowl: { front: Z, thin: true, no: [...HEADTOP, 'wheels', 'propeller', 'fins', 'flame', 'leaves', 'spikes', 'headlights'] },
  laptop: { front: Z, has: '螢幕和鍵盤', only: [...FACE, 'legs', 'antenna'], head: { f: -0.88, y: 0.6, w: 0.45 } },

  // 家具
  chair: { front: Z, has: '椅背和四隻椅腳', only: [] },
  table: { front: Z, has: '四隻桌腳', only: [] },
  sofa: { front: Z, has: '扶手和椅腳', only: [...FACE, 'wheels', 'tail'], faceY: 0.7 },
  lamp: { front: Z, has: '燈罩', only: [...FACE, 'arms', 'wings'], head: { f: 0, s: 0, y: 0.86, w: 0.3 } },

  // 動物、人：本身就有臉和四肢，只加牠沒有的
  cat: { front: X, has: CREATURE, only: ['wings', 'horns', 'spikes'], wingScale: 0.75 },
  'cat:walk': { head: { f: 0.52, y: 0.76, w: 0.26 }, wingAt: { f: 0.05, y: 0.52 } },
  'cat:sit': { head: { f: 0.42, y: 0.76, w: 0.28 }, wingAt: { f: -0.05, y: 0.4 } },
  'cat:loaf': { head: { f: 0.5, y: 0.7, w: 0.26 }, wingAt: { f: -0.02, y: 0.5 } },
  dog: { front: X, has: CREATURE, only: ['wings', 'horns', 'spikes'], wingScale: 0.75 },
  'dog:walk': { head: { f: 0.42, y: 0.78, w: 0.28 }, wingAt: { f: -0.05, y: 0.55 } },
  'dog:sit': { head: { f: 0.4, y: 0.8, w: 0.28 }, wingAt: { f: -0.11, y: 0.45 } },
  rabbit: { front: X, has: CREATURE + '（長耳朵）', only: ['wings'], wingAt: { f: -0.09, y: 0.42 }, wingScale: 0.75 },
  bird: { front: X, has: '眼睛、嘴巴、翅膀、腳、尾巴', only: ['horns'], head: { f: 0.52, y: 0.9, w: 0.2 } },
  fish: { front: X, has: '眼睛、嘴巴、魚鰭、魚尾', only: ['wings', 'legs', 'horns'], head: { f: 0.6, y: 0.62, w: 0.17 }, wingAt: { f: 0.075, y: 0.5 }, wingScale: 0.75 },
  person: { front: Z, has: '眼睛、嘴巴、頭髮、手、腳', only: ['wings', 'horns', 'roundEars', 'pointyEars', 'antenna', 'tail'], wings: 'back', wingScale: 0.8, tailScale: 0.6 },
  kid: { front: Z, has: '眼睛、嘴巴、頭髮、手、腳', only: ['wings', 'horns', 'roundEars', 'pointyEars', 'antenna', 'tail'], wings: 'back', wingScale: 0.8, tailScale: 0.6 },

  // 戶外
  flower: { front: Z, has: '花瓣、莖、葉子', only: FACE, faceY: 0.8 },
  grass: { only: [] },
  taiwan: { front: Z, only: [...FACE, ...LIMBS, 'wings'] },
  tree: { front: Z, has: '樹葉和樹幹', only: [...FACE, 'arms'], faceY: 0.68, bodyY: 0.3 },
  hospital: { front: Z, has: '窗戶、門、屋頂', only: [...FACE, ...LIMBS, 'wheels', 'wings', 'propeller', 'chimney'] },
  conveniencestore: { front: Z, has: '窗戶、門、屋頂', only: [...FACE, ...LIMBS, 'wheels', 'wings', 'propeller', 'chimney'] },
  school: { front: Z, has: '窗戶、門、屋頂、旗子', only: [...FACE, 'legs', 'wheels', 'wings'] },
  factory: { front: Z, has: '窗戶、門、屋頂、煙囪', only: [...FACE, ...LIMBS, 'wheels', 'wings'], faceY: 0.25, bodyY: 0.25 },
  bicycle: { front: X, has: '輪子、把手、坐墊', only: ['wings', 'flame'], rocket: false },
  motorcycle: { front: X, has: '輪子、車燈、把手', only: ['wings', 'flame'], rocket: false },
  bus: { front: X, has: '輪子、車窗、車燈', only: [...FACE, 'wings', 'planeWings', 'propeller', 'flame'], rocket: false },
  car: { front: X, has: '輪子、車窗、車燈', only: [...FACE, 'wings', 'planeWings', 'propeller', 'flame'], rocket: false },
};

/** 這個素材、這個狀態的設定：素材的設定，加上這個狀態自己改掉的部分 */
export function likenessProfile(id, pose) {
  return { ...PROFILES[id], ...(pose ? PROFILES[`${id}:${pose}`] : null) };
}

/** 這個素材可以加的零件 id（照零件清單的順序） */
export function allowedParts(id, pose) {
  const p = likenessProfile(id, pose);
  const list = p.only ? [...p.only] : [...COMMON_PARTS, ...(p.add || [])].filter((x) => !(p.no || []).includes(x));
  // 跟著別的零件一起開放的
  if (list.includes('mouth') && p.face !== 'side') list.push('beak');
  if (list.includes('horns')) list.push('halo');
  if (list.includes('flame') && p.rocket !== false) list.push('rocketFins');
  return list;
}

/** 挑好的零件再過濾一次：不適合這個素材的拿掉，同一個位置只留排前面的 */
export function resolveParts(id, pose, parts) {
  const ok = allowedParts(id, pose);
  const out = [];
  for (const part of parts) {
    if (!ok.includes(part.id) || out.some((x) => x.id === part.id)) continue;
    const group = PART_GROUPS.find((g) => g.includes(part.id));
    if (group && out.some((x) => group.includes(x.id))) continue;
    out.push(part);
  }
  return out;
}
