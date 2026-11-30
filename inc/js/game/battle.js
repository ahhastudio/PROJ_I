'use strict';
// 실시간 전투 루프 (화면 없이, 2026-11-30 — 원정 전투를 자동 턴제에서 실시간으로 · 1단계 뼈대). 차례가 없다: 걸음 하나 · 휘두름 하나 · 스킬 하나가 유닛마다 제 시계로 따로 돈다
//   (유닛 시계로 「한 차례」를 겹쳐 돌리는 방식은 「결국 턴제나 다름없다」고 접었다). 판정은 옛 규칙 그대로 — d20 대 AC · 내성 · 상태 (G.Dnd · G.Fantasy · G.Skill · G.Foe를 그대로 부른다), 자원은 쿨타임 하나 (G.Res.clock).
// 고정 틱(TUNE.TICK)으로 돈다. 결정(표적 · 스킬 AI · 길 찾기)은 경계에서만 — 걸음 끝 · 공격 준비 · 스킬 시계 · 맥박. 그 사이 틱은 숫자만 줄인다.
// 상태: rt.bt = { t 흐른 초 · n 틱 수 · acc 덜 돌린 몫 · round · no0 · first · wave · downs · seq · ids: [id …] · u: { id: 유닛 시계 } } — 새로 두는 것은 숫자 · id뿐이다.
//   몸(rt.party · rt.mons)은 옛 객체 그대로 (id = 몸의 bid: 영웅은 merc.uid, 그 밖은 'm' + 번호). 그래서 전투 중 저장은 아직 안 된다.
//   u = { atk 다음 휘두름까지 · sk 다음 스킬까지 · lock 굳음(걸음 · 모으기 · 시전) · wind 모으는 중인 표적 id · pulse 다음 맥박까지 · n 휘두름 수 · tg 지금 표적 id }
// 옛 엔진과 닿는 곳:
//   · rt.turn — 전투 동안 호환 모양 { map, round, cur, order, i, first, low, downs }을 채워 둔다 (옛 규칙이 「전투 중인가 · 몇 라운드인가 · 지금 누구 몫인가」를 여기서 읽는다). 끝나면 null
//   · G.S.runTime — 버프 · 상태의 시계: 6초에 G.Res_ROUND(10) / G.Turn.turnNo — 「차례에 한 번」 열쇠: 6초 창 번호 / G.Turn.rec — 굴림 기록 (hit 사건의 눈 · 치명타)
//   · G.Story.onDown — 전투 중에만 감싼다 (맨 아래)
//   · legacy/turn.js의 순수 함수(표적 · 사거리 · 이동력 · 몬스터 한 타)와 fantasy.js allyAttack0의 한 타 몫은 옮겨 왔다 — 턴 엔진을 걷어낼 때 원본이 사라진다
// 화면에는 G.Feed 사건으로 알린다 (숫자 · id만): fight{on, first} · wave{i, n, boss} · fightEnd{win, t} · step{id, x0, y0, x1, y1, dur} · swing{id, tg, wind, ranged} · hit{id, tg, nat, hit, crit, dmg, kill} · cast{id, sk, lock} · down{id, by}
//   규칙이 가진 시간(걸음 · 모으기 · 시전)은 사건에 초로 실린다. 규칙은 화면을 기다리지 않는다.
G.Battle = (() => {
  const GR = G.Grid, F = G.Fantasy, DN = G.Dnd, FO = G.Foe, TA = G.Tactics;
  // 손잡이 (초): ROUND = SRD 한 라운드 (쿨타임 · 지속 · 맥박의 단위) · S = SRD 공격 한 번을 휘두름 몇으로 쪼개나 (휘두름당 피해 1/S) · ATK_MIN = 주기의 바닥 · WIND = 모으기 (끝에 판정)
  //   WALK_K = 걷는 빠르기 (이동력 × WALK_K칸을 ROUND에 — 2면 이동력 6이 초당 2칸) · CAST = 스킬을 쓴 뒤 굳음 · SK_GAP = 스킬 사이 간격 (유닛별 — 없으면 시작 몇 초에 다 쏟아진다) · SK_RETRY = 쓸 것이 없었을 때 다시 볼 때까지 · IDLE = 할 일이 없을 때(표적 없음 · 길 막힘) 다시 볼 때까지
  const TUNE = { TICK: 0.05, ROUND: 6, S: 3, ATK_MIN: 0.4, WIND: 0.3, WALK_K: 2, CAST: 0.6, SK_GAP: 6, SK_RETRY: 1, IDLE: 0.25 };
  const EPS = 1e-6, MELEE_R = 1.5, FAR = 99, OLD_R = 6; // OLD_R: 몬스터 기절 · 정지와 이어지는 효과(G.Skill.persist)는 6 = 한 라운드 (버프 · 상태는 G.Res_ROUND 10 = 한 라운드 — 단위가 둘이다)
  let RNG = Math.random; // 이 루프가 직접 굴리는 것(쪼갠 피해의 반올림 · 첫 스킬과 맥박의 위상) — begin이 받는다. 옛 규칙의 주사위는 그쪽 난수(Math.random) 그대로
  const BODY = new Map(); // id → 몸 (상태가 아니라 찾아보기 — 전투마다 새로)
  // 옛 규칙을 부른 뒤에는 몸이 칸을 벗어나 있을 수 있다 (밀침 · 순간 이동 · 돌진 기술 · 새로 선 무리 — 옛 엔진은 행동마다 다시 세웠다): 표시해 두었다가 틱 안에서 한 번에 칸 위로
  let loose = false; const settle = rt => { if (loose) { loose = false; TA.snap(rt); } };
  const idOf = (bt, e) => { if (BODY.get(e.bid) !== e) { e.bid = e.merc ? e.merc.uid : 'm' + ++bt.seq; BODY.set(e.bid, e); } return e.bid; };
  const say = ev => G.Feed.push(ev);

  // ── legacy/turn.js에서 옮긴 순수 함수 (인자만 읽는다): 누가 빠졌나 · 싸울 상대 · 표적 · 사거리 · 이동력 · 그 칸에서 칠 수 있나 · 그 사람 눈에 보이는 적 ──
  const nameOf = e => e.merc?.name || e.n || e.def?.n || '';
  const gone = (rt, e) => (e.kind === 'mon' ? e.hp <= 0 || !rt.mons.includes(e) : e.kind === 'sum' ? e.hp <= 0 || !(rt.sums || []).includes(e) : (e.dead && !e.dying) || !rt.party.includes(e));
  const foes = rt => rt.mons.filter(o => o.aggro && !o.flee && !o.ethereal); // 에테르 · 빙의 중인 몸은 노릴 수 없다
  // 곧 일어날 트롤이 있고 이 사람이 태우러 가야 하나: 불이 있거나, 근접이거나, 남은 적이 그뿐일 때
  const burnFirst = (rt, e) => { const all = foes(rt), b = all.filter(o => FO.needsFire(o) && G.Lore.knows(G.S.w.fantasy, o)); return b.length && (FO.burns(e) || (DN.rng(e) || 0) < 2 || all.every(o => o.down)) ? b : []; };
  function target(rt, e) {
    if (e.swallowBy) return e.swallowBy.hp > 0 ? e.swallowBy : null; // 삼켜진 사람은 삼킨 몸만 친다 (완전 엄폐)
    if (e.kind === 'mon') return FO.target(rt, e);
    const all = foes(rt), burn = burnFirst(rt, e), stand = all.filter(o => !o.down);
    if (burn.length) return burn.reduce((a, b) => (GR.dist(b, e) < GR.dist(a, e) ? b : a)); // 곧 일어난다: 불부터
    const fs = stand.length ? stand : all, v = e.merc && e.merc.vow && fs.find(o => nameOf(o) === e.merc.vow.n);
    if ((e.broke === 'rage' || e.bigT) && fs.length) return fs.reduce((a, b) => (b.hp > a.hp ? b : a));
    if (rt.focus && rt.focus.hp > 0 && rt.mons.includes(rt.focus)) return rt.focus;
    if (v) return v;
    // 전술 설정의 표적: 이 사람 눈에 보이는 적 중에서. 없으면 가장 가까운 적으로 다가간다
    const vis = fs.filter(o => F.sees(rt.map, e, o));
    return TA.guardTarget(rt, e, fs) || TA.pick(rt, vis, e) || TA.pick(rt, fs, e);
  }
  // 사거리 (칸): 근접은 옆 칸(대각선 포함), 원거리는 직업 사거리. 눕힌 트롤에 대는 횃불은 곁에서
  const reach = (e, tg) => (e.kind === 'mon' || e.kind === 'sum' ? FO.reach(e) : tg && tg.down && !FO.burns(e) ? MELEE_R : DN.rng(e) >= 2 ? DN.rng(e) : MELEE_R);
  // 이동력 (칸, SRD 30피트 = 6칸): 종족 속도 + 몽크 비무장 이동 · 바바리안 빠른 이동 · 레인저 떠돌이 − 근력이 모자란 갑옷 2칸 (미스릴은 조건 없음 · 성큼걸음의 장화는 최소 6칸)
  const srdMove = m => { const SR = G.SRD, sp = G.Res.species(m), base = SR.SPECIES[sp] || { move: 6 }, ln = SR.line(m, sp), q = SR.armorOf(m), str = DN.ab(m).str; let c = ln?.move || base.move; if (m.cls === 'monk' && q.cat === 'none' && !SR.eq(m).shield) c += m.lv >= 18 ? 6 : m.lv >= 14 ? 5 : m.lv >= 10 ? 4 : m.lv >= 6 ? 3 : m.lv >= 2 ? 2 : 0; if (m.cls === 'barbarian' && m.lv >= 5 && q.cat !== 'heavy') c += 2; if (m.cls === 'archer' && m.lv >= 6 && q.cat !== 'heavy') c += 2; if (q.str && str < q.str && !G.Trinket.has(m, 'mithral')) c -= 2; if (G.Trinket.has(m, 'spdMin')) c = Math.max(c, 6); return c; };
  const moveBase = e => (e.kind === 'mon' ? FO.move(e) : Math.round((e.merc ? srdMove(e.merc) : 6) * (1 + (e.merc ? G.Guild.sum(e.merc, 'move') : 0) + DN.bsum(e, 'moveK')))); // 빠른 이동 · 이동 장비 · 시너지도 칸으로
  const moveOf = e => (DN.held(e) || (DN.bon(e, 'daze') && G.RT.fantasy?.party?.some(p => !p.dead && Math.hypot(p.x - e.x, p.y - e.y) <= FO.reach(e))) ? 0 : e.stood ? Math.floor(moveBase(e) / 2) : moveBase(e)); // 붙잡힘 · 속박 0, 일어선 뒤 다음 맥박까지 절반 (질주는 없다 — 걷는 빠르기가 이미 WALK_K배)
  const canHit = (m, e, x, y, tg) => DN.gap({ x, y, cells: e.cells }, tg) <= reach(e, tg) && F.sees(m, { x, y }, tg); // 사거리 안 + 시야
  const seenBy = (rt, e) => rt.mons.filter(o => !o.down && !o.ethereal && F.inView(rt, o.x, o.y) && F.sees(rt.map, e, o));

  // ── 기본 공격의 시계 ──
  // 공격 속도 (2026-11-30 사용자: 「공격속도도 고려해야 한다」): 기본 1.0인 배율 — 유닛의 능력치다. 읽는 곳은 여기 하나.
  //   지금은 잠깐 효과의 합(e.bf의 aspd — 시너지 bf.syn과 같은 키 체계)만 본다. 값을 주는 쪽(무기별 속도 · 시너지 · 장비 · 가속/둔화 번역)이 생기면 여기서 더한다 — 무기는 지금 전부 1.0
  const aspd = e => Math.max(0.1, 1 + DN.bsum(e, 'aspd')); // 느려져도 0.1배 아래로는 안 간다 (주기가 끝없이 길어지지 않게)
  // 주문 직업이 곁의 적을 무기로 치나: 무기가 소마법보다 세면 (fantasy.js allyAttack — 무기 표 · 무기 능력 · 한 번)
  const wields = (a, tg) => { const cp = a.merc && DN.cantrip(a.merc); return !!cp && GR.dist(a, tg) <= 1.8 && DN.avg(DN.gearWeapon(a.merc)) >= DN.avg(DN.weapon(a)) * DN.tier(a); };
  // SRD 공격 한 번에 몇 타인가 (allyAttack0와 같은 식): 추가 공격 · 섬뜩한 폭발의 광선 수 · 몬스터는 연속 공격 목록
  const monAtks = (e, tg) => (e.stat ? FO.attacks(e, tg) : [null]);
  const atkN = (e, tg) => (e.kind === 'mon' ? monAtks(e, tg).length : wields(e, tg) ? 1 : e.merc && DN.ebOf(e.merc) && !DN.melee(e) ? DN.tier(e) : DN.attacks(e));
  // 휘두름 주기 = ROUND / (S × n × 공격 속도), 바닥 ATK_MIN. 휘두름을 시작할 때마다 다시 잰다 (전투 중 버프로 바뀐다)
  const period = (e, tg) => Math.max(TUNE.ATK_MIN, TUNE.ROUND / (TUNE.S * Math.max(1, atkN(e, tg)) * aspd(e)));
  // 이번 틱에 막 다한 시계의 넘친 몫 (0 이하): 다음 것에 넘겨야 틱에 안 떨어지는 주기 · 걸음 시간이 평균으로 맞는다. 오래전에 다한 시계(다른 일로 바빴다)는 넘기지 않는다
  const rem = v => (v > EPS - TUNE.TICK ? Math.min(v, 0) : 0);
  const hold = (u, t) => { u.lock = t + rem(u.lock); };
  // 쪼갠 피해의 소수는 확률로 올리거나 내린다 (옛 피해 함수는 내림 — 그대로 두면 낮은 레벨의 작은 숫자가 15~18% 깎인다)
  const frac = v => Math.floor(v) + (RNG() < v - Math.floor(v) ? 1 : 0);

  // ── 휘두름 하나의 판정 ──
  // 영웅: SRD 공격 한 번의 굴림 그대로, 피해만 1/S (fantasy.js allyAttack · allyAttack0의 한 타 몫을 옮김 — 그쪽은 n타를 한 번에 돈다). 탄 · 베기 그림은 화면이 swing · hit 사건으로 그린다
  //   결정타 규칙은 아직 없다 (2단계): 맞을 때마다 붙는 것(무기 숙련 · 물건 · 표식)이 휘두름마다 붙고, 차례에 한 번인 것(암습 · 거상 사냥 · 광란)은 6초 창에 한 번 · 쪼갠 크기(per)다
  function heroHit(f, rt, a, tg) {
    const by0 = DN.actor; DN.actor = a; a.swing = wields(a, tg); a.masUsed = false; // DN.actor: 지금 행동하는 사람 (피해 주사위가 읽는다)
    try {
      const def = a.swing ? { ...a.def, saveAtk: null } : a.def, dmg = F.allyAtk(f, a) * DN.HIT_K / TUNE.S, per = dmg / Math.max(1, DN.avg(DN.weapon(a)));
      const nd = !a.swing && DN.caster(a) && a.merc.cls !== 'warlock' ? DN.tier(a) : 1; // 소마법: 5 · 11 · 17레벨에 주사위가 는다 (SRD)
      // 신성한 불꽃 · 잔인한 조롱: 명중 굴림 대신 내성 — 버티면 피해 없음
      const r = def.saveAtk ? { hit: !DN.save(tg, def.saveAtk, DN.dc(a) + (a.merc ? DN.basicDC || 0 : 0)), crit: false, adv: 0 } : DN.attack(a, tg, F.critAt(a));
      if (r.hit && def.saveAtk && def.saveCond && tg.kind === 'mon') DN.give(rt, tg, def.saveCond, G.Res_ROUND, a);
      if (!r.hit) { DN.miss(rt, tg); if (a.merc && !DN.cantripAtk(a)) G.SrdX?.onMiss(f, rt, a, tg); return; }
      let d = dmg * DN.rollK(a, r.crit, nd), src = r.crit ? 'crit' : 'hit';
      if (G.Feat.savage(a)) d = Math.max(d, dmg * DN.rollK(a, r.crit, nd)); // 야만적 공격자: 무기 주사위를 다시 굴려 큰 쪽
      const sn = DN.sneak(rt, a, tg, r.adv);
      if (sn) { d += DN.dice(sn * (r.crit ? 2 : 1), 6) * per; src = r.crit ? 'crit' : 'smite'; }
      if (F.sk(a, 'sr_colossus') && tg.hp < tg.max && a.colN !== G.Turn.no()) { a.colN = G.Turn.no(); d += DN.dice(1, 8) * per; } // 거상 사냥
      if (F.sk(a, 'sr_radiant') && DN.melee(a)) d += DN.dice(1, 8) * per; // 광휘의 일격
      d += DN.frenzy(a) * per;
      F.hurt(f, rt, tg, frac(d), src, a);
      if (tg.hp > 0) G.Trinket.onHit(f, rt, a, tg, per, r.nat);
      if (a.merc && !DN.cantripAtk(a)) G.SrdX?.onHit(f, rt, a, tg); else if (a.merc?.cls === 'archmage') tg.shock = Math.max(tg.shock || 0, 6); // 서리 광선: 이동 −2칸
      if (tg.hp > 0) G.Skill.onHit(f, rt, a, tg); // 강타처럼 맞힌 뒤에 붙는 기술 (rt.turn.cur가 이 사람이어야 한다)
      if (F.sk(a, 'sr_sprey') && tg.hm && tg.hm.by === a) { const o = rt.mons.find(q => q !== tg && q.hp > 0 && GR.dist(q, tg) <= 6); if (o) F.hurt(f, rt, o, frac(DN.dice(1, 6) * per), 'hit', a); } // 상위 사냥감: 표식 피해를 곁의 다른 적에게
    } finally { a.swing = false; DN.actor = by0; }
  }
  // 몬스터: 연속 공격 목록을 돌아가며 한 타씩 (turn.js hitBy를 옮김). 명중은 맞는 쪽 함수(hurtMember)가 굴린다
  function monHit(f, rt, e, tg, i) {
    const L = monAtks(e, tg), a = L[i % L.length];
    if (!a) { F.hurtMember(f, rt, tg, frac(e.atk / TUNE.S), e); return; }
    const av = FO.avgOf(a), hp0 = tg.hp;
    e.useAtk = a; e._critK = (av + a.n * (a.d + 1) / 2 + (a.ex ? a.ex.n * (a.ex.d + 1) / 2 : 0)) / Math.max(1, av); // 치명타는 주사위만 두 배
    F.hurtMember(f, rt, tg, frac((av * DN.monRoll(a, false) + FO.extra(rt, e, tg, a)) * e.atk / TUNE.S), e);
    if (a.name === 'Life Drain' && tg.hp < hp0) { tg.max = Math.max(1, tg.max - (hp0 - tg.hp)); if (tg.hp > tg.max) tg.hp = tg.max; } // SRD: 받은 피해만큼 최대 체력이 준다
    e.useAtk = null; G.MonAct.flush();
  }
  // 모으기가 끝났다: 판정하고 hit 사건으로 알린다 (눈 · 치명타는 옛 굴림 기록 G.Turn.rec에서)
  function strike(f, rt, bt, e, tg, u) {
    const hp0 = Math.max(0, tg.hp), rec = G.Turn.rec = [];
    try {
      if (e.kind === 'mon') monHit(f, rt, e, tg, u.n - 1);
      else if (tg.down && !FO.burns(e)) { if (G.Lore.knows(f, tg)) FO.torch(f, rt, e, tg); } // 눕힌 트롤: 불이 없으면 횃불 (알 때만)
      else heroHit(f, rt, e, tg);
    } finally { G.Turn.rec = null; loose = true; }
    const r = rec.find(q => q.att === e) || rec.find(q => q.sv) || {};
    say({ k: 'hit', id: e.bid, tg: idOf(bt, tg), nat: r.nat ?? null, hit: r.sv ? !r.ok : !!r.hit, crit: !!r.crit, dmg: Math.max(0, Math.floor(hp0) - Math.floor(Math.max(0, tg.hp))), kill: gone(rt, tg) || !!tg.dead });
  }

  // ── 걸음 ──
  const bodies = rt => rt.party.filter(p => !p.dead).concat(rt.mons.filter(o => o.hp > 0), G.Sum.alive(rt));
  const taken = (rt, e, x, y) => { const mine = DN.foot(e, x, y); return bodies(rt).some(o => o !== e && DN.foot(o).some(([a, b]) => mine.some(([c, d]) => a === c && b === d))); };
  // 한 걸음: 논리 위치를 다음 칸으로 바로 옮기고 걸음 시간만큼 굳는다 (그림이 따라 걷는다). 그래서 옛 길 찾기 · 사거리 · 바닥 효과가 정수 칸 그대로 맞는다. 걸었으면 true
  //   길은 옛 길 찾기 그대로, 예산만 크게 주고 첫 칸만 쓴다. 옛 길은 자기편 칸을 지나가도 되지만(한 차례에 다 걸으니까) 여기서는 한 칸씩 서므로,
  //   첫 칸에 누가 있으면 한 칸짜리 길(빈 이웃 칸 중 표적에 가까워지는 곳)을 다시 묻는다. 그런 칸도 없으면 못 걷는다
  function stride(f, rt, bt, e, u, tg) {
    const mv = moveOf(e); if (mv <= 0) return false;
    const can = (x, y) => canHit(rt.map, e, x, y, tg), free = c => !!c && !taken(rt, e, c.x, c.y);
    let p = TA.plan(rt, e, tg, FAR, can); TA.blocked(rt, e, p);
    if (p.length && !free(p[0])) p = TA.plan(rt, e, tg, 1, can);
    if (!free(p[0])) return false;
    const x0 = e.x, y0 = e.y, dur = TUNE.ROUND / (mv * TUNE.WALK_K); e.x = p[0].x; e.y = p[0].y;
    F.fieldMove(f, rt, e, x0, y0); // 지나가는 칸의 바닥 효과 (가시 · 마름쇠 · 타는 기름 — 마름쇠에 걸리면 제자리로 돌아와 있다)
    hold(u, dur); say({ k: 'step', id: e.bid, x0, y0, x1: e.x, y1: e.y, dur });
    return true;
  }

  // ── 스킬 ──
  // 자유 → 추가 행동 → 행동 차례로 보고 하나만 쓴다. 실시간에는 「차례에 하나」가 없으므로 볼 때마다 차례 깃발을 비운다 — 제한은 스킬별 쿨타임과 유닛별 SK_GAP뿐. 쓴 스킬의 열쇠를 돌려준다
  //   추가 행동은 2로 부른다 (1이면 슬롯을 쓰는 것을 건너뛴다). 발동은 즉시이고 굳음은 그 뒤다
  function cast(f, rt, e) {
    const seen = seenBy(rt, e);
    for (const kind of ['free', 2, undefined]) {
      e.plan = null; e.slotUsed = false; e.lastBonus = null; e.lastSk = null; e.freeDone = null;
      G.Skill.tick(f, rt, e, 0, seen, kind);
      const k = kind === 'free' ? Object.keys(e.freeDone || {})[0] : kind ? e.lastBonus : e.lastSk;
      if (k) { loose = true; return k; }
    }
    return null;
  }

  // ── 맥박 (유닛마다 ROUND에 한 번 · 위상은 흩어 둔다) ──
  // 옛 엔진의 차례 시작 · 끝 효과가 가는 자리 (turn.js startTurn · next의 호출 순서 그대로): 지속 피해 · 오라 · 다시 내성 · 재생 · 몬스터 특수 행동 · 이어지는 효과 · 물건.
  // 행동을 막지 않는 유지 틱이다 — 「한 차례」가 아니다 (걸음 · 휘두름 · 스킬은 저마다 제 시계로 돈다)
  function pulse(f, rt, e, u) {
    const st = rt.turn; let used = false;
    e.ready = false; e.reacted = false; // 반응은 맥박에 되찾는다 (2단계: 반응 시계 ROUND / S)
    F.startTurnFx(f, rt, e); G.Skill.startOf(f, rt, e); G.MonAct.startOf(f, rt, e); G.Util.turn(f, rt, e);
    if (gone(rt, e) || e.dead) return;
    FO.startTurn(f, rt, e); // 일어서기 · 붙잡힘
    if (e.dead) return;
    if (e.kind === 'mon') { const stuck = e.stun > 0 || e.stop > 0 || DN.out(e); used = stuck ? FO.regen(f, rt, e) : FO.turn(f, rt, st, e); } // 재생은 기절해도 · 특수 행동(숨결 · 주문 · 치유)은 여기서 판단한다
    else {
      e.lastHitSk = null; e.hit1Done = false; e.heroic = !!F.sk(e, 'ft_heroic'); if (e.fleeT) e.fleeT = 0;
      const by0 = DN.actor; DN.actor = e; try { G.Skill.persist(f, rt, e, OLD_R); } finally { DN.actor = by0; }
      used = !!G.Items.turn(f, rt, e, seenBy(rt, e)); // 물약 · 두루마리 · 충전 주문
    }
    if (used) u.lock = Math.max(u.lock, TUNE.CAST);
    if (!gone(rt, e)) G.Skill.endTurn(f, rt, e);
    FO.turnEnd(f, rt, st); G.MonAct.flush(); loose = true; // st.cur = 이 몸 (unit이 걸어 둔다)
  }

  // ── 유닛 하나의 한 틱 ──
  // 경계 (굳음이 풀린 틱): 스킬 → 표적 → 닿으면 휘두름 · 안 닿으면 한 걸음. 표적 · 스킬 AI · 길 찾기는 여기서만 부른다
  function decide(f, rt, bt, e, u) {
    if (e.merc && u.sk <= EPS) { const k = cast(f, rt, e); u.sk = k ? TUNE.SK_GAP : TUNE.SK_RETRY; if (k) { hold(u, TUNE.CAST); say({ k: 'cast', id: e.bid, sk: k, lock: TUNE.CAST }); return; } }
    const tg = target(rt, e); u.tg = tg ? idOf(bt, tg) : null;
    if (!tg) return hold(u, TUNE.IDLE);
    let at = canHit(rt.map, e, e.x, e.y, tg) ? tg : null;
    if (!at) {
      if (stride(f, rt, bt, e, u, tg)) return;
      // 표적에 닿지 못해도 닿는 적이 있으면 그쪽을 친다 (길이 막혔을 때)
      at = (e.kind === 'mon' ? rt.party.filter(p => !p.dead).concat(G.Sum.alive(rt)) : foes(rt)).find(o => canHit(rt.map, e, e.x, e.y, o));
      if (!at) return hold(u, TUNE.IDLE);
      u.tg = idOf(bt, at);
    }
    if (u.atk > EPS) return; // 닿아 있다: 공격 시계가 찰 때까지 그 자리에서 기다린다 (unit이 거리만 잰다)
    const per = period(e, at); u.atk = per + rem(u.atk); u.wind = u.tg; u.n++; hold(u, TUNE.WIND);
    say({ k: 'swing', id: e.bid, tg: u.tg, wind: TUNE.WIND, ranged: reach(e, at) >= 2 });
  }
  function unit(f, rt, bt, e, u) {
    const dt = TUNE.TICK;
    if (gone(rt, e) || e.dead) { u.wind = null; return; } // 쓰러진 영웅은 이 전투에서 빠진다 (사망 내성 · 일으키기는 3단계)
    rt.turn.cur = e;
    if (u.pulse <= EPS) { u.pulse += TUNE.ROUND; pulse(f, rt, e, u); }
    u.pulse -= dt;
    if (e.kind === 'mon') { if (e.stun > 0) e.stun -= dt * OLD_R / TUNE.ROUND; if (e.stop > 0) e.stop -= dt * OLD_R / TUNE.ROUND; }
    if (gone(rt, e) || e.dead || e.down || e.stun > 0 || e.stop > 0 || DN.out(e)) { u.wind = null; return; } // 행동 불능 · 기절 · 눕힌 트롤: 시계가 멈추고 모으던 공격은 날아간다
    if (u.lock <= EPS) {
      if (u.wind != null) { // 모으기 끝: 그사이 표적이 죽거나 벗어났으면 취소하고 공격 시계를 돌려준다
        const tg = BODY.get(u.wind); u.wind = null;
        if (tg && !gone(rt, tg) && !tg.dead && canHit(rt.map, e, e.x, e.y, tg)) strike(f, rt, bt, e, tg, u); else u.atk = 0;
      }
      if (!gone(rt, e) && !e.dead) {
        // 표적이 그대로 닿아 있고 공격 · 스킬 시계가 아직이면 할 일이 없다 (거리만 잰다 — 표적을 다시 고르지 않는다)
        const tg = u.atk > EPS && (!e.merc || u.sk > EPS) ? BODY.get(u.tg) : null;
        if (!(tg && !gone(rt, tg) && !tg.dead && DN.gap(e, tg) <= reach(e, tg))) decide(f, rt, bt, e, u);
      }
    }
    u.atk -= dt; u.sk -= dt; u.lock -= dt; // 시계는 틱 끝에 준다: 이 틱에 정한 0.3초는 여섯 틱 뒤에 다한다
  }

  // ── 전투 전체 ──
  // 명단: 새로 나타난 몸(다음 무리 · 분열 · 깨어난 적)을 끼우고 사라진 몸을 뺀다. 옛 규칙이 읽는 rt.turn.order도 같이
  function roster(f, rt, bt) {
    const n0 = bt.ids.length; let out = false;
    for (const e of rt.party.concat(foes(rt))) {
      if (BODY.get(e.bid) === e && bt.u[e.bid]) continue;
      bt.ids.push(idOf(bt, e)); bt.u[e.bid] = { atk: 0, sk: RNG() * TUNE.SK_GAP, lock: 0, wind: null, pulse: RNG() * TUNE.ROUND, n: 0, tg: null }; // 첫 스킬 · 맥박의 위상은 흩어 둔다 (스킬이 0초에 한꺼번에 쏟아지지 않게 — 2단계에서 선제권 굴림이 첫 지연을 정한다)
      if (e.kind === 'mon') { G.Story.heat(f, [e]); G.Lore.meet(f, rt, [e]); } // 늘어난 적의 값 · 처음 보는 몬스터 알아보기 (옛 roster)
    }
    for (const id of bt.ids) { const e = BODY.get(id); if (e.kind === 'mon' ? gone(rt, e) : !rt.party.includes(e)) { delete bt.u[id]; out = true; } }
    if (!out && bt.ids.length === n0) return;
    if (out) bt.ids = bt.ids.filter(id => bt.u[id]);
    if (bt.ids.length > n0) loose = true; // 새로 선 몸이 겹치지 않게
    rt.turn.order = bt.ids.map(id => ({ e: BODY.get(id), nat: 10, init: 0 })); rt.turn.i = bt.ids.length - 1; // i: 모두 「차례가 지난」 것으로 (암살 계열 lines.js가 읽는다 — 2단계에서 「아직 행동하지 않은 적」으로 고친다)
  }
  function finish(f, rt, win) {
    const bt = rt.bt;
    G.Story.endFight(f, rt); FO.endFight(rt); // rt.turn의 low · downs를 읽는다
    rt.turn = null; rt.bt = null; BODY.clear();
    say({ k: 'fightEnd', win, t: bt.t });
  }
  function tick(f, rt, bt) {
    const st = rt.turn, dt = TUNE.TICK, q = dt * G.Res_ROUND / TUNE.ROUND;
    // 1. 시계: 버프 · 상태 · 지속 피해 · 바닥의 남은 시간, 쿨타임, 6초 창
    G.S.runTime += q; F.decay(f, rt, q); G.Res.clock = (G.Res.clock || 0) + dt / TUNE.ROUND;
    bt.round = st.round = 1 + Math.floor(bt.t / TUNE.ROUND + EPS); G.Turn.turnNo = bt.no0 + bt.round - 1;
    { const p = F.partyHP(rt); if (p.max) st.low = Math.min(st.low, p.hp / p.max); }
    // 2. 전투 전체: 시간이 다 된 소환수 · 명단
    G.Sum.tick(f, rt, dt); roster(f, rt, bt); settle(rt);
    // 3. 유닛 (명단 차례, 시작 위치를 틱마다 하나씩 민다 — 같은 틱의 선후가 한쪽에 쏠리지 않게)
    for (let i = 0, n = bt.ids.length; i < n; i++) { const id = bt.ids[(bt.n + i) % n], u = bt.u[id]; if (u) unit(f, rt, bt, BODY.get(id), u); }
    settle(rt); bt.n++; bt.t = bt.n * dt;
    // 4. 끝 판정: 전멸 · 적이 없으면 다음 무리, 그것도 없으면 승리
    if (rt.party.every(p => p.dead)) return finish(f, rt, false);
    if (foes(rt).length) return;
    if (B.refill && B.refill(f, rt)) { const L = foes(rt); roster(f, rt, bt); settle(rt); bt.wave++; say({ k: 'wave', i: bt.wave, n: L.length, boss: L.some(o => o.boss) }); } else finish(f, rt, true);
  }

  const B = {
    TUNE, aspd, period, moveOf,
    refill: null, // (f, rt) => 다음 무리를 세웠으면 true. 부르는 쪽이 건다 (원정: 방에 남은 무리 — 4단계에서 crawl이)
    // 전투 시작: 싸울 상대(aggro)는 이미 방에 서 있다. opt.rng = 이 루프가 직접 굴리는 난수 (없으면 Math.random)
    begin(f, rt, opt = {}) {
      RNG = opt.rng || Math.random; BODY.clear();
      G.Story.clearWalk(rt);
      const first = foes(rt).some(o => o.stop > 0) ? 'party' : rt.nextFirst || null; rt.nextFirst = null; // 첫 선공 (잠든 무리 · 매복 · 어둠) — 지금은 적어만 둔다 (선제 · 기습 지연은 2단계)
      const bt = rt.bt = { t: 0, n: 0, acc: 0, round: 1, no0: G.Turn.no() + 1, first, wave: 1, downs: 0, seq: 0, ids: [], u: {} };
      rt.turn = { map: rt.map, round: 1, cur: null, order: [], i: -1, first, low: 1, downs: 0 };
      G.Turn.turnNo = bt.no0;
      for (const o of rt.party.concat(rt.mons)) { o.reacted = false; o.fateUsed = false; }
      G.Res.fightStart(rt.party); G.Util.fightStart(f, rt);
      loose = true; roster(f, rt, bt); settle(rt); G.Story.beginFight(f, rt);
      say({ k: 'fight', on: true, first });
    },
    // 규칙 시간으로 dt초 앞으로 (배속은 부르는 쪽이 곱한다). 고정 틱으로 끊어 돌리고 덜 돌린 몫은 모아 둔다. 아직 싸우는 중이면 true
    step(f, rt, dt) { const bt = rt.bt; if (!bt) return false; for (bt.acc += dt; bt.acc > TUNE.TICK - EPS && rt.bt === bt; bt.acc -= TUNE.TICK) tick(f, rt, bt); return rt.bt === bt; },
  };
  // 쓰러짐 (1단계): 옛 엔진은 rt.turn이 있으면 사망 내성을 세우고 「끌고 후퇴」를 묻고, 전멸하면 남은 내성을 몰아 굴려 영웅을 내보낸다 (story.js onDown · wipe · die).
  //   실시간 전투 중에는 그 길로 들어가지 않는다 — 눕히기만 하고 그 전투에서 뺀다. 원정용 쓰러짐 · 죽음(사망 내성 맥박 · 일으키기)은 3단계에서
  { const on0 = G.Story.onDown; G.Story.onDown = function (f, rt, p, mo) { if (!rt.bt) return on0.apply(this, arguments); rt.bt.downs++; rt.turn.downs++; say({ k: 'down', id: p.bid, by: mo?.bid ?? null }); }; }
  return B;
})();
