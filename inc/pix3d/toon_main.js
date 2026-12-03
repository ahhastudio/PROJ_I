// pix3d 툰 시험: main.js의 방 · 영웅(Universal Base) · 오크 · 동작 흐름 + hd_main.js의 선 그림 이펙트 · HD 숫자 · 연출을 전체 해상도로.
// 툰: 받은 빛을 BAND 단계로 끊고(경계는 화면 1px 부드럽게), 어두운 단은 남보라로 색을 튼다 · 캐릭터는 횃불 쪽 가장자리 빛
// 색: 던전 재질을 우리 색으로 다시 칠함(Quaternius 재질은 단색) · 외곽선: 깊이 · 노멀 패스로 물체 바깥은 그 물체 색의 어두운 톤, 꺾인 면은 옅게
// ?band=3 (0 끔) · ?shade=1 · ?rim=1 · ?ink=1 (0 끔) · ?cr=0.5 · ?recol=0 · ?bloom= · ?juice=0 · ?hero= · ?seed= · ?t0= · ?zm=
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { clone as skClone } from './lib/utils/SkeletonUtils.js';
import { EffectComposer } from './lib/postprocessing/EffectComposer.js';
import { RenderPass } from './lib/postprocessing/RenderPass.js';
import { ShaderPass } from './lib/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from './lib/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './lib/postprocessing/OutputPass.js';

const Q = new URLSearchParams(location.search), num0 = (k, d) => Q.has(k) ? +Q.get(k) : d;
const SEED0 = +Q.get('seed') || 1, JUICE = Q.get('juice') !== '0', BLOOM = num0('bloom', 0.55), FXK = num0('fxk', 1.15), ZM = Math.max(0.4, +Q.get('zm') || 1);
const BAND = num0('band', 3), SHADE = num0('shade', 1), RIM = num0('rim', 1), INK = num0('ink', 1), CR = num0('cr', 0.5), RECOL = Q.get('recol') !== '0';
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

// ── three: 전체 해상도 · ACES · 블룸
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0912);
scene.add(new THREE.HemisphereLight(0x7080c8, 0x1c1628, 0.6));
const sun = new THREE.DirectionalLight(0xa0b0ff, 0.4); sun.position.set(5, 14, 9); scene.add(sun, sun.target);

const loader = new GLTFLoader(), load = f => new Promise((ok, no) => loader.load('assets/q3d/' + f, ok, undefined, no));
const [DG, HM, HF, ORC] = await Promise.all(['dungeon.glb', 'hero_m.glb', 'hero_f.glb', 'Orc.glb'].map(load));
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
      if (d.kind === 'locked') { const b = piece('Arch_bars', e, ROT[s], 0.62, 0.58 * low); b.scale.z = 5; b.traverse(m => { if (m.isMesh) m.material = new THREE.MeshStandardMaterial({ name: 'Bars', color: 0x9a9aa8 }); }); }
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
  const L = new THREE.PointLight(0xff9a40, 13, 9, 2); L.position.copy(top).addScaledVector(nrm, 0.5); L.position.y -= 0.1;
  if (shadow) { L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.camera.near = 0.1; L.shadow.camera.far = 9; L.shadow.bias = -0.003; L.shadow.normalBias = 0.03; }
  scene.add(L); TORCH.push({ L, base: L.intensity });
};
const nN = Math.max(2, Math.min(3, Math.round((X1 - X0 + 1) / 2.4))), nW = Math.max(1, Math.min(2, Math.round((Y1 - Y0 + 1) / 2.6)));
const pickN = spread(slotsN, nN), pickW = spread(slotsW, nW), midN = pickN[Math.floor(pickN.length / 2)];
for (const x of pickN) torchAt([x, Y0], new THREE.Vector3(0, 0, 1), Math.PI, x === midN);
for (const y of pickW) torchAt([X0, y], new THREE.Vector3(1, 0, 0), -Math.PI / 2, false);
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function flicker(t) { TORCH.forEach((q, i) => { q.L.intensity = q.base * (1 + 0.05 * Math.sin(t * 8 + i * 2.1) + 0.03 * (hash(Math.floor(t * 10) * 7 + i * 13) * 2 - 1)); }); }

// ── 툰 음영: 램버트가 모은 빛을 알베도로 나눠 조도만 끊는다
const SHC = new THREE.Color(0.42, 0.5, 1.0).lerp(new THREE.Color(1, 1, 1), 1 - SHADE); // 어두운 단의 색 (남보라)
const KEYC = new THREE.Color(0.75, 0.72, 0.85).multiplyScalar(num0('key', 1)); // 캐릭터만 받는 키 라이트 (방 조명과 무관하게 몸이 읽히게)
const v3 = c => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
function toon(mat, char) {
  const B = BAND.toFixed(1);
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
    { vec3 dc = max(diffuseColor.rgb, vec3(1e-3)), irr = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / dc;
      ${char ? `irr += ${v3(KEYC)} * (.35 + max(dot(normal, normalize(vec3(-.45, .6, .65))), 0.));` : ''}
      float L = max(irr.r, max(irr.g, irr.b)); vec3 hue = L > 1e-4 ? irr / L : vec3(1.);
      float g = pow(L, 1. / 2.2), q = g;
      ${BAND > 0 ? `{ float x = g * ${B}, w = fwidth(x) * .75; q = (floor(x) + smoothstep(.5 - w, .5 + w, fract(x))) / ${B}; q = max(q, .45 / ${B}); }` : ''}
      vec3 tint = mix(${v3(SHC)}, vec3(1.), smoothstep(.15, .75, q));
      reflectedLight.directDiffuse = dc * hue * tint * pow(q, 2.2) + dc * ${v3(SHC)} * .035;
      reflectedLight.indirectDiffuse = vec3(0.);
      ${char ? `{ float rim = 1. - max(normal.z, 0.), side = dot(normalize(normal.xy + 1e-4), normalize(vec2(-.55, .83)));
        reflectedLight.directDiffuse += vec3(1., .72, .42) * ${(0.55 * RIM).toFixed(2)} * smoothstep(.52, .58, rim) * smoothstep(-.1, .3, side) * (.4 + .6 * dc / max(max(dc.r, dc.g), dc.b)); }` : ''} }`);
  };
  mat.customProgramCacheKey = () => 'toon' + char;
  return mat;
}

// 우리 색: 차가운 청회색 돌 · 남색 바닥 · 붉은 갈색 나무 · 놋쇠 (횃불 주황과 보색)
const RECOLOR = { Wall_Dark: 0x4a5866, Wall_Medium: 0x3e4a58, Wall_Highlights: 0x64767f, Grey_Floor: 0x3a3f56, DarkGrey_Floor: 0x2b2d40, Marble: 0x8e94a8, Statue: 0x6a7080,
  Wood: 0x8a4e30, DarkWood: 0x56302a, LightWood: 0xa86a3a, Metal: 0x4c526a, DarkMetal: 0x2c2e3e, Iron: 0x5a3a36, Steel: 0x9aa4b8, LightSteel: 0xb8c2d4, DarkSteel: 0x6a6a68,
  Gold: 0xe0aa44, Bag: 0x9a7048, Thread: 0x3a4a9a, Main: 0xa83a40, Bone: 0xe8d8b4, Ceramic: 0x8a5a44, Cobweb: 0xd8dce8, Bars: 0x9aa0b4 };
const conv = new Map();
scene.traverse(m => {
  if (!m.isMesh) return;
  const f = s => {
    const key = s.uuid + !!m.userData.torch;
    if (!conv.has(key)) {
      const nm = (s.name || '').replace(/\.\d+$/, ''), col = RECOL && RECOLOR[nm] != null ? new THREE.Color(RECOLOR[nm]) : s.color.clone().multiplyScalar(RECOL ? 1.6 : 1);
      const t = toon(new THREE.MeshLambertMaterial({ color: col, map: s.map, transparent: s.transparent, alphaTest: s.alphaTest, side: s.side }), false);
      if (m.userData.torch) { t.emissive = new THREE.Color(0xff9a3a); t.emissiveIntensity = 2.6; }
      conv.set(key, t);
    }
    return conv.get(key);
  };
  m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material);
});

// ── 영웅 (main.js 그대로): Universal Base 몸 + 판타지 옷 부위 + 머리 모양 — ?hero= 조합 씨앗
const HERO0 = +Q.get('hero') || 1;
const rngOf = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const SKIN = [0xfff0e4, 0xf2d6c0, 0xd9a882, 0xa8714e, 0x6e4630], HAIRC = [0x1c1612, 0x3a2416, 0x6a4022, 0x9a4a22, 0xd8b060, 0xb8b0a8, 0xf0ece4];
const CLOTH = { war: [null, 0x9a2a22, 0x2c4a8a, 0x4a5a2a, 0x6a6a72], wiz: [null, 0x2a2a8a, 0x5a2a8a, 0x8a1a2a, 0xd8d0c0, 0x1a5a5a] };
function heroLook(seed, cls) {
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
  o.getObjectByName('W_Staff')?.rotateX(Math.PI);
  return { scene: o, animations: src.animations, look };
}
const clothTint = (c, col) => { const t = new THREE.Color(col), v = v3(t), prev = c.onBeforeCompile;
  c.onBeforeCompile = sh => { prev?.call(c, sh); const mx = e => `{ float l = dot(${e}, vec3(.3, .59, .11)); ${e} = mix(${e}, l * ${v} * 3.2, .85); }`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${mx('diffuseColor.rgb')}`); };
  c.customProgramCacheKey = () => 'tint' + v; };

// 배우: 재질을 배우마다 툰 램버트로 (피부 · 머리 · 옷 색) + 맞으면 흰 깜빡임
const WHITE = new THREE.Color(1.4, 1.4, 1.4);
function actor(gltf, h, look) {
  const o = gltf.scene, mats = [];
  o.traverse(m => { if (!m.isMesh) return; m.castShadow = true; m.frustumCulled = false;
    const cv = s => { const role = (s.name || '').split('.')[0];
      const c = toon(new THREE.MeshLambertMaterial({ name: s.name, color: s.color.clone(), map: s.map, transparent: s.transparent, alphaTest: s.alphaTest, side: s.side }), true);
      if (look && (role === 'skin' || role === 'hair')) { c.color.multiply(new THREE.Color(role === 'skin' ? look.skin : look.hairC)); if (role === 'hair') c.color.multiplyScalar(1.6); }
      if (look && look.tint[role]) clothTint(c, look.tint[role]);
      c.emissive = new THREE.Color(0, 0, 0); mats.push({ m: c, em: c.map }); return c; };
    m.material = Array.isArray(m.material) ? m.material.map(cv) : cv(m.material); });
  const mix = new THREE.AnimationMixer(o), A = {}; for (const c of gltf.animations) A[c.name] = mix.clipAction(c);
  A.Idle?.play(); mix.update(0); o.updateMatrixWorld(true); let top = 0; const v = new THREE.Vector3();
  o.traverse(b => { if (b.isBone) top = Math.max(top, b.getWorldPosition(v).y); }); A.Idle?.stop();
  o.scale.multiplyScalar(h * 0.9 / top); scene.add(o);
  const me = { o, mix, A, cur: null, h, flash: 0, mats, pos: o.position, look };
  me.play = (n, once) => { const a = A[n]; if (!a || me.cur === a) return; a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play(); if (me.cur) me.cur.crossFadeTo(a, 0.15, false); me.cur = a; };
  return me;
}
function applyFlash(a, dt) { const on = a.flash > 0; a.flash -= dt; for (const q of a.mats) { q.m.emissive.copy(on ? WHITE : new THREE.Color(0, 0, 0)); q.m.emissiveMap = on ? q.em : null; if (q.m._on !== on) { q.m._on = on; q.m.needsUpdate = true; } } }
const LOOK = { war: heroLook(HERO0, 'war'), wiz: heroLook(HERO0, 'wiz') }, hsz = l => 1.85 * (l.sex === 'f' ? 0.96 : 1);
const war = actor(buildHero(LOOK.war, 'war'), hsz(LOOK.war), LOOK.war), wiz = actor(buildHero(LOOK.wiz, 'wiz'), hsz(LOOK.wiz), LOOK.wiz), orc = actor(ORC, 1.7), ACT = [war, wiz, orc];
if (wiz.A.Spell) wiz.A.Spell.timeScale = 0.55;
const mid = W((X0 + X1) / 2, (Y0 + Y1) / 2), span = (X1 - X0) * CELL;
const P = { war0: mid.clone().add(new THREE.Vector3(-span / 2 + 0.4, 0, 0.6)), wiz0: mid.clone().add(new THREE.Vector3(-span / 2 + 0.2, 0, -0.9)), orc: mid.clone().add(new THREE.Vector3(span / 2 - 1.2, 0, 0)) };

// ── 카메라 + 합성: 장면 → 외곽선 → 블룸 → 출력
let VIEW_H = 10;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
const camDir = new THREE.Vector3(1, 1.15, 1.25).normalize(), CAM_D = 30;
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
        sil = max(sil, smoothstep(.12, .3, dd));                       // 이웃이 멀다 → 이 픽셀은 앞 물체의 바깥 줄
        if (abs(dd) < .12) cre = max(cre, smoothstep(.55, .8, 1. - dot(n, N(vUv + o)))); // 꺾인 면
      }
      if (d > far * .999) sil = cre = 0.;
      vec3 ink = c.rgb * vec3(.16, .12, .22) + vec3(.002, .001, .006);  // 그 물체 색의 어두운 톤 (보라 쪽)
      c.rgb = mix(c.rgb, ink, max(sil, cre * cr));
      gl_FragColor = c;
    }` });
if (INK > 0) composer.addPass(inkPass);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM, 0.4, 0.9));
composer.addPass(new OutputPass());

const ui = document.getElementById('ui'), ux = ui.getContext('2d');
let CW = 1, CH = 1, DPR = 1;
function resize() {
  DPR = devicePixelRatio || 1; const w = innerWidth, h = innerHeight; CW = Math.round(w * DPR); CH = Math.round(h * DPR);
  renderer.setPixelRatio(DPR); renderer.setSize(w, h); composer.setPixelRatio(DPR); composer.setSize(w, h);
  ui.width = CW; ui.height = CH;
  rtN?.dispose(); rtN = new THREE.WebGLRenderTarget(CW, CH, { depthTexture: new THREE.DepthTexture(CW, CH) });
  const U = inkPass.uniforms; U.tN.value = rtN.texture; U.tD.value = rtN.depthTexture; U.px.value.set(Math.max(1, Math.round(DPR * 1.3)) / CW, Math.max(1, Math.round(DPR * 1.3)) / CH);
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

// ── 3D 이펙트: 장면 안의 물체라 툰 외곽선(깊이 · 노멀 패스)을 같이 받는다. 투명도로 사라지지 않고 줄어들며 사라짐(딱 끊기는 면)
// 빛나는 것은 단색 MeshBasic(HDR 배수 → 블룸), 연기는 툰 램버트. 맞는 순간 빛은 미리 만든 PointLight 셋을 돌려 쓴다(빛 개수가 바뀌면 셰이더를 다시 짓기 때문)
const FX3 = [], glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
const LPOOL = Array.from({ length: 3 }, () => { const L = new THREE.PointLight(0xffffff, 0, 4.5, 2); scene.add(L); return { L, t: 1, dur: 1, k: 0 }; });
let lpi = 0;
function flash(p, col, k, dur = 0.18) { const q = LPOOL[lpi++ % LPOOL.length]; q.L.position.copy(p); q.L.color.set(col); Object.assign(q, { t: 0, dur, k }); return q; }
function addFx(obj, dur, upd) { scene.add(obj); const q = { obj, t: 0, dur, upd }; FX3.push(q); upd(0, 0, q); return q; }
function tickFx(dt) {
  for (let i = FX3.length - 1; i >= 0; i--) { const q = FX3[i]; q.t += dt; const u = q.t / q.dur;
    if (u >= 1) { scene.remove(q.obj); q.obj.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose?.(); } }); FX3.splice(i, 1); continue; }
    q.upd(u, dt, q); }
  for (const q of LPOOL) { q.t += dt; const u = Math.min(1, q.t / q.dur); q.L.intensity = q.k * (1 - u) * (1 - u); }
}
const ease = u => 1 - (1 - u) ** 3;
// 칼질: 공격자 가슴 높이의 초승달 띠 — 앞에서부터 펼쳐지고(0~35%) 얇아지며 사라짐. 바깥 색 띠 + 안쪽 흰 띠
function arcGeo(R, w, span, rev, thin) {
  const N = 28, pos = [], idx = [], n = Math.max(1, Math.round(N * rev));
  for (let i = 0; i <= n; i++) { const t = i / N, a = -span / 2 + span * t, ww = w * Math.sin(Math.PI * t) ** 0.7 * thin + 0.004;
    pos.push(Math.cos(a) * R, 0, Math.sin(a) * R, Math.cos(a) * (R - ww), 0, Math.sin(a) * (R - ww)); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
function slash(from, to, o = {}) {
  const grp = new THREE.Group(), d = to.pos.clone().sub(from.pos), big = o.big ? 1.3 : 1;
  grp.position.copy(from.pos).addScaledVector(d.clone().setY(0).normalize(), 0.25 * big); grp.position.y = from.h * 0.5;
  grp.rotation.order = 'YXZ'; grp.rotation.y = Math.atan2(-d.z, d.x); grp.rotation.x = o.tilt ?? 0.45;
  const outer = new THREE.Mesh(new THREE.BufferGeometry(), glow(o.col || 0x8ad4ff, 2.2)), inner = new THREE.Mesh(new THREE.BufferGeometry(), glow(o.core || 0xffffff, 3));
  inner.position.y = 0.012; grp.add(outer, inner);
  addFx(grp, 0.3, u => { const rev = u < .35 ? ease(u / .35) : 1, thin = u < .35 ? 1 : 1 - ease((u - .35) / .65);
    outer.geometry.dispose(); outer.geometry = arcGeo(1.05 * big, 0.42 * big, 2.3, rev, thin);
    inner.geometry.dispose(); inner.geometry = arcGeo(0.98 * big, 0.2 * big, 2.3, rev, thin); });
}
// 별 섬광: 카메라를 보는 4각(치명타 8각) 별 — 0.04초에 커지고 줄어들며 돈다
function starGeo(n, inner) { const sh = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? inner : 1; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(sh); }
function star(p, sz, col, n = 4) {
  const grp = new THREE.Group(), back = new THREE.Mesh(starGeo(n, 0.3), glow(col, 2.2)), front = new THREE.Mesh(starGeo(n, 0.22), glow(0xffffff, 3.2));
  front.scale.setScalar(0.6); front.position.z = 0.01; grp.add(back, front); grp.position.copy(p); const r0 = Math.random() * 0.6;
  addFx(grp, 0.18, u => { grp.quaternion.copy(cam.quaternion); grp.rotateZ(r0 + u * 0.8); grp.scale.setScalar(sz * (u < .2 ? ease(u / .2) : 1 - ease((u - .2) / .8)) + 1e-3); });
}
// 조각: 길쭉한 팔면체가 튀고 떨어지며 줄어듦
const OCT = new THREE.OctahedronGeometry(1, 0);
function shards(p, n, cols, sp, away) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(OCT.clone(), glow(cols[i % cols.length], 2.4)), v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 1.2 + 0.2, Math.random() * 2 - 1).normalize();
    if (away) v.addScaledVector(away, 0.9).normalize(); v.multiplyScalar(sp * (0.45 + Math.random() * 0.8)); m.position.copy(p); const s0 = 0.035 + Math.random() * 0.03;
    addFx(m, 0.32 + Math.random() * 0.25, (u, dt) => { m.position.addScaledVector(v, dt); v.y -= 14 * dt; m.lookAt(m.position.clone().add(v)); const s = s0 * (1 - u); m.scale.set(s, s, s * 3.2); });
  }
}
// 바닥 고리: 넓어지며 얇아짐
function ring(at, r1, col, k = 2.4, dur = 0.45) {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), glow(col, k)); m.rotation.x = -Math.PI / 2; m.position.set(at.x, 0.06, at.z);
  addFx(m, dur, u => { const r = 0.2 + ease(u) * r1, w = 0.16 * (1 - u) + 0.01; m.geometry.dispose(); m.geometry = new THREE.RingGeometry(Math.max(0.01, r - w), r, 40); });
}
// 연기: 툰 음영을 받는 낮은 다면체 덩어리 — 부풀었다 줄어들며 떠오름
const smokeMat = toon(new THREE.MeshLambertMaterial({ color: 0x5a5470 }), false);
function smoke(at, n, rad) {
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), smokeMat), a = i / n * 6.283 + Math.random(), r = rad * (0.4 + Math.random() * 0.6), s0 = 0.22 + Math.random() * 0.2;
    m.position.set(at.x + Math.cos(a) * r * 0.4, 0.2, at.z + Math.sin(a) * r * 0.4); const v = new THREE.Vector3(Math.cos(a) * r, 0.5 + Math.random() * 0.6, Math.sin(a) * r);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    addFx(m, 0.7 + Math.random() * 0.3, (u, dt) => { m.position.addScaledVector(v, dt * (1 - u)); m.scale.setScalar(s0 * (u < .25 ? ease(u / .25) : 1 - ease((u - .25) / .75) * 0.999)); }); }
}
smokeMat.dispose = () => {}; // 공용 재질은 버리지 않는다
// 마법 탄: 흰 속 + 보라 껍질 구슬, 꼬리 방울을 떨구며 날아가고 보라 빛이 따라감
function missile(from, to, fly, then) {
  const grp = new THREE.Group(), core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), glow(0xffffff, 3)), shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), glow(0x9a6cff, 2.2));
  grp.add(core, shell); const a = from.pos.clone().setY(from.h * 0.6), b = to.pos.clone().setY(to.h * 0.55), L = flash(a, 0x9a6cff, 9, fly + 0.1); let tr = 0;
  addFx(grp, fly, (u, dt) => { grp.position.lerpVectors(a, b, u); grp.position.y += Math.sin(u * Math.PI) * 0.5; shell.rotation.set(u * 9, u * 7, 0); L.L.position.copy(grp.position); L.t = 0; L.dur = 0.25;
    if ((tr += dt) > 0.025) { tr = 0; const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), glow(0x7a50e8, 2)), p = grp.position.clone(), s0 = 0.09; m.position.copy(p); addFx(m, 0.22, uu => m.scale.setScalar(s0 * (1 - uu) + 1e-3)); }
    if (u > 0.97 && then) { const f = then; then = null; f(); } });
}

// ── 데미지 숫자 (hd_main.js 그대로)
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

// ── 맞음: 별 섬광 + 조각 + 순간 빛 + 깜빡임 + 숫자, 치명타는 바닥 고리 · 8각 별 + 히트 스톱 · 흔들림 · 확대
function hit(tg, from, dmg, crit, col) {
  const isOrc = tg === orc, away = tg.pos.clone().sub(from.pos).setY(0).normalize(), p = tg.pos.clone().setY(tg.h * 0.55).addScaledVector(away, -0.25);
  const cols = isOrc ? [0xfff4c0, 0xffc040, 0xff8a30] : [0xff4a3a, 0xffa090, 0xffffff];
  star(p, crit ? 0.75 : 0.45, col || (isOrc ? 0xffc850 : 0xff5040), crit ? 8 : 4);
  shards(p, crit ? 16 : 7, cols, crit ? 5 : 3.4, away);
  flash(p, col || (isOrc ? 0xffb050 : 0xff5040), crit ? 30 : 14);
  if (crit) ring(tg.pos, 1.5, 0xffc850, 2.6);
  tg.flash = 0.1;
  num(tg.pos, tg.h, crit ? dmg + '!' : '' + dmg, isOrc ? (crit ? 'crit' : 'hit') : 'hurt');
  if (crit && JUICE) { JU.stop = 0.06; JU.shake = 0.25; JU.zt = 0; JU.at.copy(tg.pos); }
}
// ── 장면 흐름 (main.js stage + EV): 달려가서 → 싸움 → 오크 쓰러짐
const PERIOD = 8, FIGHT0 = 2.2, FIGHT1 = 6.2;
let swings = 0, crit = false, dead = false;
const face = (a, to) => { a.o.rotation.y = Math.atan2(to.x - a.o.position.x, to.z - a.o.position.z); };
function stage(t) {
  const go = Math.min(1, t / FIGHT0);
  const wT = P.orc.clone().add(new THREE.Vector3(-1.2, 0, 0.75)), zT = P.orc.clone().add(new THREE.Vector3(-3.6, 0, -0.9));
  war.pos.lerpVectors(P.war0, wT, go); wiz.pos.lerpVectors(P.wiz0, zT, Math.min(1, go * 1.4)); orc.pos.copy(P.orc);
  face(war, P.orc); face(wiz, P.orc); face(orc, war.pos);
  if (t < FIGHT0) { war.play('Run'); wiz.play(go * 1.4 < 1 ? 'Walk' : 'Spell_Idle'); orc.play('Walk'); }
  else if (t < FIGHT1) { war.play('Sword_Attack'); wiz.play('Spell'); orc.play('Weapon'); }
  else { war.play('Idle_Weapon'); wiz.play('Spell_Idle'); orc.play('Death', true);
    if (!dead) { dead = true; const p = orc.pos.clone().setY(0.7); shards(p, 26, [0x9adc5a, 0xffb040, 0xffffff], 5.5); smoke(orc.pos, 9, 1.2); ring(orc.pos, 2.2, 0xff8a3a, 2.4, 0.6); flash(p, 0xff9a40, 40, 0.35); if (JUICE) JU.shake = 0.2; } }
}
const EV = [ // [배우, 동작, 비율, 할 일]
  [war, 'Sword_Attack', 0.36, () => { crit = ++swings % 3 === 2; slash(war, orc, crit ? { big: true, col: 0xffc850, core: 0xfff6d0 } : {}); }],
  [war, 'Sword_Attack', 0.46, () => hit(orc, war, crit ? 24 + (Math.random() * 6 | 0) : 9 + (Math.random() * 6 | 0), crit)],
  [wiz, 'Spell', 0.5, () => { star(wiz.pos.clone().setY(wiz.h * 0.6), 0.35, 0x9a6cff); missile(wiz, orc, 0.42, () => { ring(orc.pos, 1.0, 0x9a6cff, 2.4, 0.35); hit(orc, wiz, 6 + (Math.random() * 5 | 0), false, 0xb08cff); }); }],
  [orc, 'Weapon', 0.38, () => slash(orc, war, { col: 0xff4a30, core: 0xffd0a0, tilt: -0.5 })],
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

// ── 루프
const clock = new THREE.Clock(), fpsEl = document.getElementById('fps');
let T = +Q.get('t0') || 0, acc = 0, nF = 0, last = performance.now();
function frame() {
  const now = performance.now(), rdt = window.__pause ? 0 : Math.min(0.05, clock.getDelta());
  let dt = rdt; if (JU.stop > 0) { JU.stop -= rdt; dt = 0; }
  T += dt; const tLoop = T % PERIOD; window.__tl = tLoop;
  if (tLoop < dt) { swings = 0; dead = false; orc.cur = null; orc.mix.stopAllAction(); }
  stage(tLoop); for (const a of ACT) { a.mix.update(dt); applyFlash(a, dt); } flicker(T); camera(rdt); events(tLoop);
  ux.setTransform(1, 0, 0, 1, 0, 0); ux.clearRect(0, 0, CW, CH);
  tickFx(dt); drawNums(rdt);
  if (INK > 0) { scene.overrideMaterial = normMat; const bg = scene.background; scene.background = null; renderer.setClearColor(0x8080ff, 1);
    renderer.setRenderTarget(rtN); renderer.render(scene, cam); renderer.setRenderTarget(null); scene.overrideMaterial = null; scene.background = bg; }
  composer.render(rdt);
  const iv = now - last; last = now; acc += iv; nF++;
  if (acc > 500) { fpsEl.textContent = `${Math.round(nF * 1000 / acc)} · ${(acc / nF).toFixed(1)}ms · ${CW}×${CH}`; acc = 0; nF = 0; }
  requestAnimationFrame(frame);
}
window.__toon = { war, wiz, orc, FX3, nums, JU };
requestAnimationFrame(frame);
