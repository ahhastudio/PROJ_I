// r3d 배우: 영웅(Universal Base 몸 + 판타지 옷 + 머리, hero_m/f.glb — pix3d/build_hero.py)과 몬스터(Quaternius 몬스터 17종을 이름으로 돌려 쓰고 색 · 크기로 나눔).
// 게임 상태만 읽는다: 위치 _dx/_dy(settle), 걷기(r.bt ? _walk : _spd > .7), 공격 시작 _lu(J.windup), 맞음 _hit(hitNow), 쓰러짐(영웅 dead · 몬스터는 목록에서 빠지면 hp ≤ 0 → 1.8초 쓰러짐).
import * as THREE from 'three';
import { GLTFLoader } from '../../pix3d/lib/loaders/GLTFLoader.js';
import { clone as skClone } from '../../pix3d/lib/utils/SkeletonUtils.js';
import { toon, v3 } from './toon.js';
import { buildMoves } from './moves3d.js';
const MV = new WeakMap(); // 모델 파일(gltf) → 든 무기 → 손으로 짠 동작들

const loader = new GLTFLoader(), cache = new Map();
const load = f => { if (!cache.has(f)) cache.set(f, new Promise((ok, no) => loader.load('assets/q3d/' + f, ok, undefined, no))); return cache.get(f); };
const got = new Map(); // 불러온 것 (바로 쓰기)
const want = f => { if (got.has(f)) return got.get(f); got.set(f, null); load(f).then(g => got.set(f, g), err => { console.error('r3d 모델', f, err); window.__r3dErr = String(err?.message || err); cache.delete(f); setTimeout(() => got.delete(f), 500); }); return null; };

// ── 영웅 모습 (pix3d 그대로): 씨앗 + 계열(war 근접 · wiz 주문) → 성별 · 피부 · 머리 · 옷 부위 · 옷 색
const rngOf = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const SKIN = [0xfff0e4, 0xf2d6c0, 0xd9a882, 0xa8714e, 0x6e4630], HAIRC = [0x1c1612, 0x3a2416, 0x6a4022, 0x9a4a22, 0xd8b060, 0xb8b0a8, 0xf0ece4];
const CLOTH = { war: [null, 0x9a2a22, 0x2c4a8a, 0x4a5a2a, 0x6a6a72, 0xb06a2a], wiz: [null, 0x2a2a8a, 0x5a2a8a, 0x8a1a2a, 0xd8d0c0, 0x1a5a5a] };
const CASTER = /mage|wiz|sorc|warlock|cleric|druid|necro|priest|shaman|bard/;
// 처음에 영웅 몸 둘은 미리 (화면이 뜬 뒤 한참 빈 판으로 걷던 것)
export const preload = () => Promise.all(['hero_m.glb', 'hero_f.glb'].map(f => load(f).then(g => got.set(f, g)))).catch(() => {});
export function heroLook(seed, cls) {
  const r0 = rngOf(Math.imul(seed ^ (cls === 'war' ? 0x9e3779b9 : 0x7f4a7c15), 0x85ebca6b) ^ seed >>> 3); r0(); r0(); const r = rngOf(r0() * 4294967296 | 0), sex = r() < 0.5 ? 'm' : 'f', hood = cls === 'wiz' ? r() < 0.45 : r() < 0.12;
  const hair = pick(r, sex === 'm' ? ['Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Long', null] : ['Hair_Buns', 'Hair_Long', 'Hair_BuzzedFemale', 'Hair_SimpleParted']);
  const R = cls === 'war' ? 0.65 : 0.35, slot = () => r() < R ? 'Ranger' : 'Peasant', body = slot(), arms = slot();
  return { sex, cls, skin: pick(r, SKIN), hairC: pick(r, HAIRC), hair: hood ? null : hair, beard: sex === 'm' && r() < 0.4, hood,
    parts: { Body: body, Arms: arms, Legs: slot(), Feet: slot() }, pauld: r() < (cls === 'war' ? 0.7 : 0.15), bracer: arms === 'Ranger' && r() < 0.6, belt: body === 'Ranger' ? 1 + (r() * 2 | 0) : 0,
    tint: { cloth_p: pick(r, CLOTH[cls]) ?? 0xb0a080, cloth_r: pick(r, CLOTH[cls]) ?? 0x6a5a3a } };
}
// 든 무기 (엔티티 e.wpn — 게임 그림 열쇠) → 영웅 모델의 무기 조각. 없으면 계열로 (주문 = 지팡이 · 근접 = 칼 · 몽크 = 맨손)
const WMAP = { w_bow: 'W_Bow', w_knife: 'W_Dagger', w_spear: 'W_Spear', w_axe: 'W_Axe', w_waraxe: 'W_Axe', w_cleaver: 'W_Axe', w_hammer: 'W_Hammer', w_mace: 'W_Hammer', w_holymace: 'W_Hammer',
  w_staff: 'W_Staff', w_arcstaff: 'W_Staff', w_gstaff: 'W_Staff', w_sword: 'W_Sword', w_board: 'W_Sword' };
export const weaponOf = (e, cls) => WMAP[e?.wpn] || (/monk/.test(e?.merc?.cls || '') ? null : cls === 'wiz' ? 'W_Staff' : 'W_Sword');
function buildHero(src, look, wk) {
  const o = skClone(src.scene), P = look.parts;
  const on = new Set(['Skin_Head', 'Eyes', 'Eyebrows', wk, look.hair, look.beard && 'Hair_Beard', look.hood && 'Ranger_Head_Hood', look.pauld && 'Ranger_Acc_Pauldron',
    look.bracer && 'Ranger_Arms_Bracer', look.belt && 'Ranger_Body_Belt_' + look.belt, ...Object.entries(P).map(([k, v]) => v + '_' + k)]);
  const PART = /^(Skin_Head|Eyes|Eyebrows|W_|Hair_|Peasant_|Ranger_)/, drop = [];
  o.traverse(m => { if (!m.isBone && PART.test(m.name) && !PART.test(m.parent?.name || '') && !on.has(m.name)) drop.push(m); });
  for (const m of drop) m.removeFromParent();
  o.getObjectByName('W_Staff')?.rotateX(Math.PI);
  return o;
}
const clothTint = (c, col) => { const t = new THREE.Color(col), v = v3(t), prev = c.onBeforeCompile, k0 = c.customProgramCacheKey?.bind(c);
  c.onBeforeCompile = sh => { prev?.call(c, sh); const mx = e => `{ float l = dot(${e}, vec3(.3, .59, .11)); ${e} = mix(${e}, l * ${v} * 3.2, .85); }`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${mx('diffuseColor.rgb')}`); };
  c.customProgramCacheKey = () => 'tint' + v + (k0 ? k0() : ''); };

// ── 몬스터: 이름(정규식) → [모델, 키(타일), 색 곱] · 없으면 유형
const MON = [
  [/홉고블린/, 'Orc.glb', 1.5, 0xd8a070], [/고블린/, 'Orc.glb', 1.05, 0xb8e070], [/코볼트/, 'Orc.glb', 0.9, 0xe09070], [/오크/, 'Orc.glb', 1.6, 0x90b070],
  [/버그베어|놀/, 'Orc_Skull.glb', 1.7, 0xc89060], [/산적|불량배|도적|암살|첩자|자객/, 'Rogue.glb', 1.45, 0xffffff], [/주술|사제|메이지|광신|네크로|교도|마법사|드루이드/, 'Rogue.glb', 1.45, 0xa080ff],
  [/오우거|트롤|미노타|거인/, 'Yeti.glb', 2.3, 0xc0a080], [/예티|곰/, 'Yeti.glb', 2.0, 0xffffff], [/해골|스켈/, 'Ghost_Skull.glb', 1.3, 0xffffff], [/유령|망령|그림자|레이스|밴시|혼령/, 'Ghost.glb', 1.5, 0xffffff],
  [/좀비|구울|가스트|미라|와이트/, 'Tribal.glb', 1.5, 0x90a888], [/임프|퀘짓|악마|데빌|마귀/, 'Demon.glb', 1.4, 0xffffff], [/용|드래곤|와이번/, 'Demon.glb', 3.0, 0xff7050],
  [/점액|슬라임|젤리|우즈|푸딩|큐브/, 'GreenBlob.glb', 1.0, 0xffffff], [/거미|전갈|딱정|지네/, 'Glub.glb', 1.0, 0x806060], [/박쥐|벌|말벌|모기|스터지/, 'Armabee.glb', 1.0, 0xffffff],
  [/쥐|두더지/, 'Glub.glb', 0.8, 0xa09080], [/늑대|워그|개|하이에나|재칼|여우/, 'Wolf.glb', 1.1, 0xffffff], [/버섯|균류|식물|덩굴|나무/, 'MushroomKing.glb', 1.5, 0xffffff],
  [/정령|원소|불꽃|화염/, 'Hywirl.glb', 1.6, 0xffb070]];
const TY = { undead: ['Ghost_Skull.glb', 1.3, 0xffffff], fiend: ['Demon.glb', 1.5, 0xffffff], beast: ['Wolf.glb', 1.1, 0xffffff], ooze: ['GreenBlob.glb', 1.0, 0xffffff], dragon: ['Demon.glb', 3, 0xff7050],
  giant: ['Yeti.glb', 2.3, 0xc0a080], elemental: ['Hywirl.glb', 1.6, 0xffb070], plant: ['MushroomKing.glb', 1.5, 0xffffff], humanoid: ['Rogue.glb', 1.45, 0xffffff], monstrosity: ['Orc_Skull.glb', 1.7, 0xffffff] };
const monArt = e => { const n = e.n || e.t || ''; for (const [re, f, h, c] of MON) if (re.test(n)) return [f, h, c]; return TY[e.ty] || ['Orc.glb', 1.3, 0xffffff]; };
const CLIP = { idle: ['Idle_Weapon', 'Idle', 'Flying_Idle', 'Idle_2', 'Spell_Idle'], move: ['Run', 'Walk', 'Fast_Flying', 'Gallop'], atk: ['Sword_Attack', 'Weapon', 'Dagger_Attack', 'Staff_Attack', 'Attack', 'Headbutt', 'Bite_Front', 'Punch'],
  bow: ['Bow_Shoot'], punch: ['Punch'], cast: ['Spell', 'Spell1', 'Staff_Attack', 'Weapon', 'Punch', 'Headbutt'], hit: ['Hit', 'HitReact', 'RecieveHit', 'HitRecieve', 'Idle_HitReact1'], death: ['Death'] };

// 영웅 씨앗: 영웅 번호(h12 …)는 글자라 해시로 (길드 · 원정 · 초상이 같은 모습)
export const seedOf = m => { const k = String(m?.hid || m?.name || m?.uid || m?.cls || 'x'); let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return (h >>> 0) || 1; };
const BLACK0 = new THREE.Color(0, 0, 0);
// 모델 하나 (배우 · 초상 공용): e = 엔티티(kind 'mon' 이면 몬스터, 아니면 e.merc가 영웅 기록). 모델이 아직 안 왔으면 null
export function buildModel(e) {
    const mon = e.kind === 'mon';
    let gltf, obj, H, tint = 0xffffff, look = null, wk = null;
    if (mon) { const [f, h, c] = monArt(e); gltf = want(f); if (!gltf) return null; obj = skClone(gltf.scene); const cells = G.Dnd?.cells ? G.Dnd.cells(e) : 1; H = h * (cells > 1 ? 1 + (cells - 1) * 0.55 : 1); tint = c; }
    else { const cls = CASTER.test(e.merc?.cls || '') ? 'wiz' : 'war'; look = heroLook(seedOf(e.merc || e), cls); gltf = want(look.sex === 'm' ? 'hero_m.glb' : 'hero_f.glb'); if (!gltf) return null; wk = weaponOf(e, cls); obj = buildHero(gltf, look, wk); H = 1.5 * (look.sex === 'f' ? 0.96 : 1); }
    const mats = [];
    obj.traverse(m => { if (!m.isMesh) return; m.castShadow = false; m.frustumCulled = false;
      const cv = s => { const role = (s.name || '').split('.')[0];
        const c = toon(new THREE.MeshLambertMaterial({ name: s.name, color: s.color.clone(), map: s.map, transparent: s.transparent, alphaTest: s.alphaTest, side: s.side }), true);
        if (look && (role === 'skin' || role === 'hair')) { c.color.multiply(new THREE.Color(role === 'skin' ? look.skin : look.hairC)); if (role === 'hair') c.color.multiplyScalar(1.6); }
        if (look && look.tint[role]) clothTint(c, look.tint[role]);
        if (mon && tint !== 0xffffff) c.color.multiply(new THREE.Color(tint));
        c.emissive = BLACK0.clone(); mats.push({ m: c, em: c.map }); return c; };
      m.material = Array.isArray(m.material) ? m.material.map(cv) : cv(m.material); });
    const mix = new THREE.AnimationMixer(obj), A = {}; for (const c of gltf.animations) A[c.name] = mix.clipAction(c);
    const clip = k => CLIP[k].find(n => A[n]);
    if (!MV.has(gltf)) MV.set(gltf, new Map()); const mv = MV.get(gltf); // 손으로 짠 동작 (moves3d.js — mv_slash …): 모델 파일 · 든 무기마다 한 번 (무기 끝 방향이 무기마다 다르다)
    if (!mv.has(wk)) mv.set(wk, buildMoves(obj, A[clip('idle')], mon && /^Orc/.test(monArt(e)[0]))); // 오크 무리는 무기를 왼손에 쥔다
    for (const c of mv.get(wk)) A[c.name] = mix.clipAction(c);
    const idle = A[clip('idle')]; idle?.play(); mix.update(0); obj.updateMatrixWorld(true); let top = 0; const v = new THREE.Vector3();
    obj.traverse(b => { if (b.isBone) top = Math.max(top, b.getWorldPosition(v).y); }); idle?.stop();
    obj.scale.multiplyScalar(H * 0.9 / (top || 1));
    return { obj, mix, A, clip, H, mats, mon, look, wk, file: mon ? monArt(e)[0] : null };
}
// 근접 한 번에 쓸 손으로 짠 동작 (moves3d.js): 영웅은 든 무기 · 몬스터는 모델로. n = 몇 번째 휘두름 (번갈아 쓰기). 없으면 null (모델에 든 동작)
const A_ = (a, k) => a.A['mv_' + k].getClip();
function moveOf(a, n) {
  if (!a.A.mv_slash) return null;
  if (!a.mon) return { W_Dagger: 'stab2', W_Spear: 'thrust', W_Axe: 'heavy', W_Hammer: 'heavy', W_Staff: 'slash', W_Sword: n % 2 ? 'thrust' : 'slash' }[a.wk] || null;
  if (a.H >= 2 || /Yeti/.test(a.file)) return 'heavy'; // 큰 몸: 늘 내려찍기
  return /Rogue/.test(a.file) ? (n % 2 ? 'thrust' : 'stab2') : /Demon/.test(a.file) ? 'thrust' : n % 3 === 2 ? 'heavy' : 'slash';
}

export function makeActors(scene) {
  const map = new Map(); // 엔티티 → 배우
  const WHITE = new THREE.Color(1.4, 1.4, 1.4), BLACK = new THREE.Color(0, 0, 0);
  const shadowG = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2), shadowM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
  function make(e) {
    const M = buildModel(e); if (!M) return null; const { obj, mix, A, clip, H, mats, mon, look, wk, file } = M;
    const root = new THREE.Group(); root.add(obj); const sh = new THREE.Mesh(shadowG, shadowM); sh.scale.setScalar(Math.min(2.5, H / 1.5)); sh.position.y = 0.01; root.add(sh); scene.add(root);
    const me = { e, root, obj, mix, A, clip, cur: null, H, mats, mon, look, wk, file, wu: e._wuT, flash: 0, lu: e._lu, hit: e._hit, dieT: 0, px: e._dx ?? e.x, pz: e._dy ?? e.y, face: 0, lock: 0 };
    me.play = (k, once, dur) => { const n = A[k] ? k : clip(k), a = A[n]; if (!a) return; if (me.cur === a && !once) return; a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.timeScale = dur ? a.getClip().duration / dur : 1; a.play(); if (me.cur && me.cur !== a) me.cur.crossFadeTo(a, 0.12, false); me.cur = a; if (once && k !== 'death') me.lock = dur || a.getClip().duration; };
    return me;
  }
  function kill(a) { scene.remove(a.root); a.mix.stopAllAction(); map.delete(a.e); }
  function nearFoe(e, r) { const L = e.kind === 'mon' ? r.party.filter(p => !p.dead) : r.mons.filter(m => m.hp > 0 && m.aggro); let b = null, bd = 1e9; for (const f of L) { const d = Math.hypot(f.x - e.x, f.y - e.y); if (d < bd) { bd = d; b = f; } } return bd < 8 ? b : null; }

  function update(r, dt) {
    const now = performance.now(), live = new Set(), W = r.map.w;
    const seenAt = e => !r.seen || !!r.seen[Math.round(e.y) * W + Math.round(e.x)];
    for (const e of r.party.concat(r.mons)) {
      const mon = e.kind === 'mon'; if (mon && (e.hp <= 0 || !e.spotted || !seenAt(e))) continue;
      let a = map.get(e); if (!a) { a = make(e); if (!a) continue; map.set(e, a); }
      live.add(e);
      const x = e._dx ?? e.x, z = e._dy ?? e.y, dx = x - a.px, dz = z - a.pz; a.px = x; a.pz = z; a.root.position.set(x, 0, z);
      if (e.dead) { if (!a.dieT) { a.dieT = now; a.play('death', true); } a.mix.update(dt); continue; } else if (a.dieT) { a.dieT = 0; a.cur = null; }
      // 보는 쪽: 걷는 방향 · 공격 방향(_lx/_ly) · 가까운 적
      const moving = r.bt ? !!e._walk : (e._spd || 0) > 0.7;
      let fx = 0, fz = 0; if (Math.hypot(dx, dz) > 0.002) { fx = dx; fz = dz; } else if (e._lu && now - e._lu < 600 && (e._lx || e._ly)) { fx = e._lx; fz = e._ly; } else { const f = (r.bt || r.turn) && nearFoe(e, r); if (f) { fx = (f._dx ?? f.x) - x; fz = (f._dy ?? f.y) - z; } }
      if (fx || fz) { const want = Math.atan2(fx, fz); let d = want - a.face; d = Math.atan2(Math.sin(d), Math.cos(d)); a.face += d * Math.min(1, dt * 14); }
      a.obj.rotation.y = a.face;
      // 동작: 공격 · 맞음은 한 번(잠금), 아니면 걷기 · 서기
      a.lock = Math.max(0, a.lock - dt);
      // 근접 모으기 시작(J.windup — _wuT · 판정까지 _wuMs): 손으로 짠 동작을 그 동작의 맞는 순간이 판정 순간에 오게 빠르기를 맞춰 튼다
      if (e._wuT && e._wuT !== a.wu && e._wuMs > 0) { a.wu = e._wuT; const k = moveOf(a, a.sw = (a.sw || 0) + 1);
        if (k) { const c = A_(a, k), hit = c.userData.hit, left = Math.max(1, e._wuT + e._wuMs - now) / 1000, s = Math.min(3, Math.max(0.6, hit / left)); a.mvWu = e._wuT; a.play('mv_' + k, true, c.duration / s); } }
      if (e._lu && e._lu !== a.lu && a.mvWu && a.mvWu === e._wuT) a.lu = e._lu; // 이 휘두름은 손으로 짠 동작이 맡았다
      if (e._lu && e._lu !== a.lu) { a.lu = e._lu; const ranged = e._mel === false || /mage|wiz|sorc|warlock|cleric|druid|archer|bard/.test(e.merc?.cls || ''); a.play(mon ? 'atk' : a.wk === 'W_Bow' ? 'bow' : !a.wk ? 'punch' : ranged && a.wk === 'W_Staff' ? 'cast' : 'atk', true, 0.62); }
      else if (e._hit && e._hit !== a.hit) { a.hit = e._hit; a.flash = 0.09; if (!a.lock) a.play('hit', true, 0.35); }
      if (!a.lock) a.play(moving ? 'move' : 'idle');
      a.mix.update(dt);
      a.flash -= dt; const on = a.flash > 0; for (const q of a.mats) { if (q.m._on === on) continue; q.m._on = on; q.m.emissive.copy(on ? WHITE : BLACK); q.m.emissiveMap = on ? q.em : null; q.m.needsUpdate = true; }
    }
    for (const [e, a] of map) {
      if (live.has(e)) continue;
      if (a.mon && e.hp <= 0) { if (!a.dieT) { a.dieT = now; a.play('death', true); a.flash = 0; api.onDie?.(e); } a.mix.update(dt); if (now - a.dieT > 1800) kill(a); else if (now - a.dieT > 1400) a.root.position.y = -(now - a.dieT - 1400) / 400 * 0.6; }
      else kill(a);
    }
  }
  function clear() { for (const a of [...map.values()]) kill(a); }
  const api = { update, clear, map, onDie: null }; return api;
}
