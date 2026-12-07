// r3d 층: 게임 지도(r.map 타일)를 Quaternius 던전 조각으로 세운다. 타일 하나 = 월드 1 (타일 i의 가운데가 X = i, 지도 y → 월드 Z).
// 본 칸(r.seen)과 그 둘레 벽만 세운다 — 지도 · 문(ver) · 시야(seenVer)가 바뀌면 다시 세운다(조각마다 InstancedMesh라 싸다).
// 뒷벽(북 · 서)은 높게, 카메라 쪽(남 · 동)은 낮게. 모서리 기둥, 'o' 장애물 기둥, '~' 물, '>' 계단. 횃불은 뒷벽에 해시로 띄엄띄엄 — 빛은 r3d.js가 가까운 것만 켠다.
import * as THREE from 'three';
import { roomMat } from './toon.js';

const S = 0.5; // 조각 배율: Floor_Modular 2×2 → 타일 1×1
const SHOULDER = new URLSearchParams(location.search).get('cam') === 'shoulder'; // 숄더뷰: 사방 벽을 높게 (카메라 쪽 벽은 가까운 면 자르기로 뚫어 본다)
const WALL_H = 1.0, LOW_H = 0.14; // Wall_Modular 높이 2 × 배율 (뒷벽 2 · 앞벽 0.28)
const hs = (a, b) => { let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h >>> 0) / 4294967296; };

export function makeLevel(scene, DG) {
  const parts = new Map(); // 조각 이름 → [{ geo, mat, local }]
  function partsOf(name, torch) {
    const key = name + !!torch; if (parts.has(key)) return parts.get(key);
    const src = DG.scene.getObjectByName(name), out = [];
    if (!src) { parts.set(key, out); return out; }
    src.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(src.matrixWorld).invert();
    src.traverse(m => { if (!m.isMesh) return; const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.length === 1) out.push({ geo: m.geometry, mat: roomMat(mats[0], torch), local });
      else for (const g of m.geometry.groups) { const gg = m.geometry.clone(); gg.clearGroups(); gg.setDrawRange(g.start, g.count); out.push({ geo: gg, mat: roomMat(mats[g.materialIndex], torch), local }); } });
    parts.set(key, out); return out;
  }
  let group = null, built = '';
  const torches = []; // 횃불 불꽃 자리 (빛을 켤 후보)
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const mat4 = (x, y, z, ry, sx, sy, sz) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(sx, sy, sz));

  function build(r) {
    const m = r.map, W = m.w, H = m.h, seen = r.seen;
    const key = [m.ver || 0, r.seenVer || 0, W, H].join(':'); if (group && built === key && group.userData.map === m) return false;
    if (group) { scene.remove(group); group.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
    group = new THREE.Group(); group.userData.map = m; built = key; torches.length = 0;
    const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H) ? '#' : (m.c[j * W + i] ?? '#');
    const solid = (i, j) => { const c = at(i, j); return c === '#' || c === ' '; };
    const vis = (i, j) => i >= 0 && j >= 0 && i < W && j < H && (!seen || !!seen[j * W + i]);
    const put = new Map(); // 조각 이름 → 행렬들
    const add = (name, M) => { let a = put.get(name); if (!a) put.set(name, a = []); a.push(M); };
    const cols = new Set();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (solid(i, j) || !vis(i, j)) continue;
      const c = at(i, j);
      if (c === '~') add('#water', mat4(i, -0.08, j, 0, 1, 1, 1)); else add('Floor_Modular', mat4(i, -0.065, j, ((hs(i, j) * 4) | 0) * Math.PI / 2, S, S, S));
      if (c === 'o') add('Column', mat4(i, 0, j, 0, 0.32, 0.34, 0.32));
      if (c === '>') add('Trapdoor_open', mat4(i, 0, j, 0, S, S, S));
      // 벽: 이웃이 막힌 쪽 변마다 — 북(-Z) · 서(-X)는 뒷벽(높게), 남 · 동은 낮게
      for (const [dx, dy, back] of [[0, -1, 1], [-1, 0, 1], [0, 1, 0], [1, 0, 0]]) {
        if (!solid(i + dx, j + dy)) continue;
        const hi = back || SHOULDER, h = hi ? WALL_H : LOW_H, ex = i + dx * 0.5, ez = j + dy * 0.5, ry = dx ? Math.PI / 2 : 0;
        const F = SHOULDER && !back ? '|F' : ''; // 숄더뷰의 카메라 쪽 높은 벽: 따로 묶어 체스판 시점(배치)에선 낮춘다 — setFront
        add('Wall_Modular' + F, mat4(ex, h, ez, ry, S, h, S));
        if (hi && SHOULDER) add('Wall_Modular|T', mat4(ex, h * 3, ez, ry, S, h, S)); // 윗단은 따로 (체스판 시점에서 내려 숨긴다 — setFront) // 숄더뷰: 벽을 두 단으로 (낮은 시점에서 천장이 낮아 보이던 것 — 한 장을 늘리면 돌 무늬가 늘어난다)
        for (const k of [-0.5, 0.5]) { const cx = dx ? ex : i + k, cz = dx ? j + k : ez, ck = cx + ',' + cz; if (!cols.has(ck)) { cols.add(ck); add((hi ? '#colB' : '#colF') + (SHOULDER && hi ? '|C' : F), mat4(cx, 0, cz, 0, 0.2, hi ? (SHOULDER ? 1 : 0.5) : 0.08, 0.2)); } }
        if (hi && hs(i * 3 + dx, j * 7 + dy) < 0.22) { const nx = -dx, nz = -dy, tx = ex + nx * 0.14, tz = ez + nz * 0.14; add('#torch' + F, mat4(tx, SHOULDER ? 1.15 : 0.85, tz, dx ? (dx < 0 ? -Math.PI / 2 : Math.PI / 2) : (dy < 0 ? Math.PI : 0), 0.55, 0.55, 0.55)); torches.push(new THREE.Vector3(tx + nx * 0.3, SHOULDER ? 1.6 : 1.3, tz + nz * 0.3)); }
      }
    }
    // 기둥: 뒤 · 앞 같은 자리면 뒤(높은 것)만
    if (put.has('#colF')) put.set('#colF', put.get('#colF').filter(M => { const p = new THREE.Vector3().setFromMatrixPosition(M); return !(put.get('#colB') || []).some(B => new THREE.Vector3().setFromMatrixPosition(B).distanceToSquared(p) < 1e-4); }));
    front = new THREE.Group(); frontT = new THREE.Group(); top = new THREE.Group(); colG = new THREE.Group(); group.add(front, frontT, top, colG); setFront(frontK);
    for (const [name0, Ms] of put) {
      if (!Ms.length) continue; const isF = name0.endsWith('|F'), isT = name0.endsWith('|T'), isC = name0.endsWith('|C'), name = isF || isT || isC ? name0.slice(0, -2) : name0, dst = isC ? colG : isT ? top : !isF ? group : name === '#torch' ? frontT : front;
      if (name === '#water') { const im = new THREE.InstancedMesh(WATER_G, WATER_M, Ms.length); Ms.forEach((M, k) => im.setMatrixAt(k, M)); group.add(im); continue; }
      const piece = name === '#torch' ? 'Torch' : name.startsWith('#col') ? 'Column' : name, ps = partsOf(piece, name === '#torch');
      for (const pt of ps) { const im = new THREE.InstancedMesh(pt.geo, pt.mat, Ms.length); Ms.forEach((M, k) => im.setMatrixAt(k, _m.multiplyMatrices(M, pt.local))); im.receiveShadow = true; im.frustumCulled = false; dst.add(im); }
    }
    scene.add(group); return true;
  }
  let front = null, frontT = null, top = null, colG = null, frontK = 1;
  // 카메라 쪽 높은 벽의 높이 배율 (1 = 높게 · 낮은 벽 높이까지) — 숄더뷰가 체스판 시점으로 넘어갈 때
  function setFront(k) { frontK = k; if (!front) return; front.scale.y = LOW_H / WALL_H + (1 - LOW_H / WALL_H) * k; frontT.visible = k > 0.6; top.scale.y = 0.34 + 0.66 * k; top.visible = k > 0.02; colG.scale.y = 0.5 + 0.5 * k; }
  return { build, torches, setFront, get group() { return group; } };
}
const WATER_G = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), WATER_M = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2a5a8a).multiplyScalar(0.9) });
