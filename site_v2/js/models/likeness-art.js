/**
 * 「像什麼」零件的造型。這裡只管零件長什麼樣子，接在哪裡由 likeness.js 決定。
 *
 * 每個零件都回傳一個 Group，約定：
 *   - 接合端在原點 (0, 0, 0)，零件往 +Y 長出去。likeness.js 會把 +Y 對準物件表面朝外的方向，
 *     再把原點稍微插進物件裡，所以原點附近要有實心的部分，不能懸空。
 *   - s 是零件的大小（大約 0.15 到 0.5，物件最長邊是 1）。所有尺寸都要用 s 的比例寫，不能寫死。
 *   - color 是主色，學生指定顏色時會換掉；其他配色寫在這裡。
 *   - 零件自己的 +Z 會對著表面上「往上」的方向（接在頂面、底面的零件則對著物件的前方），+X 是橫向。
 *   - 用 kit.js 的工具組形狀，維持和其他素材一樣的低面數、平面著色風格。
 */
import * as THREE from 'three';
import { mat, G, box, cyl, ball, cone, torus, tube, extrude, put, rod } from './kit.js';

const PI = Math.PI;

/** 保留主色色相，以明度區分邊框與細節。 */
function shade(color, amount) {
  const c = new THREE.Color(color), hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + amount, 0.04, 0.98));
  return '#' + c.getHexString();
}

/** 沿曲線收尖並封住根部；落地零件的頂點限制在地面以內。 */
function tapered(points, radius, color, ground = Infinity) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const steps = 18, sides = 6;
  const geo = new THREE.TubeGeometry(curve, steps, radius, sides, false);
  const pos = geo.attributes.position;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, center = curve.getPointAt(t);
    const scale = Math.pow(1 - t, 0.65);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      pos.setXYZ(k, center.x + (pos.getX(k) - center.x) * scale,
        Math.min(ground, center.y + (pos.getY(k) - center.y) * scale),
        center.z + (pos.getZ(k) - center.z) * scale);
    }
  }
  const indices = Array.from(geo.index.array);
  for (let j = 1; j < sides - 1; j++) indices.push(0, j + 1, j);
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat(color));
}

/** 在 YZ 平面擠出輪廓，厚度沿 X，適合魚鰭與船帆。 */
function profileYZ(points, depth, color) {
  return put(extrude(points, depth, color), 0, 0, 0, 0, -PI / 2);
}


/** 螺旋槳：接在物件頂上，+Y 朝上。s 是槳葉的直徑 */
export function propeller(s, color) {
  const g = G();
  // 實心軸座包住原點，短軸與上下套環撐起槳轂。
  g.add(
    put(cyl(s * 0.09, s * 0.13, s * 0.08, '#596770', 8), 0, s * 0.03, 0),
    put(cyl(s * 0.033, s * 0.033, s * 0.18, '#b6c2c7', 8), 0, s * 0.14, 0),
    put(cyl(s * 0.057, s * 0.065, s * 0.045, '#788a93', 8), 0, s * 0.085, 0),
    put(cyl(s * 0.085, s * 0.10, s * 0.055, '#596770', 8), 0, s * 0.245, 0),
    put(cyl(s * 0.045, s * 0.078, s * 0.035, '#cbd3d3', 8), 0, s * 0.2875, 0),
  );

  // 槳根窄、槳身寬，末端後掠並削角；每片沿長軸傾斜。
  const outline = [
    [0.065, -0.022], [0.18, -0.045], [0.42, -0.055],
    [0.48, -0.025], [0.49, 0.025], [0.46, 0.062],
    [0.23, 0.08], [0.14, 0.035], [0.065, 0.022],
  ].map(([x, y]) => [x * s, y * s]);
  for (let i = 0; i < 4; i++) {
    const blade = G();
    blade.add(
      put(extrude(outline, s * 0.018, color), 0, 0, 0, PI / 2 + 0.15),
      put(box(s * 0.09, s * 0.035, s * 0.055, '#788a93', s * 0.006), s * 0.105, 0, 0),
    );
    g.add(put(blade, 0, s * 0.24, 0, 0, 0.3 + i * PI / 2));
  }
  return g;
}

/** 噴火：火箭、噴射的尾焰。+Y 是火焰噴出去的方向（離開物件），原點是噴口。s 是噴口的直徑 */
export function flame(s, color) {
  const g = G();
  const outerColor = color ?? '#f39c4a';
  // 實心噴口嵌入素材，深色內口與金屬唇環分開高度。
  g.add(
    put(cyl(s * 0.44, s * 0.36, s * 0.18, '#788a93', 10), 0, s * 0.06, 0),
    put(cyl(s * 0.37, s * 0.37, s * 0.04, '#414d56', 10), 0, s * 0.15, 0),
    put(torus(s * 0.445, s * 0.055, '#bdc8cc', 4, 10), 0, s * 0.155, 0, PI / 2),
  );

  // 兩道厚實火舌交錯，凹口、鼓起與偏斜尖端形成不規則輪廓。
  const outer = [
    [-0.27, 0.14], [-0.41, 0.36], [-0.43, 0.59], [-0.29, 0.83],
    [-0.34, 1.16], [-0.12, 0.99], [-0.08, 1.32], [0.10, 1.65],
    [0.18, 1.29], [0.13, 1.06], [0.34, 1.23], [0.29, 0.88],
    [0.43, 0.65], [0.39, 0.40], [0.27, 0.14],
  ];
  const inner = [
    [-0.18, 0.18], [-0.28, 0.41], [-0.24, 0.65], [-0.14, 0.81],
    [-0.17, 0.98], [-0.03, 0.87], [0.07, 1.33], [0.13, 1.03],
    [0.10, 0.78], [0.23, 0.91], [0.20, 0.62], [0.27, 0.43], [0.18, 0.18],
  ];
  const core = [
    [-0.10, 0.21], [-0.16, 0.39], [-0.10, 0.58], [-0.06, 0.77],
    [0.01, 0.66], [0.06, 0.94], [0.12, 0.65], [0.09, 0.51],
    [0.16, 0.40], [0.10, 0.21],
  ];
  for (let i = 0; i < 2; i++) {
    const tongue = G();
    // 亮色層稍厚，兩面都露出焰心，避免被外焰遮住或共面閃爍。
    [[outer, 0.28, outerColor], [inner, 0.31, '#ffd363'], [core, 0.34, '#fff1b5']]
      .forEach(([outline, depth, tint]) => {
        tongue.add(extrude(outline.map(([x, y]) => [x * s, y * s]), s * depth, tint));
      });
    g.add(put(tongue, 0, 0, 0, 0, 0.25 + i * PI / 2));
  }

  // 少量拉長的低面數火星，沿噴射方向散開。
  [[-0.27, 1.43, 0.13, 0.045], [0.24, 1.60, -0.13, 0.035], [-0.08, 1.76, -0.10, 0.025]]
    .forEach(([x, y, z, r], i) => {
      g.add(put(ball(s * r, i === 1 ? '#ffd363' : outerColor, 0),
        s * x, s * y, s * z, 0.12, 0, -0.18, 0.75, 1.6, 0.75));
    });
  return g;
}

/** 輪子：接在物件側面，+Y 是輪軸朝外的方向，原點在輪子內側的面。r 是輪子半徑 */
export function wheel(r, color) {
  const g = G();
  // 胎面維持半徑 r；外側依序露出胎壁、輪圈與軸蓋。
  g.add(
    put(cyl(r, r, r * 0.34, color, 16), 0, r * 0.17, 0),
    put(cyl(r * 0.84, r, r * 0.14, shade(color, 0.045), 16), 0, r * 0.41, 0),
    put(cyl(r * 0.58, r * 0.62, r * 0.06, '#c9d1d6', 12), 0, r * 0.49, 0),
    put(cyl(r * 0.42, r * 0.42, r * 0.025, '#657780', 12), 0, r * 0.53, 0),
    put(cyl(r * 0.22, r * 0.27, r * 0.07, '#dce2e3', 8), 0, r * 0.56, 0),
  );
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2;
    g.add(put(box(r * 0.18, r * 0.035, r * 0.13, '#b7c3c8'),
      Math.cos(a) * r * 0.34, r * 0.55, Math.sin(a) * r * 0.34, 0, -a, 0));
  }
  return g;
}

/** 車燈：貼在物件正面，+Y 朝前，+Z 朝上。s 是燈的高度 */
export function headlight(s, color) {
  const g = G();
  // 深色燈座包住燈面，凸出的亮邊表現玻璃折面。
  g.add(
    put(box(s * 1.3, s * 0.26, s, '#596770', s * 0.08), 0, s * 0.1, 0),
    put(box(s * 1.11, s * 0.15, s * 0.81, color, s * 0.045), 0, s * 0.245, 0),
    put(box(s * 0.78, s * 0.025, s * 0.09, shade(color, 0.15)), 0, s * 0.325, s * 0.23),
  );
  return g;
}

/** 窗戶：貼在物件側面的一片玻璃，+Y 朝外，寬 w 沿 X、高 h 沿 Z */
export function windowPane(w, h, color) {
  const g = G(), d = Math.min(w, h) * 0.065;
  const frame = shade(color, -0.25);
  // 底板露出四周窗框；窗格和斜反光各自錯開深度。
  g.add(
    put(box(w, d, h, frame, d * 0.2), 0, d * 0.35, 0),
    put(box(w * 0.84, d * 0.45, h * 0.84, color, d * 0.1), 0, d * 0.9, 0),
    put(box(w * 0.055, d * 0.35, h * 0.88, frame, 0), 0, d * 1.16, 0),
  );
  const glint = [[-0.34, -0.2], [-0.27, -0.2], [-0.09, 0.32], [-0.16, 0.32]];
  g.add(put(extrude(glint.map(([x, z]) => [x * w, z * h]), d * 0.08,
    shade(color, 0.22)), 0, d * 1.17, 0, PI / 2));
  return g;
}

/** 眼睛（一顆）：貼在臉上，+Y 是視線方向。e 是眼球半徑 */
export function eye(e, color) {
  const g = G();
  g.add(
    put(ball(e, color, 1), 0, e * 0.55, 0, 0, 0, 0, 1, 0.7, 1),
    put(ball(e * 0.55, '#26292d', 1), 0, e * 0.95, 0, 0, 0, 0, 1, 0.6, 1),
    // 高光嵌進瞳孔表面，保持不透明。
    put(ball(e * 0.13, '#fffdf4', 0), -e * 0.16, e * 1.23, e * 0.18, 0, 0, 0, 1, 0.45, 1),
  );
  return g;
}

/** 嘴巴：微笑的弧線，躺在臉的表面上（XZ 平面），+Z 朝上，所以嘴角往 +Z 翹。r 是弧的半徑 */
export function mouth(r, color) {
  const g = G();
  g.add(put(torus(r, r * 0.22, color, 6, 12, PI), 0, r * 0.12, r * 0.4, -PI / 2, 0, 0));
  return g;
}

/** 圓耳朵（一隻）：接在頭頂，+Y 朝上，+Z 是臉的方向（內耳朝 +Z）。e 是耳朵半徑 */
export function roundEar(e, color, inner) {
  const g = G();
  // 內耳前移，避免被外耳的凸面遮住。
  g.add(
    put(ball(e, color, 1), 0, e * 0.7, 0, 0, 0, 0, 1, 1, 0.45),
    put(ball(e * 0.62, inner, 1), 0, e * 0.77, e * 0.35, 0, 0, 0, 1, 1, 0.22),
  );
  return g;
}

/** 尖耳朵（一隻）：接在頭頂，+Y 朝上，+Z 是臉的方向（內耳朝 +Z）。e 是耳朵底部的寬度 */
export function pointyEar(e, color, inner) {
  const g = G();
  // 厚三角耳殼與朝前的內耳，保留原有高度與底寬。
  g.add(
    extrude([[-0.5, -0.1], [0.5, -0.1], [0.36, 0.45], [0, 1.6], [-0.36, 0.45]]
      .map(([x, y]) => [x * e, y * e]), e * 0.34, color),
    put(extrude([[-0.31, 0.12], [0.31, 0.12], [0, 1.26]]
      .map(([x, y]) => [x * e, y * e]), e * 0.025, inner), 0, 0, e * 0.18),
  );
  return g;
}

/** 角（一支）：接在頭頂，+Y 朝上。e 是角的大小，高度大約 1.8e */
export function horn(e, color) {
  const g = G();
  // 根部厚、角尖向後彎，與直立的刺區別。
  g.add(tapered([[0, -e * 0.1, 0], [0, e * 0.6, -e * 0.04],
    [0, e * 1.24, -e * 0.19], [0, e * 1.7, -e * 0.42]], e * 0.4, color));
  return g;
}

/** 觸角（一支）：接在頭頂，+Y 朝上，尖端稍微往 +Z（臉的方向）彎。len 是長度 */
export function antenna(len, color) {
  const g = G();
  const end = [0, len, len * 0.2];
  // 平緩前彎，末端保留醒目的觸角圓球。
  g.add(tube([[0, -len * 0.04, 0], [0, len * 0.4, -len * 0.03],
    [0, len * 0.78, len * 0.05], end], len * 0.045, color),
    put(ball(len * 0.12, '#f4c542', 1), ...end));
  return g;
}

/** 腳（一隻）：接在物件底面，+Y 朝下指向地面，腳掌在 y = l 的地方、腳尖朝 +Z。l 是長度，r 是粗細 */
export function leg(l, r, color, footColor) {
  const g = G(), shoeH = Math.min(r * 1.15, l * 0.3);
  // 小腿收向腳踝；鞋底的最下緣精確落在 y = l。
  g.add(
    put(cyl(r * 0.78, r, l - shoeH * 0.55, color, 8), 0, (l - shoeH * 0.55) / 2, 0),
    put(cyl(r * 0.88, r * 0.88, shoeH * 0.35, shade(color, 0.08), 8), 0, l - shoeH, 0),
    put(box(r * 2.2, shoeH * 0.85, r * 3, footColor, shoeH * 0.24), 0, l - shoeH * 0.6, r * 0.5),
    put(box(r * 2.24, shoeH * 0.2, r * 3.04, shade(footColor, 0.14), shoeH * 0.05),
      0, l - shoeH * 0.1, r * 0.5),
  );
  return g;
}

/** 手（一隻）：接在物件側面，+Y 朝外，+Z 朝上；手臂往外、往下垂。len 是長度，r 是粗細 */
export function arm(len, r, color) {
  const g = G();
  const elbow = [0, len * 0.42, -len * 0.16];
  const wrist = [0, len * 0.7, -len * 0.48];
  // 上臂、肘與前臂相接；扁手掌和拇指形成簡單手套輪廓。
  g.add(
    rod([0, -r, 0], elbow, r * 1.12, color, r * 0.9),
    put(ball(r, color, 0), ...elbow),
    rod(elbow, wrist, r * 0.94, color, r * 0.7),
    put(ball(r * 1.6, color, 1), 0, len * 0.78, -len * 0.56, -0.45, 0, 0, 0.6, 1.2, 0.9),
    put(ball(r * 0.78, color, 0), 0, len * 0.83, -len * 0.43, -0.45, 0, 0, 0.75, 1.3, 1),
  );
  return g;
}

/** 尾巴：接在物件後面，+Y 朝後，+Z 朝上；往後伸再往上翹。len 是長度 */
export function tail(len, color) {
  const g = G();
  // 根粗尾尖，保留往後伸再上翹的路徑。
  g.add(tapered([[0, -len * 0.04, 0], [0, len * 0.45, len * 0.2],
    [0, len * 0.6, len * 0.7], [0, len * 0.4, len]], len * 0.095, color));
  return g;
}

/** 翅膀（一片）：接在物件側面，+Y 朝外，+Z 朝上；翅根在原點，往外、往上張開。s 是翅膀長度 */
export function wing(s, color, shadow) {
  const g = G(), tilt = G();
  // 實心翅根與扇形翼面；羽片關於 X = 0 對稱，兩側共用也成立。
  tilt.add(extrude([[-0.12, -0.06], [0.12, -0.06], [0.35, 0.33],
    [0.3, 0.58], [0, 0.73], [-0.3, 0.58], [-0.35, 0.33]]
    .map(([x, y]) => [x * s, y * s]), s * 0.085, shadow));
  // 長飛羽與短覆羽分兩排，羽端削圓並逐片錯開。
  for (const row of [0, 1]) {
    const count = row ? 5 : 7;
    for (let i = 0; i < count; i++) {
      const q = (i - (count - 1) / 2) / ((count - 1) / 2);
      const len = (row ? 0.42 : 0.68) - Math.abs(q) * 0.12;
      const width = row ? 0.105 : 0.115;
      const feather = extrude([[-width * 0.55, 0], [width * 0.55, 0],
        [width, len * 0.6], [width * 0.65, len * 0.9], [0, len],
        [-width * 0.65, len * 0.9], [-width, len * 0.6]]
        .map(([x, y]) => [x * s, y * s]), s * (row ? 0.038 : 0.045), row ? color : shadow);
      tilt.add(put(feather, q * s * (row ? 0.14 : 0.2), s * (row ? 0.12 : 0.32),
        s * (row ? 0.07 : 0), 0, 0, -q * 0.42));
    }
  }
  tilt.rotation.x = 0.7;
  g.add(tilt);
  return g;
}

/** 魚尾：接在物件後面，+Y 朝後，+Z 朝上；上下兩片張開。s 是魚尾的高度 */
export function tailFin(s, color) {
  const g = G();
  // 上下兩葉共用厚尾柄，後緣內凹形成清楚的 V 形缺口。
  g.add(profileYZ([[-0.12, -0.06], [0.12, -0.06], [0.2, 0.26],
    [0.55, 0.86], [0.24, 0.73], [0, 0.48], [-0.24, 0.73],
    [-0.55, 0.86], [-0.2, 0.26]].map(([z, y]) => [z * s, y * s]), s * 0.08, color));
  // 兩面都有放射鰭條，細線嵌入鰭面。
  for (const face of [-1, 1]) for (const side of [-1, 1]) {
    for (const [z, y] of [[0.46, 0.78], [0.29, 0.68]]) {
      g.add(rod([face * s * 0.043, s * 0.13, side * s * 0.05],
        [face * s * 0.043, s * y, side * s * z], s * 0.012, shade(color, 0.13), s * 0.005));
    }
  }
  return g;
}

/** 背鰭：接在物件頂上，+Y 朝上，+Z 是頭的方向；鰭往後斜。s 和魚尾同一個大小 */
export function dorsalFin(s, color) {
  const g = G();
  // 寬根、後掠尖端與凹入的後緣，形成鯊魚背鰭剪影。
  g.add(profileYZ([[-0.36, -0.05], [0.32, -0.05], [0.25, 0.14],
    [0.1, 0.4], [-0.22, 0.7], [-0.17, 0.42], [-0.2, 0.2]]
    .map(([z, y]) => [z * s, y * s]), s * 0.07, color));
  for (const face of [-1, 1]) {
    g.add(rod([face * s * 0.038, s * 0.03, s * 0.19],
      [face * s * 0.038, s * 0.54, -s * 0.16], s * 0.012, shade(color, 0.12), s * 0.004));
  }
  return g;
}

/** 船帆：接在物件頂上，+Y 朝上，+Z 是船頭的方向；一根桅杆和一面帆。h 是桅杆高度 */
export function sail(h, color) {
  const g = G(), wood = '#8a6a4a';
  g.add(put(cyl(h * 0.018, h * 0.025, h, wood, 8), 0, h / 2, 0));
  // 三塊厚三角面在中間鼓起，形成有稜線的帆面。
  const panels = [
    [[0.025, 0.16], [0.54, 0.16], [0.2, 0.45]],
    [[0.025, 0.16], [0.2, 0.45], [0.025, 0.9]],
    [[0.2, 0.45], [0.54, 0.16], [0.025, 0.9]],
  ];
  for (const [i, points] of panels.entries()) {
    const mesh = profileYZ(points.map(([z, y]) => [z * h, y * h]), h * 0.012,
      i === 1 ? shade(color, 0.06) : color);
    // 共用鼓起點，使帆面折線連續且兩面都有厚度。
    const pos = mesh.geometry.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      if (Math.abs(pos.getX(j) / h - 0.2) < 0.001 && Math.abs(pos.getY(j) / h - 0.45) < 0.001)
        pos.setZ(j, pos.getZ(j) - h * 0.07);
    }
    mesh.geometry.computeVertexNormals();
    g.add(mesh);
  }
  g.add(rod([0, h * 0.15, -h * 0.04], [0, h * 0.15, h * 0.57], h * 0.018, wood));
  // 桅頂小旗保留在高度 h 之內。
  g.add(profileYZ([[0, 0.98], [-0.19, 0.94], [0, 0.85]]
    .map(([z, y]) => [z * h, y * h]), h * 0.018, '#cf654b'));
  return g;
}

/** 葉子：接在物件頂上的一小株芽，+Y 朝上。s 是大小 */
export function leaves(s, color) {
  const g = G();
  g.add(put(cyl(s * 0.045, s * 0.065, s * 0.6, '#7a5a3a', 6), 0, s * 0.27, 0));
  // 尖葉輪廓、中央葉脈與斜向側脈，取代橢圓球。
  for (const side of [-1, 1]) {
    const leaf = G();
    leaf.add(extrude([[-0.04, 0], [0.18, 0.18], [0.23, 0.43], [0, 0.78],
      [-0.23, 0.43], [-0.18, 0.18]].map(([x, y]) => [x * s, y * s]), s * 0.05, color));
    leaf.add(rod([0, 0, s * 0.03], [0, s * 0.7, s * 0.03], s * 0.016, shade(color, 0.17), s * 0.005));
    for (const dir of [-1, 1]) leaf.add(rod([0, s * 0.24, s * 0.029],
      [dir * s * 0.16, s * 0.43, s * 0.029], s * 0.009, shade(color, 0.13), s * 0.004));
    g.add(put(leaf, 0, s * 0.35, 0, 0, 0, -side * 0.95));
  }
  return g;
}

/** 煙囪：接在屋頂或物件頂上，+Y 朝上；上面冒三朵煙。原點會插進屋頂 0.3s，所以底部要夠長。s 是大小 */
export function chimney(s, color) {
  const g = G();
  // 實心煙道、加厚帽沿與內縮深色開口。
  g.add(
    put(box(s * 0.6, s * 1.4, s * 0.6, color), 0, s * 0.5, 0),
    put(box(s * 0.77, s * 0.18, s * 0.77, shade(color, 0.1)), 0, s * 1.15, 0),
    put(box(s * 0.46, s * 0.02, s * 0.46, shade(color, -0.3), 0), 0, s * 1.245, 0),
  );
  // 每團煙由大小不同的雲瓣相疊，沿後方緩緩飄開。
  for (let i = 0; i < 3; i++) {
    const r = s * (0.22 + i * 0.07), y = s * (1.48 + i * 0.38), z = -i * s * 0.16;
    g.add(put(ball(r, '#e7e9ec', 1), -s * i * 0.04, y, z, 0, 0, 0, 1.15, 0.9, 1),
      put(ball(r * 0.65, '#f2f2ee', 0), r * 0.64, y + r * 0.26, z + r * 0.15));
  }
  return g;
}

/**
 * 屋頂：蓋在方盒形物件上的斜屋頂。和其他零件不同：底面在 y = 0、置中，屋脊沿著 Z 軸。
 * halfW 是屋簷到中線的寬度（沿 X），h 是屋頂高度，length 是屋脊長度（沿 Z）。
 * 煙囪會接在屋頂的斜面上，所以斜面要是實心的。
 */
export function roof(halfW, h, length, color) {
  const g = G(), edge = Math.min(h * 0.12, halfW * 0.06);
  // 實心屋頂保留完整斜面；屋簷厚度向上增加，底面仍在 y = 0。
  g.add(extrude([[-halfW, 0], [halfW, 0], [halfW, edge], [0, h], [-halfW, edge]], length, color));
  for (const side of [-1, 1]) {
    g.add(put(box(edge, edge, length, shade(color, -0.12), 0),
      side * (halfW - edge / 2), edge / 2, 0));
    // 三道薄瓦稜沿屋脊方向延伸，節制面數。
    for (const t of [0.25, 0.5, 0.75]) {
      g.add(put(box(edge * 0.65, edge * 0.4, length * 0.99, shade(color, 0.045), 0),
        side * halfW * t, h * (1 - t) + edge * t, 0, 0, 0,
        -side * Math.atan2(h - edge, halfW)));
    }
  }
  g.add(put(extrude([[-edge, -edge * 0.4], [edge, -edge * 0.4], [0, edge * 0.35]],
    length, shade(color, 0.1)), 0, h, 0));
  return g;
}

/** 刺（一根）：接在物件頂上排成一排，+Y 朝上。s 是大小 */
export function spike(s, color) {
  const g = G();
  g.add(put(cone(s * 0.45, s * 1.2, color, 5), 0, s * 0.5, 0));
  return g;
}

/** 花瓣（一片）：八片圍成一圈放在物件後面，+Y 是從花心往外的方向，+Z 朝前。s 是花瓣長度的一半 */
export function petal(s, color) {
  const g = G();
  // 窄根接花心，寬圓瓣端保留原有長度；淺色內層表現摺痕。
  const outline = [[-0.12, -0.06], [0.12, -0.06], [0.46, 0.64], [0.58, 1.2],
    [0.4, 1.67], [0, 1.88], [-0.4, 1.67], [-0.58, 1.2], [-0.46, 0.64]];
  g.add(extrude(outline.map(([x, y]) => [x * s, y * s]), s * 0.2, color));
  g.add(put(extrude([[-0.04, 0.12], [0.04, 0.12], [0.2, 0.9], [0, 1.5], [-0.2, 0.9]]
    .map(([x, y]) => [x * s, y * s]), s * 0.045, shade(color, 0.09)), 0, 0, s * 0.09));
  return g;
}

/** 觸手（一條）：接在物件底面，+Y 朝下，彎彎地垂到地面（末端在 y = l）。l 是長度，r 是粗細 */
export function tentacle(l, r, color) {
  const g = G();
  // 蛇行觸手逐漸收尖，尖端準確停在地面 y = l。
  g.add(tapered([[0, -r * 0.5, 0], [l * 0.1, l * 0.35, 0],
    [-l * 0.05, l * 0.7, 0], [l * 0.12, l, 0]], r, color, l));
  return g;
}

/**
 * 鳥嘴：貼在臉上、眼睛下方；+Y 朝臉的正前方，+Z 朝上，+X 橫向。
 * 原點在稍微插進臉裡的嘴根。e 是眼球半徑，嘴寬約 1.6e、向前突出約 1.8e。
 */
export function beak(e, color) {
  const g = G();
  // 四面錐壓成有稜線的上下喙；上喙較長，兩片之間留細小開口。
  for (const [length, width, height, sign, tint] of [
    [1.8, 0.8, 0.6, 1, color],
    [1.5, 0.7, 0.38, -1, shade(color, -0.12)],
  ]) {
    const geo = new THREE.ConeGeometry(1, 1, 4);
    geo.rotateY(PI / 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) + 0.5;
      pos.setXYZ(i, pos.getX(i) * Math.SQRT2 * width * e,
        (-0.1 + (length + 0.1) * t) * e,
        sign * (pos.getZ(i) * Math.SQRT2 * height / 2
          + height / 2 * (1 - t) + 0.045) * e);
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, mat(tint)));
  }
  // 嘴根連接上下喙，實心部分包住原點並嵌入臉部。
  g.add(put(ball(e * 0.48, color, 0), 0, -e * 0.04, 0,
    0, 0, 0, 1.35, 0.38, 0.75));
  return g;
}

/**
 * 飛機機翼（一片）：+Y 朝外、沿翼展，+Z 朝上，+X 橫向，翼面躺在 XY 平面。
 * 原點在稍微插進機身的翼根；s 是翼展，翼尖往 sweep（+1 或 -1）指定的 X 方向後掠。
 */
export function planeWing(s, color, sweep) {
  const g = G();
  // 寬翼根收成窄翼尖；直接鏡射輪廓，維持兩側相同的厚度與後掠量。
  const outline = [[-0.225, -0.04], [0.225, -0.04], [0.43, 1], [0.21, 1]];
  g.add(extrude(outline.map(([x, y]) => [x * sweep * s, y * s]), s * 0.05, color));
  // 翼尖色塊嵌入上表面，頂面高於主翼，避免共面閃爍。
  g.add(put(extrude([[0.18, 0.82], [0.385, 0.82], [0.412, 0.97], [0.222, 0.97]]
    .map(([x, y]) => [x * sweep * s, y * s]), s * 0.012, shade(color, -0.15)),
    0, 0, s * 0.026));
  // 加厚翼根包住原點，形成接合機身的短套座。
  g.add(put(box(s * 0.43, s * 0.14, s * 0.075, shade(color, 0.07), s * 0.008),
    0, s * 0.015, 0));
  return g;
}

/**
 * 飛機尾翼：接在機身頂部靠後處；+Y 朝上，+Z 朝機頭，+X 橫向。
 * 原點在稍微插進機身的尾翼根部。s 與機翼相同；垂直翼高約 0.45s，往 -Z 後掠。
 * 根部附近另有左右水平尾翼，各沿 ±X 伸出約 0.3s。
 */
export function planeTail(s, color) {
  const g = G();
  // 垂直翼的根部跨過原點，較窄的頂端向機尾後掠。
  g.add(profileYZ([[-0.2, -0.035], [0.2, -0.035], [-0.07, 0.45], [-0.26, 0.45]]
    .map(([z, y]) => [z * s, y * s]), s * 0.045, color));
  // 水平尾翼在根部兩側展開；擠出後轉到 XZ 平面，後緣也略向機尾偏移。
  for (const side of [-1, 1]) {
    g.add(put(extrude([[0, -0.16], [0, 0.13], [0.3, 0.015], [0.3, -0.17]]
      .map(([x, z]) => [side * x * s, -z * s]), s * 0.035, shade(color, -0.07)),
      0, s * 0.045, 0, -PI / 2));
  }
  return g;
}

/**
 * 火箭尾翼（一片）：三到四片圍在箭身底部；+Y 朝外，+Z 朝火箭頭，+X 是厚度方向。
 * 原點在稍微插進箭身的翼根。s 是大小，外伸約 s、沿箭身長約 1.3s、厚約 0.12s，向 -Z 後掠。
 */
export function rocketFin(s, color) {
  const g = G();
  // 厚梯形翼根跨過原點，外端向火箭尾部斜切。
  g.add(profileYZ([[0.55, -0.05], [-0.55, -0.05], [-0.75, 1], [-0.25, 1]]
    .map(([z, y]) => [z * s, y * s]), s * 0.12, color));
  // 外緣兩面各嵌一條深色護邊，露出的表面錯開主翼厚度。
  for (const face of [-1, 1]) {
    g.add(put(profileYZ([[-0.713, 0.9], [-0.265, 0.9], [-0.29, 0.98], [-0.73, 0.98]]
      .map(([z, y]) => [z * s, y * s]), s * 0.016, shade(color, -0.16)),
      face * s * 0.06, 0, 0));
  }
  return g;
}

/**
 * 天使光環：+Y 朝上，原點是頭頂表面；環躺在 XZ 水平面，中心懸在 y = 1.1r。
 * r 是環半徑，粗細約 0.14r；這是刻意懸空的零件，以不透明亮色表現光感。
 */
export function halo(r, color) {
  const g = G();
  // 低面數主環以管徑 0.14r 圍成，保持中央鏤空。
  g.add(put(torus(r, r * 0.07, color, 6, 16), 0, r * 1.1, 0, PI / 2));
  // 內側上下亮邊部分嵌進主環，錯開高度與半徑，形成連續的明亮折面。
  for (const side of [-1, 1]) {
    g.add(put(torus(r * 0.965, r * 0.025, shade(color, side > 0 ? 0.22 : 0.1), 4, 16),
      0, r * (1.1 + side * 0.035), 0, PI / 2));
  }
  return g;
}
