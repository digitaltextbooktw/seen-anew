// Shared with the server. Only bounded declarative geometry; never code or URLs.
export const VERSION = 1;
export const GENERATIVE_VERSION = 2;
export const SHAPES = Object.freeze(['box', 'ellipsoid', 'cylinder', 'cone', 'torus']);
export const ANCHORS = Object.freeze(['center', 'top', 'bottom', 'left', 'right', 'front', 'back']);
export const hasFeatures = recipe => !!(recipe?.parts?.length || recipe?.primitives?.length);
export const ASSET_IDS = Object.freeze(('softserve cake rice spoon chopsticks fork schoolbag hospital conveniencestore bubbletea corn waterbottle ballpointpen rabbit broccoli cat pencil cardboard chair person toast cup fish scissors sofa onigiri knife dog baguette eraser lamp kid sponge apple bird book tree ruler donut table toothbrush banana clip cottoncandy bicycle bus car motorcycle phone bokchoy school crown bowl laptop factory').split(' '));
export const PARTS = Object.freeze({
  wheels: '四個輪子', sixWheels: '六個輪子', lights: '車燈', ladder: '梯子', water: '池水',
  fins: '火箭尾翼', flame: '噴射火焰', sheepHead: '羊頭與耳朵', legs: '四條腿',
  wings: '翅膀', antenna: '觸角', roof: '屋頂',
});
export const allowedParts = (baseId) => Object.keys(PARTS).filter(p => p !== 'water' || ['cup', 'bowl'].includes(baseId));
const plain = x => !!x && typeof x === 'object' && !Array.isArray(x) && [Object.prototype, null].includes(Object.getPrototypeOf(x));
const exact = (x, keys) => plain(x) && Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x, k));
export function validateRecipe(value, baseId) {
  const generative = value?.version === GENERATIVE_VERSION;
  if (!exact(value, generative ? ['version', 'baseId', 'parts', 'primitives'] : ['version', 'baseId', 'parts']) || ![VERSION, GENERATIVE_VERSION].includes(value.version) || value.baseId !== baseId || !ASSET_IDS.includes(baseId)) return null;
  if (!Array.isArray(value.parts) || value.parts.length > 6 || new Set(value.parts).size !== value.parts.length) return null;
  if (!value.parts.every(p => typeof p === 'string' && allowedParts(baseId).includes(p))) return null;
  if (value.parts.includes('wheels') && value.parts.includes('sixWheels')) return null;
  if (value.parts.includes('legs') && value.parts.some(p => ['wheels', 'sixWheels'].includes(p))) return null;
  if (generative) {
    if (!Array.isArray(value.primitives) || value.primitives.length > 12) return null;
    const vector = (v, min, max) => Array.isArray(v) && v.length === 3 && Array.from(v).every(n => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max);
    for (const p of value.primitives) {
      if (!exact(p, ['shape', 'anchor', 'position', 'size', 'rotation', 'color']) || !SHAPES.includes(p.shape) || !ANCHORS.includes(p.anchor)) return null;
      if (!vector(p.position, -1.5, 1.5) || !vector(p.size, 0.02, 1.5) || !vector(p.rotation, -180, 180) || typeof p.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(p.color)) return null;
    }
    return { version: GENERATIVE_VERSION, baseId, parts: [...value.parts], primitives: value.primitives.map(p => ({ shape: p.shape, anchor: p.anchor, position: [...p.position], size: [...p.size], rotation: [...p.rotation], color: p.color.toLowerCase() })) };
  }
  return { version: VERSION, baseId, parts: [...value.parts] };
}
export function validateInput(value) {
  if (!exact(value, ['baseId', 'like', 'because']) || !ASSET_IDS.includes(value.baseId)) return null;
  if (typeof value.like !== 'string' || typeof value.because !== 'string') return null;
  const like = value.like.normalize('NFKC').trim(), because = value.because.normalize('NFKC').trim();
  if (!like || like.length > 120 || because.length > 240 || /[\u0000-\u001f\u007f]/u.test(like + because)) return null;
  return { baseId: value.baseId, like, because };
}
const presets = {
  sponge: { '汽車': ['wheels', 'lights'], '車子': ['wheels', 'lights'], '小汽車': ['wheels', 'lights'], '六輪車': ['sixWheels', 'lights'] },
  cup: { '游泳池': ['water', 'ladder'], '泳池': ['water', 'ladder'] },
  scissors: { '火箭': ['fins', 'flame'] },
  cottoncandy: { '綿羊': ['sheepHead', 'legs'], '羊': ['sheepHead', 'legs'], '小綿羊': ['sheepHead', 'legs'] },
};
export function presetRecipe(input) {
  const clean = validateInput(input);
  if (!clean) return null;
  // Exact phrases only. Descriptive text can carry important exceptions/counts.
  const key = clean.like.replace(/^(?:很像|像|一台|一臺|一隻|一個|一座)/u, '').trim();
  const parts = Object.hasOwn(presets, clean.baseId) && Object.hasOwn(presets[clean.baseId], key) ? presets[clean.baseId][key] : null;
  if (!parts) return null;
  // Any explanation may change the intended design. Let AI read it in full.
  if (clean.because) return null;
  return validateRecipe({ version: VERSION, baseId: clean.baseId, parts }, clean.baseId);
}
