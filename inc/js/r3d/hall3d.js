// r3d 길드 홀: 원정과 같은 툰(빛 단계 · 색 외곽선 · 블룸)으로 방 하나짜리 길드. 시설은 물건이다 —
// 술청 = 명단 · 벽 게시판 = 시설 · 지도 탁자 = 파견 · 상자 더미 = 창고 · 책장 = 도감 · 모집 게시판 = 모집 · 아치 문 = 출정.
// 누르기는 지금 길드의 단추(.dv-gtabs [data-tab] · .in-who [data-in])를 물건 · 영웅 위에 덮어 그대로 쓴다 (처리는 dive_ui.js inn()).
// 영웅은 원정과 같은 3D 모델(buildModel): 파티는 앞줄, 나머지는 탁자 둘레에 서 있다.
import * as THREE from 'three';
import { GLTFLoader } from '../../pix3d/lib/loaders/GLTFLoader.js';
import { toon, roomMat } from './toon.js';
import { buildModel } from './actors3d.js';
import { makePost } from './post.js';

const PS = 0.82; // 소품(미터) → 월드(영웅 키 1.5)
const NAMES = ['Table_Large', 'Chair_1', 'Stool', 'Bench', 'Bookcase_2', 'Shelf_Small_Bottles', 'Chest_Wood', 'Crate_Wooden', 'Barrel', 'Barrel_Apples', 'Mug', 'CandleStick_Triple', 'Candle_1', 'Chandelier', 'Lantern_Wall',
  'Scroll_1', 'Scroll_2', 'Book_Stack_1', 'BookStand', 'Banner_1', 'Banner_2', 'WeaponStand', 'Dummy', 'Coin_Pile', 'Potion_1', 'Vase_2', 'Table_Plate', 'Bottle_1', 'Peg_Rack', 'Shield_Wooden', 'Sword_Bronze', 'Pouch_Large'];
const loader = new GLTFLoader(), PR = {};
let loading = null;
const loadAll = () => loading || (loading = Promise.all(NAMES.map(n => new Promise(ok => loader.load('assets/q3d/props/' + n + '.gltf', g => { PR[n] = g.scene; ok(); }, undefined, () => ok())))));
const mats = new Map();
const propMat = s => { if (!mats.has(s.uuid)) mats.set(s.uuid, toon(new THREE.MeshLambertMaterial({ color: s.color, map: s.map, transparent: s.transparent, alphaTest: s.alphaTest || (s.transparent ? 0.5 : 0), side: s.side }), false)); return mats.get(s.uuid); };
const lam = c => toon(new THREE.MeshLambertMaterial({ color: c }), false);
const hs = (a, b) => { let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h >>> 0) / 4294967296; };

// 홀 배치 (타일 = 1): x 0..12 오른쪽, z 0..7 앞쪽. 뒷벽 z = -0.5, 왼벽 x = -0.5
const HW = 13, HD = 8;
const LINE = (n, i) => new THREE.Vector3(6 + (i - (n - 1) / 2) * 1.15, 0, 6.3);
const TABLES = [new THREE.Vector3(2.6, 0, 4.4), new THREE.Vector3(9.4, 0, 4.4)];
const SPOTS = TABLES.flatMap(t => [[-1.25, -0.45], [1.25, -0.45], [-1.25, 0.55], [1.25, 0.55], [0, -1.0], [0, 1.05]].map(([dx, dz]) => ({ p: new THREE.Vector3(t.x + dx, 0, t.z + dz), look: t })));

function buildHall(DG) {
  const g = new THREE.Group(), boxes = {};
  const put = (name, x, z, ry = 0, s = 1, y = 0, tab) => { const src = PR[name]; if (!src) return null; const o = src.clone(); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(PS * s);
    o.traverse(m => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(propMat) : propMat(m.material); }); g.add(o); if (tab) (boxes[tab] = boxes[tab] || []).push(o); return o; };
  const dg = (name, x, z, ry = 0, s = 0.5, y = 0, tab) => { const src = DG?.scene.getObjectByName(name); if (!src) return null; const o = src.clone(); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s);
    o.traverse(m => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(q => roomMat(q)) : roomMat(m.material); }); g.add(o); if (tab) (boxes[tab] = boxes[tab] || []).push(o); return o; };
  const box = (w, h, d, c, x, y, z, tab) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); g.add(m); if (tab) (boxes[tab] = boxes[tab] || []).push(m); return m; };
  // 바닥: 앞뒤로 놓인 널판 (이음매는 엇갈리게)
  const PL = ['#8a5634', '#7c4c2e', '#94603a', '#83512f'];
  for (let r = 0; r < HD * 2; r++) { let x = -0.5; const z = r * 0.5 - 0.25; let k = 0; while (x < HW - 0.5) { const L = Math.min(HW - 0.5 - x, 1.6 + hs(r, k) * 2.2); box(L - 0.02, 0.1, 0.48, PL[(r + k) % 4], x + L / 2, -0.05, z, null); x += L; k++; } }
  // 벽: 아래 널판 + 위 회벽 + 기둥 · 들보 (뒷벽 · 왼벽만, 카메라 쪽은 트임)
  const WALL_H = 3.0;
  box(HW + 0.6, 1.1, 0.25, '#5a3420', HW / 2 - 0.5, 0.55, -0.62); box(HW + 0.6, WALL_H - 1.1, 0.25, '#d4b48a', HW / 2 - 0.5, 1.1 + (WALL_H - 1.1) / 2, -0.66);
  box(0.25, 1.1, HD + 0.4, '#5a3420', -0.62, 0.55, HD / 2 - 0.5); box(0.25, WALL_H - 1.1, HD + 0.4, '#d4b48a', -0.66, 1.1 + (WALL_H - 1.1) / 2, HD / 2 - 0.5);
  box(HW + 0.6, 0.12, 0.3, '#3e2414', HW / 2 - 0.5, 1.12, -0.5); box(0.3, 0.12, HD + 0.4, '#3e2414', -0.5, 1.12, HD / 2 - 0.5);
  box(HW + 0.6, 0.22, 0.34, '#3e2414', HW / 2 - 0.5, WALL_H, -0.52); box(0.34, 0.22, HD + 0.4, '#3e2414', -0.52, WALL_H, HD / 2 - 0.5);
  for (const x of [-0.5, 3.5, 7.0, 10.6]) box(0.28, WALL_H, 0.3, '#3e2414', x, WALL_H / 2, -0.5);
  for (const z of [2.0, 5.6]) box(0.3, WALL_H, 0.28, '#3e2414', -0.5, WALL_H / 2, z);
  // 술청 (명단): 긴 탁자 둘 · 뒤 선반의 병 · 통
  put('Table_Large', 1.7, 1.15, 0, 1, 0, 'roster'); put('Shelf_Small_Bottles', 1.1, -0.36, 0, 1, 1.5, 'roster'); put('Shelf_Small_Bottles', 2.4, -0.36, 0, 1, 2.1, 'roster');
  put('Barrel', 0.1, 0.15, 0, 1, 0, 'roster'); put('Barrel', 3.2, 0.1, 0.6, 1, 0, 'roster'); put('Mug', 1.1, 1.2, 0.3, 1.2, 0.67); put('Mug', 2.2, 1.05, 1, 1.2, 0.67); put('Bottle_1', 1.6, 1.25, 0, 1.2, 0.67);
  // 시설 게시판 (벽): 나무 판 + 종이
  box(1.6, 1.15, 0.08, '#6a4024', 5.2, 1.85, -0.44, 'tree'); for (let i = 0; i < 7; i++) { const p = box(0.32, 0.4, 0.01, ['#efe2c0', '#e8d6a8', '#f4ead0'][i % 3], 4.65 + (i % 4) * 0.36 + (i > 3 ? 0.18 : 0), 2.1 - (i > 3 ? 0.5 : 0), -0.39, 'tree'); p.rotation.z = (hs(i, 3) - 0.5) * 0.3; }
  // 지도 탁자 (파견)
  put('Table_Large', 6.3, 2.2, 0, 0.82, 0, 'disp'); { const m = box(1.3, 0.01, 0.62, '#e2cc96', 6.3, 0.675, 2.2, 'disp'); m.rotation.y = 0.08; } put('Scroll_2', 5.5, 2.45, 0.6, 1.4, 0.68, 'disp'); put('CandleStick_Triple', 7.1, 2.0, 0, 1, 0.67, 'disp');
  for (let i = 0; i < 5; i++) box(0.5 - i * 0.07, 0.012, 0.02, '#8a3a2a', 6.0 + i * 0.12, 0.685, 2.0 + i * 0.07, 'disp');
  // 벽난로 (창고 옆 · 빛의 중심): 돌 · 화덕 · 장작불
  box(2.2, 2.5, 0.7, '#7a7f8c', 8.6, 1.25, -0.3); box(1.3, 1.0, 0.72, '#1a1214', 8.6, 0.5, -0.24); box(2.5, 0.2, 0.86, '#5a5f6c', 8.6, 2.5, -0.26); dg('Woodfire', 8.6, 0.05, 0, 0.35);
  // 창고: 상자 · 궤짝 · 통 · 금화
  put('Chest_Wood', 10.4, 0.55, -0.2, 1, 0, 'stash'); put('Crate_Wooden', 11.6, 0.45, 0.3, 0.9, 0, 'stash'); put('Barrel_Apples', 11.3, 1.4, 0, 1, 0, 'stash'); put('Coin_Pile', 10.3, 0.55, 0, 1.6, 0.6, 'stash'); put('Pouch_Large', 10.7, 0.5, 0.4, 1.4, 0.6, 'stash');
  // 출정 문: 아치 + 어두운 길
  // 출정: 오른쪽 앞 바닥의 내려가는 문 (돌 테 · 어두운 계단 구멍 · 열린 뚜껑)
  box(1.6, 0.08, 1.6, '#6a6f7c', 11.4, 0.02, 6.2, 'go'); box(1.2, 0.09, 1.2, '#0c0810', 11.4, 0.03, 6.2, 'go'); for (let i = 0; i < 3; i++) box(1.1, 0.02, 0.22, '#3a3440', 11.4, 0.08, 5.8 + i * 0.3, 'go'); dg('Trapdoor_open', 11.4, 6.2, Math.PI, 0.38, 0.02, 'go');
  // 도감: 왼벽 책장 둘 · 독서대
  put('Bookcase_2', -0.32, 3.1, Math.PI / 2, 1, 0, 'dex'); put('Bookcase_2', -0.32, 4.4, Math.PI / 2, 1, 0, 'dex'); put('BookStand', 0.6, 3.8, Math.PI / 2, 1, 0, 'dex');
  // 모집: 왼벽 앞쪽 게시판 + 깃발
  box(0.08, 1.0, 1.3, '#6a4024', -0.44, 1.8, 6.4, 'recruit'); for (let i = 0; i < 4; i++) box(0.01, 0.38, 0.3, ['#f4ead0', '#e8d6a8'][i % 2], -0.39, 2.05 - (i > 1 ? 0.45 : 0), 6.05 + (i % 2) * 0.55 + (i > 1 ? 0.12 : 0), 'recruit'); put('Banner_1', -0.4, 7.3, Math.PI / 2, 0.6, 2.9, 'recruit');
  // 손님 탁자 둘 · 걸상 · 잔
  for (const t of TABLES) { put('Table_Large', t.x, t.z, 0, 0.72); put('Mug', t.x - 0.4, t.z, 0, 1.2, 0.59); put('Table_Plate', t.x + 0.3, t.z + 0.1, 0, 1.2, 0.59); put('Candle_1', t.x, t.z - 0.1, 0, 1.5, 0.59); }
  // 꾸밈: 무기 거치대 · 허수아비 · 깃발 · 샹들리에 · 벽등
  put('WeaponStand', 12.2, 3.0, -Math.PI / 2, 1); put('Dummy', 12.0, 4.3, -0.6, 1); put('Banner_2', 3.5, -0.4, 0, 0.55, 2.85); put('Banner_2', 10.6, -0.4, 0, 0.55, 2.85);
  put('Chandelier', 6, 3.6, 0, 1, 3.75); put('Lantern_Wall', 4.2, -0.38, 0, 0.8, 1.6); put('Lantern_Wall', -0.38, 1.4, Math.PI / 2, 0.8, 1.6);
  put('Vase_2', 4.3, 0.1, 0, 0.9); put('Shield_Wooden', 7.3, -0.4, 0, 1.2, 2.0); put('Sword_Bronze', 7.0, -0.42, 0, 1.2, 1.9);
  return { g, boxes };
}

// 바깥 함수: 길드 화면(DIVEINN.scene)이 부른다
export function hall(o) {
  const { el, cv, guild, cs, team, btns, merc, cur, big } = o;
  if (!PR.Table_Large) { loadAll().then(() => el.isConnected && hall(o)); return; }
  cv.style.display = 'none';
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const gl = renderer.domElement; gl.className = 'in-3d'; gl.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;'; el.prepend(gl);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x140c08);
  scene.add(new THREE.HemisphereLight(0xffe0c0, 0x3a2418, 0.55)); const sun = new THREE.DirectionalLight(0xffe8d0, 0.35); sun.position.set(4, 10, 8); scene.add(sun);
  const fire = new THREE.PointLight(0xff8a3a, 14, 9, 1.6); fire.position.set(8.6, 0.8, 0.4); scene.add(fire);
  const chand = new THREE.PointLight(0xffd8a0, 9, 10, 1.4); chand.position.set(6, 2.6, 3.6); scene.add(chand);
  const lan = [new THREE.Vector3(4.2, 1.9, -0.1), new THREE.Vector3(-0.1, 1.9, 1.4)].map(p => { const L = new THREE.PointLight(0xffc070, 4, 4, 1.6); L.position.copy(p); scene.add(L); return L; });
  const H = buildHall(R3D_DG()); scene.add(H.g);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120), camDir = new THREE.Vector3(1, 1.15, 1.25).normalize(), C = new THREE.Vector3(HW / 2 - 0.5, 0.6, HD / 2 - 0.5);
  cam.position.copy(camDir).multiplyScalar(50).add(C); cam.lookAt(C); cam.updateMatrixWorld();
  const post = makePost(renderer, scene, cam, { bloom: 0.45 });
  // 영웅 · 손님
  const ringM = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd45a).multiplyScalar(1.6) })); ringM.position.y = 0.02; scene.add(ringM);
  const people = [];
  const add = (e, p, look) => { const M = buildModel(e); if (!M) return null; const root = new THREE.Group(); root.add(M.obj); root.position.copy(p); scene.add(root); const a = { ...M, root, face: 0, cur: null, look: look || null };
    a.play = k => { const n = M.clip(k), c = M.A[n]; if (!c || a.cur === c) return; c.reset(); c.play(); if (a.cur) a.cur.crossFadeTo(c, 0.2, false); a.cur = c; }; a.play('idle'); a.mix.update(Math.random() * 2); people.push(a); return a; };
  const goal = i => { const c = cs[i], n = team.indexOf(c); return n >= 0 ? { p: LINE(team.length, n), look: null } : SPOTS[i % SPOTS.length]; };
  const heroes = cs.map((c, i) => { const m = merc(c); const g0 = goal(i); return m ? Object.assign(add({ kind: 'hero', merc: m }, g0.p) || {}, { c, i }) : null; });
  // 술청 주인 · 손님 (모습 씨앗만 다른 영웅 몸)
  const folk = [['주인', 2.0, 0.35, 0], ['손님1', 1.1, 2.0, Math.PI], ['손님2', 2.6, 2.05, Math.PI + 0.3]].map(([n, x, z, f]) => { const a = add({ kind: 'hero', merc: { hid: 'folk_' + n, cls: 'fighter' } }, new THREE.Vector3(x, 0, z)); if (a) { a.face = f; a.obj.rotation.y = f; } return a; });
  // 크기 · 보이는 영역 (정보 칸 · 아래 줄에 가리지 않는 곳에 홀을 맞춘다)
  let SW = 0, SH = 0, side0 = -1;
  const corners = []; for (const x of [-0.8, HW - 0.2]) for (const z of [-0.8, HD - 0.3]) for (const y of [0, 3.2]) corners.push(new THREE.Vector3(x, y, z));
  function fit() {
    const w = el.clientWidth || 360, h = el.clientHeight || 240, info = guild.querySelector('.in-info'), bot = guild.querySelector('.in-bot'), land = w > h;
    const F = land ? w - (info?.offsetWidth || 0) : w, B = h - ((bot?.offsetHeight || 0) + (land ? 0 : info?.offsetHeight || 0) + 4), side = F * 1e4 + B;
    if (w === SW && h === SH && side === side0) return; SW = w; SH = h; side0 = side;
    const d = devicePixelRatio || 1; post.resize(w, h, d); gl.style.width = w + 'px'; gl.style.height = h + 'px';
    const v = new THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of corners) { v.copy(p).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const s = Math.min(F / (x1 - x0), B / (y1 - y0)) * 0.98, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    Object.assign(cam, { left: cx - (F / 2) / s, right: cx - (F / 2) / s + w / s, top: cy + (B / 2) / s, bottom: cy + (B / 2) / s - h / s }); cam.updateProjectionMatrix();
  }
  const _v = new THREE.Vector3(), scr = p => { _v.copy(p).project(cam); return [(_v.x + 1) / 2 * SW, (1 - _v.y) / 2 * SH]; };
  const rectOf = objs => { const b = new THREE.Box3(); for (const o of objs) b.expandByObject(o); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const [X, Y] = scr(_v.set(x, y, z)); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } return [x0, y0, x1 - x0, y1 - y0]; };
  function place() {
    for (const [t, objs] of Object.entries(H.boxes)) { const b = guild.querySelector(`.dv-gtabs [data-tab="${t}"]`); if (!b) continue; const [x, y, w, h] = rectOf(objs); Object.assign(b.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); }
    heroes.forEach((a, i) => { const b = btns[i]; if (!a || !b) return; const [fx, fy] = scr(a.root.position), [, hy] = scr(_v.set(a.root.position.x, 1.6, a.root.position.z)), hh = fy - hy, ww = Math.max(26, hh * 0.55);
      Object.assign(b.style, { left: fx.toFixed(1) + 'px', top: (hy - 4).toFixed(1) + 'px', width: ww + 'px', marginLeft: -ww / 2 + 'px', height: hh + 8 + 'px' }); });
  }
  let last = performance.now(), bigDone = false;
  const MODAL = '#dv-sheet,#dv-hero,#dv-lic,#dv-dex,#dv-pick,#dv-rc,#dv-book,#dv-disp,#dv-dres,#dv-clr';
  function loop() {
    if (!el.isConnected) { renderer.dispose(); renderer.forceContextLoss(); return; }
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), t = now / 1000; last = now;
    if (document.hidden || document.querySelector(MODAL)) return;
    fit();
    heroes.forEach((a, i) => { if (!a) return; const g = goal(i), p = a.root.position, d = g.p.clone().sub(p).setY(0), L = d.length();
      if (L > 0.05) { const s = Math.min(L, 2.4 * dt); p.addScaledVector(d.normalize(), s); a.play('move'); const want = Math.atan2(d.x, d.z); let k = want - a.face; k = Math.atan2(Math.sin(k), Math.cos(k)); a.face += k * Math.min(1, dt * 10); }
      else { a.play('idle'); const want = g.look ? Math.atan2(g.look.x - p.x, g.look.z - p.z) : 0.35; let k = want - a.face; k = Math.atan2(Math.sin(k), Math.cos(k)); a.face += k * Math.min(1, dt * 6); }
      a.obj.rotation.y = a.face; if (a.c === cur) ringM.position.set(p.x, 0.02, p.z); });
    ringM.visible = heroes.some(a => a && a.c === cur);
    for (const a of people) a.mix.update(dt);
    fire.intensity = 14 * (1 + 0.08 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23)); chand.intensity = 9 * (1 + 0.02 * Math.sin(t * 5));
    place(); post.render(dt);
    if (big && cur && !bigDone && window.R3D?.face && merc(cur)) bigDone = R3D.face(big, merc(cur));
  }
  loop();
}
const R3D_DG = () => window.__r3d?.DG || null;
