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
const SEED0 = +Q.get('seed') || 1, JUICE = Q.get('juice') !== '0', BLOOM = num0('bloom', 0.55), FXK = num0('fxk', 1.15), ZM = Math.max(1, +Q.get('zm') || 1.45);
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

// ── 카메라 + 합성: 장면 → 외곽선 → 이펙트 빛 더하기 → 블룸 → 출력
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
const glowCv = document.createElement('canvas'), gx = glowCv.getContext('2d'), glowTex = new THREE.CanvasTexture(glowCv); glowTex.colorSpace = THREE.SRGBColorSpace;
const addGlow = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tG: { value: glowTex }, gain: { value: 1.5 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse, tG; uniform float gain; varying vec2 vUv; void main(){ vec4 b = texture2D(tDiffuse, vUv), g = texture2D(tG, vUv); gl_FragColor = vec4(b.rgb + g.rgb * g.a * gain, b.a); }' });
addGlow.uniforms.tG.value = glowTex; composer.addPass(addGlow);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM, 0.4, 0.9));
composer.addPass(new OutputPass());

const ui = document.getElementById('ui'), ux = ui.getContext('2d');
let CW = 1, CH = 1, DPR = 1;
function resize() {
  DPR = devicePixelRatio || 1; const w = innerWidth, h = innerHeight; CW = Math.round(w * DPR); CH = Math.round(h * DPR);
  renderer.setPixelRatio(DPR); renderer.setSize(w, h); composer.setPixelRatio(DPR); composer.setSize(w, h);
  ui.width = CW; ui.height = CH; glowCv.width = CW >> 1; glowCv.height = CH >> 1; glowTex.dispose();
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

// ── 이펙트 (hd_main.js 그대로): vfx.js VEC + 빛 고리 · 섬광 · 파편
const VEC = VFX.VEC, fxs = [];
const U = () => pxH(war.pos, war.h) / 38 * FXK;
function fx(id, at, o = {}) { const V = VEC[id] || CUSTOM[id]; if (!V) return null; const r = { id, V, at, t: 0, dur: o.dur || V.dur, k: o.k || 1, sc: o.sc || 1, ang: o.ang || 0, flip: !!o.flip, seed: Math.random() * 6.283, z: 0, ...o }; fxs.push(r); return r; }
const posOf = at => typeof at === 'function' ? at() : at;
const CUSTOM = {
  ring: { dur: 0.55, draw(c, u, q) { const g = 1 - (1 - u) ** 3, rx = 8 + g * 46, a = u > .5 ? (1 - u) / .5 : 1; c.globalAlpha = a; c.lineWidth = 7 * (1 - u) + 1.5; c.strokeStyle = q.col2 || '#fff1c0'; c.beginPath(); c.ellipse(0, 0, rx, rx * .42, 0, 0, 6.283); c.stroke(); c.lineWidth *= .45; c.strokeStyle = '#ffffff'; c.stroke(); c.globalAlpha = 1; },
    glow(c, u, q) { const g = 1 - (1 - u) ** 3, rx = 8 + g * 46; c.strokeStyle = q.col || 'rgba(255,190,70,1)'; c.globalAlpha = 1 - u; c.lineWidth = 16; c.beginPath(); c.ellipse(0, 0, rx, rx * .42, 0, 0, 6.283); c.stroke(); c.globalAlpha = 1; } },
  flare: { dur: 0.3, draw(c, u) { const s = (1 - u) * 1.2, a = 1 - u; c.globalAlpha = a; c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(0, -16, 40 * s + 4, 2.2 * s + .3, 0, 0, 6.283); c.fill(); c.beginPath(); c.ellipse(0, -16, 2.2 * s + .3, 22 * s + 2, 0, 0, 6.283); c.fill(); c.globalAlpha = 1; },
    glow(c, u) { c.fillStyle = `rgba(255,236,190,${(1 - u).toFixed(2)})`; c.beginPath(); c.arc(0, -16, 26, 0, 6.283); c.fill(); } },
  spark: { dur: 0.3, glow(c, u, q) { c.fillStyle = q.col || `rgba(255,220,150,${(1 - u).toFixed(2)})`; c.globalAlpha = 1 - u; c.beginPath(); c.arc(0, -16, 12, 0, 6.283); c.fill(); c.globalAlpha = 1; }, draw() {} },
};
const shards = [];
function burst(x, y, n, cols, sp) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (.4 + Math.random() * .9); shards.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7 - sp * .5, t: .35 + Math.random() * .35, c: cols[i % cols.length], s: 2 + Math.random() * 3 }); } }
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
  ux.save(); ux.globalCompositeOperation = 'lighter'; ux.globalAlpha = 0.3; ux.drawImage(glowCv, 0, 0, CW, CH); ux.restore();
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

// ── 맞음: 이펙트 + 파편 + 깜빡임 + 숫자, 치명타는 히트 스톱 · 흔들림 · 확대
const footOf = a => () => scr(a.pos);
function hit(tg, from, dmg, crit) {
  const [fx0] = scr(from.pos), [tx] = scr(tg.pos), flip = fx0 > tx, at = footOf(tg), isOrc = tg === orc;
  fx(crit ? 'impacts/crit-hit' : 'impacts/hit-spark', at, { flip, sc: crit ? 1.25 : 1.1 });
  fx('spark', at, { sc: crit ? 1.6 : 1.1 });
  const [cx, cy] = scr(tg.pos, tg.h * 0.55);
  burst(cx, cy, crit ? 26 : 12, isOrc ? ['#fffbe0', '#ffd25a', '#ff9a3a'] : ['#ff5a4a', '#ffb0a0', '#ffffff'], (crit ? 520 : 340) * DPR);
  if (crit) { fx('ring', at, { sc: 1.15 }); fx('flare', at, { sc: 1.3 }); fx('holy/sunburst', at, { sc: 0.75, k: 1.4 }); }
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
    if (!dead) { dead = true; const at = footOf(orc); fx('explosions/small-explosion', at, { sc: 2.2 }); fx('ring', at, { sc: 2, col: 'rgba(255,140,60,1)' }); if (JUICE) JU.shake = 0.2; } }
}
const EV = [ // [배우, 동작, 비율, 할 일]
  [war, 'Sword_Attack', 0.36, () => { crit = ++swings % 3 === 2; const [ax] = scr(war.pos), [bx] = scr(orc.pos); fx(crit ? 'melee/heavy-cleave' : 'melee/sword-slash', footOf(war), { flip: bx < ax, sc: crit ? 1.5 : 1.25 }); }],
  [war, 'Sword_Attack', 0.46, () => hit(orc, war, crit ? 24 + (Math.random() * 6 | 0) : 9 + (Math.random() * 6 | 0), crit)],
  [wiz, 'Spell', 0.5, () => { const [ax, ay] = scr(wiz.pos, wiz.h * .55), [bx, by] = scr(orc.pos, orc.h * .55), s = U() * 1.3, FLY = .42;
    fx('spark', [ax, ay + 16 * s], { sc: 1.6, col: 'rgba(170,140,255,1)' });
    fx('projectiles/magic-missile', [ax, ay], { ang: Math.atan2(by - ay, bx - ax), reach: Math.hypot(bx - ax, by - ay) / s, sc: 1.3, dur: .6, k: .82 * .6 / FLY,
      then: () => { const at = footOf(orc); fx('arcane/mana-burst', at, { sc: 1.3 }); fx('ring', at, { sc: 1.1, col: 'rgba(170,130,255,1)', col2: '#e8dcff' }); hit(orc, wiz, 6 + (Math.random() * 5 | 0), false); }, thenAt: .82 * .6 }); }],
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
  drawFx(dt); drawNums(rdt);
  if (INK > 0) { scene.overrideMaterial = normMat; const bg = scene.background; scene.background = null; renderer.setClearColor(0x8080ff, 1);
    renderer.setRenderTarget(rtN); renderer.render(scene, cam); renderer.setRenderTarget(null); scene.overrideMaterial = null; scene.background = bg; }
  composer.render(rdt);
  const iv = now - last; last = now; acc += iv; nF++;
  if (acc > 500) { fpsEl.textContent = `${Math.round(nF * 1000 / acc)} · ${(acc / nF).toFixed(1)}ms · ${CW}×${CH}`; acc = 0; nF = 0; }
  requestAnimationFrame(frame);
}
window.__toon = { war, wiz, orc, fxs, nums, JU };
requestAnimationFrame(frame);
