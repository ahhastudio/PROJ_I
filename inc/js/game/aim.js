// 조준 규칙 (FPS식 — 직접 조종 영웅 하나만): 쏜 방향 · 휘두른 쪽에서 처음 닿는 몸이 맞는다 — 적이든 아군이든. 아군 피해 · 조종 영웅의 범위 스킬도 아군을 맞힌다.
// 실시간 전투 루프(G.Battle — js/game/battle.js)가 make(kit)로 제 안쪽 도구(몸 자리 · 시계 · 판정 · 사건)를 넘겨 만들고, 명령(order) · 경계(obey) · 틱(tick)에서 부른다. AI · 몬스터는 이 길을 타지 않는다.
// DOM 없음 (Godot로 옮길 규칙 쪽). 손잡이: FF = 아군이 받는 몫 · SHOT_V = 탄 빠르기 (칸 / 초) · ADV = 맞힌 탄 · 휘두름의 명중 굴림을 이점으로
G.Aim = (() => {
  const GR = G.Grid, DN = G.Dnd, F = G.Fantasy;
  const TUNE = { FF: 0.5, SHOT_V: 30, ADV: true };
  function make(K) {
  const { mid, rad, upright, foes, period, rem, hold, heroHit, blow, idOf, say, BODY, MELEE_R, EPS, areaR, gone, loosen } = K, BT = K.TUNE;
  // ── 조종 영웅의 조준 사격 (FPS식): 쏜 방향으로 처음 닿는 몸(적이든 아군이든)이 맞는다 — 벽에서 멈춘다. 날아가는 시간 뒤에 그 자리에 몸이 아직 있어야 맞는다 (빗나가면 그냥 떨어진다)
  //   적: 영웅의 평타 한 휘두름 그대로(heroHit — 명중 굴림 포함) · 아군: 같은 휘두름 평균 피해 × FF (명중 굴림 없음). AI · 몬스터는 이 길을 타지 않는다
    function shoot(f, rt, bt, e, u, ax, ay) {
    const [sx, sy] = mid(e); let dx = ax - sx, dy = ay - sy; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
    const range = Math.min(16, Math.max(2, DN.rng(e) || 6)); let hitT = range, who = null;
    for (let t = 0.3; t <= range; t += 0.1) if (!GR.pass(rt.map, Math.round(sx + dx * t), Math.round(sy + dy * t))) { hitT = t; break; } // 벽
    for (const o of rt.party.concat(rt.mons, G.Sum.alive(rt))) { if (o === e || !upright(rt, o) || o.ethereal || o.swallowBy) continue;
      const [ox, oy] = mid(o), px = ox - sx, py = oy - sy, along = px * dx + py * dy, r = rad(o); if (along < 0) continue;
      const off = Math.abs(px * dy - py * dx); if (off > r) continue; const t = along - Math.sqrt(r * r - off * off); if (t < hitT) { hitT = Math.max(0, t); who = o; } }
    const any = foes(rt)[0] || null; u.atk = period(e, any) + rem(u.atk); u.n++; e.acted = true; hold(u, 0.15);
    const x2 = sx + dx * hitT, y2 = sy + dy * hitT, fly = hitT / TUNE.SHOT_V;
    (bt.shots = bt.shots || []).push({ by: e.bid, who: who ? idOf(bt, who) : null, x: x2, y: y2, at: bt.t + fly, key: (u.n - 1) % BT.S === BT.S - 1 });
    say({ k: 'shot', id: e.bid, x: sx, y: sy, x2, y2, t: fly });
  }
  // 근접 휘두르기: 보는 쪽(ax, ay) 60° 부채꼴 · 닿는 거리 안에서 가장 가까운 몸 하나 (없으면 헛스윙 — 공격 시계는 쓴다). 모으기(WIND) 뒤에 그 몸이 아직 닿으면 맞는다
  function cleave(f, rt, bt, e, u, ax, ay) {
    const [sx, sy] = mid(e), a0 = Math.atan2(ax - sx, ay - sy); let who = null, bd = 1e9;
    for (const o of rt.party.concat(rt.mons, G.Sum.alive(rt))) { if (o === e || !upright(rt, o) || o.ethereal || o.swallowBy) continue;
      const [ox, oy] = mid(o), d = Math.hypot(ox - sx, oy - sy) - rad(o) - rad(e), da = Math.abs(Math.atan2(Math.sin(Math.atan2(ox - sx, oy - sy) - a0), Math.cos(Math.atan2(ox - sx, oy - sy) - a0)));
      if (d <= MELEE_R - 0.5 && da <= Math.PI / 6 + 0.25 && d < bd) { bd = d; who = o; } }
    const any = foes(rt)[0] || null; u.atk = period(e, any) + rem(u.atk); u.n++; e.acted = true; hold(u, BT.WIND);
    const [wx, wy] = who ? mid(who) : [sx + Math.sin(a0) * 1.2, sy + Math.cos(a0) * 1.2];
    (bt.shots = bt.shots || []).push({ by: e.bid, who: who ? idOf(bt, who) : null, x: wx, y: wy, at: bt.t + BT.WIND, key: (u.n - 1) % BT.S === BT.S - 1, melee: true });
    say({ k: 'slash', id: e.bid, x2: wx, y2: wy, tg: who ? who.bid : null, wind: BT.WIND });
  }
  // 날아간 탄 · 휘두른 근접이 닿는다 (tick이 부른다)
  function land(f, rt, bt) {
    if (!bt.shots?.length) return; const left = [];
    for (const q of bt.shots) { if (q.at > bt.t + EPS) { left.push(q); continue; }
      const e = BODY.get(q.by), o = q.who != null ? BODY.get(q.who) : null; if (!e || gone(rt, e) || !o || !upright(rt, o)) continue;
      const [ox, oy] = mid(o); if (q.melee ? DN.gap(e, o) > MELEE_R + 0.5 : Math.hypot(ox - q.x, oy - q.y) > rad(o) + 0.5) continue; // 그사이 비켜났다 (근접은 닿는 거리를 벗어났다)
      const cur0 = rt.turn.cur; rt.turn.cur = e;
      try { if (o.kind === 'mon') blow(rt, bt, e, o, false, () => { G.Turn.pre = TUNE.ADV ? DN.d20(1) : null; try { heroHit(f, rt, e, o, 1 / BT.S, q.key, null); } finally { G.Turn.pre = null; } }); // 맞힌 탄: 명중 굴림은 이점으로 (조준한 몫)
        else ffHit(f, rt, bt, e, o, F.allyAtk(f, e) * DN.HIT_K / BT.S * TUNE.FF); }
      finally { rt.turn.cur = cur0; } }
    bt.shots = left;
  }
  // 아군 피해 하나 (명중 굴림 없음 · 적어도 1): 맞음 사건은 늘 명중으로
  function ffHit(f, rt, bt, e, o, d) { const hp0 = Math.max(0, o.hp), by0 = DN.actor; DN.actor = e; try { F.hurtMember(f, rt, o, Math.max(1, d), null); } finally { DN.actor = by0; loosen(); }
    say({ k: 'hit', id: e.bid, tg: idOf(bt, o), nat: null, hit: true, crit: false, dmg: Math.max(0, Math.floor(hp0) - Math.floor(Math.max(0, o.hp))), kill: !!o.dead, ff: true }); }
  // 조종 영웅의 범위 스킬이 아군도 맞힌다: 그 스킬이 원 안의 적에게 준 평균 피해 × FF를 원 안의 아군(자신 포함)에게 (치유 · 버프처럼 적이 다치지 않은 스킬은 없음)
  function splash(f, rt, bt, e, k, p, hp0) {
    let sum = 0, n = 0; for (const [o, h] of hp0) { const d = h - Math.max(0, o.hp); if (d > 0) { sum += d; n++; } } if (!n) return;
    const R = areaR(k) + 0.5, d = sum / n * TUNE.FF;
    const self = !G.D.SK_RANGE[k] && p[0] === e.x && p[1] === e.y; // 자기 둘레: 쓴 사람은 빼고
    for (const o of rt.party) { if (o.dead || (self && o === e) || Math.hypot(o.x - p[0], o.y - p[1]) > R) continue; ffHit(f, rt, bt, e, o, d); }
  }
  // 조종 영웅이 쓴 스킬의 범위 가운데: 지점 범위는 그 지점, 자기 둘레 범위(설명에 「범위」 · 사거리 없음)는 쓴 사람 자리, 아니면 null
  const areaAt = (e, c, at) => (c.need === 'pt' ? at : !c.need && /범위/.test(G.D.MSKILLS[c.sk]?.d || '') ? [e.x, e.y] : null);
  return { shoot, cleave, land, splash, areaAt };
  }
  return { TUNE, make };
})();
