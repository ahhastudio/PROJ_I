'use strict';
// 튜토리얼 규칙 (화면 없이 — 짚기 · 어둡게 · 손가락은 js/app/tut_ui.js): 새 저장에서만 · 글 없이 다음에 누를 곳 하나를 짚어 하나씩 연다 (2026-11-30)
// - 상태 s.tut = { at: MAIN의 몇째 단계, seen: { 원정 중 한 번씩 짚는 것 }, run: 마친 원정 수 } · null(또는 없음) = 다 봤다. 진행한 옛 저장(tut 열쇠가 없다)은 다 본 것으로 친다
// - 새 저장은 영웅 없이 시작한다 (2026-11-30 사용자: 「튜토리얼에 뽑기부터 시작해야지」): 첫 공고 · 첫 고용은 공짜 · 지원자 중 ★3 이상 하나를 보장
// - 첫 원정(run 0)은 보호: 데스블로에 죽지 않는다 (G.Battle.TUNE.DOOR.safe) · 보통 방에 덧붙는 적이 없다 (G.Dive.TUNE.EASY)
// - 길드의 시설 · 파견 탭(층 목록의 파견 단추)은 그 단계에 이르러야 · 창고는 첫 원정을 마쳐야 보인다. 건너뛰면 모두 열린다
G.Tuto = (() => {
  const D = G.Dive;
  // 차례로 짚는 단계: 첫 원정 전 (모집 → 공고 → 지원자 → 고용 → 닫기 → 왕관 → 출정 → 1층) / 첫 원정 뒤 (층 클리어 3택 1 → 늘어난 자리의 모집 → 시설 → 깬 층의 파견)
  const MAIN = ['rc', 'post', 'pick', 'hire', 'close', 'crown', 'go', 'f1', 'clear', 'seat', 'fac', 'disp'], POST = MAIN.indexOf('clear');
  // 원정 중 처음 한 번씩: 전투 시작마다 하나씩(이동 → 표적 → 스킬) · 승리 보상 셋 · 문 표지 · 야영(다쳤을 때) · 죽음의 문턱
  const FIGHT = ['move', 'target', 'skill'], RUNEV = FIGHT.concat(['loot', 'door', 'camp', 'brink']);
  const STAR = 3, REROLL = 60, HURT = 0.7; // 첫 공고의 보장 성급 · 다시 뽑는 한도 · 야영을 짚는 체력 비율
  const on = s => !!s?.tut;
  const init = s => { s.tut = { at: 0, seen: {}, run: 0 }; s.start2 = null; s.party = []; return s; };
  // 건너뛰기 (또는 시험 경로): 다 본 것으로 · 영웅이 하나도 없으면 첫 두 영웅 자리 (세계가 서면 G.Dive.ensure가 만든다)
  function skip(s) { s.tut = null; if (!D.heroes(s).length && !s.start2) s.start2 = fresh0().start2; return s; }
  // 건너뛸 단계 (조건이 안 맞으면 지나간다): 3택 1이 없으면 · 자리가 늘지 않았으면
  const pass = (s, id) => (id === 'clear' && !s.clearPick) || (id === 'seat' && (D.team(s).length >= D.seats(s) || D.heroes(s).length >= D.ROSTER_CAP));
  // 지금 짚을 단계 (없으면 null): 첫 원정 뒤 단계는 첫 원정을 마쳐야 · 깬 층 파견은 깬 층이 있어야
  function cur(s) {
    if (!on(s)) return null; const T = s.tut;
    while (T.at < MAIN.length && T.at >= POST && T.run > 0 && pass(s, MAIN[T.at])) T.at++;
    if (T.at >= MAIN.length) { s.tut = null; return null; }
    if (T.at >= POST && !T.run) return null;
    if (MAIN[T.at] === 'disp' && !(s.deep > 0)) return null;
    return MAIN[T.at];
  }
  // 단계를 마쳤다 (지금 단계일 때만 · 원정 중 짚기는 한 번 본 것으로)
  function done(s, id) {
    if (!on(s)) return false;
    if (RUNEV.includes(id)) { s.tut.seen[id] = 1; return true; }
    if (cur(s) !== id) return false; s.tut.at++; cur(s); return true;
  }
  // 원정 중 짚기를 지금 보일 수 있나: 전투 짚기는 차례대로 (이동을 본 뒤 표적 · 표적을 본 뒤 스킬)
  const want = (s, id) => on(s) && !s.tut.seen[id] && (FIGHT.indexOf(id) < 1 || !!s.tut.seen[FIGHT[FIGHT.indexOf(id) - 1]]);
  // 전투가 시작됐다: 이번 전투에 짚을 것 하나 (없으면 null)
  const fight = s => FIGHT.find(id => want(s, id)) || null;
  // 다쳤나 (야영 짚기): 누구든 체력이 HURT 아래
  const hurt = party => (party || []).some(m => !m.dead && m.max > 0 && m.hp / m.max < HURT);
  // 길드에서 보이나: fac = 시설 탭 · disp = 파견 탭 · 층 목록의 파견 단추 · stash = 창고 탭
  function open(s, k) {
    if (!on(s)) return true;
    if (k === 'stash') return s.tut.run > 0;
    return s.tut.run > 0 && s.tut.at >= MAIN.indexOf(k) && (k !== 'disp' || s.deep > 0);
  }
  // 첫 공고 · 첫 고용은 공짜 (공고 단계에서 낸 공고 · 그 지원자)
  const free = s => on(s) && MAIN[s.tut.at] === 'post' && !D.heroes(s).length;
  // 첫 원정 보호: 시작할 때 켜고 끝날 때 끈다 (원정 한 판 = 화면 한 번)
  const safe = s => on(s) && !s.tut.run;
  function begin(s) { const v = safe(s); G.Battle.TUNE.DOOR.safe = v; D.TUNE.EASY = v; return v; }
  function end(s) { G.Battle.TUNE.DOOR.safe = false; D.TUNE.EASY = false; if (on(s)) { s.tut.run++; s.tut.at = Math.max(s.tut.at, POST); } } // 원정을 마치면 첫 원정 전 단계는 지난 것으로

  // ── 고리 ──
  // 새 저장 = 튜토리얼 (영웅 없음) · 불러온 저장: 빈 · 망가진 저장은 새 저장 · tut 열쇠가 없는 진행한 저장은 다 본 것
  const fresh0 = D.fresh, load0 = D.load;
  D.fresh = () => init(fresh0());
  D.load = raw => { const s = load0(raw); let o = null; try { o = JSON.parse(raw || '{}'); } catch (e) { o = null; } if (!o || o.v !== 3) return init(s); if (!('tut' in o)) s.tut = null; return s; };
  // 공고: 공고 단계면 값을 돌려주고 ★3 이상이 나올 때까지 다시 뽑는다 · 지원자 고용비 0 (첫 고용 뒤에는 제값으로)
  const post0 = D.post, hire0 = D.hire;
  D.post = function (s, tier, big, rng, f) {
    if (!free(s)) return post0.apply(this, arguments);
    const c = D.postCost(tier, big); let ok = false;
    for (let i = 0; i < REROLL; i++) { s.gold += c; ok = post0.call(this, s, tier, big, rng, f); if (!ok) { s.gold -= c; return false; } if (s.board.list.some(a => (a.m.star || 1) >= STAR)) break; }
    for (const a of s.board.list) a.fee = 0; s.board.tut = true; return ok;
  };
  D.hire = function (s, i) {
    const id = hire0.apply(this, arguments);
    if (id && s.board?.tut) { delete s.board.tut; for (const a of s.board.list) a.fee = D.fee(a.m.star || 1, a.m.lv); }
    return id;
  };
  return { MAIN, RUNEV, FIGHT, STAR, HURT, on, init, skip, cur, done, want, fight, hurt, open, free, safe, begin, end };
})();
