'use strict';
// 실시간 전투 루프 (js/game/battle.js): node test/battle_rules.js — 화면 없이 전투 하나가 끝까지 도나 · 같은 씨앗이면 같은가 · 휘두름 주기(공격 횟수 × 공격 속도) · 걷는 빠르기 · 한 칸에 한 몸 · 쿨타임 시계 · 사건 · 다음 무리 · 쓰러짐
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

// 휘두름 주기: 체력 1만짜리 허수아비 곁에서 30초 (스킬 없이). 5레벨 파이터 = 추가 공격 2 → 주기 6 / (3 × 2) = 1초
const dummy = (buff, at = 7) => { const B = boot(11), G = B.G, { f, r } = world(B, [['dragoon', 5, { sp: 'human' }]]), [m] = spawn(B, r, [['고블린 전사', at, 7]]), p = r.party[0]; m.hp = m.max = 10000; G.Guild.active = () => []; if (buff) G.Dnd.buff(p, 'test', 1e9, buff); return { B, G, f, r, m, p }; };
{ const { B, G, f, r, p } = dummy(null), o = run(B, f, r, { maxT: 30 }), n = o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length;
  t('5레벨 파이터: 30초에 휘두름 30 ± 1번', Math.abs(n - 30) <= 1 && near(G.Battle.period(p, r.mons[0]), 1, 1e-9), n);
  t('휘두름마다 판정 하나 (모으기 0.3초 뒤)', o.ev.filter(e => e.k === 'hit' && e.id === p.bid).length >= n - 1); }
{ const { B, G, f, r, p } = dummy({ aspd: 0.5 }), o = run(B, f, r, { maxT: 30 }), n = o.ev.filter(e => e.k === 'swing' && e.id === p.bid).length;
  t('공격 속도 +0.5: 30초에 45 ± 1번', Math.abs(n - 45) <= 1 && near(G.Battle.aspd(p), 1.5, 1e-9), n); }
{ const { G, r, p } = dummy({ aspd: 9 }); t('주기의 바닥 0.4초', near(G.Battle.period(p, r.mons[0]), G.Battle.TUNE.ATK_MIN, 1e-9), G.Battle.period(p, r.mons[0])); }

// 걷는 빠르기: 이동력 6칸 = 초당 2칸. 여섯 걸음 떨어진 (잠든) 허수아비에 3.0초 ± 1틱에 붙는다
{ const { B, G, f, r, m, p } = dummy(null, 13), dt = G.Battle.TUNE.TICK; m.stop = 1e9; let at = null, lap = false;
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

console.log(`battle_rules: 통과 ${ok} · 실패 ${bad}`);
process.exit(bad ? 1 : 0);
