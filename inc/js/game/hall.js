'use strict';
// 길드에 남는 것 · 파견 (2026-11-30, 화면 없이 — 화면은 js/app/dive_hall.js, 워커 진입은 js/app/hall_worker.js)
// - 층 클리어 3택 1: 처음 깬 층의 우두머리를 잡으면 길드에 영구히 남는 것 셋 중 하나 (시설 한 단계 무료 둘까지 + 명단 경험치 · 금화). s.clearPick에 걸려 고를 때까지 남는다
// - 파견 (2026-11-30 사용자: 「저레벨 영웅들은 자동으로 클리어한 낮은층에 원정보내는거」 · 「실제로 돌아가는 시뮬레이션은 돌려야할거같은데 … 사망하는 영웅도 있고 … 성공확률같은거도 계산해서 보여주고」)
//   칸(파견소 시설)마다 영웅 1~3명 + 깬 층 하나. 보내는 순간 새 씨앗으로 한 번 돌려 결과를 정하고(파견 기록에 씨앗 · 영웅 사본을 남긴다 — 결과가 오기 전에 창을 닫아도 같은 씨앗으로 다시 돌리면 같은 결과),
//   실제 시간(층 × TUNE.MIN분)이 지나야 결과를 공개 · 적용한다 (경험치 · 금화 · 장비 → 창고 · 사망 = 영구 사망 bury · 장비는 쓰러진 방 바닥).
// - 시뮬레이션 = 원정 규칙 그대로의 실제 전투: 그 층(기준 씨앗의 층 지도)을 세워 입구 → 우두머리 방 최단 경로 위의 전투 방(보통 · 정예 · 우두머리)을 차례로 G.Battle로 돈다
//   (체력 배율 · 죽음의 문턱 · 전투 뒤처리 · 문턱 유지 · 승리 보상 셋 중 하나는 자동 고르기). 방을 옮길 때마다 야영 물자 1(시작 물자 = 공짜 몫), 전투 전에 다쳤으면(문턱이거나 평균 체력 CAMP_HURT 아래) 물자 REST개로 야영.
//   생략: 함정 · 사건 · 문 열기 · 곁방 · 보물 방 · 굶주림(물자가 떨어지면 야영만 못 한다). 전투 무대는 방 하나(20 × 14) — 실제 방 모양 대신
//   성공 = 우두머리 처치 · 한 명 이상 생존. 전멸 = 실패 (금화 없음 · 가방은 그 방 바닥). 한 전투가 MAXT초를 넘기면 거기서 돌아온다(실패, 산 사람은 산다)
G.Hall = (() => {
  const D = G.Dive;
  // 출발값 (맞추지 않음 — 밸런스는 마지막에): MIN 파견 시간(층마다 분) · N 확률 계산 판 수 상한 · MS 확률 계산 시간 상한 · MAXT 한 전투 상한(초) · CAMP_HURT 야영 기준 · BONUS 성공하면 깬 층 보너스의 비율
  //   PICK: 층 클리어 3택 1 — FREE 시설 무료 단계 후보 수 · XP 명단 전원 그 레벨 필요 경험치의 비율 · GOLD 깬 층 보너스의 배수
  const TUNE = { MIN: 2, N: 12, MS: 8000, MAXT: 300, CAMP_HURT: 0.5, BONUS: 0.5, MAX_IDS: 3, PICK: { FREE: 2, XP: 0.5, GOLD: 2 } };

  // ── 층 클리어 3택 1 ──
  const facOf = id => D.BRANCH.find(b => b.id === D.TREE.find(t => t.id === id)?.br);
  function clearOffer(s, fl, rng = Math.random) {
    const open = D.TREE.filter(t => D.step(s, t.id) < t.cost.length).map(t => [rng(), t.id]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, TUNE.PICK.FREE);
    const opts = open.map(id => ({ k: 'up', id })).concat([{ k: 'xp', p: TUNE.PICK.XP }, { k: 'gold', n: Math.round(D.bonus(fl) * TUNE.PICK.GOLD) }]).slice(0, 3);
    s.clearPick = { fl, opts }; return s.clearPick;
  }
  function clearTake(s, i) {
    const P = s.clearPick, o = P?.opts?.[i]; if (!o) return false;
    if (o.k === 'up') { const t = D.TREE.find(x => x.id === o.id); if (!t || D.step(s, o.id) >= t.cost.length) return false; s.up[o.id] = D.step(s, o.id) + 1; }
    else if (o.k === 'gold') s.gold += o.n;
    else if (o.k === 'xp') for (const h of Object.values(s.roster || {})) if (h?.m) D.gain(h.m, G.Guild.needOf(h.m) * o.p * D.pace(h.m.lv));
    s.clearPick = null; return o;
  }

  // ── 파견 상태 ──
  const slots = s => 1 + D.step(s, 'disp');
  const list = s => { s.disp = s.disp || []; while (s.disp.length < slots(s)) s.disp.push(null); return s.disp; };
  const ms = fl => fl * TUNE.MIN * 60e3;
  // 보낼 수 있나 → true | 까닭 ('칸' · '층' · '인원' · '영웅')
  function can(s, i, ids, fl) {
    const L = list(s), out = D.away(s);
    if (i < 0 || i >= slots(s) || L[i]) return '칸'; if (!(fl >= 1 && fl <= (s.deep || 0))) return '층';
    if (!ids?.length || ids.length > TUNE.MAX_IDS || new Set(ids).size !== ids.length) return '인원';
    if (ids.some(h => !s.roster[h] || out.has(h) || s.dead?.[h])) return '영웅'; return true;
  }
  // 시뮬레이션에 넘기는 것 (워커로 보낼 수 있는 맨 데이터): 영웅 사본 · 층 · 지도 씨앗 · 진형
  const job = (s, ids, fl) => JSON.parse(JSON.stringify({ roster: Object.fromEntries(ids.map(h => [h, s.roster[h]])), ids, fl, mapSeed: s.mapSeed, form: s.form || {} }));
  // 보낸다: 기록에 씨앗 · 사본을 남긴다 (결과 res는 시뮬레이션이 끝나면 setRes가 — 그 전에 창이 닫히면 같은 씨앗으로 다시)
  function send(s, i, ids, fl, now, seed, p = null) {
    if (can(s, i, ids, fl) !== true) return null;
    const d = { ids: ids.slice(), fl, t0: now, t1: now + ms(fl), seed: seed >>> 0, job: job(s, ids, fl), res: null, p };
    list(s)[i] = d; s.party = (s.party || []).filter(h => !ids.includes(h)); return d;
  }
  const setRes = (s, i, seed, res) => { const d = list(s)[i]; if (!d || d.seed !== seed || d.res) return false; d.res = res; delete d.job; return true; };
  const left = (d, now) => Math.max(0, d.t1 - now);
  const due = (s, now) => list(s).map((d, i) => (d && d.res && now >= d.t1 ? i : -1)).filter(i => i >= 0);
  // 화면이 읽는 것: 결과는 시간이 다 되기 전에는 빼고 준다 (보내기 전 확률 p만)
  const view = (s, i, now) => { const d = list(s)[i]; if (!d) return null; const done = !!d.res && now >= d.t1; return { ids: d.ids, fl: d.fl, left: left(d, now), done, p: d.p, ...(done ? { res: d.res } : {}) }; };
  // 공개 · 적용 (시간이 다 됐고 결과가 있을 때만) → 결과 카드
  function reveal(s, i, now) {
    const d = list(s)[i]; if (!d || !d.res || now < d.t1) return null; const R = d.res, card = { fl: d.fl, ok: R.ok, gold: 0, gear: [], heroes: [] };
    const alive = d.ids.some(h => !R.heroes[h]?.dead);
    if (alive) { s.gold += R.gold; card.gold = R.gold; for (const e of R.gear) { const sold = D.stashPut(s, e); s.gold += sold; card.gold += sold; card.gear.push({ n: e.n, r: e.r || 0, x: e.x, sold: !!sold }); } }
    else if (R.gear.length) D.floorDrop(s, d.fl, R.room, R.gear);
    const dead = [];
    for (const h of d.ids) { const o = s.roster[h]; if (!o) continue; const q = R.heroes[h] || {}, m = o.m, lv0 = m.lv;
      if (q.dead) { dead.push(h); D.floorDrop(s, d.fl, R.died[h] ?? R.room, D.heroDrop(s, h)); } else if (q.xp > 0) D.gain(m, q.xp);
      card.heroes.push({ hid: h, n: m.name, cls: m.cls, star: m.star || 1, lv0, lv1: m.lv, dead: !!q.dead, m: JSON.parse(JSON.stringify(m)) }); }
    if (dead.length) { D.bury(s, dead); for (const f of (s.fallen || []).slice(-dead.length)) f.floor = d.fl; } // 묘비의 층 = 파견 층
    list(s)[i] = null; (s.dispRep = s.dispRep || []).push(card); return card;
  }

  // ── 시뮬레이션 ──
  const rngOf = seed => { let s0 = (seed * 7919) >>> 0; return () => { s0 = (s0 + 0x6D2B79F5) >>> 0; let x = s0; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
  // 전투 무대: 20 × 14, 벽 안쪽 16 × 10 (test/_battle.js room과 같다)
  const W = 20, H = 14;
  function arena() { const c = new Array(W * H).fill('#'); for (let y = 2; y < 12; y++) for (let x = 2; x < 18; x++) c[y * W + x] = '.'; const RM = { id: 'A', x: 2, y: 2, w: 16, h: 10, cx: 10, cy: 7, tags: ['hall'] }; return { w: W, h: H, c, kindAt: new Uint8Array(W * H), poi: {}, passChars: '.>,', ver: 1, dist: {}, rooms: [RM], start: RM, end: RM, fixed: true }; }
  const FOE_CELLS = (() => { const o = []; for (let y = 2; y < 12; y++) for (let x = 11; x < 18; x++) o.push([x, y]); return o; })();
  // 입구 → 우두머리 방 (방 번호 줄, 입구는 빼고): 지금 파티로 지나는 길(D.reach) · 못 닿으면 모든 길로
  function route(st) {
    const N = st.map.nodes, boss = N.find(n => n.type === 'boss'); if (!boss) return [];
    let { prev } = D.reach(st, st.at); if (!prev.has(boss.id)) { prev = new Map(); const seen = new Set([st.at]), q = [st.at]; while (q.length) { const a = q.shift(); for (const e of st.map.edges) { const b = e.a === a ? e.b : e.b === a ? e.a : null; if (b == null || seen.has(b)) continue; seen.add(b); prev.set(b, a); q.push(b); } } }
    const out = []; for (let k = boss.id; k !== st.at && k != null; k = prev.get(k)) out.unshift(k); return out;
  }
  const FIGHT = { fight: 'fight', elite: 'elite', boss: 'boss' };
  // 한 판 (발생기 — 틱 묶음마다 멈춘다: 메인 스레드 대체 길이 프레임마다 조금씩 돈다). 돌려주는 것 = 결과 res
  function* gen(J) {
    const s2 = Object.assign(D.fresh(), { roster: JSON.parse(JSON.stringify(J.roster)), party: J.ids.slice(), start2: null, deep: 9, /* 자리 수만 (보낸 사람 모두 나간다) */ mapSeed: J.mapSeed, form: J.form || {}, gold: 0, bag: { camp: 0 }, cardOn: false, up: {} });
    const { f, r } = D.world(s2, arena());
    const st = RUN.newRun(D.floorSeed(s2, J.fl), D.teamCls(s2).map(c => G.Party.RUN_CLS[c] || 'fighter'), J.fl); D.outfit(st, r, s2);
    const home = new Map(), row = [0, 0]; for (const p of r.party) { const back = G.Dnd.melee(p) ? 0 : 1, k = row[back]++; home.set(p, [back ? 4 : 6, 7 + (k % 2 ? 1 : -1) * 2 * Math.ceil(k / 2)]); }
    const xp0 = Object.fromEntries(r.party.filter(p => p.merc).map(p => [p.merc.hid, D.totalXp(p.merc)]));
    const res = { ok: false, fights: 0, wins: 0, camps: 0, t: 0, died: {}, heroes: {}, gold: 0, gear: [], room: st.at, why: '' }, dt = G.Battle.TUNE.TICK;
    const live = () => r.party.filter(p => p.merc && !p.dead);
    for (const id of route(st)) {
      if (!live().length) break; const nd = st.map.nodes[id]; st.at = id; res.room = id;
      if ((st.items.camp || 0) > 0) st.items.camp--; // 방을 옮긴다: 물자 1
      const type = FIGHT[nd.type]; if (!type || !nd.g) continue;
      const al = live(), hurt = al.reduce((a, p) => a + p.hp / p.max, 0) / al.length;
      if ((al.some(p => p.door) || hurt < TUNE.CAMP_HURT) && (st.items.camp || 0) >= D.REST) { st.items.camp -= D.REST; res.camps++; for (const p of al) { p.hp = p.max; G.Battle.door(p, false); G.Battle.scar(p, false); } G.Res.longRest(al.map(p => p.merc)); } // 야영
      for (const p of r.party) { const h = home.get(p); if (h && !p.dead) { p.x = h[0]; p.y = h[1]; } }
      r.mons = [];
      G.Encounter.spawnRoom(r, FOE_CELLS, D.horde(nd.g, type, al.length, J.fl).us, al[0], { boss: type === 'boss' });
      G.Feed.clear(); G.Battle.begin(f, r); res.fights++; let win = false, n = 0;
      for (let on = true; on && r.bt && r.bt.t < TUNE.MAXT;) { on = G.Battle.step(f, r, dt); for (const e of G.Feed.take()) if (e.k === 'fightEnd') { win = !!e.win; res.t += e.t || 0; } if (++n % 40 === 0) yield; }
      if (r.bt) { res.t += r.bt.t; r.bt = null; res.why = 'time'; }
      for (const p of r.party) if (p.merc && p.dead && res.died[p.merc.hid] == null) res.died[p.merc.hid] = id;
      if (!win) { if (!res.why) res.why = 'lose'; break; }
      res.wins++;
      const offer = D.lootOffer(s2, st, f, r.party, type, D.barred(nd)); D.lootTake(s2, st, f, r.party, offer[D.lootAuto(st, offer)]); // 승리 보상 셋 중 하나 (자동 고르기)
      if (type === 'boss') { res.ok = true; break; }
    }
    const alive = live().length > 0; if (!alive) res.ok = false;
    for (const p of r.party) if (p.merc) { const m = p.merc; res.heroes[m.hid] = { dead: !!p.dead, lv: m.lv, xp: Math.max(0, Math.round(D.pace(m.lv) * (D.totalXp(m) - (xp0[m.hid] || 0)))) }; }
    res.gold = alive ? Math.max(0, st.gold - st.gold0) + (res.ok ? Math.round(D.bonus(J.fl) * TUNE.BONUS) : 0) : 0;
    res.gear = (st.loot || []).filter(e => e.x && !e.gem).concat((st.pend || []).filter(e => e.x)).map(e => ({ n: e.n, r: e.r || 0, sl: e.sl, k: e.k, gold: e.gold, x: e.x, bag: true }));
    res.gold += alive ? D.lootGold(st) : 0; // 보석은 금화로
    return res;
  }
  // 같은 스레드에서 돌 때 앞뒤로: 원정 세계(G.S · G.RT) · 원정 고리 상태 · 난수 · 쿨타임 시계를 시뮬레이션 것과 바꿔 낀다 (워커에서는 바꿀 것이 없지만 같은 길로)
  const grab = () => ({ S: G.S, RT: G.RT, d: D.swap(), clock: G.Res.clock, cdOn: G.Res.cdOn, rt: D.TUNE.RT, rnd: Math.random });
  const put = o => { G.S = o.S; G.RT = o.RT; D.swap(o.d); G.Res.clock = o.clock; G.Res.cdOn = o.cdOn; D.TUNE.RT = o.rt; Math.random = o.rnd; };
  // 돌리는 것 하나: step(ms) = 그 시간만큼 돌고 끝났으면 결과 (아니면 null)
  function runner(J, seed) {
    const rnd = rngOf(seed); let it = null, mine = null, out = null;
    return { step(budget = Infinity) { if (out) return out; const outer = grab(), t0 = Date.now();
      try { if (mine) put(mine); else { Math.random = rnd; D.TUNE.RT = true; } Math.random = rnd; if (!it) it = gen(J);
        for (;;) { const o = it.next(); if (o.done) { out = o.value; break; } if (Date.now() - t0 >= budget) break; }
        mine = grab(); mine.rnd = rnd; } finally { put(outer); }
      return out; } };
  }
  const sim = (J, seed) => runner(J, seed).step();
  // 확률: 결과 여럿 → { n, ok: 성공 %, dead: { 영웅: 사망 % } }
  function tally(rs, ids) { const n = rs.length, pc = k => (n ? Math.round(100 * k / n) : 0); return { n, ok: pc(rs.filter(r => r.ok).length), dead: Object.fromEntries(ids.map(h => [h, pc(rs.filter(r => r.heroes[h]?.dead).length)])) }; }
  const est = (J, n = TUNE.N, seed0 = 1) => tally(Array.from({ length: n }, (_, i) => sim(J, seed0 + i)), J.ids);
  return { TUNE, clearOffer, clearTake, facOf, slots, list, ms, can, job, send, setRes, left, due, view, reveal, route, arena, gen, runner, sim, tally, est, rngOf };
})();
