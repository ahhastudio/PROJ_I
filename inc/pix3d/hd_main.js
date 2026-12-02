// pix3d HD 시험: pix3d/main.js의 방 · 횃불 · 오크 · 이벤트 흐름을 그대로 쓰고, 픽셀 필터 대신 전체 해상도 + 블룸.
// 영웅은 LAYERLAB 인형(js/render/paperdoll.js)을 3D 발 위치에 투영해 위 2D 층(#ui)에 그린다. 이펙트는 js/render/vfx.js의 VEC(손으로 그린 선 이펙트)를 그대로 부른다.
// 빛: 이펙트의 glow는 반 해상도 캔버스에 그려 3D 장면에 더한 뒤(HDR) 블룸을 통과 — 바닥이 같이 밝아진다.
// ?juice=0 연출 끔 · ?bloom= 블룸 세기 · ?fxk= 이펙트 크기 · ?seed= · ?t0= 시작 시각 · ?zm= 가까이 · ?zf=wiz
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { EffectComposer } from './lib/postprocessing/EffectComposer.js';
import { RenderPass } from './lib/postprocessing/RenderPass.js';
import { ShaderPass } from './lib/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from './lib/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './lib/postprocessing/OutputPass.js';

const Q = new URLSearchParams(location.search);
const SEED0 = +Q.get('seed') || 1, JUICE = Q.get('juice') !== '0', BLOOM = Q.has('bloom') ? +Q.get('bloom') : 0.7, FXK = Q.has('fxk') ? +Q.get('fxk') : 1.15, ZM = Math.max(1, +Q.get('zm') || 1.45); // 기본은 싸움 쪽으로 가까이
const CELL = 2;

// ── 1층 방 (main.js 그대로)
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

// ── three: 전체 해상도 · 안티에일리어스 · ACES 톤 · 블룸
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07060c);
// 어두운 푸른 바탕(반구광 · 방향광) + 따뜻한 횃불이 주 광원
scene.add(new THREE.HemisphereLight(0x6c7cc0, 0x1a1420, 0.55));
const sun = new THREE.DirectionalLight(0x9aaeff, 0.35); sun.position.set(5, 14, 9); scene.add(sun, sun.target);

const loader = new GLTFLoader(), load = f => new Promise((ok, no) => loader.load('assets/q3d/' + f, ok, undefined, no));
const [DG, ORC] = await Promise.all(['dungeon.glb', 'Orc.glb'].map(load));
await PaperDoll.load('assets/chars/');
const piece = (name, pos, rotY = 0, sc = 1, sy = sc) => {
  const src = DG.scene.getObjectByName(name), o = src.clone(); o.position.copy(pos); o.rotation.set(0, rotY, 0); o.scale.set(sc, sy, sc);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); scene.add(o); return o;
};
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
    for (const k of [-1, 1]) if (!inRoom(x + ax * k, y + ay * k) || inRoom(x + ax * k + dx, y + ay * k + dy)) piece('Column', e.clone().add(new THREE.Vector3(ax * k * CELL / 2, 0, ay * k * CELL / 2)), 0, 0.42, FRONT[s] ? 0.24 : 0.52);
  }
}
for (const o of R.b.decor || []) if (o.k === 'crate') piece('Crate', W(o.x, o.y), (o.r || 0) * 3, 0.55); else if (o.k === 'pillar') piece('Column', W(o.x, o.y), 0, 0.5, 0.5);
const xs = R.b.cells.map(c => c[0]), ys = R.b.cells.map(c => c[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
const corner = (x, y, ox, oz) => W(x, y).add(new THREE.Vector3(ox, 0, oz));
if (inRoom(X0, Y0)) { piece('Barrel', corner(X0, Y0, -0.45, -0.4), 0, 0.5); piece('Barrel2', corner(X0, Y0, 0.15, -0.55), 1, 0.5); piece('Cobweb', corner(X0, Y0, -0.75, -0.75).setY(1.1), 0, 0.6); }
if (inRoom(X1, Y0)) { piece('Chest', corner(X1, Y0, 0.1, -0.55).setY(0.27), 0, 0.5); piece('Bag_Standing', corner(X1, Y0, 0.55, -0.4), 0, 0.8); }
if (inRoom(X0, Y1)) { piece('Skull', corner(X0, Y1, 0.2, 0.3), 0.6, 0.6); piece('Crate', corner(X0, Y1, -0.4, 0.4), 0.3, 0.45); }
const TORCH = [], spread = (a, n) => [...new Set(Array.from({ length: n }, (_, k) => a[Math.round((k + 0.5) * a.length / n - 0.5)]))];
const slotsN = []; for (let x = X0; x <= X1; x++) if (inRoom(x, Y0) && !inRoom(x, Y0 - 1) && !doorAt(x, Y0, 'n')) slotsN.push(x);
const slotsW = []; for (let y = Y0 + 1; y <= Y1; y++) if (inRoom(X0, y) && !inRoom(X0 - 1, y) && !doorAt(X0, y, 'w')) slotsW.push(y);
const torchAt = (cell, nrm, rotY, shadow) => {
  const p = W(...cell).add(new THREE.Vector3(-nrm.x * (CELL / 2 - 0.3), 0.85, -nrm.z * (CELL / 2 - 0.3)));
  const o = piece('Torch', p, rotY, 0.9); o.traverse(m => { if (m.isMesh) { m.userData.torch = true; m.castShadow = false; } });
  const bb = new THREE.Box3().setFromObject(o), top = new THREE.Vector3(); bb.getCenter(top); top.y = bb.max.y;
  const L = new THREE.PointLight(0xff9a40, 12, 9, 2); L.position.copy(top).addScaledVector(nrm, 0.5); L.position.y -= 0.1;
  if (shadow) { L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.camera.near = 0.1; L.shadow.camera.far = 9; L.shadow.bias = -0.003; L.shadow.normalBias = 0.03; }
  scene.add(L); TORCH.push({ L, base: L.intensity });
};
const nN = Math.max(2, Math.min(3, Math.round((X1 - X0 + 1) / 2.4))), nW = Math.max(1, Math.min(2, Math.round((Y1 - Y0 + 1) / 2.6)));
const pickN = spread(slotsN, nN), pickW = spread(slotsW, nW), midN = pickN[Math.floor(pickN.length / 2)];
for (const x of pickN) torchAt([x, Y0], new THREE.Vector3(0, 0, 1), Math.PI, x === midN);
for (const y of pickW) torchAt([X0, y], new THREE.Vector3(1, 0, 0), -Math.PI / 2, false);
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function flicker(t) { TORCH.forEach((q, i) => { q.L.intensity = q.base * (1 + 0.06 * Math.sin(t * 9 + i * 2.1) + 0.04 * (hash(Math.floor(t * 12) * 7 + i * 13) * 2 - 1)); }); }

// 재질: 방은 부드러운 램버트(텍스처 밉맵 · 이방성), 횃불은 HDR로 빛나게(블룸)
const conv = new Map();
scene.traverse(m => {
  if (!m.isMesh) return;
  const f = s => {
    const key = s.uuid + !!m.userData.torch;
    if (!conv.has(key)) {
      if (s.map) { s.map.anisotropy = 8; s.map.needsUpdate = true; }
      const t = new THREE.MeshLambertMaterial({ color: s.color.clone().multiply(new THREE.Color(0.92, 0.88, 0.9)), map: s.map, transparent: s.transparent, alphaTest: s.alphaTest, side: s.side });
      if (m.userData.torch) { t.emissive = new THREE.Color(0xff9a3a); t.emissiveIntensity = 2.6; }
      conv.set(key, t);
    }
    return conv.get(key);
  };
  m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material);
});

// ── 오크: Quaternius 3D 그대로, 툰 4단 + 피격 깜빡임
const toonG = new THREE.DataTexture(new Uint8Array([70, 140, 205, 255]), 4, 1, THREE.RedFormat); toonG.minFilter = toonG.magFilter = THREE.NearestFilter; toonG.needsUpdate = true;
function actor3d(gltf, h) {
  const o = gltf.scene, mats = [];
  o.traverse(m => { if (!m.isMesh) return; m.castShadow = true; m.frustumCulled = false;
    const cv = s => { const t = new THREE.MeshToonMaterial({ color: s.color, map: s.map, gradientMap: toonG }); t.emissive = s.color.clone().multiplyScalar(0.22); t.emissiveMap = s.map || null; mats.push({ m: t, e: t.emissive.clone() }); return t; };
    m.material = Array.isArray(m.material) ? m.material.map(cv) : cv(m.material); });
  const mix = new THREE.AnimationMixer(o), A = {}; for (const c of gltf.animations) A[c.name] = mix.clipAction(c);
  A.Idle?.play(); mix.update(0); o.updateMatrixWorld(true); let top = 0; const v = new THREE.Vector3();
  o.traverse(b => { if (b.isBone) top = Math.max(top, b.getWorldPosition(v).y); }); A.Idle?.stop();
  o.scale.multiplyScalar(h * 0.9 / top); scene.add(o);
  const me = { o, mix, A, cur: null, h, flash: 0, mats, pos: o.position };
  me.play = (n, once) => { const a = A[n]; if (!a || me.cur === a) return; a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play(); if (me.cur) me.cur.crossFadeTo(a, 0.15, false); me.cur = a; };
  return me;
}
const orc = actor3d(ORC, 1.7);
const WHITE = new THREE.Color(1.6, 1.6, 1.6); // 그림 색 × 밝게 (emissiveMap)
function orcFlash(dt) { const on = orc.flash > 0; orc.flash -= dt; for (const q of orc.mats) q.m.emissive.copy(on ? WHITE : q.e); }

// ── 영웅: LAYERLAB 인형 (게임 minidoll.js의 직업 모습 규칙 — 전사: 투구 57 · 판금 · 장검 · 방패 / 마법사: 붉은 머리 · 로브 · 지팡이 · 마법 구슬)
const CAT = PaperDoll.catalog, real = c => CAT[c].filter(n => !/_Line_|_Down$/.test(n));
const LOOKS = {
  war: { colors: { skin: '#f6c7a5', hair: '#6a4428', beard: '#6a4428' }, Eye: CAT.Eye[0], Hair: CAT.Hair[3], Helmet: CAT.Helmet[57], Chest: CAT.Chest[28], weapon: ['Sword', real('Sword')[7]], Shield: CAT.Shield[7], Arrow: CAT.Arrow[0] },
  wiz: { colors: { skin: '#fbe0cc', hair: '#d8463a', beard: '#d8463a' }, Eye: CAT.Eye[0], Hair: CAT.Hair[8], Helmet: CAT.Helmet[19], Chest: CAT.Chest[21], weapon: ['Staff', real('Staff')[13]], Sub_Item: CAT.Sub_Item.find(n => n.includes('MagicBall_001_Blue')), Arrow: CAT.Arrow[0] },
};
// 인형 자연 키(scale 1에서 발~머리 px)
function natHeight(doll) { const c = document.createElement('canvas'); c.width = c.height = 600; const x = c.getContext('2d'); doll.play('Idle'); doll.update(0); doll.draw(x, 300, 480, { scale: 1 }); const a = x.getImageData(0, 0, 600, 600).data; let top = 600; for (let y = 0; y < 600 && top === 600; y++) for (let i = 0; i < 600; i++) if (a[(y * 600 + i) * 4 + 3] > 40) { top = y; break; } return 480 - top; }
const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function hero(look, h) {
  const doll = PaperDoll.create(look), sh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; scene.add(sh);
  return { doll, nat: natHeight(doll), h, pos: new THREE.Vector3(), sh, clip: 'Idle', time: 0, flash: 0, kb: 0, faceR: true };
}
const war = hero(LOOKS.war, 1.75), wiz = hero(LOOKS.wiz, 1.7), HEROES = [war, wiz];
const mid = W((X0 + X1) / 2, (Y0 + Y1) / 2), span = (X1 - X0) * CELL;
const P = { war0: mid.clone().add(new THREE.Vector3(-span / 2 + 0.4, 0, 0.6)), wiz0: mid.clone().add(new THREE.Vector3(-span / 2 + 0.2, 0, -0.9)), orc: mid.clone().add(new THREE.Vector3(span / 2 - 1.2, 0, 0)) };
orc.o.position.copy(P.orc);

// ── 카메라 (main.js와 같은 비스듬한 직교) + 연출(흔들림 · 확대)
let VIEW_H = 10;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
const camDir = new THREE.Vector3(1, 1.15, 1.25).normalize(), CAM_D = 30;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, cam));
// 이펙트 빛 캔버스(반 해상도)를 HDR 장면에 더한다 → 블룸이 번지게
const glowCv = document.createElement('canvas'), gx = glowCv.getContext('2d'), glowTex = new THREE.CanvasTexture(glowCv); glowTex.colorSpace = THREE.SRGBColorSpace;
const addGlow = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tG: { value: glowTex }, gain: { value: 1.5 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse, tG; uniform float gain; varying vec2 vUv; void main(){ vec4 b = texture2D(tDiffuse, vUv), g = texture2D(tG, vUv); gl_FragColor = vec4(b.rgb + g.rgb * g.a * gain, b.a); }' });
addGlow.uniforms.tG.value = glowTex; composer.addPass(addGlow); // ShaderPass가 uniform 텍스처를 복제하므로 다시 건다
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM, 0.4, 0.9); composer.addPass(bloom);
composer.addPass(new OutputPass());

const ui = document.getElementById('ui'), ux = ui.getContext('2d');
let CW = 1, CH = 1, DPR = 1;
function resize() {
  DPR = devicePixelRatio || 1; const w = innerWidth, h = innerHeight; CW = Math.round(w * DPR); CH = Math.round(h * DPR);
  renderer.setPixelRatio(DPR); renderer.setSize(w, h); composer.setPixelRatio(DPR); composer.setSize(w, h);
  ui.width = CW; ui.height = CH; glowCv.width = CW >> 1; glowCv.height = CH >> 1; glowTex.dispose();
  const asp = w / h; VIEW_H = Math.min(14, Math.max(7, (X1 - X0 + Y1 - Y0 + 2) * CELL * 1.05 / asp)) / ZM;
  Object.assign(cam, { left: -VIEW_H * asp / 2, right: VIEW_H * asp / 2, top: VIEW_H / 2, bottom: -VIEW_H / 2 }); cam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
const JU = { stop: 0, shake: 0, zt: 9, at: new THREE.Vector3() };
function camera(rdt) {
  JU.shake = Math.max(0, JU.shake - rdt); JU.zt += rdt;
  const env = JU.zt < 0.07 ? JU.zt / 0.07 : Math.max(0, 1 - (JU.zt - 0.07) / 0.4), e2 = env * env * (3 - 2 * env);
  const c = ZM > 1 ? (Q.get('zf') === 'wiz' ? wiz.pos.clone() : war.pos.clone().lerp(orc.pos, 0.3)).setY(0.8) : new THREE.Vector3();
  c.lerp(JU.at, 0.22 * e2);
  const a = JU.shake > 0 ? 0.09 * (JU.shake / 0.25) : 0;
  if (a) c.add(new THREE.Vector3((Math.random() * 2 - 1) * a, 0, (Math.random() * 2 - 1) * a));
  cam.zoom = 1 + 0.08 * e2; cam.updateProjectionMatrix();
  cam.position.copy(camDir).multiplyScalar(CAM_D).add(c); cam.lookAt(c); cam.updateMatrixWorld();
}
const _v = new THREE.Vector3();
const scr = (p, y = 0) => { _v.copy(p); _v.y += y; _v.project(cam); return [(_v.x + 1) / 2 * CW, (1 - _v.y) / 2 * CH]; };
const pxH = (p, h) => scr(p)[1] - scr(p, h)[1];

// ── 이펙트: vfx.js VEC를 그대로 그린다 (단위 = 게임 버퍼 px · 원점 = 발). U = 인형 키에 맞춘 배율 × FXK
const VEC = VFX.VEC, fxs = [];
const U = () => pxH(war.pos, war.h) / 38 * FXK;
function fx(id, at, o = {}) { const V = VEC[id] || CUSTOM[id]; if (!V) return null; const r = { id, V, at, t: 0, dur: o.dur || V.dur, k: o.k || 1, sc: o.sc || 1, ang: o.ang || 0, flip: !!o.flip, seed: Math.random() * 6.283, z: 0, ...o }; fxs.push(r); return r; }
const posOf = at => typeof at === 'function' ? at() : at;
// 트레일러식 큰 빛 고리 · 섬광 (VEC에 없는 것만 따로)
const CUSTOM = {
  ring: { dur: 0.55, draw(c, u, q) { const g = 1 - (1 - u) ** 3, rx = 8 + g * 46, a = u > .5 ? (1 - u) / .5 : 1; c.globalAlpha = a; c.lineWidth = 7 * (1 - u) + 1.5; c.strokeStyle = q.col2 || '#fff1c0'; c.beginPath(); c.ellipse(0, 0, rx, rx * .42, 0, 0, 6.283); c.stroke(); c.lineWidth *= .45; c.strokeStyle = '#ffffff'; c.stroke(); c.globalAlpha = 1; },
    glow(c, u, q) { const g = 1 - (1 - u) ** 3, rx = 8 + g * 46; c.strokeStyle = q.col || 'rgba(255,190,70,1)'; c.globalAlpha = 1 - u; c.lineWidth = 16; c.beginPath(); c.ellipse(0, 0, rx, rx * .42, 0, 0, 6.283); c.stroke(); c.globalAlpha = 1; } },
  flare: { dur: 0.3, draw(c, u) { const s = (1 - u) * 1.2, a = 1 - u; c.globalAlpha = a; c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(0, -16, 40 * s + 4, 2.2 * s + .3, 0, 0, 6.283); c.fill(); c.beginPath(); c.ellipse(0, -16, 2.2 * s + .3, 22 * s + 2, 0, 0, 6.283); c.fill(); c.globalAlpha = 1; },
    glow(c, u) { c.fillStyle = `rgba(255,236,190,${(1 - u).toFixed(2)})`; c.beginPath(); c.arc(0, -16, 26, 0, 6.283); c.fill(); } },
  spark: { dur: 0.3, glow(c, u, q) { c.fillStyle = q.col || `rgba(255,220,150,${(1 - u).toFixed(2)})`; c.globalAlpha = 1 - u; c.beginPath(); c.arc(0, -16, 12, 0, 6.283); c.fill(); c.globalAlpha = 1; }, draw() {} },
};
// 파편: 밝은 조각이 튄다 (빛 층에도 같이)
const shards = [];
function burst(x, y, n, cols, sp) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (.4 + Math.random() * .9); shards.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7 - sp * .5, t: .35 + Math.random() * .35, t0: 0, c: cols[i % cols.length], s: 2 + Math.random() * 3 }); } }
function drawFx(dt) {
  const u0 = U();
  gx.setTransform(1, 0, 0, 1, 0, 0); gx.clearRect(0, 0, glowCv.width, glowCv.height);
  for (let i = fxs.length - 1; i >= 0; i--) {
    const q = fxs[i]; q.t += dt * q.k;
    if (q.then && q.t >= q.thenAt) { const g = q.then; q.then = null; g(); }
    if (q.t >= q.dur) { fxs.splice(i, 1); continue; }
    const [x, y] = posOf(q.at), u = Math.min(1, q.t / q.dur), s = u0 * q.sc;
    if (q.V.glow) { gx.save(); gx.translate(x / 2, y / 2); gx.scale(s / 2, s / 2); if (q.ang) gx.rotate(q.ang); if (q.flip) gx.scale(-1, 1); gx.filter = `blur(${Math.round(s * 1.5)}px)`; try { q.V.glow(gx, u, q); } catch (e) {} gx.restore(); }
    ux.save(); ux.translate(x, y); ux.scale(s, s); if (q.ang) ux.rotate(q.ang); if (q.flip) ux.scale(-1, 1); ux.lineJoin = 'round'; ux.lineCap = 'round';
    try { q.V.draw(ux, u, q, q.t); } catch (e) { console.error(q.id, e); fxs.splice(i, 1); } ux.restore();
  }
  ux.save(); gx.save(); gx.filter = 'blur(4px)';
  for (let i = shards.length - 1; i >= 0; i--) { const p = shards[i]; p.t -= dt; if (p.t <= 0) { shards.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt * DPR; const s = p.s * DPR * Math.min(1, p.t / .2);
    ux.fillStyle = '#1d1418'; ux.beginPath(); ux.arc(p.x, p.y, s + 1.5 * DPR, 0, 6.283); ux.fill(); ux.fillStyle = p.c; ux.beginPath(); ux.arc(p.x, p.y, s, 0, 6.283); ux.fill();
    gx.fillStyle = p.c; gx.beginPath(); gx.arc(p.x / 2, p.y / 2, s * 1.5, 0, 6.283); gx.fill(); }
  ux.restore(); gx.restore();
  glowTex.needsUpdate = true;
  // 빛 번짐을 인형 위에도 살짝 (화면 더하기)
  ux.save(); ux.globalCompositeOperation = 'lighter'; ux.globalAlpha = 0.3; ux.drawImage(glowCv, 0, 0, CW, CH); ux.restore();
}

// ── 데미지 숫자: 굵은 외곽선 큰 글자 · 치명타는 크게 + 느낌표 · 튀어 오름
const nums = [];
const NUMF = '"Arial Black","Segoe UI Black","Noto Sans KR","DejaVu Sans",sans-serif';
function num(p, h, s, kind) { const [x, y] = scr(p, h + 0.1); let yy = y; const big = kind === 'crit'; for (let g = 0; g < 4 && nums.some(n => Math.abs(n.x - x) < 60 * DPR && Math.abs(n.y - yy) < (big ? 48 : 34) * DPR && n.t < .5); g++) yy -= (big ? 40 : 30) * DPR; nums.push({ x: x + (Math.random() * 2 - 1) * 10 * DPR, y: yy, s, kind, t: 0, rot: big ? (Math.random() * 2 - 1) * .12 : 0 }); }
const NUMC = { hit: ['#ffffff', '#ffe2b8'], crit: ['#fff6b0', '#ff9a1a'], hurt: ['#ffb0a0', '#ff3a2a'] };
function drawNums(dt) {
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = nums[i]; n.t += dt; const L = n.kind === 'crit' ? 1.05 : 0.85; if (n.t >= L) { nums.splice(i, 1); continue; }
    const q = n.t / L, big = n.kind === 'crit', base = (big ? 52 : 34) * DPR * (pxH(war.pos, war.h) / (150 * DPR)) ** .5;
    const pop = n.t < .08 ? 1 + 0.9 * (1 - n.t / .08) : n.t < .18 ? 1 + 0.12 * Math.sin((n.t - .08) / .1 * Math.PI) : 1;
    const rise = (1 - (1 - Math.min(1, n.t / .3)) ** 3) * 38 * DPR + q * 14 * DPR, a = q > .75 ? (1 - q) / .25 : 1;
    ux.save(); ux.translate(n.x, n.y - rise); ux.rotate(n.rot); ux.scale(pop, pop); ux.globalAlpha = a;
    ux.font = `900 ${Math.round(base)}px ${NUMF}`; ux.textAlign = 'center'; ux.textBaseline = 'alphabetic'; ux.lineJoin = 'round';
    ux.lineWidth = base * .26; ux.strokeStyle = '#140c14'; ux.strokeText(n.s, 0, base * .1); ux.strokeText(n.s, 0, 0);
    const [c0, c1] = NUMC[n.kind], g = ux.createLinearGradient(0, -base * .8, 0, 0); g.addColorStop(0, c0); g.addColorStop(1, c1); ux.fillStyle = g; ux.fillText(n.s, 0, 0);
    if (big && n.t < .2) { ux.globalCompositeOperation = 'lighter'; ux.globalAlpha = (1 - n.t / .2) * .8; ux.fillStyle = '#fff4c0'; ux.fillText(n.s, 0, 0); }
    ux.restore();
  }
}

// ── 맞음 (main.js hit 흐름): 맞은 자리 이펙트 + 파편 + 깜빡임 + 숫자, 치명타는 히트 스톱 · 흔들림 · 확대
const footOf = a => () => { const [x, y] = scr(a.pos); return [x, y]; };
function hit(tg, from, dmg, crit) {
  const [fx0] = scr(from.pos), [tx] = scr(tg.pos), flip = fx0 > tx, at = footOf(tg), isOrc = tg === orc;
  fx(crit ? 'impacts/crit-hit' : 'impacts/hit-spark', at, { flip, sc: crit ? 1.25 : 1.1 });
  fx('spark', at, { sc: crit ? 1.6 : 1.1 });
  const [cx, cy] = scr(tg.pos, tg.h * 0.55);
  burst(cx, cy, crit ? 26 : 12, isOrc ? ['#fffbe0', '#ffd25a', '#ff9a3a'] : ['#ff5a4a', '#ffb0a0', '#ffffff'], (crit ? 520 : 340) * DPR);
  if (crit) { fx('ring', at, { sc: 1.15 }); fx('flare', at, { sc: 1.3 }); fx('holy/sunburst', at, { sc: 0.75, k: 1.4 }); }
  tg.flash = 0.1; if (!isOrc) tg.kb = 1;
  num(tg.pos, tg.h, crit ? dmg + '!' : '' + dmg, isOrc ? (crit ? 'crit' : 'hit') : 'hurt');
  if (crit && JUICE) { JU.stop = 0.06; JU.shake = 0.25; JU.zt = 0; JU.at.copy(tg.pos); }
}

// ── 장면 흐름 (main.js stage + EV): 달려가서 → 싸움(전사 근접 · 마법사 마법 탄 · 오크 반격) → 오크 쓰러짐
const PERIOD = 8, FIGHT0 = 2.2, FIGHT1 = 6.2, WAR_P = 0.95, WAR_A = 0.6, WIZ_P = 1.7, WIZ_A = 0.75;
let swings = 0, lastWar = -1, lastWiz = -1, dead = false;
function stage(t) {
  const go = Math.min(1, t / FIGHT0);
  const wT = P.orc.clone().add(new THREE.Vector3(-1.3, 0, 0.75)), zT = P.orc.clone().add(new THREE.Vector3(-3.8, 0, -0.9));
  war.pos.lerpVectors(P.war0, wT, go); wiz.pos.lerpVectors(P.wiz0, zT, Math.min(1, go * 1.4));
  orc.o.rotation.y = Math.atan2(war.pos.x - orc.pos.x, war.pos.z - orc.pos.z);
  for (const h of HEROES) { h.faceR = scr(orc.pos)[0] > scr(h.pos)[0]; }
  if (t < FIGHT0) { war.clip = 'Run'; war.time = t % PaperDoll.anims.Run.len; wiz.clip = go * 1.4 < 1 ? 'Run' : 'Idle'; wiz.time = t % (wiz.clip === 'Run' ? PaperDoll.anims.Run.len : 1.83); orc.play('Walk'); return; }
  if (t >= FIGHT1) { war.clip = wiz.clip = 'Victory'; war.time = (t - FIGHT1) % 1.33; wiz.time = (t - FIGHT1 + .3) % 1.33; orc.play('Death', true);
    if (!dead) { dead = true; const at = footOf(orc); fx('explosions/small-explosion', at, { sc: 2.2 }); fx('ring', at, { sc: 2, col: 'rgba(255,140,60,1)' }); if (JUICE) { JU.shake = 0.2; } } return; }
  orc.play('Weapon');
  // 전사: 게임 minidoll pose와 같이 Attack 곡선 .55 + lq·.85 구간
  const tw = t - FIGHT0, nW = Math.floor(tw / WAR_P), pw = (tw % WAR_P) / WAR_A;
  if (pw < 1) { war.clip = 'Attack'; war.time = .55 + pw * .85; } else { war.clip = 'Idle'; war.time = (tw * .9) % 1.83; }
  if (pw >= .42 && lastWar !== nW) { lastWar = nW; const c = ++swings % 3 === 2, [ax] = scr(war.pos), [bx] = scr(orc.pos);
    fx(c ? 'melee/heavy-cleave' : 'melee/sword-slash', footOf(war), { flip: bx < ax, sc: c ? 1.5 : 1.25 });
    setTimeout0(0.07, () => hit(orc, war, c ? 24 + (Math.random() * 6 | 0) : 9 + (Math.random() * 6 | 0), c)); }
  // 마법사: Skill 곡선 .3 + lq·.7, 중간에 마법 탄
  const tz = t - FIGHT0 - 0.4, nZ = Math.floor(tz / WIZ_P), pz = tz < 0 ? 9 : (tz % WIZ_P) / WIZ_A;
  if (pz < 1) { wiz.clip = 'Skill'; wiz.time = .3 + pz * .7; } else { wiz.clip = 'Idle'; wiz.time = (t * .9 + .5) % 1.83; }
  if (pz >= .55 && pz < 1 && lastWiz !== nZ) { lastWiz = nZ; const [ax, ay] = scr(wiz.pos, wiz.h * .55), [bx, by] = scr(orc.pos, orc.h * .55), s = U() * 1.3, FLY = .42;
    fx('spark', [ax, ay + 16 * s], { sc: 1.6, col: 'rgba(170,140,255,1)' });
    fx('projectiles/magic-missile', [ax, ay], { ang: Math.atan2(by - ay, bx - ax), reach: Math.hypot(bx - ax, by - ay) / s, sc: 1.3, dur: .6, k: .82 * .6 / FLY,
      then: () => { const at = footOf(orc); fx('arcane/mana-burst', at, { sc: 1.3 }); fx('ring', at, { sc: 1.1, col: 'rgba(170,130,255,1)', col2: '#e8dcff' }); hit(orc, wiz, 6 + (Math.random() * 5 | 0), false); }, thenAt: .82 * .6 }); }
}
// 게임 시간(히트 스톱 동안 멈춤) 기준 지연 실행
const later = [];
function setTimeout0(s, f) { later.push({ s, f }); }
const EV = [ // 오크 반격 (main.js EV): Weapon 동작 비율
  [orc, 'Weapon', 0.38, () => { const [ax] = scr(orc.pos), [bx] = scr(war.pos); fx('melee/sword-slash', footOf(orc), { flip: bx < ax, sc: 1.5, pal: true }); }],
  [orc, 'Weapon', 0.5, () => hit(war, orc, 5 + (Math.random() * 5 | 0), false)],
];
const prevT = new Map();
function events(tLoop) {
  const fight = tLoop >= FIGHT0 && tLoop < FIGHT1;
  for (const e of EV) {
    const [a, n, fr, go] = e, ac = a.A[n]; if (!ac) continue;
    const d = ac.getClip().duration, cur = ac.isRunning() ? ac.time : -1, pv = prevT.get(e) ?? -1; prevT.set(e, cur);
    if (!fight || cur < 0 || pv < 0) continue;
    const at = fr * d; if ((pv < at && cur >= at) || (cur < pv && (pv < at || cur >= at))) go();
  }
}

// ── 인형 그리기: 발 위치 투영 · 깊이 순서 · 맞으면 흰 깜빡임 + 밀림
const tmp = document.createElement('canvas'), tx = tmp.getContext('2d');
function drawHeroes(dt) {
  for (const h of HEROES) { h.sh.position.set(h.pos.x, 0.02, h.pos.z); }
  const list = HEROES.map(h => ({ h, p: scr(h.pos) })).sort((a, b) => a.p[1] - b.p[1]);
  for (const { h, p } of list) {
    const d = h.doll; d.play(h.clip, { once: false }); d.update(h.time);
    const sc = pxH(h.pos, h.h) / h.nat, kb = h.kb > 0 ? h.kb * 14 * DPR * (h.faceR ? -1 : 1) : 0; h.kb = Math.max(0, h.kb - dt * 6);
    const x = p[0] + kb, y = p[1];
    if (h.flash > 0) {
      const bw = Math.ceil(h.nat * sc * 2.4), bh = Math.ceil(h.nat * sc * 1.5); tmp.width = bw; tmp.height = bh;
      d.draw(tx, bw / 2, bh - 4, { scale: sc, flip: !h.faceR }); tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-atop'; tx.fillStyle = 'rgba(255,255,255,.85)'; tx.fillRect(0, 0, bw, bh); tx.globalCompositeOperation = 'source-over';
      ux.drawImage(tmp, x - bw / 2, y - bh + 4);
    } else d.draw(ux, x, y, { scale: sc, flip: !h.faceR });
    h.flash -= dt;
  }
}

// ── 루프
const clock = new THREE.Clock(), fpsEl = document.getElementById('fps');
let T = +Q.get('t0') || 0, acc = 0, nF = 0, last = performance.now();
window.__ft = { n: 0, sum: 0, cpu: 0 };
function frame() {
  const now = performance.now(), rdt = window.__pause ? 0 : Math.min(0.05, clock.getDelta());
  let dt = rdt; if (JU.stop > 0) { JU.stop -= rdt; dt = 0; }
  T += dt; const tLoop = T % PERIOD; window.__tl = tLoop;
  if (tLoop < dt) { swings = 0; lastWar = lastWiz = -1; dead = false; orc.cur = null; orc.mix.stopAllAction(); }
  for (let i = later.length - 1; i >= 0; i--) { const l = later[i]; l.s -= dt; if (l.s <= 0) { later.splice(i, 1); l.f(); } }
  stage(tLoop); orc.mix.update(dt); flicker(T); orcFlash(dt); camera(rdt); events(tLoop);
  ux.setTransform(1, 0, 0, 1, 0, 0); ux.clearRect(0, 0, CW, CH);
  drawHeroes(dt); drawFx(dt); drawNums(rdt);
  composer.render(rdt);
  const c1 = performance.now() - now, iv = now - last; last = now;
  if (T > 1) { const F = window.__ft; F.n++; F.sum += iv; F.cpu += c1; }
  acc += iv; nF++; if (acc > 500) { fpsEl.textContent = `${Math.round(nF * 1000 / acc)} · ${(acc / nF).toFixed(1)}ms · ${CW}×${CH}`; acc = 0; nF = 0; }
  requestAnimationFrame(frame);
}
window.__hd = { war, wiz, orc, fxs, nums, JU };
requestAnimationFrame(frame);
