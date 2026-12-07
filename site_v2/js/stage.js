import * as THREE from 'three';

const HEMI = 2.4;
const DIR = 1.6;

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ffffff');

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xdcdcdc, HEMI);
  const dir = new THREE.DirectionalLight(0xffffff, DIR);
  dir.position.set(-4, 8, 6);
  scene.add(hemi, dir);

  // 從物件的位置看出去時用的透視鏡頭
  const eye = new THREE.PerspectiveCamera(58, 1, 0.02, 400);

  const s = {
    renderer, scene, camera, eye, hemi, dir, canvas,
    view: camera, // 目前拿來畫的鏡頭
    viewH: 10, viewW: 10, W: 1, H: 1,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    raycaster: new THREE.Raycaster(),
    active: null,
  };

  s.resize = () => {
    s.W = window.innerWidth;
    s.H = window.innerHeight;
    renderer.setSize(s.W, s.H, false);
    s.viewW = (s.viewH * s.W) / s.H;
    camera.left = -s.viewW / 2;
    camera.right = s.viewW / 2;
    camera.top = s.viewH / 2;
    camera.bottom = -s.viewH / 2;
    camera.updateProjectionMatrix();
    eye.aspect = s.W / s.H;
    eye.updateProjectionMatrix();
    if (s.active && s.active.resize) s.active.resize();
  };

  /** 正面鏡頭：素材庫與觀察 */
  s.flat = () => {
    camera.position.set(0, 0, 100);
    camera.rotation.set(0, 0, 0);
    camera.updateMatrixWorld();
  };

  /** 略俯視鏡頭：場景 */
  s.pitched = () => {
    const p = 0.42;
    camera.position.set(0, 1.9 + Math.sin(p) * 100, Math.cos(p) * 100);
    camera.lookAt(0, 1.9, 0);
    camera.updateMatrixWorld();
  };

  s.light = (v = 1) => {
    hemi.intensity = HEMI * (0.35 + 0.65 * v);
    dir.intensity = DIR * v;
  };

  s.resetLook = () => {
    scene.background.set('#ffffff');
    s.light(1);
    dir.position.set(-4, 8, 6);
  };

  s.ndc = (ev) => new THREE.Vector2((ev.clientX / s.W) * 2 - 1, -(ev.clientY / s.H) * 2 + 1);

  const _v = new THREE.Vector3();
  s.toScreen = (x, y, z) => {
    _v.set(x, y, z).project(camera);
    return { x: (_v.x * 0.5 + 0.5) * s.W, y: (-_v.y * 0.5 + 0.5) * s.H };
  };

  s.render = (cam = s.view) => renderer.render(scene, cam);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (s.active) {
      s.active.update(dt, now / 1000);
      renderer.render(scene, s.view);
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', s.resize);
  s.resize();
  s.flat();
  requestAnimationFrame(frame);
  return s;
}
