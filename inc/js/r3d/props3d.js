// r3d 소품: 방 장식(지도 생성기의 decor — voxel.js decorate와 같은 이름 · 자리), 상자(r.chests), 장면 소품(r.map.props — sc), 드러난 함정(r.ex.traps), 무덤,
// 바닥 표시(배치 칸 DEP_GROUND · 직접 조종 고리 RT_GROUND). 본 칸에 있는 것만. 목록이 바뀌면(자리 · 상태) 다시 세운다.
import * as THREE from 'three';
import { roomMat, toon } from './toon.js';

const hs = (a, b) => { let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h >>> 0) / 4294967296; };
export function makeProps(scene, DG) {
  const piece = (name, x, z, ry = 0, s = 0.5, sy = s) => {
    const src = DG.scene.getObjectByName(name); if (!src) return null; const o = src.clone(); o.position.set(x, 0, z); o.rotation.set(0, ry, 0); o.scale.set(s, sy, s);
    o.traverse(m => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(q => roomMat(q)) : roomMat(m.material); }); return o;
  };
  const flat = (col, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), toon(new THREE.MeshLambertMaterial({ color: col }), false)); m.position.y = 0.012; return m; };
  const rock = (s, col = 0x5a5f70) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), toon(new THREE.MeshLambertMaterial({ color: col, flatShading: true }), false)); m.position.y = s * 0.6; m.rotation.set(s * 7, s * 13, 0); return m; };
  // 장식 이름 → 만들기 (x, z = 가운데 타일)
  const DEC = {
    pillar: (x, z) => piece('Column', x, z, 0, 0.32, 0.5), brokenpillar: (x, z) => { const g = new THREE.Group(), r = rock(0.16); r.position.set(0.45, 0.1, 0.2); g.add(piece('Column', 0, 0, 0, 0.32, 0.18), r); g.position.set(x, 0, z); return g; },
    boulder: (x, z) => { const m = rock(0.55); m.position.set(x, 0.33, z); return m; }, rubble: (x, z) => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const r = rock(0.07 + hs(x * 9 + i, z) * 0.1); r.position.set((hs(i, x) - .5) * 0.9, 0.05, (hs(z, i) - .5) * 0.9); g.add(r); } g.position.set(x, 0, z); return g; },
    debris: (x, z) => DEC.rubble(x, z), bones: (x, z) => piece('Skull', x, z, hs(x, z) * 6, 0.45), web: (x, z) => piece('Cobweb', x, z, hs(x, z) * 6, 0.45),
    crate: (x, z) => piece('Crate', x, z, hs(x, z) * 3, 0.45), barrel: (x, z) => piece(hs(x, z) < .5 ? 'Barrel' : 'Barrel2', x, z, hs(z, x) * 6, 0.45), urn: (x, z) => piece('Vase', x, z, hs(x, z) * 6, 0.5),
    statue: (x, z) => piece('Statue_Horse', x, z, -Math.PI / 4, 0.3), rug: (x, z) => flat(0x7a2430, 1.6, 1.1).translateX(x).translateZ(z), altar: (x, z) => piece('Pedestal', x, z, 0, 0.45),
    chest: (x, z) => piece('Chest', x, z, 0, 0.45), table: (x, z) => piece('Table_Small', x, z, 0, 0.45), bedroll: (x, z) => flat(0x4a6a5a, 0.5, 1.0).translateX(x).translateZ(z),
    stairs: (x, z) => piece('Stairs_Modular', x, z, Math.PI, 0.35), pool: (x, z, o) => { const m = new THREE.Mesh(new THREE.CircleGeometry((o.r || 1.2) * 1.2, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x24507a })); m.position.set(x, 0.015, z); return m; },
  };
  // 장면 소품 (props.js drawScene · drawScene2)
  const SC = { camp: 'Woodfire', merchant: 'Table_Small', cage: 'Arch_bars', shrine: 'Pedestal2', hoard: 'Coin_Pile', stranger: 'Bag_Standing', mercy: 'Bag_Standing', trap: 'Trap_spikes', post: 'Fence_Straight_Modular', band: 'Banner',
    throne: 'Chair', sack: 'Bag_Standing', box: 'Crate', statue: 'Statue_Horse', stele: 'Pedestal', plate: 'Trapdoor', pit: 'Trapdoor_open', door: 'Arch_Door_bottompivot' };
  let gDec = null, decKey = '', gDyn = null, dynKey = '';
  const KK = () => (G.Floor && G.Floor.K) || 2;
  function decorOf(m) { const R0 = typeof CRAWL !== 'undefined' && CRAWL.st && CRAWL.st.map, L = R0 && R0._lay; if (!L || L.COLS * KK() !== m.w || L.ROWS * KK() !== m.h) return [];
    const out = []; for (const id in L.room) for (const o of L.room[id].decor || []) out.push([o, o.tx != null ? o.tx + (o.s || 1) / 2 - 0.5 : (o.x + 0.5) * KK() - 0.5, o.ty != null ? o.ty + (o.s || 1) / 2 - 0.5 : (o.y + 0.5) * KK() - 0.5]); return out; }
  const seenAt = (r, x, y) => !r.seen || !!r.seen[Math.round(y) * r.map.w + Math.round(x)];
  function rebuild(old, list) { if (old) scene.remove(old); const g = new THREE.Group(); for (const o of list) if (o) g.add(o); scene.add(g); return g; }
  // 바닥 표시: 칸 판(재사용) · 고리
  const tileG = new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2), mk = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false });
  const MAXT = 256, depZ = new THREE.InstancedMesh(tileG, mk(0x78c8ff, 0.22), MAXT), depMe = new THREE.InstancedMesh(tileG, mk(0x78c8ff, 0.5), 16), depTo = new THREE.Mesh(tileG, mk(0xffd45a, 0.55));
  for (const m of [depZ, depMe, depTo]) { m.position.y = 0.02; m.frustumCulled = false; m.renderOrder = 2; scene.add(m); }
  const depFoe = new THREE.InstancedMesh(tileG, mk(0xff4a3a, 0.45), 64); depFoe.position.y = 0.021; depFoe.frustumCulled = false; depFoe.renderOrder = 2; scene.add(depFoe); // 배치 중 적 발밑의 붉은 칸
  const ringM = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), mk(0xffd45a, 0.85)); ringM.position.y = 0.025; ringM.renderOrder = 2; scene.add(ringM);
  const _m = new THREE.Matrix4();
  function ground(r) {
    const dg = window.DEP_GROUND;
    const fs = (dg || window.TAC_ON) && r ? (r.mons || []).filter(m => m.hp > 0 && m.aggro && seenAt(r, m.x, m.y)).slice(0, 64) : []; depFoe.count = fs.length; depFoe.visible = fs.length > 0;
    fs.forEach((m, i) => { const c = (G.Dnd?.cells ? G.Dnd.cells(m) : 1), o = (c - 1) / 2; depFoe.setMatrixAt(i, _m.makeScale(c, 1, c).setPosition(Math.round(m.x) + o, 0, Math.round(m.y) + o)); }); if (fs.length) depFoe.instanceMatrix.needsUpdate = true;
    if (dg) { depZ.count = Math.min(MAXT, dg.z.length); dg.z.slice(0, MAXT).forEach(([x, y], i) => depZ.setMatrixAt(i, _m.makeTranslation(x, 0, y))); depZ.instanceMatrix.needsUpdate = true;
      depMe.count = Math.min(16, dg.me.length); dg.me.slice(0, 16).forEach(([x, y], i) => depMe.setMatrixAt(i, _m.makeTranslation(x, 0.001, y))); depMe.instanceMatrix.needsUpdate = true;
      depTo.visible = !!dg.to; if (dg.to) depTo.position.set(dg.to[0], 0.022, dg.to[1]); depZ.visible = depMe.visible = true; }
    else depZ.visible = depMe.visible = depTo.visible = false;
    const g = (window.RT_GROUND || [])[0]; ringM.visible = !!g; if (g) { ringM.position.set(g.x, 0.025, g.y); ringM.scale.setScalar(g.r); ringM.material.color.setRGB(g.col[0] / 255, g.col[1] / 255, g.col[2] / 255); }
  }
  function sync(r, t) {
    const m = r.map;
    const dk = (m.ver || 0) + ':' + (r.seenVer || 0) + ':' + m.w;
    if (dk !== decKey || gDec?.userData.map !== m) { decKey = dk; gDec = rebuild(gDec, decorOf(m).filter(([, x, y]) => seenAt(r, x, y)).map(([o, x, y]) => { try { return DEC[o.k]?.(x, y, o) || null; } catch (err) { console.error('r3d 장식', o.k, err); return null; } })); gDec.userData.map = m; }
    const ch = (r.chests || []).filter(c => seenAt(r, c.x, c.y)), pr = (m.props || []).filter(P => seenAt(r, P.fx ?? P.x, P.fy ?? P.y)), tr = (r.ex && r.ex.map === m && r.ex.traps || []).filter(T0 => !T0.hidden), gv = (G.iso?.graves || []).filter(g => g.map === m && seenAt(r, g.x, g.y));
    const yk = [ch.map(c => c.x + ',' + c.y).join(';'), pr.map(P => P.x + ',' + P.y + P.sc + P.state).join(';'), tr.map(T0 => T0.x + ',' + T0.y).join(';'), gv.length, r.seenVer].join('|');
    if (yk !== dynKey) { dynKey = yk; const L = [];
      for (const c of ch) L.push(piece(c.mimic && c._mark ? 'Chest_Gold' : 'Chest', c.x, c.y, Math.PI / 4 * (hs(c.x, c.y) < .5 ? 1 : -1) + Math.PI, 0.42));
      for (const P of pr) { if (P.sc) { const n = SC[P.sc]; if (n) L.push(piece(n, P.x, P.y, 0, P.sc === 'cage' ? 0.3 : 0.45)); if (P.sc === 'merchant') L.push(piece('Bag_Coins', P.x + 0.5, P.y, 0, 0.45)); continue; }
        if (P.state === 'ash') { const o = rock(0.14, 0x3a3434); o.position.set(P.x, 0.08, P.y); L.push(o); } else L.push(piece(P.state === 'open' ? 'Chest_Gold' : 'Chest', P.x, P.y, Math.PI, 0.42)); }
      for (const T0 of tr) L.push(piece('Trap_spikes', T0.x, T0.y, 0, 0.45));
      for (const g of gv) { const o = piece('Skull', g.x, g.y, 0, 0.45); L.push(o); const f = flat(0x3a3028, 0.7, 0.9); f.position.set(g.x, 0.013, g.y); L.push(f); }
      gDyn = rebuild(gDyn, L); }
    // 경고 표시(!)가 붙은 상자는 흔들린다
    ground(r);
  }
  return { sync };
}
