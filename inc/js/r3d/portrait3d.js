// r3d 초상: 원정 화면과 같은 3D 모델(buildModel)의 윗몸을 작은 렌더러로 한 번 찍어 둔다 (영웅은 모습 씨앗 · 몬스터는 이름별).
// UI.face(cv, m)를 바꿔 끼운다 — m = 영웅 기록 또는 몬스터(kind 'mon'). 모델이 아직 안 왔으면 false (부르는 쪽이 잠깐 뒤 다시 부른다).
import * as THREE from 'three';
import { buildModel, seedOf } from './actors3d.js';

const PX = 160;
const rnd = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
rnd.setPixelRatio(1); rnd.setSize(PX, PX, false); rnd.setClearColor(0x000000, 0);
rnd.toneMapping = THREE.ACESFilmicToneMapping; rnd.toneMappingExposure = 1.25;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0x8090d0, 0x2a2030, 0.8));
const key = new THREE.DirectionalLight(0xffd8b0, 1.6); key.position.set(-1.2, 2, 2.4); scene.add(key);
const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
const cache = new Map();
const keyOf = m => m.kind === 'mon' ? 'm:' + (m.n || m.t || '') : 'h:' + seedOf(m) + ':' + (m.cls || '');

export function portrait(m) {
  const k = keyOf(m); if (cache.has(k)) return cache.get(k);
  const M = buildModel(m.kind === 'mon' ? m : { kind: 'hero', merc: m }); if (!M) return null;
  const { obj, mix, A, clip, H } = M;
  // 포즈 없이: 무기 안 든 대기(Idle)의 첫 자세 · 무기는 숨김
  const a = A.Idle || A[clip('idle')]; if (a) { a.play(); mix.update(0); }
  for (const n of ['W_Sword', 'W_Staff']) { const w = obj.getObjectByName(n); if (w) w.visible = false; }
  obj.rotation.y = 0.25; scene.add(obj); obj.updateMatrixWorld(true);
  // 틀: 뼈 위치로 몸 상자 (스킨 메시 상자는 묶기 자세라 어긋난다) — 영웅은 머리 · 어깨, 몬스터는 몸의 윗부분
  const bb = new THREE.Box3(), v = new THREE.Vector3(); obj.traverse(b => { if (b.isBone) bb.expandByPoint(b.getWorldPosition(v)); });
  if (bb.isEmpty()) bb.setFromCenterAndSize(new THREE.Vector3(0, H / 2, 0), new THREE.Vector3(H / 2, H, H / 2));
  const hero = !M.mon, top = bb.max.y + (bb.max.y - bb.min.y) * (hero ? 0.07 : 0.12), w = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), c = bb.getCenter(new THREE.Vector3());
  const view = hero ? top * 0.56 : Math.max(top * 0.7, w * 1.0), cy = top - view * 0.47; // 영웅: 머리 꼭대기(뼈 + 여유)부터 가슴 아래까지
  const dist = view / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  cam.position.set(c.x + dist * 0.12, cy + view * 0.04, c.z + dist); cam.lookAt(c.x, cy, c.z); cam.updateMatrixWorld();
  rnd.render(scene, cam);
  const out = document.createElement('canvas'); out.width = out.height = PX; out.getContext('2d').drawImage(rnd.domElement, 0, 0);
  scene.remove(obj); mix.stopAllAction(); obj.traverse(o => { if (o.isMesh) o.material.dispose?.(); });
  cache.set(k, out); return out;
}
// UI.face 대신: 칸을 채워 그린다 (아래 맞춤)
export function face(cv, m) {
  if (!cv || !m) return false; const p = portrait(m); if (!p) return false;
  // 작은 칸(도트 얼굴용 낮은 해상도 · pixelated)은 보이는 크기 × 화면 배율로 키운다 — 보이는 크기는 그대로
  if (!cv.dataset.r3 && cv.clientWidth) { const d = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.imageRendering = 'auto'; cv.dataset.r3 = '1'; }
  const x = cv.getContext('2d'), s = Math.min(Math.max(cv.width, cv.height), cv.height * 1.1); // 넓은 칸은 높이에 맞춰 가운데 x.imageSmoothingEnabled = true; x.clearRect(0, 0, cv.width, cv.height);
  x.drawImage(p, (cv.width - s) / 2, cv.height - s, s, s); return true;
}
