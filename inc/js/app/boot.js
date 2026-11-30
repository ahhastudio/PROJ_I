'use strict';
// 새 게임 시작 (2026-11-17 2단계): 옛 legacy/iso/game.js에서 그리기에 필요한 부분(타격감 · 타격 연출 연결 · 무덤)만 가져오고,
// 옛 원정 · 길드 단장 만들기 · 튜토리얼 · 저장은 뺐다. 시험 층에 파티를 세운다. 주소: ?fight=test (방 하나에 적 셋) · ?end=won|lost (층 끝 화면 자리)
// 게임 연결: 실제 로직 시작 · 타격 연출 훅 · 시험용 주소
// ───── 시작 상태: 실제 게임 로직 그대로 ─────
// 타격감 (Nuclear Throne · "The Art of Screenshake"): 흔들림은 값이 쌓였다가 빠르게 줄고(trauma), 맞은 쪽으로 화면이 밀렸다 돌아오며(kick),
// 치명타 · 처치 순간 게임 시간이 잠깐 멈춘다(hitstop). 큰 전투에서 계속 흔들리지 않게 상한 · 쿨다운을 둔다. ?noshake 또는 '동작 줄이기'면 끈다
const JU = { tr: 0, kx: 0, ky: 0, stop: 0, stopCd: 0, off: q.has('noshake') || matchMedia('(prefers-reduced-motion: reduce)').matches,
  add(a) { if (!this.off) this.tr = Math.min(1, this.tr + a); },
  push(dx, dy, px) { if (this.off) return; const l = Math.hypot(dx, dy) || 1; this.kx += dx / l * px; this.ky += dy / l * px; const m = Math.hypot(this.kx, this.ky); if (m > 10) { this.kx *= 10 / m; this.ky *= 10 / m; } },
  freeze(ms) { const n = now(); if (this.off || n < this.stopCd) return; if (typeof SEQ !== 'undefined' && SEQ.rt) ms = Math.round(ms * 0.4); /* 실시간 전투: 짧게 (게임 시간을 멈춘다 — 타격이 잦다) */ this.stop = Math.max(this.stop, n + ms); this.stopCd = n + ms + 220; }, // 멈춤끼리 붙지 않게
  frozen() { return now() < this.stop; },
  // 느려짐 (처치 · 우두머리): ms 동안 게임 시간 × k. 화면 번쩍임: 무대 위 흰 막을 a만큼 켰다가 바로 끈다 (2026-11-23 — 일반 전투에도 약하게)
  slowT: 0, slowK: 1,
  slow(ms, k) { if (this.off) return; if (typeof SEQ !== 'undefined' && SEQ.rt) ms = Math.round(ms * 0.4); const n = now(); this.slowK = n < this.slowT ? Math.min(this.slowK, k) : k; this.slowT = Math.max(this.slowT, n + ms); },
  timeK() { if (now() >= this.slowT) { this.slowK = 1; return 1; } return this.slowK; },
  flash(a) { if (this.off) return; let el = document.getElementById('jflash'); if (!el) { el = document.createElement('div'); el.id = 'jflash'; el.style.cssText = 'position:absolute;inset:0;background:#fff6e0;pointer-events:none;opacity:0;z-index:6;mix-blend-mode:screen'; $('stage').append(el); }
    el.style.transition = 'none'; el.style.opacity = Math.max(+el.style.opacity || 0, a); void el.offsetWidth; el.style.transition = 'opacity .16s ease-out'; el.style.opacity = 0; },
  // 게임 시간 dt (main.js가 원정 · 탐사에 넘긴다): 멈춤이면 0, 느려짐이면 × k
  gdt(dt) { return this.frozen() ? 0 : dt * this.timeK(); },
  // 매 프레임: 화면 이동량 (CSS px). 흔들림 = trauma² × 최대 8px
  step(dt) { const s = this.tr * this.tr * 8, o = [this.kx + (Math.random() * 2 - 1) * s, this.ky + (Math.random() * 2 - 1) * s]; // 이번 프레임은 쌓인 그대로 보이고, 줄어드는 건 다음부터
    dt = Math.min(dt, .05); this.tr = Math.max(0, this.tr - dt * 1.8); const k = Math.exp(-dt * 14); this.kx *= k; this.ky *= k; return o; },
};
G.quiet = false; G.DICE_ALL = q.get('dice') === 'all'; G.ISO = true; G.CHECK_DC = +q.get('dc') || 0; // ?dc=10 : 판정을 어렵게 (실패 장면 보기)
const J = G.J, now = () => performance.now();
// ── 타격 순서 (SEQ, 2026-11-29): 엔진은 한 행동의 판정(여러 번 치기 · 쏘기 · 주문)을 한 틱에 끝낸다 → 화면은 그 결과를 「타」 하나씩 차례로 보여 준다.
//   타 = 휘두름 · 발사 하나 (J.lunge마다 — 엔진이 공격마다 한 번 부른다) 또는 기술 하나 (G.SkillFx.cast). 타마다 시작 시각(start)과 닿는 시각(hit)이 있다:
//     근접 = 모으기 + 휘두름 뒤 · 원거리 = 탄이 날아간 뒤 · 기술 = 날아가는 이펙트가 닿을 때. 앞 타가 끝나야 다음 타가 시작한다 (SEQ.free). 그림이 아직 걸어오는 중이면 닿은 뒤에 (전설 행동의 「이동 후 공격」).
//   그 타에서 나온 것은 모두 닿는 시각에 보인다: 피해 숫자 · 빗나감 · 맞는 효과(J.hit) · 체력 막대(_hpLag) · 쓰러짐(_dieT — actors.js). 쏘는 그림(탄 · 광선 · 기술 이펙트)은 시작 시각에.
//   엔진의 효과(rt.fx)에는 보일 시각만 적어 두고(_wait · _at) 그리는 쪽(fxlayer.js drawFx)이 그때 꺼낸다. 시각은 한 프레임의 엔진 틱이 다 끝난 뒤(마이크로태스크 flush) 정한다 — 탄의 그림이 타보다 먼저 올 수도 있어서.
//   엔진은 화면이 다 보여 줄 때까지 다음 차례 · 전투 끝을 기다린다 (G.Turn.busy · G.Turn.hold).
//   실시간 전투(원정 — fight.js startRT)에서는 SEQ.rt: 줄 세우지 않는다. 규칙의 판정이 곧 그 순간이라 타격 · 효과 · 쓰러짐을 바로 보인다 (모으기 동작은 swing 사건이 미리 시작한다 — J.windup)
const SEQ = { rt: false, open: [], fxs: [], hits: [], orphans: [], free: 0, end: 0, armed: false, R: () => G.Fantasy.rt(G.S.w.fantasy),
  X: () => G.Turn.speed(G.S.w.fantasy) || 1,
  flyT: () => clamp(280 / SEQ.X(), 130, 280), // 탄이 날아가는 시간 (ms) — 배속만큼 짧아지되 바닥을 둔다 (휘두름과 같은 박자)
  arm() { if (!SEQ.armed) { SEQ.armed = true; queueMicrotask(SEQ.flush); } },
  busy: () => now() < SEQ.end,
  // 그 몸의 그림이 진짜 자리에 닿을 때까지 (ms): 엔진이 자리를 옮기고 같은 틱에 치는 행동은 그림이 도착한 뒤에 시작한다
  arrive(e) { if (e._dx == null) return 0; const d = Math.hypot(e._dx - e.x, e._dy - e.y); return d < .15 || d > SNAP_D ? 0 : d / (DISP_V * SEQ.X()) * 1000; },
  near: (x, y, bx, by) => Math.abs(x - bx) < .5 && y - by > -1.7 && y - by < .5, // 효과의 자리가 그 몸의 칸인가 (글자는 머리 위로 0.6~1.3칸 올려 찍는다)
  // 타 하나를 연다: far = 닿는 데 휘두름이 필요 없는 공격 (원거리 · 멀리 달아나는 상대를 치는 기회 공격)
  beat(a, tg, far) {
    const [A, B, Cc] = lungeT(), start = Math.max(now() + SEQ.arrive(a), SEQ.free), R = SEQ.R();
    const b = { a, tg, ax: a.x, ay: a.y, tx: tg.x, ty: tg.y, far, start, hit: far ? start : start + A + B, tail: far ? 90 : Cc * .5, launch: null, fx0: R.fx ? R.fx.length : 0 };
    SEQ.free = start + (far ? clamp(200 / SEQ.X(), 100, 200) : A + B + Cc * .35); // 다음 타: 근접은 닿고 조금 뒤 (마무리 동작을 끊고 이어 친다) · 원거리는 잇달아
    SEQ.end = Math.max(SEQ.end, b.hit + b.tail);
    if (far) { const i = SEQ.orphans.findIndex(o => Math.hypot(o.x - a.x, o.y - a.y) < .5); if (i >= 0) SEQ.tag(SEQ.orphans.splice(i, 1)[0], b, 0); } // 타보다 먼저 온 쏘는 그림 (몬스터: G.Foe.shot이 공격들 앞에 한 번)
    SEQ.open.push(b); SEQ.arm(); return b;
  },
  tag(o, b, role) { if (!o._beat) SEQ.fxs.push(o); o._beat = b; o._role = role; o._wait = 1; if (!role && !b.launch && !b.cast) b.launch = o; }, // role 0 = 시작할 때 (쏘는 그림) · 1 = 닿을 때 (결과)
  // 엔진이 효과를 하나 남겼다: 지금 열려 있는 타가 있으면 그 타에 붙인다 — 그 칸을 치는 타 → 그 칸에서 치는 타 → 가장 늦게 열린 타 순으로 (반격이 끼어도 제 타에)
  onFx(o) {
    const L = SEQ.open, launch = o.k === 'proj' || o.k === 'beam' || o.k === 'chain' || o.k === 'bolt' || o.k === 'cast';
    if (launch) { for (let i = L.length - 1; i >= 0; i--) { const b = L[i]; if (b.far && !b.launch && !b.cast && Math.hypot(o.x - b.ax, o.y - b.ay) < .5) return SEQ.tag(o, b, 0); } if (o.x != null) SEQ.orphans.push(o); return; }
    if (!L.length || o.x == null) return;
    let b = null; for (let i = L.length - 1; i >= 0 && !b; i--) if (SEQ.near(o.x, o.y, L[i].tx, L[i].ty)) b = L[i];
    for (let i = L.length - 1; i >= 0 && !b; i--) if (SEQ.near(o.x, o.y, L[i].ax, L[i].ay)) b = L[i];
    SEQ.tag(o, b || L[L.length - 1], 1);
  },
  // 기술 이펙트가 닿기까지 (ms): 날아가는 것은 나는 시간 · 스스로 날아가는 탄(마법 화살)은 그 그림의 박자 · 자리에서 터지는 것은 짧게
  castT(c) {
    if (c.mode === 'me') return 0; const m = G.PFX?.mods[c.id]?.meta, near = clamp(150 / SEQ.X(), 80, 150);
    if (c.mode === 'to' || c.mode === 'all' || !m) return near;
    if (m.options?.reach != null) return (c._fly = clamp(450 / SEQ.X(), 220, 450)); // 스스로 날아가는 탄: 그림을 이 시간에 닿게 빨리 돌린다 (pfx.js playCast — 원래 박자로는 1.1초)
    return c.mode === 'fly' ? (c._fly = SEQ.flyT()) : near;
  },
  // 기술 하나 (G.SkillFx.cast가 남긴 cast 효과 c): 그 기술이 남긴 효과(n0부터) · 타격을 이 타에 묶는다. 기술 안에서 무기로 쳤으면(연타 · 가르기) 그 첫 휘두름과 같은 박자
  cast(R, a, c, n0) {
    let rider = null; if (G.Skill.SK[c.sk]?.rider) for (let i = SEQ.open.length - 1; i >= 0 && !rider; i--) if (SEQ.open[i].a === a && !SEQ.open[i].cast) rider = SEQ.open[i]; // 맞히면 붙는 기술(강타): 그 타가 닿는 순간에 함께
    const inner = rider || SEQ.open.find(b => b.a === a && b.fx0 >= n0), start = rider ? rider.hit : inner ? inner.start : Math.max(now() + SEQ.arrive(a), SEQ.free);
    const b = { a, tg: null, ax: a.x, ay: a.y, tx: 1e9, ty: 1e9, cast: true, far: true, start, hit: inner ? inner.hit : start + SEQ.castT(c), tail: 90, launch: c, fx0: n0 };
    if (!inner) SEQ.free = start + clamp(200 / SEQ.X(), 100, 200); SEQ.end = Math.max(SEQ.end, b.hit + b.tail);
    { const i = SEQ.orphans.indexOf(c); if (i >= 0) SEQ.orphans.splice(i, 1); } for (const q of SEQ.open) if (q.launch === c) q.launch = null; /* 기술 이펙트는 쏘는 그림이 아니다 (onFx가 그 기술 안의 원거리 타에 붙였을 수 있다) */ SEQ.tag(c, b, 0);
    for (const o of R.fx.slice(n0)) if (o !== c && !o._own && (o.x != null || o.pts) && !(o._beat && o._beat.fx0 >= n0 && !o._beat.cast)) SEQ.tag(o, b, 1); // 기술 안의 휘두름에 이미 붙은 것은 그대로
    for (const h of SEQ.hits) if (h.fx0 >= n0 && !(h.b && h.b.fx0 >= n0)) h.b = b;
    SEQ.open.push(b); SEQ.arm();
  },
  // 이번 프레임의 엔진 틱이 다 끝났다: 타마다 닿는 시각을 굳히고, 붙은 효과 · 타격 · 쓰러짐에 시각을 적는다
  flush() {
    SEQ.armed = false; const n = now(), R = SEQ.R();
    for (const b of SEQ.open) { if (!b.far || b.cast) continue;
      if (!b.launch && R.fx) { const p = SEQ.open.find(q => q !== b && q.a === b.a && q.launch && !q.cast); if (p && p.launch.k !== 'cast') { const o = {}; for (const k in p.launch) if (k[0] !== '_') o[k] = p.launch[k]; o.t = o.max; R.fx.push(o); SEQ.tag(o, b, 0); } } // 여러 번 쏘는 몬스터: 탄도 타마다
      const o = b.launch; b.fly = !o ? 0 : o.k === 'proj' ? SEQ.flyT() : o.k === 'cast' ? SEQ.castT(o) : 0; b.hit = b.start + b.fly; SEQ.end = Math.max(SEQ.end, b.hit + b.tail); }
    for (const o of SEQ.fxs) { const b = o._beat; o._beat = null; o._at = o._role ? b.hit : b.start; if (o.k === 'proj' && b.launch === o) o._fly = b.fly; if (o._at <= n + 4) { o._at = 0; o._wait = 0; } }
    for (const h of SEQ.hits) h.e._hitDue = 0;
    for (const h of SEQ.hits) { const at = h.b ? h.b.hit : 0; if (at > n + 4) { h.e._hitDue = Math.max(h.e._hitDue, at); setTimeout(() => hitNow(...h.args), at - n); } else hitNow(...h.args); }
    for (const d of typeof DYING !== 'undefined' ? DYING : []) if (d.e._diePend) { d.e._diePend = false; d.e._dieT = Math.max(n, d.e._hitDue || 0); } // 쓰러지는 연출은 마지막 타가 닿을 때부터 (actors.js)
    SEQ.open.length = SEQ.fxs.length = SEQ.hits.length = SEQ.orphans.length = 0;
  } };
{ const fx0 = G.fx; G.fx = function (R, o) { const n0 = R.fx ? R.fx.length : 0; fx0.apply(this, arguments); if (R.fx && R.fx.length > n0 && o.k !== 'emote' && !SEQ.rt) SEQ.onFx(o); };
  const cast0 = G.SkillFx.cast; G.SkillFx.cast = function (R, a, k, seen, n0) { const m0 = R.fx ? R.fx.length : 0; cast0.apply(this, arguments); const c = R.fx && R.fx.length > m0 ? R.fx[R.fx.length - 1] : null; if (c && c.k === 'cast' && c.who === a && !SEQ.rt) SEQ.cast(R, a, c, n0 || 0); };
  G.Turn.busy = () => SEQ.busy(); }
// 타격: 그 공격의 타가 닿을 때 보인다 (열린 타가 없으면 바로). 체력 막대는 그때까지 맞기 전 값으로 (_hpLag — actors.js hpShown)
J.hit = (id, e, power = 0, from, dmg = 0, dtype = null) => {
  if (SEQ.rt) return hitNow(id, e, power, from, dmg, dtype);
  const L = SEQ.open; let b = null; if (from) for (let i = L.length - 1; i >= 0 && !b; i--) if (L[i].a === from && !L[i].cast) b = L[i];
  if (!b && L.length) b = L[L.length - 1]; // 맞은 쪽의 반응(화염 방패 · 질책)도 그 타가 닿을 때
  const kill = e.kind === 'mon' ? e.hp <= 0 : dmg >= e.hp; // 이 타가 끝냈나 (엔진: 몬스터는 깎은 뒤 · 동료는 깎기 전에 부른다)
  e._hitDue = now() + 6e4; e._hpLag = (e._hpLag || 0) + dmg;
  SEQ.hits.push({ e, b, fx0: SEQ.R().fx ? SEQ.R().fx.length : 0, args: [id, e, power, from, dmg, dtype, kill] }); SEQ.arm(); };
const hitNow = (id, e, power = 0, from, dmg = 0, dtype = null, kill0) => { e._hit = now(); e._hitP = power; e._hpLag = Math.max(0, (e._hpLag || 0) - dmg);
  if (win.map && inWin(e.x, e.y)) { // 화면 안 타격만
    const R = rt(), crowd = (R?.party?.length || 0) + (R?.mons?.filter(o => o.hp > 0 && o.aggro).length || 0), damp = crowd > 16 ? 16 / crowd : 1; // 큰 전투: 한 대 한 대는 작게
    const mon = e.kind === 'mon', kill = kill0 != null ? kill0 : mon ? e.hp <= 0 : dmg >= e.hp, r = Math.min(1, dmg / (e.max || 1)), big = mon && (e.boss || e.major && e.s >= 2), me = !mon && (e.merc || e === rt()?.hero);
    // 쌓는 양: 체력 대비 피해 · 치명타 · 처치. 우리 편이 맞으면 더 크게 (위기감)
    JU.add((.05 + r * (me ? .7 : .45) + (power >= .25 ? .15 : 0) + (kill ? .2 : 0)) * damp + (kill && big ? .55 : 0));
    if (from) { const a = project(wx(from.x), wy(from.y), 0), b = project(wx(e.x), wy(e.y), 0); JU.push(b.sx - a.sx, b.sy - a.sy, (2.5 + r * 6 + (kill ? 3 : 0) + (power >= .25 ? 2 : 0)) * damp); }
    if (kill && big) JU.freeze(160); else if (damp < 1) { if (me && e === R?.hero && r > .3) JU.freeze(55); } // 큰 전투는 큰 놈 처치 · 단장 위기만 멈춘다
    else if (kill) JU.freeze(70); else if (power >= .25) JU.freeze(45); else if (me && r > .3) JU.freeze(55);
    // 약한 손맛 (2026-11-23): 치명타 · 큰 놈 처치는 화면이 살짝 번쩍, 처치는 잠깐 느려진다 (큰 전투에서는 느려짐 없이)
    if (power >= .25) JU.flash(.1); if (kill && big) JU.flash(.22); if (kill && damp === 1) JU.slow(big ? 450 : 160, big ? .35 : .5);
  }
  // 피격 이펙트 (2026-11-27 Polished Crawl식): 맞은 자리(때린 쪽을 향한 몸 가장자리)에서 · 속성마다 다른 모양 · 강도 셋(가벼움 · 묵직함 · 강타)으로 크기와 파편이 달라진다
  //   강도 = 체력 대비 피해 (12% · 30%) · 치명타는 늘 강타. 원소 피해(불 · 냉기 · 번개 · 산 · 독 · 사령 · 광휘 · 천둥 · 역장 · 정신)는 그 원소의 작은 터짐 + 바닥에 잠깐 흔적 (G.decal)
  if (win.map && inWin(e.x, e.y)) {
    const r2 = Math.min(1, dmg / (e.max || 1)), tier = power >= .25 || r2 >= .3 ? 2 : r2 >= .12 ? 1 : 0, K = [1, 1.3, 1.75][tier];
    const ex0 = e._dx == null ? e.x : e._dx, ey0 = e._dy == null ? e.y : e._dy; let cx = ex0, cy = ey0;
    if (from) { const dx = from.x - ex0, dy = from.y - ey0, l = Math.hypot(dx, dy) || 1, o2 = Math.min(.32, l * .5); cx += dx / l * o2; cy += dy / l * o2; } // 맞은 자리: 때린 쪽을 향해 몸 가장자리
    const el = IMPACT_EL[dtype], flip = !!from && (from.x - from.y) > (e.x - e.y), p = project(wx(cx), wy(cy), 1.4);
    let ok = el && el[0] ? pfx(el[0], wx(cx), wy(cy), Z_CHEST, { flip, k: K }) : null; // 번개만 짧은 그림 이펙트 (0.9초) — 나머지 원소는 픽셀 터짐
    if (el) G.burst(p.sx, p.sy, el[1], tier);
    if (!el || tier >= 1) ok = pfx(power >= .25 ? 'impacts/crit-hit' : dtype === 'bludgeoning' || (!dtype && e.kind !== 'mon') ? 'impacts/blunt-hit' : 'impacts/hit-spark', wx(cx), wy(cy), Z_CHEST, { flip, k: (el ? .9 : 1.15) * K }) || ok;
    if (!el && (!ok || tier)) spark(p.sx, p.sy, [5, 10, 18][tier] + (power * 10 | 0), e.kind === 'mon' ? [rgb(255, 250, 220), rgb(255, 210, 90), rgb(240, 130, 60)] : [rgb(190, 40, 44), rgb(236, 90, 70), rgb(255, 220, 200)], [55, 70, 95][tier]); // 강할수록 파편이 많고 멀리
    if (el && G.decal) G.decal(ex0, ey0, el[1], .45 + tier * .15); // 원소 흔적 (1.3~2.8초)
  }
  if (from) { const dx = e.x - from.x, dy = e.y - from.y, l = Math.hypot(dx, dy) || 1; e._kx = dx / l; e._ky = dy / l; } };
// 원소 피해 → [그림 이펙트(번개만) · 터짐 · 흔적 종류] (sprites.js G.burst · G.decal)
const IMPACT_EL = { fire: [null, 'fire'], cold: [null, 'cold'], lightning: ['lightning/zap-hit', 'shock'], thunder: [null, 'shock'], acid: [null, 'acid'], poison: [null, 'poison'], necrotic: [null, 'necro'], radiant: [null, 'holy'], force: [null, 'arcane'], psychic: [null, 'arcane'] };
J.shake = (id, amp = 4) => JU.add(Math.min(1, amp / 12)); // 함정 · 미믹 · 전멸: 세기(px)를 흔들림 값으로
J.finish = () => { JU.add(.6); JU.freeze(200); JU.flash(.32); JU.slow(800, .3); }; // 우두머리 처치: 크게 흔들고 · 번쩍 · 잠깐 멈췄다가 느리게
// 근접 공격의 궤적: 모으기가 끝날 때 (그때 그림이 선 자리에서)
const slashFx = (a, tg) => { const flip = (tg.x - tg.y) < (a.x - a.y), ax = wx(a._dx == null ? a.x : a._dx), ay = wy(a._dy == null ? a.y : a._dy); if (a.kind === 'mon') { const beast = STYLE(a.n || '') === 'quad'; return pfx(beast ? 'melee/claw-swipe' : 'melee/sword-slash', ax, ay, 0, { flip, k: 1.5, palette: FOE_SLASH }); }
  const id2 = SWING[(a.merc || f.leader).cls] || 'melee/sword-slash'; return pfx(id2, ax, ay, 0, { flip, k: id2 === 'melee/heavy-cleave' ? 2.2 : 1.4 }); };
// 실시간 전투의 휘두름 (fight.js swing 사건): 판정까지 ms — 근접은 모으기 동작이 그때 끝나 휘두름이 시작되게 늦춰 시작한다 · 원거리는 바로 (쏘는 자세)
J.windup = (a, tg, ms, ranged) => {
  a._wuT = now(); const dx = tg.x - a.x, dy = tg.y - a.y, l = Math.hypot(dx, dy) || 1, go = () => { a._lu = now(); a._lx = dx / l; a._ly = dy / l; };
  if (ranged) return go();
  a._mel = now() + ms + 400; // 원거리 직업이 곁의 적을 무기로 친다: 그동안 그림도 근접 휘두름으로 (actors.js isRanged)
  const A = lungeT()[0]; setTimeout(() => { go(); setTimeout(() => slashFx(a, tg), A); }, Math.max(0, ms - A));
};
J.lunge = (id, a, tg) => {
  if (SEQ.rt) { if (now() - (a._wuT ?? -1e9) < 700) return; return J.windup(a, tg, 0, a.kind === 'mon' ? !!G.Foe.ranged(a) : !!isRanged(a) || Math.hypot(tg.x - a.x, tg.y - a.y) > 3.5); } // 실시간: 휘두름 사건이 이미 동작을 시작했다 (몬스터의 맞는 쪽 함수가 판정 때 또 부른다). 스킬 안의 무기 공격은 바로
  const dx = tg.x - a.x, dy = tg.y - a.y, l = Math.hypot(dx, dy) || 1, tx = tg.x, ty = tg.y;
  const go = () => { a._lu = now(); a._lx = dx / l; a._ly = dy / l; };
  if (!win.map || a.kind !== 'mon' && tg.kind !== 'mon') return go(); // 같은 편에게 쓰는 치유: 동작만 (타를 열지 않는다)
  const ranged = a.kind === 'mon' ? !!G.Foe.ranged(a) : !!isRanged(a), far = ranged || l > 3.5, b = SEQ.beat(a, tg, far);
  const swing = () => slashFx(a, tg);
  const start = () => { go(); if (far) return; setTimeout(swing, lungeT()[0]);
    const n = now(); while (SWUNG.length && n - SWUNG[0].t > 600) SWUNG.shift(); SWUNG.push({ x: tx, y: ty, t: n }); }; // 이 휘두름을 그렸다 — 같은 타격의 픽셀 호(엔진의 'slash')는 겹쳐 그리지 않는다 (fxlayer drawFx)
  const d = b.start - now(); if (d > 4) setTimeout(start, d); else start();
};
const SWUNG = [];
// 저장 (DESIGN.md 137): 시험용 주소가 아니면 이어서 한다. 옛 화면(index.html)의 저장과 섞지 않는다
G.isoFx = (id, ex, ey, o) => pfx(id, wx(ex), wy(ey), (o && o.z) || 0, o || {});
// 무덤: 죽은 자리에 남는다
const graves = []; const die0 = G.Story.die;
G.Story.die = function (ff, r, p) { graves.push({ x: p.x, y: p.y, map: r.map }); pfx('spawn/soul-rise', wx(p._dx ?? p.x), wy(p._dy ?? p.y), 0, { body: p }); return die0.call(this, ff, r, p); };

// ───── 시험 층 ─────
// 'floor': 방 넷을 복도로 이은 층 (옛 튜토리얼 지도 모양) · 'fight': 방 하나
const TestFloor = (() => {
  const LAYOUT = {
    floor: { w: 36, h: 15, rooms: [['A', '입구', 2, 4, 6, 6], ['B', '곁방', 11, 2, 6, 5], ['C', '안쪽 방', 13, 9, 6, 5], ['D', '계단 방', 24, 3, 9, 8]], links: [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D']] },
    fight: { w: 20, h: 14, rooms: [['H', '복도', 1, 6, 4, 3], ['A', '전투 방', 6, 2, 12, 10]], links: [['H', 'A']] }, // 복도로 들어와 방에서 맞닥뜨린다
    dragon: { w: 36, h: 24, rooms: [['H', '복도', 1, 11, 4, 3], ['A', '용의 둥지', 6, 2, 28, 20]], links: [['H', 'A']] }, // 용 보스 시험 (?scene=dragon): 넓은 방에 용 하나
    door: { w: 24, h: 16, rooms: [['H', '복도', 1, 6, 8, 4], ['A', '고블린 방', 10, 2, 12, 12]], links: [['H', 'A']] }, // 문 앞 준비: 복도 끝 잠긴 문 (9, 8) 너머 고블린 방
  };
  function build(kind = 'floor') {
    const L = LAYOUT[kind], W = L.w, H = L.h, c = new Array(W * H).fill('#'), ix = (x, y) => y * W + x, cut = (x, y) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) c[ix(x, y)] = '.'; };
    const rooms = L.rooms.map(([id, title, x, y, w, h]) => { for (let v = y; v < y + h; v++) for (let u = x; u < x + w; u++) cut(u, v); return { id, title, x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), tags: ['hall'] }; });
    const by = id => rooms.find(r => r.id === id);
    for (const [a, b] of L.links) { const p = by(a), q = by(b); let x = p.cx, y = p.cy; while (x !== q.cx) { cut(x, y); x += Math.sign(q.cx - x); } while (y !== q.cy) { cut(x, y); y += Math.sign(q.cy - y); } cut(x, y); }
    const start = rooms[0], end = rooms[rooms.length - 1];
    if (kind === 'floor') c[ix(end.cx, end.cy)] = '>';
    return { w: W, h: H, c, kindAt: new Uint8Array(W * H), poi: {}, passChars: '.>,', ver: 1, dist: {}, rooms, start, end, fixed: true, title: kind === 'fight' ? '시험 전투' : '시험 층' };
  }
  // 파티: 파이터 + 소서러 · 클레릭, 3레벨 (3단계에서 G.Char로 바꾼다). 적: fight일 때 셋
  // picks (탐사 층): 선술집에서 고른 사람들(첫 사람이 앞장) 또는 직업 이름들 — 판마다 새 모험가, 1레벨
  function world(kind = 'floor', map0 = null, picks = null) {
    G.newState();
    const f = G.S.w.fantasy, adopt = p => (typeof p === 'string' ? (m => { if (m.lv >= 3) m.adv = Object.keys(G.D.ADV).find(k => G.D.ADV[k].base === p) || null; return G.Party.forge(m); })(G.Party.trim(G.Guild.make(f, p, { lv: G.Party.START_LV, ab: G.Party.stdAb(p) }))) : { ...p, uid: f.nextUid = (f.nextUid || 0) + 1, lv: Math.max(G.Party.START_LV, p.lv || 1), xp: 0 });
    if (picks) f.leader = { ...adopt(picks[0]), lead: true }; // 앞장도 고른 사람 그대로 (시험 주소의 직업 이름도 — 엔진이 굴린 단장이 서지 않게)
    const L = G.Guild.leader(f);
    const lv = kind === 'crawl' ? G.Party.START_LV : kind === 'dragon' ? +q.get('lv') || 12 : 3; // 용 시험은 12레벨 (계획: 4인 12레벨 안팎) // 탐사 층은 시작 레벨에서 전투로 큰다 · 시험 장면은 3레벨
    f.leaderNew = false; f.autoTr = f.autoParty = false; f.askMeet = false; L.lv = lv;
    const ms = kind === 'crawl' ? (picks || []).slice(1).map(adopt) : (kind === 'dragon' ? ['paladin', 'mage', 'cleric'] : ['mage', 'cleric']).map(c => G.Guild.make(f, c, { lv })); f.mercs.push(...ms); f.lineup = ms.map(m => m.uid); // 탐사 층: 선술집에서 고른 파티 (던전 안 영입은 없다)
    f.floor = f.maxFloor = f.start = f.checkpoint = 1; f.town = true;
    if (kind === 'crawl') G.Party.members(f).forEach(m => G.Party.place(f, m)); // 전투 자리 (클레릭은 앞줄)
    const r = G.Fantasy.rt(f); G.Fantasy.syncAllies(f);
    f.town = false; r.phase = 'explore'; r.turn = null; r.mons = []; r.chests = []; r.fields = [];
    const m = r.map = map0 || build(kind), s = m.start;
    r.party.forEach((p, i) => { p.x = s.cx - 1 + i; p.y = s.cy + (i % 2); p._dx = p._rx = p.x; p._dy = p._ry = p.y; });
    if (kind === 'door') { // 문 앞 준비 시험: 문은 닫혀 있고(벽 칸) 방은 아직 안 보인다. 적은 잠들었거나 모른다
      const A = m.rooms.find(q => q.id === 'A'); m.door = { x: 9, y: 8 }; G.Floor.setTiles(m, [m.door.y * m.w + m.door.x], '#');
      [['고블린 졸개', A.x + 3, A.cy - 2], ['고블린 졸개', A.x + 5, A.cy + 2], ['홉고블린', A.x + 8, A.cy]].forEach(([n, x, y]) => { const nm = G.D.F.mon[n] ? n : Object.keys(G.D.F.mon)[0]; G.Fantasy.spawnMon(r, 1, { n: nm, ...G.D.F.mon[nm] }, x, y, false, { major: true }); });
      for (const o of r.mons) { o.aggro = false; o.spotted = false; } G.Prep.prime(r.mons);
      r.seen = new Uint8Array(m.w * m.h); for (let y = 5; y <= 10; y++) for (let x = 0; x <= 9; x++) r.seen[y * m.w + x] = 1; r.seenVer = (r.seenVer || 0) + 1;
      G.Fantasy.refreshEnts(r); return { f, r };
    }
    if (kind === 'dragon') { // 용 보스 시험: ?mon=이름 (기본 붉은 성룡)
      const n = G.D.F.mon[q.get('mon')] ? q.get('mon') : '붉은 성룡', A = m.rooms.find(q2 => q2.id === 'A');
      G.Fantasy.spawnMon(r, 10, { n, ...G.D.F.mon[n] }, A.x + 6, A.cy, true, { major: true, spotted: true }); // 방 안쪽 끝(A.x + A.w − 7)이면 카메라 밖이라 안 보였다 (2026-11-20)
    }
    if (kind === 'fight') {
      const names = ['고블린 졸개', '고블린 졸개', '홉고블린'].map(n => G.D.F.mon[n] ? n : Object.keys(G.D.F.mon)[0]);
      const A = m.rooms.find(q => q.id === 'A') || s;
      names.forEach((n, i) => G.Fantasy.spawnMon(r, 1, { n, ...G.D.F.mon[n] }, A.x + A.w - 3, A.y + 2 + i * 2, false, { major: true, spotted: true }));
    }
    r.seen = new Uint8Array(m.w * m.h).fill(1); r.seenVer = (r.seenVer || 0) + 1;
    G.Fantasy.refreshEnts(r); if (G.Sight?.update) G.Sight.update(r);
    return { f, r };
  }
  return { build, world };
})();
// 탐사 층 (3단계): 지도 시제품의 생성기 · 규칙으로 한 층 (CRAWL). ?fight=test는 시험 전투 방, ?seed=숫자로 같은 층
G.Reward.on = true; // 새 게임: 경험치 3배 · 레벨업은 고르기 (설계 5-12)
const TEST_FIGHT = !!q.get('fight'); // ?fight=test: 탐사 층 없이 시험 전투 방 하나
const SCENE = q.get('scene'); // ?scene=door: 문 앞 준비 시험 (복도 + 잠긴 문 + 고블린 방)
G.Turn.smooth = !q.get('steps'); // 흐르는 턴제 (?steps=1이면 옛 방식: 범위 칠하기 · 차례마다 쉼)
// 선술집 (ROGUELIKE_PLAN 0-0): 판은 선술집에서 파티를 골라 시작한다. 고른 파티는 화면을 다시 열며 넘어온다 (TAVERNUI.takeParty).
// ?seed= · ?auto= · ?party=직업,직업 이면 선술집 없이 바로 층으로 (시험 · 캡처용 — 기본은 파이터 · 클레릭)
const PICKS = TAVERNUI.takeParty() || (q.get('party') || q.get('seed') || q.get('auto') ? (q.get('party') || 'dragoon,cleric').split(',') : null);
const DIVE = typeof DIVE_MODE !== 'undefined' && DIVE_MODE; // dive.html: 원정 모드 (js/app/dive_ui.js — 길드 · 자동 원정)
const TAVERN = !PICKS && !SCENE && !TEST_FIGHT && !DIVE;
const W0 = DIVE ? DIVEUI.world() : SCENE === 'dragon' ? TestFloor.world('dragon') : SCENE === 'door' ? TestFloor.world('door') : SCENE === 'reward' ? TestFloor.world('fight') : SCENE === 'rooms' ? TestFloor.world('crawl', CRAWL.roomStart(+q.get('i') || 0), PICKS || ['dragoon', 'cleric']) : TEST_FIGHT ? TestFloor.world('fight') : TestFloor.world('crawl', CRAWL.start(+q.get('seed') || ((Math.random() * 1e6) | 0), PICKS || ['dragoon']), PICKS);
if (DIVE) DIVEUI.attach(W0.r); else if (SCENE === 'door') CRAWL.doorTest(W0.r); else if (SCENE === 'reward') CRAWL.rewardTest(W0.r); else if (SCENE === 'rooms') CRAWL.roomsTest(W0.r); /* 방 검수 (js/explore/rooms.js) */ else if (TAVERN) { TAVERNUI.open(W0.f, CRAWL.renown()); TITLEUI.open(W0.f, null); /* 타이틀은 선술집 위에 덮는다 (이 탭에서 처음 열 때만) */ } else if (!TEST_FIGHT && SCENE !== 'dragon') CRAWL.attach(W0.r); else CRAWL.fightTest(W0.r); // 용 시험도 시험 전투 길로
const f = W0.f, rt = () => W0.r;
addEventListener('error', e => { document.body.dataset.err = String(e.message || e); });
if (q.get('end')) document.addEventListener('DOMContentLoaded', () => { const d = document.createElement('div'); d.className = 'record-stub'; d.textContent = '층 끝 화면 자리 (7단계)'; document.body.append(d); });
// 자판 (PC): 숫자 1~9 = 창의 n번째 선택지 · Enter / Space = 으뜸 단추(시작 · 계속 · 확인) · Esc = 닫기. 글자를 치는 칸은 없으니 늘 받는다
addEventListener('keydown', ev => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
  const $q = s => document.querySelector(s), vis = b => b && !b.disabled && b.offsetParent !== null;
  if (ev.key === 'Enter' || ev.key === ' ') {
    const b = ['#titlescreen .tt-go', '#checkroll', '#gearwin .gw-go', '#reward .rw-go:not(.rw-keep)', '#dicepick .go', '#tavern .tv-take', '#tavern .tv-go', '#dv-dep .dp-go'].map($q).find(x => x && (x.id === 'checkroll' || vis(x)));
    if (b) { ev.preventDefault(); b.click(); } return;
  }
  if (ev.key === 'Escape') { const b = ['#gearwin .gw-go', '#csheet .sh-x', '#tavern .tv-x'].map($q).find(vis); if (b) { ev.preventDefault(); b.click(); } return; }
  if (/^[1-9]$/.test(ev.key) && !$q('#checkroll')) {
    const box = ['#gearwin .gw-who', '#reward .rw-cards', '#exitsign', '#crawlscene'].map($q).find(x => x), b = box && [...box.querySelectorAll('button')].filter(x => !x.classList.contains('x'))[+ev.key - 1];
    if (vis(b)) { ev.preventDefault(); b.click(); }
  }
});
