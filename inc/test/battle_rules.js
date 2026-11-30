'use strict';
// 실시간 전투 루프 (js/game/battle.js): node test/battle_rules.js — 화면 없이 전투 하나가 끝까지 도나 · 같은 씨앗이면 같은가 · 휘두름 주기(공격 횟수 × 공격 속도) · 걷는 빠르기 · 한 칸에 한 몸 · 쿨타임 시계 · 사건 · 쓰러짐
//   SRD 차례 기반 장치의 번역 (2단계): 기회 공격 · 6초 창(암습) · 맥박(지속 피해 · 재생) · 전설 행동 · 선제 · 기습 · 소환수 · 몬스터 특수 행동 · 거리 유지 · 스킬 피해의 마법 무기
//   2026-11-30: 무기별 공격 속도 · 계열 스킬 표기(든 무기의 피해 범위 = 실제 피해 식) · 계열 패시브 열 개 (칸에 들면 발동)
//   죽음 (3단계 → 2026-11-30 죽음의 문턱): 문턱 · 데스블로 · 문턱 회복 약화 · 몸은 파티에 남는다 · 전멸 · 전투 뒤처리 / 칸에 든 SRD 패시브 · 쌍수의 보조 손
//   3단계 뒤 절반: 한 전투의 적은 한 번에 (무리 보충 없음) · 체력 배율 K(영웅 · 몬스터 · 우두머리 · 치유 · 임시 체력) · 쌍수는 경량 배율 없이
//   이 시험은 체력 배율을 켜고 돈다 (G.Dive.TUNE.RT — _battle.js boot)
const { boot, world, spawn, run, room } = require('./_battle.js');
let ok = 0, bad = 0; const t = (name, v, extra = '') => { if (v) ok++; else { bad++; console.log('  실패:', name, extra); } };
const HUMAN0 = { sp: 'human' };
const GOB3 = [['고블린 전사', 14, 5], ['고블린 전사', 14, 7], ['고블린 전사', 14, 9]];
const near = (a, b, e) => Math.abs(a - b) <= e + 1e-9;
// 몸끼리 겹쳤나 (4단계 자유 좌표 — 서 있는 영웅 · 몬스터 · 소환수의 가운데 거리가 반지름 합보다 가깝다. 삼켜진 몸 · 에테르로 빠진 몸은 빼고)
const RAD = boot(1).G.Battle.RAD, mid = e => { const c = ((e.cells || 1) - 1) % 2 / 2; return [e.x + c, e.y + c]; };
const live = r => r.party.filter(p => !p.dead).concat(r.mons.filter(o => o.hp > 0), (r.sums || []).filter(s => s.hp > 0)).filter(e => !e.swallowBy && !e.ethereal);
const overlap = r => { const L = live(r); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [ax, ay] = mid(L[i]), [bx, by] = mid(L[j]); if (Math.hypot(ax - bx, ay - by) < RAD * ((L[i].cells || 1) + (L[j].cells || 1)) - 1e-6) return true; } return false; };
// 칸 사이(실수 좌표)에 선 몸이 있나 · 모두 칸 위에 한 몸씩인가 (전투 끝)
const between = r => live(r).some(e => e.x !== Math.round(e.x) || e.y !== Math.round(e.y));
const onCells = r => { const s = new Set(); for (const e of r.party.filter(p => !p.dead).concat((r.sums || []).filter(q => q.hp > 0))) { const k = e.x + ',' + e.y; if (s.has(k) || e.x !== Math.round(e.x) || e.y !== Math.round(e.y)) return false; s.add(k); } return true; };

// 고블린 전사 셋 대 5레벨 파이터 · 클레릭
const fight = seed => { const B = boot(seed), { f, r } = world(B); spawn(B, r, GOB3); const c0 = B.G.Res.clock; let lap = false, mid = false; const o = run(B, f, r, { each: r => { lap = lap || overlap(r); mid = mid || (!!r.bt && between(r)); } }); return { B, f, r, o, lap, mid, clock: B.G.Res.clock - c0, hp: r.party.map(p => p.hp).join() + '|' + r.mons.map(m => m.hp).join() }; };
{ const a = fight(7), b = fight(7), c = fight(8), ks = new Set(a.o.ev.map(e => e.k));
  t('고블린 전사 셋 대 5레벨 파이터 · 클레릭: 이기고 끝난다', a.o.win && !a.o.timeout && a.r.mons.every(m => m.hp <= 0), [a.o.win, a.o.t, a.o.timeout]);
  t('끝난 뒤 rt.turn · rt.bt는 null', a.r.turn === null && a.r.bt === null);
  t('같은 씨앗이면 걸린 시간 · 남은 체력이 글자 그대로 같다', String(a.o.t) === String(b.o.t) && a.hp === b.hp && a.o.ev.length === b.o.ev.length, [a.o.t, b.o.t, a.hp, b.hp]);
  t('씨앗이 다르면 다른 전투', String(a.o.t) !== String(c.o.t) || a.hp !== c.hp, [a.o.t, c.o.t]);
  t('매 틱 몸이 겹치지 않는다 · 전투 중에는 칸 사이(실수 좌표)에 선다', !a.lap && !c.lap && a.mid && c.mid);
  t('전투가 끝나면 모두 칸 위로 돌아온다 (한 칸에 한 몸)', onCells(a.r) && onCells(c.r), a.r.party.map(p => [p.x, p.y]).join(' '));
  t('쿨타임 시계(G.Res.clock)가 t / 6만큼 늘었다', near(a.clock, a.o.t / 6, 1e-6), [a.clock, a.o.t / 6]);
  t('사건: fight · move · halt · swing · hit · cast · fightEnd', ['fight', 'move', 'halt', 'swing', 'hit', 'cast', 'fightEnd'].every(k => ks.has(k)), [...ks].join());
  t('사건에는 숫자 · id만 (몸 객체가 실리지 않는다)', a.o.ev.every(e => Object.values(e).every(v => v === null || typeof v !== 'object')));
  { const sw = a.o.ev.filter(e => e.k === 'swing').length, hit = a.o.ev.filter(e => e.k === 'hit').length; t('모은 휘두름은 판정되거나 취소된다 (hit ≤ swing)', hit > 0 && hit <= sw, [sw, hit]); } }

// 다섯 대 여섯: 붐비는 방에서도 겹치지 않는다
{ const B = boot(3), { f, r } = world(B, [['dragoon', 5], ['barbarian', 5], ['rogue', 5], ['cleric', 5], ['mage', 5]]); spawn(B, r, [0, 1, 2, 3, 4, 5].map(i => [i % 2 ? '홉고블린' : '고블린 전사', 13 + (i % 2) * 2, 3 + i * 1.6 | 0])); let lap = false;
  const o = run(B, f, r, { each: r => { lap = lap || overlap(r); } });
  t('다섯 대 여섯: 끝나고 · 겹치지 않는다', !o.timeout && !lap, [o.win, o.t, o.timeout, lap]); }

// 옛 규칙이 몸을 옮겨도(몽크의 바람의 발걸음 sr_wind — 적 곁 0.8칸으로 붙는다) 그 틱 안에 겹침이 풀린다
{ const B = boot(1), { f, r } = world(B, [['monk', 5, null, 'monk'], ['cleric', 5]]); spawn(B, r, GOB3.concat([['홉고블린', 16, 6], ['홉고블린', 16, 8]])); let lap = false;
  const o = run(B, f, r, { each: r => { lap = lap || overlap(r); } });
  t('몸을 옮기는 기술을 써도 겹치지 않는다', o.ev.some(e => e.k === 'cast' && e.sk === 'sr_wind') && !lap && !o.timeout, [lap, o.ev.filter(e => e.k === 'cast').map(e => e.sk).join()]); }

// 휘두름 주기: 체력 1만짜리 (잠든) 허수아비 곁에서 30초 (스킬 없이). 5레벨 파이터 = 추가 공격 2 → 주기 6 / (3 × 2 × 공격 속도) — 롱소드(공격 속도 1)면 1초. w = 든 무기
const dummy = (buff, at = 7, w = 'longsword') => { const B = boot(11), G = B.G, { f, r } = world(B, [['dragoon', 5, { sp: 'human' }]]), [m] = spawn(B, r, [['고블린 전사', at, 7]]), p = r.party[0]; Object.assign(G.SRD.eq(p.merc), { w, shield: false, w2: null }); m.hp = m.max = 10000; m.stop = 1e9; G.Guild.active = () => []; if (buff) G.Dnd.buff(p, 'test', 1e9, buff); return { B, G, f, r, m, p }; };
{ const { B, G, f, r, p } = dummy(null), o = run(B, f, r, { maxT: 30 }), n = o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length;
  t('5레벨 파이터: 30초에 휘두름 30 ± 1번', Math.abs(n - 30) <= 1 && near(G.Battle.period(p, r.mons[0]), 1, 1e-9), n);
  t('휘두름마다 판정 하나 (모으기 0.3초 뒤)', o.ev.filter(e => e.k === 'hit' && e.id === p.bid).length >= n - 1); }
{ const { B, G, f, r, p } = dummy({ aspd: 0.5 }), o = run(B, f, r, { maxT: 30 }), n = o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length;
  t('공격 속도 +0.5: 30초에 45 ± 1번', Math.abs(n - 45) <= 1 && near(G.Battle.aspd(p), 1.5, 1e-9), n); }
{ const { G, r, p } = dummy({ aspd: 9 }); t('주기의 바닥 0.4초', near(G.Battle.period(p, r.mons[0]), G.Battle.TUNE.ATK_MIN, 1e-9), G.Battle.period(p, r.mons[0])); }

// 무기별 공격 속도 (2026-11-30): SRD 무기 속성에서 유도 — 경량 W_LIGHT · 중량이나 양손 W_HEAVY · 그 밖 1, 장전은 따로 곱한다 (W_LOAD). 든 무기의 속도 × (1 + 버프). 맨손 · 소마법이 기본 공격인 직업 · 몬스터는 1
{ const { G, r, p } = dummy(null), T = G.Battle.TUNE, w = G.Battle.wSpd, hold = k => { G.SRD.eq(p.merc).w = k; return G.Battle.aspd(p); };
  t('무기 속도는 속성에서: 경량 · 보통 · 중량/양손 · 장전은 곱', [w('dagger'), w('shortsword'), w('scimitar')].every(v => v === T.W_LIGHT) && [w('longsword'), w('rapier'), w('mace'), w('unarmed')].every(v => v === 1) && [w('greatsword'), w('greataxe'), w('longbow'), w('shortbow'), w('greatclub')].every(v => v === T.W_HEAVY) && near(w('heavy-crossbow'), T.W_HEAVY * T.W_LOAD, 1e-9) && near(w('light-crossbow'), T.W_HEAVY * T.W_LOAD, 1e-9) && near(w('hand-crossbow'), T.W_LIGHT * T.W_LOAD, 1e-9) && T.W_LIGHT > 1 && T.W_HEAVY < 1 && T.W_LOAD < 1, [w('dagger'), w('longsword'), w('greatsword'), w('heavy-crossbow'), w('hand-crossbow')]);
  const a = [hold('shortsword'), hold('longsword'), hold('greatsword')]; G.Dnd.buff(p, 'haste', 1e9, { aspd: 0.5 });
  t('든 무기의 속도 × (1 + 버프) · 주기 = 6 ÷ (3 × 공격 횟수 × 공격 속도)', a[0] === T.W_LIGHT && a[1] === 1 && a[2] === T.W_HEAVY && near(hold('greatsword'), T.W_HEAVY * 1.5, 1e-9) && near(G.Battle.period(p, r.mons[0]), 6 / (3 * 2 * T.W_HEAVY * 1.5), 1e-9), a); }
{ const B = boot(2), G = B.G, { r } = world(B, [['monk', 5], ['mage', 5], ['warlock', 5]]), [m] = spawn(B, r, [['오우거', 12, 7]]); for (const p of r.party.slice(1)) G.SRD.eq(p.merc).w = 'dagger';
  t('맨손 몽크 · 소마법이 기본 공격인 주문 직업(단검을 들어도) · 몬스터의 공격 속도는 1', r.party.every(p => G.Battle.aspd(p) === 1) && G.Battle.aspd(m) === 1 && G.Battle.aspd({ merc: r.party[0].merc }) === 1, r.party.map(p => G.Battle.aspd(p))); }
{ const n = w => { const { B, f, r, p } = dummy(null, 7, w); return run(B, f, r, { maxT: 30 }).ev.filter(e => e.k === 'swing' && e.id === p.bid).length; }, T = boot(1).G.Battle.TUNE, a = n('shortsword'), b = n('greatsword');
  t('30초 휘두름: 쇼트소드 30 × W_LIGHT · 그레이트소드 30 × W_HEAVY (± 1)', Math.abs(a - 30 * T.W_LIGHT) <= 1 && Math.abs(b - 30 * T.W_HEAVY) <= 1 && a > b, [a, b]); }

// 걷는 빠르기 (4단계 자유 좌표): 이동력 6칸 = 초당 2칸, 틱마다 그만큼 — 칸 사이(실수)를 지난다. 7칸 떨어진 (잠든) 허수아비에 사거리 1.5칸이 되는 순간 선다: (7 − 1.5) ÷ 2 = 2.75초 ± 1틱에 휘두른다 — 그 뒤 몸을 붙인다 (그림)
//   사거리 판정은 실수 거리 — 선 자리는 허수아비에서 1.5칸 안이고 한 틱 걸음(0.1칸)보다 더 들어가지 않는다
{ const { B, G, f, r, m, p } = dummy(null, 13), dt = G.Battle.TUNE.TICK, xs = []; let at = null, lap = false, d = null, dEnd = null;
  const o = run(B, f, r, { maxT: 6, each: (r, got) => { lap = lap || overlap(r); if (r.bt) dEnd = Math.hypot(p.x - m.x, p.y - m.y); if (at == null) xs.push(p.x); if (at == null && got.some(e => e.k === 'swing' && e.id === p.bid)) { at = r.bt.t - dt; d = Math.hypot(p.x - m.x, p.y - m.y); } } }), mv = o.ev.filter(e => e.k === 'move' && e.id === p.bid), hl = o.ev.filter(e => e.k === 'halt' && e.id === p.bid);
  t('이동력 6 · 초당 2칸 · 틱마다 0.1칸씩 칸 사이를 지난다 · move 사건의 빠르기', G.Battle.moveOf(p) === 6 && mv.length >= 5 && mv.every(e => near(e.v, 2, 1e-9)) && xs.some(x => Math.abs(x - Math.round(x)) > 0.2) && xs.every((x, i) => !i || near(x - xs[i - 1], 0.1, 1e-6) || x === xs[i - 1]), [G.Battle.moveOf(p), mv.length, xs.slice(0, 6).join()]);
  t('7칸 밖에서 2.75초 ± 1틱에 사거리 1.5칸 안(1.4칸 밖)에 서서 휘두른다 · halt 사건', at != null && near(at, 2.75, dt) && d <= 1.5 + 1e-9 && d > 1.4 - 1e-9 && hl.length >= 1 && near(hl[0].dur, at, 2 * dt) && !lap, [at, d, hl.length && hl[0].dur]);
  t('그 뒤 공격 시계를 기다리는 동안 몸을 붙인다: 몸 사이 틈 0.2칸 안 (사거리 판정은 그대로)', dEnd != null && dEnd - 2 * G.Battle.RAD <= 0.2 && !lap, [dEnd]); }

// ── 4단계: 자유 좌표 · 몸끼리 막기 ──
// 방에 벽을 세운다: walls = [[x, y], …] (칸 길 찾기의 거리 지도 캐시도 비운다)
const wall = (r, walls) => { for (const [x, y] of walls) r.map.c[y * r.map.w + x] = '#'; r.map.ver++; r.map.dist = {}; };
const col = (x, open) => Array.from({ length: 10 }, (_, i) => [x, 2 + i]).filter(([, y]) => !open.includes(y));
// 한 칸 너비의 틈 (x = 10, y = 7): 근접 넷이 줄지어 빠져나가 건너편의 (잠든) 적에게 모두 닿는다 · 깨어 있는 적과 틈에서 맞붙어도 끝난다 — 어느 틱에도 겹치지 않는다
for (const awake of [false, true]) {
  const B = boot(4), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN0], ['barbarian', 5, HUMAN0], ['rogue', 5, HUMAN0], ['paladin', 5, HUMAN0]]); wall(r, col(10, [7]));
  const ms = spawn(B, r, awake ? [['고블린 전사', 14, 5], ['홉고블린', 14, 7], ['고블린 전사', 14, 9]] : [['고블린 전사', 14, 6], ['고블린 전사', 14, 8]]); if (!awake) for (const m of ms) { m.hp = m.max = 300; m.stop = 1e9; }
  let lap = false; const o = run(B, f, r, { maxT: 120, each: r => { lap = lap || overlap(r); } }), sw = new Set(o.ev.filter(e => e.k === 'swing').map(e => e.id));
  t(`한 칸 틈 (${awake ? '깨어 있는 적과 맞붙는다' : '잠든 적'}): 시간 안에 끝난다 · 겹치지 않는다${awake ? '' : ' · 넷이 모두 건너가 휘두른다'}`, !o.timeout && o.win && !lap && (awake || r.party.every(p => sw.has(p.bid) && p.x > 10)), [o.t, o.timeout, lap, r.party.map(p => sw.has(p.bid) + '@' + p.x + ',' + p.y).join(' ')]); }
// 전열이 길을 막는다: 두 칸 너비의 길(y = 6 · 7)을 근접 둘이 막고 서면 후열(위저드)을 노리는 근접 적이 후열에 닿지 못하고 막아선 전열을 친다 (셋 다 제자리에 묶어 둔다)
{ const B = boot(6), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN0], ['dragoon', 5, HUMAN0], ['mage', 5, HUMAN0]]), [a, b, c] = r.party; wall(r, [9, 10, 11].flatMap(x => col(x, [6, 7])));
  a.x = 10; a.y = 6; b.x = 10; b.y = 7; c.x = 5; c.y = 7; for (const p of r.party) p.hp = p.max = 1e6; const ms = spawn(B, r, [['고블린 전사', 15, 5], ['고블린 전사', 15, 7], ['고블린 전사', 15, 9]]); for (const m of ms) m.hp = m.max = 1e6;
  const h0 = G.Dnd.held; G.Dnd.held = e => r.party.includes(e) || h0(e); G.Foe.target = () => c;
  const mel = ms.filter(m => G.Foe.reach(m) <= 1.5); let lap = false, gap = 99; // 근접 적만 본다 (고블린 전사 가운데 투척병은 멀리서 던진다)
  const o = run(B, f, r, { maxT: 20, each: r => { lap = lap || overlap(r); for (const m of mel) gap = Math.min(gap, Math.hypot(m.x - c.x, m.y - c.y)); } }), hit = o.ev.filter(e => e.k === 'hit' && mel.some(m => m.bid === e.id));
  t('전열이 길을 막으면 근접 적이 후열에 닿지 못하고 · 막아선 전열을 친다 · 겹치지 않는다', mel.length >= 2 && gap > 3 && hit.length >= 5 && hit.every(e => e.tg === a.bid || e.tg === b.bid) && !lap, [mel.length, gap, hit.length, lap]); }

// 한 전투의 적은 한 번에 (2026-11-30): 무리 보충이 없다 — 선 적이 다 쓰러지면 끝난다. 보충 고리(옛 G.Battle.refill)를 걸어 두어도 부르지 않고 wave 사건도 없다
{ const B = boot(5), G = B.G, { f, r } = world(B); spawn(B, r, GOB3); let asked = 0; G.Battle.refill = () => { asked++; spawn(B, r, GOB3); return true; };
  const o = run(B, f, r); delete G.Battle.refill;
  t('한 전투에 무리 보충이 없다: 선 적 셋이 쓰러지면 승리 · 보충 고리를 안 부른다 · wave 사건 없음', o.win && !asked && !o.ev.some(e => e.k === 'wave') && r.mons.length <= 3 && r.mons.every(m => m.hp <= 0), [o.win, asked, r.mons.length]); }

// ── 2단계: SRD 차례 기반 장치의 번역 ──
// 한 사람 대 체력 큰 상대 (스킬 없이 · 피해 주사위는 평균으로 고정 — 크기를 숫자 그대로 본다). mons = [[이름, x, y, 덮어쓸 것], …]
const duel = (seed, hero, mons, o = {}) => { const B = boot(seed), G = B.G, { f, r } = world(B, [hero]), ms = spawn(B, r, mons), p = r.party[0]; ms.forEach((m, i) => Object.assign(m, { hp: 1e6, max: 1e6 }, mons[i][3])); if (o.tough) p.hp = p.max = 1e6; G.Guild.active = () => []; G.Dnd.rollK = () => 1; return { B, G, f, r, p, ms, m: ms[0], S: G.Battle.TUNE.S, R: G.Battle.TUNE.ROUND }; };
const tAt = r => Math.round((r.bt.t - 0.05) * 100) / 100; // 그 틱이 시작된 시각

// 기회 공격: 곁에 붙어 있던 원거리 적 둘이 같은 틱에 물러난다 — 파이터는 하나만 치고, 그 뒤로도 ROUND에 한 번. 크기는 쪼개지 않은 SRD 공격 하나 (평균 그대로)
{ const { B, G, f, r, p, R } = duel(21, ['dragoon', 5, { sp: 'human' }], [['산적', 7, 6, { role: 'artillery' }], ['산적', 7, 8, { role: 'artillery' }]], { tough: true }), size = [], at = [];
  const h0 = G.Fantasy.hurt; G.Fantasy.hurt = function (f, rt, m, d, src) { const q = G.Turn.rec && G.Turn.rec[G.Turn.rec.length - 1]; if (G.Turn.oa && q && q.hit) size.push(d); return h0.apply(this, arguments); }; // 맞힌 것만 (빗나가도 들어가는 「스침」은 뺀다)
  let left0 = 0; run(B, f, r, { maxT: 40, each: (r, got) => { for (const e of got) { if (e.k === 'hit' && e.oa && e.id === p.bid) at.push(tAt(r)); if (e.k === 'move' && e.id !== p.bid && tAt(r) < 0.1) left0++; } } });
  t('기회 공격: 둘이 함께 곁을 떠나도 한 번 · 같은 유닛에게서 6초 안에 두 번 안 나온다', left0 === 2 && at.length >= 3 && at[0] < 0.1 && at.every((v, i) => !i || v - at[i - 1] >= R - 1e-6), at.join());
  t('기회 공격의 크기는 쪼개지 않은 한 방', size.length >= 2 && size.every(d => near(d, G.Fantasy.allyAtk(f, p), 1e-9)), size.join()); }

// 암습: 6초 창에 한 번 · SRD 크기 (5레벨 로그 3d6, 마비된 상대라 치명타 6d6 — 주사위를 최대로 고정하면 36). 다른 휘두름은 무기 평균의 1/S
{ const { B, G, f, r, p, R, S } = duel(5, ['rogue', 5, { sp: 'human' }], [['오우거', 7, 7, { stop: 1e9 }]]), win = {}; G.Dnd.dice = (n, d) => n * d;
  const s0 = G.Dnd.sneak; G.Dnd.sneak = function () { const n = s0.apply(this, arguments); if (n) { const k = Math.floor(r.bt.t / R + 1e-6); win[k] = (win[k] || 0) + 1; } return n; };
  const o = run(B, f, r, { maxT: 30 }), hit = o.ev.filter(e => e.k === 'hit' && e.id === p.bid && e.hit), small = G.Fantasy.allyAtk(f, p) / S, big = hit.filter(e => e.dmg >= 36);
  t('암습: 6초 창마다 한 번 (30초에 다섯 번)', Object.keys(win).length === 5 && Object.values(win).every(n => n === 1), JSON.stringify(win));
  t('암습의 크기는 쪼개지 않은 SRD 주사위 · 나머지 휘두름은 1/S', big.length === 5 && big.every(e => e.dmg >= 36 + Math.floor(small)) && hit.filter(e => e.dmg < 36).every(e => e.dmg <= Math.ceil(small)), hit.map(e => e.dmg).join()); }

// 지속 피해: 그 몸의 맥박마다 한 번 — 5라운드(30초)짜리는 다섯 번 = floor(t / 6)
{ const { B, G, f, r, m } = duel(11, ['dragoon', 5, { sp: 'human' }], [['오우거', 13, 7, { stop: 1e9 }]]), at = []; G.Fantasy.dot(m, 'burn', { dice: [0, 0, 3] }, 5 * G.Res_ROUND);
  const h0 = G.Fantasy.hurt; G.Fantasy.hurt = function (f, rt, o, d, src) { if (o === m && src === 'dot') at.push(tAt(rt)); return h0.apply(this, arguments); };
  run(B, f, r, { maxT: 40 });
  t('지속 피해: 30초짜리가 floor(30 / 6) = 5번 · 6초 간격', at.length === 5 && at.every((v, i) => !i || near(v - at[i - 1], 6, 0.051)), at.join()); }

// 전설 행동: ROUND / legN마다 하나 — 어느 6초에도 legN을 안 넘는다
{ const { B, G, f, r, m, R } = duel(4, ['dragoon', 12], [['흰 성룡', 9, 7]], { tough: true }), at = [];
  let last = 0; run(B, f, r, { maxT: 24, each: r => { const v = m._use ? m._use.leg : 0; if (v > last) at.push(r.bt.t); last = v; } });
  const N = m.stat.legN; t('전설 행동: 나오고 · 어느 6초 창에도 legN번을 안 넘는다', N === 3 && at.length >= 2 * N && at.every(a => at.filter(b => b >= a && b < a + R - 1e-6).length <= N), at.length); }

// 트롤: 눕혀도 불이 닿지 않았으면 제 맥박에 다시 서고(모르는 동안은 횃불을 안 댄다), 횃불을 대야 죽는다
{ const B = boot(1), G = B.G, { f, r } = world(B, [['dragoon', 9], ['barbarian', 9], ['rogue', 9]]), [m] = spawn(B, r, [['트롤', 12, 7]]); let torch = 0, stood = 0, bare = 0, was = false; G.Lore.meet = () => {}; G.Lore.study = (f, rt, o) => { if (stood) G.Lore.learn(f, rt, o, 'study'); }; // 알아보는 굴림을 고정: 처음에는 모르고, 한 번 다시 서는 것을 본 뒤에 안다 (굴림이 씨앗 · 파티 구성에 달려 있었다)
  const t0 = G.Foe.torch; G.Foe.torch = function () { torch++; return t0.apply(this, arguments); };
  const o = run(B, f, r, { each: () => { if (was && !m.down && m.hp > 0) { stood++; if (!torch) bare++; } was = !!m.down; } });
  t('눕힌 트롤이 불 없이 다시 서고 · 불로는 죽는다', !r.party.some(p => G.Foe.burns(p)) && bare >= 1 && torch >= 1 && o.win && !r.mons.includes(m), [stood, bare, torch, o.win, o.t]); }

// 스킬 피해의 마법 무기: +3 무기가 계열 스킬(가르기 ×1.8 · 3타 몫)과 무기 숙련 스킬(약화의 일격)의 맞힌 피해 평균을 올린다 (명중 +3과 따로 — 맞은 것만 센다)
{ const { B, G, f, r, p, m } = duel(8, ['dragoon', 13, { sp: 'human' }, 'fighter'], [['오우거', 7, 7]]), got = []; delete G.Dnd.rollK; // 주사위는 굴린다
  const h0 = G.Fantasy.hurt; G.Fantasy.hurt = function (f, rt, o, d) { got.push(d); return h0.apply(this, arguments); };
  const x = () => ({ f, rt: r, c: p, seen: [m] }), avg = k => { got.length = 0; for (let i = 0; i < 300; i++) G.Skill.SK[k].run(p, x()); return got.reduce((a, b) => a + b, 0) / got.length; };
  const a0 = [avg('ln_carve'), avg('sr_sap')]; G.Trinket.all(f).push({ id: 900, k: 'it_weapon_3', lv: 1, on: p.merc.uid }); const a1 = [avg('ln_carve'), avg('sr_sap')], n = G.Dnd.attacks(p);
  t('마법 무기 +3: 가르기 +3 × 공격 횟수 × 1.8 · 약화의 일격 +3 (맞힌 피해 평균)', near(a1[0] - a0[0], 3 * n * 1.8, 2.5) && near(a1[1] - a0[1], 3, 0.8), [a0, a1].join(' | ')); }

// 기습: 당한 쪽의 첫 휘두름이 ROUND / 2 늦다 (같은 씨앗 = 같은 선제권 굴림)
{ const first = who => { const { B, f, r, p, m } = duel(11, ['dragoon', 5, { sp: 'human' }], [['오우거', 7, 7]], { tough: true }), at = {}; r.nextFirst = who; run(B, f, r, { maxT: 8, each: (r, got) => { for (const e of got) if (e.k === 'swing' && at[e.id] == null) at[e.id] = tAt(r); } }); return [at[p.bid], at[m.bid]]; };
  const a = first(null), b = first('party'), c = first('foes');
  t('기습당한 쪽의 첫 휘두름이 3초 늦다 (다른 쪽은 그대로)', near(b[1] - a[1], 3, 1e-6) && b[0] === a[0] && near(c[0] - a[0], 3, 1e-6) && c[1] === a[1], [a, b, c].join(' | ')); }

// 소환수: 걸어가 휘두르고(쪼개지 않은 공격 하나) 표적도 된다 · 누구와도 한 칸에 겹치지 않는다
{ const B = boot(6), G = B.G, { f, r } = world(B, [['archer', 5], ['dragoon', 5]]), ms = spawn(B, r, [['오우거', 12, 7], ['오우거', 12, 5]]); for (const m of ms) m.hp = m.max = 400; let w = null, lap = false;
  const o = run(B, f, r, { maxT: 60, each: r => { if (!w) w = G.Lines.wolf(f, r, r.party[0], 100); else lap = lap || overlap(r); } }); // 늑대는 부른 틱에 겹쳐 서도 된다 — 다음 틱의 겹침 풀기부터 본다
  const mine = o.ev.filter(e => e.id === w.bid), n = k => mine.filter(e => e.k === k).length;
  t('소환수가 걸어가 휘두른다 · 겹치지 않는다', n('move') > 0 && n('swing') > 0 && n('hit') > 0 && n('hit') <= n('swing') && !lap && !o.timeout, [n('move'), n('swing'), n('hit'), lap]); }

// 몬스터 특수 행동: 숨결을 쓴 맥박 뒤에는 평타가 ACT_GAP만큼 쉰다 (주기는 1초)
{ const { B, G, f, r, p, m } = duel(9, ['dragoon', 5, { sp: 'human' }], [['붉은 새끼 용', 7, 7]], { tough: true }), sw = []; let at = null;
  run(B, f, r, { maxT: 12, each: (r, got) => { if (at == null && m._use && m._use.rech['Fire Breath'] === false) at = tAt(r); for (const e of got) if (e.k === 'swing' && e.id === m.bid) sw.push(tAt(r)); } });
  const next = sw.find(v => v > at), prev = sw.filter(v => v <= at).pop();
  t('특수 행동을 쓴 몬스터의 다음 평타가 늦어진다', at != null && near(G.Battle.period(m, p), 1, 1e-9) && next - at >= G.Battle.TUNE.ACT_GAP - 1e-6 && next - prev > 3, [at, prev, next]); }

// 거리 유지: 붙는 근접 적을 피해 자리를 옮기되(ROUND에 한 번, 길을 정해 끝까지) 같은 두 칸 사이를 오가지 않고, 그사이에도 쏜다
{ const { B, G, f, r, p } = duel(3, ['archer', 5, { sp: 'human' }], [['오우거', 8, 7]], { tough: true });
  const o = run(B, f, r, { maxT: 30 }), c = o.ev.filter(e => e.k === 'move' && e.id === p.bid).map(e => e.tx + ',' + e.ty), sw = o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length;
  t('원거리 영웅이 30초 동안 같은 두 칸 사이를 오가지 않는다 · 쏠 시간이 남는다', G.Tactics.of(p).pos === 'kite' && c.length >= 4 && !c.some((v, i) => i >= 2 && v === c[i - 2]) && sw >= 20, [c.length, sw, c.join(' ')]); }

// ── 죽음의 문턱 (2026-11-30 — 다키스트 던전 1의 Death's Door: 쓰러짐 · 사망 내성 · 일으키기를 걷어냈다) ──
// 영웅들 대 체력 큰 오우거 둘 (방 번호 4에서). 2초에 who번 영웅들에게 9999 (출처 없는 피해 — 명중 굴림 없이 · 쪼개지 않은 한 방). o.again = 그 초에 같은 영웅들을 한 번 더 · o.safe = 데스블로에 안 죽게 (상한 1 · 저항 +1) · o.res = 데스블로 저항 · pre(G, 세계) = 전투 전에 할 일
//   돌려주는 것: 사건마다 그 틱의 시각 [초, 사건] · at(종류, id) = 그 사건들의 시각 · old = 걷어낸 옛 길(사망 내성 · 숨 붙이기 · 쓰러짐)이 불린 횟수 · rest = 전투 뒤처리(G.Res.afterFight)가 불린 횟수
const HUMAN = { sp: 'human' }; // 오크는 처음 체력 0에서 한 번 체력 1로 버틴다
const fell = (seed, party, who, o = {}) => { const B = boot(seed), G = B.G, w = world(B, party), { f, r, st } = w, ms = spawn(B, r, [['오우거', 13, 6], ['오우거', 13, 8]]), ev = [], Q = { rest: 0, old: 0 }, DR = G.Battle.TUNE.DOOR; for (const m of ms) m.hp = m.max = o.hp || 250; st.at = 4;
  if (o.safe) { DR.cap = 1; for (const i of who) r.party[i].merc.doorRes = 1; } if (o.res != null) DR.res = o.res; if (o.pre) o.pre(G, w);
  for (const k of ['deathSave', 'aid', 'onDown', 'wake']) { const f0 = G.Story[k]; G.Story[k] = function () { Q.old++; return f0.apply(this, arguments); }; }
  const a0 = G.Res.afterFight; G.Res.afterFight = function () { Q.rest++; return a0.apply(this, arguments); };
  let hit = false, hit2 = false; const res = run(B, f, r, { maxT: o.maxT || 180, each: (r, got) => { const now = r.bt ? tAt(r) : -1; for (const e of got) ev.push([now, e]); if (!hit && r.bt && r.bt.t >= 2) { hit = true; for (const i of who) G.Fantasy.hurtMember(f, r, r.party[i], 9999, null); } if (o.again && !hit2 && r.bt && r.bt.t >= o.again) { hit2 = true; for (const i of who) G.Fantasy.hurtMember(f, r, r.party[i], 9999, null); } if (o.each) o.each(r, got, G); } });
  return { B, G, ...w, ms, ev, res, Q, at: (k, id) => ev.filter(([, e]) => e.k === k && (id == null || e.id === id)).map(([t]) => t) }; };
const FIVE = [['dragoon', 5, HUMAN], ['rogue', 5, HUMAN], ['archer', 5, HUMAN], ['mage', 5, HUMAN], ['warlock', 5, HUMAN]];

// 체력 0 → 문턱: 죽지도 눕지도 않고 서서 싸운다 · 약화(명중 −2 · 주는 피해 −25% · 공격 속도 −25% · 이동 −25%) · 이긴 전투 뒤에도 체력 0 · 문턱 그대로 → 다음 전투도 문턱으로 시작 (탐사 기록과 주고받아도)
{ let fx = null, as0 = 0, b0 = null; const { B, G, f, r, st, ev, res, Q, at } = fell(3, FIVE, [1], { safe: true, each: (r, got, G) => { const p = r.party[1], v = () => [G.Dnd.bsum(p, 'hit'), G.Dnd.bsum(p, 'dmgP'), G.Battle.aspd(p), G.Dnd.bsum(p, 'moveK')]; if (!r.bt) return; if (r.bt.t < 1.9) b0 = v(); if (!fx && p.door) { const n = v(); fx = [n[0] - b0[0], n[1] - b0[1], n[2] / b0[2], n[3] - b0[3]]; } } }), p = r.party[1], id = p.merc.uid, DR = G.Battle.TUNE.DOOR;
  const dr = at('door', id)[0], sw = at('swing', id), mv = at('move', id);
  t('문턱: 체력 0에서 죽지도 눕지도 않는다 (door 사건 · 쓰러짐 · 사망 내성 · 숨 붙이기 길이 없다)', dr != null && near(dr, 2, 0.06) && ev.find(([, e]) => e.k === 'door')[1].on === true && !at('down').length && !at('up').length && !at('dead').length && Q.old === 0 && !p.dead && !p.dying, [dr, Q.old, p.dead]);
  t('문턱에서도 서서 휘두르고 걷는다', sw.filter(v => v > dr).length >= 5, [sw.filter(v => v > dr).length, mv.filter(v => v > dr).length]);
  t('문턱의 약화: 명중 · 주는 피해 · 공격 속도 · 이동 (TUNE.DOOR)', !!fx && fx[0] === DR.hit && near(fx[1], DR.dmgP, 1e-9) && near(fx[2], 1 + DR.aspd, 1e-9) && near(fx[3], DR.moveK, 1e-9) && DR.hit < 0 && DR.dmgP < 0, fx);
  t('이긴 전투 뒤에도 체력 0 · 문턱 그대로 (짧은 휴식이 깨우지 않는다)', res.win && Q.rest === 1 && p.hp === 0 && p.door && !p.dead && !!p.bf.door, [res.win, p.hp, p.door]);
  const [, m] = G.Dive.pair(st, r).find(([q]) => q === p); G.Dive.doorToRec(p, m); m.hp = 0; G.Battle.door(p, false); p.hp = 5; G.Dive.doorToBody(p, m); p.hp = m.door ? 0 : 5;
  t('탐사 기록과 주고받아도 문턱 그대로 (crawl.js syncToRUN · syncToG)', m.door && !m.dead && p.door && !!p.bf.door && p.hp === 0, [m.door, p.door]);
  spawn(B, r, [['고블린 전사', 14, 7]]); let first = null; const o2 = run(B, f, r, { maxT: 60, each: r => { if (first == null) first = [p.door, p.hp, p.bf.door?.hit]; } });
  t('다음 전투도 문턱으로 시작한다', !!first && first[0] === true && first[1] === 0 && first[2] === DR.hit && !o2.timeout, first); }

// 데스블로: 문턱에서 피해를 받을 때마다 저항 굴림 (실패 = 죽음) — 쪼갠 휘두름 하나(G.Battle.part)는 실패 확률 1/S · 쪼개지 않은 한 방은 온전히 · 막혀 피해가 0이면 굴리지 않는다
{ const B = boot(6), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN], ['cleric', 5, HUMAN]]), p = r.party[0], DR = G.Battle.TUNE.DOOR, S = G.Battle.TUNE.S; for (const o of spawn(B, r, [['오우거', 14, 7]])) { o.hp = o.max = 1e6; o.stop = 1e9; }; G.Battle.begin(f, r);
  G.Fantasy.hurtMember(f, r, p, 9999, null); const in0 = p.door && p.hp === 0 && !p.dead; let died = 0; const d0 = G.Story.die; G.Story.die = () => { died++; };
  const rate = (n, part, res) => { DR.res = res; let k = 0; for (let i = 0; i < n; i++) { G.Battle.part = part; G.Fantasy.hurtMember(f, r, p, 5, null); G.Battle.part = 0; if (p.dead) { k++; p.dead = false; G.Battle.door(p, true); p.hp = 0; } } return k / n; };
  const whole = rate(60, 0, 0), split = rate(1500, 1, 0), base = rate(1500, 0, 0.67);
  const fe = G.Feed.take(), rs = fe.filter(e => e.k === 'resist' && e.id === p.bid).length;
  p.thp = 1e6; DR.res = 0; G.Fantasy.hurtMember(f, r, p, 5, null); const shield = !p.dead && p.door; p.thp = 0; G.Story.die = d0; DR.res = 0.67;
  t('데스블로: 저항 0이면 한 방에 반드시 · 쪼갠 휘두름은 1/S · 기본 저항 67%면 약 33% · 견디면 resist 사건', in0 && rs > 1000 && whole === 1 && Math.abs(split - 1 / S) < 0.05 && Math.abs(base - (1 - 0.67)) < 0.05, [in0, whole, split.toFixed(3), base.toFixed(3)]);
  t('피해가 막히면(임시 체력) 굴리지 않는다 · 저항 상한 · 영웅마다 손잡이', shield && G.Battle.doorRes(p.merc) === 0.67 && (p.merc.doorRes = 0.5, G.Battle.doorRes(p.merc) === DR.cap) && DR.cap === 0.87, [shield, G.Battle.doorRes(p.merc)]); delete p.merc.doorRes; }

// 문턱에서 맞아 죽는다: dead 사건 · 몸은 파티의 제자리에 남고(다섯 그대로) 탐사 기록과 영웅 번호로 짝이 맞는다. 판 끝에 사망자로 잡히고 낀 장비는 죽은 방에 떨어진다
{ const { G, f, r, st, s, res, at } = fell(3, FIVE, [1], { res: 0, again: 3, pre: (G, w) => G.Trinket.all(w.f).push({ id: 900, k: 'ring_prot', lv: 1, on: w.r.party[1].merc.uid }) }), p = r.party[1], id = p.merc.uid, D = G.Dive, pr = D.pair(st, r);
  t('문턱에서 데스블로에 실패하면 죽는다 (dead 사건)', at('door', id).length === 1 && near(at('dead', id)[0], 3, 0.06) && p.dead && !p.door && !p.bf.door, [at('door', id), at('dead', id)]);
  t('죽은 뒤에도 파티는 다섯 · 몸은 제자리 · D.pair가 영웅 번호로 맞는다', r.party.length === 5 && r.party[1] === p && p.dead && !p.dying && pr.length === 5 && pr.every(([q, m], i) => q === r.party[i] && m.uid === q.merc.uid) && pr[1][1] === st.party[1], [r.party.length, pr.length]);
  { const q = r.party.splice(1, 1)[0], pr2 = D.pair(st, r); t('D.pair: 엔진이 몸을 하나 빼도 밀리지 않는다 (순번이 아니라 영웅 번호)', pr2.length === 4 && pr2.every(([b, m]) => m.uid === b.merc.uid) && pr2[1][1] === st.party[2], pr2.map(([b, m]) => [b.merc.uid, m.uid])); r.party.splice(1, 0, q); }
  const fl = D.fallen(st, r, false); st.at = 6; D.settleRun(s, st, f, false, fl.ms); const dz = D.dropsAt(s, st.floor, 4);
  t('죽은 영웅은 판 끝의 사망자 · 낀 장비(마법 물건 + 기본 장비)가 죽은 방에 떨어진다', res.win && fl.ids.includes(p.merc.hid) && fl.ms.includes(p.merc) && dz.some(e => e.x?.t?.k === 'ring_prot') && dz.some(e => e.x?.kind === 'base') && !D.dropsAt(s, st.floor, 6).length && !G.Trinket.all(f).some(q => q.on === id), [res.win, fl.ids, dz.map(e => e.n)]); }

// 치유로 체력 1 이상 → 문턱을 벗어난다 · 문턱 회복 약화(명중 −1 · 주는 피해 −5% · 공격 속도 −5%)가 남는다 · 다시 들었다 벗어나도 한 번만 · 야영이 지운다
{ const { G, r, st, at } = fell(3, [['dragoon', 5, HUMAN], ['cleric', 5, HUMAN, 'cleric']], [0], { hp: 900, safe: true, again: 14, maxT: 30 }), p = r.party[0], id = p.merc.uid, SC = G.Battle.TUNE.DOOR.scar, D = G.Dive;
  const doors = at('door', id); // door 사건: 켬 · 끔이 번갈아
  t('치유가 문턱의 동료에게 먼저 간다 → 체력 1 이상이면 벗어난다 (door 끔)', doors.length >= 2 && doors[1] - doors[0] < 8, doors);
  t('문턱 회복 약화가 남는다 (TUNE.DOOR.scar)', p.scar && !!p.bf.scar && G.Dnd.bsum(p, 'hit') === SC.hit + (p.door ? G.Battle.TUNE.DOOR.hit : 0) && SC.hit < 0, [p.scar, p.door, G.Dnd.bsum(p, 'hit')]);
  t('다시 들었다 벗어나도 문턱 회복 약화는 겹치지 않는다', doors.length >= 4 && !p.door && G.Dnd.bsum(p, 'hit') === SC.hit && near(G.Dnd.bsum(p, 'dmgP'), SC.dmgP, 1e-9) && near(G.Dnd.bsum(p, 'aspd'), SC.aspd, 1e-9), [doors, G.Dnd.bsum(p, 'hit')]);
  const [, m] = D.pair(st, r).find(([q]) => q === p); D.doorToRec(p, m); const rec = m.scar === true; st.items.camp = 99; st.map.nodes[st.at].hostile = false; D.campHere(st, null); D.doorToBody(p, m);
  t('야영하면 문턱 회복 약화가 지워진다 (탐사 기록 → 몸)', rec && !m.scar && !p.scar && !p.bf.scar && G.Dnd.bsum(p, 'hit') === 0, [rec, m.scar, p.scar]); }

// 탐험 중 피해(함정 · 사건 · 굶주림)도 같은 규칙: 체력 0 → 문턱 · 문턱에서 다시 맞으면 데스블로 (죽으면 그 방을 적는다) · 사건으로 체력을 되찾았으면 다시 문턱에 들 뿐
{ const B = boot(2), G = B.G, D = G.Dive, { st } = world(B, [['dragoon', 5, HUMAN], ['cleric', 5, HUMAN]]), [m, m2] = st.party, DR = G.Battle.TUNE.DOOR; st.at = 3;
  m.hp = 3; const a = D.doorHit(st, m, 5), hp0 = m.hp; DR.res = 0; const b = D.doorHit(st, m, 2); DR.res = 0.67;
  m2.hp = 2; D.doorHit(st, m2, 9); m2.hp = 4; DR.res = 0; const c = D.doorHit(st, m2, 9); DR.res = 0.67;
  t('탐험 피해: 체력 0 → 문턱 (산다) · 문턱에서 다시 맞아 데스블로 실패 → 죽음 (죽은 방) · 체력을 되찾은 뒤면 다시 문턱 (문턱 회복 약화)', a === 'door' && hp0 === 0 && b === 'dead' && m.dead && st.died?.[m.uid] === 3 && c === 'door' && m2.door && m2.scar && !m2.dead, [a, hp0, b, c, st.died]);
  m2.hp = 0; m2.door = true; DR.cap = 1; m2.hero.doorRes = 1; st.items.camp = 0; D.POL.move(st); DR.cap = 0.87; delete m2.hero.doorRes;
  t('굶주림도 데스블로 (견디면 저항 · 문턱 그대로)', !m2.dead && m2.door && m2.hp === 0 && st.log.some(e => /저항/.test(e.t)), st.log.slice(-3).map(e => e.t)); }

// 전멸: 전원이 죽으면 진다 (문턱의 영웅은 아직 싸운다) — 전원이 사망자 · rt.turn은 null · 옛 엔진의 전멸 깃발이 남지 않는다. 그 저장으로 다음 판을 새로 세워 싸울 수 있다
{ const B = boot(2), G = B.G, D = G.Dive, { f, r, st, s } = world(B, [['dragoon', 1], ['cleric', 1]]), uids = r.party.map(p => p.merc.uid).join(); spawn(B, r, [['오우거', 12, 5], ['오우거', 12, 7], ['오우거', 12, 9]]);
  const o = run(B, f, r), dn = o.ev.filter(e => e.k === 'door' && e.on), dd = o.ev.filter(e => e.k === 'dead'), fl = D.fallen(st, r, true);
  t('전멸: 지고 끝난다 · rt.turn · rt.bt는 null · 전멸 깃발(rt.phase)이 남지 않는다', !o.win && !o.timeout && r.turn === null && r.bt === null && r.phase === 'explore' && !r.reviveT, [o.win, o.t, o.timeout, r.phase]);
  t('전멸: 묻지 않고 · 둘 다 문턱을 거쳐 죽는다 · 몸은 파티에 그대로 · 전원이 사망자', !r.ask && r.party.every(p => p.dead && !p.dying && !p.stable) && r.party.map(p => p.merc.uid).join() === uids && dn.length >= 2 && dd.length === 2 && !o.ev.some(e => e.k === 'down' || e.k === 'up') && fl.ids.length === 2 && fl.ms.length === 2, [!!r.ask, dn.length, dd.length, fl.ids]);
  st.done = 'lose'; D.settleRun(s, st, f, true, fl.ms); D.bank(s, f); D.bury(s, fl.ids); const empty = !D.heroes(s).length;
  const { f: f2, r: r2 } = D.world(s, room()), st2 = B.RUN.newRun(5, r2.party.map(() => 'fighter'), 1); D.outfit(st2, r2, s); r2.party.forEach((p, i) => { p.x = 5; p.y = 6 + i * 2; }); spawn(B, r2, GOB3.slice(0, 1));
  const o2 = run(B, f2, r2); t('전멸 뒤: 명단이 비고 · 신참 둘로 다음 판을 새로 세워 싸운다', empty && r2.party.length === 2 && r2.party.every(p => p.merc) && r2.phase === 'explore' && !o2.timeout && r2.turn === null && r2.bt === null, [empty, r2.party.length, o2.win, o2.t]); }

// ── 2026-11-30: 계열 스킬 표기 · 계열 패시브 ──
// 시험 세계의 빌드 지정: 첫 세계부터 먹는다 (계열 빌드는 원정 고리가 목록에 넣는다 — world가 고리를 먼저 건다)
{ const B = boot(1), { r } = world(B, [['monk', 9, null, 'monk_flow'], ['archer', 9, null, 'ranger_beast']]); t('지정한 빌드가 첫 세계부터 먹는다', r.party.map(p => p.merc.build).join() === 'monk_flow,ranger_beast', r.party.map(p => p.merc.build)); }

// 계열 스킬 표기: 「피해 ×k」가 그 영웅이 든 무기의 범위로 — 실제 피해 식(hitK: (무기 주사위 + 능력치 + 마법 무기) × 공격 횟수 × k, 내림)의 최소 · 최대와 같다. 영웅이 없으면 배수 그대로
{ const { B, G, f, r, p, m } = duel(8, ['dragoon', 13, { sp: 'human' }, 'fighter'], [['오우거', 7, 7]]), eq = G.SRD.eq(p.merc), x = () => ({ f, rt: r, c: p, seen: [m] }); G.Dnd.attack = () => ({ hit: true, crit: false, nat: 10, adv: 0 });
  const real = (k, dice) => { const got = [], h0 = G.Fantasy.hurt, d0 = G.Dnd.dice; G.Fantasy.hurt = function (f, rt, o, d, src) { if (src === 'hit') got.push(Math.floor(d)); return h0.apply(this, arguments); }; G.Dnd.dice = dice; try { G.Skill.SK[k].run(p, x()); } finally { G.Fantasy.hurt = h0; G.Dnd.dice = d0; } return got; };
  const both = k => { const q = /피해 (\d+)~(\d+)( ×(\d+))?/.exec(G.Skill.text(p.merc, k)) || [], lo = real(k, n => n), hi = real(k, (n, d) => n * d); return { txt: [+q[1], +q[2]], n: +q[4] || 1, lo, hi }; };
  eq.w = 'longsword'; eq.shield = false; const a = both('ln_carve'); eq.w = 'greatsword'; const b = both('ln_carve'); G.Trinket.all(f).push({ id: 901, k: 'it_weapon_3', lv: 1, on: p.merc.uid, base: 'greatsword' }); const c = both('ln_carve'), g = both('ln_gale'), w = G.Dnd.weapon(p), n = G.Dnd.attacks(p);
  t('가르기 표기 = 실제 최소 · 최대 (장검 · 대검 · 대검 +3)', [a, b, c, g].every(o => o.lo[0] === o.txt[0] && o.hi[0] === o.txt[1]), JSON.stringify([a, b, c, g]));
  t('든 무기에 따라 수치가 다르다 · 마법 무기 +3이 들어간다 (+3 × 공격 횟수 × 1.8)', a.txt[1] < b.txt[1] && near(c.txt[0] - b.txt[0], 3 * n * 1.8, 1) && c.txt[0] === Math.floor((w.n + w.b + 3) * n * 1.8), [a.txt, b.txt, c.txt, n]);
  t('영웅 없이 읽으면 배수 그대로 · 패시브의 배수(암살 ×2)는 안 바꾼다', G.Skill.text(null, 'ln_carve') === G.D.MSKILLS.ln_carve.d && /피해 ×1\.8/.test(G.D.MSKILLS.ln_carve.d) && /피해 ×2/.test(G.Skill.text(p.merc, 'ln_assassin')), G.Skill.text(p.merc, 'ln_assassin')); }
{ const { B, G, f, r, p, m } = duel(8, ['dragoon', 17, { sp: 'human' }, 'fighter_twin'], [['오우거', 7, 7]]), x = { f, rt: r, c: p, seen: [m] }, got = []; G.Dnd.attack = () => ({ hit: true, crit: false, nat: 10, adv: 0 });
  const q = /피해 (\d+)~(\d+) ×(\d+)/.exec(G.Skill.text(p.merc, 'ln_dance')) || [], h0 = G.Fantasy.hurt; G.Fantasy.hurt = function (f, rt, o, d, src) { if (src === 'hit') got.push(Math.floor(d)); return h0.apply(this, arguments); }; for (let i = 0; i < 40; i++) G.Skill.SK.ln_dance.run(p, x); G.Fantasy.hurt = h0;
  t('「N번」 치는 스킬: 한 번의 범위 ×N (칼춤 ×5) · 굴린 값이 모두 그 범위 안', +q[3] === 5 && got.length === 200 && Math.min(...got) >= +q[1] && Math.max(...got) <= +q[2] && Math.max(...got) > Math.min(...got), [q[0], Math.min(...got), Math.max(...got)]); }

// 계열 패시브 열 개: 칸에 들면 발동한다 (전에는 몸(run)이 없다고 칸 걸러내기에서 빠져 한 번도 발동하지 않았다). 전투를 시작해 두고 옛 피해 함수를 직접 부른다
const pas = (party, mons, sure = true) => { const B = boot(1), G = B.G, { f, r } = world(B, party), ms = spawn(B, r, mons); for (const m of ms) { m.hp = m.max = 1e5; m.useAtk = { t: 'bludgeoning', n: 1, d: 8 }; } for (const p of r.party) p.hp = p.max = 1e5;
  G.Feed.clear(); G.Battle.begin(f, r); if (sure) { G.Dnd.attack = () => ({ hit: true, crit: false, nat: 10, adv: 0 }); G.Dnd.react = () => false; G.Dnd.dice = (n, d) => n * d; } // sure: 늘 맞고 · 반응 없이 · 주사위는 최대
  return { B, G, f, r, ms, m: ms[0], p: r.party[0], q: r.party[1], H: G.Fantasy, loss: (e, fn) => { const h = e.hp; fn(); return Math.round(h - e.hp); } }; };
{ const B = boot(1), G = B.G, { r } = world(B, [['dragoon', 9, null, 'fighter_shield'], ['dragoon', 13, null, 'fighter_twin'], ['barbarian', 1, null, 'barbarian'], ['rogue', 1, null, 'rogue'], ['rogue', 1, null, 'rogue_duel']]), { r: r2 } = world(B, [['monk', 13, null, 'monk_stun'], ['monk', 9, null, 'monk_flow'], ['archer', 5, null, 'ranger_beast']]);
  const act = r.party.concat(r2.party).flatMap(p => G.Guild.active(p.merc)), TEN = ['ln_parry', 'ln_cover', 'ln_flank', 'ln_chain', 'ln_assassin', 'ln_riposte', 'ln_pressure', 'ln_counter', 'ln_beast', 'ln_pack'];
  t('칸에 든 계열 패시브 열 개가 켜진 스킬 목록에 있다', TEN.every(k => act.includes(k)) && TEN.every(k => !G.Skill.SK[k]), TEN.filter(k => !act.includes(k))); }
{ const { f, r, p, m, H, loss } = pas([['dragoon', 9, null, 'fighter_shield']], [['오우거', 7, 7]]); p.x = 6; p.y = 7; const a = [loss(p, () => H.hurtMember(f, r, p, 20, m)), loss(p, () => H.hurtMember(f, r, p, 20, m))];
  t('받아넘기기: 라운드의 첫 근접 피해 −30% (20 → 14 · 다음은 20)', a.join() === '14,20', a); }
{ const { G, f, r, p, q, m, H, loss } = pas([['dragoon', 9, null, 'fighter_shield'], ['cleric', 9]], [['오우거', 7, 7]]); p.x = 6; p.y = 7; q.x = 6; q.y = 6; const a = [loss(q, () => H.hurtMember(f, r, q, 20, m)), loss(q, () => H.hurtMember(f, r, q, 20, m))];
  t('가로막기: 곁의 동료가 받을 근접 피해를 대신 받는다 (라운드 1회 — 받아넘기기도 같이: 14)', a.join() === '0,20' && 1e5 - p.hp === 14, [a, 1e5 - p.hp]); }
{ const { f, r, p, q, m, H, loss } = pas([['dragoon', 13, null, 'fighter_twin'], ['barbarian', 13]], [['오우거', 7, 7]]); p.x = 6; p.y = 7; q.x = 7; q.y = 6; const a = [loss(m, () => H.hurt(f, r, m, 10, 'hit', p)), loss(m, () => H.hurt(f, r, m, 10, 'hit', p))];
  t('협공: 동료가 붙은 적에게 추가 피해 2d6 (라운드 1회 — 최대 주사위로 22 · 다음은 10)', a.join() === '22,10', a); }
{ const { f, r, p, ms, H, loss } = pas([['barbarian', 5, null, 'barbarian']], [['고블린 전사', 7, 7], ['오우거', 7, 8]]); p.x = 6; p.y = 7; ms[0].hp = 5; r.turn.cur = p; const a = loss(ms[1], () => H.hurt(f, r, ms[0], 50, 'hit', p));
  t('연쇄 처치: 쓰러뜨리면 곁의 다른 적에게 기본 공격 한 번', a > 0 && ms[0].hp <= 0, a); }
{ const { f, r, p, m, H, loss } = pas([['rogue', 3, null, 'rogue']], [['오우거', 7, 7]]); p.x = 6; p.y = 7; m.acted = false; const a = loss(m, () => H.hurt(f, r, m, 10, 'hit', p)); m.acted = true; const b = loss(m, () => H.hurt(f, r, m, 10, 'hit', p));
  t('암살: 아직 행동하지 않은 적에게 ×2 (실시간: 첫 휘두름 전)', a === 20 && b === 10, [a, b]); }
{ const { G, f, r, p, m, H, loss } = pas([['monk', 13, null, 'monk_stun']], [['오우거', 7, 7]]); p.x = 6; p.y = 7; const a = loss(m, () => H.hurt(f, r, m, 10, 'hit', p)); G.Dnd.give(r, m, 'prone', 100, p); const b = loss(m, () => H.hurt(f, r, m, 10, 'hit', p));
  t('점혈: 넘어진 적에게 +50%', a === 10 && b === 15, [a, b]); }
{ const { G, f, r, p, m, H, loss } = pas([['archer', 6, null, 'ranger_beast']], [['오우거', 12, 7]]), a = loss(m, () => H.hurt(f, r, m, 10, 'hit', p)), w = G.Lines.wolf(f, r, p, 100); w.x = 11; w.y = 7; const b = loss(m, () => H.hurt(f, r, m, 10, 'hit', p));
  t('무리 전술: 야수가 붙은 적에게 추가 피해 1d6 (최대 주사위로 16)', a === 10 && b === 16, [a, b]); }
// 받아치기 · 되받아치기: 빗나간 근접 공격에 반격 — 크기는 표기한 범위(치명타 없이). 실시간 루프에서는 결정타가 빗나갔을 때만 (그 밖의 휘두름에서는 반격 피해가 지워진다 — 「반격」만 뜨고 사라지던 것)
for (const [k, cls, b, lv] of [['ln_riposte', 'rogue', 'rogue_duel', 3], ['ln_counter', 'monk', 'monk_flow', 9]]) {
  { const { B, G, f, r, p, m } = pas([[cls, lv, null, b]], [['오우거', 7, 7]], false); p.x = 6; p.y = 7; G.Dnd.buff(p, 'wall', 1e9, { ac: 60 }); const at0 = G.Dnd.attackRoll, L = [], q = /반격 (\d+)~(\d+)/.exec(G.Skill.text(p.merc, k)) || [];
    G.Dnd.attackRoll = function (att) { const o = at0.apply(this, arguments); return att === p && o ? { ...o, crit: false } : o; }; // 반격의 치명타는 뺀다 (표기는 치명타 없는 범위)
    for (let i = 0; i < 60; i++) { r.turn.round = i + 1; const h = m.hp; G.Dnd.attack(m, p); if (m.hp < h) L.push(h - m.hp); } const twice = (() => { const h = m.hp; G.Dnd.attack(m, p); G.Dnd.attack(m, p); G.Dnd.attack(m, p); return h - m.hp; })();
    t(`${k}: 빗나가면 반격 · 피해는 표기 범위 안 · 같은 라운드에는 한 번`, L.length >= 50 && Math.min(...L) >= +q[1] && Math.max(...L) <= +q[2] && twice === 0, [L.length, Math.min(...L), Math.max(...L), q[0], twice]); }
  { const B = boot(4), G = B.G, { f, r } = world(B, [[cls, 9, null, b]]), [m] = spawn(B, r, [['오우거', 7, 7]]), p = r.party[0]; m.hp = m.max = 1e6; p.hp = p.max = 1e6; G.Dnd.buff(p, 'wall', 1e9, { ac: 8 }); G.Guild.active = (a0 => mm => a0(mm).filter(q => q === k))(G.Guild.active);
    let txt = 0, land = 0, open = false; const fx0 = G.fx; G.fx = function (rt, o) { if (o?.s === '반격') { txt++; open = true; } return fx0.apply(this, arguments); };
    const h0 = G.Fantasy.hurt; G.Fantasy.hurt = function (f, rt, mo, d, src, from) { const hp = mo.hp, out = h0.apply(this, arguments); if (open && from === p) { open = false; if (mo.hp < hp) land++; } return out; };
    run(B, f, r, { maxT: 120 }); t(`${k}: 실시간 루프에서 뜬 「반격」은 모두 피해가 들어간다`, txt >= 5 && land === txt, [txt, land]); } }
// 야수 동료: 루프에서 늑대가 나와 걸어가 휘두른다 · 전투를 이어 해도 한 마리 (살아 있으면 새로 부르지 않는다)
{ const B = boot(3), G = B.G, { f, r } = world(B, [['archer', 6, null, 'ranger_beast'], ['dragoon', 6, null, 'fighter_shield']]), n = [], sw = [];
  for (let k = 0; k < 3; k++) { spawn(B, r, [['고블린 전사', 14, 5], ['고블린 전사', 14, 7], ['홉고블린', 14, 9]]); let mx = 0; const o = run(B, f, r, { each: r => { mx = Math.max(mx, G.Sum.alive(r).length); } }), ws = new Set(G.Sum.alive(r).map(w => w.bid)); n.push(mx); sw.push(o.ev.filter(e => ws.has(e.id) && e.k === 'hit').length); r.mons = r.mons.filter(m => m.hp > 0); }
  t('야수 동료: 전투마다 늑대 하나 (불어나지 않는다) · 늑대가 루프에서 휘두른다', n.join() === '1,1,1' && sw.reduce((a, b) => a + b, 0) > 0 && G.Sum.alive(r).every(w => w.pet && w.by === r.party[0]), [n, sw]); }

// ── 2026-11-30: 칸에 든 것은 전부 켜진다 (성급이 칸을 연다 — SRD 레벨이 안 되어도) · 쌍수의 보조 손 ──
const STAR = n => ({ sp: 'human', star: n, star0: n });
{ const B = boot(1), G = B.G, D = G.Dive; D.hook(); G.newState(); const f0 = G.S.w.fantasy, miss = [], seen = new Set();
  for (const b of G.Builds.LIST.filter(b => b.line)) for (let n = 1; n <= 5; n++) { const m = D.member(f0, b.cls, 1, B.ctx.Math.random, b.id, n), act = G.Guild.active(m), sl = G.Builds.slots(m).filter(Boolean); if (sl.length !== n + 1) miss.push(`${b.id}★${n} 칸 ${sl.length}`); for (const k of sl) { if (!act.includes(k)) miss.push(`${b.id}★${n} ${k}`); if (!G.Skill.SK[k]?.run && G.Guild.skLv(b.cls, k) > 1) seen.add(k); } }
  t('1레벨 영웅: 성급 + 1개의 칸에 든 것이 전부 켜진 스킬 목록에 있다 (계열 빌드 전부 · 1~5성 — SRD 레벨이 안 된 패시브 · 반응 · 맞힌 뒤에 붙는 것 스물넷도)', !miss.length && ['sr_impcrit', 'sr_indom', 'sr_aura', 'sr_colossus', 'sr_uncanny', 'sr_deflect', 'sr_searing', 'sr_retal', 'sr_relent', 'sr_nimbus'].every(k => seen.has(k)) && seen.size >= 24, [miss.slice(0, 5), seen.size]); }
{ const B = boot(1), G = B.G, { r } = world(B, [['dragoon', 1, STAR(3), 'fighter'], ['dragoon', 1, STAR(2), 'fighter']]);
  t('3성 1레벨 파이터의 향상된 치명타: 19부터 치명타 (2성은 칸이 안 열려 20)', G.Fantasy.critAt(r.party[0]) === 19 && G.Fantasy.critAt(r.party[1]) === 20 && r.party.every(p => p.merc.lv === 1), r.party.map(p => G.Fantasy.critAt(p))); }
{ const { G, f, r, p, m, H, loss } = pas([['rogue', 1, STAR(2), 'rogue_duel'], ['rogue', 1, STAR(1), 'rogue_duel']], [['오우거', 7, 7]]); G.Dnd.react = p => !p.reacted; const q = r.party[1]; p.x = 6; p.y = 7; q.x = 6; q.y = 8; p.reacted = q.reacted = false;
  t('2성 1레벨 로그의 직감 회피: 맞은 피해 절반 (1성은 그대로)', loss(p, () => H.hurtMember(f, r, p, 30, m)) === 15 && loss(q, () => H.hurtMember(f, r, q, 30, m)) === 30, [1e5 - p.hp, 1e5 - q.hp]); }
{ const B = boot(1), G = B.G, { r } = world(B, [['paladin', 1, STAR(2), 'paladin_shield'], ['dragoon', 1, HUMAN], ['dragoon', 1, HUMAN]]), [p, a, b] = r.party; a.x = p.x; a.y = p.y + 2; b.x = p.x + 9; b.y = p.y;
  t('2성 1레벨 수호 팔라딘의 보호의 오라: 앞장서도 3칸 안 동료(와 자신)의 내성에 더해진다 · 밖은 아니다', G.Dnd.aura(a) >= 1 && G.Dnd.aura(p) === G.Dnd.aura(a) && G.Dnd.aura(b) === 0, [G.Dnd.aura(p), G.Dnd.aura(a), G.Dnd.aura(b)]); }
// 쌍수: 경량 무기 두 자루(쇼트소드 + 단검)를 든 영웅은 한 바퀴(주 무기 2타 + 보조 손 1타)의 마지막을 둘째 무기로 친다. 주기는 3타로 잰다. 보조 손의 피해 = 그 무기의 주사위 + 능력치 — 능력치는 쌍수 전투 방식이 있을 때만
//   늘 맞고 · 주 무기는 평균으로 · 보조 손(G.Dnd.dice를 부르는 것은 보조 손뿐이다)은 최대 눈으로: 쪼갠 휘두름 하나 = (4 + 능력치) / 3 + 0~1 (방식이 없으면 4 / 3 + 0~1)
const twin = build => { const { B, G, f, r, p, m, S } = duel(8, ['dragoon', 5, HUMAN, build], [['오우거', 7, 7]], { tough: true }), off = []; let now = false; Object.assign(G.SRD.eq(p.merc), { w: 'shortsword', w2: 'dagger', w2init: true, shield: false });
  G.Dnd.attack = () => ({ hit: true, crit: false, nat: 10, adv: 0 }); G.Dnd.dice = (n, d) => { if (d === 4) now = true; return n * d; };
  const h0 = G.Fantasy.hurt; G.Fantasy.hurt = function (f, rt, o, d, src, from) { if (now && from === p) { now = false; off.push(d); } return h0.apply(this, arguments); };
  const o = run(B, f, r, { maxT: 30 }); return { G, p, m, S, off, sw: o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length, b: G.Dnd.weapon(p).b, per: G.Battle.period(p, m), style: G.Opt.of(p.merc).includes('fs_twf') }; };
{ const a = twin('fighter_twin'), b = twin('fighter'), T = a.G.Battle.TUNE, lo = v => v / a.S - 1e-9, hi = v => v / a.S + 1;
  t('쌍수: 주기 = 6 ÷ (3 × (공격 2 + 보조 손 1)) — 경량 배율 없이 공격 속도 1 · 30초 휘두름의 셋 중 하나가 둘째 무기', near(a.per, 6 / (3 * 3), 1e-9) && a.G.Battle.aspd(a.p) === 1 && T.W_LIGHT > 1 && Math.abs(a.sw - 30 / a.per) <= 1 && Math.abs(a.off.length - a.sw / 3) <= 1, [a.per, a.sw, a.off.length]);
  t('보조 손의 피해: 그 무기의 주사위(단검 1d4) + 능력치 — 쌍수 전투 방식이 없으면 능력치를 더하지 않는다', a.style && !b.style && a.b >= 3 && b.b >= 3 && a.off.every(d => d >= lo(4 + a.b) && d < hi(4 + a.b)) && b.off.length >= 15 && b.off.every(d => d >= lo(4) && d < hi(4)), [a.b, Math.min(...a.off), Math.max(...a.off), b.b, Math.min(...b.off), Math.max(...b.off)]); }
{ const B = boot(8), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN, 'fighter_twin']]), p = r.party[0], [m] = spawn(B, r, [['오우거', 7, 7]]); m.hp = m.max = 1e6; p.hp = p.max = 1e6;
  const o = run(B, f, r, { maxT: 30 }), sk = o.ev.filter(e => e.k === 'cast').map(e => e.sk);
  t('쌍수 영웅(빌드 그대로): 둘째 무기를 들고 나오고 · 보조 손 공격은 스킬 시계로 나가지 않는다 (기본 공격에 섞인다)', G.Gear.off(p.merc) === 'shortsword' && G.Guild.active(p.merc).includes('fs_twf') && sk.length > 0 && !sk.includes('fs_twf'), [G.Gear.off(p.merc), sk.join()]); }

// 옛 턴 엔진(지금 원정 화면)에서도: 쌍수 영웅이 추가 행동으로 둘째 무기를 휘두른다 (전에는 칸 걸러내기에서 빠져 한 번도 치지 않았다)
{ const B = boot(8), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN, 'fighter_twin'], ['dragoon', 5, HUMAN, 'fighter_shield']]), [m] = spawn(B, r, [['오우거', 7, 7]]); m.hp = m.max = 1e6; for (const p of r.party) p.hp = p.max = 1e6;
  const S = G.Skill.SK.fs_twf, r0 = S.run, who = new Set(); let n = 0, rounds = 0; S.run = function (c) { n++; who.add(c); return r0.apply(this, arguments); };
  for (let k = 0; k < 600 && rounds < 8; k++) { G.tick(0.1); rounds = r.turn ? r.turn.round : rounds; } S.run = r0;
  t('옛 턴 엔진: 쌍수 영웅이 라운드마다 보조 손으로 친다 (방패 든 동료는 아니다)', !r.bt && rounds >= 8 && n >= 5 && who.size === 1 && who.has(r.party[0]), [rounds, n, who.size]); }

// ── 체력 배율 K (3단계 뒤 절반, 2026-11-30): 원정이 실시간으로 돌 때(G.Dive.TUNE.RT)만 양쪽 체력 × K — 피해는 SRD 그대로. 체력을 더하는 것(치유 · 임시 체력)도 같은 배율로, 한 번만 ──
// 같은 씨앗의 세계를 켠 채 · 끈 채 세워 견준다: 영웅 · 등록증 · 몬스터 · 우두머리(× K_BOSS) · 소환수. 탐사 기록의 체력(함정 · 사건의 피해가 SRD 주사위)은 켜도 SRD 크기
{ const B = boot(1), G = B.G, T = G.Battle.TUNE, kb = T.K_BOSS; T.K_BOSS = 1.5;
  const hpOf = on => { G.Dive.TUNE.RT = on; B.seed(9); const { f, r, st } = world(B, [['dragoon', 5, HUMAN], ['cleric', 5, HUMAN, 'cleric']]), [m] = spawn(B, r, [['오우거', 12, 7]]), [bs] = G.Encounter.spawnRoom(r, [[14, 7]], [['오우거', 1]], r.party[0], { boss: true }), w = G.Sum.spawn(f, r, G.SRD_MON.wolf, { by: r.party[0] }); return { p: r.party[0].max, sheet: G.Tavern.sheet(r.party[0].merc).hp, m: m.max, sc: m.scale, bs: bs.max, w: w.max, run: st.party[0].max, k: G.Battle.K() }; };
  const on = hpOf(true), off = hpOf(false); G.Dive.TUNE.RT = true; T.K_BOSS = kb;
  t('체력 배율: 켜면 영웅 · 등록증 · 몬스터 · 소환수 체력이 K배 · 우두머리는 K × K_BOSS배 · 탐사 기록의 체력은 SRD 크기', T.K > 1 && on.k === T.K && near(on.p, off.p * T.K, 1e-6) && near(on.sheet, off.sheet * T.K, 1e-6) && on.m === Math.round(off.m * T.K) && on.sc === T.K && on.bs === Math.round(off.m * T.K * 1.5) && on.w === Math.round(off.w * T.K) && on.run === off.run && on.run === Math.round(off.p), JSON.stringify([on, off]));
  t('끄면 (화면이 옛 턴 엔진인 동안) 배율 1 — 우두머리도 SRD 체력 그대로', off.k === 1 && off.sc === 1 && off.bs === off.m && off.m === G.Foe.stat({ n: '오우거', ...G.D.F.mon['오우거'] }).block.hp, JSON.stringify(off)); }
// 치유 스킬 한 번의 회복량이 K배 (주사위는 최대 눈으로 고정 — 치유의 말 2d4 + 능력치): 다친 영웅(최대 체력은 넉넉히)이 그 시전 틱에 얻은 체력을 켠 채 · 끈 채 견준다
// 임시 체력(거짓 생명 2d4 + 4)도 K배 — 옛 규칙이 스스로 곱하는 체력 배율과 겹쳐 K²이 되지 않는다
{ const once = (on, sk, who) => { const B = boot(4), G = B.G; G.Dive.TUNE.RT = on; const { f, r } = world(B, [['dragoon', 5, HUMAN], [who, 5, HUMAN]]), [m] = spawn(B, r, [['오우거', 16, 7]]), [p, c] = r.party; m.hp = m.max = 1e6; m.stop = 1e9; p.max = 1e6; p.hp = 1; G.Dnd.dice = (n, d) => n * d; G.Guild.active = mm => (mm === c.merc ? [sk] : []);
    let got = null, hp = p.hp; run(B, f, r, { maxT: 20, each: (r, ev) => { if (got == null && ev.some(e => e.k === 'cast' && e.sk === sk)) got = [p.hp - hp, c.thp || 0]; hp = p.hp; } }); return { got, K: G.Battle.TUNE.K }; };
  const a = once(true, 'sr_hword', 'cleric'), b = once(false, 'sr_hword', 'cleric'), ta = once(true, 'sp_false_life', 'mage'), tb = once(false, 'sp_false_life', 'mage');
  t('치유 스킬 한 번의 회복량이 K배 (끈 채로는 SRD 그대로: 2d4 최대 8 + 능력치)', !!a.got && !!b.got && b.got[0] >= 8 && b.got[0] <= 8 + 5 && near(a.got[0], b.got[0] * a.K, 1e-6), [a.got, b.got]);
  t('임시 체력도 K배 (거짓 생명 2d4 + 4 최대 12 — K²이 아니다)', !!ta.got && !!tb.got && tb.got[1] >= 12 && tb.got[1] <= 18 && near(ta.got[1], tb.got[1] * ta.K, 1e-6), [ta.got, tb.got]); }
// 붙잡힘은 닿는 거리를 벗어나면 풀린다 (4단계, SRD): 붙잡은 고블린이 곁에 있으면 그대로 · 멀어지면 그 틱에 풀린다 (탈출 내성은 못 넘게 둔다)
{ const B = boot(2), G = B.G, { f, r } = world(B, [['dragoon', 5]]), [m] = spawn(B, r, [['고블린 전사', 7.5, 7]]), p = r.party[0];
  p.x = 6; p.y = 7; m.stop = 1e9; m.hp = m.max = 1e6; G.Feed.clear(); G.Battle.begin(f, r);
  G.Dnd.give(r, p, 'grappled', 99); p.grabBy = m; p.grabDC = 99; for (let i = 0; i < 20; i++) G.Battle.step(f, r, G.Battle.TUNE.TICK); const held = !!p.grabBy && G.Dnd.has(p, 'grappled');
  m.x = 12; G.Battle.step(f, r, G.Battle.TUNE.TICK);
  t('붙잡힘: 곁에 있으면 그대로 · 붙잡은 쪽이 닿는 거리를 벗어나면 풀린다', held && !p.grabBy && !G.Dnd.has(p, 'grappled'), [held, !!p.grabBy]); }

// ── 직접 조종 (5단계, 2026-11-30): 파티 중 한 명(opt.lead)에게 명령 — 지점 이동 · 적 지정 · 스킬(표적 · 범위 지점) · 수동 · 명령이 풀리면 AI · 조종 영웅이 죽어도 전투는 이어진다 ──
// 명령을 넣으며 돈다: orders = [[초, 명령], …] (그 초가 된 틱 앞에 G.Battle.order) · 돌려주는 것 { ev, res: 명령마다 { ok, why } }
const drive = (B, f, r, opt, orders = [], maxT = 30, each = null) => { const G = B.G, dt = G.Battle.TUNE.TICK, ev = [], res = []; G.Feed.clear(); G.Battle.begin(f, r, opt); const q = orders.slice();
  while (r.bt && r.bt.t < maxT) { while (q.length && r.bt.t >= q[0][0] - 1e-9) { const [, c] = q.shift(); res.push({ t: r.bt.t, ...G.Battle.order(f, r, typeof c === 'function' ? c() : c) }); } G.Battle.step(f, r, dt); const got = G.Feed.take(); ev.push(...got); if (each && r.bt) each(r, got); }
  return { ev, res }; };
const sleepy = ms => { for (const m of ms) { m.hp = m.max = 1e6; m.stop = 1e9; } return ms; };
// 지점 이동: 그 점에 닿아 선다 (잠든 적이 멀리 있어도 쫓지 않는다 — HOLD초) → 그 뒤 AI로 (다가간다)
{ const B = boot(5), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN]]), p = r.party[0], [m] = sleepy(spawn(B, r, [['고블린 전사', 16, 9]])); p.x = 4; p.y = 7; let at = null, kept = true;
  const o = drive(B, f, r, { lead: p.merc.uid }, [[0.2, { move: { x: 9.3, y: 4.6 } }]], 16, r => { const d = Math.hypot(p.x - 9.3, p.y - 4.6); if (at == null && d <= 0.2) at = r.bt.t; if (at != null && r.bt.t < at + 4.5 && d > 0.2) kept = false; });
  const H = G.Battle.TUNE.ROUND; t('지점 이동: 명령이 받아지고 · 그 점(실수)에 0.2칸 안으로 닿는다', o.res[0].ok && at != null && at < 5, [o.res[0], at]);
  t('닿은 뒤 그 자리를 지키다가 (먼 적을 쫓지 않는다) · 시간이 지나면 AI로 돌아가 적에게 다가간다', kept && Math.hypot(p.x - m.x, p.y - m.y) < 2.2 && o.ev.some(e => e.k === 'swing' && e.id === p.bid), [kept, Math.hypot(p.x - m.x, p.y - m.y).toFixed(2), H]); }
// 벽 너머 지점: 칸 길 찾기로 돌아간다 · 길에 잠든 몸이 서 있으면 비켜 돌아 닿는다 (겹치지 않는다)
{ const B = boot(6), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN]]), p = r.party[0]; wall(r, col(9, [10])); p.x = 4; p.y = 4; sleepy(spawn(B, r, [['고블린 전사', 16, 3]])); let at = null;
  drive(B, f, r, { lead: p.merc.uid }, [[0, { move: { x: 12.4, y: 4 } }]], 15, r => { if (at == null && Math.hypot(p.x - 12.4, p.y - 4) <= 0.2) at = r.bt.t; });
  const B2 = boot(6), { f: f2, r: r2 } = world(B2, [['dragoon', 5, HUMAN]]), p2 = r2.party[0]; p2.x = 4; p2.y = 7; sleepy(spawn(B2, r2, [['오우거', 8, 7], ['고블린 전사', 16, 3]])); let at2 = null, lap = false;
  drive(B2, f2, r2, { lead: p2.merc.uid }, [[0, { move: { x: 12, y: 7 } }]], 10, r => { lap = lap || overlap(r); if (at2 == null && Math.hypot(p2.x - 12, p2.y - 7) <= 0.2) at2 = r.bt.t; });
  t('벽 너머 지점은 틈으로 돌아가 닿는다 · 길을 막은 몸은 비켜 돌아 닿는다 (겹치지 않는다)', at != null && at2 != null && !lap, [at, at2, lap]); }
// 적 지정: 가까운 적이 있어도 지정한 적에게 다가가 친다 · 그 적이 죽으면 AI로 (다른 적을 친다)
{ const B = boot(7), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN]]), p = r.party[0], [a, b] = sleepy(spawn(B, r, [['고블린 전사', 8, 7], ['고블린 전사', 14, 10]])); p.x = 6; p.y = 7; b.hp = 6;
  const o = drive(B, f, r, { lead: p.merc.uid }, [[0, () => ({ atk: b.bid })]], 20), sw = o.ev.filter(e => e.k === 'swing' && e.id === p.bid), dead = o.ev.findIndex(e => e.k === 'hit' && e.tg === b.bid && e.kill), i = o.ev.indexOf(sw.find(e => e.tg !== b.bid));
  t('적 지정: 지정한 적만 친다 · 그 적이 죽은 뒤에 AI로 다른 적', o.res[0].ok && sw.length > 1 && sw[0].tg === b.bid && dead >= 0 && i > dead && sw.slice(0, sw.findIndex(e => e.tg !== b.bid)).every(e => e.tg === b.bid), [o.res[0].ok, sw.map(e => e.tg === b.bid ? 'B' : 'A').join(''), dead, i]); }
// 스킬 명령: 쿨타임이 찼으면 그 자리에서 곧 나간다 (스킬 간격을 기다리지 않는다) · 쿨타임 중이면 거절 · 수동이면 AI가 그 영웅의 스킬을 쓰지 않는다
{ const go = (man, orders) => { const B = boot(8), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN], ['cleric', 5, HUMAN, 'cleric']]), c = r.party[1], [m] = sleepy(spawn(B, r, [['오우거', 12, 7]])); G.Guild.active = mm => (mm === c.merc ? ['sr_gbolt'] : []);
    const o = drive(B, f, r, { lead: c.merc.uid, man }, orders.map(([s, k]) => [s, k === 'gb' ? () => ({ sk: 'sr_gbolt', tg: m.bid }) : k]), 14); return { o, c, G, casts: o.ev.filter(e => e.k === 'cast' && e.id === c.bid) }; };
  const A = go(true, []), Bm = go(false, []), C = go(true, [[3, 'gb'], [3.5, 'gb']]);
  t('수동: 명령이 없으면 조종 영웅은 스킬을 안 쓴다 (자동이면 AI가 쓴다)', A.casts.length === 0 && Bm.casts.length > 0, [A.casts.length, Bm.casts.length]);
  const c0 = C.casts[0], hit = C.o.ev.find(e => e.k === 'hit' && e.id === C.c.bid);
  t('스킬 명령: 받아지고 0.7초 안에 나간다 · 쿨타임 중에 다시 넣으면 거절 (cd)', C.o.res[0].ok && !!c0 && c0.sk === 'sr_gbolt' && C.casts.length === 1 && C.o.res[1].ok === false && C.o.res[1].why === 'cd', [C.o.res, C.casts.length, hit && 1]);
  const at = (() => { const B = boot(8), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN], ['cleric', 5, HUMAN, 'cleric']]), c = r.party[1], [m] = sleepy(spawn(B, r, [['오우거', 12, 7]])); G.Guild.active = mm => (mm === c.merc ? ['sr_gbolt'] : []); let t0 = null, t1 = null; drive(B, f, r, { lead: c.merc.uid, man: true }, [[3, () => (t0 = r.bt.t, { sk: 'sr_gbolt', tg: m.bid })]], 6, (r, ev) => { if (t1 == null && ev.some(e => e.k === 'cast' && e.id === c.bid)) t1 = r.bt.t; }); return [t0, t1]; })();
  t('스킬 명령은 그 시점에 (명령 뒤 0.7초 안)', at[1] != null && at[1] - at[0] <= 0.7 + 1e-9, at); }
// 범위 스킬의 지점: 적 둘이 몰린 곳이 아니라 고른 지점(외딴 적 하나)에 떨어진다 — 사거리 밖이면 다가가서
{ const B = boot(9), G = B.G, { f, r } = world(B, [['dragoon', 9, HUMAN], ['cleric', 9, HUMAN, 'cleric']]), c = r.party[1], ms = sleepy(spawn(B, r, [['고블린 전사', 13, 3], ['고블린 전사', 13, 4], ['고블린 전사', 15, 10]])); G.Guild.active = mm => (mm === c.merc ? ['sp_flame_strike'] : []); c.x = 3; c.y = 7;
  let hurt = null, far = null; const o = drive(B, f, r, { lead: c.merc.uid, man: true }, [[0.5, { sk: 'sp_flame_strike', at: { x: 15, y: 10 } }]], 8, (r, ev) => { if (!hurt && ev.some(e => e.k === 'cast' && e.id === c.bid)) { hurt = ms.map(m => m.hp < m.max); far = Math.hypot(15 - c.x, 10 - c.y); } }), cs = o.ev.filter(e => e.k === 'cast' && e.id === c.bid);
  t('범위 지점: 고른 지점의 적만 맞는다 (몰린 둘은 안 맞는다) · 사거리 밖이면 다가가 사거리 안에서 쓴다', o.res[0].ok && cs.length === 1 && !!hurt && hurt[2] && !hurt[0] && !hurt[1] && far <= 6 + 1e-9 && far > 5, [o.res[0], cs.length, hurt, far]); }
// 아군 지정: 치유 스킬을 고른 동료에게 (가장 다친 동료가 아니어도 · 스스로 쓰는 문턱 아래가 아니어도)
{ const B = boot(10), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN], ['dragoon', 5, HUMAN], ['cleric', 5, HUMAN, 'cleric']]), [a, b, c] = r.party; sleepy(spawn(B, r, [['오우거', 16, 7]])); G.Guild.active = mm => (mm === c.merc ? ['sr_cure'] : []);
  a.hp = Math.round(a.max * 0.3); b.hp = Math.round(b.max * 0.8); b.x = c.x + 1; b.y = c.y; const ha = a.hp, hb = b.hp;
  const o = drive(B, f, r, { lead: c.merc.uid, man: true }, [[0.3, () => ({ sk: 'sr_cure', tg: b.bid })]], 3);
  t('아군 지정: 치유가 고른 동료에게 (더 다친 동료가 아니라)', o.res[0].ok && b.hp > hb && a.hp === ha && o.ev.some(e => e.k === 'cast' && e.sk === 'sr_cure'), [o.res[0], hb, b.hp, ha, a.hp]); }
// 주문 직업이 곁의 적을 무기로 치면 휘두름은 근접 (탄을 그리지 않는다) · 무기가 약하면 소마법 = 원거리
{ const go = strong => { const B = boot(12), G = B.G, { f, r } = world(B, [['cleric', 5, HUMAN, 'cleric']]), c = r.party[0], [m] = sleepy(spawn(B, r, [['고블린 전사', 7, 7]])); c.x = 6; c.y = 7; G.Guild.active = () => [];
    if (strong) G.Dnd.gearWeapon = () => ({ n: 9, d: 12, b: 9 }); const o = drive(B, f, r, { lead: null }, [], 4); return o.ev.filter(e => e.k === 'swing' && e.id === c.bid).map(e => e.ranged); };
  const a = go(true), b = go(false); t('주문 직업: 무기로 치는 휘두름은 원거리가 아니다 · 소마법은 원거리', a.length > 0 && a.every(v => !v) && b.length > 0 && b.every(v => v), [a.join(), b.join()]); }
// 아군 하나에게 거는 강화 (신앙의 방패 — 옛 스킬은 가장 다친 동료에게): 표적 종류가 아군이고 · 고른 동료에게 걸린다
{ const B = boot(10), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN], ['dragoon', 5, HUMAN], ['cleric', 5, HUMAN, 'cleric']]), [a, b, c] = r.party; sleepy(spawn(B, r, [['오우거', 16, 7]])); G.Guild.active = mm => (mm === c.merc ? ['sr_sof'] : []); G.Builds.slots = mm => (mm === c.merc ? ['sr_sof'] : []);
  a.hp = Math.round(a.max * 0.3); b.x = c.x + 1; b.y = c.y; let nd = null;
  const o = drive(B, f, r, { lead: c.merc.uid, man: true }, [[0.3, () => ({ sk: 'sr_sof', tg: b.bid })]], 3, r => { if (nd == null) nd = G.Battle.skills(r).find(s => s.k === 'sr_sof')?.need; });
  t('아군 강화: 표적 종류가 아군 · 고른 동료에게 걸린다 (더 다친 동료가 아니라)', nd === 'ally' && o.res[0].ok && !!G.Dnd.bon(b, 'sof') && !G.Dnd.bon(a, 'sof'), [nd, o.res[0], !!G.Dnd.bon(b, 'sof'), !!G.Dnd.bon(a, 'sof')]); }
// 표적을 고르는 중인 스킬 (화면이 G.Battle.reserve): 자동이어도 그동안 AI가 그 스킬을 쓰지 않는다
{ const go = rsv => { const B = boot(8), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN], ['cleric', 5, HUMAN, 'cleric']]), c = r.party[1]; sleepy(spawn(B, r, [['오우거', 12, 7]])); G.Guild.active = mm => (mm === c.merc ? ['sr_gbolt'] : []);
    const o = drive(B, f, r, { lead: c.merc.uid, man: false }, [], 14, r => { if (rsv) G.Battle.reserve(r, 'sr_gbolt'); }); return o.ev.filter(e => e.k === 'cast' && e.id === c.bid).length; };
  const n0 = go(false), n1 = go(true); t('고르는 중인 스킬은 AI가 쓰지 않는다 (자동)', n0 > 0 && n1 === 0, [n0, n1]); }
// 조종 영웅이 문턱에 들어도 명령이 된다 · 죽으면 명령은 거절되고 나머지는 AI로 끝까지 (문턱에서 다음 피해에 반드시 죽게 — 저항 0)
{ const B = boot(11), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN], ['dragoon', 5, HUMAN]]), [p, q] = r.party; spawn(B, r, GOB3); p.hp = 1; q.hp = q.max = 1e4; G.Battle.TUNE.DOOR.res = 0; let onDoor = null, onDead = null;
  const o = drive(B, f, r, { lead: p.merc.uid }, [[0, () => ({ atk: r.mons[0].bid })]], 120, r => { if (onDoor == null && p.door && !p.dead) { onDoor = G.Battle.order(f, r, { move: { x: 5, y: 5 } }).ok; G.Fantasy.hurtMember(f, r, p, 9999, null); } if (onDead == null && p.dead) onDead = G.Battle.order(f, r, { move: { x: 5, y: 5 } }).ok; }), dead = o.ev.findIndex(e => e.k === 'dead' && e.id === p.bid);
  G.Battle.TUNE.DOOR.res = 0.67;
  t('조종 영웅: 문턱에서도 명령이 된다 · 죽은 뒤에는 거절 · 나머지는 AI로 이긴다', onDoor === true && onDead === false && dead >= 0 && o.ev.slice(dead).some(e => e.k === 'swing' && e.id === q.bid) && o.ev.some(e => e.k === 'fightEnd' && e.win), [onDoor, onDead, dead]); }
// 명령을 풀면 AI로 (auto) · 파티에 없는 lead는 아무도 조종하지 않는다
{ const B = boot(12), G = B.G, { f, r } = world(B, [['dragoon', 5, HUMAN]]), p = r.party[0]; sleepy(spawn(B, r, [['고블린 전사', 14, 7]])); p.x = 4; p.y = 7;
  const o = drive(B, f, r, { lead: p.merc.uid }, [[0, { move: { x: 4, y: 3 } }], [0.5, { auto: true }]], 10), x = G.Battle.order(f, r, { move: { x: 5, y: 5 } });
  const B3 = boot(12), { f: f3, r: r3 } = world(B3, [['dragoon', 5, HUMAN]]); sleepy(spawn(B3, r3, [['고블린 전사', 14, 7]])); B3.G.Battle.begin(f3, r3, { lead: 12345 });
  t('auto로 명령을 풀면 AI가 적에게 다가간다 · 없는 영웅을 고르면 조종 없음', o.res[1].ok && o.ev.some(e => e.k === 'swing' && e.id === p.bid) && B3.G.Battle.lead(r3) === null && B3.G.Battle.order(f3, r3, { move: { x: 5, y: 5 } }).ok === false, [o.res, x]); }

console.log(`battle_rules: 통과 ${ok} · 실패 ${bad}`);
process.exit(bad ? 1 : 0);
