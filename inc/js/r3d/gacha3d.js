// r3d 모집 무대 (js/app/gacha.js가 시간표 · 자리 계산을 그대로 하고 그림만 여기에): 어두운 돌벽의 큰 아치 문 · 붉은 카펫 · 깃발 · 횃불,
// 지원자는 원정과 같은 3D 모델 — 실루엣(검정) · 빛나는 실루엣(성급 색) · 원래 색, 문에서 쏟아지는 빛 · 빛기둥 · 조각 터짐. 툰 합성(외곽선 · 블룸) 그대로.
import * as THREE from 'three';
import { toon, roomMat } from './toon.js';
import { buildModel } from './actors3d.js';
import { makePost } from './post.js';

export function gachaStage(el, geo) {
  // geo: 2D 논리 좌표 → 월드 { DX, DB, fy, gap }
  const W2 = (px, py) => new THREE.Vector3((px - geo.DX) / geo.gap * 1.35, 0, (py - geo.DB) / (geo.fy - geo.DB) * 4.4);
  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  const gl = renderer.domElement; gl.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;'; el.prepend(gl);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c0810);
  scene.add(new THREE.HemisphereLight(0x8070b0, 0x1a1018, 0.45));
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 80); cam.position.set(0, 3.0, 9.6); cam.lookAt(0, 0.9, 1.6);
  const post = makePost(renderer, scene, cam, { bloom: 0.45 });
  const DG = window.__r3d?.DG;
  const lam = c => toon(new THREE.MeshLambertMaterial({ color: c }), false), glowM = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); scene.add(o); return o; };
  const dg = (n, x, y, z, s, ry = 0) => { const src = DG?.scene.getObjectByName(n); if (!src) return null; const o = src.clone(); o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = ry; o.traverse(m => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(q => roomMat(q, n === 'Torch')) : roomMat(m.material, n === 'Torch'); }); scene.add(o); return o; };
  // 바닥 · 벽 · 문
  for (let i = -6; i <= 6; i++) for (let j = 0; j < 7; j++) dg('Floor_Modular', i * 1.0, -0.065, j * 1.0 - 0.3, 0.5, ((i * 7 + j * 3) % 4) * Math.PI / 2);
  for (let i = -6; i <= 6; i++) { const w = dg('Wall_Modular', i, 1.6, -0.8, 0.5); if (w) w.scale.set(0.5, 1.6, 0.5); }
  const DW = 2.2, DH = 3.0;
  box(DW + 0.6, DH + 0.5, 0.5, lam(0x6a6878), 0, (DH + 0.5) / 2, -0.62); // 문틀
  const inner = box(DW, DH, 0.1, glowM(0xfff4c8, 1), 0, DH / 2, -0.4); // 안쪽 빛
  const leafM = lam(0x6a3a1e), leaves = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * DW / 2, 0, -0.3); const l = box(DW / 2, DH, 0.12, leafM, 0, DH / 2, 0); scene.remove(l); l.position.set(-s * DW / 4, DH / 2, 0); p.add(l); for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(DW / 2 - 0.05, 0.05, 0.14), lam(0x3a1f10)); b.position.set(-s * DW / 4, 0.3 + k * 0.62, 0); p.add(b); } scene.add(p); return p; });
  // 카펫 (문에서 앞으로 넓어짐)
  { const sh = new THREE.Shape(); sh.moveTo(-0.7, 0); sh.lineTo(0.7, 0); sh.lineTo(1.9, 6.2); sh.lineTo(-1.9, 6.2); sh.closePath(); const g = new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2); const m = new THREE.Mesh(g, lam(0x8a2430)); m.position.set(0, 0.012, -0.3); scene.add(m);
    for (const s of [-1, 1]) { const e = new THREE.Shape(); e.moveTo(s * 0.7, 0); e.lineTo(s * 0.78, 0); e.lineTo(s * 1.99, 6.2); e.lineTo(s * 1.9, 6.2); e.closePath(); const q = new THREE.Mesh(new THREE.ShapeGeometry(e).rotateX(Math.PI / 2), lam(0xd0a040)); q.position.set(0, 0.014, -0.3); scene.add(q); } }
  // 깃발 · 횃불
  for (const s of [-1, 1]) { const f = box(0.9, 2.2, 0.05, lam(0x8a2430), s * 2.8, 1.9, -0.52); box(0.3, 0.3, 0.06, lam(0xe0b04c), s * 2.8, 2.3, -0.48); dg('Torch', s * 1.75, 1.3, -0.5, 0.6, Math.PI); }
  const torchL = [-1, 1].map(s => { const L = new THREE.PointLight(0xff9a40, 6, 6, 1.6); L.position.set(s * 1.75, 2.1, 0); scene.add(L); return L; });
  const doorL = new THREE.PointLight(0xfff0c0, 0, 9, 1.4); doorL.position.set(0, 1.4, 0.4); scene.add(doorL);
  // 빛기둥 (높은 성급)
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  pillar.position.set(0, 3.5, 0.2); scene.add(pillar);
  // 사람들
  const ppl = new Map(), SIL = new THREE.MeshBasicMaterial({ color: 0x07050a }), WHITE = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.5, 1.5) });
  function person(a) {
    let p = ppl.get(a); if (p !== undefined) return p;
    const M = buildModel({ kind: 'hero', merc: a.m }); if (!M) return null;
    for (const n of ['W_Sword', 'W_Staff']) { const w = M.obj.getObjectByName(n); if (w) w.visible = false; } // 칼을 내민 자세가 줄 서기와 안 맞는다
    const root = new THREE.Group(); root.add(M.obj); scene.add(root);
    const meshes = []; M.obj.traverse(m => { if (m.isMesh) meshes.push({ m, orig: m.material }); });
    p = { ...M, root, meshes, mode: '', face: 0, last: null, glow: null, cur: null };
    p.play = k => { const c = M.A[M.clip(k)]; if (!c || p.cur === c) return; c.reset(); c.play(); if (p.cur) p.cur.crossFadeTo(c, 0.15, false); p.cur = c; };
    ppl.set(a, p); return p;
  }
  const setMode = (p, mode, col) => { const key = mode + col; if (p.mode === key) return; p.mode = key;
    const mat = mode === 'on' ? null : mode === 'white' ? WHITE : mode === 'glow' ? (p.glow = p.glow || new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.9) })) : SIL;
    for (const q of p.meshes) q.m.material = mat || q.orig; };
  // 조각 터짐
  const FX = [], OCT = new THREE.OctahedronGeometry(1, 0);
  function puff(px, py, col, n = 8, up = 0) { const c = W2(px, py); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(OCT, glowM(col, 2.2)), v = new THREE.Vector3(Math.random() * 2 - 1, 0.6 + Math.random() + up / 20, Math.random() * 2 - 1).normalize().multiplyScalar(2 + Math.random() * 2.5); m.position.copy(c).setY(0.9); const s0 = 0.04 + Math.random() * 0.04; scene.add(m); FX.push({ m, v, t: 0, life: 0.45 + Math.random() * 0.35, s0 }); } }
  let SW = 0, SH = 0;
  function fit() { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; if (w === SW && h === SH) return; SW = w; SH = h; post.resize(w, h, devicePixelRatio || 1); cam.aspect = w / h; cam.fov = w / h < 1.3 ? 48 : 34; cam.updateProjectionMatrix(); }
  const _v = new THREE.Vector3();
  return {
    // 문 열림 0~1 · 빛 색 · 빛기둥 색(없으면 null) · 시간
    door(op, col, pil, t) { leaves[0].rotation.y = -op * 1.7; leaves[1].rotation.y = op * 1.7; inner.material.color.set(col).multiplyScalar(op > 0 ? 0.85 : 0.05); doorL.color.set(col); doorL.intensity = 6 * op;
      pillar.material.opacity = pil ? 0.2 + 0.08 * Math.sin(t * 9) : Math.max(0, pillar.material.opacity - 0.05); if (pil) pillar.material.color.set(pil);
      torchL.forEach((L, i) => { L.intensity = 6 * (1 + 0.08 * Math.sin(t * 11 + i * 2)); }); },
    // 사람: 논리 좌표 · 걷는 중 · 'sil' | 'glow' | 'on' | 'white'
    person(a, px, py, moving, mode, col) { const p = person(a); if (!p) return null; const w = W2(px, py), d = p.last ? w.clone().sub(p.last) : null; p.last = w.clone(); p.root.position.copy(w); p.seen = true;
      if (moving && d && d.lengthSq() > 1e-7) { const want = Math.atan2(d.x, d.z); let k = want - p.face; k = Math.atan2(Math.sin(k), Math.cos(k)); p.face += k * 0.3; } else if (!moving) p.face += (0 - p.face) * 0.12;
      p.obj.rotation.y = p.face; p.play(moving ? 'move' : 'idle'); setMode(p, mode, col); return p; },
    hide(a) { const p = ppl.get(a); if (p) p.root.visible = false; },
    // 머리 위 화면 좌표 (논리 좌표 단위 · k = 화면 px / 논리 px)
    head(a, k) { const p = ppl.get(a); if (!p) return null; _v.copy(p.root.position).setY(p.H * 1.05).project(cam); return [(_v.x + 1) / 2 * SW / k, (1 - _v.y) / 2 * SH / k]; },
    puff,
    render(dt) { fit(); for (const p of ppl.values()) if (p) { p.mix.update(dt); p.root.visible = !!p.seen; p.seen = false; }
      for (let i = FX.length - 1; i >= 0; i--) { const q = FX[i]; q.t += dt; if (q.t > q.life) { scene.remove(q.m); q.m.material.dispose(); FX.splice(i, 1); continue; } q.m.position.addScaledVector(q.v, dt); q.v.y -= 7 * dt; const s = q.s0 * (1 - q.t / q.life); q.m.scale.set(s, s, s * 2.5); q.m.lookAt(q.m.position.clone().add(q.v)); }
      post.render(dt); },
    dispose() { renderer.dispose(); renderer.forceContextLoss(); },
  };
}
