// pix3d 시험: 실제 1층 방(RUN.gen.make · G.Floor.exits)을 Quaternius 조립식 던전으로 세우고 픽셀화 필터를 건다.
// ?px=0 필터 끔 · ?res=3 픽셀 크기 · ?seed= 지도 씨앗 · ?hero= 영웅 조합 · ?hs= 영웅 키 · ?zm= 가까이 · ?dith=1 약한 Bayer 디더링 · ?t0= 시작 시각(초)
// ?pal=lum(명도 계단 · 색조 유지, 기본) | rgb(채널 계단) | 24(예전 고정 24색) | off · ?lv= 계단 수 · ?warm= 갈색 세기(0~1)
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { clone as skClone } from './lib/utils/SkeletonUtils.js';

const Q = new URLSearchParams(location.search);
const PX = Q.get('px') !== '0', RES = Math.max(1, +Q.get('res') || 3), SEED0 = +Q.get('seed') || 1, DITH = Q.get('dith') === '1';
const CREASE = Q.has('cr') ? +Q.get('cr') : 0.32;
const PALM = { '24': 0, rgb: 1, lum: 2, off: 3 }[Q.get('pal') || 'lum'] ?? 2, LV = +Q.get('lv') || (PALM === 1 ? 24 : 20), WARMK = Q.has('warm') ? +Q.get('warm') : 0.8;
const FLICK = Q.get('flick') !== '0', BANDS = Q.has('band') ? +Q.get('band') : 5, AMB = Q.has('amb') ? +Q.get('amb') : 1, TI = Q.has('ti') ? +Q.get('ti') : 1;
const ZM = Math.max(1, +Q.get('zm') || 1); // ?zm= 가까이 보기 배율
const KEY = Q.has('key') ? +Q.get('key') : 0.9, EMI = Q.has('emi') ? +Q.get('emi') : 0.45; // 캐릭터 키 라이트 · 자체 밝기
const CELL = 2; // 지도 1칸(= 타일 3) = 조각 하나 2 단위

// ── 1층 방: 원정과 같은 작은 방 규칙으로 층을 만들고, 잠긴 출구가 뒷벽(북 · 서 — 카메라에서 보이는 쪽)에 있는 전투 방을 고른다
const SIDES = [[0, -1, 'n'], [1, 0, 'e'], [0, 1, 's'], [-1, 0, 'w']];
function doorsOf(map, b, ex) {
  const k = new Set(b.cells.map(c => c + '')), inR = (x, y) => k.has(x + ',' + y);
  return ex.map(x => {
    const c = [Math.floor(x.door[0] / 3), Math.floor(x.door[1] / 3)], cor = new Set(map._lay.cor[x.e.id].cells.map(p => p + ''));
    const sd = SIDES.find(([dx, dy]) => !inR(c[0] + dx, c[1] + dy) && cor.has([c[0] + dx, c[1] + dy] + '')) || SIDES.find(([dx, dy]) => !inR(c[0] + dx, c[1] + dy));
    return { c, side: sd[2], kind: x.e.kind };
  });
}
function pickRoom() {
  Object.assign(RUN, { SMALL: true, TK: 3, COMPACT: true, FIXDOORS: true });
  for (let s = SEED0; s < SEED0 + 400; s++) {
    const map = RUN.gen.make(s, 1); if (!map) continue;
    for (const n of map.nodes) {
      if (n.type !== 'fight') continue;
      const ex = G.Floor.exits(map, n.id), b = map._lay.room[n.id], doors = doorsOf(map, b, ex);
      if (b.kind === 'rect' && b.w * b.h <= 30 && doors.some(d => d.kind === 'locked' && (d.side === 'n' || d.side === 'w')) && doors.some(d => d.kind !== 'locked' && (d.side === 'n' || d.side === 'w'))) return { map, seed: s, n, b, doors };
    }
  }
  throw new Error('no room');
}
const R = pickRoom(), doors = R.doors;
const cellsKey = new Set(R.b.cells.map(([x, y]) => x + ',' + y)), inRoom = (x, y) => cellsKey.has(x + ',' + y);
const cx0 = R.b.x + R.b.w / 2 - 0.5, cy0 = R.b.y + R.b.h / 2 - 0.5;
const W = (x, y) => new THREE.Vector3((x - cx0) * CELL, 0, (y - cy0) * CELL);
const doorAt = (x, y, s) => doors.find(d => d.c[0] === x && d.c[1] === y && d.side === s);

// ── three
const renderer = new THREE.WebGLRenderer({ antialias: !PX, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120c0a);
// 빛: 어두운 지하 — 낮은 반구광 · 아주 약한 방향광(그림자 없음, 면 구분만) + 벽 횃불이 주 광원(아래 횃불 쪽)
scene.add(new THREE.HemisphereLight(0xffd8b0, 0x2a1a10, 0.32 * AMB));
const sun = new THREE.DirectionalLight(0xffe4c8, 0.22 * AMB); sun.position.set(5, 14, 9);
scene.add(sun, sun.target);

const loader = new GLTFLoader(), load = f => new Promise((ok, no) => loader.load('assets/q3d/' + f, ok, undefined, no));
const [DG, HM, HF, ORC] = await Promise.all(['dungeon.glb', 'hero_m.glb', 'hero_f.glb', 'Orc.glb'].map(load));
const piece = (name, pos, rotY = 0, sc = 1, sy = sc) => {
  const src = DG.scene.getObjectByName(name), o = src.clone(); o.position.copy(pos); o.rotation.set(0, rotY, 0); o.scale.set(sc, sy, sc);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); scene.add(o); return o;
};

// ── 방 세우기: 바닥 · 벽(앞쪽 두 변은 낮게) · 모서리 기둥 · 문 · 막힌 문 · 소품
const FRONT = { s: 1, e: 1 }, ROT = { n: 0, s: 0, e: Math.PI / 2, w: Math.PI / 2 };
for (const [x, y] of R.b.cells) {
  const p = W(x, y);
  piece('Floor_Modular', p.clone().setY(-0.13));
  for (const [dx, dy, s] of SIDES) {
    if (inRoom(x + dx, y + dy)) continue;
    const e = p.clone().add(new THREE.Vector3(dx * CELL / 2, 0, dy * CELL / 2)), d = doorAt(x, y, s), low = FRONT[s] ? 0.22 : 1;
    if (d) {
      piece('Arch', e, ROT[s], 0.5, 0.5 * low);
      if (d.kind === 'locked') { const b = piece('Arch_bars', e, ROT[s], 0.62, 0.58 * low); b.scale.z = 5; b.traverse(m => { if (m.isMesh) m.material = new THREE.MeshStandardMaterial({ color: 0x9a9aa8, metalness: 0.3, roughness: 0.5 }); }); }
      else if (!FRONT[s]) { const dr = piece('Arch_Door_bottompivot', e.clone().add(new THREE.Vector3(s === 'n' ? -0.6 : 0, 0, s === 'w' ? 0.6 : 0)), ROT[s] + 1.2, 0.5); dr.position.y = 0; }
    } else piece('Wall_Modular', e.clone().setY(1 * low), ROT[s], 1, low);
    const [ax, ay] = s === 'n' || s === 's' ? [1, 0] : [0, 1];
    for (const k of [-1, 1]) if (!inRoom(x + ax * k, y + ay * k) || inRoom(x + ax * k + dx, y + ay * k + dy)) {
      const cp = e.clone().add(new THREE.Vector3(ax * k * CELL / 2, 0, ay * k * CELL / 2)), lowC = FRONT[s] ? 0.24 : 0.52;
      piece('Column', cp, 0, 0.42, lowC);
    }
  }
}
const decoW = o => W(o.x, o.y);
for (const o of R.b.decor || []) if (o.k === 'crate') piece('Crate', decoW(o), (o.r || 0) * 3, 0.55); else if (o.k === 'pillar') piece('Column', decoW(o), 0, 0.5, 0.5);
const xs = R.b.cells.map(c => c[0]), ys = R.b.cells.map(c => c[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
const corner = (x, y, ox, oz) => W(x, y).add(new THREE.Vector3(ox, 0, oz));
if (inRoom(X0, Y0)) { piece('Barrel', corner(X0, Y0, -0.45, -0.4), 0, 0.5); piece('Barrel2', corner(X0, Y0, 0.15, -0.55), 1, 0.5); piece('Cobweb', corner(X0, Y0, -0.75, -0.75).setY(1.1), 0, 0.6); }
if (inRoom(X1, Y0)) { piece('Chest', corner(X1, Y0, 0.1, -0.55).setY(0.27), 0, 0.5); piece('Bag_Standing', corner(X1, Y0, 0.55, -0.4), 0, 0.8); }
if (inRoom(X0, Y1)) { piece('Skull', corner(X0, Y1, 0.2, 0.3), 0.6, 0.6); piece('Crate', corner(X0, Y1, -0.4, 0.4), 0.3, 0.45); }
// 횃불: 뒷벽(북) · 옆벽(서)에서 문 없는 칸에 벽 길이대로 고르게 — 불꽃 바로 앞 PointLight(거리 감쇠), 가운데 북쪽 하나는 그림자
const TORCH = [], spread = (a, n) => [...new Set(Array.from({ length: n }, (_, k) => a[Math.round((k + 0.5) * a.length / n - 0.5)]))];
const slotsN = []; for (let x = X0; x <= X1; x++) if (inRoom(x, Y0) && !inRoom(x, Y0 - 1) && !doorAt(x, Y0, 'n')) slotsN.push(x);
const slotsW = []; for (let y = Y0 + 1; y <= Y1; y++) if (inRoom(X0, y) && !inRoom(X0 - 1, y) && !doorAt(X0, y, 'w')) slotsW.push(y);
const torchAt = (cell, nrm, rotY, shadow) => {
  const p = W(...cell).add(new THREE.Vector3(-nrm.x * (CELL / 2 - 0.3), 0.85, -nrm.z * (CELL / 2 - 0.3)));
  const o = piece('Torch', p, rotY, 0.9); o.traverse(m => { if (m.isMesh) { m.userData.torch = true; m.castShadow = false; } });
  const bb = new THREE.Box3().setFromObject(o), top = new THREE.Vector3(); bb.getCenter(top); top.y = bb.max.y;
  const L = new THREE.PointLight(0xffa04a, 10 * TI, 7, 2); L.position.copy(top).addScaledVector(nrm, 0.5); L.position.y -= 0.1;
  if (shadow) { L.castShadow = true; L.shadow.mapSize.set(128, 128); L.shadow.camera.near = 0.1; L.shadow.camera.far = 7; L.shadow.bias = -0.004; L.shadow.normalBias = 0.04; }
  scene.add(L); TORCH.push({ L, base: L.intensity });
};
const nN = Math.max(2, Math.min(3, Math.round((X1 - X0 + 1) / 2.4))), nW = Math.max(1, Math.min(2, Math.round((Y1 - Y0 + 1) / 2.6)));
const pickN = spread(slotsN, nN), pickW = spread(slotsW, nW), midN = pickN[Math.floor(pickN.length / 2)];
for (const x of pickN) torchAt([x, Y0], new THREE.Vector3(0, 0, 1), Math.PI, x === midN);
for (const y of pickW) torchAt([X0, y], new THREE.Vector3(1, 0, 0), -Math.PI / 2, false);
// 은은한 깜빡임: 0.25초마다 한 번만 ±4% (프레임마다 띠 경계가 흔들리지 않게)
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function flicker(t) { const st = Math.floor(t * 4); TORCH.forEach((q, i) => { q.L.intensity = q.base * (1 + (FLICK ? 0.04 * (hash(st * 7 + i * 13) * 2 - 1) : 0)); }); }

// ── 영웅: Universal Base 몸(머리만) + 판타지 옷 부위 + 머리 모양 (hero_m / hero_f.glb, pix3d/build_hero.py) — ?hero= 조합 씨앗
const HERO0 = +Q.get('hero') || 1;
const rngOf = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const SKIN = [0xfff0e4, 0xf2d6c0, 0xd9a882, 0xa8714e, 0x6e4630], HAIRC = [0x1c1612, 0x3a2416, 0x6a4022, 0x9a4a22, 0xd8b060, 0xb8b0a8, 0xf0ece4];
const CLOTH = { war: [null, 0x9a2a22, 0x2c4a8a, 0x4a5a2a, 0x6a6a72], wiz: [null, 0x2a2a8a, 0x5a2a8a, 0x8a1a2a, 0xd8d0c0, 0x1a5a5a] };
function heroLook(seed, cls) { // 성별 · 피부 · 머리 모양 · 머리색 · 옷 부위(농부 P / 레인저 R) · 옷 색
  const r0 = rngOf(Math.imul(seed ^ (cls === 'war' ? 0x9e3779b9 : 0x7f4a7c15), 0x85ebca6b) ^ seed >>> 3); r0(); r0(); const r = rngOf(r0() * 4294967296 | 0), sex = r() < 0.5 ? 'm' : 'f', hood = cls === 'wiz' ? r() < 0.45 : r() < 0.12;
  const hair = pick(r, sex === 'm' ? ['Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Long', null] : ['Hair_Buns', 'Hair_Long', 'Hair_BuzzedFemale', 'Hair_SimpleParted']);
  const R = cls === 'war' ? 0.65 : 0.35, slot = () => r() < R ? 'Ranger' : 'Peasant', body = slot(), arms = slot();
  return { sex, skin: pick(r, SKIN), hairC: pick(r, HAIRC), hair: hood ? null : hair, beard: sex === 'm' && r() < 0.4, hood,
    parts: { Body: body, Arms: arms, Legs: slot(), Feet: slot() }, pauld: r() < (cls === 'war' ? 0.7 : 0.15), bracer: arms === 'Ranger' && r() < 0.6, belt: body === 'Ranger' ? 1 + (r() * 2 | 0) : 0,
    tint: { cloth_p: pick(r, CLOTH[cls]), cloth_r: pick(r, CLOTH[cls]) } };
}
function buildHero(look, cls) {
  const src = look.sex === 'm' ? HM : HF, o = skClone(src.scene), P = look.parts;
  const on = new Set(['Skin_Head', 'Eyes', 'Eyebrows', cls === 'war' ? 'W_Sword' : 'W_Staff', look.hair, look.beard && 'Hair_Beard', look.hood && 'Ranger_Head_Hood', look.pauld && 'Ranger_Acc_Pauldron',
    look.bracer && 'Ranger_Arms_Bracer', look.belt && 'Ranger_Body_Belt_' + look.belt, ...Object.entries(P).map(([k, v]) => v + '_' + k)]);
  const PART = /^(Skin_Head|Eyes|Eyebrows|W_Sword|W_Staff|Hair_|Peasant_|Ranger_)/, drop = [];
  o.traverse(m => { if (!m.isBone && PART.test(m.name) && !PART.test(m.parent?.name || '') && !on.has(m.name)) drop.push(m); });
  for (const m of drop) m.removeFromParent();
  o.getObjectByName('W_Staff')?.rotateX(Math.PI); // 지팡이: 보석이 위로
  return { scene: o, animations: src.animations, look };
}
// 옷 색: 그림의 밝기 × 색으로 섞는다 (재질마다 다른 상수 → 셰이더 캐시 열쇠도 따로)
const clothTint = (c, col) => { const t = new THREE.Color(col), v = `vec3(${t.r.toFixed(3)}, ${t.g.toFixed(3)}, ${t.b.toFixed(3)})`, prev = c.onBeforeCompile;
  c.onBeforeCompile = sh => { prev?.call(c, sh); const mx = e => `{ float l = dot(${e}, vec3(.3, .59, .11)); ${e} = mix(${e}, l * ${v} * 3.2, .85); }`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${mx('diffuseColor.rgb')}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n#ifdef USE_EMISSIVEMAP\n${mx('totalEmissiveRadiance')}\n#endif`); };
  c.customProgramCacheKey = () => 'tint' + v + PX; };

// ── 캐릭터 둘 + 몬스터 하나
function actor(gltf, h) {
  const o = gltf.scene; o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; m.userData.char = true; } });
  o.traverse(m => { if (m.isMesh) m.layers.set(1); });
  const mix = new THREE.AnimationMixer(o), A = {}; for (const c of gltf.animations) A[c.name] = mix.clipAction(c);
  A.Idle?.play(); mix.update(0); o.updateMatrixWorld(true); let top = 0; const v = new THREE.Vector3();
  o.traverse(b => { if (b.isBone) top = Math.max(top, b.getWorldPosition(v).y); }); A.Idle?.stop();
  o.scale.multiplyScalar(h * 0.9 / top); scene.add(o);
  const me = { o, mix, A, cur: null, h, flash: 0, mats: [] };
  me.play = (n, once) => { const a = A[n]; if (!a || me.cur === a) return; a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play(); if (me.cur) me.cur.crossFadeTo(a, 0.15, false); me.cur = a; };
  return me;
}
const HSZ = Q.has('hs') ? +Q.get('hs') : 1.85, LOOK = { war: heroLook(HERO0, 'war'), wiz: heroLook(HERO0, 'wiz') }, hsz = l => HSZ * (l.sex === 'f' ? 0.96 : 1);
const war = actor(buildHero(LOOK.war, 'war'), hsz(LOOK.war)), wiz = actor(buildHero(LOOK.wiz, 'wiz'), hsz(LOOK.wiz)), orc = actor(ORC, 1.7), ACT = [war, wiz, orc];
war.look = LOOK.war; wiz.look = LOOK.wiz; if (wiz.A.Spell) wiz.A.Spell.timeScale = 0.55;
const mid = W((X0 + X1) / 2, (Y0 + Y1) / 2), span = (X1 - X0) * CELL;
const P = { war0: mid.clone().add(new THREE.Vector3(-span / 2 + 0.4, 0, 0.6)), wiz0: mid.clone().add(new THREE.Vector3(-span / 2 + 0.2, 0, -0.9)), orc: mid.clone().add(new THREE.Vector3(span / 2 - 1.2, 0, 0)) };
const face = (a, to) => { a.o.rotation.y = Math.atan2(to.x - a.o.position.x, to.z - a.o.position.z); };
const PERIOD = 8, FIGHT0 = 2.2, FIGHT1 = 6.2;
function stage(t) {
  const go = Math.min(1, t / FIGHT0);
  const wT = P.orc.clone().add(new THREE.Vector3(-1.2, 0, 0.75)), zT = P.orc.clone().add(new THREE.Vector3(-3.6, 0, -0.9));
  war.o.position.lerpVectors(P.war0, wT, go); wiz.o.position.lerpVectors(P.wiz0, zT, Math.min(1, go * 1.4)); orc.o.position.copy(P.orc);
  face(war, P.orc); face(wiz, P.orc); face(orc, war.o.position);
  if (t < FIGHT0) { war.play('Run'); wiz.play(go * 1.4 < 1 ? 'Walk' : 'Spell_Idle'); orc.play('Walk'); }
  else if (t < FIGHT1) { war.play('Sword_Attack'); wiz.play('Spell'); orc.play('Weapon'); }
  else { war.play('Idle_Weapon'); wiz.play('Spell_Idle'); orc.play('Death', true); }
}

// ── 카메라: 직교 · 비스듬한 위 (등각 느낌) — 고정 (흔들림 없앰: 자글거림)
let VIEW_H = 10;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
const camDir = new THREE.Vector3(1, 1.15, 1.25).normalize(), CAM_D = 30;
cam.layers.enable(1);
cam.position.copy(camDir).multiplyScalar(CAM_D); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();

// ── 고정 팔레트 (24색): 던전 갈색 · 돌 회색 · 횃불 · 피부 · 초록 · 남색 · 보라(주문) · 빨강 · 숫자색
const PAL = ['#100b0a', '#24180f', '#3a2716', '#57391f', '#7a532e', '#a3773f', '#c9a066', // 갈색 7
  '#2e2a2c', '#4a4446', '#6e6766', '#9c948c', // 돌 4
  '#d9672a', '#ffa648', '#ffe08a', // 횃불 3
  '#e8b48a', '#a8694a', // 피부 2
  '#3f5f2c', '#79a24a', // 초록 2
  '#22305e', '#4b6fb8', // 남색 2
  '#7a3cc8', '#c684ff', // 보라 2
  '#b0372e', '#ff6b6b', // 빨강 2
  '#fff6dc']; // 흰 1
const palU = PAL.map(h => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); });

// ── 픽셀화: 낮은 해상도 타깃(색 + 깊이, 노멀) → 외곽선 → 이펙트 층 합치기 → 팔레트 → 최근접 확대
let lw = 1, lh = 1, rtC = null, rtN = null, fxF = null, fxTexC = null, fxTexL = null;
const normMat = new THREE.MeshNormalMaterial(), blackMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.055, 0, 0) }); // 고해상도 노멀 타깃에서 캐릭터 표시
let rtH = null;
const post = new THREE.ShaderMaterial({
  uniforms: { tC: { value: null }, tN: { value: null }, tD: { value: null }, tFC: { value: null }, tFL: { value: null }, tH: { value: null }, sub: { value: RES }, crease: { value: CREASE }, res: { value: new THREE.Vector2() }, far: { value: cam.far - cam.near }, pal: { value: palU }, dith: { value: DITH ? 1 : 0 }, palm: { value: PALM }, lv: { value: LV } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform sampler2D tC, tN, tD, tFC, tFL, tH; uniform float sub, crease; uniform vec2 res; uniform float far, dith, palm, lv; uniform vec3 pal[${PAL.length}]; varying vec2 vUv;
    float D(vec2 p){ return texture2D(tD, (p + .5) / res).r * far; }
    vec3 N(vec2 p){ return texture2D(tN, (p + .5) / res).rgb * 2. - 1.; }
    bool CH(vec2 p){ vec3 h = texture2D(tH, (p * sub + sub * .5) / (res * sub)).rgb; return h.r > .02 && h.r < .09 && h.g < .01 && h.b < .01; }
    float bayer(vec2 p){ vec2 q = mod(p, 4.); int i = int(q.x) + int(q.y) * 4;
      float m[16]; m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
      float r = 0.; for (int k = 0; k < 16; k++) if (k == i) r = m[k]; return r / 16. - .47; }
    void main(){
      vec2 p = floor(vUv * res);
      vec3 c = texture2D(tC, (p + .5) / res).rgb;
      c = pow(max(c, 0.), vec3(1. / 2.2));
      float d = D(p); vec3 n = N(p);
      vec2 o[4]; o[0] = vec2(1., 0.); o[1] = vec2(-1., 0.); o[2] = vec2(0., 1.); o[3] = vec2(0., -1.);
      float de = 0., ne = 0., ink = 0.; bool ch = CH(p);
      for (int i = 0; i < 4; i++) {
        float dd = D(p + o[i]) - d; bool cn = CH(p + o[i]);
        if (!ch && cn && dd < -.3) ink = 1.;      // 캐릭터 바깥 1px 잉크
        if (!(ch && !cn)) de = max(de, dd);       // 캐릭터 몸 픽셀은 바깥 경계로 어둡게 하지 않는다
        vec3 nn = N(p + o[i]);
        float nd = 1. - dot(n, nn), up = dot(nn - n, vec3(-.3, .7, .3));
        if (dd > -.05 && nd > .55 && up > 0.) ne = 1.;
      }
      // 줄눈 · 벽돌 경계: 고해상도 노멀(방만, 캐릭터는 0)에서 이 픽셀 칸(sub×sub) 안에 꺾인 면이 섞였으면 어둡게 — 1px 줄이 끊기지 않게
      if (crease > 0.) {
        vec2 hr = res * sub; vec3 hc = texture2D(tH, (p * sub + sub * .5) / hr).rgb;
        if (dot(hc, hc) > .01) {
          vec3 nc = hc * 2. - 1.; float mx = 0.;
          for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
            if (float(i) >= sub || float(j) >= sub) continue;
            vec3 h = texture2D(tH, (p * sub + vec2(float(i), float(j)) + .5) / hr).rgb;
            if (dot(h, h) > .01) mx = max(mx, 1. - dot(h * 2. - 1., nc));
          }
          if (mx > .03) c *= 1. - crease;
        }
      }
      if (d < far * .999) {
        if (ink > 0.) c = vec3(.035, .025, .04);
        else if (de > .6) c *= ch ? .78 : .45; // 실루엣: 앞 물체 쪽 1px 어둡게 (캐릭터 안쪽은 약하게)
        else if (ne > 0.) c *= 1.18;      // 접힘: 밝은 1px
      }
      // 이펙트 층 (픽셀 버퍼 · 위가 0번 줄)
      vec2 fu = vec2((p.x + .5) / res.x, 1. - (p.y + .5) / res.y);
      vec4 fc = texture2D(tFC, fu); vec3 fl = texture2D(tFL, fu).rgb;
      bool fx = fc.a > .45;                      // 옅은 이펙트 픽셀은 버린다 (팔레트에서 단단한 회색 원판이 되던 것)
      if (fx) c = fc.rgb;
      if (max(fl.r, max(fl.g, fl.b)) > .3) c += fl * .62; // 옅은 빛도 버린다 (갈색 바닥이 회색 원판으로 바뀌던 것)
      if (dith > .5 && d < far * .999) c += bayer(p) * .035;
      c = clamp(c, 0., 1.);
      if (palm < .5) { // 고정 24색: 가장 가까운 색 (붉은 평균 가중)
        vec3 best = pal[0]; float bd = 1e9;
        for (int k = 0; k < ${PAL.length}; k++) { vec3 q = pal[k], e = c - q; float rm = (c.r + q.r) * .5; float dist = (2. + rm) * e.r * e.r + 4. * e.g * e.g + (3. - rm) * e.b * e.b; if (dist < bd) { bd = dist; best = q; } }
        c = best;
      } else if (palm < 1.5) { // 채널마다 lv 계단
        c = floor(c * (lv - 1.) + .5) / (lv - 1.);
      } else if (palm < 2.5) { // 명도(Y)만 lv 계단, 색차(Co · Cg)는 그 절반 계단 — 색조는 살리고 면은 평평하게
        float Y = dot(c, vec3(.25, .5, .25)), Co = (c.r - c.b) * .5, Cg = (-c.r + 2. * c.g - c.b) * .25;
        Y = floor(Y * (lv - 1.) + .5) / (lv - 1.);
        float cl = lv * 2.; Co = floor(Co * cl + .5) / cl; Cg = floor(Cg * cl + .5) / cl;
        c = clamp(vec3(Y + Co - Cg, Y + Cg, Y - Co - Cg), 0., 1.);
      }
      if (fx) c = fc.rgb;                        // 숫자 · 이펙트 픽셀은 팔레트 · 디더 없이 그대로
      gl_FragColor = vec4(c, 1.);
    }`,
  depthTest: false, depthWrite: false,
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post), postScene = new THREE.Scene(), postCam = new THREE.Camera(); postScene.add(quad); quad.frustumCulled = false;

// 재질: 캐릭터는 4단 툰 + 약한 자체 밝기, 방은 부드러운 램버트(툰 계단이 횃불 둘레에 고리를 만들던 것). 텍스처는 밉맵(바닥 무늬 모아레)
const toonG = new THREE.DataTexture(new Uint8Array([95, 150, 210, 255]), 4, 1, THREE.RedFormat); toonG.minFilter = toonG.magFilter = THREE.NearestFilter; toonG.needsUpdate = true;
const conv = new Map(), WARM = new THREE.Color(1, 1, 1).lerp(new THREE.Color(1, 0.74, 0.5), WARMK); // 방 조각을 따뜻한 갈색 쪽으로 (게임 톤 · 횃불 빛이 같은 갈색 줄 안에서 밝아지게)
scene.traverse(m => {
  if (!m.isMesh) return;
  const ch = !!m.userData.char;
  const f = s => {
    const key = s.uuid + ch + !!m.userData.torch; if (!PX && !ch) return s;
    if (!conv.has(key)) {
      if (s.map) { s.map.minFilter = THREE.LinearMipmapLinearFilter; s.map.magFilter = PX ? THREE.NearestFilter : THREE.LinearFilter; s.map.generateMipmaps = true; s.map.anisotropy = 1; s.map.needsUpdate = true; }
      const base = { color: s.color, map: s.map, transparent: s.transparent, alphaTest: s.alphaTest, side: s.side };
      const t = ch ? (PX ? new THREE.MeshToonMaterial({ ...base, gradientMap: toonG }) : s.clone()) : new THREE.MeshLambertMaterial({ ...base, color: s.color.clone().multiply(WARM), emissive: s.emissive, emissiveMap: s.emissiveMap });
      if (ch) { t.name = s.name; t.emissive = s.color.clone().multiplyScalar(EMI); t.emissiveMap = s.map || null; }
      else if (PX && BANDS > 0 && !m.userData.torch) t.onBeforeCompile = sh => { // 받은 빛(알베도로 나눈 조도)만 감마 공간에서 BANDS 단계로 끊는다 — 횃불 둘레가 도트 띠로
        sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { vec3 dc = max(diffuseColor.rgb, vec3(1e-3)), irr = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / dc;
          float L = max(irr.r, max(irr.g, irr.b));
          if (L > 1e-4) { float q = floor(pow(L, 1. / 2.2) * ${BANDS.toFixed(1)} + .5) / ${BANDS.toFixed(1)}; q = max(q, .5 / ${BANDS.toFixed(1)}); irr *= pow(q, 2.2) / L;
            reflectedLight.directDiffuse = irr * dc; reflectedLight.indirectDiffuse = vec3(0.); } }`);
      };
      if (m.userData.torch) { t.emissive = new THREE.Color(0xffb050); t.emissiveIntensity = 1.3; } // 횃불 조각: 스스로 빛나게
      conv.set(key, t);
    }
    return conv.get(key);
  };
  m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material);
});
// 맞은 대상 흰색 깜빡임: 배우마다 재질을 따로 갖게 하고 emissive를 잠깐 희게
for (const a of ACT) a.o.traverse(m => {
  if (!m.isMesh) return;
  const cl = s => { const c = s.clone(); if (PX) c.onBeforeCompile = keyLight;
    const L = a.look, role = c.name.split('.')[0]; // 영웅 조합 색: 피부 · 머리털은 곱하기, 옷은 밝기 × 색
    if (L && (role === 'skin' || role === 'hair')) { c.color.multiply(new THREE.Color(role === 'skin' ? L.skin : L.hairC)); if (role === 'hair') c.color.multiplyScalar(1.6); if (c.emissive) c.emissive.copy(c.color).multiplyScalar(EMI); }
    if (L && L.tint[role]) clothTint(c, L.tint[role]);
    a.mats.push({ m: c, e: c.emissive.clone(), em: c.emissiveMap }); return c; };
  m.material = Array.isArray(m.material) ? m.material.map(cl) : cl(m.material);
});
const WHITE = new THREE.Color(1, 1, 1);
// 캐릭터만 받는 키 라이트: 카메라 기준 왼쪽 위 고정 방향 램버트 3단 (방 조명과 무관하게 몸이 또렷하게)
function keyLight(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float k = max(dot(normal, normalize(vec3(-.45, .55, .7))), 0.); k = floor(k * 3. + .35) / 3.;
    reflectedLight.directDiffuse += diffuseColor.rgb * (${KEY.toFixed(2)} * (.35 + k)); }`);
}
function applyFlash(a, dt) {
  const on = a.flash > 0; a.flash -= dt;
  for (const q of a.mats) { q.m.emissive.copy(on ? WHITE : q.e); q.m.emissiveMap = on ? null : q.em; if (q.m._on !== on) { q.m._on = on; q.m.needsUpdate = true; } }
}

let BLK = RES; // 낮은 해상도 한 픽셀 = 물리 픽셀 BLK×BLK (화면 배율 125% · 150%에서도 정수 배)
function resize() {
  const dpr = devicePixelRatio || 1, cv = renderer.domElement;
  let w = innerWidth, h = innerHeight;
  if (PX) {
    BLK = Math.max(1, Math.round(RES * dpr)); lw = Math.ceil(Math.round(w * dpr) / BLK); lh = Math.ceil(Math.round(h * dpr) / BLK);
    renderer.setPixelRatio(1); renderer.setSize(lw * BLK, lh * BLK, false); cv.style.width = lw * BLK / dpr + 'px'; cv.style.height = lh * BLK / dpr + 'px'; // 가장자리는 잘림
    w = lw; h = lh;
  } else { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); }
  const asp = w / h; VIEW_H = Math.min(14, Math.max(7, (X1 - X0 + Y1 - Y0 + 2) * CELL * 1.05 / asp)) / ZM; Object.assign(cam, { left: -VIEW_H * asp / 2, right: VIEW_H * asp / 2, top: VIEW_H / 2, bottom: -VIEW_H / 2 }); cam.updateProjectionMatrix();
  if (!PX) return;
  rtC?.dispose(); rtN?.dispose(); rtH?.dispose();
  rtH = new THREE.WebGLRenderTarget(lw * RES, lh * RES, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); fxTexC?.dispose(); fxTexL?.dispose();
  rtC = new THREE.WebGLRenderTarget(lw, lh, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(lw, lh) });
  rtC.depthTexture.minFilter = rtC.depthTexture.magFilter = THREE.NearestFilter;
  rtN = new THREE.WebGLRenderTarget(lw, lh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  fxF = G.PFX.createFrame(lw, lh, 0, 0);
  const tex = buf => { const t = new THREE.DataTexture(new Uint8Array(buf.buffer), lw, lh, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
  fxTexC = tex(fxF.color); fxTexL = tex(fxF.light);
  const U = post.uniforms; U.tC.value = rtC.texture; U.tN.value = rtN.texture; U.tD.value = rtC.depthTexture; U.tFC.value = fxTexC; U.tFL.value = fxTexL; U.tH.value = rtH.texture; U.res.value.set(lw, lh);
}
addEventListener('resize', resize); resize();

// ── 이펙트 · 피해 숫자: 게임(js/app/boot.js · js/render/pfx.js · sprites.js)과 같은 pixelfx 이펙트 · 3×5 픽셀 숫자 · 파편을 낮은 해상도 버퍼에 그린다
const PFX = G.PFX, fxLive = [], parts = [], nums = [];
const NO_BODY = { mask: { w: 24, h: 38, data: new Uint8Array(24 * 38) }, pixels: new Uint32Array(24 * 38), x: -12, y: -38, w: 24, h: 38, k: 2, head: [0, -38], chest: [0, -26] };
const VIOLET = ['#140a26', '#2b1252', '#481c88', '#6b2cc0', '#9a48ec', '#c684ff', '#ecc8ff', '#ffffff'], FOE_SLASH = ['#1c1014', '#4a1c22', '#7c2e30', '#ae5240', '#d89070', '#f4dcc0'];
const rgb = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0, hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const _v = new THREE.Vector3();
const scr = (p, y = 0) => { _v.copy(p); _v.y += y; _v.project(cam); return [(_v.x + 1) / 2 * lw, (1 - _v.y) / 2 * lh]; };
const chest = a => scr(a.o.position, a.h * 0.55);
function pfx(id, at, o = {}) { // at: () => [sx, sy] 또는 고정 [sx, sy]
  const mod = PFX.mods[id]; if (!mod) return null;
  const { k = 1, then, thenAt, ...opt } = o;
  const q = { fx: PFX.createFx(mod, { seed: 1 + (Math.random() * 9999 | 0), x: -999, y: -999, actor: NO_BODY, ...opt }), at, k, age: 0, then, thenAt };
  fxLive.push(q); return q;
}
const spark = (x, y, n, cols, sp = 60, g = 120, life = .4) => { for (let i = 0; i < n && parts.length < 400; i++) { const a = Math.random() * 6.283, v = sp * (.35 + Math.random() * .8); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * .3, g, t: life * (.5 + Math.random() * .7), c: cols[i % cols.length] }); } };
const DIG = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001010010', 8: '111101111101111', 9: '111101111001111', '+': '000010111010000', '-': '000000111000000', '!': '010010010000010' }; // 3×5 (게임 dice.js · sprites.js PIXF와 같음)
const TONE = { '#ffffff': [rgb(255, 242, 214), rgb(214, 184, 146)], '#ff6b6b': [rgb(255, 120, 98), rgb(190, 56, 54)], '#ffd24a': [rgb(255, 230, 112), rgb(226, 138, 36)] }; // 위 · 아래 두 단 명암
const INK = rgb(36, 32, 44);
const rise = u => { const q = (T - u.t0) / 0.85; return u.y - 16 * Math.min(1, q * 2.2) - 6 * q; };
const num = (a, s, col, big) => { const [x, y] = scr(a.o.position, a.h + 0.15); let yy = y; for (let g = 0; g < 4 && nums.some(u => Math.abs(u.x - x) < 30 && Math.abs(rise(u) - yy) < (big || u.big ? 18 : 13)); g++) yy -= big ? 18 : 13; nums.push({ s, x, y: yy, c: TONE[col] || [rgb(...hexRgb(col)), rgb(...hexRgb(col).map(v => v * .7 | 0))], t0: T, big }); };
// 맞음: 게임 boot.js와 같이 — 맞은 자리에 hit-spark(치명타는 crit-hit) + 파편, 흰 깜빡임, 숫자
function hit(tg, from, dmg, crit, col) {
  const [cx, cy] = chest(tg), [fx] = chest(from), flip = fx > cx, edge = Math.max(-5, Math.min(5, (fx - cx) * 0.3));
  pfx(crit ? 'impacts/crit-hit' : 'impacts/hit-spark', [Math.round(cx + edge), Math.round(cy + 8)], { flip, k: crit ? 1.75 * 1.15 : 1.3 * 1.15 });
  spark(cx + edge, cy, crit ? 22 : 10, tg === orc ? [rgb(255, 250, 220), rgb(255, 210, 90), rgb(240, 130, 60)] : [rgb(190, 40, 44), rgb(236, 90, 70), rgb(255, 220, 200)], crit ? 95 : 70);
  tg.flash = 0.09; num(tg, crit ? dmg + '!' : '-' + dmg, col, crit);
}
let swings = 0;
const EV = [ // [배우, 동작, 비율, 할 일] — 동작 시간에서 이 비율을 지날 때
  [war, 'Sword_Attack', 0.36, () => { const [ax] = scr(war.o.position), [bx] = scr(orc.o.position); pfx('melee/sword-slash', () => scr(war.o.position).map(Math.round), { flip: bx < ax, k: 1.4, radius: 26 }); }],
  [war, 'Sword_Attack', 0.46, () => { const c = ++swings % 3 === 2; hit(orc, war, c ? 24 + (Math.random() * 6 | 0) : 9 + (Math.random() * 6 | 0), c, c ? '#ffd24a' : '#ffffff'); }],
  [wiz, 'Spell', 0.5, () => { const [ax, ay] = chest(wiz), [bx, by] = chest(orc), FLY = 0.45, m = PFX.mods['projectiles/magic-missile'].meta, k = 0.82 * m.duration / FLY;
    pfx('projectiles/magic-missile', [Math.round(ax), Math.round(ay)], { angle: Math.atan2(by - ay, bx - ax), reach: Math.hypot(bx - ax, by - ay), height: 0, palette: VIOLET, k, then: () => hit(orc, wiz, 6 + (Math.random() * 5 | 0), false, '#ffffff'), thenAt: FLY }); }],
  [orc, 'Weapon', 0.38, () => { const [ax] = scr(orc.o.position), [bx] = scr(war.o.position); pfx('melee/sword-slash', () => scr(orc.o.position).map(Math.round), { flip: bx < ax, k: 1.5, radius: 28, palette: FOE_SLASH }); }],
  [orc, 'Weapon', 0.5, () => hit(war, orc, 5 + (Math.random() * 5 | 0), false, '#ff6b6b')],
];
const prevT = new Map();
function events(tLoop) {
  const fight = tLoop >= FIGHT0 && tLoop < FIGHT1;
  for (const e of EV) {
    const [a, n, fr, go] = e, ac = a.A[n]; if (!ac) continue;
    const d = ac.getClip().duration, cur = ac.isRunning() ? ac.time : -1, pv = prevT.get(e) ?? -1; prevT.set(e, cur);
    if (!fight || cur < 0 || pv < 0) continue;
    const at = fr * d; if ((pv < at && cur >= at) || (cur < pv && (pv < at || cur >= at))) { go(); window.__ev = (window.__ev || 0) + 1; }
  }
}
function drawFx(dt) {
  PFX.clearFrame(fxF); const C = fxF.color;
  for (let i = fxLive.length - 1; i >= 0; i--) {
    const q = fxLive[i]; q.age += dt;
    if (q.then && q.age >= q.thenAt) { const g = q.then; q.then = null; g(); }
    const [x, y] = typeof q.at === 'function' ? q.at() : q.at; q.fx.options.x = x; q.fx.options.y = y;
    q.fx.update(dt * q.k); if (q.fx.done()) { fxLive.splice(i, 1); continue; }
    q.fx.draw(fxF);
  }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t -= dt; if (p.t <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; const ix = p.x | 0, iy = p.y | 0; if (ix < 0 || iy < 0 || ix >= lw || iy >= lh) continue; C[iy * lw + ix] = p.c; if (p.t > .18 && ix + 1 < lw) C[iy * lw + ix + 1] = p.c; }
  // 픽셀 숫자 (sprites.js drawNums): 0.85초 · 처음에 16px 튀어 오르고 천천히 6px 더 · 끝 20%는 깜빡이며 사라짐 · 잉크 테두리
  for (let i = nums.length - 1; i >= 0; i--) {
    const u = nums[i], q = (T - u.t0) / 0.85; if (q >= 1) { nums.splice(i, 1); continue; }
    const pop = u.big ? 3 : 2, str = u.s, wid = str.length * 4 * pop - pop, X = Math.round(u.x - wid / 2), Y = Math.round(rise(u)) - (u.big && q < .12 ? 1 : 0);
    const put = (dx, dy, c0, c1 = c0) => [...str].forEach((ch, k) => { const g = DIG[ch]; if (!g) return; for (let j = 0; j < 5; j++) for (let a = 0; a < 3; a++) if (g[j * 3 + a] === '1') for (let e = 0; e < pop; e++) for (let f = 0; f < pop; f++) { const ix = X + k * 4 * pop + a * pop + e + dx, iy = Y + j * pop + f + dy; if (ix >= 0 && iy >= 0 && ix < lw && iy < lh) { C[iy * lw + ix] = j < 3 ? c0 : c1; fxF.light[iy * lw + ix] = 0; } } });
    if (q >= .8 && !(Math.floor(q * 40) % 2)) continue; // 끝 20%는 통째로 깜빡임
    for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, 1], [0, 2]]) put(a, b, INK); // 잉크 테두리 + 아래 1px 그림자
    put(0, 0, u.c[0], u.c[1]);
  }
  fxTexC.needsUpdate = true; fxTexL.needsUpdate = true;
}

// ── 루프
const clock = new THREE.Clock(), fpsEl = document.getElementById('fps');
let T = +Q.get('t0') || 0, acc = 0, nF = 0, last = performance.now();
window.__ft = { n: 0, sum: 0, cpu: 0 };
function frame() {
  const now = performance.now(), dt = window.__pause ? 0 : Math.min(0.05, clock.getDelta()); T += dt;
  const tLoop = T % PERIOD; window.__tl = tLoop;
  if (tLoop < dt) { swings = 0; } // 한 바퀴 다시
  stage(tLoop); for (const a of ACT) a.mix.update(dt); flicker(T);
  if (ZM > 1) { const c = (Q.get('zf') === 'wiz' ? wiz.o.position.clone() : war.o.position.clone().lerp(orc.o.position, 0.3)).setY(0.8); cam.position.copy(camDir).multiplyScalar(CAM_D).add(c); cam.lookAt(c); cam.updateMatrixWorld(); } // ?zm= 가까이 (영웅 따라감)
  for (const a of ACT) applyFlash(a, dt);
  if (PX) {
    events(tLoop); drawFx(dt);
    renderer.setRenderTarget(rtC); renderer.render(scene, cam);
    scene.overrideMaterial = normMat; const bg = scene.background; scene.background = null; renderer.setClearColor(0x8080ff, 1);
    renderer.setRenderTarget(rtN); renderer.render(scene, cam);
    if (CREASE > 0) { renderer.setClearColor(0, 1); renderer.setRenderTarget(rtH); cam.layers.set(0); renderer.render(scene, cam); // 방 노멀 (고해상도)
      renderer.autoClear = false; scene.overrideMaterial = blackMat; cam.layers.set(1); renderer.render(scene, cam); renderer.autoClear = true; cam.layers.set(0); cam.layers.enable(1); } // 캐릭터는 0으로 덮기
    scene.overrideMaterial = null; scene.background = bg;
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  } else renderer.render(scene, cam);
  const c1 = performance.now() - now, iv = now - last; last = now;
  if (T > 1) { const F = window.__ft; F.n++; F.sum += iv; F.cpu += c1; }
  acc += iv; nF++; if (acc > 500) { fpsEl.textContent = `${Math.round(nF * 1000 / acc)} · ${(acc / nF).toFixed(1)}ms · ${lw}×${lh}`; acc = 0; nF = 0; }
  requestAnimationFrame(frame);
}
window.__torch = TORCH.map(q => q.L.position.toArray().map(v => +v.toFixed(2)));
window.__look = LOOK; window.__A = { war, wiz, orc };
window.__room = { seed: R.seed, id: R.n.id, w: R.b.w, h: R.b.h, kind: R.b.kind, doors };
window.__clips = Object.fromEntries(ACT.map((a, i) => [i, Object.fromEntries(Object.entries(a.A).map(([k, v]) => [k, +v.getClip().duration.toFixed(2)]))]));
requestAnimationFrame(frame);
