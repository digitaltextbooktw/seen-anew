import * as THREE from 'three';

/* 影子：沿著光線方向把模型壓扁到地面上，畫成一片單色的剪影。
   影子是不透明的同一個顏色，兩塊重疊也不會疊出更深的色塊。 */

/** 預設的光源方向（左前上方），跟 stage.js 的平行光一致 */
export const SUN = new THREE.Vector3(-4, 8, 6).normalize();

/** 沿方向 L（指向光源）把點投影到高度 h 的水平面上 */
export function planarShadow(out, L, h = 0) {
  const ax = L.x / L.y;
  const az = L.z / L.y;
  return out.set(
    1, -ax, 0, ax * h,
    0, 0, 0, h,
    0, -az, 1, az * h,
    0, 0, 0, 1,
  );
}

/** 影子材質：壓扁後的三角形有些會翻面，兩面都要畫 */
export function shadowMaterial(color, extra = {}) {
  return new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...extra });
}

/** 把 group 換成 model 每個零件的影子片，共用同一份幾何 */
export function fillShadow(group, model, mat) {
  group.clear();
  model.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return; // 貼紙不投影
    const m = new THREE.Mesh(o.geometry, mat);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false; // 壓扁後的包圍球算不準，畫面邊緣的影子會被誤裁
    m.userData.src = o;
    group.add(m);
  });
  return group;
}

const _p = new THREE.Matrix4();
const _a = new THREE.Matrix4();
const _inv = new THREE.Matrix4();

/** 把影子壓到 floor 這個座標系的 y = 0 平面上。
    floor 是「地面座標系 → group 父層座標系」的矩陣；group 本身不能有位移或旋轉。
    L 是地面座標系裡指向光源的方向。 */
export function castOnFloor(group, floor, L = SUN) {
  const parent = group.parent;
  parent.updateMatrixWorld(true);
  planarShadow(_p, L, 0);
  _a.multiplyMatrices(floor, _p).multiply(_inv.copy(floor).invert()).multiply(_inv.copy(parent.matrixWorld).invert());
  group.children.forEach((m) => {
    const src = m.userData.src;
    m.visible = src.visible;
    m.matrix.multiplyMatrices(_a, src.matrixWorld);
  });
}
