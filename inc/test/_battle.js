'use strict';
// 실시간 전투 시험 도우미: 원정 세계 하나(test/dive_rules.js의 rig와 같은 순서 — 명단 → G.Dive.world → outfit)를 방 하나에 세우고 G.Battle을 끝까지 돌린다.
//   const { boot, world, spawn, run } = require('./_battle.js');
const vm = require('vm'), LOAD = require('./_load.js');
// 코드 한 벌 (vm 문맥 하나, 원정 규칙 + 탐사 규칙). 난수는 문맥의 Math.random 하나다 — B.seed(n)으로 다시 심는다 (같은 씨앗 = 같은 전투)
function boot(seed = 1) {
  const M = Object.create(Math); let s0 = 0;
  M.random = () => { s0 = (s0 + 0x6D2B79F5) >>> 0; let x = s0; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const ctx = { console, Math: M, JSON, Date, btoa, atob }; vm.createContext(ctx); LOAD.load(ctx); LOAD.load(ctx, ['run/core', 'run/data', 'run/rooms', 'run/combat', 'run/gen', 'run/rules']);
  const G = ctx.G; G.quiet = true; G.Reward.on = true; G.Dive.TUNE.RT = true; // 실시간으로 도는 원정: 체력 배율 K가 걸린다 (화면은 아직 꺼 둔다 — js/game/dive.js TUNE.RT)
  const B = { G, RUN: ctx.RUN, ctx, seed(n) { s0 = (n * 7919) >>> 0; } }; B.seed(seed);
  return B;
}
// 전투 방 하나: 20 × 14, 벽 안쪽 16 × 10 (x 2~17 · y 2~11)
const W = 20, H = 14;
function room() { const c = new Array(W * H).fill('#'); for (let y = 2; y < 12; y++) for (let x = 2; x < 18; x++) c[y * W + x] = '.'; const RM = { id: 'A', x: 2, y: 2, w: 16, h: 10, cx: 10, cy: 7, tags: ['hall'] }; return { w: W, h: H, c, kindAt: new Uint8Array(W * H), poi: {}, passChars: '.>,', ver: 1, dist: {}, rooms: [RM], start: RM, end: RM, fixed: true }; }
// 세계: party = [[직업, 레벨, 덮어쓸 것, 빌드 id, 성급], …] — 첫 사람이 앞장. 빌드가 없으면 그 직업의 빌드 중 무게대로 뽑힌다. 성급이 없으면 레벨에 맞춰 (칸 = 성급 + 1개 · 최대 레벨 = 성급 × 4). 근접(앞줄 · 유격)은 x = 6, 나머지는 x = 4에 위아래로 선다 (왼쪽이 우리 · 오른쪽이 적)
//   floor · mapSeed = 탐사 기록(st)의 층과 지도 씨앗 — 그 층의 적 무리는 st.map.nodes[i].g (battle_lab이 쓴다)
function world(B, party = [['dragoon', 5], ['cleric', 5]], floor = 1, mapSeed = 3) {
  const { G, RUN } = B, D = G.Dive; D.hook(); G.newState(); // 고리 먼저 (2026-11-30): 계열 빌드는 원정 고리가 빌드 목록에 넣는다 — 그 전에 뽑은 첫 세계의 영웅은 지정한 빌드(monk_flow …)를 못 찾아 그 직업의 옛 빌드로 나왔다
  const f0 = G.S.w.fantasy, s = D.fresh(); s.roster = {}; s.start2 = null; s.deep = 9; s.up = { seat: 0, cls: 1 };
  party.forEach(([c, lv, over, build, star], i) => { s.roster[c + i] = { m: Object.assign(D.member(f0, c, lv, B.ctx.Math.random, build || null, star || null), over), tr: [] }; }); s.party = Object.keys(s.roster);
  const { f, r } = D.world(s, room()), st = RUN.newRun(mapSeed, party.map(() => 'fighter'), floor); D.outfit(st, r, s); // 세계 먼저: 5층부터의 구역 표는 원정 고리(D.world → hook)가 탐사 규칙에 더한다
  const row = [0, 0]; for (const p of r.party) { const back = ['ranged', 'healer'].includes(G.Tactics.roleOf(p.merc)) ? 1 : 0, k = row[back]++; p.x = back ? 4 : 6; p.y = 7 + (k % 2 ? 1 : -1) * 2 * Math.ceil(k / 2); }
  G.Syn.apply(r); // 시너지 (화면에서는 전투가 시작될 때 statTick이 단다)
  return { f, r, st, s };
}
// 몬스터를 자리에 세운다: list = [[이름, x, y], …] (이름은 탐사 규칙의 이름도 된다)
function spawn(B, r, list) { const G = B.G, out = list.map(([n, x, y]) => { const nm = G.Encounter.monName(n); return G.Fantasy.spawnMon(r, 1, { n: nm, ...G.D.F.mon[nm] }, x, y, false, { aggro: true, spotted: true, major: true }); }); G.Fantasy.refreshEnts(r); return out; }
// 전투를 끝까지 (또는 maxT초까지). each(r, 사건들)는 틱마다 — 사건 줄(G.Feed)은 여기서 비운다. 돌려주는 것: { win, t, timeout, ev: 모든 사건 }
function run(B, f, r, { maxT = 600, each = null } = {}) {
  const G = B.G, dt = G.Battle.TUNE.TICK, ev = []; G.Feed.clear(); G.Battle.begin(f, r);
  for (let on = true; on && r.bt.t < maxT;) { on = G.Battle.step(f, r, dt); const got = G.Feed.take(); for (const e of got) ev.push(e); if (each) each(r, got); }
  const end = ev.find(e => e.k === 'fightEnd');
  return { win: !!end && end.win, t: end ? end.t : r.bt.t, timeout: !end, ev };
}
module.exports = { boot, world, spawn, run, room };
