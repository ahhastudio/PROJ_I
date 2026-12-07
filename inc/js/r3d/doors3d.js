// r3d 문: 다음 방 고르기의 문(DIVEUI.doors — { x, y, kind, shut })마다 그 문의 상태대로 3D 문을 세운다 (Quaternius 던전 조각 + 툰 재질).
//   kind: door 그냥 문(닫힌 문짝) · open 지나온 문(빈 아치) · lock 잠긴 문(사슬 X + 자물쇠) · bars 창살 · seal 마법 봉인(빛나는 문양 · 보랏빛) · rubble 무너진 길(아치를 메운 돌무더기)
//         trap 함정(문 앞 가시판) · dark 어둠(아치 안이 검은 안개) · sleep 잠듦(그냥 문)
//   문은 2칸 너비 통로의 가운데(반 칸 좌표). 통로 양옆 벽이 어느 쪽인지 보고 돌린다. 장식은 지금 방(앞장선 영웅) 쪽 면에 붙인다.
import * as THREE from 'three';
import { roomMat, toon } from './toon.js';

const lam = (c, e) => { const m = toon(new THREE.MeshLambertMaterial({ color: c }), false); if (e) { m.emissive = new THREE.Color(e); m.emissiveIntensity = 1.6; } return m; };
const IRON = lam(0x3a3c48), GOLD = lam(0xe0aa44), ROCK = lam(0x6a6470), FOG = new THREE.MeshBasicMaterial({ color: 0x05040a, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
const RUNE = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb070ff).multiplyScalar(2.2), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
const hs = (a, b) => { let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h >>> 0) / 4294967296; };

export function makeDoors(scene, DG) {
  const piece = (name, s = 1) => { const src = DG.scene.getObjectByName(name); if (!src) return new THREE.Group(); const o = src.clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(s);
    o.traverse(m => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(q => roomMat(q)) : roomMat(m.material); }); return o; };
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  let group = null, key = '', runes = [];
  const solidAt = (m, x, y) => { const i = Math.round(x), j = Math.round(y); if (i < 0 || j < 0 || i >= m.w || j >= m.h) return true; const c = m.c[j * m.w + i]; return c === '#' || c === ' ' || c == null; };
  // 문 하나: 지역 좌표에서 문 면은 X를 따라 (너비 2), 앞(지금 방 쪽)은 +Z
  function build(d, side) {
    const g = new THREE.Group(), k = d.kind;
    g.add(piece('Arch', 1)); // 틀은 늘
    if (k !== 'open' && k !== 'rubble' && k !== 'dark') { const leaf = piece(k === 'bars' ? 'Arch_bars' : 'Arch_Door', 1), bb = new THREE.Box3().setFromObject(leaf), c = bb.getCenter(new THREE.Vector3());
      leaf.position.x -= c.x; leaf.position.z -= c.z; g.add(leaf); } // 문짝 · 창살: 경첩 쪽에 원점이 있어 가운데로 옮긴다
    const f = 0.18 * side; // 문 면에서 지금 방 쪽으로 띄움
    if (k === 'lock') { // 사슬 X + 가운데 자물쇠
      for (const a of [0.62, -0.62]) { const c = box(2.1, 0.07, 0.07, IRON); c.position.set(0, 1.05, f); c.rotation.z = a; g.add(c); }
      const body = box(0.32, 0.28, 0.12, GOLD); body.position.set(0, 0.98, f + 0.06 * side); g.add(body);
      const sh = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 16, Math.PI), IRON); sh.position.set(0, 1.12, f + 0.06 * side); g.add(sh); }
    if (k === 'seal') { // 빛나는 문양: 바깥 고리 · 안 고리 · 별 모양 선
      const rg = new THREE.Group(); rg.position.set(0, 1.1, f);
      rg.add(new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 48), RUNE), new THREE.Mesh(new THREE.RingGeometry(0.4, 0.43, 6), RUNE));
      for (let i = 0; i < 5; i++) { const l = box(1.15, 0.035, 0.01, RUNE); l.rotation.z = i * Math.PI / 5; rg.add(l); }
      if (side < 0) rg.rotation.y = Math.PI; g.add(rg); runes.push(rg);
      const L = new THREE.PointLight(0xa060ff, 3, 4, 1.6); L.position.set(0, 1.2, f * 3); g.add(L); }
    if (k === 'rubble') { // 아치를 메운 돌무더기
      for (let i = 0; i < 14; i++) { const r = 0.16 + hs(i, d.x * 7) * 0.22, m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), ROCK); m.position.set((hs(d.y, i) - 0.5) * 1.6, r * 0.7 + (i > 8 ? 0.45 + hs(i, 3) * 0.6 : 0), (hs(i, d.y) - 0.5) * 0.5); m.rotation.set(i, i * 2, 0); g.add(m); } }
    if (k === 'dark') { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1), FOG); p.position.set(0, 1.05, 0); g.add(p); }
    if (k === 'trap') { const t = piece('Trap_spikes', 0.5); t.position.set(0, 0.01, 0.75 * side); g.add(t); }
    if (d.shut) g.traverse(m => { if (m.isMesh && m.material !== RUNE && m.material !== FOG) { m.material = m.material.clone(); m.material.color?.multiplyScalar(0.7); } }); // 못 넘는 문: 조금 어둡게
    return g;
  }
  return {
    sync(r, t) {
      const L = typeof DIVEUI !== 'undefined' && DIVEUI.doors ? DIVEUI.doors() : [], m = r.map;
      const k = L.map(d => `${d.x},${d.y},${d.kind},${d.shut ? 1 : 0}`).join(';') + '|' + (m?.ver || 0);
      if (k !== key) { key = k; if (group) scene.remove(group); group = new THREE.Group(); runes = [];
        const P = r.party.find(p => !p.dead) || r.party[0];
        for (const d of L) {
          // 통로 양옆(문 면을 따라 1.5칸)이 벽이면 문 면은 X를 따라간다, 아니면 Z를 따라간다
          const alongX = solidAt(m, d.x - 1.5, d.y) && solidAt(m, d.x + 1.5, d.y), ry = alongX ? 0 : Math.PI / 2;
          const nx = alongX ? 0 : 1, nz = alongX ? 1 : 0, side = P ? (((P.x - d.x) * nx + (P.y - d.y) * nz) >= 0 ? 1 : -1) : 1;
          const g = build(d, side); g.position.set(d.x, 0, d.y); g.rotation.y = ry; group.add(g); }
        scene.add(group); }
      for (const rg of runes) { rg.rotation.z = t * 0.6; RUNE.opacity = 0.7 + 0.25 * Math.sin(t * 3); }
    },
  };
}
