'use strict';
// 실시간 전투 루프 (js/game/battle.js): node test/battle_rules.js — 화면 없이 전투 하나가 끝까지 도나 · 같은 씨앗이면 같은가 · 휘두름 주기(공격 횟수 × 공격 속도) · 걷는 빠르기 · 한 칸에 한 몸 · 쿨타임 시계 · 사건 · 다음 무리 · 쓰러짐
//   SRD 차례 기반 장치의 번역 (2단계): 기회 공격 · 6초 창(암습) · 맥박(지속 피해 · 재생) · 전설 행동 · 선제 · 기습 · 소환수 · 몬스터 특수 행동 · 거리 유지 · 스킬 피해의 마법 무기
//   2026-11-30: 무기별 공격 속도 · 계열 스킬 표기(든 무기의 피해 범위 = 실제 피해 식) · 계열 패시브 열 개 (칸에 들면 발동)
const { boot, world, spawn, run } = require('./_battle.js');
let ok = 0, bad = 0; const t = (name, v, extra = '') => { if (v) ok++; else { bad++; console.log('  실패:', name, extra); } };
const GOB3 = [['고블린 전사', 14, 5], ['고블린 전사', 14, 7], ['고블린 전사', 14, 9]];
const near = (a, b, e) => Math.abs(a - b) <= e + 1e-9;
// 한 칸에 두 몸이 있나 (살아 있는 몸끼리)
const overlap = r => { const s = new Set(); for (const e of r.party.filter(p => !p.dead).concat(r.mons.filter(o => o.hp > 0))) { const k = e.x + ',' + e.y; if (s.has(k) || e.x !== Math.round(e.x) || e.y !== Math.round(e.y)) return true; s.add(k); } return false; };

// 고블린 전사 셋 대 5레벨 파이터 · 클레릭
const fight = seed => { const B = boot(seed), { f, r } = world(B); spawn(B, r, GOB3); const c0 = B.G.Res.clock; let lap = false; const o = run(B, f, r, { each: r => { lap = lap || overlap(r); } }); return { B, f, r, o, lap, clock: B.G.Res.clock - c0, hp: r.party.map(p => p.hp).join() + '|' + r.mons.map(m => m.hp).join() }; };
{ const a = fight(7), b = fight(7), c = fight(8), ks = new Set(a.o.ev.map(e => e.k));
  t('고블린 전사 셋 대 5레벨 파이터 · 클레릭: 이기고 끝난다', a.o.win && !a.o.timeout && a.r.mons.every(m => m.hp <= 0), [a.o.win, a.o.t, a.o.timeout]);
  t('끝난 뒤 rt.turn · rt.bt는 null', a.r.turn === null && a.r.bt === null);
  t('같은 씨앗이면 걸린 시간 · 남은 체력이 글자 그대로 같다', String(a.o.t) === String(b.o.t) && a.hp === b.hp && a.o.ev.length === b.o.ev.length, [a.o.t, b.o.t, a.hp, b.hp]);
  t('씨앗이 다르면 다른 전투', String(a.o.t) !== String(c.o.t) || a.hp !== c.hp, [a.o.t, c.o.t]);
  t('매 틱 한 칸에 두 몸이 없다 · 모두 정수 칸', !a.lap && !c.lap);
  t('쿨타임 시계(G.Res.clock)가 t / 6만큼 늘었다', near(a.clock, a.o.t / 6, 1e-6), [a.clock, a.o.t / 6]);
  t('사건: fight · step · swing · hit · cast · fightEnd', ['fight', 'step', 'swing', 'hit', 'cast', 'fightEnd'].every(k => ks.has(k)), [...ks].join());
  t('사건에는 숫자 · id만 (몸 객체가 실리지 않는다)', a.o.ev.every(e => Object.values(e).every(v => v === null || typeof v !== 'object')));
  { const sw = a.o.ev.filter(e => e.k === 'swing').length, hit = a.o.ev.filter(e => e.k === 'hit').length; t('모은 휘두름은 판정되거나 취소된다 (hit ≤ swing)', hit > 0 && hit <= sw, [sw, hit]); } }

// 다섯 대 여섯: 붐비는 방에서도 겹치지 않는다
{ const B = boot(3), { f, r } = world(B, [['dragoon', 5], ['barbarian', 5], ['rogue', 5], ['cleric', 5], ['mage', 5]]); spawn(B, r, [0, 1, 2, 3, 4, 5].map(i => [i % 2 ? '홉고블린' : '고블린 전사', 13 + (i % 2) * 2, 3 + i * 1.6 | 0])); let lap = false;
  const o = run(B, f, r, { each: r => { lap = lap || overlap(r); } });
  t('다섯 대 여섯: 끝나고 · 겹치지 않는다', !o.timeout && !lap, [o.win, o.t, o.timeout, lap]); }

// 옛 규칙이 몸을 칸 밖으로 옮겨도(몽크의 바람의 발걸음 sr_wind — 적 곁 0.8칸으로 붙는다) 그 틱 안에 다시 칸 위에 선다
{ const B = boot(1), { f, r } = world(B, [['monk', 5, null, 'monk'], ['cleric', 5]]); spawn(B, r, GOB3.concat([['홉고블린', 16, 6], ['홉고블린', 16, 8]])); let lap = false;
  const o = run(B, f, r, { each: r => { lap = lap || overlap(r); } });
  t('칸 밖으로 옮기는 기술을 써도 모두 정수 칸', o.ev.some(e => e.k === 'cast' && e.sk === 'sr_wind') && !lap && !o.timeout, [lap, o.ev.filter(e => e.k === 'cast').map(e => e.sk).join()]); }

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

// 걷는 빠르기: 이동력 6칸 = 초당 2칸. 여섯 걸음 떨어진 (잠든) 허수아비에 3.0초 ± 1틱에 붙는다
{ const { B, G, f, r, m, p } = dummy(null, 13), dt = G.Battle.TUNE.TICK; let at = null, lap = false;
  const o = run(B, f, r, { maxT: 6, each: (r, got) => { lap = lap || overlap(r); if (at == null && got.some(e => e.k === 'swing' && e.id === p.bid)) at = r.bt.t - dt; } }), st = o.ev.filter(e => e.k === 'step' && e.id === p.bid);
  t('이동력 6 · 여섯 걸음 · 걸음마다 0.5초', G.Battle.moveOf(p) === 6 && st.length === 6 && st.every(e => near(e.dur, 0.5, 1e-9) && Math.hypot(e.x1 - e.x0, e.y1 - e.y0) < 1.5), [G.Battle.moveOf(p), st.length]);
  t('6칸 밖에서 3.0초 ± 1틱에 붙어 휘두른다', at != null && near(at, 3, dt) && Math.hypot(p.x - m.x, p.y - m.y) < 1.5 && !lap, at); }

// 다음 무리: 적이 다 쓰러지면 고리(G.Battle.refill)가 세운 무리와 이어 싸운다
{ const B = boot(5), G = B.G, { f, r } = world(B); spawn(B, r, GOB3.slice(0, 1)); let left = 1;
  G.Battle.refill = (f, rt) => { if (!left) return false; left--; spawn(B, rt, GOB3.slice(1)); return true; };
  const o = run(B, f, r), wv = o.ev.filter(e => e.k === 'wave'); G.Battle.refill = null;
  t('다음 무리가 들어와 끝까지 싸운다 · wave 사건', o.win && wv.length === 1 && wv[0].i === 2 && wv[0].n === 2 && r.mons.every(m => m.hp <= 0), JSON.stringify(wv)); }

// 쓰러짐: 그 전투에서 빠질 뿐 — 옛 엔진의 묻기 · 사망 내성 · 내보내기로 들어가지 않는다
{ const B = boot(2), G = B.G, { f, r } = world(B, [['dragoon', 1], ['cleric', 1]]), uids = r.party.map(p => p.merc.uid).join(); spawn(B, r, [['오우거', 12, 5], ['오우거', 12, 7], ['오우거', 12, 9]]);
  const o = run(B, f, r), dn = o.ev.filter(e => e.k === 'down');
  t('전멸: 지고 끝난다 · rt.turn은 null', !o.win && !o.timeout && r.turn === null, [o.win, o.t, o.timeout]);
  t('쓰러진 영웅은 누울 뿐: 묻지 않고 · 사망 내성 없이 · 파티에 그대로', !r.ask && r.party.every(p => p.dead && !p.dying) && r.party.map(p => p.merc.uid).join() === uids && dn.length === 2 && !(f.fallen || []).length, [!!r.ask, dn.length, (f.fallen || []).length]); }

// ── 2단계: SRD 차례 기반 장치의 번역 ──
// 한 사람 대 체력 큰 상대 (스킬 없이 · 피해 주사위는 평균으로 고정 — 크기를 숫자 그대로 본다). mons = [[이름, x, y, 덮어쓸 것], …]
const duel = (seed, hero, mons, o = {}) => { const B = boot(seed), G = B.G, { f, r } = world(B, [hero]), ms = spawn(B, r, mons), p = r.party[0]; ms.forEach((m, i) => Object.assign(m, { hp: 1e6, max: 1e6 }, mons[i][3])); if (o.tough) p.hp = p.max = 1e6; G.Guild.active = () => []; G.Dnd.rollK = () => 1; return { B, G, f, r, p, ms, m: ms[0], S: G.Battle.TUNE.S, R: G.Battle.TUNE.ROUND }; };
const tAt = r => Math.round((r.bt.t - 0.05) * 100) / 100; // 그 틱이 시작된 시각

// 기회 공격: 곁에 붙어 있던 원거리 적 둘이 같은 틱에 물러난다 — 파이터는 하나만 치고, 그 뒤로도 ROUND에 한 번. 크기는 쪼개지 않은 SRD 공격 하나 (평균 그대로)
{ const { B, G, f, r, p, R } = duel(21, ['dragoon', 5, { sp: 'human' }], [['산적', 7, 6, { role: 'artillery' }], ['산적', 7, 8, { role: 'artillery' }]], { tough: true }), size = [], at = [];
  const h0 = G.Fantasy.hurt; G.Fantasy.hurt = function (f, rt, m, d, src) { const q = G.Turn.rec && G.Turn.rec[G.Turn.rec.length - 1]; if (G.Turn.oa && q && q.hit) size.push(d); return h0.apply(this, arguments); }; // 맞힌 것만 (빗나가도 들어가는 「스침」은 뺀다)
  let left0 = 0; run(B, f, r, { maxT: 40, each: (r, got) => { for (const e of got) { if (e.k === 'hit' && e.oa && e.id === p.bid) at.push(tAt(r)); if (e.k === 'step' && e.id !== p.bid && tAt(r) < 0.1) left0++; } } });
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
  const o = run(B, f, r, { maxT: 60, each: r => { if (!w) w = G.Lines.wolf(f, r, r.party[0], 100); const s = new Set(); for (const e of r.party.filter(p => !p.dead).concat(r.mons.filter(m => m.hp > 0), G.Sum.alive(r))) { const k = e.x + ',' + e.y; if (s.has(k)) lap = true; s.add(k); } } });
  const mine = o.ev.filter(e => e.id === w.bid), n = k => mine.filter(e => e.k === k).length;
  t('소환수가 걸어가 휘두른다 · 겹치지 않는다', n('step') > 0 && n('swing') > 0 && n('hit') > 0 && n('hit') <= n('swing') && !lap && !o.timeout, [n('step'), n('swing'), n('hit'), lap]); }

// 몬스터 특수 행동: 숨결을 쓴 맥박 뒤에는 평타가 ACT_GAP만큼 쉰다 (주기는 1초)
{ const { B, G, f, r, p, m } = duel(9, ['dragoon', 5, { sp: 'human' }], [['붉은 새끼 용', 7, 7]], { tough: true }), sw = []; let at = null;
  run(B, f, r, { maxT: 12, each: (r, got) => { if (at == null && m._use && m._use.rech['Fire Breath'] === false) at = tAt(r); for (const e of got) if (e.k === 'swing' && e.id === m.bid) sw.push(tAt(r)); } });
  const next = sw.find(v => v > at), prev = sw.filter(v => v <= at).pop();
  t('특수 행동을 쓴 몬스터의 다음 평타가 늦어진다', at != null && near(G.Battle.period(m, p), 1, 1e-9) && next - at >= G.Battle.TUNE.ACT_GAP - 1e-6 && next - prev > 3, [at, prev, next]); }

// 거리 유지: 붙는 근접 적을 피해 자리를 옮기되(ROUND에 한 번, 길을 정해 끝까지) 같은 두 칸 사이를 오가지 않고, 그사이에도 쏜다
{ const { B, G, f, r, p } = duel(3, ['archer', 5, { sp: 'human' }], [['오우거', 8, 7]], { tough: true });
  const o = run(B, f, r, { maxT: 30 }), c = o.ev.filter(e => e.k === 'step' && e.id === p.bid).map(e => e.x1 + ',' + e.y1), sw = o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length;
  t('원거리 영웅이 30초 동안 같은 두 칸 사이를 오가지 않는다 · 쏠 시간이 남는다', G.Tactics.of(p).pos === 'kite' && c.length >= 4 && !c.some((v, i) => i >= 2 && v === c[i - 2]) && sw >= 20, [c.length, sw, c.join(' ')]); }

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

console.log(`battle_rules: 통과 ${ok} · 실패 ${bad}`);
process.exit(bad ? 1 : 0);
