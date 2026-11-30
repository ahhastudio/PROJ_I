// pix3d 시험: 실제 1층 방(RUN.gen.make · G.Floor.exits)을 Quaternius 조립식 던전으로 세우고 픽셀화 필터를 건다.
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';

const Q = new URLSearchParams(location.search);
const PX = Q.get('px') !== '0', RES = Math.max(1, +Q.get('res') || 3), SEED0 = +Q.get('seed') || 1;
const CELL = 2; // 지도 1칸(= 타일 3) = 조각 하나 2 단위

// ── 1층 방: 원정과 같은 작은 방 규칙으로 층을 만들고, 잠긴 출구가 뒷벽(북 · 서 — 카메라에서 보이는 쪽)에 있는 전투 방을 고른다
const SIDES = [[0, -1, 'n'], [1, 0, 'e'], [0, 1, 's'], [-1, 0, 'w']];
// 출구: 문 칸 + 바깥(복도)으로 나가는 쪽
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
renderer.shadowMap.enabled = true; renderer.shadowMap.type = PX ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0a10);
scene.add(new THREE.HemisphereLight(0x8090c0, 0x201810, 0.55));
const sun = new THREE.DirectionalLight(0xc8d0ff, 0.9); sun.position.set(-6, 14, 4); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 }); sun.shadow.bias = -0.002;
scene.add(sun, sun.target);

const loader = new GLTFLoader(), load = f => new Promise((ok, no) => loader.load('assets/q3d/' + f, ok, undefined, no));
const [DG, WAR, WIZ, ORC] = await Promise.all(['dungeon.glb', 'Warrior.glb', 'Wizard.glb', 'Orc.glb'].map(load));
const piece = (name, pos, rotY = 0, sc = 1, sy = sc) => {
  const src = DG.scene.getObjectByName(name), o = src.clone(); o.position.copy(pos); o.rotation.set(0, rotY, 0); o.scale.set(sc, sy, sc);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); scene.add(o); return o;
};

// ── 방 세우기: 바닥 · 벽(앞쪽 두 변은 낮게) · 모서리 기둥 · 문 · 막힌 문 · 소품
const FRONT = { s: 1, e: 1 }, ROT = { n: 0, s: 0, e: Math.PI / 2, w: Math.PI / 2 };
const lights = [];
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
    // 바깥 모서리 기둥
    const [ax, ay] = s === 'n' || s === 's' ? [1, 0] : [0, 1];
    for (const k of [-1, 1]) if (!inRoom(x + ax * k, y + ay * k) || inRoom(x + ax * k + dx, y + ay * k + dy)) {
      const cp = e.clone().add(new THREE.Vector3(ax * k * CELL / 2, 0, ay * k * CELL / 2)), lowC = FRONT[s] ? 0.24 : 0.52;
      piece('Column', cp, 0, 0.42, lowC);
    }
  }
}
// 소품: 지도 생성기의 장식(상자 등) + 통 · 궤짝 · 거미줄 · 해골 · 횃불(뒷벽)
const decoW = o => W(o.x, o.y);
for (const o of R.b.decor || []) if (o.k === 'crate') piece('Crate', decoW(o), (o.r || 0) * 3, 0.55); else if (o.k === 'pillar') piece('Column', decoW(o), 0, 0.5, 0.5);
const xs = R.b.cells.map(c => c[0]), ys = R.b.cells.map(c => c[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
const corner = (x, y, ox, oz) => W(x, y).add(new THREE.Vector3(ox, 0, oz));
if (inRoom(X0, Y0)) { piece('Barrel', corner(X0, Y0, -0.45, -0.4), 0, 0.5); piece('Barrel2', corner(X0, Y0, 0.15, -0.55), 1, 0.5); piece('Cobweb', corner(X0, Y0, -0.75, -0.75).setY(1.1), 0, 0.6); }
if (inRoom(X1, Y0)) { piece('Chest', corner(X1, Y0, 0.1, -0.55).setY(0.27), 0, 0.5); piece('Bag_Standing', corner(X1, Y0, 0.55, -0.4), 0, 0.8); }
if (inRoom(X0, Y1)) { piece('Skull', corner(X0, Y1, 0.2, 0.3), 0.6, 0.6); piece('Crate', corner(X0, Y1, -0.4, 0.4), 0.3, 0.45); }
// 횃불: 북쪽(뒷) 벽에서 문이 없는 칸 둘
for (const x of [X0 + 1, X1 - 1].filter((v, i, a) => a.indexOf(v) === i)) {
  if (!inRoom(x, Y0) || doorAt(x, Y0, 'n')) continue;
  const p = W(x, Y0).add(new THREE.Vector3(0, 1.25, -CELL / 2 + 0.3)); piece('Torch', p, Math.PI, 0.7);
  const L = new THREE.PointLight(0xff9a40, 7, 9, 1.6); L.position.copy(p).add(new THREE.Vector3(0, 0.45, 0.25)); scene.add(L); lights.push(L);
}
// 들고 다니는 등불 (게임처럼 파티 둘레 밝게)
const lamp = new THREE.PointLight(0xffd8a0, 6, 8, 1.5); scene.add(lamp);

// ── 캐릭터 둘 + 몬스터 하나
function actor(gltf, h) {
  const o = gltf.scene; o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
  const mix = new THREE.AnimationMixer(o), A = {}; for (const c of gltf.animations) A[c.name] = mix.clipAction(c);
  // 키: 묶음 상자는 뼈 배율 때문에 틀리므로, 서 있는 자세의 뼈 높이로 잰다
  A.Idle?.play(); mix.update(0); o.updateMatrixWorld(true); let top = 0; const v = new THREE.Vector3();
  o.traverse(b => { if (b.isBone) top = Math.max(top, b.getWorldPosition(v).y); }); A.Idle?.stop();
  o.scale.multiplyScalar(h * 0.9 / top); scene.add(o);
  let cur = null; const play = (n, once) => { const a = A[n]; if (!a || cur === a) return; a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play(); if (cur) cur.crossFadeTo(a, 0.15, false); cur = a; };
  return { o, mix, play };
}
const war = actor(WAR, 1.45), wiz = actor(WIZ, 1.4), orc = actor(ORC, 1.7);
const mid = W((X0 + X1) / 2, (Y0 + Y1) / 2);
const span = (X1 - X0) * CELL;
const P = { war0: mid.clone().add(new THREE.Vector3(-span / 2 + 0.4, 0, 0.6)), wiz0: mid.clone().add(new THREE.Vector3(-span / 2 + 0.2, 0, -0.9)), orc: mid.clone().add(new THREE.Vector3(span / 2 - 1.2, 0, 0)) };
const face = (a, to) => { a.o.rotation.y = Math.atan2(to.x - a.o.position.x, to.z - a.o.position.z); };
const PERIOD = 8;
function stage(t) {
  t %= PERIOD; const go = Math.min(1, t / 2.2);
  const wT = P.orc.clone().add(new THREE.Vector3(-1.15, 0, 0.15)), zT = P.orc.clone().add(new THREE.Vector3(-3.6, 0, -0.9));
  war.o.position.lerpVectors(P.war0, wT, go); wiz.o.position.lerpVectors(P.wiz0, zT, Math.min(1, go * 1.4)); orc.o.position.copy(P.orc);
  face(war, P.orc); face(wiz, P.orc); face(orc, war.o.position);
  if (t < 2.2) { war.play('Run_Weapon'); wiz.play(go * 1.4 < 1 ? 'Walk' : 'Spell1'); orc.play('Walk'); orc.o.position.x -= 0.25 * Math.sin(t * 3) * 0; }
  else if (t < 6.2) { war.play('Sword_Attack'); wiz.play('Spell1'); orc.play(Math.floor((t - 2.2) / 0.85) % 2 ? 'HitReact' : 'Weapon'); }
  else { war.play('Idle_Weapon'); wiz.play('Idle'); orc.play('Death', true); }
  lamp.position.copy(war.o.position).add(new THREE.Vector3(-0.5, 2.2, 0.5));
}

// ── 카메라: 직교 · 비스듬한 위 (등각 느낌)
let VIEW_H = 10;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
const camDir = new THREE.Vector3(1, 1.15, 1.25).normalize(), CAM_D = 30;
cam.position.copy(camDir).multiplyScalar(CAM_D); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
const camR = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), camU = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);

// ── 픽셀화: 낮은 해상도 타깃(색 + 깊이, 노멀) → 외곽선 · 계단 명암 · 색 줄이기 → 최근접 확대
let lw = 1, lh = 1, rtC = null, rtN = null;
const normMat = new THREE.MeshNormalMaterial();
const post = new THREE.ShaderMaterial({
  uniforms: { tC: { value: null }, tN: { value: null }, tD: { value: null }, res: { value: new THREE.Vector2() }, off: { value: new THREE.Vector2() }, far: { value: cam.far - cam.near } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform sampler2D tC, tN, tD; uniform vec2 res, off; uniform float far; varying vec2 vUv;
    float D(vec2 p){ return texture2D(tD, (p + .5) / res).r * far; }
    vec3 N(vec2 p){ return texture2D(tN, (p + .5) / res).rgb * 2. - 1.; }
    void main(){
      vec2 p = floor(vUv * res + off);
      vec3 c = texture2D(tC, (p + .5) / res).rgb;
      c = pow(max(c, 0.), vec3(1. / 2.2));
      float d = D(p); vec3 n = N(p);
      vec2 o[4]; o[0] = vec2(1., 0.); o[1] = vec2(-1., 0.); o[2] = vec2(0., 1.); o[3] = vec2(0., -1.);
      float de = 0., ne = 0.;
      for (int i = 0; i < 4; i++) {
        float dd = D(p + o[i]) - d; de = max(de, dd);
        vec3 nn = N(p + o[i]);
        float nd = 1. - dot(n, nn), up = dot(nn - n, vec3(-.3, .7, .3));
        if (dd > -.05 && nd > .35 && up > 0.) ne = max(ne, 1.);
      }
      if (d < far * .999) {
        if (de > .35) c *= .38;          // 실루엣: 앞 물체 쪽 1px 어둡게
        else if (ne > 0.) c *= 1.25;     // 접힘: 밝은 1px
      }
      c = floor(c * 12. + .5) / 12.;      // 색 줄이기
      gl_FragColor = vec4(c, 1.);
    }`,
  depthTest: false, depthWrite: false,
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post), postScene = new THREE.Scene(), postCam = new THREE.Camera(); postScene.add(quad); quad.frustumCulled = false;

// 계단식 명암: 툰 재질 (4단)
if (PX) {
  const g = new THREE.DataTexture(new Uint8Array([40, 110, 190, 255]), 4, 1, THREE.RedFormat); g.minFilter = g.magFilter = THREE.NearestFilter; g.needsUpdate = true;
  const conv = new Map();
  scene.traverse(m => {
    if (!m.isMesh) return;
    const f = s => { if (!conv.has(s.uuid)) { const t = new THREE.MeshToonMaterial({ color: s.color, map: s.map, gradientMap: g, emissive: s.emissive, emissiveMap: s.emissiveMap, transparent: s.transparent, alphaTest: s.alphaTest, side: s.side }); if (t.map) { t.map.magFilter = THREE.NearestFilter; } conv.set(s.uuid, t); } return conv.get(s.uuid); };
    m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material);
  });
}

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  const asp = w / h; VIEW_H = Math.min(14, Math.max(7, (X1 - X0 + Y1 - Y0 + 2) * CELL * 1.05 / asp)); Object.assign(cam, { left: -VIEW_H * asp / 2, right: VIEW_H * asp / 2, top: VIEW_H / 2, bottom: -VIEW_H / 2 }); cam.updateProjectionMatrix();
  if (!PX) return;
  lw = Math.ceil(w / RES); lh = Math.ceil(h / RES);
  rtC?.dispose(); rtN?.dispose();
  rtC = new THREE.WebGLRenderTarget(lw, lh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(lw, lh) });
  rtC.depthTexture.minFilter = rtC.depthTexture.magFilter = THREE.NearestFilter;
  rtN = new THREE.WebGLRenderTarget(lw, lh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  Object.assign(post.uniforms, {}); post.uniforms.tC.value = rtC.texture; post.uniforms.tN.value = rtN.texture; post.uniforms.tD.value = rtC.depthTexture; post.uniforms.res.value.set(lw, lh);
}
addEventListener('resize', resize); resize();

// ── 루프 (카메라는 천천히 흔들리며 따라감 — 픽셀 격자에 맞춰 붙인다)
const clock = new THREE.Clock(), fpsEl = document.getElementById('fps');
let T = 0, acc = 0, nF = 0, last = performance.now(), cpu = 0;
window.__ft = { n: 0, sum: 0, cpu: 0 };
function frame() {
  const now = performance.now(), dt = Math.min(0.05, clock.getDelta()); T += dt;
  stage(T); for (const a of [war, wiz, orc]) a.mix.update(dt);
  for (const L of lights) L.intensity = 6 + Math.sin(T * 13 + L.id) * 0.6 + Math.sin(T * 7.3) * 0.5;
  const tgt = new THREE.Vector3(Math.sin(T * 0.25) * 1.2, 0, Math.cos(T * 0.18) * 0.5);
  const px = VIEW_H / lh, ru = tgt.dot(camR), uu = tgt.dot(camU), sr = PX ? Math.round(ru / px) * px : ru, su = PX ? Math.round(uu / px) * px : uu;
  const fwd = tgt.clone().sub(camR.clone().multiplyScalar(ru)).sub(camU.clone().multiplyScalar(uu));
  const base = fwd.add(camR.clone().multiplyScalar(sr)).add(camU.clone().multiplyScalar(su));
  cam.position.copy(base).addScaledVector(camDir, CAM_D); cam.updateMatrixWorld();
  if (PX) {
    post.uniforms.off.value.set((ru - sr) / px, (uu - su) / px);
    renderer.setRenderTarget(rtC); renderer.render(scene, cam);
    scene.overrideMaterial = normMat; const bg = scene.background; scene.background = null; renderer.setClearColor(0x8080ff, 1);
    renderer.setRenderTarget(rtN); renderer.render(scene, cam); scene.overrideMaterial = null; scene.background = bg;
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  } else renderer.render(scene, cam);
  const c1 = performance.now() - now, iv = now - last; last = now;
  if (T > 1) { const F = window.__ft; F.n++; F.sum += iv; F.cpu += c1; }
  acc += iv; nF++; if (acc > 500) { fpsEl.textContent = `${Math.round(nF * 1000 / acc)} · ${(acc / nF).toFixed(1)}ms · ${lw}×${lh}`; acc = 0; nF = 0; }
  requestAnimationFrame(frame);
}
window.__room = { seed: R.seed, id: R.n.id, w: R.b.w, h: R.b.h, kind: R.b.kind, doors };
requestAnimationFrame(frame);
