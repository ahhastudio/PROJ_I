// r3d: 원정 화면을 three.js 툰으로 (?r3d=1). 규칙 · DOM UI는 그대로 두고 게임 상태(rt())를 읽어 그린다.
// 기본으로 켜진다 (?r3d=0이면 옛 쿼터뷰). main.js frame()이 R3D.ready이면 쿼터뷰 그리기 대신 R3D.draw(r, dt)를 부른다(탑뷰 TOP과 같은 자리).
// #c는 투명하게 남겨 입력(탭 · 배치 끌기 · 겨누기)을 그대로 받고, 3D 캔버스는 그 아래. UI.toStage · place · tileAt는 3D 투영으로 바꿔 끼운다.
import * as THREE from 'three';
import { GLTFLoader } from '../../pix3d/lib/loaders/GLTFLoader.js';
import { makeLevel } from './level.js';
import { makePost } from './post.js';
import { makeActors, preload } from './actors3d.js';
import { makeFx } from './fx3d.js';
import { makeProps } from './props3d.js';
import { face } from './portrait3d.js';
import { hall } from './hall3d.js';
import { gachaStage } from './gacha3d.js';

const Q = new URLSearchParams(location.search), num0 = (k, d) => Q.has(k) ? +Q.get(k) : d;
const INK = num0('ink', 1), CR = num0('cr', 0.5), BLOOM = num0('bloom', 0.55);
const R3D = window.R3D = { on: true, ready: false };

// ── 화면: 3D 캔버스를 #c 아래에, #c는 투명 (입력은 #c가 받는다)
const stage = document.getElementById('stage'), c0 = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;
const cv = renderer.domElement; cv.id = 'c3'; cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:0;';
c0.before(cv); c0.style.opacity = '0'; c0.style.position = 'relative'; c0.style.zIndex = '1';
const ui = document.createElement('canvas'); ui.id = 'c3ui'; ui.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:1;'; c0.after(ui);
const ux = ui.getContext('2d');

const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0912);
// 바탕 밝기: 횃불 · 등불과 따로 판 전체가 읽히게 (몬스터가 어둠에 묻히던 것) — ?amb= 배수
const AMB = num0('amb', 1);
scene.add(new THREE.HemisphereLight(0x98a0d0, 0x3a3048, 1.25 * AMB));
const sun = new THREE.DirectionalLight(0xc0c8ff, 0.75 * AMB); sun.position.set(5, 14, 9); scene.add(sun, sun.target);
// 횃불 빛: 미리 만든 PointLight를 카메라 가까운 횃불에 옮겨 단다 (빛 개수가 바뀌면 셰이더를 다시 짓는다)
const TL = Array.from({ length: 6 }, () => { const L = new THREE.PointLight(0xff9a40, 0, 6, 2); scene.add(L); return L; });
// 들고 다니는 등불: 파티 가운데 위
const lamp = new THREE.PointLight(0xffc890, 14, 11, 1.4); scene.add(lamp);

// ── 카메라: 직교 · 비스듬한 위 (pix3d와 같은 방향 — 남동쪽 위에서)
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
const camDir = new THREE.Vector3(1, 1.15, 1.25).normalize(), CAM_D = 50;
const look = new THREE.Vector3(); let camReady = false;

const post = makePost(renderer, scene, cam, { ink: INK, cr: CR, bloom: BLOOM });

let CW = 1, CH = 1, DPR = 1, SW = 1, SH = 1;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; DPR = devicePixelRatio || 1;
  if (w === SW && h === SH) return; SW = w; SH = h; CW = Math.round(w * DPR); CH = Math.round(h * DPR);
  post.resize(w, h, DPR); cv.style.width = w + 'px'; cv.style.height = h + 'px';
  ui.width = CW; ui.height = CH; ui.style.width = w + 'px'; ui.style.height = h + 'px';
}
function frameCam(r, dt) {
  const zk = (typeof DIVEUI !== 'undefined' && DIVEUI.zk) || 1, VIEW_H = num0('vh', 15) / zk, asp = SW / SH;
  Object.assign(cam, { left: -VIEW_H * asp / 2, right: VIEW_H * asp / 2, top: VIEW_H / 2, bottom: -VIEW_H / 2 }); cam.updateProjectionMatrix();
  // 보는 곳: 원정의 시점 규칙(방에 있으면 방 가운데 · 전투 시작은 싸우는 이들 가운데), 없으면 살아 있는 파티 가운데
  const dc = typeof DIVEUI !== 'undefined' && DIVEUI.on ? DIVEUI.camAt(r) : null;
  let ax = 0, ay = 0, n = 0; if (dc) { ax = dc[0]; ay = dc[1]; n = 1; } else for (const p of r.party) if (!p.dead) { ax += p._dx ?? p.x; ay += p._dy ?? p.y; n++; }
  if (n) { const tx = ax / n, ty = ay / n, k = camReady ? 1 - Math.exp(-dt * 3.2) : 1; look.x += (tx - look.x) * k; look.z += (ty - look.z) * k; camReady = true; }
  cam.position.copy(camDir).multiplyScalar(CAM_D).add(look); cam.lookAt(look); cam.updateMatrixWorld();
}

// ── UI 좌표 바꿔 끼우기 (stage 기준 CSS px). z는 옛 쿼터뷰의 높이(월드 T=2 = 타일 1) → 3D 높이 z/2
const _v = new THREE.Vector3(), _r = new THREE.Raycaster(), _pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _hit = new THREE.Vector3();
const toStage = (tx, ty, z = 0) => { _v.set(tx, z / 2, ty).project(cam); return [(_v.x + 1) / 2 * SW, (1 - _v.y) / 2 * SH]; };
function hookUI() {
  UI.toStage = toStage; UI.face = face; R3D.face = face;
  UI.place = (el, tx, ty, z = 0) => { const [X, Y] = toStage(tx, ty, z); el.style.transform = `translate(${Math.round(X)}px,${Math.round(Y)}px) translate(-50%,-100%)`; };
  UI.tileAt = (clientX, clientY) => { const b = cv.getBoundingClientRect(); _r.setFromCamera(new THREE.Vector2((clientX - b.left) / b.width * 2 - 1, -((clientY - b.top) / b.height) * 2 + 1), cam); return _r.ray.intersectPlane(_pl, _hit) ? [_hit.x, _hit.z] : [look.x, look.z]; };
}

// ── 불러오기
const loader = new GLTFLoader(), load = f => new Promise((ok, no) => loader.load('assets/q3d/' + f, ok, undefined, no));
const [DG] = await Promise.all([load('dungeon.glb'), preload()]);
const level = makeLevel(scene, DG), actors = makeActors(scene), fx = makeFx(scene, cam, ux, () => SH);
actors.onDie = e => fx.onDeath(e);
const props = makeProps(scene, DG);
let lastMap = null;
hookUI();

function lights(r, t) {
  // 가까운 횃불 여섯에 빛 (보는 곳 기준) · 깜빡임
  const ts = level.torches.slice().sort((a, b) => a.distanceToSquared(look) - b.distanceToSquared(look));
  TL.forEach((L, i) => { const p = ts[i]; if (!p || p.distanceTo(look) > 18) { L.intensity = 0; return; } L.position.copy(p); L.intensity = 10 * (1 + 0.05 * Math.sin(t * 8 + i * 2.1)); });
  let ax = 0, ay = 0, n = 0; for (const p of r.party) if (!p.dead) { ax += p._dx ?? p.x; ay += p._dy ?? p.y; n++; }
  if (n) lamp.position.set(ax / n, 2.2, ay / n);
}

R3D.draw = (r, dt) => {
  resize(); const t = performance.now() / 1000;
  if (typeof settle === 'function') settle(r, dt); // 표시 위치(_dx · _dy)를 걸음에 맞춰 (쿼터뷰가 하던 일)
  if (r.map !== lastMap) { lastMap = r.map; actors.clear(); fx.clear(); camReady = false; }
  if (window.DEP_DRAW) DEP_DRAW(); // 배치 칸 (main.js가 쿼터뷰 그리기 전에 하던 일)
  // 한 부분이 터져도 화면은 돈다 (그 부분만 콘솔에)
  for (const [n, f] of [['level', () => level.build(r)], ['cam', () => frameCam(r, dt)], ['light', () => lights(r, t)], ['actors', () => actors.update(r, dt)], ['props', () => props.sync(r, t)]]) try { f(); } catch (err) { if (!R3D['e_' + n]) { R3D['e_' + n] = 1; console.error('r3d', n, err); } }
  try { if (typeof runVis === 'function') runVis(r); } catch (err) { /* 2D 연출 대기열 비우기 */ }
  { const [jx, jy] = JU.step(dt); const tr = Math.abs(jx) + Math.abs(jy) > .3 ? `translate(${(jx / 3).toFixed(1)}px,${(jy / 3).toFixed(1)}px)` : ''; cv.style.transform = tr; }
  try { fx.queue(r); fx.tick(dt); } catch (err) { if (!R3D.e_fx) { R3D.e_fx = 1; console.error('r3d fx', err); } }
  ux.setTransform(1, 0, 0, 1, 0, 0); ux.clearRect(0, 0, CW, CH); fx.overlay(r, CW, CH, DPR, actors);
  post.render(dt);
  document.body.dataset.floor = 'ready';
};
R3D.ready = true;
window.__r3d = { scene, cam, level, look, actors, fx, DG };
R3D.hall = hall; R3D.gachaStage = gachaStage;
