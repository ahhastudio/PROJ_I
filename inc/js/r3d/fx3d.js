// r3d 이펙트 (pix3d/toon_main.js의 3D 이펙트를 게임 사건에 붙임): 장면 안 물체라 툰 외곽선을 같이 받고, 줄어들며 사라진다.
// 사건: J.windup(근접 → 휘두름 끝에 칼질 띠) · J.hit(맞음: 별 섬광 · 조각 · 순간 빛, 강타는 바닥 고리) · r.fx 대기열(숫자 · 탄 · 광선 · 주문 · 고리 · 번개).
// 숫자 · 짧은 말 · 체력 막대는 2D 겹 캔버스에 HD로. 흔들림 · 멈춤은 boot.js의 JU가 그대로 맡는다.
import * as THREE from 'three';
import { toon } from './toon.js';

export function makeFx(scene, cam, ux, SH0) {
  const FX3 = [], glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
  const LPOOL = Array.from({ length: 4 }, () => { const L = new THREE.PointLight(0xffffff, 0, 4.5, 2); scene.add(L); return { L, t: 1, dur: 1, k: 0 }; });
  let lpi = 0;
  const flash = (p, col, k, dur = 0.18) => { const q = LPOOL[lpi++ % LPOOL.length]; q.L.position.copy(p); q.L.color.set(col); Object.assign(q, { t: 0, dur, k }); return q; };
  const addFx = (obj, dur, upd) => { scene.add(obj); const q = { obj, t: 0, dur, upd }; FX3.push(q); upd(0, 0, q); return q; };
  const ease = u => 1 - (1 - u) ** 3;
  const pos = e => new THREE.Vector3(e._dx ?? e.x, 0, e._dy ?? e.y);
  const hOf = e => (e.kind === 'mon' ? 1.3 * (G.Dnd?.cells ? Math.max(1, G.Dnd.cells(e) * 0.75) : 1) : 1.5);

  // 칼질 초승달 띠
  function arcGeo(R, w, span, rev, thin) {
    const N = 28, P = [], I = [], n = Math.max(1, Math.round(N * rev));
    for (let i = 0; i <= n; i++) { const t = i / N, a = -span / 2 + span * t, ww = w * Math.sin(Math.PI * t) ** 0.7 * thin + 0.004;
      P.push(Math.cos(a) * R, 0, Math.sin(a) * R, Math.cos(a) * (R - ww), 0, Math.sin(a) * (R - ww)); if (i) { const k = i * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
  }
  function slash(a, tg, o = {}) {
    const grp = new THREE.Group(), p0 = pos(a), d = pos(tg).sub(p0), big = (o.big ? 1.3 : 1) * (a.kind === 'mon' ? Math.min(1.8, hOf(a) / 1.3) : 1) * 0.8;
    if (d.lengthSq() < 1e-6) d.set(1, 0, 0);
    grp.position.copy(p0).addScaledVector(d.clone().normalize(), 0.2 * big); grp.position.y = hOf(a) * 0.5;
    grp.rotation.order = 'YXZ'; grp.rotation.y = Math.atan2(-d.z, d.x); grp.rotation.x = o.tilt ?? (Math.random() < 0.5 ? 0.45 : -0.45);
    const outer = new THREE.Mesh(new THREE.BufferGeometry(), glow(o.col || 0x8ad4ff, 2.2)), inner = new THREE.Mesh(new THREE.BufferGeometry(), glow(o.core || 0xffffff, 3));
    inner.position.y = 0.012; grp.add(outer, inner);
    addFx(grp, 0.3, u => { const rev = u < .35 ? ease(u / .35) : 1, thin = u < .35 ? 1 : 1 - ease((u - .35) / .65);
      outer.geometry.dispose(); outer.geometry = arcGeo(1.05 * big, 0.42 * big, 2.3, rev, thin);
      inner.geometry.dispose(); inner.geometry = arcGeo(0.98 * big, 0.2 * big, 2.3, rev, thin); });
  }
  const starGeo = (n, inner) => { const sh = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? inner : 1; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(sh); };
  function star(p, sz, col, n = 4) {
    const grp = new THREE.Group(), back = new THREE.Mesh(starGeo(n, 0.3), glow(col, 2.2)), front = new THREE.Mesh(starGeo(n, 0.22), glow(0xffffff, 3.2));
    front.scale.setScalar(0.6); front.position.z = 0.01; grp.add(back, front); grp.position.copy(p); const r0 = Math.random() * 0.6;
    addFx(grp, 0.18, u => { grp.quaternion.copy(cam.quaternion); grp.rotateZ(r0 + u * 0.8); grp.scale.setScalar(sz * (u < .2 ? ease(u / .2) : 1 - ease((u - .2) / .8)) + 1e-3); });
  }
  const OCT = new THREE.OctahedronGeometry(1, 0);
  function shards(p, n, cols, sp, away) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(OCT, glow(cols[i % cols.length], 2.4)), v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 1.2 + 0.2, Math.random() * 2 - 1).normalize();
      if (away) v.addScaledVector(away, 0.9).normalize(); v.multiplyScalar(sp * (0.45 + Math.random() * 0.8)); m.position.copy(p); const s0 = 0.03 + Math.random() * 0.025;
      addFx(m, 0.3 + Math.random() * 0.22, (u, dt) => { m.position.addScaledVector(v, dt); v.y -= 12 * dt; if (m.position.y < 0.02) { m.position.y = 0.02; v.y = Math.abs(v.y) * 0.3; } m.lookAt(m.position.clone().add(v)); const s = s0 * (1 - u); m.scale.set(s, s, s * 3.2); });
    }
  }
  function ring(at, r1, col, k = 2.4, dur = 0.45) {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), glow(col, k)); m.rotation.x = -Math.PI / 2; m.position.set(at.x, 0.05, at.z);
    addFx(m, dur, u => { const r = 0.15 + ease(u) * r1, w = 0.12 * (1 - u) + 0.01; m.geometry.dispose(); m.geometry = new THREE.RingGeometry(Math.max(0.01, r - w), r, 40); });
  }
  const smokeMat = toon(new THREE.MeshLambertMaterial({ color: 0x5a5470 }), false), ICO = new THREE.IcosahedronGeometry(1, 0);
  function smoke(at, n, rad, col) {
    const mat = col ? toon(new THREE.MeshLambertMaterial({ color: col }), false) : smokeMat;
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(ICO, mat), a = i / n * 6.283 + Math.random(), r = rad * (0.4 + Math.random() * 0.6), s0 = 0.14 + Math.random() * 0.12;
      m.position.set(at.x + Math.cos(a) * r * 0.4, 0.15, at.z + Math.sin(a) * r * 0.4); const v = new THREE.Vector3(Math.cos(a) * r, 0.4 + Math.random() * 0.5, Math.sin(a) * r); m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      addFx(m, 0.6 + Math.random() * 0.3, (u, dt) => { m.position.addScaledVector(v, dt * (1 - u)); m.scale.setScalar(s0 * (u < .25 ? ease(u / .25) : 1 - ease((u - .25) / .75) * 0.999)); }); }
  }
  // 날아가는 구슬 (탄 · 화살 · 주문): a → b, fly초, 꼬리 방울 · 따라가는 빛. arrow면 길쭉한 조각
  function missile(a, b, fly, col, then, arrow) {
    const grp = new THREE.Group();
    if (arrow) { const m = new THREE.Mesh(OCT, glow(0xfff0d0, 2.2)); m.scale.set(0.035, 0.035, 0.32); grp.add(m); }
    else { grp.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 1), glow(0xffffff, 3)), new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), glow(col, 2.2))); }
    const L = arrow ? null : flash(a, col, 6, fly + 0.1); let tr = 0;
    addFx(grp, fly, (u, dt) => { const p = new THREE.Vector3().lerpVectors(a, b, u); p.y += Math.sin(u * Math.PI) * (arrow ? 0.25 : 0.4); grp.lookAt(p.clone().add(b.clone().sub(a))); grp.position.copy(p);
      if (L) { L.L.position.copy(p); L.t = 0; L.dur = 0.25; }
      if (!arrow && (tr += dt) > 0.025) { tr = 0; const m = new THREE.Mesh(ICO, glow(col, 2)), s0 = 0.07; m.position.copy(p); addFx(m, 0.2, uu => m.scale.setScalar(s0 * (1 - uu) + 1e-3)); }
      if (u > 0.96 && then) { const f = then; then = null; f(); } });
  }
  // 광선 · 사슬: 두 점 사이 굵은 띠가 번쩍이며 가늘어짐
  function beam(pts, col, dur = 0.25) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], len = a.distanceTo(b), m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), glow(col, 2.6));
      m.position.lerpVectors(a, b, 0.5); m.lookAt(b); addFx(m, dur, u => { const w = 0.12 * (1 - u) + 0.01; m.scale.set(w, w, len); });
      flash(b, col, 10, dur);
    }
  }
  // 위로 솟는 빛 기둥 (치유 · 축복)
  function column(p, col) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1, 12, 1, true), glow(col, 1.8)); m.position.set(p.x, 0, p.z);
    addFx(m, 0.55, u => { const h = 0.4 + ease(u) * 1.8, w = 1 - u; m.scale.set(w, h, w); m.position.y = h / 2; });
    for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(OCT, glow(col, 2.6)), a = Math.random() * 6.283, r = 0.25 + Math.random() * 0.2, v = 0.8 + Math.random() * 1.2; s.position.set(p.x + Math.cos(a) * r, 0.1, p.z + Math.sin(a) * r);
      addFx(s, 0.5 + Math.random() * 0.3, (u, dt) => { s.position.y += v * dt; const k = 0.035 * (1 - u); s.scale.set(k, k * 2.5, k); }); }
    flash(p.clone().setY(1), col, 12, 0.4);
  }
  const COL = { fire: 0xff8a30, cold: 0x8ae0ff, lightning: 0xfff070, thunder: 0xa8c8ff, acid: 0x9ae040, poison: 0x78d050, necrotic: 0x9a50e0, radiant: 0xffe070, force: 0xb08cff, psychic: 0xff80d0, holy: 0xffe070, heal: 0x80ff90 };
  const colOfId = id => /fire|flame|meteor|burn|ember|inferno/.test(id) ? COL.fire : /ice|frost|cold|snow|freez/.test(id) ? COL.cold : /lightning|shock|zap|storm|thunder/.test(id) ? COL.lightning : /heal|cure|regen|life/.test(id) ? COL.heal
    : /holy|light|bless|radiant|sun|divine|smite/.test(id) ? COL.radiant : /poison|acid|nature|vine|thorn|plant/.test(id) ? COL.acid : /necro|dark|shadow|drain|death|curse/.test(id) ? COL.necrotic : /psy|mind|charm/.test(id) ? COL.psychic : COL.force;
  const bodyAt = (r, x, y) => { let who = null, bd = 0.9; for (const e of r.party.concat(r.mons)) { if (e.dead || e.hp <= 0) continue; const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; who = e; } } return who; };
  const chestAt = (r, x, y) => { const e = bodyAt(r, x, y); return new THREE.Vector3(e ? e._dx ?? e.x : x, e ? hOf(e) * 0.55 : 0.8, e ? e._dy ?? e.y : y); };

  // ── 게임 사건
  function onHit(e, from, power, dmg, dtype) {
    const isMon = e.kind === 'mon', p = pos(e).setY(hOf(e) * 0.55), away = from ? pos(e).sub(pos(from)).setY(0).normalize() : null; if (away) p.addScaledVector(away, -0.2);
    const r2 = Math.min(1, dmg / (e.max || 1)), crit = power >= 0.25, tier = crit || r2 >= 0.3 ? 2 : r2 >= 0.12 ? 1 : 0, el = COL[dtype];
    const col = el || (isMon ? 0xffc850 : 0xff5040);
    star(p, [0.32, 0.42, 0.62][tier], col, crit ? 8 : 4);
    shards(p, [5, 8, 14][tier], el ? [el, 0xffffff, el] : isMon ? [0xfff4c0, 0xffc040, 0xff8a30] : [0xff4a3a, 0xffa090, 0xffffff], [2.6, 3.2, 4.4][tier], away);
    flash(p, col, [8, 12, 24][tier]);
    if (crit) ring(pos(e), 1.2, 0xffc850, 2.6);
  }
  function onSwing(a, tg) { if (!tg) return; const crit = false; slash(a, tg, a.kind === 'mon' ? { col: 0xff4a30, core: 0xffd0a0 } : crit ? { big: true, col: 0xffc850, core: 0xfff6d0 } : {}); }
  function onDeath(e) { const p = pos(e).setY(0.5); shards(p, 16, [0xc0e080, 0xffb040, 0xffffff], 4); smoke(pos(e), 7, 0.9); ring(pos(e), 1.3, 0xff8a3a, 2.4, 0.5); flash(p, 0xff9a40, 18, 0.3); }

  // r.fx 대기열: fxlayer.js drawFx와 같은 약속 (_wait/_at 기다림 · _seen · _fly 동안 _hold)
  const nums = [], words = [];
  function queue(r) {
    const n0 = performance.now();
    for (const o of r.fx || []) {
      if (o._wait) { if (!o._at || n0 < o._at) continue; o._wait = 0; o._at = 0; }
      o._seen = 1;
      if (o.k === 'proj' && o.x2 != null) {
        if (o._r3) { if (o._fly && n0 - o._t0 >= o._fly) { o._hold = 0; o.t = 0; } continue; }
        o._r3 = 1; o._t0 = n0; if (o._fly) o._hold = 1;
        const a = chestAt(r, o.x, o.y), b = chestAt(r, o.x2, o.y2), fly = o._fly ? o._fly / 1000 : Math.max(0.14, o.t || 0.25), arrow = /arrow|bolt_x|dart/.test(o.key || ''), col = colOfId(o.key || '');
        missile(a, b, fly, col, () => { if (!arrow) { star(b, 0.4, col); shards(b, 7, [col, 0xffffff], 3); } }, arrow);
        continue;
      }
      if (o._r3) continue; o._r3 = 1;
      if (o.k === 'text') {
        const s = String(o.s).trim(), m = /^([+\-]?)([\d,.]+)$/.exec(s), e = bodyAt(r, o.x, o.y + 1) || bodyAt(r, o.x, o.y);
        const at = new THREE.Vector3(e ? e._dx ?? e.x : o.x, (e ? hOf(e) : 1.4) + 0.15, e ? e._dy ?? e.y : o.y + 1);
        if (m) { const v = Math.round(parseFloat(m[2].replace(/,/g, ''))); if (!v) continue;
          const c = o.col || '#ffffff', same = nums.find(u => u.c === c && u.sign === m[1] && u.at.distanceTo(at) < 0.3 && n0 - u.t0 < 90);
          if (same) { same.v += v; same.s = m[1] + same.v; continue; }
          const lane = nums.filter(u => u.at.distanceTo(at) < 0.6 && n0 - u.t0 < 450).length;
          nums.push({ lane, v, sign: m[1], s: m[1] + v, c, at, t0: n0, big: (o.sz || 1) > 1.2 || c === '#ffd24a' || c === '#ffcc33', e }); }
        else if (s) { if (words.some(w => w.s === s && n0 - w.t0 < 500 && w.at.distanceTo(at) < 0.6)) continue; words.push({ s, c: o.col || '#ffe9b0', at, t0: n0 }); }
      } else if (o.k === 'cast') cast(o, r);
      else if ((o.k === 'beam' || o.k === 'chain') && (o.x2 != null || o.pts)) beam((o.pts || [[o.x, o.y], [o.x2, o.y2]]).map(q => chestAt(r, q[0], q[1])), o.col ? new THREE.Color(o.col).getHex() : COL.lightning);
      else if (o.k === 'bolt' && o.x != null) { const b = new THREE.Vector3(o.x, 0.1, o.y); beam([b.clone().setY(6), b], COL.lightning, 0.3); ring(b, 1, COL.lightning); }
      else if (o.k === 'ring' && o.x != null) ring(new THREE.Vector3(o.x, 0, o.y), (o.r || 1), o.col ? new THREE.Color(o.col).getHex() : 0xffe08a, 2, 0.5);
      else if (o.k === 'tile' && o.x != null) { const c = /holy|heal/.test(o.key || '') ? COL.heal : colOfId(o.key || ''); if (/holy|heal/.test(o.key || '')) column(chestAt(r, o.x, o.y), c); else { const p = new THREE.Vector3(o.x, 0.4, o.y); shards(p, 10, [c, 0xffffff], 2.5); smoke(p, 4, 0.5, c); } }
      else if (o.k === 'splat' && o.x != null) shards(chestAt(r, o.x, o.y), 6, [0x9a2224, 0x5a1420], 2);
    }
  }
  function cast(o, r) {
    const a = o.who, col = colOfId(o.id || ''), heal = /heal|cure|bless|aid|regen|protect|shield|ward/.test(o.id || '');
    const ap = a ? pos(a).setY(hOf(a) * 0.6) : new THREE.Vector3(o.x, 0.9, o.y);
    star(ap, 0.3, col);
    const at = p => new THREE.Vector3(p[0], 0, p[1]);
    const burst = p => { const b = chestAt(r, p[0], p[1]); if (heal) column(at(p), col); else { star(b, 0.45, col, 8); shards(b, 9, [col, 0xffffff], 3.2); ring(at(p), 0.9, col, 2.2, 0.4); flash(b, col, 14); } };
    if (o.mode === 'me') { heal ? column(ap, col) : (ring(ap, 1.1, col), smoke(ap, 5, 0.6, col)); return; }
    for (const p of (o.pts || []).slice(0, 10)) {
      if (o.mode === 'to' || o.mode === 'all') burst(p);
      else if (o.mode === 'fly') missile(ap, chestAt(r, p[0], p[1]), o._fly ? o._fly / 1000 : 0.28, col, () => burst(p));
      else beam([ap, chestAt(r, p[0], p[1])], col, 0.3);
    }
  }

  // ── 2D 겹: 숫자 (HD 굵은 글자) · 말 · 체력 막대
  const NUMF = '"Arial Black","Segoe UI Black","Noto Sans KR","DejaVu Sans",sans-serif', _v = new THREE.Vector3();
  const scr = (p, W, H) => { _v.copy(p).project(cam); if (_v.z > 1) return [-9999, -9999]; return [(_v.x + 1) / 2 * W, (1 - _v.y) / 2 * H]; };
  function overlay(r, CW, CH, DPR, actors) {
    const n0 = performance.now(), base0 = Math.max(16, Math.min(30, SH0() / 22));
    // 체력 막대: 전투 중 다친 몬스터 · 쓰러질 듯한 영웅
    if (r.bt || r.turn) for (const a of actors.map.values()) { const e = a.e; if (a.dieT || e.dead || !(e.hp < (e.max || 1))) continue; const [x, y] = scr(_v.set(a.px, a.H + 0.12, a.pz), CW, CH), w = 30 * DPR * Math.min(2, a.H / 1.4), h = 4 * DPR;
      ux.fillStyle = '#120a08'; ux.fillRect(x - w / 2 - DPR, y - h - DPR, w + 2 * DPR, h + 2 * DPR); ux.fillStyle = a.mon ? '#e04a3a' : '#5fd068'; ux.fillRect(x - w / 2, y - h, w * Math.max(0, e.hp) / (e.max || 1), h); }
    ux.textAlign = 'center'; ux.lineJoin = 'round';
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = nums[i], t = (n0 - n.t0) / 1000, L = n.big ? 1.05 : 0.85; if (t >= L) { nums.splice(i, 1); continue; }
      const q = t / L, base = (n.big ? 1.5 : 1) * base0 * DPR, pop = t < .08 ? 1 + 0.9 * (1 - t / .08) : t < .18 ? 1 + 0.12 * Math.sin((t - .08) / .1 * Math.PI) : 1;
      const [x, y0] = scr(n.at, CW, CH), rise = (1 - (1 - Math.min(1, t / .3)) ** 3) * 30 * DPR + q * 12 * DPR, a = q > .75 ? (1 - q) / .25 : 1;
      const y = y0 - (n.lane || 0) * base * 0.9;
      ux.save(); ux.translate(x, y - rise); ux.scale(pop, pop); ux.globalAlpha = a;
      ux.font = `900 ${Math.round(base)}px ${NUMF}`; ux.lineWidth = base * .24; ux.strokeStyle = '#140c14'; ux.strokeText(n.s, 0, base * .08); ux.strokeText(n.s, 0, 0);
      const c0 = n.c, g = ux.createLinearGradient(0, -base * .8, 0, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c0); g.addColorStop(1, c0); ux.fillStyle = g; ux.fillText(n.s, 0, 0); ux.restore();
    }
    for (let i = words.length - 1; i >= 0; i--) {
      const w = words[i], t = (n0 - w.t0) / 900; if (t >= 1) { words.splice(i, 1); continue; }
      const [x, y] = scr(w.at, CW, CH), fs = Math.round(base0 * 0.62 * DPR);
      ux.save(); ux.globalAlpha = t > .7 ? (1 - t) / .3 : 1; ux.font = `700 ${fs}px Galmuri11, sans-serif`; ux.lineWidth = fs * .22; ux.strokeStyle = '#120a08'; ux.strokeText(w.s, x, y - t * 22 * DPR); ux.fillStyle = w.c === '#fff' || w.c === '#ffffff' ? '#ece4d4' : w.c; ux.fillText(w.s, x, y - t * 22 * DPR); ux.restore();
    }
  }
  function tick(dt) {
    for (let i = FX3.length - 1; i >= 0; i--) { const q = FX3[i]; q.t += dt; const u = q.t / q.dur;
      if (u >= 1) { scene.remove(q.obj); q.obj.traverse(m => { if (m.isMesh) { if (m.geometry !== OCT && m.geometry !== ICO) m.geometry.dispose(); if (m.material !== smokeMat) m.material.dispose(); } }); FX3.splice(i, 1); continue; }
      q.upd(u, dt, q); }
    for (const q of LPOOL) { q.t += dt; const u = Math.min(1, q.t / q.dur); q.L.intensity = q.k * (1 - u) * (1 - u); }
  }
  // 게임 갈고리: 원래 일(흔들림 · 멈춤 · 2D 이펙트 표시)은 그대로 하고 3D를 더한다
  const J = G.J, hit0 = J.hit, wu0 = J.windup;
  J.hit = (id, e, power = 0, from, dmg = 0, dtype = null) => { const out = hit0(id, e, power, from, dmg, dtype); try { if (e && R3D_ON()) onHit(e, from, power, dmg, dtype); } catch (err) { console.error(err); } return out; };
  J.windup = (a, tg, ms, ranged) => { const out = wu0(a, tg, ms, ranged); if (!ranged && tg && R3D_ON()) setTimeout(() => { try { onSwing(a, tg); } catch (err) { console.error(err); } }, Math.max(0, ms)); return out; };
  const R3D_ON = () => !!window.R3D?.ready;
  return { tick, queue, overlay, onDeath, clear() { for (const q of FX3) scene.remove(q.obj); FX3.length = 0; nums.length = 0; words.length = 0; } };
}
