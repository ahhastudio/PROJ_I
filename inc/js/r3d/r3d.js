// r3d: 원정 화면을 three.js 툰으로 (?r3d=1). 규칙 · DOM UI는 그대로 두고 게임 상태(rt())를 읽어 그린다.
// 기본으로 켜진다 (?r3d=0이면 옛 쿼터뷰). main.js frame()이 R3D.ready이면 쿼터뷰 그리기 대신 R3D.draw(r, dt)를 부른다(탑뷰 TOP과 같은 자리).
// #c는 투명하게 남겨 입력(탭 · 배치 끌기 · 겨누기)을 그대로 받고, 3D 캔버스는 그 아래. UI.toStage · place · tileAt는 3D 투영으로 바꿔 끼운다.
import * as THREE from 'three';
import { GLTFLoader } from '../../pix3d/lib/loaders/GLTFLoader.js';
import { EffectComposer } from '../../pix3d/lib/postprocessing/EffectComposer.js';
import { RenderPass } from '../../pix3d/lib/postprocessing/RenderPass.js';
import { ShaderPass } from '../../pix3d/lib/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../../pix3d/lib/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../pix3d/lib/postprocessing/OutputPass.js';
import { makeLevel } from './level.js';
import { makeActors, preload } from './actors3d.js';
import { makeFx } from './fx3d.js';
import { makeProps } from './props3d.js';
import { face } from './portrait3d.js';

const Q = new URLSearchParams(location.search), num0 = (k, d) => Q.has(k) ? +Q.get(k) : d;
const INK = num0('ink', 1), CR = num0('cr', 0.5), BLOOM = num0('bloom', 0.55);
const R3D = window.R3D = { on: true, ready: false };

// ── 화면: 3D 캔버스를 #c 아래에, #c는 투명 (입력은 #c가 받는다)
const stage = document.getElementById('stage'), c0 = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
const cv = renderer.domElement; cv.id = 'c3'; cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:0;';
c0.before(cv); c0.style.opacity = '0'; c0.style.position = 'relative'; c0.style.zIndex = '1';
const ui = document.createElement('canvas'); ui.id = 'c3ui'; ui.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:1;'; c0.after(ui);
const ux = ui.getContext('2d');

const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0912);
scene.add(new THREE.HemisphereLight(0x7080c8, 0x1c1628, 0.6));
const sun = new THREE.DirectionalLight(0xa0b0ff, 0.4); sun.position.set(5, 14, 9); scene.add(sun, sun.target);
// 횃불 빛: 미리 만든 PointLight를 카메라 가까운 횃불에 옮겨 단다 (빛 개수가 바뀌면 셰이더를 다시 짓는다)
const TL = Array.from({ length: 6 }, () => { const L = new THREE.PointLight(0xff9a40, 0, 6, 2); scene.add(L); return L; });
// 들고 다니는 등불: 파티 가운데 위
const lamp = new THREE.PointLight(0xffc890, 14, 11, 1.4); scene.add(lamp);

// ── 카메라: 직교 · 비스듬한 위 (pix3d와 같은 방향 — 남동쪽 위에서)
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
const camDir = new THREE.Vector3(1, 1.15, 1.25).normalize(), CAM_D = 50;
const look = new THREE.Vector3(); let camReady = false;

// ── 합성: 장면 → 외곽선 → 블룸 → 출력
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, cam));
let rtN = null; const normMat = new THREE.MeshNormalMaterial();
const inkPass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tN: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, far: { value: cam.far - cam.near }, cr: { value: CR } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse, tN, tD; uniform vec2 px; uniform float far, cr; varying vec2 vUv;
    float D(vec2 u){ return texture2D(tD, u).r * far; } vec3 N(vec2 u){ return texture2D(tN, u).rgb * 2. - 1.; }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv); float d = D(vUv); vec3 n = N(vUv); float sil = 0., cre = 0.;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * .7854; vec2 o = vec2(cos(a), sin(a)) * px; float dd = D(vUv + o) - d;
        sil = max(sil, smoothstep(.12, .3, dd));
        if (abs(dd) < .12) cre = max(cre, smoothstep(.55, .8, 1. - dot(n, N(vUv + o))));
      }
      if (d > far * .999) sil = cre = 0.;
      vec3 ink = c.rgb * vec3(.16, .12, .22) + vec3(.002, .001, .006);
      c.rgb = mix(c.rgb, ink, max(sil, cre * cr));
      gl_FragColor = c;
    }` });
if (INK > 0) composer.addPass(inkPass);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM, 0.4, 0.9));
composer.addPass(new OutputPass());

let CW = 1, CH = 1, DPR = 1, SW = 1, SH = 1;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; DPR = devicePixelRatio || 1;
  if (w === SW && h === SH && rtN) return; SW = w; SH = h; CW = Math.round(w * DPR); CH = Math.round(h * DPR);
  renderer.setPixelRatio(DPR); renderer.setSize(w, h); composer.setPixelRatio(DPR); composer.setSize(w, h);
  ui.width = CW; ui.height = CH; ui.style.width = w + 'px'; ui.style.height = h + 'px';
  rtN?.dispose(); rtN = new THREE.WebGLRenderTarget(CW, CH, { depthTexture: new THREE.DepthTexture(CW, CH) });
  const U = inkPass.uniforms, p = Math.max(1, Math.round(DPR * 1.3)); U.tN.value = rtN.texture; U.tD.value = rtN.depthTexture; U.px.value.set(p / CW, p / CH);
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
  level.build(r); frameCam(r, dt); lights(r, t); actors.update(r, dt); props.sync(r, t);
  try { if (typeof runVis === 'function') runVis(r); } catch (err) { /* 2D 연출 대기열 비우기 */ }
  { const [jx, jy] = JU.step(dt); const tr = Math.abs(jx) + Math.abs(jy) > .3 ? `translate(${(jx / 3).toFixed(1)}px,${(jy / 3).toFixed(1)}px)` : ''; cv.style.transform = tr; }
  fx.queue(r); fx.tick(dt);
  ux.setTransform(1, 0, 0, 1, 0, 0); ux.clearRect(0, 0, CW, CH); fx.overlay(r, CW, CH, DPR, actors);
  if (INK > 0) { scene.overrideMaterial = normMat; const bg = scene.background; scene.background = null; renderer.setClearColor(0x8080ff, 1);
    renderer.setRenderTarget(rtN); renderer.render(scene, cam); renderer.setRenderTarget(null); scene.overrideMaterial = null; scene.background = bg; }
  composer.render(dt);
  document.body.dataset.floor = 'ready';
};
R3D.ready = true;
window.__r3d = { scene, cam, level, look, actors, fx };
