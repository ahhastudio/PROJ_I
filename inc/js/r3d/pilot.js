// 숄더뷰 직접 조종 (시험 — ?cam=shoulder): 왕관 영웅(직접 조종 — fight.js · G.Battle.lead) 하나를 자판으로.
// 전투 중 WASD = 카메라 기준으로 걷기(짧은 이동 명령을 잇는다 — 손을 떼면 잠깐 서 있다가 AI로) · Space = 앞쪽 가까운 적 공격 · Q / E = 카메라 돌리기
const MOVE = new Set(['w', 'a', 's', 'd']);
export function makePilot() {
  const keys = new Set(); let r = null, yaw = 0, acc = 0;
  const lead = () => r && r.bt && G.Battle.lead(r);
  const order = c => G.Battle.order(G.S.w.fantasy, r, c);
  const typing = ev => /input|textarea|select/i.test(ev.target?.tagName || '');
  addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || typing(ev)) return; const k = ev.key.toLowerCase();
    if (MOVE.has(k) || k === 'q' || k === 'e') { keys.add(k); return; }
    if (k === ' ' && !ev.repeat) { const best = pick(); if (best) { order({ atk: best.bid }); ev.preventDefault(); ev.stopImmediatePropagation(); } }
  }, true);
  // 조준: 카메라가 보는 쪽에 가깝고 가까운 적 (뒤쪽은 앞에 아무도 없을 때만) — Space가 이 적을 친다 · 화면이 조준 표시를 붙인다
  function pick() { const e = lead(); if (!e || e.dead) return null; const dx = Math.sin(yaw), dz = Math.cos(yaw); let best = null, bs = 1e9;
    for (const m of r.mons || []) { if (m.dead || m.hp <= 0 || !m.aggro) continue; const vx = m.x - e.x, vz = m.y - e.y, d = Math.hypot(vx, vz), front = (vx * dx + vz * dz) / (d || 1), s = d * (1.6 - front) + (front < 0.2 ? 50 : 0); if (s < bs) { bs = s; best = m; } }
    return best; }
  addEventListener('keyup', ev => keys.delete(ev.key.toLowerCase()), true);
  addEventListener('blur', () => keys.clear());
  return {
    // 매 프레임: 걷기 명령 · 카메라 돌림(라디안/초 몫)을 돌려준다
    tick(rt, dt, camYaw) {
      r = rt; yaw = camYaw; const turn = (keys.has('q') ? 1 : 0) - (keys.has('e') ? 1 : 0);
      const e = lead(); acc += dt; if (!e || e.dead) return turn;
      const f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
      if ((f || s) && acc > 0.09) { acc = 0;
        const dx = Math.sin(yaw), dz = Math.cos(yaw), rx = -dz, rz = dx; let mx = dx * f + rx * s, mz = dz * f + rz * s; const n = Math.hypot(mx, mz); mx /= n; mz /= n;
        for (const L of [0.9, 0.55, 0.3]) if (order({ move: { x: e.x + mx * L, y: e.y + mz * L } }).ok) break; }
      return turn;
    },
    aim: () => (lead() ? pick() : null),
    get walking() { return ['w', 'a', 's', 'd'].some(k => keys.has(k)); },
  };
}
