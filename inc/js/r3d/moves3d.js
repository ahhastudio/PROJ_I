// r3d 손으로 짠 동작: 모델에 든 동작(Quaternius) 말고, 열쇠 장면마다 몸의 자세를 적어 AnimationClip을 만든다.
//   몸 기준 축: +Z 앞 · +Y 위 · +X 몸의 왼쪽 (오른쪽 = −X).
//   몸통 · 머리(sp · ch · hd)는 바탕에서 더 돌리는 각(도) [x 숙임(+ 앞으로), y 비틀기(+ 왼쪽으로), z 옆 기울임(+ 오른쪽으로)].
//   팔(aR 위팔 · fR 아래팔 · aL · fL)은 가리킬 방향 [x, y, z, 비틀기(도)] — 뼈대마다 축이 달라도 같은 그림이 된다. 안 적으면 부모를 따라 바탕 그대로.
//   bR = 오른손 무기 끝이 가리킬 방향 [x, y, z] (손목을 돌린다 — 손에 든 무기 조각의 길이 방향을 재어 둔다. 무기가 없으면 무시).
//   다리는 발을 디딘 채(두 뼈 IK) 엉덩이 위치 hip: [옆, 위, 앞]과 발 옮김 kR · kL: [옆, 위, 앞]으로 정한다 (키에 대한 비율).
//   바탕 자세 = 그 모델의 서 있기 동작 첫 장면. 두 뼈대: 영웅(hero_m/f) · Quaternius 몬스터(오크 · 예티 · 악마 · 도적 …) — 이름표 B로 같이 적는다.
//   동작마다 hit = 맞는 순간(초). 배우는 이 순간이 게임의 모으기(WIND) 끝과 맞게 빠르기를 정한다 (actors3d.js).
import * as THREE from 'three';

const B = { // 이름표 → [영웅 뼈, 몬스터 뼈] (GLTFLoader는 이름의 '.'을 지운다)
  hip: ['pelvis', 'Hips'], sp: ['spine_01', 'Abdomen'], ch: ['spine_03', 'Torso'], hd: ['Head', 'Head'],
  hR: ['hand_r', 'WeaponR'], aR: ['upperarm_r', 'UpperArmR'], fR: ['lowerarm_r', 'LowerArmR'], aL: ['upperarm_l', 'UpperArmL'], fL: ['lowerarm_l', 'LowerArmL'],
  tR: ['thigh_r', 'UpperLegR'], cR: ['calf_r', 'LowerLegR'], pR: ['foot_r', 'FootR'], tL: ['thigh_l', 'UpperLegL'], cL: ['calf_l', 'LowerLegL'], pL: ['foot_l', 'FootL'],
};
const LIMB = new Set(['aR', 'fR', 'aL', 'fL']), ROT = new Set(['sp', 'ch', 'hd']);

// 동작: 열쇠 장면 [{ t, e(이 장면으로 가는 느낌: 'in' 천천히 · 'out' 확 · 'io' 기본), ... }]. 맞는 순간 = hit
export const MOVES = {
  // 한손 가로 베기: 오른쪽 뒤로 감았다가 왼쪽 앞으로 쓸어 벤다
  slash: { hit: 0.34, keys: [
    { t: 0 },
    { t: 0.24, e: 'io', ch: [0, -45, 0], sp: [0, -15, 0], bR: [-0.5, 0.45, -0.75], aR: [-0.8, 0.35, -0.45], fR: [-0.3, 0.5, -0.8], aL: [0.6, -0.6, 0.4], fL: [0.2, -0.2, 1], hip: [0, -0.02, -0.02] },
    { t: 0.34, e: 'out', ch: [8, 40, 0], sp: [4, 15, 0], bR: [0.55, 0.05, 0.85], aR: [-0.1, -0.05, 1], fR: [0.6, 0, 0.8], aL: [0.7, -0.6, -0.3], fL: [0.4, -0.5, -0.6], hip: [0, -0.05, 0.06], kR: [0, 0, 0.14] },
    { t: 0.48, e: 'in', ch: [10, 55, 0], sp: [5, 20, 0], bR: [0.95, -0.1, 0.2], aR: [0.5, -0.15, 0.85], fR: [0.9, -0.1, 0.4], aL: [0.7, -0.6, -0.3], fL: [0.4, -0.5, -0.6], hip: [0, -0.05, 0.06], kR: [0, 0, 0.14] },
    { t: 0.8, e: 'io' } ] },
  // 한손 찌르기: 팔꿈치를 뒤로 당겼다가 앞으로 내밀며 내딛는다
  thrust: { hit: 0.3, keys: [
    { t: 0 },
    { t: 0.2, e: 'io', ch: [-5, -30, 0], sp: [0, -10, 0], bR: [0, 0.05, 1], aR: [-0.6, -0.2, -0.75], fR: [0, 0, 1], aL: [0.5, -0.2, 0.8], fL: [0.1, 0.3, 1], hip: [0, -0.02, -0.04] },
    { t: 0.3, e: 'out', ch: [12, 15, 0], sp: [8, 5, 0], bR: [0, 0.05, 1], aR: [-0.15, 0.15, 1], fR: [-0.05, 0.1, 1], aL: [0.6, -0.4, -0.6], fL: [0.3, -0.6, -0.6], hip: [0, -0.06, 0.1], kR: [0, 0, 0.18] },
    { t: 0.44, e: 'in', ch: [12, 15, 0], sp: [8, 5, 0], bR: [0, 0.05, 1], aR: [-0.15, 0.15, 1], fR: [-0.05, 0.1, 1], aL: [0.6, -0.4, -0.6], fL: [0.3, -0.6, -0.6], hip: [0, -0.06, 0.1], kR: [0, 0, 0.18] },
    { t: 0.75, e: 'io' } ] },
  // 양손 내려찍기: 두 팔을 머리 위로 들어 길게 버티다 내리찍는다 (모으기가 길다 — 큰 몬스터 강공격도 이것)
  heavy: { hit: 0.62, keys: [
    { t: 0 },
    { t: 0.32, e: 'io', ch: [-25, 0, 0], sp: [-8, 0, 0], hd: [-10, 0, 0], bR: [0, 0.2, -1], aR: [-0.25, 0.9, -0.35], fR: [0.3, 0.4, -0.85], aL: [0.25, 0.9, -0.35], fL: [-0.3, 0.4, -0.85], hip: [0, -0.01, -0.03] },
    { t: 0.52, e: 'in', ch: [-30, 0, 0], sp: [-10, 0, 0], hd: [-12, 0, 0], bR: [0, 0.25, -1], aR: [-0.2, 0.95, -0.4], fR: [0.3, 0.3, -0.9], aL: [0.2, 0.95, -0.4], fL: [-0.3, 0.3, -0.9], hip: [0, 0, -0.04] },
    { t: 0.62, e: 'out', ch: [40, 0, 0], sp: [18, 0, 0], hd: [10, 0, 0], bR: [0, -0.55, 0.85], aR: [-0.15, -0.3, 0.95], fR: [0.1, -0.6, 0.8], aL: [0.15, -0.3, 0.95], fL: [-0.1, -0.6, 0.8], hip: [0, -0.1, 0.06], kL: [0, 0, 0.16] },
    { t: 0.85, e: 'in', ch: [42, 0, 0], sp: [20, 0, 0], hd: [10, 0, 0], bR: [0, -0.7, 0.7], aR: [-0.15, -0.35, 0.95], fR: [0.1, -0.65, 0.75], aL: [0.15, -0.35, 0.95], fL: [-0.1, -0.65, 0.75], hip: [0, -0.1, 0.06], kL: [0, 0, 0.16] },
    { t: 1.25, e: 'io' } ] },
  // 단검 연속 찌르기: 짧게 두 번
  stab2: { hit: 0.18, keys: [
    { t: 0 },
    { t: 0.12, e: 'io', ch: [0, -25, 0], bR: [0, 0, 1], aR: [-0.6, -0.2, -0.7], fR: [0, 0, 1], hip: [0, -0.03, -0.02] },
    { t: 0.18, e: 'out', ch: [10, 12, 0], bR: [0, 0.05, 1], aR: [-0.15, 0.1, 1], fR: [-0.05, 0.05, 1], hip: [0, -0.05, 0.08], kR: [0, 0, 0.12] },
    { t: 0.28, e: 'io', ch: [0, -20, 0], bR: [0, 0, 1], aR: [-0.55, -0.2, -0.6], fR: [0, 0, 1], hip: [0, -0.04, 0.04], kR: [0, 0, 0.12] },
    { t: 0.34, e: 'out', ch: [12, 15, 0], bR: [0, 0.05, 1], aR: [-0.12, 0.15, 1], fR: [-0.05, 0.1, 1], hip: [0, -0.06, 0.1], kR: [0, 0, 0.16] },
    { t: 0.46, e: 'in', ch: [12, 15, 0], bR: [0, 0.05, 1], aR: [-0.12, 0.15, 1], fR: [-0.05, 0.1, 1], hip: [0, -0.06, 0.1], kR: [0, 0, 0.16] },
    { t: 0.72, e: 'io' } ] },
};

const EASE = { in: u => u * u * u, out: u => 1 - (1 - u) ** 3, io: u => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2) };
const D2R = Math.PI / 180, FPS = 30, V = (a = 0, b = 0, c = 0) => new THREE.Vector3(a, b, c);

// 열쇠 i → i+1 사이 어디쯤인가: [앞 열쇠, 뒤 열쇠, 섞는 몫]
function seg(mv, t) {
  const K = mv.keys; let i = 0; while (i < K.length - 2 && K[i + 1].t <= t) i++;
  const a = K[i], b = K[i + 1], u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1))); return [a, b, EASE[b.e || 'io'](u)];
}
// 좌우를 뒤집은 동작 (왼손에 무기를 쥔 모델 — 오크): R ↔ L · x를 뒤집고 비틀기 · 옆 기울임도 뒤집는다 (bR는 오른손 무기라 버린다)
const SW = { aR: 'aL', aL: 'aR', fR: 'fL', fL: 'fR', kR: 'kL', kL: 'kR' };
const flip = mv => ({ hit: mv.hit, keys: mv.keys.map(k => { const o = {}; for (const [n, v] of Object.entries(k)) { if (n === 't' || n === 'e') { o[n] = v; continue; } if (n === 'bR') continue;
  o[SW[n] || n] = ROT.has(n) ? [v[0], -v[1], -v[2]] : [-v[0], ...v.slice(1)]; } return o; }) });
const mix3 = (p, q, w) => [0, 1, 2].map(j => (p?.[j] || 0) + ((q?.[j] || 0) - (p?.[j] || 0)) * w);

// 모델 obj(아직 크기 · 자리를 바꾸기 전, 장면에 붙기 전) · 서 있기 동작 idle(AnimationAction) · left = 왼손잡이(좌우 반전)로 MOVES를 AnimationClip들로. clip.userData.hit = 맞는 순간
export function buildMoves(obj, idle, left = false) {
  const bones = []; obj.traverse(o => { if (o.isBone) bones.push(o); });
  const rig = bones.some(o => o.name === 'pelvis') ? 0 : 1, find = k => bones.find(o => o.name === B[k][rig]);
  const J = {}; for (const k of Object.keys(B)) J[k] = find(k);
  if (!J.ch || !J.aR || !J.fR) return [];
  if (idle) { idle.reset().play(); idle.getMixer().update(0); }
  obj.updateMatrixWorld(true);
  // 바탕 자세: 지역 · 세계(뿌리 기준 — obj는 단위 변환)
  const rest = new Map(); for (const o of bones) rest.set(o, { q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone(), wp: o.getWorldPosition(V()), wq: o.getWorldQuaternion(new THREE.Quaternion()) });
  if (idle) idle.stop();
  let top = 0; for (const o of bones) top = Math.max(top, rest.get(o).wp.y);
  // 팔다리 뼈가 가리키는 쪽(뼈 지역): 다음 마디(자식 뼈 자리 평균 · 종아리는 발)
  const kids = o => bones.filter(c => c.parent === o);
  const endW = (o, nxt) => nxt ? rest.get(nxt).wp.clone() : (() => { const c = kids(o); if (!c.length) return null; const s = V(); for (const x of c) s.add(rest.get(x).wp); return s.divideScalar(c.length); })();
  const axis = new Map(); // 뼈 → 지역 방향
  const setAxis = (o, nxt) => { if (!o) return; const e = endW(o, nxt); if (!e) return; const r = rest.get(o); axis.set(o, e.sub(r.wp).normalize().applyQuaternion(r.wq.clone().invert())); };
  setAxis(J.aR, J.fR); setAxis(J.fR); setAxis(J.aL, J.fL); setAxis(J.fL); setAxis(J.tR, J.cR); setAxis(J.cR, J.pR); setAxis(J.tL, J.cL); setAxis(J.cL, J.pL);
  if (J.hR) { const inv = new THREE.Matrix4(), box = new THREE.Box3(), r = rest.get(J.hR); J.hR.updateMatrixWorld(true); inv.copy(J.hR.matrixWorld).invert(); // 손에 든 무기 조각(뼈 아닌 것)의 상자 가운데 쪽 = 무기 끝 방향
    J.hR.traverse(m => { if (m.isMesh && !m.isSkinnedMesh) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))); } });
    if (!box.isEmpty()) { const c = box.getCenter(V()); if (c.length() > 1e-6) axis.set(J.hR, c.normalize()); } void r; }
  const legs = ['R', 'L'].map(s => { const t = J['t' + s], c = J['c' + s], p = J['p' + s]; if (!t || !c || !p) return null;
    return { s, t, c, p, L1: rest.get(c).wp.distanceTo(rest.get(t).wp), L2: rest.get(p).wp.distanceTo(rest.get(c).wp), foot0: rest.get(p).wp.clone(), under: c === p.parent }; }).filter(Boolean);
  const tagOf = new Map(Object.entries(J).filter(([, o]) => o).map(([k, o]) => [o, k]));
  const moved = new Set(bones); // 트랙을 낼 뼈: 전부 (동작에 안 든 뼈는 바탕 자세 그대로 — 안 넣으면 직전 자세를 물려받는다)
  const order = bones.filter(o => [...moved].some(m => m === o || isAnc(o, m))); // 위에서부터 (traverse 순서)
  const out = [];
  for (const [name, mv0] of Object.entries(MOVES)) { const mv = left ? flip(mv0) : mv0;
    const T = mv.keys[mv.keys.length - 1].t, n = Math.round(T * FPS) + 1, times = new Float32Array(n);
    const qv = new Map([...moved].map(o => [o, new Float32Array(n * 4)])), pv = new Map();
    for (let f = 0; f < n; f++) {
      const t = Math.min(T, f / FPS); times[f] = t; const [ka, kb, w] = seg(mv, t), M = new Map();
      const hipOff = mix3(ka.hip, kb.hip, w);
      // 발 목표(뿌리 기준 세계): 디딘 자리 + 옮김
      const goal = {}; for (const L of legs) { const k = mix3(ka['k' + L.s], kb['k' + L.s], w); goal[L.s] = L.foot0.clone().add(V(-k[0] * top, k[1] * top, k[2] * top)); }
      for (const o of order) {
        const r = rest.get(o), pm = o.parent && M.has(o.parent) ? M.get(o.parent) : worldM(o.parent, rest, M);
        const pq = new THREE.Quaternion(); pm.decompose(V(), pq, V());
        let lq = r.q.clone(), lp = r.p.clone(); const k = tagOf.get(o);
        if (k === 'hip') { const wp = r.wp.clone().add(V(-hipOff[0] * top, hipOff[1] * top, hipOff[2] * top)); lp = wp.applyMatrix4(pm.clone().invert()); }
        let wq = pq.clone().multiply(lq);
        if (k && ROT.has(k)) { const e = mix3(ka[k], kb[k], w); if (e[0] || e[1] || e[2]) wq = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0] * D2R, e[1] * D2R, -e[2] * D2R, 'YXZ')).multiply(wq); }
        const lk = k === 'hR' ? 'bR' : k;
        if (lk && (LIMB.has(lk) || lk === 'bR') && axis.has(o) && (ka[lk] || kb[lk])) { const k = lk; const now = axis.get(o).clone().applyQuaternion(wq);
          const da = ka[k] ? V(...ka[k]).normalize() : now, db = kb[k] ? V(...kb[k]).normalize() : now, d = slerpV(da, db, w);
          wq = new THREE.Quaternion().setFromUnitVectors(now, d).multiply(wq);
          const tw = ((ka[k]?.[3] || 0) * (1 - w) + (kb[k]?.[3] || 0) * w) * D2R; if (tw) wq = new THREE.Quaternion().setFromAxisAngle(d, tw).multiply(wq); }
        const L = legs.find(l => l.t === o || l.c === o);
        if (L && axis.has(o)) { // 다리: 두 뼈 IK (무릎은 앞으로)
          const jw = V().setFromMatrixPosition(pm.clone().multiply(new THREE.Matrix4().compose(lp, lq, r.s)));
          const gp = goal[L.s];
          if (o === L.t) { const to = gp.clone().sub(jw), dd = Math.min(to.length(), (L.L1 + L.L2) * 0.999), u = to.normalize();
            const ca = Math.max(-1, Math.min(1, (L.L1 * L.L1 + dd * dd - L.L2 * L.L2) / (2 * L.L1 * dd))), pole = V(0, 0, 1).addScaledVector(u, -u.z).normalize();
            L.dir = u.clone().multiplyScalar(ca).addScaledVector(pole, Math.sqrt(1 - ca * ca)); L.knee = jw.clone().addScaledVector(L.dir, L.L1); }
          const d = o === L.t ? L.dir : gp.clone().sub(L.knee || jw).normalize(), now = axis.get(o).clone().applyQuaternion(wq);
          wq = new THREE.Quaternion().setFromUnitVectors(now, d).multiply(wq); }
        if (L === undefined && (o === J.pR || o === J.pL)) { const l = legs.find(x => x.p === o); if (l) { wq = r.wq.clone(); if (!l.under) lp = goal[l.s].clone().applyMatrix4(pm.clone().invert()); } } // 발: 바닥에 납작 · 몬스터 발은 따로 놓인 뼈라 자리를 옮긴다
        lq = pq.clone().invert().multiply(wq);
        M.set(o, pm.clone().multiply(new THREE.Matrix4().compose(lp, lq, r.s)));
        const a = qv.get(o); if (a) lq.toArray(a, f * 4);
        if (!lp.equals(r.p)) { if (!pv.has(o)) pv.set(o, new Float32Array(n * 3).map((_, i) => r.p.getComponent(i % 3))); lp.toArray(pv.get(o), f * 3); }
      }
    }
    const tracks = [...qv].map(([o, a]) => new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', times, a)).concat([...pv].map(([o, a]) => new THREE.VectorKeyframeTrack(o.name + '.position', times, a)));
    const c = new THREE.AnimationClip('mv_' + name, T, tracks); c.userData = { hit: mv.hit }; out.push(c);
  }
  for (const [o, r] of rest) { o.quaternion.copy(r.q); o.position.copy(r.p); }
  return out;
}
const isAnc = (a, b) => { for (let p = b.parent; p; p = p.parent) if (p === a) return true; return false; };
const slerpV = (a, b, w) => { const q = new THREE.Quaternion().setFromUnitVectors(a, b), r = new THREE.Quaternion().slerp(q, w); return a.clone().applyQuaternion(r); };
// 움직이지 않는 조상의 세계 행렬 (뿌리 기준, 바탕 자세)
function worldM(o, rest, M) {
  if (!o) return new THREE.Matrix4();
  if (M.has(o)) return M.get(o);
  const r = rest.get(o), m = worldM(o.parent, rest, M).clone().multiply(new THREE.Matrix4().compose(r ? r.p : o.position, r ? r.q : o.quaternion, r ? r.s : o.scale)); M.set(o, m); return m;
}
