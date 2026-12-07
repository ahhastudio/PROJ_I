// 숄더뷰 직접 조종 (?cam=shoulder): 왕관 영웅(직접 조종 — fight.js · G.Battle.lead) 하나를 FPS식으로.
// 전투 중: WASD = 카메라 기준으로 걷기(짧은 이동 명령을 잇는다 — 손을 떼면 잠깐 서 있다가 AI로) · 마우스 움직임(화면을 눌러 잠근 뒤) = 시점, 잠그지 못하면 오른쪽 끌기 · Q / E = 카메라 돌리기 · 1~9 = 스킬
//   왼쪽 누르기 · Space = 조준점으로 쏘기 (원거리 — G.Battle shoot: 처음 닿는 몸이 맞는다, 아군도) / 근접은 보는 쪽으로 휘두르기 (G.Battle swing: 부채꼴의 가장 가까운 몸 — 아군도). 스킬 단추를 고른 동안의 누르기는 예전대로 (fight.js)
const MOVE = new Set(['w', 'a', 's', 'd']);
const ASSIST = 0.16; // 조준 보정 (라디안 ≈ 9°): 조준점 쪽으로 이만큼 안에 든 적이 있으면 그 몸 가운데로 쏜다
export function makePilot() {
  const keys = new Set(); let tac = false, r = null, yaw = 0, acc = 0, look = { x: 0, z: 0 }, drag = null, turnM = 0, toScreen = null;
  const stage = document.getElementById('stage'), locked = () => document.pointerLockElement === stage;
  const SENS = 0.0035; // 마우스 감도 (라디안 / px)
  const lead = () => r && r.bt && G.Battle.lead(r);
  const crawl = () => typeof CRAWL !== 'undefined' ? CRAWL : null, exploring = () => !!(r && !r.bt && crawl()?.free);
  const hero = () => { const u = crawl()?.policy?.lead?.(); return r && (r.party.find(p => !p.dead && p.merc && p.merc.uid === u) || r.party.find(p => !p.dead)); };
  // 다가간 문 (탐험): 앞장선 영웅에게서 1.6칸 안의 가장 가까운 문 표지
  function nearDoor() { if (!exploring() || typeof DIVEUI === 'undefined' || !DIVEUI.doors) return null; const e = hero(); if (!e) return null; let best = null, bd = 1.6;
    for (const d of DIVEUI.doors()) { const k = Math.hypot(d.x - e.x, d.y - e.y); if (k < bd) { bd = k; best = d; } } return best; }
  const order = c => G.Battle.order(G.S.w.fantasy, r, c);
  const typing = ev => /input|textarea|select/i.test(ev.target?.tagName || '');
  const skillPicked = () => !!document.querySelector('#rtbar button.on');
  const ang = (e, x, y) => Math.atan2(x - e.x, y - e.y), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  // 쏠 곳: 조준점(보는 점) 방향, 그 방향 가까이에 적이 있으면 그 몸으로 (보정) — 화면이 그 적에 꺾쇠를 붙인다
  function aimPt() { const e = lead(); if (!e || e.dead) return null; const a0 = ang(e, look.x, look.z); let best = null, bd = ASSIST;
    for (const m of r.mons || []) { if (m.hp <= 0 || !m.aggro || Math.hypot(m.x - e.x, m.y - e.y) > 16) continue; const d = Math.abs(wrap(ang(e, m.x, m.y) - a0)); if (d < bd) { bd = d; best = m; } }
    return best ? { x: best.x, y: best.y, m: best } : { x: e.x + Math.sin(a0) * 10, y: e.y + Math.cos(a0) * 10, m: null }; }
  // 근접이 칠 적: 보는 쪽에 가깝고 가까운 적
  function near() { const e = lead(); if (!e) return null; const dx = Math.sin(yaw), dz = Math.cos(yaw); let best = null, bs = 1e9;
    for (const m of r.mons || []) { if (m.hp <= 0 || !m.aggro) continue; const vx = m.x - e.x, vz = m.y - e.y, d = Math.hypot(vx, vz), front = (vx * dx + vz * dz) / (d || 1), s = d * (1.6 - front) + (front < 0.2 ? 50 : 0); if (s < bs) { bs = s; best = m; } }
    return best; }
  const ranged = () => { const e = lead(); return !!e && (G.Dnd?.rng ? G.Dnd.rng(e) >= 2 : false); };
  // 쏘기 (원거리) · 조준한 적 치기 (근접): 했으면 true
  function fire() { const e = lead(); if (!e || e.dead) return false;
    if (ranged()) { const p = aimPt(); return order({ shoot: { x: p.x, y: p.y } }).ok; }
    const p = aimPt(); return order({ swing: { x: p.x, y: p.y } }).ok; } // 근접: 보는 쪽으로 휘두른다 (가장 가까운 몸이 맞는다 — 아군도)
  addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || typing(ev)) return; const k = ev.key.toLowerCase();
    if (ev.key === 'Tab' && !ev.repeat && r && (r.bt || exploring())) { ev.preventDefault(); ev.stopImmediatePropagation(); setTac(!tac); return; } // 전술 지도
    const OK = { z: 'go', x: 'me', c: 'wait', v: 'help' }[k]; if (OK && !ev.repeat && r && G.Order) { order3(OK); ev.preventDefault(); ev.stopImmediatePropagation(); return; } // 짧은 명령 (Z 가라 · X 나에게 · C 대기 · V 도와줘)
    if (k === 'e' && !ev.repeat && exploring()) { const d = nearDoor(); if (d) { d.el.click(); ev.preventDefault(); ev.stopImmediatePropagation(); return; } } // 문 앞에서 E = 들어가기
    if (MOVE.has(k) || k === 'q' || k === 'e') { keys.add(k); return; }
    if (tac) return; // 전술 지도에서는 걷기 · 쏘기 · 스킬 없음
    if (k === ' ' && !ev.repeat && lead() && fire()) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    if (/^[1-9]$/.test(k) && !ev.repeat && lead()) { const b = document.querySelectorAll('#rtbar button[data-k]')[+k - 1]; if (b) { b.click(); ev.preventDefault(); ev.stopImmediatePropagation(); } } // 스킬 고르기 (잠긴 마우스로는 단추를 못 누른다)
  }, true);
  // 전술 지도 (Tab): 방을 내려다보는 지도 시점 · 전투면 시간이 멈춘다 (화면 · 끌어 놓기는 r3d.js) — 닫을 때 그 키 누르기로 마우스를 다시 잠근다
  function setTac(v) { tac = v; window.TAC_ON = v; if (typeof FIGHT !== 'undefined') FIGHT.pause(v && !!r?.bt); if (v) { keys.clear(); if (locked()) document.exitPointerLock?.(); } else if (r && (r.bt || exploring())) stage.requestPointerLock?.()?.catch?.(() => {}); }
  // 짧은 명령을 내린다: 파티 전체 (G.Order) · 주인공 머리 위에 외침
  function order3(k) { G.Order.set(r, k); const h = lead() || hero(); if (h) G.fx(r, { k: 'text', x: h.x, y: h.y - 1.4, s: G.Order.N[k] + '!', col: '#ffe9a8', t: 1, sz: 1, pop: true }); }
  addEventListener('keyup', ev => keys.delete(ev.key.toLowerCase()), true);
  addEventListener('blur', () => { keys.clear(); drag = null; });
  // 시점: 전투 중 게임 화면을 누르면 마우스를 잠근다(포인터 잠금) — 그다음엔 마우스 움직임 = 시점 · Esc = 풀기 · 전투가 끝나면 풀린다. 잠그지 못하는 곳(터치)은 오른쪽 끌기
  addEventListener('pointerdown', ev => { if (!lead() && !exploring()) return; if (ev.button === 2) { drag = ev.clientX; ev.preventDefault(); return; }
    if (ev.button === 0 && !tac && !locked() && !window.DEP_GROUND && ev.pointerType === 'mouse' && stage.contains(ev.target) && !ev.target.closest('button, #rtbar, #dv-dep, .dv-door, #dv-pick')) stage.requestPointerLock?.()?.catch?.(() => {}); }, true);
  // 전투 시작 단추를 누른 그 누르기로 잠근다 (브라우저는 사용자의 누르기 안에서만 잠금을 허락한다 — 따로 한 번 더 누르지 않게)
  addEventListener('click', ev => { if (ev.target.closest?.('#dv-dep .dp-go') && !locked()) stage.requestPointerLock?.()?.catch?.(() => {}); }, true);
  addEventListener('pointermove', ev => { if (locked()) { turnM -= ev.movementX * SENS; return; } if (drag == null) return; turnM -= (ev.clientX - drag) * 0.006; drag = ev.clientX; }, true);
  addEventListener('pointerup', ev => { if (ev.button === 2) drag = null; }, true);
  addEventListener('contextmenu', ev => { if (lead()) ev.preventDefault(); }, true);
  // 왼쪽 누르기: 전투 바닥 누르기(FIGHT.tap)를 가로챈다 — 스킬을 고른 동안만 예전대로
  //   잠긴 동안 스킬 표적은 조준점 자리로 (잠긴 마우스의 좌표는 멈춰 있다)
  if (typeof FIGHT !== 'undefined') { const tap0 = FIGHT.tap; FIGHT.tap = ev => { if (ev.button === 2 || tac) return; if (lead() && !skillPicked() && fire()) return;
    if (locked() && toScreen) { const e = lead(), p = aimPt(), q = p?.m ? [p.m.x, p.m.y] : e ? [e.x + Math.sin(yaw) * 5, e.y + Math.cos(yaw) * 5] : null; if (q) { const c = toScreen(q[0], q[1]); return tap0({ clientX: c[0], clientY: c[1], pointerType: 'mouse', button: 0, target: ev.target }); } } tap0(ev); }; } // 조준한 적, 없으면 앞 5칸
  return {
    // 매 프레임: 걷기 명령 · 카메라 돌림 몫(라디안)을 돌려준다. lk = 조준점(보는 점 { x, z })
    tick(rt, dt, camYaw, lk) {
      r = rt; yaw = camYaw; if (lk) look = lk; const turn = ((keys.has('q') ? 1 : 0) - (keys.has('e') && !exploring() ? 1 : 0)) * dt * 1.8 + turnM; turnM = 0;
      { const nd = nearDoor(); for (const d of (typeof DIVEUI !== 'undefined' && DIVEUI.doors ? DIVEUI.doors() : [])) d.el.classList.toggle('near', d === nd); } // 다가간 문 표지는 크게 · E
      if (exploring()) { const f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
        if (f || s) { const dx = Math.sin(yaw), dz = Math.cos(yaw), rx = -dz, rz = dx; let mx = dx * f + rx * s, mz = dz * f + rz * s; const n = Math.hypot(mx, mz); crawl().steer(mx / n, mz / n, dt); } return turn; }
      if (tac && !r.bt && !exploring()) setTac(false); // 전투가 끝나 문 고르기도 아니면 닫는다
      const e = lead(); acc += dt; if (!r.bt && locked() && !exploring()) document.exitPointerLock?.(); if (!e || e.dead) return turn;
      const f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
      if ((f || s) && acc > 0.09) { acc = 0;
        const dx = Math.sin(yaw), dz = Math.cos(yaw), rx = -dz, rz = dx; let mx = dx * f + rx * s, mz = dz * f + rz * s; const n = Math.hypot(mx, mz); mx /= n; mz /= n;
        for (const L of [0.9, 0.55, 0.3]) if (order({ move: { x: e.x + mx * L, y: e.y + mz * L } }).ok) break; }
      return turn;
    },
    // 꺾쇠를 붙일 적: 원거리는 쏠 곳의 적(보정 안에 든 적 — 없으면 null), 근접은 칠 적
    exploring, nearDoor, order3, get tac() { return tac; }, setTac,
    aim: () => (lead() ? (ranged() ? aimPt()?.m || null : near()) : null),
    fire, locked,
    set toScreen(f) { toScreen = f; }, // 바닥 (x, z) → 화면 좌표(client px) — r3d가 준다
    get walking() { return ['w', 'a', 's', 'd'].some(k => keys.has(k)); },
  };
}
