'use strict';
// 실시간 전투 루프 (js/game/battle.js): node test/battle_rules.js — 화면 없이 전투 하나가 끝까지 도나 · 같은 씨앗이면 같은가 · 휘두름 주기(공격 횟수 × 공격 속도) · 걷는 빠르기 · 한 칸에 한 몸 · 쿨타임 시계 · 사건 · 다음 무리 · 쓰러짐
//   SRD 차례 기반 장치의 번역 (2단계): 기회 공격 · 6초 창(암습) · 맥박(지속 피해 · 재생) · 전설 행동 · 선제 · 기습 · 소환수 · 몬스터 특수 행동 · 거리 유지 · 스킬 피해의 마법 무기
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
{ const B = boot(1), { f, r } = world(B, [['monk', 5], ['cleric', 5]]); spawn(B, r, GOB3.concat([['홉고블린', 16, 6], ['홉고블린', 16, 8]])); let lap = false;
  const o = run(B, f, r, { each: r => { lap = lap || overlap(r); } });
  t('칸 밖으로 옮기는 기술을 써도 모두 정수 칸', o.ev.some(e => e.k === 'cast' && e.sk === 'sr_wind') && !lap && !o.timeout, [lap, o.ev.filter(e => e.k === 'cast').map(e => e.sk).join()]); }

// 휘두름 주기: 체력 1만짜리 (잠든) 허수아비 곁에서 30초 (스킬 없이). 5레벨 파이터 = 추가 공격 2 → 주기 6 / (3 × 2) = 1초
const dummy = (buff, at = 7) => { const B = boot(11), G = B.G, { f, r } = world(B, [['dragoon', 5, { sp: 'human' }]]), [m] = spawn(B, r, [['고블린 전사', at, 7]]), p = r.party[0]; m.hp = m.max = 10000; m.stop = 1e9; G.Guild.active = () => []; if (buff) G.Dnd.buff(p, 'test', 1e9, buff); return { B, G, f, r, m, p }; };
{ const { B, G, f, r, p } = dummy(null), o = run(B, f, r, { maxT: 30 }), n = o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length;
  t('5레벨 파이터: 30초에 휘두름 30 ± 1번', Math.abs(n - 30) <= 1 && near(G.Battle.period(p, r.mons[0]), 1, 1e-9), n);
  t('휘두름마다 판정 하나 (모으기 0.3초 뒤)', o.ev.filter(e => e.k === 'hit' && e.id === p.bid).length >= n - 1); }
{ const { B, G, f, r, p } = dummy({ aspd: 0.5 }), o = run(B, f, r, { maxT: 30 }), n = o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length;
  t('공격 속도 +0.5: 30초에 45 ± 1번', Math.abs(n - 45) <= 1 && near(G.Battle.aspd(p), 1.5, 1e-9), n); }
{ const { G, r, p } = dummy({ aspd: 9 }); t('주기의 바닥 0.4초', near(G.Battle.period(p, r.mons[0]), G.Battle.TUNE.ATK_MIN, 1e-9), G.Battle.period(p, r.mons[0])); }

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
{ const B = boot(1), G = B.G, { f, r } = world(B, [['dragoon', 9], ['barbarian', 9], ['rogue', 9]]), [m] = spawn(B, r, [['트롤', 12, 7]]); let torch = 0, stood = 0, bare = 0, was = false;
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

console.log(`battle_rules: 통과 ${ok} · 실패 ${bad}`);
process.exit(bad ? 1 : 0);
