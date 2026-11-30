'use strict';
// 전투의 껍데기 (DESIGN.md 71): 차례로 나눠 싸우던 옛 턴 엔진은 걷어냈다 (2026-11-30 — 전투는 모두 실시간 루프 G.Battle, js/game/battle.js).
// 남은 것은 규칙 · 옛 Flow가 읽는 것뿐: DM의 말 · 장면 묘사 · 조우 세우기 · 「차례에 한 번」 열쇠(no — G.Battle이 6초 창마다 올린다) · 굴림 기록(rec · note) · 먼저 굴린 눈(pre) · 배속.
// 옛 Flow의 전투 단계는 run을 부르고, run은 G.Battle을 돌린다.
G.Turn = (() => {
  const U = G.U;
  const F = () => G.Fantasy;
  const DM_T = 3.2, SPEEDS = [1, 2, 4];
  G.Res_ROUND = 10; // 시계로 한 라운드 (버프 · 상태이상 지속)
  // 조우 (DESIGN.md 74): 층마다 방 1~2곳에 몬스터를 모은다. 나머지 작은 몬스터는 실시간으로 지나간다
  const ENC_ROOMS = 2, ENC_ONE = 0.5, EMPTY_DM = 0.3;

  // DM의 말: 화면 위 자막 + 대화 기록
  function dm(rt, s) {
    if (G.quiet) return;
    rt.dm = { s, until: G.S.runTime + DM_T };
    const chat = rt.chat || (rt.chat = []);
    chat.push({ n: 'DM', col: '#ffd27a', s, t: G.S.runTime, id: rt.chatId = (rt.chatId || 0) + 1 });
    if (chat.length > 40) chat.shift();
  }
  const SCENE = {
    floor: ['아래층에서 쇠 긁는 소리가 올라온다.', '천장이 낮아졌다. 다들 고개를 숙인다.', '벽을 타고 물이 흐른다. 물에서 쇠 맛이 난다.', '오래된 표식이 벽에 남아 있다. 누가 먼저 지나갔다.', '계단 아래로 찬 공기가 올라온다.', '횃불이 흔들린다. 벽에 오래된 긁힌 자국이 있다.', '발소리가 멀리까지 울린다.', '바닥이 축축하다. 어디선가 물이 떨어진다.'],
    mons: ['썩은 냄새가 먼저 나온다.', '문틈으로 불빛이 잠깐 흔들렸다가 꺼진다.', '안쪽에서 낮게 으르렁대는 소리가 난다.', '무언가 뼈를 씹는 소리가 그친다.', '방 안쪽에서 무언가 움직인다.', '어둠 속에서 숨소리가 들린다.', '바닥에 생긴 지 얼마 안 된 발자국이 있다.'],
    chest: ['부서진 선반 밑에 상자가 깔려 있다.', '누가 급히 숨겨 놓은 듯한 상자가 보인다.', '방 한가운데 상자가 놓여 있다.', '먼지 쌓인 상자가 벽에 기대어 있다.'],
    empty: ['꺼진 모닥불 자리가 있다. 재는 식은 지 오래다.', '벽에 누군가 날짜를 긁어 세어 놓았다.', '깨진 항아리 조각만 굴러다닌다.', '텅 빈 방이다. 먼지만 쌓여 있다.', '오래전에 누군가 머물다 떠난 자리다.', '무너진 기둥이 길을 반쯤 막고 있다.'],
  };

  // 묘사: 방금 쓴 줄은 피한다
  const said = [], describe = l => { const o = l.filter(q => !said.includes(q)), v = U.pick(o.length ? o : l); said.push(v); if (said.length > 12) said.shift(); return v; };
  const big = o => !!(o.major || o.chief || o.boss);
  const foes = rt => rt.mons.filter(o => o.aggro && !o.flee && !o.ethereal); // 싸울 상대 (누구와 싸울지는 G.Flow가 aggro로 정한다)

  const T = {
    rec: null,
    // 먼저 굴린 주사위 눈: 그 눈으로 판정한다 (시험 · 판정 함수가 쓴다)
    pre: null,
    takePre() { const n = T.pre; T.pre = null; return n; },
    on: () => true,
    rollId: rt => (rt.rollN = (rt.rollN || 1000) + 1000), // 앞 굴림과 번호가 겹치면 주사위가 구르지 않는다
    // 층이 바뀌었다 (G.Flow.init)
    floorStart(f, rt) { if (rt.turn) G.Story.endFight(f, rt); rt.turn = null; rt.bt = null; rt.scene = null; dm(rt, G.Story.omen(f) || describe(SCENE.floor)); G.Story.onFloor(f, rt); },
    dm,
    // 판정 결과를 화면에 보여 줄 일 (주사위가 멈춘 뒤 그리는 쪽이 꺼내 쓴다)
    vis(rt, o) { if (!G.quiet && G.ISO) (rt.vis || (rt.vis = [])).push(o); },
    // 방에 들어설 때 (G.Explore)
    scene(f, rt, mons, chest) {
      if (!T.on(f, rt)) return;
      if (mons.some(big)) dm(rt, describe(SCENE.mons));
      else if (chest) dm(rt, describe(SCENE.chest));
      else if (!mons.length && Math.random() < EMPTY_DM) dm(rt, describe(SCENE.empty));
    },
    // 층을 세울 때 (F.newFloor): 흩어진 몬스터를 방 1~2곳에 모아 조우로 만든다. 수는 그대로라 보상은 줄지 않는다
    stage(f, rt) {
      if (!T.on(f, rt)) return;
      const reg = G.Region.of(f); if (reg) { G.Region.stage(f, rt, reg); return; }
      const m = rt.map, rooms = U.shuffle(m.rooms.slice(1, -1)).slice(0, F().isBoss(f.floor) || U.chance(ENC_ONE) ? 1 : ENC_ROOMS), inRoom = o => rooms.some(r => o.x >= r.x && o.y >= r.y && o.x < r.x + r.w && o.y < r.y + r.h);
      const pool = U.shuffle(rt.mons.filter(o => !o.boss && !o.flee)).sort((a, b) => inRoom(a) - inRoom(b)); // 조우 방에 있던 몬스터부터 쓴다: 다른 무리가 섞이지 않게
      // 조우 방은 한 무리로 다시 짠다 (전체 수는 그대로)
      for (const r of rooms) {
        for (const name of G.Foe.encounter(f, f.floor, F().isBoss(f.floor) ? 0 : G.Foe.floorDiff(f.floor))) { // SRD XP 예산으로 짠 무리
          const d = { n: name, ...G.D.F.mon[name] };
          const old = pool.pop(); if (old) rt.mons = rt.mons.filter(o => o !== old);
          const c = []; for (let t = 0; t < 12 && !c.length; t++) { const x = r.x + U.rand(r.w), y = r.y + U.rand(r.h); if (m.c[y * m.w + x] === '.') c.push(x, y); }
          F().spawnMon(rt, f.floor, d, c.length ? c[0] : r.cx, c.length ? c[1] : r.cy, false, { major: true });
        }
      }
    },
    k: (f, rt, a) => (rt.turn ? T.pace : 1), // 성격 · 서사는 피해를 곱하지 않고 굴림(이점 · 주사위)으로 (G.Story.advOf · hitDie)
    skK: rt => (rt.turn ? T.pace : 1),
    // 한 행동의 피해 배율. SRD 그대로라 1 (DESIGN.md 121)
    pace: 1,
    no: () => T.turnNo || 0, // 지금 차례 번호: '턴에 한 번' (SRD) — 실시간 루프가 6초 창마다 올린다
    nameOf: e => e.merc?.name || e.n || e.def?.n || '',
    // 굴림 기록 (G.Dnd가 부른다)
    note(r) { if (T.rec) T.rec.push(r); },
    speed: f => f.turnX || 1,
    nextSpeed(f) { f.turnX = SPEEDS[(SPEEDS.indexOf(T.speed(f)) + 1) % SPEEDS.length]; },
    // 매 틱 (옛 Flow의 전투 단계). 깨어 있는 적이 있으면 실시간 루프(G.Battle)를 세우고 dt초 돌린다. true면 아직 싸우는 중
    run(f, rt, dt) {
      if (rt.bt && rt.turn?.map !== rt.map) { G.Story.endFight(f, rt); rt.turn = null; rt.bt = null; }
      if (!rt.bt) { if (!foes(rt).length) return false; G.Battle.begin(f, rt); }
      if (rt.ask && !foes(rt).length) G.Story.answer(rt, rt.ask.def); // 적이 다 쓰러졌으면 묻지 않고 넘어간다
      if (G.Story.askTick(rt, dt)) return true; // 묻는 동안 전투는 멈춘다
      if (f.town) return true;
      G.Battle.step(f, rt, dt);
      return !!rt.bt;
    },
  };
  return T;
})();
