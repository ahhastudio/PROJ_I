'use strict';
// 실시간 전투 길이 재기 (화면 없이): node test/battle_lab.js <층> <fight|elite|boss> [판 수 = 50] [파티]
//   판마다 그 층의 탐사 지도(씨앗을 바꿔 가며)에서 그 종류의 방 하나를 골라, 원정처럼 무리로 나눠(G.Dive.waves) 차례로 들여보내며 G.Battle로 끝까지 돌린다. _rules가 아니라서 run_all에 들지 않는다.
//   파티: 직업[:레벨[:빌드[:성급]]]을 쉼표로 (예: dragoon:5:fighter_shield,cleric:5,paladin:1:paladin_shield:3). 없으면 그 층의 자리 수(= 층 수, 둘 ~ 다섯)만큼 기본 차례로 · 레벨 = 층.
//     빌드를 적으면 원정의 실제 영웅이다 (계열 빌드 · 칸 = 성급 + 1개). 성급이 없으면 레벨에 맞춘 성급 · 레벨은 성급 × 4를 넘지 못한다
//   환경 변수: TUNE="S=2 SK_GAP=4" 처럼 G.Battle.TUNE을 덮어쓴다 · SEED=n (기본 1)
// 열: 승률 · 시간(초) 평균 / 최소 / 최대 · 영웅별 휘두름 수(판 평균)의 최소와 영웅마다 · 영웅당 시전 수 · 스킬 피해 몫(기본 공격의 hit 사건에 잡히지 않은 영웅 피해) · 잃은 체력 · 치유 ÷ 받은 피해
//     · 판당 쓰러짐(down) · 일으킴(up — 치유 · 물약 · 사망 내성 20) · 사망(전투가 끝났을 때 누워 있는 영웅 = 그 판의 사망자. 괄호 = 그 가운데 전투 중 사망 내성 실패 셋으로 죽은 수 dead)
//     잃은 체력 · 치유는 전투가 끝난 순간까지 — 전투 뒤처리(G.Res.afterFight: 층에 한 번 짧은 휴식 · 싸운 뒤 치유)로 돌아온 몫은 「전투 뒤 회복」 열에 따로 (최대 체력 대비)
// 둘째 줄 (영웅마다): 걷는 시간 ÷ 전투 시간 · 판당 헛모으기(모았다가 판정 없이 취소된 휘두름) · 판당 받은 피해 · 기회 공격(영웅이 친 것 / 맞은 것)
const { boot, world, run } = require('./_battle.js');
const fl = +process.argv[2] || 1, type = process.argv[3] || 'fight', N = +process.argv[4] || 50, SEED = +process.env.SEED || 1, MAX_T = 300;
const B = boot(SEED), { G } = B, D = G.Dive, T = G.Battle.TUNE;
for (const kv of (process.env.TUNE || '').split(/[\s,]+/).filter(Boolean)) { const [k, v] = kv.split('='); if (!(k in T) || !Number.isFinite(+v)) { console.error(`모르는 TUNE: ${kv} (있는 것: ${Object.keys(T).join(' · ')})`); process.exit(1); } T[k] = +v; }
const ORDER = ['dragoon', 'cleric', 'mage', 'barbarian', 'archer'];
const party = process.argv[5] ? process.argv[5].split(',').map(s => { const [c, lv, b, star] = s.split(':'); return [c, +lv || fl, null, b, +star || null]; }) : ORDER.slice(0, Math.min(5, Math.max(2, fl))).map(c => [c, fl]);
// 영웅이 준 피해 전부 (기본 공격 + 스킬 + 소환수): 스킬 몫을 재려고 옛 피해 함수를 감싼다
let dealt = 0, endHp = null; // endHp: 전투가 끝난 순간(뒤처리 직전)의 영웅 체력
function tap() { const a0 = G.Res.afterFight; G.Res.afterFight = function (rt) { endHp = new Map(rt.party.map(p => [p, p.dead ? 0 : Math.max(0, p.hp)])); return a0.apply(this, arguments); };
  const h0 = G.Fantasy.hurt; G.Fantasy.hurt = function (f, rt, m, dmg, src, from) { const b = m && m.kind === 'mon' ? Math.max(0, m.hp) : 0, o = h0.apply(this, arguments); if (b > 0 && (from?.merc || from?.by?.merc)) dealt += b - Math.max(0, m.hp); return o; }; }
const cellsOf = (r, ok) => { const m = r.map, out = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.c[y * m.w + x] === '.' && ok(x, y)) out.push([x, y]); return out; };

const S = { win: 0, out: 0, t: [], sw: party.map(() => 0), walk: party.map(() => 0), void: party.map(() => 0), hurt: party.map(() => 0), oa: [0, 0], cast: 0, basic: 0, dealt: 0, lost: 0, heal: 0, took: 0, rest: 0, downs: 0, ups: 0, dead: 0, died: 0, mons: 0 }, t0 = process.hrtime.bigint();
for (let i = 0, tapped = false; i < N; i++) {
  B.seed(SEED * 100003 + i);
  let w = null, ns = []; for (let k = 0; k < 30 && !ns.length; k++) { w = world(B, party, fl, SEED * 1000 + i * 31 + k); ns = w.st.map.nodes.filter(n => n.type === type && n.g); }
  if (!ns.length) { console.error(`${fl}층에 ${type} 방이 없다`); process.exit(1); }
  if (!tapped) { tap(); tapped = true; }
  const { f, r } = w, n = ns[i % ns.length], wv = D.waves(n.g, type, r.party.length, fl), left = wv.list.slice(1), lead = r.party[0];
  S.mons += wv.list.reduce((a, L) => a + L.reduce((b, u) => b + u[1], 0), 0);
  // 첫 무리는 방 오른쪽에. 다음 무리는 영웅들에게서 가장 먼 자리(A) 둘레의 빈 칸 열둘에 — 영웅과 4칸 안에는 안 나온다 (원정: crawl.js startFight · wvAt · wvCells · refill과 같은 뜻, 문 대신 가장 먼 칸)
  G.Encounter.spawnRoom(r, cellsOf(r, x => x >= 11), wv.list[0], lead, { boss: type === 'boss' && !left.length });
  G.Battle.refill = (f, rt) => { if (!left.length) return false; const us = left.shift(), live = rt.party.filter(p => !p.dead), busy = rt.party.concat(rt.mons.filter(m => m.hp > 0));
    const far = c => Math.min(...live.map(e => Math.hypot(e.x - c[0], e.y - c[1]))), free = cellsOf(rt, (x, y) => !busy.some(e => e.x === x && e.y === y)), ok = free.filter(c => far(c) >= 4), L = ok.length ? ok : free, A = L.reduce((a, c) => (far(c) > far(a) ? c : a));
    G.Encounter.spawnRoom(rt, L.sort((a, c) => Math.hypot(a[0] - A[0], a[1] - A[1]) - Math.hypot(c[0] - A[0], c[1] - A[1])).slice(0, 12), us, { x: A[0], y: A[1] }, { boss: type === 'boss' && !left.length }); return true; };
  const hp = new Map(r.party.map(p => [p, p.hp])); dealt = 0; endHp = null;
  const o = run(B, f, r, { maxT: MAX_T, each: r => { r.party.forEach((p, k) => { const a = Math.max(0, hp.get(p)), b = endHp ? endHp.get(p) : Math.max(0, p.hp); if (b > a) S.heal += b - a; else { S.took += a - b; S.hurt[k] += a - b; } hp.set(p, p.hp); }); } });
  G.Battle.refill = null;
  if (o.timeout) S.out++; else if (o.win) S.win++;
  S.t.push(o.t); S.dealt += dealt; for (const e of o.ev) { if (e.k === 'down') S.downs++; else if (e.k === 'up') S.ups++; else if (e.k === 'dead') S.died++; } S.dead += r.party.filter(p => p.dead).length;
  r.party.forEach((p, k) => { const mine = o.ev.filter(e => e.id === p.bid), sw = mine.filter(e => e.k === 'swing').length; S.sw[k] += sw; S.walk[k] += mine.reduce((a, e) => a + (e.k === 'step' ? e.dur : 0), 0); S.void[k] += sw - mine.filter(e => e.k === 'hit' && !e.oa).length; });
  for (const e of o.ev) if (e.k === 'hit' && e.oa) S.oa[typeof e.id === 'number' ? 0 : 1]++;
  for (const e of o.ev) { if (e.k === 'cast') S.cast++; else if (e.k === 'hit' && typeof e.id === 'number' && typeof e.tg !== 'number') S.basic += e.dmg; }
  { const max = r.party.reduce((a, p) => a + p.max, 0), after = r.party.reduce((a, p) => a + (p.dead ? 0 : Math.max(0, p.hp)), 0), now = endHp ? r.party.reduce((a, p) => a + endHp.get(p), 0) : after; S.lost += 1 - now / max; S.rest += (after - now) / max; }
}
const sec = Number(process.hrtime.bigint() - t0) / 1e9, avg = a => a.reduce((x, y) => x + y, 0) / a.length, f1 = v => v.toFixed(1), pc = v => `${Math.round(v * 100)}%`, sw = S.sw.map(v => v / N);
console.log(`${fl}층 ${type} · ${N}판 · ${party.map(([c, lv, , b, star]) => c + lv + (b ? ':' + b : '') + (star ? '★' + star : '')).join(' ')} · 판당 적 ${f1(S.mons / N)} · TUNE ${Object.entries(T).map(([k, v]) => `${k}=${v}`).join(' ')}`);
console.log('| 승률 | 시간 평균 | 최소 | 최대 | 휘두름 최소 (영웅마다) | 시전/영웅 | 스킬 피해 | 잃은 체력 | 치유÷받은 피해 | 전투 뒤 회복 | 쓰러짐/판 | 일으킴/판 | 사망/판 | 시간 초과 |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
console.log(`| ${pc(S.win / N)} | ${f1(avg(S.t))} | ${f1(Math.min(...S.t))} | ${f1(Math.max(...S.t))} | ${f1(Math.min(...sw))} (${party.map(([c], k) => `${c} ${f1(sw[k])}`).join(' · ')}) | ${f1(S.cast / N / party.length)} | ${pc(S.dealt ? 1 - S.basic / S.dealt : 0)} | ${pc(S.lost / N)} | ${S.took ? (S.heal / S.took).toFixed(2) : '-'} | ${pc(S.rest / N)} | ${(S.downs / N).toFixed(2)} | ${(S.ups / N).toFixed(2)} | ${(S.dead / N).toFixed(2)} (${(S.died / N).toFixed(2)}) | ${S.out} |`);
{ const T = S.t.reduce((x, y) => x + y, 0); console.log(`걷는 시간 ${party.map(([c], k) => `${c} ${pc(S.walk[k] / T)}`).join(' · ')} / 헛모으기 ${party.map(([c], k) => `${c} ${(S.void[k] / N).toFixed(2)}`).join(' · ')} / 받은 피해 ${party.map(([c], k) => `${c} ${f1(S.hurt[k] / N)}`).join(' · ')} / 기회 공격 ${(S.oa[0] / N).toFixed(2)} · ${(S.oa[1] / N).toFixed(2)}`); }
console.log(`걸린 시간 ${f1(sec)}초 (판당 ${Math.round(sec / N * 1000)}ms · 규칙 1초에 ${(sec / S.t.reduce((x, y) => x + y, 0) * 1000).toFixed(1)}ms)`);
