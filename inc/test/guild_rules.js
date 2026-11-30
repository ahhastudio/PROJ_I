'use strict';
// 길드 시설 · 층 클리어 3택 1 · 파견 (js/game/dive.js TREE · BRANCH, js/game/hall.js): node test/guild_rules.js
const { boot } = require('./_battle.js');
let ok = 0, bad = 0; const t = (name, v, extra = '') => { if (v) ok++; else { bad++; console.log('  실패:', name, extra); } };
const B = boot(3), G = B.G, D = G.Dive, H = G.Hall; D.hook(); G.newState();
const f0 = () => G.S.w.fantasy;
const save = (heroes = [['dragoon', 3], ['cleric', 3]], deep = 3) => { const s = D.fresh(); s.roster = {}; s.start2 = null; s.deep = deep; s.party = heroes.map(([c, lv, star]) => D.addHero(s, D.member(f0(), c, lv, B.ctx.Math.random, null, star || null))); return s; };

// ── 시설 ──
{ const s = save(); s.gold = 0;
  t('시설 다섯 · 줄마다 시설이 있다 · 횃불 · 배속 줄은 없다', D.BRANCH.map(b => b.n).join() === '보급소,선술집,훈련장,파견소,창고' && D.TREE.every(x => D.BRANCH.some(b => b.id === x.br)) && !D.TREE.some(x => x.id === 'torch' || x.id === 'spd'));
  t('금화가 없으면 못 산다', !D.buy(s, 'stash') && D.step(s, 'stash') === 0);
  s.gold = 1000; const c = D.cost(s, 'stash'); t('사면 금화가 빠지고 단계가 오른다', D.buy(s, 'stash') && s.gold === 1000 - c && D.step(s, 'stash') === 1 && D.facLv(s, 'store') === 1);
  s.gold = 1e6; while (D.buy(s, 'stash')); t('상한: 다 사면 더 못 산다 · 값은 null', D.step(s, 'stash') === D.TREE.find(x => x.id === 'stash').cost.length && D.cost(s, 'stash') == null && !D.buy(s, 'stash'));
  t('창고: 칸이 는다 (20 + 10 × 단계)', D.stashCap(s) === D.STASH_CAP + D.STASH_STEP * 3 && D.stashCap(D.fresh()) === D.STASH_CAP);
  const s2 = save(); s2.stash = Array(D.STASH_CAP).fill(0).map((_, i) => ({ n: 'x' + i, gold: 1 })); t('창고가 차도 시설로 넓히면 들어간다', D.stashPut(s2, { n: 'y', gold: 5 }) === 5 && (s2.up.stash = 1, D.stashPut(s2, { n: 'y', gold: 5 }) === 0));
  const s3 = save([['dragoon', 9]]); const lv0 = D.newLv(s3); s3.up.train = 2; t('훈련장: 신입 최소 레벨 = 1 + 2 × 단계 (명단 최고 − 2보다 낮으면)', lv0 === 7 && D.newLv(s3) === 7 && (s3.up.train = 3, s3.roster = {}, D.newLv(s3) === 7) && (s3.up.train = 1, D.newLv(s3) === 3));
  const s4 = save(); s4.gold = 1e5; D.post(s4, 0, false, B.ctx.Math.random); const n0 = s4.board.list.length; s4.up.tav_n = 2; D.post(s4, 0, true, B.ctx.Math.random);
  t('선술집: 지원자 수 (+1 · 10명 공고는 +2)', n0 === D.SMALL_N && s4.board.list.length === D.BIG_N + 4, [n0, s4.board.list.length]);
  const p0 = D.luck(D.BOARD[0].p, 0), p3 = D.luck(D.BOARD[0].p, 3), px = D.luck(D.BOARD[2].p, 3), hi = p => p.slice(2).reduce((a, b) => a + b, 0);
  t('선술집: 높은 성급 확률이 오른다 · 합은 100 · 음수 없음', hi(p3) > hi(p0) && [p0, p3, px].every(p => p.reduce((a, b) => a + b, 0) === 100 && p.every(v => v >= 0)), JSON.stringify([p0, p3, px]));
  t('파견소: 칸 = 1 + 단계', H.slots(D.fresh()) === 1 && (s4.up.disp = 2, H.slots(s4) === 3));
  t('배속은 처음부터 셋', D.speeds(D.fresh()).join() === '2,4,8');
  const tot = D.total(); t('시설 합계 = 줄마다 값의 합 (유한)', tot === D.TREE.reduce((a, x) => a + x.cost.reduce((p, q) => p + q, 0), 0) && tot > 0);
}
// ── 옛 저장 ──
{ const o = D.load(JSON.stringify({ v: 3, gold: 10, up: { torch: 2, spd: 2, camp: 1, bag: 2 }, bag: { torch: 2, camp: 3 } }));
  t('옛 저장: 횃불 단계 · 횃불 수는 버리고 · 배속 단계는 금화로 돌려주고 · 야영 물자 · 가방 칸 단계는 이어진다', o.up.torch == null && o.bag.torch == null && o.up.spd == null && o.gold === 10 + 30 + 400 && o.up.camp === 1 && o.up.bag === 2 && o.bag.camp === 3, JSON.stringify([o.up, o.bag, o.gold]));
  const o2 = D.load(D.dump(o)); t('두 번 읽어도 두 번 돌려주지 않는다', o2.gold === o.gold); }
// ── 층 클리어 3택 1 ──
{ const s = save(), bodies = s => Object.values(s.roster).map(h => ({ merc: h.m })); s.gold = 0; const P = H.clearOffer(s, 2, B.ctx.Math.random, f0(), bodies(s));
  t('셋: 명단 경험치 · 금화 · 장비 — 시설 단계는 없다', P.opts.length === 3 && P.opts.map(o => o.k).sort().join() === 'gear,gold,xp' && s.clearPick === P, JSON.stringify(P.opts.map(o => o.k)));
  const ge = P.opts.find(o => o.k === 'gear'); t('장비 = 우두머리 보상 급 (등급 2 이상)', ge.r >= Math.min(4, D.TUNE.PICK.UP.boss), ge.r);
  const n0 = (s.stash || []).length, up0 = JSON.stringify(s.up); H.clearTake(s, P.opts.indexOf(ge));
  t('장비를 고르면 창고로 · 고르면 사라진다 · 시설은 그대로', (s.stash || []).length === n0 + 1 && s.stash.some(e => e.n === ge.e.n) && s.clearPick == null && JSON.stringify(s.up) === up0);
  let noUp = true; for (let k = 0; k < 20; k++) if (H.clearOffer(save(), 1 + (k % 9), B.ctx.Math.random, f0(), bodies(s)).opts.some(o => o.k === 'up')) noUp = false; t('스무 번 내도 시설 단계는 없다', noUp);
  const s2 = save(); const P2 = H.clearOffer(s2, 5);
  t('세계가 없으면 경험치 · 금화', P2.opts.length === 2 && P2.opts.every(o => o.k === 'xp' || o.k === 'gold'));
  const g = P2.opts.find(o => o.k === 'gold'); H.clearTake(s2, P2.opts.indexOf(g)); t('금화를 고르면 들어온다', s2.gold === g.n && g.n > 0);
  const s3 = save([['dragoon', 3], ['cleric', 3]]), xs = Object.values(s3.roster).map(h => h.m.xp || 0); H.clearOffer(s3, 3); H.clearTake(s3, s3.clearPick.opts.findIndex(o => o.k === 'xp'));
  t('경험치를 고르면 명단 전원이 오른다', Object.values(s3.roster).every((h, j) => (h.m.xp || 0) > xs[j] || h.m.lv > 3)); }
// ── 파견 ──
{ const s = save([['dragoon', 3], ['cleric', 3], ['rogue', 3]], 3), [a, b, c] = Object.keys(s.roster), now = 1e12;
  t('보낼 수 있나: 깬 층만 · 칸 · 인원', H.can(s, 0, [a], 4) === '층' && H.can(s, 1, [a], 1) === '칸' && H.can(s, 0, [], 1) === '인원' && H.can(s, 0, [a, b], 2) === true);
  const d = H.send(s, 0, [a], 2, now, 77);
  t('파견 중인 영웅은 파티에서 빠지고 다시 넣을 수 없다', !!d && !D.team(s).includes(a) && (D.toggle(s, a), !D.team(s).includes(a)) && H.can(s, 0, [b], 1) === '칸');
  t('계승에도 못 쓴다', D.inheritOpts(s, a).length === 0);
  // 같은 씨앗 = 같은 결과 (사이에 다른 판을 돌려도)
  const J = H.job(s, [b, c], 2), r1 = H.sim(J, 5), r2 = H.sim(J, 6), r3 = H.sim(J, 5);
  t('같은 씨앗이면 같은 결과 (사이에 다른 판)', JSON.stringify(r1) === JSON.stringify(r3), [r1.t, r3.t]);
  // 실제 G.Battle 전투
  let begins = 0, steps = 0; const b0 = G.Battle.begin, s0 = G.Battle.step; G.Battle.begin = function () { begins++; return b0.apply(this, arguments); }; G.Battle.step = function () { steps++; return s0.apply(this, arguments); };
  const r4 = H.sim(J, 9); G.Battle.begin = b0; G.Battle.step = s0;
  t('시뮬레이션이 실제 G.Battle 전투를 돈다 (경로의 전투 방마다 begin · 틱마다 step)', begins === r4.fights && begins >= 2 && steps > 100 && r4.t > 10, [begins, steps, r4.fights, r4.t]);
  t('성공 = 우두머리 처치 · 경험치 · 금화', r1.ok && r1.wins === r1.fights && r1.gold > 0 && Object.values(r1.heroes).every(h => h.xp > 0 && !h.dead), JSON.stringify(r1.heroes));
  // 결과 비공개 · 공개
  H.setRes(s, 0, 77, H.sim(d.job, 77)); const v = H.view(s, 0, now + 1000);
  t('타이머 전에는 결과를 주지 않고 공개도 안 된다', !v.done && v.res === undefined && v.left > 0 && H.reveal(s, 0, now + 1000) === null && H.due(s, now + 1000).length === 0);
  const lv0 = s.roster[a].m.lv, xp0 = D.totalXp(s.roster[a].m), g0 = s.gold, card = H.reveal(s, 0, d.t1);
  t('시간이 되면 공개: 금화 · 경험치 · 칸이 빈다 · 결과 카드', !!card && card.ok === d.res.ok && s.gold >= g0 + d.res.gold && (s.roster[a].m.lv > lv0 || D.totalXp(s.roster[a].m) > xp0) && H.list(s)[0] === null && s.dispRep.length === 1 && D.team(s).includes(a) === false && !D.away(s).has(a), JSON.stringify(card && { ...card, heroes: card.heroes.map(h => [h.lv0, h.lv1, h.dead]) }));
  t('장비는 창고로', (s.stash || []).length === d.res.gear.length || s.gold > g0 + d.res.gold);
}
// 사망: 약한 영웅 · 어려운 층
{ let s = null, r = null, seed = 0; for (seed = 1; seed < 20; seed++) { s = save([['mage', 1, 1], ['rogue', 1, 1]], 4); r = H.sim(H.job(s, Object.keys(s.roster), 4), seed); if (Object.values(r.heroes).some(h => h.dead)) break; }
  const ids = Object.keys(s.roster), dead = ids.filter(h => r.heroes[h].dead), now = 5e11;
  t('어려운 층에 약한 영웅: 죽는 판이 있다 (쓰러진 방이 적힌다)', dead.length > 0 && dead.every(h => r.died[h] != null), seed);
  const d = H.send(s, 0, ids, 4, now, seed); H.setRes(s, 0, seed, r); const n0 = (s.fallen || []).length; H.reveal(s, 0, d.t1);
  t('사망이 실제로 반영된다: 명단에서 사라지고 묘비 (층 = 파견 층) · 장비는 쓰러진 방 바닥', dead.every(h => !s.roster[h]) && (s.fallen || []).length === n0 + dead.length && s.fallen.slice(-dead.length).every(f => f.floor === 4) && (s.drops?.[4] || []).some(q => q.items.length), JSON.stringify(s.drops?.[4]?.map(q => [q.room, q.items.length])));
  if (!ids.some(h => s.roster[h])) t('명단이 비면 신참 둘 자리 (start2)', Array.isArray(s.start2) && s.start2.length === 2); }
// 확률
{ const s = save([['dragoon', 2], ['cleric', 2]], 2), J = H.job(s, Object.keys(s.roster), 2), E = H.est(J, 4, 100);
  t('확률: 판 수만큼 돌고 0~100%', E.n === 4 && E.ok >= 0 && E.ok <= 100 && Object.keys(E.dead).length === 2 && Object.values(E.dead).every(p => p >= 0 && p <= 100), JSON.stringify(E));
  const rs = [0, 1, 2, 3].map(i => H.sim(J, 100 + i)); t('확률 = 같은 씨앗 판들의 성공 비율', E.ok === Math.round(100 * rs.filter(q => q.ok).length / 4)); }
// 메인 스레드에서 조금씩 (대체 길): 바깥 세계를 그대로 두고 같은 결과
{ const s = save([['dragoon', 2], ['cleric', 2]], 2), J = H.job(s, Object.keys(s.roster), 1), want = H.sim(J, 31), S0 = G.S, run = H.runner(J, 31); let out = null, n = 0; while (!(out = run.step(1)) && n < 1e5) { n++; if (G.S !== S0) break; }
  t('나눠 돌려도 같은 결과 · 그 사이 바깥 세계(G.S)는 그대로', JSON.stringify(out) === JSON.stringify(want) && G.S === S0 && n > 2, n); }
console.log(`guild_rules: 통과 ${ok} · 실패 ${bad}`);
process.exit(bad ? 1 : 0);
