// r3d: 원정 화면을 three.js 툰으로 (?r3d=1). 규칙 · DOM UI는 그대로 두고 게임 상태(rt())를 읽어 그린다.
// 기본으로 켜진다 (?r3d=0이면 옛 쿼터뷰). main.js frame()이 R3D.ready이면 쿼터뷰 그리기 대신 R3D.draw(r, dt)를 부른다(탑뷰 TOP과 같은 자리).
// #c는 투명하게 남겨 입력(탭 · 배치 끌기 · 겨누기)을 그대로 받고, 3D 캔버스는 그 아래. UI.toStage · place · tileAt는 3D 투영으로 바꿔 끼운다.
import * as THREE from 'three';
import { GLTFLoader } from '../../pix3d/lib/loaders/GLTFLoader.js';
import { makeLevel } from './level.js';
import { makePost, dprCap } from './post.js';
import { makeActors, preload } from './actors3d.js';
import { makeFx } from './fx3d.js';
import { makeProps } from './props3d.js';
import { makeDoors } from './doors3d.js';
import { face } from './portrait3d.js';
import { hall } from './hall3d.js';
import { gachaStage } from './gacha3d.js';
import { makePilot } from './pilot.js';
import { makeHud } from './hud.js';

const Q = new URLSearchParams(location.search), num0 = (k, d) => Q.has(k) ? +Q.get(k) : d;
const INK = num0('ink', 1), CR = num0('cr', 0.5), BLOOM = num0('bloom', 0.55);
const R3D = window.R3D = { on: true, ready: false };

// ── 화면: 3D 캔버스를 #c 아래에, #c는 투명 (입력은 #c가 받는다)
const stage = document.getElementById('stage'), c0 = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); // 합성 버퍼에 그리므로 화면 MSAA는 메모리만 먹는다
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
// ?cam=shoulder: 원근 · 앞장선 영웅 어깨 뒤 (시험). 가까운 면(near)을 멀리 둬서 카메라와 영웅 사이 벽을 잘라 낸다
const SHOULDER = Q.get('cam') === 'shoulder';
const cam = SHOULDER ? new THREE.PerspectiveCamera(num0('fov', 55), 1, num0('near', 0.9), 120) : new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
const camDir = new THREE.Vector3(1, 1.15, 1.25).normalize(), CAM_D = 50;
const look = new THREE.Vector3(); let camReady = false;

const post = makePost(renderer, scene, cam, { ink: INK, cr: CR, bloom: BLOOM, lin: SHOULDER });

let CW = 1, CH = 1, DPR = 1, SW = 1, SH = 1;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; DPR = dprCap();
  if (w === SW && h === SH && Math.round(w * DPR) === CW) return; SW = w; SH = h; CW = Math.round(w * DPR); CH = Math.round(h * DPR);
  post.resize(w, h, DPR); cv.style.width = w + 'px'; cv.style.height = h + 'px';
  ui.width = CW; ui.height = CH; ui.style.width = w + 'px'; ui.style.height = h + 'px';
}
// 숄더뷰: 바라볼 쪽 = 가까이 보이는 적이 있으면 그 가운데, 없으면 파티가 걷는 쪽. 앞장선 영웅 = 그쪽으로 가장 나간 사람
const pilot = SHOULDER ? makePilot() : null, hud = SHOULDER ? makeHud() : null; // 숄더뷰: 직접 조종 · 화면 배치(동료 왼쪽 위 · 주인공 판 아래)
if (hud && pilot) hud.order3 = k => pilot.order3(k);
if (pilot) pilot.toScreen = (x, z) => { const b = cv.getBoundingClientRect(), [sx, sy] = toStage(x, z, 0); return [b.left + sx, b.top + sy]; }; // 스킬 표적을 화면 좌표로 (잠긴 마우스)
const sh = { bd: 0, off: 0, sp: 0, yaw: 0, ax: 0, az: 0, px: NaN, pz: 0, ok: false };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function shoulderCam(r, dt) {
  cam.aspect = SW / SH; cam.updateProjectionMatrix();
  const P = r.party.filter(p => !p.dead); if (!P.length) return;
  const X = p => p._dx ?? p.x, Y = p => p._dy ?? p.y;
  let cx = 0, cz = 0; for (const p of P) { cx += X(p); cz += Y(p); } cx /= P.length; cz /= P.length;
  const seen = e => !r.seen || !!r.seen[Math.round(e.y) * r.map.w + Math.round(e.x)];
  // 따라갈 사람: 직접 조종 영웅(전투 중 G.Battle.lead · 밖에서는 왕관 — 원정 정책 lead), 없으면 앞장선 사람
  const pu = typeof CRAWL !== 'undefined' && CRAWL.policy?.lead?.(), me = (r.bt && G.Battle.lead(r)) || P.find(p => p.merc && p.merc.uid === pu) || null;
  const M = (r.mons || []).filter(m => !m.dead && m.hp > 0 && seen(m) && Math.hypot(X(m) - cx, Y(m) - cz) < 10);
  let want = null;
  // 전투 중 직접 조종: 처음 1초만 적 쪽으로 돌리고, 그 뒤 카메라는 플레이어 몫 (오른쪽 끌기 · Q/E — 조준이 카메라라서)
  if (r.bt && me && pilot) sh.btT = (sh.btT || 0) + dt; else sh.btT = 0;
  const free = sh.btT > 1 || !!pilot?.exploring(); // 탐험 중 직접 걷기도 카메라는 플레이어 몫
  if (free) { /* 플레이어가 돌린다 */ }
  else if (M.length) { let mx = 0, mz = 0; for (const m of M) { mx += X(m); mz += Y(m); } want = Math.atan2(mx / M.length - cx, mz / M.length - cz); }
  else if (me && pilot?.walking) { /* 직접 조종: 걷는 쪽으로 카메라를 돌리지 않는다 (자판이 카메라 기준이라 빙빙 돈다) */ }
  else if (sh.px === sh.px) { const vx = cx - sh.px, vz = cz - sh.pz; if (vx * vx + vz * vz > 1e-6) want = Math.atan2(vx, vz); }
  // 방 사이를 걸어 들어갈 때(CRAWL.between): 늘 정면 — 앞장선 영웅이 걷는 쪽으로 빠르게 맞추고, 마우스로 돌려 둔 몫(sh.off)은 거둔다
  const walkIn = typeof CRAWL !== 'undefined' && CRAWL.between && me;
  if (walkIn) { const vx = X(me) - (sh.mx ?? X(me)), vz = Y(me) - (sh.mz ?? Y(me)); if (vx * vx + vz * vz > 1e-5) want = Math.atan2(vx, vz); sh.off = wrap(sh.off) * Math.exp(-dt * 8); }
  if (me) { sh.mx = X(me); sh.mz = Y(me); }
  sh.px = cx; sh.pz = cz;
  if (want != null) sh.yaw = sh.ok ? sh.yaw + wrap(want - sh.yaw) * (1 - Math.exp(-dt * (walkIn ? 8 : 2.4))) : want;
  if (pilot) sh.off += pilot.tick(r, dt, sh.yaw + sh.off, { x: look.x, z: look.z });
  const Y0 = sh.yaw + sh.off, dx = Math.sin(Y0), dz = Math.cos(Y0);
  let L = P[0], best = -1e9, rear = 1e9; for (const p of P) { const d = (X(p) - cx) * dx + (Y(p) - cz) * dz; if (d > best) { best = d; L = p; } rear = Math.min(rear, d); }
  if (me && !me.dead) { L = me; best = (X(me) - cx) * dx + (Y(me) - cz) * dz; }
  const spW = Math.max(0, best - rear); sh.sp = sh.ok ? sh.sp + (spW - sh.sp) * (1 - Math.exp(-dt * 2)) : spW; // 파티가 앞뒤로 퍼진 만큼 더 물러난다 (뒷사람이 카메라에 붙지 않게)
  const k = sh.ok ? 1 - Math.exp(-dt * (me && r.bt ? 14 : 4)) : 1; sh.ax += (X(L) - sh.ax) * k; sh.az += (Y(L) - sh.az) * k; sh.ok = true; // 직접 조종 중엔 바짝 따라간다
  // 어깨 너머: 카메라를 영웅 오른쪽 어깨 뒤에 두고 같은 옆 거리로 멀리 본다 — 영웅은 화면 왼쪽, 화면 가운데(조준점)는 비어 있다
  const zk = (typeof DIVEUI !== 'undefined' && DIVEUI.zk) || 1, B = (num0('back', 2.3) + (sh.far = (sh.far || 0) + ((r.bt ? 0 : 1.2 + Math.min(2, sh.sp || 0)) - (sh.far || 0)) * (1 - Math.exp(-dt * 2)))) / zk, /* 전투 밖은 줄지어 걷는 동료가 카메라에 붙지 않게 더 뒤로 */ H = num0('ch', 1.6) / Math.sqrt(zk), SIDE = num0('side', 0.8) / Math.sqrt(zk), rx = -dz, rz = dx;
  _sp.set(sh.ax - dx * B + rx * SIDE, H, sh.az - dz * B + rz * SIDE); _sl.set(sh.ax + dx * 12 + rx * SIDE, 0.85, sh.az + dz * 12 + rz * SIDE);
  // 배치 중(DEP_GROUND)엔 대각선 위 체스판 시점: 원정의 시점 규칙(방 가운데 — DIVEUI.camAt)을 옛 쿼터뷰 방향에서 좁은 화각으로. 전투 시작을 누르면 어깨 뒤로 넘어간다
  const fm = typeof CRAWL !== 'undefined' ? CRAWL.forming : null; // 적이 있는 방에 들어서 자리 잡는 동안부터 체스판 시점
  const dg = window.DEP_GROUND || (fm ? { z: fm } : null) || (pilot?.tac ? { z: [] } : null); // 배치 · 전술 지도(Tab)는 같은 체스판 시점
  if (dg) { // 배치 칸 · 보이는 적 · 파티가 다 들어오게 맞춘다 (아래 파티 칸에 가리지 않게 조금 위로)
    const pts = dg.z.map(([x, y]) => [x, y]).concat(P.map(p => [X(p), Y(p)]), M.map(m => [X(m), Y(m)]), (r.mons || []).filter(m => m.hp > 0 && m.aggro && seen(m)).map(m => [X(m), Y(m)]));
    const gx = camDir.x, gz = camDir.z, gl = Math.hypot(gx, gz), fx = gx / gl, fz = gz / gl, rx = fz, rz = -fx, sinE = camDir.y; // 땅 위 카메라 쪽 · 오른쪽
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, y] of pts) { const a = x * rx + y * rz, b = x * fx + y * fz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, half = Math.max((b1 - b0 + 2) * sinE, (a1 - a0 + 2) / (SW / SH)) / 2 * 1.1 / 0.78; // 0.78 = 파티 칸 위로 쓰는 화면 몫
    const sh0 = half * 0.22 / sinE; // 아래 칸 몫만큼 보는 점을 카메라 쪽으로 (내용이 화면 위로 올라간다)
    const bx = am * rx + (bm + sh0) * fx, bz = am * rz + (bm + sh0) * fz, d = Math.max(6, half / Math.tan(FOV_B / 2 * Math.PI / 180));
    sh.bl.set(bx, 0, bz); sh.bp.copy(camDir).multiplyScalar(d).add(sh.bl); }
  const kb = 1 - Math.exp(-dt * 3); sh.bd += ((dg ? 1 : 0) - sh.bd) * (sh.bd === 0 && dg && !sh.seen ? 1 : kb); sh.seen = true; if (sh.bd < 1e-3) sh.bd = 0;
  const u = sh.bd * sh.bd * (3 - 2 * sh.bd); // 부드럽게
  level.setFront(1 - u);
  cam.position.lerpVectors(_sp, sh.bp, u); look.lerpVectors(_sl, sh.bl, u);
  cam.fov = FOV + (FOV_B - FOV) * u; cam.updateProjectionMatrix(); cam.lookAt(look); cam.updateMatrixWorld(); look.y = 0;
}
const FOV = num0('fov', 55), FOV_B = 30, _sp = new THREE.Vector3(), _sl = new THREE.Vector3(); sh.bp = new THREE.Vector3(); sh.bl = new THREE.Vector3();
function frameCam(r, dt) {
  if (SHOULDER) return shoulderCam(r, dt);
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
const toStage = (tx, ty, z = 0) => { _v.set(tx, z / 2, ty).project(cam); if (_v.z > 1) return [-9999, -9999]; return [(_v.x + 1) / 2 * SW, (1 - _v.y) / 2 * SH]; };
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
const props = makeProps(scene, DG), doors = makeDoors(scene, DG); // doors: 다음 방 고르기의 문 (상태대로)
let lastMap = null;
hookUI();

function lights(r, t) {
  // 가까운 횃불 여섯에 빛 (보는 곳 기준) · 깜빡임
  const ts = level.torches.slice().sort((a, b) => a.distanceToSquared(look) - b.distanceToSquared(look));
  TL.forEach((L, i) => { const p = ts[i]; if (!p || p.distanceTo(look) > 18) { L.intensity = 0; return; } L.position.copy(p); L.intensity = 10 * (1 + 0.05 * Math.sin(t * 8 + i * 2.1)); });
  let ax = 0, ay = 0, n = 0; for (const p of r.party) if (!p.dead) { ax += p._dx ?? p.x; ay += p._dy ?? p.y; n++; }
  if (n) lamp.position.set(ax / n, 2.2, ay / n); if (SHOULDER) lamp.intensity = 6; // 카메라가 가까워 등불이 번쩍이던 것
}

// 배치 화면: AI 영웅마다 처음 노릴 적에게 선 (G.Battle.aims — 전투 AI와 같은 셈), 치유 스킬이 있으면 곁의 아군에게 초록 점선. 끄는 영웅은 진하게. 직접 조종 영웅은 긋지 않는다
const AIM_C = ['#ffd45a', '#7ad0ff', '#ff8a7a', '#c49cff', '#9cff9a'];
function drawAims(r) {
  if (!G.Battle?.aims) return; const skip = typeof CRAWL !== 'undefined' ? CRAWL.policy?.lead?.() : null, dg = window.DEP_GROUND;
  const drag = (dg.me || []).find(m => m[2]), at = e => toStage(e._dx ?? e.x, e._dy ?? e.y, 0.1).map(v => v * DPR);
  const ring = (x, y, rr) => { ux.beginPath(); ux.ellipse(x, y, rr, rr * 0.5, 0, 0, Math.PI * 2); ux.stroke(); };
  r.party.forEach((e, i) => e._aimC = AIM_C[i % AIM_C.length]);
  for (const { e, tg, al } of G.Battle.aims(r, skip)) {
    const on = drag && Math.round(e._dx ?? e.x) === drag[0] && Math.round(e._dy ?? e.y) === drag[1], [x0, y0] = at(e);
    ux.save(); ux.lineCap = 'round'; ux.globalAlpha = drag && !on ? 0.35 : 0.9;
    if (tg) { const [x1, y1] = at(tg); ux.strokeStyle = 'rgba(10,8,16,.55)'; ux.lineWidth = (on ? 6 : 4) * DPR; ux.beginPath(); ux.moveTo(x0, y0); ux.lineTo(x1, y1); ux.stroke();
      ux.strokeStyle = e._aimC; ux.lineWidth = (on ? 3 : 1.6) * DPR; ux.stroke(); ring(x1, y1, (on ? 15 : 11) * DPR); }
    if (al) { const [x1, y1] = at(al); ux.setLineDash([5 * DPR, 5 * DPR]); ux.strokeStyle = '#7dffb0'; ux.lineWidth = (on ? 2.6 : 1.4) * DPR; ux.beginPath(); ux.moveTo(x0, y0); ux.lineTo(x1, y1); ux.stroke(); ux.setLineDash([]); }
    ux.restore(); }
}
// 조준점 (숄더뷰 · 전투 중 직접 조종): 화면의 보는 점에 작은 십자, Space가 칠 적(pilot.aim)의 몸 가운데에 꺾쇠 넷. 지금 지정한 적(공격 명령)이면 붉게
function drawReticle(r) {
  const e = G.Battle.lead(r); if (!e || e.dead) return; const sz = DPR;
  { const x = CW / 2, y = CH / 2; // 조준점 = 화면 한가운데 (어깨 너머 시점이 보는 점)
    ux.save(); ux.strokeStyle = 'rgba(255,244,220,.95)'; ux.lineWidth = 2 * sz; ux.shadowColor = 'rgba(0,0,0,.9)'; ux.shadowBlur = 3 * sz; ux.beginPath(); ux.arc(x, y, 1.6 * sz, 0, Math.PI * 2);
    for (const [a, b, c, d] of [[-9, 0, -3, 0], [3, 0, 9, 0], [0, -9, 0, -3], [0, 3, 0, 9]]) { ux.moveTo(x + a * sz, y + b * sz); ux.lineTo(x + c * sz, y + d * sz); } ux.stroke(); ux.restore(); }
  const m = pilot.aim(); if (!m) return; const A = actors.map.get(m), h = A ? A.H : 1, c = G.Battle.cmd(r), set = c && c.k === 'atk' && c.tg === m.bid;
  const [x, y] = toStage(A ? A.px : m._dx ?? m.x, A ? A.pz : m._dy ?? m.y, h * 1.1).map(v => v * DPR), w = Math.max(14, 34 / Math.max(1, Math.hypot(cam.position.x - m.x, cam.position.z - m.y) / 4)) * sz, L = w * 0.4;
  ux.save(); ux.strokeStyle = set ? '#ff6a5a' : '#ffe9b0'; ux.lineWidth = 2.2 * sz; ux.shadowColor = 'rgba(0,0,0,.6)'; ux.shadowBlur = 3 * sz; ux.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const cx = x + sx * w, cy = y + sy * w; ux.moveTo(cx, cy - sy * L); ux.lineTo(cx, cy); ux.lineTo(cx - sx * L, cy); }
  ux.stroke(); ux.restore();
}
// 숄더뷰: 카메라 가까이 · 화면 가운데를 가리는 동료는 반투명 (조종 영웅 · 몬스터는 그대로, 체스판 시점에선 없음)
const _fv = new THREE.Vector3();
function fadeNear(r, dt) {
  const L = r.bt ? G.Battle.lead(r) : null, pu = typeof CRAWL !== 'undefined' ? CRAWL.policy?.lead?.() : null;
  const me = L || r.party.find(p => p.merc && p.merc.uid === pu), mA = me && actors.map.get(me), dMe = mA ? Math.hypot(mA.px - cam.position.x, mA.pz - cam.position.z) : 0;
  for (const a of actors.map.values()) {
    if (a.mon) continue; let want = 1;
    if (sh.bd === 0 && a.e !== L && !(a.e.merc && a.e.merc.uid === pu)) {
      const d = Math.hypot(a.px - cam.position.x, a.pz - cam.position.z); _fv.set(a.px, a.H * 0.55, a.pz).project(cam);
      if (d < 2.6 || (Math.abs(_fv.x) < 0.3 && Math.abs(_fv.y) < 0.45 && d < 7) || (dMe && d < dMe + 0.4 && Math.abs(_fv.x) < 0.75)) want = 0.28; } // 주인공보다 카메라에 가까운 동료(뒤따르는 줄)도
    a.fade = (a.fade ?? 1) + (want - (a.fade ?? 1)) * (1 - Math.exp(-dt * 10));
    if (!a._fm) { a._fm = new Set(); a.obj.traverse(m => { if (m.isMesh) for (const q of [].concat(m.material)) a._fm.add(q); }); }
    const tr = a.fade < 0.97; for (const q of a._fm) { if (q.transparent !== tr) { q.transparent = tr; q.depthWrite = !tr; q.needsUpdate = true; } q.opacity = tr ? a.fade : 1; }
  }
}
// 전술 지도 (Tab — 숄더뷰): 누가 누구를 노리나 선으로 (동료 = 영웅별 색 · 주인공 = 노란 점선 · 적 = 붉은 가는 선) · 동료를 끌어 적에게 놓으면 그 적을 노린다 (G.Order.focus — 주인공은 공격 명령)
//   TAC_DRAG = false면 보기만 (오토배틀러를 강조할 때)
const TAC_DRAG = Q.get('tacdrag') !== '0';
const tac = { drag: null, r: null };
const scr3 = e => { const A = actors.map.get(e); return toStage(A ? A.px : e._dx ?? e.x, A ? A.pz : e._dy ?? e.y, 0.1).map(v => v * DPR); };
function pickAt(L, cx, cy, rad) { const b = cv.getBoundingClientRect(), x = (cx - b.left) * DPR, y = (cy - b.top) * DPR; let best = null, bd = rad * DPR; for (const e of L) { const [sx, sy] = scr3(e), d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = e; } } return best; }
function drawTac(r) {
  tac.r = r; const L = r.bt ? G.Battle.lead(r) : null; ux.save(); ux.lineCap = 'round';
  const line = (a, b, col, w, dash) => { const [x0, y0] = scr3(a), [x1, y1] = scr3(b); ux.setLineDash(dash ? [6 * DPR, 5 * DPR] : []); ux.strokeStyle = 'rgba(10,8,16,.5)'; ux.lineWidth = (w + 2.5) * DPR; ux.beginPath(); ux.moveTo(x0, y0); ux.lineTo(x1, y1); ux.stroke(); ux.strokeStyle = col; ux.lineWidth = w * DPR; ux.stroke();
    ux.setLineDash([]); ux.beginPath(); ux.ellipse(x1, y1, 11 * DPR, 5.5 * DPR, 0, 0, Math.PI * 2); ux.stroke(); };
  if (r.bt) for (const { e, tg } of G.Battle.targets(r)) { if (e.kind === 'mon') line(e, tg, 'rgba(255,90,70,.75)', 1.2); else { const i = r.party.indexOf(e); line(e, tg, e === L ? '#ffd45a' : AIM_C[i % AIM_C.length], e === L ? 2.2 : 2, e === L); } }
  if (tac.drag) { const [x0, y0] = scr3(tac.drag.e); ux.setLineDash([]); ux.strokeStyle = '#fff4e0'; ux.lineWidth = 3 * DPR; ux.beginPath(); ux.moveTo(x0, y0); ux.lineTo(tac.drag.x, tac.drag.y); ux.stroke(); }
  for (const p of r.party) if (!p.dead) { const [x, y] = scr3(p); ux.strokeStyle = p === L ? '#ffd45a' : 'rgba(255,244,224,.85)'; ux.lineWidth = 2 * DPR; ux.beginPath(); ux.ellipse(x, y, 16 * DPR, 8 * DPR, 0, 0, Math.PI * 2); ux.stroke(); }
  ux.restore();
}
if (pilot && TAC_DRAG) { // 끌어 놓기 (전술 지도 · 전투 중)
  const st0 = document.getElementById('stage'), on = () => pilot.tac && tac.r && tac.r.bt;
  st0.addEventListener('pointerdown', ev => { if (!on() || ev.button !== 0) return; const e = pickAt(tac.r.party.filter(p => !p.dead), ev.clientX, ev.clientY, 34); if (!e) return; const b = cv.getBoundingClientRect(); tac.drag = { e, x: (ev.clientX - b.left) * DPR, y: (ev.clientY - b.top) * DPR }; ev.stopPropagation(); ev.preventDefault(); }, true);
  addEventListener('pointermove', ev => { if (!tac.drag) return; const b = cv.getBoundingClientRect(); tac.drag.x = (ev.clientX - b.left) * DPR; tac.drag.y = (ev.clientY - b.top) * DPR; }, true);
  addEventListener('pointerup', ev => { const d = tac.drag; if (!d) return; tac.drag = null; ev.stopPropagation(); const r = tac.r; if (!r?.bt) return;
    const m = pickAt(r.mons.filter(o => o.hp > 0 && o.aggro), ev.clientX, ev.clientY, 44); if (!m) return;
    if (d.e === G.Battle.lead(r)) G.Battle.order(G.S.w.fantasy, r, { atk: m.bid }); else G.Order.focus(r, d.e.bid, m); }, true);
}
R3D.draw = (r, dt) => {
  resize(); const t = performance.now() / 1000, rdt = Math.min(0.1, Math.max(0, t - (R3D._t || t))); R3D._t = t; // rdt: 실제 시간 (전술 지도로 게임이 멈춰도 카메라 · 반투명은 움직인다)
  if (typeof settle === 'function') settle(r, dt); // 표시 위치(_dx · _dy)를 걸음에 맞춰 (쿼터뷰가 하던 일)
  if (r.map !== lastMap) { lastMap = r.map; actors.clear(); fx.clear(); camReady = false; sh.ok = false; sh.px = NaN; sh.seen = false; }
  if (window.DEP_DRAW) DEP_DRAW(); // 배치 칸 (main.js가 쿼터뷰 그리기 전에 하던 일)
  // 한 부분이 터져도 화면은 돈다 (그 부분만 콘솔에)
  for (const [n, f] of [['level', () => level.build(r)], ['cam', () => frameCam(r, SHOULDER ? rdt : dt)], ['light', () => lights(r, t)], ['actors', () => { actors.update(r, dt); if (SHOULDER) fadeNear(r, rdt); }], ['props', () => props.sync(r, t)], ['doors', () => doors.sync(r, t)]]) try { f(); } catch (err) { if (!R3D['e_' + n]) { R3D['e_' + n] = 1; console.error('r3d', n, err); } }
  try { if (typeof runVis === 'function') runVis(r); } catch (err) { /* 2D 연출 대기열 비우기 */ }
  { const [jx, jy] = JU.step(dt); const tr = Math.abs(jx) + Math.abs(jy) > .3 ? `translate(${(jx / 3).toFixed(1)}px,${(jy / 3).toFixed(1)}px)` : ''; cv.style.transform = tr; }
  try { fx.queue(r); fx.tick(dt); } catch (err) { if (!R3D.e_fx) { R3D.e_fx = 1; console.error('r3d fx', err); } }
  ux.setTransform(1, 0, 0, 1, 0, 0); ux.clearRect(0, 0, CW, CH); fx.overlay(r, CW, CH, DPR, actors);
  if (hud) try { hud.update(r, pilot && r.bt ? pilot.aim() : null); } catch (err) { if (!R3D.e_hud) { R3D.e_hud = 1; console.error('r3d hud', err); } }
  if (pilot?.tac) try { drawTac(r); } catch (err) { if (!R3D.e_tac) { R3D.e_tac = 1; console.error('r3d tac', err); } }
  if (pilot && r.bt && !pilot.tac) try { drawReticle(r); } catch (err) { if (!R3D.e_ret) { R3D.e_ret = 1; console.error('r3d reticle', err); } }
  try { if (window.DEP_GROUND && !r.bt) drawAims(r); } catch (err) { if (!R3D.e_aim) { R3D.e_aim = 1; console.error('r3d aims', err); } }
  post.render(dt);
  document.body.dataset.floor = 'ready';
};
R3D.ready = true;
// 죽음 감지: 불러오는 동안 표시를 남기고, 정상으로 떠날 때(pagehide) · 몇 초 잘 돈 뒤 지운다 — 페이지가 죽어 다시 열리면 head가 표시를 보고 옛 화면으로 연다
try { sessionStorage.r3dBoot = '1'; addEventListener('pagehide', () => { try { delete sessionStorage.r3dBoot; } catch (e) {} }); setTimeout(() => { try { delete sessionStorage.r3dBoot; } catch (e) {} }, 15000); } catch (e) {}
window.__r3d = { scene, cam, level, look, actors, fx, DG, sh };
R3D.hall = hall; R3D.gachaStage = gachaStage;
