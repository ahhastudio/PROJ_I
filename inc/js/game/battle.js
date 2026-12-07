'use strict';
// 실시간 전투 루프 (화면 없이, 2026-11-30 — 원정 전투를 자동 턴제에서 실시간으로 · 1단계 뼈대 + 2단계 SRD 차례 기반 장치의 번역 + 3단계 쓰러짐 · 죽음). 차례가 없다: 걸음 하나 · 휘두름 하나 · 스킬 하나가 유닛마다 제 시계로 따로 돈다
//   (유닛 시계로 「한 차례」를 겹쳐 돌리는 방식은 「결국 턴제나 다름없다」고 접었다). 판정은 옛 규칙 그대로 — d20 대 AC · 내성 · 상태 (G.Dnd · G.Fantasy · G.Skill · G.Foe를 그대로 부른다), 자원은 쿨타임 하나 (G.Res.clock).
// 고정 틱(TUNE.TICK)으로 돈다. 결정(표적 · 스킬 AI · 길 찾기)은 경계에서만 — 걸음 끝 · 공격 준비 · 스킬 시계 · 맥박. 그 사이 틱은 숫자만 줄인다.
// SRD의 차례 기반 장치는 이렇게 옮겼다:
//   · 6초 창 (G.Turn.turnNo · rt.turn.round) — 「차례에 한 번」(암습 · 거상 사냥 · 광란)과 라운드 열쇠(협공 · 가로막기 …)는 6초 창에 한 번, 쪼개지 않은 SRD 크기로
//   · 결정타 — SRD 공격 한 번 = 휘두름 S번 (피해 1/S씩). 그 가운데 S번째만 「공격 한 번」에 붙는 것을 싣는다: 표식 · 무기 숙련 · 물건의 맞을 때 효과 · 강타류 · 몬스터의 맞으면 상태 · 집중 판정
//   · 반응 — 깃발식 반응(방어막 · 쳐내기 · 직감 회피 · 받아넘기기 …)은 ROUND / S마다 되찾는다 (휘두름 하나를 막으니 창도 1/S). 기회 공격은 유닛마다 제 쿨타임 ROUND, 쪼개지 않은 한 방. 준비 행동은 없다
//   · 선제권 — 첫 휘두름 · 첫 스킬 · 첫 맥박의 지연 (굴림이 높을수록 이르다). 기습당한 쪽은 ROUND / 2 더 늦고 그동안 반응이 없다
//   · 맥박 (유닛마다 ROUND에 한 번) — 차례 시작 · 끝 효과: 지속 피해 · 오라 · 다시 내성 · 재생 · 재충전 · 몬스터 특수 행동(쓰면 평타가 쉰다) · 날렵한 도주. 전설 행동은 전투 전체의 시계로 ROUND / 횟수마다
//   · 이동 (4단계 — 자유 좌표): 몸의 위치는 실수다. 틱마다 이동 속도(이동력 × WALK_K칸 / ROUND)로 「지나갈 점」을 향해 걷는다 — 칸에서 칸으로 뛰는 걸음은 없다.
//     지나갈 점은 옛 칸 길 찾기(G.Tactics)가 준 칸의 가운데. 다가가기는 점 하나마다(= 칸 하나) 길을 다시 묻고, 걷다가 표적이 사거리에 들면 그 자리에 선다.
//     닿는 채로 자리를 옮기는 것(거리 벌리기 · 따라붙기)은 ROUND에 한 번 길을 정해 끝까지 걷는다 (걸음마다 다시 판단하면 두 칸 사이를 오간다)
//     몸마다 반지름(RAD × SRD 크기의 칸 수)이 있고 누구도 서로 겹쳐 지나가지 못한다 — 적도 아군도 비켜 돈다 (전열이 길을 막아 후열을 지킨다).
//     막히면: 걷는 방향을 좌우로 틀어 본다 → 같은 편이 서 있기만 하면 옆으로 비켜 준다 → STUCK초 동안 나아가지 못하면 몸을 장애물로 친 칸 길 찾기(around)로 BLK초 동안 돌아간다 → 그래도 길이 없으면 닿는 적을 친다.
//     벽 · 방 모양 · 바닥 효과 · 시야 · 전투 전 배치 · 옛 규칙의 칸 읽기는 반올림한 칸 그대로. 전투가 끝나면 몸을 칸 위로 되돌린다 (반올림 · 겹치면 빈 칸 — 탐험은 칸으로 이어진다)
//   · 죽음의 문턱 (2026-11-30 사용자: 「사망은 다키스트던전이랑 동일한 방식으로」 — 쓰러짐 · 사망 내성 · 일으키기를 걷어냈다): 영웅의 체력이 0이 되면 눕지 않고 문턱에 든다 — 체력 0인 채 서서 싸운다 (약화: 명중 · 주는 피해 · 공격 속도 · 이동).
//     문턱에서 피해를 받을 때마다 데스블로 판정 (저항 실패 = 죽음 — 쪼갠 휘두름 하나는 실패 확률 1/S). 체력을 1 이상 되찾으면 벗어나고 「문턱 회복」 약화가 그 원정 끝까지 남는다 (야영이 지운다 — js/game/dive.js).
//     전투가 끝나도 체력 0이면 문턱 그대로다. 몬스터는 체력 0 = 죽음 그대로. 전원이 죽으면 진다
//   · 쌍수 — 보조 손 공격(추가 행동)은 기본 공격에 섞는다: 주 무기 n타 + 보조 손 1타가 한 바퀴, 주기는 n + 1타로 잰다 (경량 무기의 속도 배율은 받지 않는다 — 보조 손 한 타가 그 몫)
//   · 체력 배율 K (3단계) — 전투 길이는 체력으로 맞춘다: 양쪽 체력 × K (우두머리는 × K_BOSS 더), 피해 · 쿨타임 · 지속은 SRD 그대로. 체력을 더하는 것(치유 · 임시 체력 · 재생)도 같은 배율 — 옛 규칙을 부른 앞뒤로 체력을 견줘 늘어난 몫에 곱한다 (mend)
//   · 한 전투의 적은 처음부터 다 서 있다 (무리 보충 없음 — js/game/dive.js horde). 전투 중에 느는 몸은 분열 · 소환 · 깨어난 적뿐
// 상태: rt.bt = { t 흐른 초 · n 틱 수 · acc 덜 돌린 몫 · round · no0 · first · downs · seq · leg 다음 전설 행동까지 · ids: [id …] · u: { id: 유닛 시계 } } — 새로 두는 것은 숫자 · id뿐이다.
//   몸(rt.party · rt.mons · rt.sums)은 옛 객체 그대로 (id = 몸의 bid: 영웅은 merc.uid, 그 밖은 'm' + 번호). 그래서 전투 중 저장은 아직 안 된다.
//   u = { atk 다음 휘두름까지 · sk 다음 스킬까지 · pulse 다음 맥박까지 · react 반응을 되찾을 때까지 · oa 기회 공격 쿨타임 · mv 자리 옮기기를 다시 볼 때까지 · lock 굳음(걸음 · 모으기 · 시전)
//         wind 모으는 중인 표적 id · tg 지금 표적 id · n 휘두름 수 · path 걷는 중인 지나갈 점 [[x, y] …] · safe 그 길이 기회 공격을 안 부르나 · go 다가가는 길인가 (표적이 닿으면 선다)
//         stk 나아가지 못한 초 · blk 이때까지 몸을 피하는 길 찾기(around) · side 비켜 돌 때 먼저 트는 쪽 ±1 · wt 마지막으로 걸은 틱 · w0 걷기 시작한 시각 (서 있으면 null)
//         steps 이어 걸은 거리 (칸) · rush 돌진(e.walked)이 남은 휘두름 수 · swap 이번 연속 공격의 첫 공격을 삼키기로 바꿨나 · shy 칠 것이 없어 몸을 사리나 · cmd 직접 조종의 명령 }
//   몸에 적는 깃발 (옛 규칙이 읽는다): e.reacted 반응을 썼다 · e.walked 돌진한 걸음 수 · e.longNow 긴 사거리로 쏘는 중 · e.acted 이 전투에서 한 번이라도 행동했다 (암살 — js/rules/lines.js)
//   영웅의 몸에 남는 것 (전투를 넘어 원정 내내 — 탐사 기록과는 crawl.js syncToG · syncToRUN이 주고받는다): e.door 죽음의 문턱 · e.scar 문턱 회복 약화 — 약화 수치는 잠깐 효과 e.bf.door · e.bf.scar (끝 없음)
// 옛 엔진과 닿는 곳:
//   · rt.turn — 전투 동안 호환 모양 { map, round, cur, order, i, first, low, downs }을 채워 둔다 (옛 규칙이 「전투 중인가 · 몇 라운드인가 · 지금 누구 몫인가」를 여기서 읽는다). 끝나면 null
//   · G.S.runTime — 버프 · 상태의 시계: 6초에 G.Res_ROUND(10) / G.Turn.turnNo — 「차례에 한 번」 열쇠: 6초 창 번호 / G.Turn.rec — 굴림 기록 (hit 사건의 눈 · 치명타) / G.Turn.oa — 기회 공격 중 (불리 판정이 읽는다)
//   · G.Res.onDown — 영웅의 체력이 0 아래로 갔을 때 옛 맞는 쪽 함수(hurtMember)가 묻는 곳: 문턱 · 데스블로를 여기서 (맨 아래 감싼 것) / G.Story.die — 죽음 (사건 dead) / G.Res.afterFight — 전투 끝 뒤처리(집중 끝 · 짧은 휴식)는 이 루프가 부른다
//   · G.Dnd.onHit · G.Res.concHit · G.Fantasy.hurt · react · G.Foe.thorn — 쪼갠 휘두름의 결정타 규칙 / 보조 손 공격 스킬(fs_twf)은 이 루프에서 스킬로 쓰지 않는다 (감싼 것은 맨 아래)
//   · 원정의 죽음 규칙(부상 · 후퇴 · 내보내기 · 승계 없음 — 몸은 파티에 남는다)은 js/game/dive.js hook()이 옛 함수를 감싸 정한다. 이 루프는 그 위에서 돈다
//   · legacy/turn.js의 순수 함수(표적 · 사거리 · 이동력 · 선제권 · 몬스터 한 타 · 기회 공격)와 fantasy.js allyAttack0의 한 타 몫은 옮겨 왔다 (옛 턴 엔진은 걷어냈다 — 옛 Flow의 전투도 G.Turn.run이 이 루프를 돌린다)
// 화면에는 G.Feed 사건으로 알린다 (숫자 · id만): fight{on, first} · fightEnd{win, t} · move{id, x, y, tx, ty, v} · halt{id, x, y, dur} · swing{id, tg, wind, ranged} · hit{id, tg, nat, hit, crit, dmg, kill, oa} · cast{id, sk, lock} · deny{id, sk} (명령한 스킬을 못 썼다 — 직접 조종) · door{id, on} (문턱에 들었다 · 벗어났다) · resist{id} (데스블로를 견뎠다) · dead{id}
//   move = 지나갈 점 (tx, ty)를 향해 걷기 시작했다 (지금 자리 x, y · 빠르기 v칸/초 — 점이 바뀔 때마다) · halt = 섰다 (dur = 걸은 초). 비켜 돌 때는 점을 벗어나 걸으므로 그리는 쪽은 틱마다 몸(e.x · e.y)을 읽어도 된다
//   규칙이 가진 시간(모으기 · 시전)은 사건에 초로 실린다. 규칙은 화면을 기다리지 않는다. hit의 oa = 기회 공격 (모으기 없이 바로 나온다)
G.Battle = (() => {
  const GR = G.Grid, F = G.Fantasy, DN = G.Dnd, FO = G.Foe, TA = G.Tactics;
  // 손잡이 (초): ROUND = SRD 한 라운드 (쿨타임 · 지속 · 맥박의 단위) · S = SRD 공격 한 번을 휘두름 몇으로 쪼개나 (휘두름당 피해 1/S) · ATK_MIN = 주기의 바닥 · WIND = 모으기 (끝에 판정)
  //   WALK_K = 걷는 빠르기 (이동력 × WALK_K칸을 ROUND에 — 2면 이동력 6이 초당 2칸) · CAST = 스킬을 쓴 뒤 굳음 · SK_GAP = 스킬 사이 간격 (유닛별 — 없으면 시작 몇 초에 다 쏟아진다) · SK_RETRY = 쓸 것이 없었을 때 다시 볼 때까지 · IDLE = 할 일이 없을 때(표적 없음 · 길 막힘) 다시 볼 때까지
  //   ACT_GAP = 몬스터가 맥박에서 특수 행동(숨결 · 주문 …)을 쓴 뒤 평타가 쉬는 시간 (SRD는 그 라운드의 공격을 통째로 바꾼다 = ROUND — 절반은 시험값)
  //   W_LIGHT · W_HEAVY · W_LOAD = 무기별 공격 속도의 배율 (경량 · 중량이나 양손 · 장전 — 아래 wSpd가 SRD 무기 속성에서 유도한다)
  //   K = 양쪽 체력의 배율 (전투 길이 — 원정이 실시간으로 돌 때만 걸린다: 아래 B.K) · K_BOSS = 우두머리 체력에 한 번 더 곱하는 값
  //   DOOR = 죽음의 문턱 (다키스트 던전 1을 옮김 — 출발값, 맞추지 않음): res 데스블로 저항 (영웅마다 m.doorRes를 더한다) · cap 저항 상한 · 문턱의 약화 hit 명중 · dmgP 주는 피해 · aspd 공격 속도 · moveK 이동 / scar = 문턱 회복 약화 (원정 끝까지 · 야영이 지운다 · 겹치지 않는다)
  const TUNE = { TICK: 0.05, ROUND: 6, S: 3, K: 4, K_BOSS: 1.5, ATK_MIN: 0.4, WIND: 0.3, WALK_K: 2, CAST: 0.6, SK_GAP: 6, SK_RETRY: 1, IDLE: 0.25, ACT_GAP: 3, W_LIGHT: 1.2, W_HEAVY: 0.85, W_LOAD: 0.85,
    DOOR: { res: 0.67, cap: 0.87, hit: -2, dmgP: -0.25, aspd: -0.25, moveK: -0.25, scar: { hit: -1, dmgP: -0.05, aspd: -0.05 } } };
  // RAD = 몸의 반지름 (칸 — 중형 1칸 몸이 0.45, 큰 몸은 차지하던 칸 수만큼) · TURN = 막혔을 때 틀어 보는 각 (라디안) · ARRIVE = 지나갈 점에 닿았다고 보는 거리 · STUCK · BLK = 위 이동 참고 · LAND = 모으는 사이 벗어난 표적을 그래도 맞히는 덤 거리
  const RAD = 0.45, TURN = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8], ARRIVE = 0.05, STUCK = 0.5, BLK = 2, LAND = 1, TOUCH = 0.08; // TOUCH = 근접이 다가가 멈추는 몸 사이 틈 (칸) — 사거리 판정(1.5칸)과 따로, 그림에서 몸이 거의 닿게
  const EPS = 1e-6, MELEE_R = 1.5, FAR = 99, OLD_R = 6, INIT_TOP = 25; // OLD_R: 몬스터 기절 · 정지와 이어지는 효과(G.Skill.persist)는 6 = 한 라운드 (버프 · 상태는 G.Res_ROUND 10 = 한 라운드 — 단위가 둘이다) · INIT_TOP: 선제권 합이 이만큼이면 지연 0
  let RNG = Math.random; // 이 루프가 직접 굴리는 것(쪼갠 피해의 소수) — begin이 받는다. 옛 규칙의 주사위는 그쪽 난수(Math.random) 그대로
  let ACT = null; // 전투 동안 영웅마다 쓸 수 있는 스킬 목록(G.Guild.active · picks)과 능력치(G.Dnd.ab)를 한 번만 셈 — begin이 비우고 finish가 걷는다 (맨 아래)
  const BODY = new Map(); // id → 몸 (상태가 아니라 찾아보기 — 전투마다 새로)
  const idOf = (bt, e) => { if (BODY.get(e.bid) !== e) { e.bid = e.merc ? e.merc.uid : 'm' + ++bt.seq; BODY.set(e.bid, e); } return e.bid; };
  const say = ev => G.Feed.push(ev);

  // ── legacy/turn.js에서 옮긴 순수 함수 (인자만 읽는다): 누가 빠졌나 · 싸울 상대 · 표적 · 사거리 · 이동력 · 그 칸에서 칠 수 있나 · 그 사람 눈에 보이는 적 · 선제권 ──
  const nameOf = e => e.merc?.name || e.n || e.def?.n || '';
  const gone = (rt, e) => (e.kind === 'mon' ? e.hp <= 0 || !rt.mons.includes(e) : e.kind === 'sum' ? e.hp <= 0 || !(rt.sums || []).includes(e) : e.dead || !rt.party.includes(e)); // 영웅: 죽었거나 파티에 없다 (문턱의 영웅은 체력 0으로 서 있다)
  const foes = rt => rt.mons.filter(o => o.aggro && !o.flee && !o.ethereal); // 에테르 · 빙의 중인 몸은 노릴 수 없다
  // 곧 일어날 트롤이 있고 이 사람이 태우러 가야 하나: 불이 있거나, 근접이거나, 남은 적이 그뿐일 때
  const burnFirst = (rt, e) => { const all = foes(rt), b = all.filter(o => FO.needsFire(o) && G.Lore.knows(G.S.w.fantasy, o)); return b.length && (FO.burns(e) || (DN.rng(e) || 0) < 2 || all.every(o => o.down)) ? b : []; };
  function target(rt, e) {
    if (e.kind === 'sum') return G.Sum.target(rt, e); // 아군 생물: 가장 가까운 보이는 적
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
  // 사거리 (칸): 근접은 옆 칸(대각선 포함), 원거리는 직업 사거리. 눕힌 트롤에 대는 횃불은 곁에서. 긴 사거리(e.longNow)는 옛 함수가 읽는다
  const reach = (e, tg) => (e.kind === 'mon' || e.kind === 'sum' ? FO.reach(e) : tg && tg.down && !FO.burns(e) ? MELEE_R : DN.rng(e) >= 2 ? DN.rng(e) : MELEE_R);
  // 이동력 (칸, SRD 30피트 = 6칸): 종족 속도 + 몽크 비무장 이동 · 바바리안 빠른 이동 · 레인저 떠돌이 − 근력이 모자란 갑옷 2칸 (미스릴은 조건 없음 · 성큼걸음의 장화는 최소 6칸)
  const srdMove = m => { const SR = G.SRD, sp = G.Res.species(m), base = SR.SPECIES[sp] || { move: 6 }, ln = SR.line(m, sp), q = SR.armorOf(m), str = DN.ab(m).str; let c = ln?.move || base.move; if (m.cls === 'monk' && q.cat === 'none' && !SR.eq(m).shield) c += m.lv >= 18 ? 6 : m.lv >= 14 ? 5 : m.lv >= 10 ? 4 : m.lv >= 6 ? 3 : m.lv >= 2 ? 2 : 0; if (m.cls === 'barbarian' && m.lv >= 5 && q.cat !== 'heavy') c += 2; if (m.cls === 'archer' && m.lv >= 6 && q.cat !== 'heavy') c += 2; if (q.str && str < q.str && !G.Trinket.has(m, 'mithral')) c -= 2; if (G.Trinket.has(m, 'spdMin')) c = Math.max(c, 6); return c; };
  const moveBase = e => (e.kind === 'mon' ? FO.move(e) : Math.round((e.merc ? srdMove(e.merc) : 6) * (1 + (e.merc ? G.Guild.sum(e.merc, 'move') : 0) + DN.bsum(e, 'moveK')))); // 빠른 이동 · 이동 장비 · 시너지도 칸으로
  const moveOf = e => (DN.held(e) || (DN.bon(e, 'daze') && G.RT.fantasy?.party?.some(p => !p.dead && Math.hypot(p.x - e.x, p.y - e.y) <= FO.reach(e))) ? 0 : e.stood ? Math.floor(moveBase(e) / 2) : moveBase(e)); // 붙잡힘 · 속박 0, 일어선 뒤 다음 맥박까지 절반 (질주는 없다 — 걷는 빠르기가 이미 WALK_K배)
  const canHit = (m, e, x, y, tg) => DN.gap({ x, y, cells: e.cells }, tg) <= reach(e, tg) && F.sees(m, { x, y }, tg); // 사거리 안 + 시야
  // 모으기가 끝날 때 표적이 닿나: 사거리 + LAND 안이고 보이면 맞는다 — 휘두름은 닿을 때만 시작하므로, 0.3초 사이 조금 걸어 나갔다고 헛치지 않는다. 더 벗어났거나 가려졌으면 취소
  const lands = (rt, e, tg) => DN.gap(e, tg) <= reach(e, tg) + LAND && F.sees(rt.map, e, tg);
  const seenBy = (rt, e) => rt.mons.filter(o => !o.down && !o.ethereal && F.inView(rt, o.x, o.y) && F.sees(rt.map, e, o));
  // 선제권 (turn.js initOf): d20 + 민첩 (경계 · 다재다능 · 이점을 주는 물건과 기술은 그대로). 돌려주는 값 = 늦는 몫 0~1 — 합이 INIT_TOP 이상이면 0, 낮을수록 한 주기에 가깝게 늦는다
  //   같은 종류의 무리도 저마다 굴린다 (옛 엔진은 한 번 굴려 함께 움직였다 — 실시간에서는 휘두름이 한 박자에 겹친다)
  const late = (f, e) => { const m = e.merc, nat = DN.d20(m && (G.Trinket.has(m, 'init') || F.sk(e, 'ft_athlete') || F.sk(e, 'sr_feral')) ? 1 : 0), dex = m ? DN.mod(DN.ab(m).dex) + (G.Feat.has(m, 'alert') ? DN.prof(m.lv) : 0) + (F.sk(e, 'ft_jack') ? Math.floor(DN.prof(m.lv) / 2) : 0) : (e.stat?.dex ?? Math.floor(f.floor / 6)) + (e.boss ? 2 : 0); return Math.min(1, Math.max(0, 1 - (nat + dex) / INIT_TOP)); };

  // ── 자리 (자유 좌표) ──
  // 부딪는 몸: 서 있는 영웅 · 몬스터 · 소환수 (누운 영웅 · 삼켜진 몸 · 에테르로 빠진 몸은 지나간다)
  const bodies = rt => rt.party.filter(p => !p.dead).concat(rt.mons.filter(o => o.hp > 0), G.Sum.alive(rt)).filter(e => !e.swallowBy && !e.ethereal);
  const side = e => e.kind === 'mon';
  // 몸의 가운데 · 반지름: 여러 칸 몸은 칸 수가 짝수면 자리(e.x · e.y)가 왼쪽 위 칸이라 가운데가 반 칸 옆이다 (G.Dnd.foot · gap과 같은 셈)
  const mid = e => { const c = (DN.cells(e) - 1) % 2 / 2; return [e.x + c, e.y + c]; };
  const rad = e => RAD * DN.cells(e);
  const apart = (a, b) => { const [ax, ay] = mid(a), [bx, by] = mid(b); return Math.hypot(bx - ax, by - ay) - rad(a) - rad(b); }; // 몸 사이 틈 (칸)
  // 그 자리에 설 수 있나 (벽 · 깊은 물 — 몸이 걸친 칸은 반올림)
  const fits = (rt, e, x, y) => DN.foot(e, Math.round(x), Math.round(y)).every(([u, v]) => G.Terrain.enter(rt, e, u, v));
  // (x, y)에 서면 겹치는 몸 (없으면 null). away = 지금보다 멀어지는(같은) 몸은 치지 않는다 — 이미 겹친 데서 빠져나오는 걸음은 막지 않는다
  function bump(rt, e, x, y, L = bodies(rt), away = false) {
    const c = (DN.cells(e) - 1) % 2 / 2, [bx, by] = mid(e), r = rad(e);
    for (const o of L) { if (o === e) continue; const [ox, oy] = mid(o), d = Math.hypot(x + c - ox, y + c - oy); if (d < r + rad(o) - EPS && !(away && d >= Math.hypot(bx - ox, by - oy) - EPS)) return o; }
    return null;
  }
  const nudge = (rt, e, dx, dy) => { const x = e.x + dx, y = e.y + dy; if (!fits(rt, e, x, y) || !GR.walkable(rt.map, e.x, e.y, x, y)) return false; e.x = x; e.y = y; return true; };
  // 걸어서 닿는 가장 가까운 빈 칸 (벽 너머로 보내지 않는다 — 벽에 박혔으면 벽을 지나 가장 가까운 바닥으로)
  function vacant(rt, e, L) {
    const m = rt.map, [sx, sy] = TA.cellOf(e), q = [[sx, sy]], seen = new Set([sy * m.w + sx]);
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i], ok = fits(rt, e, x, y); if (ok && !bump(rt, e, x, y, L)) return [x, y];
      for (const [dx, dy] of GR.DIR) { const nx = x + dx, ny = y + dy, k = ny * m.w + nx; if (nx < 1 || ny < 1 || nx >= m.w - 1 || ny >= m.h - 1 || seen.has(k) || (ok && !GR.walkable(m, x, y, nx, ny))) continue; seen.add(k); q.push([nx, ny]); }
    }
    return [e.x, e.y];
  }
  // 옛 규칙을 부른 뒤에는 몸이 겹치거나 벽에 걸쳐 있을 수 있다 (밀침 · 순간 이동 · 소환 · 일어남 — 옛 세우기 G.Tactics.snap도 여기로 온다: 맨 아래): 표시해 두었다가 틱 안에서 한 번에 푼다.
  //   벽에 걸친 몸은 빈 칸으로 · 겹친 둘은 가운데를 잇는 선을 따라 서로 밀어낸다 (큰 몸은 제자리 · 벽 쪽으로 못 가면 다른 쪽이 다 비킨다) · 몇 번 밀어도 겹쳐 있으면 빈 칸으로
  let loose = false;
  function settle(rt) {
    if (!loose) return; loose = false;
    const L = bodies(rt);
    for (const e of L) if (!fits(rt, e, e.x, e.y)) [e.x, e.y] = vacant(rt, e, L);
    for (let k = 0, any = true; k < 6 && any; k++) {
      any = false;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], [ax, ay] = mid(a), [bx, by] = mid(b), need = rad(a) + rad(b); let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
        if (d >= need - EPS) continue; any = true;
        if (d < EPS) { dx = Math.cos(j); dy = Math.sin(j); d = 1; } // 같은 자리: 정해진 쪽으로
        const push = need - d + EPS, sb = push * (DN.cells(a) === DN.cells(b) ? 0.5 : DN.cells(a) > DN.cells(b) ? 1 : 0), sa = push - sb, ux = dx / d, uy = dy / d;
        const okB = !sb || nudge(rt, b, ux * sb, uy * sb), okA = !sa || nudge(rt, a, -ux * sa, -uy * sa);
        if (!okB) nudge(rt, a, -ux * sb, -uy * sb); if (!okA) nudge(rt, b, ux * sa, uy * sa);
      }
    }
    for (const e of L) if (bump(rt, e, e.x, e.y, L)) [e.x, e.y] = vacant(rt, e, L);
  }
  // 전투 끝: 몸을 칸 위로 (탐험은 칸으로 이어진다) — 반올림 · 겹치면 빈 칸 (옛 세우기 Tactics.snap). 옛 세우기는 소환수를 모르므로 소환수는 따로 가까운 빈 칸으로
  const taken = (rt, e, x, y) => { const mine = DN.foot(e, x, y); return bodies(rt).some(o => o !== e && DN.foot(o).some(([a, b]) => mine.some(([c, d]) => a === c && b === d))); };
  const seat = (rt, s) => { const x0 = Math.round(s.x), y0 = Math.round(s.y); for (let r = 0; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && GR.pass(rt.map, x0 + dx, y0 + dy) && !taken(rt, s, x0 + dx, y0 + dy)) { s.x = x0 + dx; s.y = y0 + dy; return; } };
  const toCells = rt => { for (const e of rt.party.concat(G.Sum.alive(rt))) { e.x = Math.round(e.x); e.y = Math.round(e.y); } TA.snap(rt); for (const s of G.Sum.alive(rt)) seat(rt, s); };

  // ── 기본 공격의 시계 ──
  // 공격 속도 (2026-11-30 사용자: 「공격속도도 고려해야 한다」): 기본 1.0인 배율 — 유닛의 능력치다. 읽는 곳은 여기 하나.
  //   든 무기의 속도 × (1 + 잠깐 효과의 합 — e.bf의 aspd, 시너지 bf.syn과 같은 키 체계). 값을 주는 쪽(시너지 · 장비 · 가속/둔화 번역)이 더 생기면 여기서 더한다
  // 무기별 공격 속도 (2026-11-30 사용자: 「무기별 공격속도 차이를 줘」): 표를 따로 두지 않고 SRD 무기 속성(G.SRD.WEAPON의 props)에서 유도한다 — 무게(경량 W_LIGHT · 중량이나 양손 W_HEAVY · 그 밖 1) × 장전(W_LOAD).
  //   속성이 겹치면 곱한다: 무게와 장전은 서로 다른 축이다 (중량 석궁 = 중량 × 장전 · 손 석궁 = 경량 × 장전). 중량 + 양손은 같은 축이라 한 번만. 양용 무기는 두 손으로 들어도 1 (방패를 내렸다고 느려지면 안 든 쪽이 무조건 낫다).
  //   마법 무기는 그 종류(t.base = m.eq.w)의 속도. 쌍수(dual — 두 손에 경량 무기, 아래 offOf)는 경량 배율을 받지 않는다: 보조 손 한 타가 경량의 몫이다 (2026-11-30 — 둘을 겹치면 양손 무기보다 22 ~ 57% 높았다). 한 손에만 든 경량 무기는 그대로
  const wSpd = (k, dual = false) => { const p = G.SRD.WEAPON[k]?.props || []; return (p.includes('light') ? (dual ? 1 : TUNE.W_LIGHT) : p.includes('heavy') || p.includes('two') ? TUNE.W_HEAVY : 1) * (p.includes('loading') ? TUNE.W_LOAD : 1); };
  // 그 몸이 든 무기의 속도: 무기로 기본 공격을 하는 영웅만. 맨손(몽크 — 속성이 없다) · 소마법이 기본 공격인 주문 직업 · 몬스터 · 소환수는 1
  const wOf = e => (e.merc && !DN.cantrip(e.merc) ? wSpd(G.SRD.eq(e.merc).w, !!G.Gear.off(e.merc)) : 1);
  const aspd = e => Math.max(0.1, wOf(e) * (1 + DN.bsum(e, 'aspd'))); // 느려져도 0.1배 아래로는 안 간다 (주기가 끝없이 길어지지 않게)
  // 주문 직업이 곁의 적을 무기로 치나: 무기가 소마법보다 세면 (fantasy.js allyAttack — 무기 표 · 무기 능력 · 한 번)
  const wields = (a, tg) => { const cp = a.merc && DN.cantrip(a.merc); return !!cp && !!tg && GR.dist(a, tg) <= 1.8 && DN.avg(DN.gearWeapon(a.merc)) >= DN.avg(DN.weapon(a)) * DN.tier(a); };
  // 쌍수 (SRD 경량 속성 — 경량 무기 두 자루를 들면 추가 행동으로 둘째 무기로 한 번 더): 이 루프에는 행동 · 추가 행동의 구분이 없으므로 기본 공격에 섞는다 (2026-11-30).
  //   SRD 한 라운드 = 주 무기 n타 + 보조 손 1타 → 휘두름 n + 1번이 한 바퀴이고 그 마지막이 보조 손이다 (1타 직업은 두 손이 번갈아). 주기도 n + 1타로 잰다.
  //   보조 손의 피해 = 그 무기의 주사위 + 능력치 — 능력치는 쌍수 전투 방식이 있을 때만 (없으면 음수 수정치만, SRD · 옛 스킬 options.js fs_twf와 같은 식). 돌려주는 값 = 보조 손에 든 무기 (없으면 null)
  const offOf = e => (e.merc && !DN.cantrip(e.merc) ? G.Gear.off(e.merc) : null);
  const offRoll = (a, k2, crit) => { const w = DN.weapon(a), w2 = G.SRD.WEAPON[k2]; return Math.max(1, DN.dice(w2.dn * (crit ? 2 : 1), w2.dd) + (G.Opt.of(a.merc).includes('fs_twf') ? w.b : Math.min(0, w.b))); };
  // SRD 공격 한 번에 몇 타인가 (allyAttack0와 같은 식): 추가 공격(+ 보조 손) · 섬뜩한 폭발의 광선 수 · 몬스터와 소환수는 연속 공격 목록
  const monAtks = (e, tg) => (e.stat ? FO.attacks(e, tg) : [null]);
  const atkN = (e, tg) => (e.kind === 'mon' || e.kind === 'sum' ? monAtks(e, tg).length : wields(e, tg) ? 1 : e.merc && DN.ebOf(e.merc) && !DN.melee(e) ? DN.tier(e) : DN.attacks(e) + (offOf(e) ? 1 : 0));
  // 공격 하나를 휘두름 몇으로 쪼개나: 소환수는 쪼개지 않는다 (ROUND / 공격 수마다 SRD 공격 하나를 통째로 — G.Sum.attack)
  const split = e => (e.kind === 'sum' ? 1 : TUNE.S);
  // 휘두름 주기 = ROUND / (S × n × 공격 속도), 바닥 ATK_MIN. 휘두름을 시작할 때마다 다시 잰다 (전투 중 버프로 바뀐다)
  const period = (e, tg) => Math.max(TUNE.ATK_MIN, TUNE.ROUND / (split(e) * Math.max(1, atkN(e, tg)) * aspd(e)));
  // 이번 틱에 막 다한 시계의 넘친 몫 (0 이하): 다음 것에 넘겨야 틱에 안 떨어지는 주기 · 걸음 시간이 평균으로 맞는다. 오래전에 다한 시계(다른 일로 바빴다)는 넘기지 않는다
  const rem = v => (v > EPS - TUNE.TICK ? Math.min(v, 0) : 0);
  const hold = (u, t) => { u.lock = t + rem(u.lock); };
  // 쪼갠 피해의 소수는 확률로 올리거나 내린다 (옛 피해 함수는 내림 — 그대로 두면 낮은 레벨의 작은 숫자가 15~18% 깎인다).
  //   옛 함수는 배율 K(저항 · 격노의 절반 · 약점)를 곱한 뒤에 내린다 — 미리 정수로 만들어 넘기면 두 번 내려져 작은 숫자(1~3)가 절반보다 덜 들어갔다 (1단계).
  //   그래서 내림이 일어나는 자리에서 0~1이 되게 난수 / K를 얹어 보낸다: floor(v × K + 난수)의 평균 = v × K. 그 밖의 배율(치명타 · 계열 패시브 · 반응)까지는 못 맞춘다
  const fine = (v, K) => (K > 0 ? v + RNG() / K : v);

  // ── 체력 배율 (3단계) ──
  // 양쪽 체력은 세울 때 K배다 (js/game/dive.js hook — 영웅 srdHP · 몬스터 spawnMon(mo.scale) · 소환수). 피해는 SRD 그대로라 전투가 K배 길어진다.
  // 체력을 더하는 것(치유 주문 · 물약 · 재생 · 임시 체력 · 히트 다이스 …)은 옛 규칙 수십 곳에 흩어져 있다 — 한 곳에서 묶는다: 옛 규칙을 부르기 전후의 체력 · 임시 체력을 견줘 늘어난 몫에 그 몸의 배율을 곱한다.
  //   감싸는 곳 = 유닛 하나의 한 틱 · 전설 행동 · 전투 뒤처리. 같은 자리에서 문턱을 벗어났는지 본다 (체력 1 이상 — 아래 「죽음의 문턱」)
  const hpK = e => (e.kind === 'mon' ? e.scale || 1 : B.K());
  function mend(rt, run) {
    if (B.K() === 1) { try { return run(); } finally { mended(rt); } }
    const L = rt.party.concat(rt.mons, rt.sums || []), hp = L.map(e => Math.max(0, e.hp)), thp = L.map(e => e.thp || 0);
    try { return run(); } finally { L.forEach((e, i) => { if (e.hp > hp[i]) e.hp = Math.min(e.max, hp[i] + (e.hp - hp[i]) * hpK(e)); if (e.thp > thp[i]) e.thp = thp[i] + (e.thp - thp[i]) * hpK(e); }); mended(rt); }
  }

  // ── 죽음의 문턱 (2026-11-30 — 다키스트 던전 1의 Death's Door를 옮김. 영웅만 · 몬스터는 체력 0 = 죽음) ──
  //   들기: 체력이 0 아래로 가면 (옛 맞는 쪽 함수가 G.Res.onDown을 묻는 자리 — 맨 아래) 체력 0으로 서서 문턱에 든다 · 약화 TUNE.DOOR (잠깐 효과 e.bf.door — 명중은 G.Dnd.attack, 주는 피해는 원정의 F.hurt 고리, 공격 속도는 aspd, 이동은 moveBase가 읽는다)
  //   데스블로: 문턱에서 피해를 받을 때마다 저항 굴림 — 실패 확률 (1 − 저항) × 크기. 크기 = 쪼갠 휘두름이면 1/S (SRD 공격 한 번 ≈ DD 한 번), 그 밖(스킬 · 기회 공격 · 특수 행동 · 지속 피해 틱)은 1. 막혀 피해가 0이면 굴리지 않는다
  //   벗어나기: 체력 1 이상 (치유 · 물약 · 재생 …) → 문턱 회복 약화 (e.bf.scar — 겹치지 않는다). 탐험 중 피해 · 야영은 js/game/dive.js (XRUN.door · campHere)
  const DOOR = TUNE.DOOR;
  const doorRes = m => Math.min(DOOR.cap, DOOR.res + (m?.doorRes || 0)); // 영웅마다 바꿀 손잡이: m.doorRes (없으면 0)
  const doorSet = (e, on) => { e.door = !!on; const bf = e.bf = e.bf || {}; if (on) bf.door = { until: Infinity, hit: DOOR.hit, dmgP: DOOR.dmgP, aspd: DOOR.aspd, moveK: DOOR.moveK }; else delete bf.door; };
  const scarSet = (e, on) => { e.scar = !!on; const bf = e.bf = e.bf || {}; if (on) bf.scar = { until: Infinity, ...DOOR.scar }; else delete bf.scar; };
  const dies = (m, k = 1, rng = RNG) => !DOOR.safe && rng() < (1 - doorRes(m)) * k; // 데스블로에 죽나 (k = 크기) · DOOR.safe = 첫 원정 보호 (G.Tuto — 죽지 않고 문턱에 남는다)
  function mended(rt) { for (const p of rt.party) if (p.door && !p.dead && p.hp >= 1) { doorSet(p, false); scarSet(p, true); if (rt.bt) say({ k: 'door', id: p.bid, on: false }); } }

  // ── 판정 하나 ──
  // 크기 k = 휘두름 1/S · 기회 공격 1 (쪼개지 않은 한 방). key = 결정타인가 — SRD 「공격 한 번」에 붙는 것을 싣는다 (기회 공격은 늘 싣는다).
  // B.part: 지금 판정 중인 쪼갠 휘두름 (0 아님 · 1 결정타가 아닌 휘두름 · 2 결정타) — 옛 함수 안에서 불리는 「맞을 때마다」 장치(맨 아래 감싼 것 · 계열 패시브 lines.js)가 읽는다
  let hitter = null; // 지금 휘두르는 몬스터 (맞은 쪽이 그에게 돌려주는 피해를 가려낸다 — 맨 아래)
  // 영웅: SRD 공격 한 번의 굴림 그대로 (fantasy.js allyAttack · allyAttack0의 한 타 몫을 옮김 — 그쪽은 n타를 한 번에 돈다). 탄 · 베기 그림은 화면이 swing · hit 사건으로 그린다. off = 보조 손으로 치면 그 무기
  function heroHit(f, rt, a, tg, k, key, off = null) {
    const by0 = DN.actor; DN.actor = a; a.swing = wields(a, tg); B.part = k < 1 ? (key ? 2 : 1) : 0; // DN.actor: 지금 행동하는 사람 (피해 주사위가 읽는다)
    try {
      const def = a.swing ? { ...a.def, saveAtk: null } : a.def, base = F.allyAtk(f, a) * DN.HIT_K, pt = base / Math.max(1, DN.avg(DN.weapon(a))); // base: SRD 공격 한 번의 평균 피해 · pt: 주사위 눈 1의 값
      const nd = !a.swing && DN.caster(a) && a.merc.cls !== 'warlock' ? DN.tier(a) : 1; // 소마법: 5 · 11 · 17레벨에 주사위가 는다 (SRD)
      // 신성한 불꽃 · 잔인한 조롱: 명중 굴림 대신 내성 — 버티면 피해 없음
      const r = def.saveAtk ? { hit: !DN.save(tg, def.saveAtk, DN.dc(a) + (a.merc ? DN.basicDC || 0 : 0)), crit: false, adv: 0 } : DN.attack(a, tg, F.critAt(a));
      if (!r.hit) { DN.miss(rt, tg); if (key && a.merc && !DN.cantripAtk(a)) G.SrdX?.onMiss(f, rt, a, tg); return; }
      const roll = () => (off ? offRoll(a, off, r.crit) * pt : base * DN.rollK(a, r.crit, nd)); // 쪼개지 않은 한 방 (보조 손이면 그 무기로)
      let d = roll() * k, src = r.crit ? 'crit' : 'hit';
      // 차례에 한 번인 것은 6초 창에 한 번, 쪼개지 않은 크기로 (어느 휘두름에든 — 창의 첫 명중에 붙는다): 야만적 공격자(다시 굴려 얻는 몫) · 암습 · 거상 사냥 · 광란
      if (G.Feat.savage(a)) d += Math.max(0, roll() - d / k);
      const sn = DN.sneak(rt, a, tg, r.adv);
      if (sn) { d += DN.dice(sn * (r.crit ? 2 : 1), 6) * pt; src = r.crit ? 'crit' : 'smite'; }
      if (F.sk(a, 'sr_colossus') && tg.hp < tg.max && a.colN !== G.Turn.no()) { a.colN = G.Turn.no(); d += DN.dice(1, 8) * pt; }
      d += DN.frenzy(a) * pt;
      if (F.sk(a, 'sr_radiant') && DN.melee(a)) d += DN.dice(1, 8) * pt * k; // 광휘의 일격: 명중마다 — 휘두름마다 쪼갠 크기로
      const hm = tg.hm; if (!key) { tg.hm = null; tg._minorBy = null; } // 표식 · 헥스 · 하급 원소의 주사위는 옛 피해 함수 안에서 붙는다: 결정타가 아니면 잠깐 가린다
      try { F.hurt(f, rt, tg, k < 1 ? fine(d, FO.typeK(tg, DN.weapon(a).t, a)) : d, src, a); } finally { if (!key) tg.hm = hm; }
      if (!key) return;
      if (def.saveAtk && def.saveCond && tg.kind === 'mon') DN.give(rt, tg, def.saveCond, G.Res_ROUND, a); // 잔인한 조롱: 다음 공격 불리
      if (tg.hp > 0) G.Trinket.onHit(f, rt, a, tg, pt, r.nat);
      if (a.merc && !DN.cantripAtk(a)) G.SrdX?.onHit(f, rt, a, tg); else if (a.merc?.cls === 'archmage') tg.shock = Math.max(tg.shock || 0, 6); // 무기 숙련 · 서리 광선: 이동 −2칸
      if (tg.hp > 0) G.Skill.onHit(f, rt, a, tg); // 강타처럼 맞힌 뒤에 붙는 기술 (rt.turn.cur가 이 사람이어야 한다)
      if (F.sk(a, 'sr_sprey') && hm && hm.by === a) { const o = rt.mons.find(q => q !== tg && q.hp > 0 && GR.dist(q, tg) <= 6); if (o) F.hurt(f, rt, o, DN.dice(1, 6) * pt, 'hit', a); } // 상위 사냥감: 표식 피해를 곁의 다른 적에게
    } finally { a.swing = false; DN.actor = by0; B.part = 0; }
  }
  // 몬스터: 공격 하나 (turn.js hitBy를 옮김). a = 연속 공격 목록의 그 공격 (능력치표가 없는 몸은 null). 명중은 맞는 쪽 함수(hurtMember)가 굴린다
  function monHit(f, rt, e, tg, a, k, key) {
    const K = k < 1 ? (tg.merc ? DN.bprod(tg, 'taken') * G.Res.takenK(tg, a?.t, FO.ranged(e)) : tg.kind === 'sum' ? FO.typeK(tg, a?.t, e) : 1) : 0, cut = v => (k < 1 ? fine(v * k, K) : v), hp0 = tg.hp;
    B.part = k < 1 ? (key ? 2 : 1) : 0; hitter = e;
    try {
      if (!a) { F.hurtMember(f, rt, tg, cut(e.atk), e); return; }
      const av = FO.avgOf(a);
      e.useAtk = a; e._critK = (av + a.n * (a.d + 1) / 2 + (a.ex ? a.ex.n * (a.ex.d + 1) / 2 : 0)) / Math.max(1, av); // 치명타는 주사위만 두 배
      F.hurtMember(f, rt, tg, cut((av * DN.monRoll(a, false) + FO.extra(rt, e, tg, a)) * e.atk), e);
      if (a.name === 'Life Drain' && tg.hp < hp0) { tg.max = Math.max(1, tg.max - (hp0 - tg.hp)); if (tg.hp > tg.max) tg.hp = tg.max; } // SRD: 받은 피해만큼 최대 체력이 준다
    } finally { e.useAtk = null; B.part = 0; hitter = null; }
  }
  // 판정 하나를 hit 사건으로 알린다 (눈 · 치명타는 옛 굴림 기록 G.Turn.rec에서). 판정하는 동안은 그 몸의 몫이다 (rt.turn.cur)
  function blow(rt, bt, e, tg, oa, run) {
    const hp0 = Math.max(0, tg.hp), cur0 = rt.turn.cur, rec = G.Turn.rec = []; rt.turn.cur = e;
    try { run(); } finally { G.Turn.rec = null; rt.turn.cur = cur0; loose = true; }
    const r = rec.find(q => q.att === e) || rec.find(q => q.sv) || {};
    say({ k: 'hit', id: e.bid, tg: idOf(bt, tg), nat: r.nat ?? null, hit: r.sv ? !r.ok : !!r.hit, crit: !!r.crit, dmg: Math.max(0, Math.floor(hp0) - Math.floor(Math.max(0, tg.hp))), kill: gone(rt, tg) || !!tg.dead, oa });
  }
  // 모으기가 끝났다: 휘두름 하나. 몬스터는 연속 공격 목록을 돌아가며 한 타씩 — 목록을 S바퀴 돌면 SRD 연속 공격 한 번이고, 마지막 바퀴가 결정타다 (공격마다 제 부가 효과를 한 번씩 싣는다)
  function strike(f, rt, bt, e, tg, u) {
    const S = TUNE.S, i = u.n - 1;
    // 쌍수 영웅: 한 바퀴 c타 가운데 마지막이 보조 손. 결정타는 손마다 따로 센다 — 주 무기는 주 무기 휘두름의 S번째마다, 보조 손은 보조 손 휘두름의 S번째마다
    const off = offOf(e), c = off ? DN.attacks(e) + 1 : 0, lap = off ? Math.floor(i / c) : 0, isOff = !!off && i % c === c - 1, ord = !off ? i : isOff ? lap : lap * (c - 1) + i % c;
    blow(rt, bt, e, tg, false, () => {
      if (e.kind === 'sum') G.Sum.attack(f, rt, e, tg, true);
      else if (e.kind === 'mon') {
        const L = monAtks(e, tg), n = L.length, all = S * n;
        if (i % all === 0) u.swap = !!e.stat && FO.engulf(rt, e, tg); // 슈블링 마운드: 연속 공격의 첫 공격을 삼키기로 바꾼다 (그 바퀴들의 첫 공격은 치지 않는다)
        if (!(u.swap && i % n === 0)) monHit(f, rt, e, tg, L[i % n], 1 / S, Math.floor(i / n) % S === S - 1);
        if (e.stat && (i + 1) % all === 0 && !tg.dead) G.MonAct.after(f, rt, e, tg); // 연속 공격을 마친 뒤에 쓰는 것 (조이기 · 에테르 도약)
        G.MonAct.flush();
      } else if (tg.down && !FO.burns(e)) { if (G.Lore.knows(f, tg)) FO.torch(f, rt, e, tg); } // 눕힌 트롤: 불이 없으면 횃불 (알 때만)
      else heroHit(f, rt, e, tg, 1 / S, ord % S === S - 1, isOff ? off : null);
    });
    if (u.rush && !--u.rush) e.walked = 0;
    e.longNow = false;
  }

  // ── 걸음 ──
  // 기회 공격 (turn.js opportunity를 옮김 — 준비 행동은 없앴다): 근접 상대의 곁을 떠나면 그 상대가 친다. 그래서 전열이 후열을 지킨다. 날렵한 도주 · 근접 비행 · 물러나기는 빠져나간다.
  //   SRD의 「라운드에 반응 하나」 대신 유닛마다 제 쿨타임 ROUND (히드라의 반응 머리는 머리 수로 나눈다). 깃발식 반응(e.reacted — ROUND / S 창)과는 따로 돈다: 한쪽이 다른 쪽을 굶기지 않게.
  //   모으기 없이 바로 판정하고, 크기는 쪼개지 않은 SRD 공격 하나다
  const alert = o => !DN.bon(o, 'slow') && !o.noReact && !DN.out(o) && !(o.kind === 'mon' && (o.stun > 0 || o.stop > 0 || DN.held(o)));
  function opportunity(f, rt, bt, e, px, py) {
    if (FO.has(e, 'nimble') || FO.has(e, 'flyby') || e.fleetN === G.Turn.no()) return; // fleetN: 교활한 행동의 물러나기 (G.Act.disengage)
    const list = e.kind === 'mon' ? rt.party.filter(p => !p.dead).concat(G.Sum.alive(rt)) : foes(rt).filter(o => o.hp > 0 && !o.down && !DN.bon(o, 'stagger'));
    for (const o of list) {
      const uo = bt.u[o.bid];
      if (!uo || uo.oa > EPS || !alert(o) || reach(o) > MELEE_R) continue;
      if (Math.hypot(px - o.x, py - o.y) > MELEE_R || Math.hypot(e.x - o.x, e.y - o.y) <= MELEE_R || !F.sees(rt.map, o, e)) continue; // 곁에 있다가 벗어났고 · 보인다
      uo.oa = TUNE.ROUND / FO.oaMax(o); G.Turn.oa = true;
      try { blow(rt, bt, o, e, true, () => { if (o.kind === 'mon') { monHit(f, rt, o, e, monAtks(o, e)[0], 1, true); G.MonAct.flush(); } else if (o.kind === 'sum') G.Sum.attack(f, rt, o, e, true); else heroHit(f, rt, o, e, 1, true); }); } finally { G.Turn.oa = false; }
      if (gone(rt, e) || e.dead) return;
    }
  }
  // 걷기 (자유 좌표): 길(지나갈 점들)을 정해 두면 틱마다 이동 속도로 첫 점을 향해 간다. go = 다가가는 길 (표적이 사거리에 들면 선다 · 점 하나마다 다시 묻는다) · safe = 기회 공격을 안 부르는 길
  const speed = e => moveOf(e) * TUNE.WALK_K / TUNE.ROUND; // 칸 / 초 (이동력 6 = 초당 2칸)
  const aim = (e, u) => say({ k: 'move', id: e.bid, x: e.x, y: e.y, tx: u.path[0][0], ty: u.path[0][1], v: speed(e) });
  function go(rt, bt, e, u, path, safe, chase) { u.path = path; u.safe = safe; u.go = chase; u.stk = 0; if (u.w0 == null) u.w0 = bt.t; aim(e, u); }
  // 옆으로 비키기: 길을 막은 몸이 같은 편이고 서 있기만 하면(걷는 중이 아니다 · 나보다 크지 않다) 걷는 방향의 옆으로(안 되면 앞으로) 한 틱 걸음만큼 비켜 준다 — 좁은 길에서 동료끼리 끼어 멈추지 않게
  function budge(rt, bt, e, L, mx, my) {
    const o = bump(rt, e, e.x + mx, e.y + my, L); if (!o || side(o) !== side(e) || bt.u[o.bid]?.path || DN.cells(o) > DN.cells(e)) return;
    const [ox, oy] = mid(o), [ex, ey] = mid(e), s = mx * (oy - ey) - my * (ox - ex) >= 0 ? 1 : -1;
    for (const [px, py] of [[-my * s, mx * s], [my * s, -mx * s], [mx, my]]) { const x = o.x + px, y = o.y + py; if (fits(rt, o, x, y) && GR.walkable(rt.map, o.x, o.y, x, y) && !bump(rt, o, x, y, L, true)) { o.x = x; o.y = y; return; } }
  }
  // 한 틱 걷기: 첫 점 쪽으로 곧장 — 벽이나 몸에 막히면 좌우로 틀어 본다 (먼저 튼 쪽을 기억해 같은 쪽으로 돈다). 그래도 막히면 같은 편에게 비켜 달라고 한다.
  //   점을 향해 나아가지 못한 시간을 센다 (u.stk — unit이 STUCK을 넘으면 길을 버린다). 지나간 자리의 바닥 효과 · 곁을 떠나는 기회 공격은 그 틱의 걸음으로 잰다. 점에 닿았으면(또는 다음 점이 곧장 보이면) 다음 점으로
  function walk(f, rt, bt, e, u) {
    if (u.wt === bt.n) return; u.wt = bt.n; // 한 틱에 한 번 (점에 닿아 다시 정한 길은 다음 틱부터)
    const v = speed(e); if (v <= 0) { u.path = null; return; }
    const L = bodies(rt), [wx, wy] = u.path[0], x0 = e.x, y0 = e.y, dx = wx - x0, dy = wy - y0, d = Math.hypot(dx, dy), len = Math.min(d, v * TUNE.TICK);
    if (d > EPS) {
      let moved = false;
      for (const a0 of TURN) {
        const a = a0 * u.side, c = Math.cos(a), s = Math.sin(a), nx = x0 + (dx * c - dy * s) / d * len, ny = y0 + (dx * s + dy * c) / d * len;
        if (!fits(rt, e, nx, ny) || !GR.walkable(rt.map, x0, y0, nx, ny) || bump(rt, e, nx, ny, L, true)) continue;
        e.x = nx; e.y = ny; if (a0) u.side = Math.sign(a); moved = true; break;
      }
      if (!moved) budge(rt, bt, e, L, dx / d * len, dy / d * len);
      u.stk = ((e.x - x0) * dx + (e.y - y0) * dy) / d < len * 0.3 ? u.stk + TUNE.TICK : 0;
      if (moved) {
        const x1 = e.x, y1 = e.y; u.steps += Math.hypot(x1 - x0, y1 - y0);
        F.fieldMove(f, rt, e, x0, y0); // 지나간 자리의 바닥 효과 (가시 · 마름쇠 · 타는 기름)
        if (e.x !== x1 || e.y !== y1) { u.path = null; return; } // 마름쇠에 걸려 멈췄다
        if (!u.safe && !gone(rt, e) && !e.dead) opportunity(f, rt, bt, e, x0, y0);
      }
    }
    if (!u.path) return;
    const left = Math.hypot(wx - e.x, wy - e.y), nx = u.path[1];
    if (left <= ARRIVE || (nx && left < 0.5 && GR.walkable(rt.map, e.x, e.y, nx[0], nx[1]))) { u.path.shift(); if (u.path.length) aim(e, u); else u.path = null; }
  }
  // 거리를 벌리며 싸우나: 원거리 몬스터 · 거리 유지 자리(또는 위기)의 원거리 영웅 — 눕힌 트롤에는 다가가야 한다
  const keeps = (e, tg) => (e.kind === 'mon' ? FO.ranged(e) : !!e.merc && !DN.melee(e) && DN.rng(e) >= 2 && TA.keeps(e) && !tg.down);
  // 몸을 피하는 길: 옛 길 찾기는 같은 편의 칸을 지나가도 되고(한 차례에 다 걸으니까) 소환수를 모른다. 막혔을 때는 칸마다 그 자리에 서면 누구와 겹치는지로 막힌 칸을 정해 다시 찾는다 —
  //   칠 수 있는 칸(can)까지, 없으면 표적에 가장 가까워지는 칸까지 (넓이 우선)
  function around(rt, e, tg, can) {
    const m = rt.map, L = bodies(rt), [sx, sy] = TA.cellOf(e), s0 = sy * m.w + sx, far = GR.field(m, Math.round(tg.x), Math.round(tg.y)), prev = new Map([[s0, -1]]), q = [[sx, sy]];
    let best = far[s0] >= 0 ? far[s0] : 1e9, end = -1;
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i], k = y * m.w + x;
      if (i && can(x, y)) { end = k; break; }
      if (i && far[k] >= 0 && far[k] < best) { best = far[k]; end = k; }
      for (const [dx, dy] of GR.DIR) { const nx = x + dx, ny = y + dy, nk = ny * m.w + nx; if (prev.has(nk) || !fits(rt, e, nx, ny) || !GR.walkable(m, x, y, nx, ny) || bump(rt, e, nx, ny, L) || (dx && dy && bump(rt, e, x + dx / 2, y + dy / 2, L))) continue; prev.set(nk, k); q.push([nx, ny]); } // 대각선은 두 몸 사이로 빠지지 못하면 막힌 것
    }
    const path = []; for (let k = end; k >= 0 && k !== s0; k = prev.get(k)) path.unshift({ x: k % m.w, y: Math.floor(k / m.w) });
    return path;
  }
  // 다가가기: 표적을 칠 수 있는 칸 쪽으로 — 길은 옛 길 찾기 그대로(예산만 크게), 그 첫 칸을 지나갈 점으로 걷기 시작한다. 걷기 시작했으면 true
  //   후열 영웅은 앞줄보다 앞서지 않는 길(rearward), 함께 싸우는 치유 직업은 앞줄 곁으로(escort), 원거리 몬스터는 거리를 둔 칸으로(kite).
  //   첫 칸에 누가 서 있거나 막 막혔던 참이면(u.blk) 몸을 피하는 길(around)을 쓴다. 옛 길 찾기는 선 칸(반올림)에서 칠 수 있으면 빈 길을 준다 — 실제 자리에서는 안 닿으면 그 칸 가운데로 걷는다
  function approach(f, rt, bt, e, u, tg) {
    if (moveOf(e) <= 0) return false;
    const can = (x, y) => canHit(rt.map, e, x, y, tg), how = keeps(e, tg) ? (e.merc ? 'rearward' : 'kite') : TA.escorts(e) ? 'escort' : 'plan';
    let p = TA[how](rt, e, tg, FAR, can); TA.blocked(rt, e, p);
    if (how === 'plan' && (u.blk > bt.t || (p.length && bump(rt, e, p[0].x, p[0].y)))) p = around(rt, e, tg, can);
    if (!p.length) { const [sx, sy] = TA.cellOf(e); if (can(sx, sy) && (sx !== e.x || sy !== e.y)) p = [{ x: sx, y: sy }]; }
    if (!p.length || bump(rt, e, p[0].x, p[0].y)) return false;
    go(rt, bt, e, u, [[p[0].x, p[0].y]], false, true); walk(f, rt, bt, e, u);
    return true;
  }
  // 몸 붙이기 (4단계): 근접은 사거리(가운데끼리 1.5칸)에 들면 이미 칠 수 있지만, 그 자리에 서면 몸 사이가 비어 보인다 — 공격 시계를 기다리는 동안 표적 쪽으로 곧장 걸어 틈이 TOUCH가 되는 자리에 선다.
  //   사거리 판정은 그대로다. 그 자리가 막혔으면(벽 · 다른 몸) 붙이지 않는다. 돌려주는 값 = 설 자리 [x, y] (붙일 것이 없으면 null)
  function snug(rt, e, tg) {
    if (reach(e, tg) > MELEE_R || moveOf(e) <= 0) return null;
    const gp = apart(e, tg); if (gp <= TOUCH * 2) return null;
    const [ax, ay] = mid(e), [bx, by] = mid(tg), d = Math.hypot(bx - ax, by - ay) || 1, k = (gp - TOUCH) / d, x = e.x + (bx - ax) * k, y = e.y + (by - ay) * k;
    return fits(rt, e, x, y) && GR.walkable(rt.map, e.x, e.y, x, y) && !bump(rt, e, x, y) ? [x, y] : null;
  }
  // 자리 옮기기: 표적에 닿느냐와 따로 보는 걸음 — 길을 정해 두고(u.path) 끝까지 걷는다. 걷기 시작했으면 true
  //   · 물러남 (위기의 근접 — Tactics.fall): 후열 동료 곁으로, 기회 공격 없이 (SRD 물러나기)
  //   · 따라붙기 (앞줄에서 처진 치유 직업 · 후열 — Tactics.follow) · 거리 벌리기 (닿는 채로 적이 붙었을 때 — 후열 영웅 rearward · 원거리 몬스터 kite): ROUND에 한 번만 (u.mv).
  //     걸음마다 다시 판단하면 붙는 적과 번갈아 한 칸씩 오가며 쏘지 못한다 — SRD의 「한 라운드에 이동 한 번」처럼 한 번 옮기고 그 자리에서 쏜다
  function shift(f, rt, bt, e, u, tg) {
    const mv = moveOf(e); if (mv <= 0 || e.kind === 'sum') return false;
    let p = e.merc ? TA.fall(rt, e, mv) : null; const safe = !!p?.length;
    if (!safe && u.mv <= EPS) {
      const can = (x, y) => canHit(rt.map, e, x, y, tg);
      if (e.merc && (TA.escorts(e) || TA.trails(e)) && !G.Act.adjacent(rt, e).length) p = TA.escorts(e) ? TA.follow(rt, e, mv) : TA.follow(rt, e, mv, 6, 4);
      if (!p?.length && keeps(e, tg) && can(e.x, e.y)) p = e.merc ? TA.rearward(rt, e, tg, mv, can) : TA.kite(rt, e, tg, mv, can);
      u.mv = p?.length ? TUNE.ROUND : TUNE.ROUND / TUNE.S; // 옮길 데가 없었으면 반응 창만큼 뒤에 다시 본다
    }
    if (!p?.length || bump(rt, e, p[0].x, p[0].y)) return false;
    go(rt, bt, e, u, p.map(c => [c.x, c.y]), safe, false); walk(f, rt, bt, e, u);
    return true;
  }

  // ── 스킬 ──
  // 자유 → 추가 행동 → 행동 차례로 보고 하나만 쓴다. 실시간에는 「차례에 하나」가 없으므로 볼 때마다 차례 깃발을 비운다 — 제한은 스킬별 쿨타임과 유닛별 SK_GAP뿐. 쓴 스킬의 열쇠를 돌려준다
  //   추가 행동은 2로 부른다 (1이면 슬롯을 쓰는 것을 건너뛴다). 발동은 즉시이고 굳음은 그 뒤다
  //   rt.bt.rsv = 조종 영웅의 스킬 중 플레이어가 단추를 눌러 표적을 고르는 중인 것 — 그동안 AI가 그 스킬을 쓰지 않는다 (B.reserve)
  function cast(f, rt, e) {
    const seen = seenBy(rt, e), rk = rt.bt?.rsv && e.bid === rt.bt.lead ? rt.bt.rsv : null, RS = rk && G.Skill.SK[rk], w0 = RS?.when;
    if (RS) RS.when = () => false;
    try {
      for (const kind of ['free', 2, undefined]) {
        e.plan = null; e.slotUsed = false; e.lastBonus = null; e.lastSk = null; e.freeDone = null;
        G.Skill.tick(f, rt, e, 0, seen, kind);
        const k = kind === 'free' ? Object.keys(e.freeDone || {})[0] : kind ? e.lastBonus : e.lastSk;
        if (k) { loose = true; return k; }
      }
    } finally { if (RS) RS.when = w0; }
    return null;
  }

  // 치유 스킬 k를 동료 d에게 (직접 조종의 아군 지정): d를 잠깐 체력 0으로 두어 옛 스킬의 「가장 다친 동료」(G.Skill.H.lowest)가 d가 되게 한다 — 원래 체력 + 얻은 몫. 썼으면 true
  //   (AI의 치유는 옛 스킬 그대로 가장 다친 동료에게 간다 — 체력 0인 문턱의 동료가 늘 가장 먼저다. 쓰러진 동료를 일으키는 따로 난 길은 없다)
  //   buf = 동료 하나에게 거는 강화 (신앙의 방패 · 가속 …): 옛 스킬마다 고르는 기준이 달라(가장 다친 · 가장 센 …) 그 시전 동안만 파티를 d 하나로 좁힌다 (사거리는 명령이 미리 쟀다)
  function aid(f, rt, e, k, d, buf = false) {
    const S = G.Skill.SK[k], r = G.D.SK_RANGE[k], hp0 = Math.max(0, d.hp), P = rt.party;
    const x = { f, rt, c: e, reach: buf ? null : r, base: S.base, seen: seenBy(rt, e), slot: S.res?.slot ? G.Res.castLevel(e.merc, S.res) : 0 }, by0 = DN.actor, fx0 = rt.fx ? rt.fx.length : 0; let ran = false;
    if (S.conc) G.Res.conc(e, k); // 집중 주문은 옛 틀(G.Skill.tick)처럼 먼저 집중을 건다 (앞의 집중이 풀린다)
    if (buf) rt.party = [d]; else d.hp = 0; DN.actor = e;
    try { ran = S.run(e, x) !== false; } catch (err) { if (!buf) throw err; ran = false; } finally { DN.actor = by0; if (buf) rt.party = P; else d.hp = Math.min(d.max, hp0 + Math.max(0, d.hp)); }
    if (!ran) return false;
    G.Res.pay(e.merc, k, S.res); G.Skill.cdStart(rt, e, k); if (!G.quiet) G.SkillFx.cast(rt, e, k, x.seen, fx0);
    return true;
  }

  // ── 직접 조종 (5단계, 2026-11-30 — 사용자: 「캐릭터 하나만 조작가능하게」 · 지점을 찍어 이동 · 범위 스킬을 원하는 지점에): 파티 중 한 명(bt.lead — 영웅 id)에게 명령을 넣는다. 명령이 없으면 AI 그대로.
  //   u.cmd = { k: 'move', x, y, n 길을 다시 찾은 수 } 그 점까지 걷는다 (벽 너머면 칸 길 찾기 · 막히면 몸을 피하는 길) → 닿으면 'hold'
  //         · { k: 'hold', t 끝나는 시각 } 그 자리에 서서 닿는 적만 기본 공격 (쫓아가지 않는다) — HOLD초 뒤 AI로
  //         · { k: 'atk', tg } 그 적에게 다가가 기본 공격 — 죽으면 AI로
  //         · { k: 'sk', sk, tg?, x?, y?, n, was } 스킬 하나 — 사거리 밖이면 다가가서, 닿으면 다음 경계에 쓴다 (스킬 간격 SK_GAP을 기다리지 않는다). 쓴 뒤(못 썼어도) 앞의 명령(was)으로
  //   bt.man = 수동: 조종 영웅의 스킬은 명령으로만 (AI가 그 영웅의 스킬을 쓰지 않는다). 아니면 AI도 쓰고 명령도 받는다 · 문턱에 든 조종 영웅도 명령을 받는다 (죽으면 나머지는 AI 그대로)
  //   표적 종류 (need): 'foe' 적 하나 · 'ally' 동료 하나 (치유) · 'pt' 지점 (범위 — 옛 스킬의 겨누기 AREA.aim을 그 지점으로: 맨 아래 감싼 것) · null 표적 없이
  const HOLD = 5, AREA_D = /반경 (\d+)칸|(\d+)칸 범위/;
  let aimAt = null; // 지금 쓰는 범위 스킬을 겨눌 지점 (명령으로 쓰는 동안만)
  const ai = (bt, e) => !(bt.man && e.bid === bt.lead); // AI가 이 영웅의 스킬을 쓰나
  function need(e, k) {
    const S = G.Skill.SK[k], d = G.D.MSKILLS[k]?.d || '', E = G.SkillEff_at?.(k, e.merc.cls, e.merc.lv) || {};
    if (S.heal) return 'ally';
    if (AREA_D.test(d) || /일직선/.test(d)) return 'pt';
    if (!E.dmg && !E.cond && (E.buf || []).length === 1 && E.buf[0].to === 'ally') return 'ally'; // 동료 하나에게 거는 강화 (옛 스킬 표의 대상 — 신앙의 방패 · 가속 …)
    if (G.D.SK_RANGE[k] === 0 || /곁 \d+칸/.test(d)) return null;
    if (E.dmg || E.cond || E.wpn || (E.buf || []).some(b => b.to === 'foe')) return 'foe';
    return !(E.buf || []).length && !E.thp && /피해|무기 공격/.test(d) ? 'foe' : null; // 동료 · 자신에게 거는 것(축복 · 분노 …)은 표적 없이
  }
  const areaR = k => { const m = AREA_D.exec(G.D.MSKILLS[k]?.d || ''); return m ? +(m[1] || m[2]) : 1; };
  const upright = (rt, o) => (o.kind === 'mon' ? !gone(rt, o) && o.hp > 0 : !o.dead);
  // 그 점(실수)까지의 지나갈 점: 칸 길 찾기(몸을 피하려면 around) — 그 칸에 닿는 길이면 끝에 그 점을 붙인다. 길이 없으면 null
  function route(rt, bt, e, u, x, y) {
    const X = Math.round(x), Y = Math.round(y), at = (a, b) => a === X && b === Y, [sx, sy] = TA.cellOf(e);
    if (at(sx, sy)) return [[x, y]];
    const p = u.blk > bt.t ? around(rt, e, { x: X, y: Y }, at) : TA.plan(rt, e, { x: X, y: Y }, FAR, at);
    if (!p.length) return null;
    const pts = p.map(c => [c.x, c.y]), end = p[p.length - 1]; if (at(end.x, end.y)) pts[pts.length - 1] = [x, y];
    return pts;
  }
  // 스킬 명령의 표적 자리 · 사거리 안인가
  const skAt = c => { const tg = c.tg != null ? BODY.get(c.tg) : null; return tg ? [tg.x, tg.y] : c.x != null ? [c.x, c.y] : null; };
  const skNear = (rt, e, c) => { const p = skAt(c), r = G.D.SK_RANGE[c.sk]; return !p || r == null || !c.need || Math.hypot(p[0] - e.x, p[1] - e.y) <= Math.max(r, MELEE_R); }; // 옛 스킬의 사거리 재기(G.Opt.inReach)와 같이 가운데끼리
  // 명령으로 스킬을 쓴다: 옛 스킬 틀(G.Skill.tick)에 그 스킬만 쓰는 계획을 주고, 표적을 고른 적 하나(범위면 그 지점 둘레의 적)로 좁힌다. 쓴 스킬이 그것이면 true
  function useSk(f, rt, e, c) {
    const k = c.sk, S = G.Skill.SK[k], tg = c.tg != null ? BODY.get(c.tg) : null;
    if (c.need === 'ally') return aid(f, rt, e, k, tg || e, !S.heal);
    const p = skAt(c); let seen = seenBy(rt, e);
    if (c.need === 'foe' && tg) seen = [tg];
    if (c.need === 'pt' && p) { aimAt = { x: p[0], y: p[1] }; seen = seen.filter(o => Math.hypot(o.x - p[0], o.y - p[1]) <= areaR(k) + 1); }
    e.plan = { turn: G.Turn.no(), action: S.bonus ? null : k, bonus: S.bonus ? k : null, slotOk: true, swap: S.conc ? k : null }; e.slotUsed = false; e.lastBonus = null; e.lastSk = null;
    e.freeDone = S.free ? Object.fromEntries(G.Guild.active(e.merc).filter(q => q !== k).map(q => [q, 1])) : null; // 자유 스킬은 계획이 거르지 않는다 — 다른 자유 스킬은 쓴 것으로
    // 지점 스킬: 사거리는 지점으로 쟀다 — 옛 틀이 둘레의 적을 사거리로 다시 거르지 않게, AI의 「쓸 만한가」(적 둘 이상 …) 대신 지점 둘레에 적이 있으면 쓰게 그동안만
    const R = G.D.SK_RANGE, r0 = R[k], w0 = S.when, pt = c.need === 'pt' && !!p; if (pt) { R[k] = null; S.when = (a, x) => x.seen.length > 0; }
    try { G.Skill.tick(f, rt, e, 0, seen, S.free ? 'free' : S.bonus ? 2 : undefined); } finally { aimAt = null; e.plan = null; if (pt) { R[k] = r0; S.when = w0; } }
    return S.free ? !!e.freeDone?.[k] : S.bonus ? e.lastBonus === k : e.lastSk === k;
  }
  // 조준 규칙 (FPS식 — 직접 조종 영웅): js/game/aim.js (G.Aim) — 이 루프의 안쪽 도구를 넘겨 만든다
  const ORD = G.Order.make({ foes, canHit, route, go, walk, hold, idOf, lead: rt => B.lead(rt), TUNE }); // 짧은 명령 (js/game/orders.js — 가라 · 나에게 · 대기 · 도와줘)
  const AIM = G.Aim.make({ mid, rad, upright, foes, period, rem, hold, heroHit, blow, idOf, say, BODY, TUNE, MELEE_R, EPS, areaR, gone, loosen: () => { loose = true; } });
  // 조종 영웅의 경계 (decide 대신 — 명령이 있을 때)
  function obey(f, rt, bt, e, u) {
    const c = u.cmd;
    if (c.k === 'swing') { if (bt.t > c.t) { u.cmd = c.was || null; return; } if (u.atk > EPS || u.lock > EPS) return;
      AIM.cleave(f, rt, bt, e, u, c.x, c.y); u.cmd = c.was && c.was.k !== 'atk' ? c.was : { k: 'hold', t: bt.t + 0.8 }; return; }
    if (c.k === 'shoot') { // 공격 시계가 차면 쏜다 (1초 안에 못 쏘면 버린다) — 쏜 뒤엔 하던 명령으로
      if (bt.t > c.t) { u.cmd = c.was || null; return; }
      if (u.atk > EPS || u.lock > EPS) return;
      AIM.shoot(f, rt, bt, e, u, c.x, c.y); u.cmd = c.was && c.was.k !== 'atk' ? c.was : { k: 'hold', t: bt.t + 0.8 }; return;
    }
    if (c.k === 'sk') {
      const back = () => { u.cmd = c.was || null; if (u.cmd?.k === 'move') u.cmd.n = 0; }, no = () => { say({ k: 'deny', id: e.bid, sk: c.sk }); back(); };
      const tg = c.tg != null ? BODY.get(c.tg) : null, S = G.Skill.SK[c.sk];
      if ((c.tg != null && (!tg || !upright(rt, tg))) || G.Skill.cdLeft(rt, e, c.sk) > 0 || !G.Res.can(e.merc, c.sk, S.res)) return no();
      if (!skNear(rt, e, c)) { const p = skAt(c), path = c.n++ < 4 && moveOf(e) > 0 ? route(rt, bt, e, u, p[0], p[1]) : null; if (!path) return no(); go(rt, bt, e, u, path, false, false); return walk(f, rt, bt, e, u); } // 사거리 밖: 다가간다 (unit이 사거리에 들면 세운다)
      const ffP = AIM.areaAt(e, c, c.need === 'pt' ? skAt(c) : null), hp0 = ffP ? new Map(foes(rt).map(o => [o, o.hp])) : null; // 범위 스킬의 아군 피해 (G.Aim)
      if (!useSk(f, rt, e, c)) return no();
      if (ffP) AIM.splash(f, rt, bt, e, c.sk, ffP, hp0);
      loose = true; e.acted = true; u.sk = Math.max(u.sk, TUNE.SK_GAP); hold(u, TUNE.CAST); say({ k: 'cast', id: e.bid, sk: c.sk, lock: TUNE.CAST });
      return back();
    }
    if (c.k === 'move') {
      if (Math.hypot(c.x - e.x, c.y - e.y) > ARRIVE * 4 && c.n < 4) { const path = moveOf(e) > 0 ? route(rt, bt, e, u, c.x, c.y) : null; c.n++; if (path) { go(rt, bt, e, u, path, false, false); return walk(f, rt, bt, e, u); } }
      u.cmd = { k: 'hold', t: bt.t + HOLD }; return;
    }
    const tg = c.k === 'atk' ? BODY.get(c.tg) : null;
    if ((c.k === 'hold' && bt.t >= c.t) || (c.k === 'atk' && (!tg || !upright(rt, tg)))) { u.cmd = null; return decide(f, rt, bt, e, u); } // 명령이 풀렸다: AI로
    if (ai(bt, e) && u.sk <= EPS) { const k = cast(f, rt, e); u.sk = k ? TUNE.SK_GAP : TUNE.SK_RETRY; if (k) { e.acted = true; hold(u, TUNE.CAST); say({ k: 'cast', id: e.bid, sk: k, lock: TUNE.CAST }); return; } }
    if (tg) { // 적 지정: 닿으면 치고 · 아니면 다가간다
      u.tg = c.tg;
      if (canHit(rt.map, e, e.x, e.y, tg)) return fire(f, rt, bt, e, u, tg);
      if (!approach(f, rt, bt, e, u, tg)) hold(u, TUNE.IDLE); return;
    }
    // 지키기: 그 자리에서 닿는 적만 (치던 적이 닿으면 그대로)
    const cur = BODY.get(u.tg), at = cur && cur.kind === 'mon' && upright(rt, cur) && canHit(rt.map, e, e.x, e.y, cur) ? cur : foes(rt).find(o => !o.down && canHit(rt.map, e, e.x, e.y, o)) || foes(rt).find(o => canHit(rt.map, e, e.x, e.y, o));
    if (!at) return hold(u, TUNE.IDLE);
    u.tg = idOf(bt, at); if (u.atk <= EPS) fire(f, rt, bt, e, u, at, false);
  }

  // ── 맥박 (유닛마다 ROUND에 한 번 · 첫 맥박은 선제권이 정한다) ──
  // 옛 엔진의 차례 시작 · 끝 효과가 가는 자리 (turn.js startTurn · next의 호출 순서 그대로): 지속 피해 · 오라 · 다시 내성 · 재생 · 재충전 · 몬스터 특수 행동 · 이어지는 효과 · 물건.
  // 행동을 막지 않는 유지 틱이다 — 「한 차례」가 아니다 (걸음 · 휘두름 · 스킬은 저마다 제 시계로 돈다)
  function pulse(f, rt, e, u) {
    const st = rt.turn; let used = false;
    F.startTurnFx(f, rt, e); G.Skill.startOf(f, rt, e); G.MonAct.startOf(f, rt, e); G.Util.turn(f, rt, e);
    if (gone(rt, e) || e.dead) return;
    FO.startTurn(f, rt, e); // 일어서기 · 붙잡힘
    if (e.dead) return;
    if (e.kind === 'mon') {
      const stuck = e.stun > 0 || e.stop > 0 || DN.out(e), sc = e.scale; e.scale = 1; // 지원형 몬스터의 치유(foe.js)는 제 체력 배율을 스스로 곱한다 — 회복 배율(mend)과 겹치지 않게 그동안만 1로
      try { used = stuck ? FO.regen(f, rt, e) : FO.turn(f, rt, st, e); } finally { e.scale = sc; } // 재생은 기절해도 · 특수 행동(숨결 · 주문 · 치유)은 여기서 판단한다
      if (!stuck && !gone(rt, e)) {
        // 특수 행동을 썼으면 평타가 쉰다 — 연속 공격의 몇 타만 바꾼 것(용의 숨결 · 주문: e._skipAtk)은 그 타들의 시간만큼, 행동을 통째로 쓴 것은 ACT_GAP
        if (e._skipAtk) { u.atk = Math.max(0, u.atk) + e._skipAtk * TUNE.ROUND / monAtks(e).length; e._skipAtk = 0; used = true; }
        else if (used) u.atk = Math.max(0, u.atk) + TUNE.ACT_GAP;
        // 날렵한 도주: 치고 빠지는 것은 맥박에서만 (휘두름마다 하면 한 칸을 오간다). 모으던 휘두름은 치고 나서 빠진다
        else if (!u.path) { const tg = BODY.get(u.tg), back = tg && !gone(rt, tg) && !tg.dead ? FO.retreat(rt, e, tg) : null; if (back?.length) go(rt, rt.bt, e, u, back.map(c => [c.x, c.y]), true, false); }
      }
    } else if (e.merc) {
      e.lastHitSk = null; e.hit1Done = false; e.masUsed = false; e.heroic = !!F.sk(e, 'ft_heroic'); if (e.fleeT) e.fleeT = 0; // 차례에 한 번인 깃발 (강타류 · 무기 숙련의 한 번)
      const by0 = DN.actor; DN.actor = e; try { G.Skill.persist(f, rt, e, OLD_R); } finally { DN.actor = by0; }
      // 화염구 구슬 · 물약 · 두루마리 · 충전 주문 (옛 엔진의 차례 첫머리 — 쓰러진 동료 돌보기 story.js aid는 없다: 문턱의 동료는 치유로 벗어난다)
      used = !!(G.Trinket.beads(f, rt, e) || G.Items.turn(f, rt, e, seenBy(rt, e)));
      // 내 공격이 남은 적 누구에게도 안 들으면 나서지 않고 몸을 사린다 (SRD 회피: 나를 노리는 공격에 불리)
      u.shy = !burnFirst(rt, e).length && FO.useless(e, foes(rt).filter(o => !o.down)); if (u.shy) DN.buff(e, 'dodge', G.Res_ROUND, { hitDis: 1 });
    }
    if (used) { u.lock = Math.max(u.lock, TUNE.CAST); e.acted = true; }
    if (!gone(rt, e)) G.Skill.endTurn(f, rt, e);
    FO.turnEnd(f, rt, st); G.MonAct.flush(); loose = true; // st.cur = 이 몸 (unit이 걸어 둔다)
  }

  // ── 유닛 하나의 한 틱 ──
  // 경계 (굳음이 풀린 틱): 스킬 → 표적 → 자리 옮기기 → 닿으면 휘두름 · 안 닿으면 한 걸음. 표적 · 스킬 AI · 길 찾기는 여기서만 부른다
  function decide(f, rt, bt, e, u) {
    if (e.merc && u.sk <= EPS && ai(bt, e)) { const k = cast(f, rt, e); u.sk = k ? TUNE.SK_GAP : TUNE.SK_RETRY; if (k) { e.acted = true; hold(u, TUNE.CAST); say({ k: 'cast', id: e.bid, sk: k, lock: TUNE.CAST }); return; } }
    const od = e.merc ? ORD.steer(f, rt, bt, e, u) : null; if (od === true) return; // 짧은 명령이 걷기 · 서기를 정했다
    const tg = od || target(rt, e); u.tg = tg ? idOf(bt, tg) : null; e.longNow = false;
    if (!tg || u.shy) return hold(u, TUNE.IDLE);
    if (!(od && G.Order.of(rt) === 'wait') && shift(f, rt, bt, e, u, tg)) return;
    let at = canHit(rt.map, e, e.x, e.y, tg) ? tg : null;
    // 긴 사거리 · 투척 (SRD: 불리): 기본 사거리로는 못 치는데 공격 시계가 찼으면 그 자리에서 쏘고, 아니면 더 다가간다
    if (!at && u.atk <= EPS && !tg.down && (e.kind === 'mon' ? FO.reachL(e) : DN.rngL(e))) { e.longNow = true; if (canHit(rt.map, e, e.x, e.y, tg)) at = tg; else e.longNow = false; }
    if (!at) {
      // 표적에 닿지 못해도 닿는 적이 있으면 그쪽을 친다 — 길이 없을 때, 막 막혔던 참일 때(u.blk: 몸들이 길을 막고 있다 — 막아선 몸을 친다)
      const near = () => (e.kind === 'mon' ? rt.party.filter(p => !p.dead).concat(G.Sum.alive(rt)) : foes(rt)).find(o => canHit(rt.map, e, e.x, e.y, o));
      if (!(u.blk > bt.t && (at = near())) && approach(f, rt, bt, e, u, tg)) return;
      at = at || near();
      if (!at) return hold(u, TUNE.IDLE);
      u.tg = idOf(bt, at);
    }
    fire(f, rt, bt, e, u, at);
  }
  // 닿는 적 at을 친다 (u.tg = at). 공격 시계가 아직이면 기다리며 몸을 붙인다 (stick = false면 붙이지 않는다 — 지키는 조종 영웅)
  function fire(f, rt, bt, e, u, at, stick = true) {
    if (u.atk > EPS) { const p = stick && snug(rt, e, at); if (p) { go(rt, bt, e, u, [p], false, 2); walk(f, rt, bt, e, u); } return; } // 닿아 있다: 공격 시계가 찰 때까지 그 자리에서 기다린다 (unit이 거리만 잰다) — 그사이 몸을 붙인다 (u.go = 2)
    if (u.steps >= 1) { e.walked = Math.floor(u.steps); u.rush = split(e); } u.steps = 0; // 돌진 (몬스터의 조건부 추가 피해 · 넘어뜨리기): 걸어와 치는 SRD 공격 한 번 몫의 휘두름 동안
    u.atk = period(e, at) + rem(u.atk); u.wind = u.tg; u.n++; e.acted = true; hold(u, TUNE.WIND);
    say({ k: 'swing', id: e.bid, tg: u.tg, wind: TUNE.WIND, ranged: reach(e, at) >= 2 && !wields(e, at) }); // 주문 직업이 곁의 적을 무기로 치면 근접
  }
  function unit(f, rt, bt, e, u) {
    const dt = TUNE.TICK;
    if (gone(rt, e) || e.dead) { u.wind = u.path = u.cmd = null; return; } // 죽은 조종 영웅의 명령도 풀린다
    rt.turn.cur = e;
    if (u.react <= EPS) { u.react += TUNE.ROUND / TUNE.S; e.reacted = false; } // 반응 시계: 깃발식 반응을 되찾는다
    if (u.pulse <= EPS) { u.pulse += TUNE.ROUND; pulse(f, rt, e, u); }
    u.pulse -= dt; u.react -= dt; u.oa -= dt; u.mv -= dt;
    if (e.kind === 'mon') { if (e.stun > 0) e.stun -= dt * OLD_R / TUNE.ROUND; if (e.stop > 0) e.stop -= dt * OLD_R / TUNE.ROUND; }
    if (gone(rt, e) || e.dead || e.down || e.ethereal || e.stun > 0 || e.stop > 0 || DN.out(e)) { u.wind = u.path = null; return; } // 행동 불능 · 기절 · 눕힌 트롤 · 에테르로 빠진 몸: 시계가 멈추고 모으던 공격은 날아간다
    if (u.lock <= EPS) {
      if (u.wind != null) { // 모으기 끝: 그사이 표적이 죽거나 닿지 않게 되었으면 취소하고 공격 시계를 돌려준다
        const tg = BODY.get(u.wind); u.wind = null;
        if (tg && !gone(rt, tg) && !tg.dead && lands(rt, e, tg)) strike(f, rt, bt, e, tg, u); else { u.atk = 0; e.longNow = false; }
      }
      if (u.path && e.merc && e !== B.lead(rt) && G.Order.of(rt) === 'wait') u.path = null; // 대기 명령: 걷던 길도 멈춘다
      if (u.path && !gone(rt, e) && !e.dead) { // 걷는 중: 다가가던 표적이 사거리에 들면 그 자리에 선다 · STUCK초 동안 나아가지 못하면 길을 버리고 BLK초 동안 몸을 피하는 길로
        const tg = u.go ? BODY.get(u.tg) : null, near = () => (u.cmd?.k === 'sk' ? skNear(rt, e, u.cmd) : !!tg && !gone(rt, tg) && !tg.dead && canHit(rt.map, e, e.x, e.y, tg) && (u.go !== 2 || apart(e, tg) <= TOUCH * 1.5)); // 몸 붙이기(u.go = 2)는 틈이 TOUCH가 되면 선다 · 스킬 명령은 사거리에 들면
        if (near()) u.path = null; else { walk(f, rt, bt, e, u); if (u.path && near()) u.path = null; }
        if (u.path && u.stk > STUCK) { u.path = null; u.blk = bt.t + BLK; }
      }
      if (!gone(rt, e) && !e.dead && !u.path) {
        // 표적이 그대로 닿아 있고 공격 · 스킬 시계가 아직이면 할 일이 없다 (거리만 잰다 — 표적을 다시 고르지 않는다)
        const tg = u.atk > EPS && (!e.merc || u.sk > EPS || !ai(bt, e)) ? BODY.get(u.tg) : null;
        if (u.cmd) obey(f, rt, bt, e, u); // 조종 영웅의 명령
        else if (!(tg && !gone(rt, tg) && !tg.dead && DN.gap(e, tg) <= reach(e, tg) && !snug(rt, e, tg))) decide(f, rt, bt, e, u); // 붙일 틈이 남았으면 decide가 붙인다
      }
    }
    u.atk -= dt; u.sk -= dt; u.lock -= dt; // 시계는 틱 끝에 준다: 이 틱에 정한 0.3초는 여섯 틱 뒤에 다한다
  }

  // ── 전투 전체 ──
  // 명단: 새로 나타난 몸(분열 · 깨어난 적 · 소환수)을 끼우고 사라진 몸을 뺀다. 옛 규칙이 읽는 rt.turn.order도 같이.
  //   첫 시계는 선제권이 정한다 — 굴림이 높을수록 첫 휘두름 · 첫 스킬 · 첫 맥박이 이르다 (최대 한 주기). 기습당한 쪽(전투를 시작할 때 서 있던 몸만)은 ROUND / 2 더 늦고 그동안 반응 · 기회 공격이 없다. 걸을 수는 있다
  function roster(f, rt, bt) {
    const n0 = bt.ids.length; let out = false;
    for (const e of rt.party.concat(foes(rt), G.Sum.alive(rt))) {
      if (BODY.get(e.bid) === e && bt.u[e.bid]) continue;
      const k = late(f, e), d = !bt.n && bt.first && (e.kind === 'mon') === (bt.first === 'party') ? TUNE.ROUND / 2 : 0;
      bt.ids.push(idOf(bt, e)); e.acted = false; e.walked = 0; e.longNow = false; if (d) e.reacted = true;
      bt.u[e.bid] = { atk: d + k * period(e), sk: d + k * TUNE.SK_GAP, pulse: d + k * TUNE.ROUND, react: d || TUNE.ROUND / TUNE.S, oa: d, mv: 0, lock: 0, wind: null, tg: null, n: 0, path: null, safe: false, go: false, stk: 0, blk: 0, side: 1, wt: -1, w0: null, steps: 0, rush: 0, swap: false, shy: false, cmd: null };
      if (!bt.n && e.merc && F.sk(e, 'sr_reflex')) DN.buff(e, 'reflex', G.Res_ROUND, { aspd: 1 }); // 도둑의 반사신경 (SRD: 첫 라운드에 차례 둘): 첫 ROUND 동안 휘두름이 두 배 빠르다
      if (e.kind === 'mon') { G.Story.heat(f, [e]); G.Lore.meet(f, rt, [e]); } // 늘어난 적의 값 · 처음 보는 몬스터 알아보기 (옛 roster)
    }
    for (const id of bt.ids) { const e = BODY.get(id); if (e.merc ? !rt.party.includes(e) : gone(rt, e)) { delete bt.u[id]; out = true; } }
    if (!out && bt.ids.length === n0) return;
    if (out) bt.ids = bt.ids.filter(id => bt.u[id]);
    if (bt.ids.length > n0) loose = true; // 새로 선 몸이 겹치지 않게
    rt.turn.order = bt.ids.map(id => ({ e: BODY.get(id), nat: 10, init: 0 }));
  }
  // 전투 끝: 옛 엔진의 끝 정리(붙잡힘 · 삼켜짐 풀기 — 문턱의 영웅은 체력 0인 채 문턱 그대로 탐험을 잇는다) → 뒤처리(G.Res.afterFight — 집중 끝 · 싸운 뒤 치유 · 층에 한 번 짧은 휴식. 옛 게임에서는 flow.js가 불렀다 — 이 루프에서는 여기 한 곳).
  //   전멸이면 옛 맞는 쪽 함수가 세운 「전멸」 깃발(rt.phase = 'dead' · 잠시 뒤 마을로 rt.reviveT)을 걷는다 — 이 루프에서는 전투 끝이 곧 판정이고, 그 뒤는 부르는 쪽(원정)의 일이다
  function finish(f, rt, win) {
    const bt = rt.bt;
    G.Story.endFight(f, rt); FO.endFight(rt); // rt.turn의 low · downs를 읽는다
    rt.turn = null; rt.bt = null; BODY.clear(); toCells(rt); ACT = null;
    if (rt.phase === 'dead') { rt.phase = 'explore'; rt.reviveT = 0; }
    if (win) mend(rt, () => G.Res.afterFight(rt));
    say({ k: 'fightEnd', win, t: bt.t });
  }
  // 붙잡힘 풀기 (foe.js startTurn의 풀기와 같이 — 딸린 상태 · 삼켜짐까지)
  function letGo(e) { const c = e.cond; if (c) { delete c.grappled; if (e.engulfed) { delete c.restrained; delete c.blinded; } for (const k of e.grabCo || []) delete c[k]; } e.grabBy = null; e.engulfed = false; e.grabCo = null; e.engulfDot = null; }
  function tick(f, rt, bt) {
    const st = rt.turn, dt = TUNE.TICK, q = dt * G.Res_ROUND / TUNE.ROUND;
    // 1. 시계: 버프 · 상태 · 지속 피해 · 바닥의 남은 시간, 쿨타임, 6초 창
    G.S.runTime += q; F.decay(f, rt, q); G.Res.clock = (G.Res.clock || 0) + dt / TUNE.ROUND;
    bt.round = st.round = 1 + Math.floor(bt.t / TUNE.ROUND + EPS); G.Turn.turnNo = bt.no0 + bt.round - 1;
    { const p = F.partyHP(rt); if (p.max) st.low = Math.min(st.low, p.hp / p.max); }
    // 2. 전투 전체: 시간이 다 된 소환수 · 명단 · 전설 행동 (ROUND / 횟수마다 하나씩 — 쓴 횟수는 그 몬스터의 맥박이 되찾는다)
    G.Sum.tick(f, rt, dt); roster(f, rt, bt); settle(rt);
    // 붙잡힘은 닿는 거리를 벗어나면 풀린다 (SRD — 붙잡은 쪽이 걸어 멀어지면): 옛 규칙(foe.js startTurn)은 거리를 안 보고 맥박의 탈출 내성으로만 풀었다
    for (const e of rt.party.concat(rt.mons, G.Sum.alive(rt))) { const by = e.grabBy; if (by && (gone(rt, by) || by.dead || DN.gap(by, e) > Math.max(MELEE_R, reach(by, e)) + 0.25)) letGo(e); }
    if ((bt.leg -= dt) <= EPS) { const n = Math.max(0, ...foes(rt).map(o => o.stat?.legN || 0)); bt.leg += TUNE.ROUND / Math.max(1, n); if (n) { mend(rt, () => { G.MonAct.legendary(f, rt, null); G.MonAct.flush(); }); loose = true; settle(rt); } }
    // 3. 유닛 (명단 차례, 시작 위치를 틱마다 하나씩 민다 — 같은 틱의 선후가 한쪽에 쏠리지 않게)
    for (let i = 0, n = bt.ids.length; i < n; i++) { const id = bt.ids[(bt.n + i) % n], u = bt.u[id], e = BODY.get(id); if (!u) continue; mend(rt, () => unit(f, rt, bt, e, u)); if (u.w0 != null && !u.path) { say({ k: 'halt', id, x: e.x, y: e.y, dur: bt.t + dt - u.w0 }); u.w0 = null; } } // 걷기를 멈췄으면 halt
    if (bt.shots?.length) mend(rt, () => AIM.land(f, rt, bt)); // 날아간 탄 · 휘두른 근접 (G.Aim)
    settle(rt); bt.n++; bt.t = bt.n * dt;
    // 4. 끝 판정: 전원이 죽었으면 진다 (문턱의 영웅은 아직 싸운다) · 적이 없으면 승리 (에테르로 빠진 적은 아직 싸우는 중이다). 다음 무리는 없다 — 한 전투의 적은 처음부터 다 서 있다
    if (rt.party.every(p => p.dead)) finish(f, rt, false); else if (!rt.mons.some(o => o.aggro && !o.flee)) finish(f, rt, true);
  }

  const B = {
    TUNE, RAD, wSpd, aspd, period, moveOf, rad, target, part: 0, // target: 영웅 · 몬스터의 표적 고르기 (스킬 AI의 겨누기도 쓴다)
    // 죽음의 문턱 (탐험 쪽 · 화면이 같이 쓴다): door(몸, 켬) · scar(몸, 켬) — 깃발과 약화를 함께 · doorRes(영웅) 데스블로 저항 · dies(영웅, 크기, 난수) 데스블로에 죽나
    door: doorSet, scar: scarSet, doorRes, dies,
    K: boss => (G.Dive?.TUNE.RT ? TUNE.K * (boss ? TUNE.K_BOSS : 1) : 1), // 지금 걸리는 체력 배율 (boss = 우두머리의 것): 원정에서만 (G.Dive.TUNE.RT — 옛 화면 index.html · 시험은 1)
    // 전투 시작: 싸울 상대(aggro)는 이미 방에 서 있다. opt.rng = 이 루프가 직접 굴리는 난수 (없으면 Math.random) · opt.lead = 직접 조종할 영웅(용병 uid — 파티에 없으면 아무도) · opt.man = 그 영웅의 스킬은 명령으로만
    begin(f, rt, opt = {}) {
      RNG = opt.rng || Math.random; BODY.clear(); ACT = { active: new Map(), picks: new Map(), ab: new Map() };
      G.Story.clearWalk(rt);
      const first = foes(rt).some(o => o.stop > 0) ? 'party' : rt.nextFirst || (rt.prepSurprise ? 'party' : null); rt.nextFirst = null; // 첫 선공 (잠든 무리 · 매복 · 어둠 · 문 앞 준비에서 모르게 들어섬 rt.prepSurprise): 'party'면 적이, 'foes'면 우리가 기습당했다
      const lead = rt.party.some(p => p.merc && p.merc.uid === opt.lead) ? opt.lead : null;
      const bt = rt.bt = { t: 0, n: 0, acc: 0, round: 1, no0: G.Turn.no() + 1, first, downs: 0, seq: 0, leg: TUNE.ROUND / TUNE.S + (first === 'party' ? TUNE.ROUND / 2 : 0), ids: [], u: {}, lead, man: !!opt.man };
      rt.turn = { map: rt.map, round: 1, cur: null, order: [], i: -1, first, low: 1, downs: 0 };
      G.Turn.turnNo = bt.no0;
      for (const o of rt.party.concat(rt.mons)) { o.reacted = false; o.fateUsed = false; }
      G.Res.fightStart(rt.party); G.Util.fightStart(f, rt);
      loose = true; roster(f, rt, bt); settle(rt); G.Story.beginFight(f, rt);
      say({ k: 'fight', on: true, first });
    },
    // 규칙 시간으로 dt초 앞으로 (배속은 부르는 쪽이 곱한다). 고정 틱으로 끊어 돌리고 덜 돌린 몫은 모아 둔다. 아직 싸우는 중이면 true
    step(f, rt, dt) { const bt = rt.bt; if (!bt) return false; for (bt.acc += dt; bt.acc > TUNE.TICK - EPS && rt.bt === bt; bt.acc -= TUNE.TICK) tick(f, rt, bt); return rt.bt === bt; },
    // ── 직접 조종 (화면이 부른다 — 위 「직접 조종」) ──
    lead: rt => (rt.bt ? BODY.get(rt.bt.lead) || null : null), // 조종 영웅의 몸 (없으면 null)
    manual(rt, on) { if (rt.bt) rt.bt.man = !!on; },
    reserve(rt, k) { if (rt.bt) rt.bt.rsv = k || null; }, // 플레이어가 표적을 고르는 중인 스킬 (그동안 AI가 쓰지 않는다 — cast)
    // 명령: { move: {x, y} } · { atk: 적 id } · { sk, tg?: 몸 id, at?: {x, y} } · { auto: true } 명령을 풀고 AI로. 돌려주는 것 { ok, why? } — 쿨타임 · 누움 · 표적이 맞지 않으면 거절
    order(f, rt, c) {
      const bt = rt.bt, e = B.lead(rt), u = e && bt.u[e.bid], no = why => ({ ok: false, why }); if (!u || gone(rt, e) || e.dead) return no('down');
      if (c.auto) { u.cmd = null; return { ok: true }; }
      if (c.swing) { const { x, y } = c.swing; u.cmd = { k: 'swing', x, y, t: bt.t + 1, was: u.cmd?.k === 'swing' || u.cmd?.k === 'shoot' ? u.cmd.was : u.cmd }; u.path = null; return { ok: true }; } // 근접 휘두르기 (보는 쪽 부채꼴의 가장 가까운 몸 — 아군도)
      if (c.shoot) { if (DN.rng(e) < 2) return no('melee'); const { x, y } = c.shoot; u.cmd = { k: 'shoot', x, y, t: bt.t + 1, was: u.cmd?.k === 'shoot' ? u.cmd.was : u.cmd }; u.path = null; return { ok: true }; } // 조준 사격 (원거리 영웅만 — 근접은 부르는 쪽이 공격 명령으로)
      if (c.move) { const { x, y } = c.move; if (!GR.pass(rt.map, Math.round(x), Math.round(y))) return no('wall'); u.cmd = { k: 'move', x, y, n: 0 }; u.path = null; return { ok: true }; }
      if (c.atk != null) { const tg = BODY.get(c.atk); if (!tg || tg.kind !== 'mon' || !upright(rt, tg)) return no('target'); u.cmd = { k: 'atk', tg: c.atk }; u.path = null; return { ok: true }; }
      const k = c.sk, S = G.Skill.SK[k]; if (!S?.run || S.rider || !G.Guild.active(e.merc).includes(k)) return no('skill');
      if (G.Skill.cdLeft(rt, e, k) > 0 || !G.Res.can(e.merc, k, S.res)) return no('cd');
      const nd = need(e, k), tg = c.tg != null ? BODY.get(c.tg) : null;
      if (nd === 'foe' && !(tg && tg.kind === 'mon' && upright(rt, tg))) return no('target');
      if (nd === 'ally' && tg && !(rt.party.includes(tg) && upright(rt, tg))) return no('target');
      if (nd === 'pt' && !c.at && !(tg && upright(rt, tg))) return no('target');
      const was = u.cmd?.k === 'sk' ? u.cmd.was : u.cmd;
      u.cmd = { k: 'sk', sk: k, need: nd, tg: nd && tg ? c.tg : null, x: nd === 'pt' && !tg ? c.at.x : null, y: nd === 'pt' && !tg ? c.at.y : null, n: 0, was }; u.path = null;
      return { ok: true };
    },
    // 화면이 그릴 것: 조종 영웅의 스킬 칸 { k, need, r 범위 반경, rng 사거리, cd 남은 초, full 쿨타임 초, ok 지금 쓸 수 있나 } · 지금 명령
    skills(rt) {
      const e = B.lead(rt); if (!e) return [];
      return G.Builds.slots(e.merc).filter(k => k && G.Skill.SK[k]?.run && !G.Skill.SK[k].rider && G.Guild.active(e.merc).includes(k)).map(k => { const nd = need(e, k), cd = G.Res.cdLeftOf ? G.Res.cdLeftOf(e.merc, k) : G.Skill.cdLeft(rt, e, k);
        return { k, need: nd, heal: !!G.Skill.SK[k].heal, r: nd === 'pt' ? areaR(k) : 0, rng: G.D.SK_RANGE[k] ?? null, cd: cd * TUNE.ROUND, full: (G.Res.cdOf ? G.Res.cdOf(k) : G.Skill.SK[k].cd || 0) * TUNE.ROUND, ok: !e.dead && G.Skill.cdLeft(rt, e, k) <= 0 && G.Res.can(e.merc, k, G.Skill.SK[k].res) }; });
    },
    // 배치 미리보기: 전투 전에 AI 영웅마다 처음 노릴 적(target과 같은 셈) · 치유 스킬이 있으면 곁의 아군도. skip = 직접 조종 영웅의 uid (선을 긋지 않는다)
    aims(rt, skip) {
      const out = [];
      for (const e of rt.party) { if (e.dead || !e.merc || e.merc.uid === skip) continue; let tg = null; try { tg = target(rt, e); } catch (err) { tg = null; }
        const heal = G.Guild.active(e.merc).some(k => G.Skill.SK[k]?.heal), al = heal ? rt.party.filter(o => o !== e && !o.dead).reduce((a, o) => (!a || GR.dist(o, e) < GR.dist(a, e) ? o : a), null) : null;
        out.push({ e, tg, al }); }
      return out;
    },
    // 전황: 싸우는 몸마다 지금 노리는 몸 { e, tg } (영웅 · 몬스터 · 소환수 — 화면의 전술 지도가 선으로)
    targets(rt) { const bt = rt.bt; if (!bt) return []; const out = []; for (const id of bt.ids) { const e = BODY.get(id), u = bt.u[id]; if (!e || !u || gone(rt, e) || e.dead) continue; const tg = u.tg != null ? BODY.get(u.tg) : null; if (tg && !gone(rt, tg) && !tg.dead) out.push({ e, tg }); } return out; },
    cmd: rt => { const e = B.lead(rt), c = e && rt.bt.u[e.bid]?.cmd; return c ? { k: c.k, x: c.x ?? null, y: c.y ?? null, tg: c.tg ?? null, sk: c.sk || null } : null; },
  };
  // 죽음의 문턱 (위): 옛 맞는 쪽 함수(hurtMember)는 영웅의 체력이 0 아래로 가면 G.Res.onDown(죽음 방비 · 오크의 불굴 …)을 묻고, 거짓이면 쓰러뜨린다 — 이 루프가 도는 동안은 그 자리에서 문턱 · 데스블로를 정하고 늘 참을 돌려준다 (쓰러짐 · 사망 내성 · 전멸 굴림을 타지 않는다).
  //   죽으면 옛 죽음(G.Story.die — 소생 · 기록 · 원정의 하드코어 고리)을 부른다. 실시간 원정(G.Dive.TUNE.RT)이면 전투 밖에서 엔진이 준 피해도 같은 규칙 (옛 화면 index.html의 전투 밖 피해는 옛 쓰러짐 그대로)
  { const d0 = G.Res.onDown; G.Res.onDown = function (rt, p) {
    if (d0.apply(this, arguments)) return true;
    const bt = rt?.bt; if (!(bt || G.Dive?.TUNE.RT) || !p.merc) return false; // 이 루프가 돌거나, 실시간 원정의 전투 밖(탐험 중 엔진이 주는 피해)
    if (!p.door) { p.hp = 0; doorSet(p, true); if (bt) { bt.downs++; say({ k: 'door', id: p.bid, on: true }); } return true; }
    if (p.hp >= 0) { p.hp = 0; return true; } // 막혀 들어온 피해가 없다
    p.hp = 0;
    if (!dies(p.merc, B.part ? 1 / TUNE.S : 1)) { if (bt) say({ k: 'resist', id: p.bid }); return true; }
    p.dead = true; p.dying = null; p.stable = false; doorSet(p, false); G.Story.die(G.S.w.fantasy, rt, p);
    return true; }; }
  { const die0 = G.Story.die; G.Story.die = function (f, rt, p) { const out = die0.apply(this, arguments); if (rt.bt && p.dead && !p.dying) say({ k: 'dead', id: p.bid }); return out; }; }
  // 보조 손 공격 스킬(fs_twf — 옛 엔진의 추가 행동): 이 루프에서는 기본 공격의 바퀴에 섞여 나가므로(offOf) 스킬 시계로는 쓰지 않는다
  { const S = G.Skill.SK.fs_twf, w0 = S.when; S.when = function (c, x) { return !x.rt.bt && w0.apply(this, arguments); }; }
  // 결정타 (2단계): 몬스터의 맞으면 상태(G.Dnd.onHit)와 집중 판정(G.Res.concHit)은 옛 맞는 쪽 함수(hurtMember) 안에서 불린다 — 쪼갠 휘두름 가운데 결정타에만 지나가게 감싼다.
  //   집중 난이도는 받은 피해로 정해지므로 결정타의 피해 × S(= SRD 한 방 크기)로 잰다. 안 그러면 DC 10 내성을 S배 자주 굴린다
  { const on0 = DN.onHit; DN.onHit = function () { if (B.part !== 1) return on0.apply(this, arguments); }; }
  { const c0 = G.Res.concHit; G.Res.concHit = function (rt, p, dmg) { if (B.part !== 1) return c0.call(this, rt, p, B.part ? dmg * TUNE.S : dmg); }; }
  // 맞은 쪽이 돌려주는 것도 「공격 한 번」에 한 번이다 — 결정타가 아닌 휘두름에는 지운다: 때린 몬스터에게 돌아가는 피해(화염 방패 · 티플링 혈통 · 폭풍 거인) · 근접으로 때린 영웅이 받는 부식(검은 푸딩 — G.Foe.thorn)
  //   반응으로 되받아치는 것(지옥의 질책 · 보복 — F.react)은 쪼개지 않은 공격을 돌려주므로 기회 공격과 쿨타임(u.oa)을 나눠 쓴다: 유닛마다 ROUND에 한 번 (SRD: 반응은 라운드에 하나)
  { const h0 = F.hurt; F.hurt = function (f, rt, m) { if (B.part !== 1 || m !== hitter) return h0.apply(this, arguments); }; }
  { const t0 = FO.thorn; FO.thorn = function () { if (B.part !== 1) return t0.apply(this, arguments); }; }
  // 자유 좌표 (4단계): 옛 세우기(G.Tactics.snap — 모두를 칸 위로)는 전투 중이면 겹침 풀기(settle)로 미룬다 · 밀치기 · 끌어당기기(G.Foe.shove)는 칸이 아니라 실수 방향으로 한 칸씩, 벽이나 몸 앞에서 멈춘다
  { const s0 = TA.snap; TA.snap = function (rt) { if (!rt?.bt) return s0.apply(this, arguments); loose = true; }; }
  { const s0 = FO.shove; FO.shove = function (rt, p, from, n) {
    if (!rt.bt) return s0.apply(this, arguments);
    if (p.merc && G.Trinket.has(p.merc, 'stand')) n = n > 0 ? Math.max(0, n - 2) : Math.min(0, n + 2); // 드워프 판금: 끌려가는 거리 −10피트 (옛 함수와 같이)
    const dx = p.x - from.x, dy = p.y - from.y, k = Math.sign(n) / (Math.hypot(dx, dy) || 1), L = bodies(rt);
    for (let i = 0; i < Math.abs(n); i++) { const x = p.x + dx * k, y = p.y + dy * k; if (!fits(rt, p, x, y) || !GR.walkable(rt.map, p.x, p.y, x, y) || bump(rt, p, x, y, L, true)) return; p.x = x; p.y = y; }
  }; }
  // 직접 조종의 범위 스킬 (5단계): 명령으로 쓰는 동안(aimAt)은 옛 겨누기가 그 지점을 고른다 (사거리 판정은 명령이 미리 했다)
  { const A = G.Skill.H.AREA, a0 = A.aim; A.aim = function () { return aimAt || a0.apply(this, arguments); }; }
  { const r0 = F.react; F.react = function (f, rt, p) { const u = rt.bt?.u[p.bid]; if (!u) return r0.apply(this, arguments); if (B.part === 1 || u.oa > EPS) return; const was = p.reacted; r0.apply(this, arguments); if (!was && p.reacted) u.oa = TUNE.ROUND; }; }
  // 쓸 수 있는 스킬 목록 (G.Guild.active — 옛 엔진 · 다중 직업 · 빌드 칸 걸러내기를 겹겹이 지나 비싸다): 스킬 AI가 시도마다 수십 번 부른다. 전투 중에는 레벨 · 칸 · 장비가 바뀌지 않으니 영웅마다 한 번만 센다 (고른 칸 picks도 같이 · 다중 직업의 직업별 보기 MC.view는 그때마다 새 몸이라 세지 않는다)
  // 능력치(G.Dnd.ab)도 같이: 거인 힘의 물약(m.strSet — 시간이 지나면 풀린다)을 마신 사람만 그때마다 센다
  { const ab0 = DN.ab; DN.ab = function (m) { const b = m?.__base || m; if (!ACT || !b || b.strSet) return ab0.call(this, m); let v = ACT.ab.get(b); if (!v) ACT.ab.set(b, (v = ab0.call(this, m))); return v; }; }
  for (const k of ['active', 'picks']) { const a0 = G.Guild[k]; G.Guild[k] = function (m) { if (!ACT || !m || m.__base) return a0.call(this, m); const M = ACT[k]; let l = M.get(m); if (!l) M.set(m, (l = a0.call(this, m))); return l; }; }
  return B;
})();
