'use strict';
// 튜토리얼 규칙 (js/game/tut.js — G.Tuto): node test/tut_rules.js
const { boot } = require('./_battle.js');
let ok = 0, bad = 0; const t = (name, v, extra = '') => { if (v) ok++; else { bad++; console.log('  실패:', name, extra); } };
const B = boot(3), G = B.G, D = G.Dive, T = G.Tuto; D.hook(); G.newState();
const f0 = () => G.S.w.fantasy;
const walk = (s, ids) => ids.map(id => T.cur(s) === id && T.done(s, id)).every(Boolean);

// ── 누구에게 ──
{ const s = D.fresh(); t('새 저장: 튜토리얼 켬 · 영웅 없음 · 첫 두 영웅 자리 없음', T.on(s) && s.tut.at === 0 && !s.start2 && !s.party.length && !D.heroes(s).length);
  D.ensure(s, f0()); t('세계가 서도 영웅이 생기지 않는다 (모집으로 얻는다)', !D.heroes(s).length);
  const e = D.load(null), e2 = D.load('망가짐'); t('빈 저장 · 망가진 저장을 불러와도 새 저장 = 튜토리얼', T.on(e) && T.on(e2) && !e.start2);
  const old = JSON.stringify({ ...D.fresh(), tut: undefined, deep: 3, roster: { h1: { m: D.member(f0(), 'dragoon', 5), tr: [] } }, party: ['h1'] }), o = D.load(old.replace(/"tut":null,?/, ''));
  t('진행한 옛 저장(tut 없음)은 다 본 것 · 모든 탭이 열림', !T.on(o) && T.cur(o) === null && ['fac', 'disp', 'stash'].every(k => T.open(o, k)));
  const mid = D.load(D.dump(Object.assign(D.fresh(), { deep: 1 }))); t('튜토리얼 중인 저장은 이어진다 (깬 층이 있어도)', T.on(mid)); }

// ── 단계 순서 ──
{ const s = D.fresh();
  t('첫 단계는 모집 → 공고 (차례가 아니면 안 넘어간다)', T.cur(s) === 'rc' && !T.done(s, 'post') && T.cur(s) === 'rc');
  t('첫 원정 전: 시설 · 파견 · 창고 탭은 숨김', !T.open(s, 'fac') && !T.open(s, 'disp') && !T.open(s, 'stash'));
  T.done(s, 'rc'); t('공고 단계: 공고가 공짜', T.cur(s) === 'post' && T.free(s));
  s.gold = 0; const ok1 = D.post(s, 0, false, B.ctx.Math.random, f0());
  t('첫 공고: 금화 0으로 내지고 · ★3 이상이 하나 있고 · 고용비 0', ok1 && s.gold === 0 && s.board.list.some(a => a.m.star >= T.STAR) && s.board.list.every(a => a.fee === 0));
  T.done(s, 'post'); T.done(s, 'pick'); const i = s.board.list.findIndex(a => a.m.star >= T.STAR), id = D.hire(s, i);
  t('첫 고용: 공짜 · 파티에 든다 · 남은 지원자는 제값', !!id && s.gold === 0 && D.team(s).includes(id) && s.board.list.every(a => a.fee > 0));
  t('공고 단계를 지나면 공고는 다시 값을 받는다', !T.free(s) && !D.post(s, 0, false, B.ctx.Math.random, f0()));
  t('고용 → 닫기 → 왕관 → 출정 → 1층', walk(s, ['hire', 'close', 'crown', 'go', 'f1']));
  t('첫 원정 중에는 다음 단계가 없다', T.cur(s) === null && T.on(s));
  t('전투 짚기는 하나씩 차례로 (이동 → 표적 → 스킬)', T.fight(s) === 'move' && !T.want(s, 'skill') && (T.done(s, 'move'), T.fight(s) === 'target') && (T.done(s, 'target'), T.fight(s) === 'skill') && (T.done(s, 'skill'), T.fight(s) === null));
  t('보상 · 문 표지 · 야영 · 문턱은 한 번씩', T.want(s, 'loot') && (T.done(s, 'loot'), !T.want(s, 'loot')) && T.want(s, 'brink'));
  t('야영 짚기: 누가 체력 70% 아래일 때', T.hurt([{ hp: 60, max: 100 }]) && !T.hurt([{ hp: 80, max: 100 }]) && !T.hurt([{ hp: 0, max: 100, dead: true }]));
  T.begin(s); s.deep = 1; G.Hall.clearOffer(s, 1, B.ctx.Math.random, f0(), []); T.end(s);
  t('첫 원정 뒤: 3택 1 → 창고 열림 · 시설은 아직', T.cur(s) === 'clear' && T.open(s, 'stash') && !T.open(s, 'fac'));
  G.Hall.clearTake(s, 0, f0()); t('3택 1을 골랐으면 → 늘어난 자리 모집 (자리 2 · 영웅 1)', T.cur(s) === 'seat');
  T.done(s, 'seat'); t('→ 시설: 시설 탭이 나타난다 · 파견은 아직', T.cur(s) === 'fac' && T.open(s, 'fac') && !T.open(s, 'disp'));
  T.done(s, 'fac'); t('→ 깬 층의 파견: 파견 탭 · 단추가 나타난다', T.cur(s) === 'disp' && T.open(s, 'disp'));
  T.done(s, 'disp'); t('다 마치면 튜토리얼 끝 · 모두 열림', !T.on(s) && ['fac', 'disp', 'stash'].every(k => T.open(s, k))); }
{ const s = D.fresh(); T.end(s); t('첫 원정 전 단계를 다 안 했어도 원정을 마치면 첫 원정 뒤 단계로', T.on(s) && s.tut.at >= T.MAIN.indexOf('clear'));
  t('3택 1이 없고 자리가 차면 건너뛴다 · 깬 층이 없으면 파견은 기다린다', (s.party = ['x', 'y'], s.roster = { x: { m: {} }, y: { m: {} } }, T.cur(s) === 'fac') && (T.done(s, 'fac'), T.cur(s) === null && T.on(s)) && (s.deep = 1, T.cur(s) === 'disp')); }

// ── 건너뛰기 ──
{ const s = D.fresh(); T.done(s, 'rc'); T.skip(s);
  t('건너뛰면 다 본 것 · 모든 탭이 열림 · 공고는 제값', !T.on(s) && ['fac', 'disp', 'stash'].every(k => T.open(s, k)) && !T.free(s));
  t('건너뛸 때 영웅이 없으면 첫 두 영웅 자리 → 세계가 서면 둘', Array.isArray(s.start2) && s.start2.length === 2 && (D.ensure(s, f0()), D.team(s).length === 2));
  const s2 = D.fresh(); s2.roster = { h1: { m: D.member(f0(), 'dragoon', 3), tr: [] } }; s2.party = ['h1']; T.skip(s2); t('영웅이 있으면 첫 두 영웅을 더 주지 않는다', !s2.start2); }

// ── 첫 원정 보호 ──
{ const s = D.fresh(), m = { door: true, hp: 0, max: 50, dead: false, hero: { doorRes: -9 } }, st = { rng: () => 0, at: 3 };
  t('첫 원정: 보호 켬', T.begin(s) === true && G.Battle.TUNE.DOOR.safe && D.TUNE.EASY);
  let dead = 0; for (let i = 0; i < 200; i++) if (G.Battle.dies({ doorRes: -9 }, 1, () => 0)) dead++;
  t('첫 원정: 문턱에서 데스블로에 실패해도 죽지 않는다 (전투)', dead === 0);
  t('첫 원정: 탐험 피해(함정 · 굶주림)로도 죽지 않고 문턱에 남는다', D.doorHit(st, m, 20) === 'resist' && !m.dead && m.door);
  const g = { name: '고블린', count: 1 }; t('첫 원정: 보통 방에 덧붙는 적이 없다 (혼자여도 표의 무리만)', D.horde(g, 'fight', 1, 1).us.reduce((a, [, c]) => a + c, 0) === 1);
  T.end(s); t('첫 원정이 끝나면 보호를 끈다', !G.Battle.TUNE.DOOR.safe && !D.TUNE.EASY && s.tut.run === 1);
  t('둘째 원정: 보호 없음', T.begin(s) === false);
  t('둘째 원정부터는 죽는다 (전투 · 탐험)', G.Battle.dies({ doorRes: -9 }, 1, () => 0) && D.doorHit(st, m, 20) === 'dead' && m.dead);
  t('둘째 원정: 혼자면 보통 방에 하나 더', D.horde(g, 'fight', 1, 1).us.reduce((a, [, c]) => a + c, 0) === 2); T.end(s);
  const o = D.fresh(); T.skip(o); t('튜토리얼을 건너뛴 저장은 첫 원정도 보호 없음', T.begin(o) === false); T.end(o); }

console.log(`tut_rules: 통과 ${ok} · 실패 ${bad}`);
process.exit(bad ? 1 : 0);
