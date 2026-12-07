'use strict';
// 쿼터뷰 전투 (화면 쪽): 규칙은 실시간 루프 G.Battle (js/game/battle.js) — 여기는 전투 시계(배속) · 사건 그리기 · 직접 조종 · 끝 판정뿐. 규칙은 화면을 기다리지 않는다.
// 쓰는 쪽(탐사 crawl.js · 시험 장면 · 원정)은 start(rt, opts)로 넘기고, 끝나면 opts.done(win, F)를 받는다. 옛 화면(index.html)과 원정(dive.html)이 같은 길로 싸운다.
const FIGHT = (() => {
  const { $, esc } = UI;
  let R = null, F = null, hold = false;
  const dieFace = r => (r.special === 'death' ? UI.px('skull') : r.value) + (r.sym ? `<i class="sy s-${r.sym}">${G.Dice.SYM[r.sym].n}</i>` : '');
  // 운명판의 칸 하나 (탐험 판정 · 왼쪽 칸이 그린다): 치명타 범위 · 자연 1 · 하플링 행운으로 다시 굴린 칸을 표시한다 (d = null이면 굴러가는 칸)
  const dieHTML = (p, d, cls = '', attr = '') => (d ? `<b class="die k-${d.kind}${G.Dice.KINDS[d.kind].sym ? ` y-${d.sym || 'none'}` : ''} ${G.Dice.mark(p, d) || ''}${d.lucky ? ' lucky' : ''} ${cls}" ${attr} title="${esc(G.Dice.KINDS[d.kind].n)}${d.lucky ? ' · 하플링 행운으로 다시 굴림' : ''}">${dieFace(d)}</b>` : `<b class="die roll ${cls}" ${attr}>?</b>`);

  // 전투 시작. opts = { n: 탐사의 방 노드, mod, intro: Map(사람 → 걸어갈 자리 — 다 걸은 뒤 전투가 시작된다), log(t, k), done(win, F), onRound(round) — 6초마다 쓰는 쪽의 일 (탐사: 전투 소리 · 증원),
  //   purse: { gold(), pay(n) } — 유지비 · 다시 굴리기 값을 낼 주머니 (없으면 공짜), lead: 직접 조종할 영웅(uid), man: 그 영웅 스킬의 수동 { get(), set(v) } }
  function start(rt, opts) {
    R = rt; R.turn = null; R.phase = 'explore'; G.S.w.fantasy.town = false;
    F = { log: () => {}, done: () => {}, purse: { gold: () => Infinity, pay: () => {} }, ...opts, acc: 0, round: 0, t: 0, intro: opts.intro ? { t: 0, to: opts.intro } : null };
    const D = G.Dice; D.party = () => R.party.filter(p => !p.dead && p.hp > 0); D.roster = () => R.party; D.cur = () => R.turn?.cur || null; D.purse = F.purse;
    startRT();
  }
  // ── 실시간 전투 (2026-11-30 — 원정 4단계, 옛 화면은 6단계): 규칙은 G.Battle이 고정 틱으로 돌린다 — 여기는 시계(배속) · 사건 그리기 · 끝 판정뿐. 규칙은 화면을 기다리지 않는다 ──
  //   배속: ×1 = 규칙의 진짜 초 (원정은 f.turnX / 2). 그림의 자리는 틱 사이만 보간한다 (e._ix · _iy — actors.js settle이 읽는다)
  //   사건(G.Feed): swing → 모으기 동작 · 원거리 탄 / cast · hit · down · up · dead → 로그 한 줄 (스킬 · 치명타 · 처치 · 쓰러짐 · 일으킴 · 죽음) / move · halt → 걷는 그림 켜고 끄기. 그 밖의 사건은 사건 그리기(FXUI)로 넘긴다
  //   피해 숫자 · 맞는 효과 · 죽는 연출은 옛 규칙 함수가 내보내는 그대로 (boot.js J.hit · G.fx — 판정 순간에 바로)
  const TICK = () => G.Battle.TUNE.TICK, BASIC_FX = { fx_holy: 'sr_sflame', fx_zap: 'sr_eb' }; // 기본 공격 소마법의 이펙트 (fantasy.js allyAttack0과 같은 표)
  const all = () => R.party.concat(R.mons, R.sums || []), bodyOf = id => F.ids.get(id) || null; // F.ids: 사건의 id → 몸 (죽어 목록에서 빠진 몸도 이름을 읽게 틱마다 적어 둔다)
  const note = () => { for (const e of all()) if (e.bid != null) F.ids.set(e.bid, e); };
  const TEMPO = +(typeof q !== 'undefined' && q.get('tempo')) || 1.2; // 원정 전투 기본 빠르기 (2026-12-03 사용자: 「전투 템포를 약간 빠르게」) — 걷기 · 휘두름 · 스킬 간격이 같이 빨라진다 (규칙 수치는 그대로)
  const rtX = () => (typeof DIVEUI !== 'undefined' && DIVEUI.on ? (G.S.w.fantasy.turnX || 2) / 2 * TEMPO : G.Turn.speed(G.S.w.fantasy)); // 원정의 turnX는 2 · 4 · 8 (옛 화면은 1 · 2 · 4)
  function startRT() {
    G.Dice.end(); F.rt = true; F.quiet = true; F.over = null; G.Feed.clear(); F.ids = new Map(); rtSel = null; rtHov = null; rtPv = null; rtNoAt = null;
    if (!F.intro) begin();
  }
  function begin() {
    if (!R.mons.some(m => m.hp > 0 && m.aggro)) for (const m of R.mons) if (m.hp > 0 && m.spotted && !m.flee) m.aggro = true; // 싸울 상대를 아직 정하지 않았으면 보이는 적 모두 (옛 화면의 시험 장면 — 예전에는 옛 Flow가 정했다)
    G.Battle.begin(G.S.w.fantasy, R, { lead: F.lead ?? null, man: !!F.man?.get() }); note(); seat(1); F.round = 1; // lead: 직접 조종하는 영웅 (crawl.js가 원정 정책에서 받아 넘긴다)
  }
  // ── 직접 조종 (5단계, 2026-11-30): 파티 중 한 명(왕관)에게 명령 — 규칙은 G.Battle.order (js/game/battle.js). 여기는 누르기 · 스킬 단추 · 바닥 표시뿐 ──
  //   바닥을 누르면 그 지점으로 · 적을 누르면 그 적을 · 아군을 누르면 쓸 수 있는 치유 스킬을 그 동료에게 (없으면 그 자리로 걷기)
  //   스킬 단추: 표적이 없는 스킬은 바로 · 표적이 필요하면 누른 뒤 적 / 아군 / 지점(범위 원)을 누른다 — 같은 단추를 다시 누르거나 맞지 않는 곳을 누르면 취소. 끝 단추 = 그 영웅 스킬의 자동 / 수동
  let rtSel = null, rtHov = null, rtPv = null, rtNoAt = null; // rtSel: 표적을 기다리는 스킬 · rtHov: 손이 올라간 바닥 [x, y] (범위 원) · rtPv: 터치로 놓아 둔 범위 원 [x, y] · rtNoAt: 거절된 곳 표시 {x, y, t}
  //   터치 (마우스처럼 올려 둘 수 없다): 범위 스킬은 첫 누름 = 원을 놓는다(끌면 따라온다) · 원 안을 다시 누르면 쓴다 · 원 밖을 누르면 원이 그리로 옮겨 간다
  // 거절 (명령을 못 받았다 · 스킬을 못 썼다 — 사건 deny): 그 스킬 단추가 흔들리며 붉게 · 단추가 없는 명령(이동 · 공격)은 누른 곳에 붉은 고리
  function rtNo(k, at) {
    const b = k && document.querySelector(`#rtbar button[data-k="${CSS.escape(k)}"]`);
    if (b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); b.onanimationend = () => b.classList.remove('no'); } else if (at) rtNoAt = { x: at[0], y: at[1], t: performance.now() };
  }
  const rtSk = () => G.Battle.skills(R), rtOrder = (c, at) => { const r = G.Battle.order(G.S.w.fantasy, R, c); if (!r.ok) rtNo(c.sk, at); return r; };
  // 누른 곳의 몸: 화면에서 몸 가운데(바닥 · 허리 · 머리 높이)에 가장 가까운 것 (손가락 크기 안)
  function bodyAt(ev) {
    const sb = $('stage').getBoundingClientRect(), X = ev.clientX - sb.left, Y = ev.clientY - sb.top; let best = null, bd = 34;
    for (const e of R.party.filter(p => !p.dead).concat(R.mons.filter(o => o.hp > 0 && o.aggro && R.seen[Math.round(o.y) * R.map.w + Math.round(o.x)]))) for (const z of [0.2, 0.8, 1.4]) { const [px, py] = UI.toStage(e._dx ?? e.x, e._dy ?? e.y, z), d = Math.hypot(px - X, py - Y); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  function rtTap(ev) {
    const lead = G.Battle.lead(R); if (!lead || lead.dead) { rtSel = null; return; }
    const [tx, ty] = UI.tileAt(ev.clientX, ev.clientY), o = bodyAt(ev), foe = o && o.kind === 'mon', ally = o && !foe && o !== lead;
    if (rtSel) {
      const s = rtSk().find(q => q.k === rtSel); if (!s) { rtSel = null; return; }
      if (s.need === 'pt' && ev.pointerType === 'touch') { // 터치: 원을 놓고 · 원 안을 다시 누르면 쓴다
        if (!rtPv || Math.hypot(tx - rtPv[0], ty - rtPv[1]) > s.r + 0.5) { rtPv = [tx, ty]; rtHov = [tx, ty]; return; }
        const [px, py] = rtPv; rtSel = null; rtPv = null; rtOrder({ sk: s.k, at: { x: px, y: py } }, [px, py]); return;
      }
      rtSel = null; rtPv = null;
      if (s.need === 'foe' && foe) rtOrder({ sk: s.k, tg: o.bid });
      else if (s.need === 'ally' && o && !foe) rtOrder({ sk: s.k, tg: o.bid });
      else if (s.need === 'pt') rtOrder(foe ? { sk: s.k, tg: o.bid } : { sk: s.k, at: { x: tx, y: ty } }, [tx, ty]);
      else rtNo(s.k); // 맞지 않는 곳: 취소 (단추가 흔들린다)
      return;
    }
    if (foe) return void rtOrder({ atk: o.bid }, [o.x, o.y]);
    const h = ally && rtSk().find(q => q.need === 'ally' && q.heal && q.ok); if (h) return void rtOrder({ sk: h.k, tg: o.bid });
    rtOrder({ move: ally ? { x: o.x, y: o.y } : { x: tx, y: ty } }, [tx, ty]);
  }
  // 스킬 단추 줄 (화면 오른쪽 아래, 파티 칸 위): 왕관 얼굴 · 스킬마다 아이콘 + 쿨타임 덮개 · 남은 초 / 자동 · 수동
  function rtBar() {
    let el = $('rtbar'); const lead = F?.rt && R.bt ? G.Battle.lead(R) : null;
    if (!lead) { el?.remove(); $('rtsvg') && ($('rtsvg').innerHTML = ''); window.RT_GROUND = null; rtSel = null; rtPv = null; return; }
    const sk = rtSk(), man = !!R.bt.man;
    if (rtSel && !sk.some(s => s.k === rtSel && s.ok)) rtSel = null;
    if (!rtSel) rtPv = null; G.Battle.reserve(R, rtSel); // 표적을 고르는 동안 AI가 그 스킬을 쓰지 않게
    if (!el) { el = document.createElement('div'); el.id = 'rtbar'; const stop = ev => ev.stopPropagation(); el.onpointerdown = stop; el.onpointerup = stop; $('stage').append(el);
      el.onclick = ev => { ev.stopPropagation(); const b = ev.target.closest('button'); if (!b || b.disabled) return;
        if (b.dataset.m != null) { const v = !R.bt.man; G.Battle.manual(R, v); F.man?.set(v); return; }
        const s = rtSk().find(q => q.k === b.dataset.k); if (!s) return; if (!s.ok) return void rtNo(s.k); // 쿨타임 중: 흔들림
        if (!s.need) { rtSel = null; rtOrder({ sk: s.k }); return; }
        rtSel = rtSel === s.k ? null : s.k; rtPv = null; }; }
    const k = `${lead.bid}|${lead.dead ? 1 : 0}|${man}|${rtSel}|${sk.map(s => s.k + (s.ok ? 1 : 0)).join()}`;
    if (el.dataset.k !== k) { el.dataset.k = k; el.classList.toggle('down', !!lead.dead);
      el.innerHTML = `<span class="rb-me"><canvas width="26" height="30"></canvas>${UI.px('crown')}</span>` + sk.map(s => `<button data-k="${esc(s.k)}" class="${s.ok ? 'ok' : ''}${rtSel === s.k ? ' on' : ''}" style="background-image:url(${SKUI.icon(s.k)})" title="${esc(G.D.MSKILLS[s.k]?.n || s.k)}"${lead.dead ? ' disabled' : ''}><u></u></button>`).join('') + `<button data-m class="rb-m${man ? ' man' : ''}">${man ? '수동' : '자동'}</button>`;
    }
    { const cv = el.querySelector('canvas'); if (cv && !cv.dataset.ok && lead.merc && UI.face(cv, lead.merc)) cv.dataset.ok = '1'; } // 인형 그림이 늦게 실리면 다음 프레임에 다시
    for (const b of el.querySelectorAll('button[data-k]')) { const s = sk.find(q => q.k === b.dataset.k); if (!s) continue; const p = s.cd > 0 ? Math.max(0.02, Math.min(1, s.cd / Math.max(1, s.full))) : 0; b.style.setProperty('--skp', p.toFixed(3)); const t = s.cd > 0 ? String(Math.ceil(s.cd)) : ''; if (b.firstChild.textContent !== t) b.firstChild.textContent = t; }
    { const sb = $('stage').getBoundingClientRect(), pc = document.body.classList.contains('dv-pc'), dk = pc ? $('dv-dock') : $('dv-bar')?.querySelector('.dv-ps'), lp = pc && $('dv-logp')?.getBoundingClientRect(), r = dk?.getBoundingClientRect(), top = Math.min(r?.height ? r.top : sb.bottom, lp?.height ? lp.top : sb.bottom); el.style.bottom = `${Math.max(8, sb.bottom - top + 8)}px`; } // 아래 파티 칸 바로 위 (넓은 화면은 오른쪽 아래 로그 판 위 — 로그를 가리지 않게)
    // 바닥 표시: 조종 영웅의 발밑 고리 (인물 밑 — render/props.js) · 걸어갈 지점 · 지정한 적 · 고른 스킬의 사거리와 범위 원
    const c = G.Battle.cmd(R), tg = c && c.tg != null ? bodyOf(c.tg) : null, pos = e => [e._dx ?? e.x, e._dy ?? e.y], [lx, ly] = pos(lead);
    window.RT_GROUND = lead.dead ? null : [{ x: lx, y: ly, r: G.Battle.rad(lead) + 0.08, col: [255, 214, 90] }];
    const sv = UI.svg('rtsvg', 3), s = rtSel && sk.find(q => q.k === rtSel), ring = (x, y, r, cls) => `<path class="${cls}" d="${UI.ring(x, y, r)}"/>`; let h = '';
    if (c?.k === 'move' && c.x != null) h += ring(c.x, c.y, 0.3, 'rt-to');
    if (tg && (c.k === 'atk' || c.k === 'sk')) h += ring(...pos(tg), G.Battle.rad(tg) + 0.15, c.k === 'sk' ? 'rt-sk' : 'rt-tg');
    if (s) { const rr = Math.max(s.rng ?? 0, 1.5), hv = rtPv || rtHov;
      if (s.rng && !rtCovers(lx, ly, rr)) h += ring(lx, ly, rr, 'rt-rng'); // 사거리가 화면을 다 덮으면 원을 그리지 않는다 (어디든 닿는다)
      if (s.need === 'pt' && hv) h += ring(hv[0], hv[1], s.r + 0.5, (Math.hypot(hv[0] - lx, hv[1] - ly) <= (s.rng == null ? 99 : rr) ? 'rt-area' : 'rt-area far') + (rtPv ? ' set' : '')); }
    if (rtNoAt) { if (performance.now() - rtNoAt.t < 450) h += ring(rtNoAt.x, rtNoAt.y, 0.35, 'rt-no'); else rtNoAt = null; }
    if (sv.dataset.h !== h) { sv.dataset.h = h; sv.innerHTML = h; }
  }
  // 사거리 원 (x, y, r)이 게임 화면의 네 모서리를 다 덮나
  function rtCovers(x, y, r) { const b = $('stage').getBoundingClientRect(); return [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]].every(([cx, cy]) => { const [tx, ty] = UI.tileAt(cx, cy); return Math.hypot(tx - x, ty - y) <= r; }); }
  // 그림의 자리: 마지막 틱 앞 자리(_px · _py)에서 지금 자리로 a만큼 (a = 덜 돌린 몫 ÷ 틱)
  function seat(a) { for (const e of all()) { if (a >= 1 || e._px == null) { e._ix = e.x; e._iy = e.y; } else { e._ix = e._px + (e.x - e._px) * a; e._iy = e._py + (e.y - e._py) * a; } } }
  const say = (t, e) => F.log(t, 'bt');
  // 쏘는 그림을 판정 순간에 맞춘다: run이 더한 효과 중 날아가는 것(탄 · 스스로 나는 이펙트)은 ms 동안 날리고, 그 자리에 바로 뜨는 것(빛줄기 · 대상에 터지는 이펙트)은 ms 뒤에 보인다
  function launch(ms, run) {
    const n0 = R.fx ? R.fx.length : 0; run(); if (!R.fx) return;
    for (const o of R.fx.slice(n0)) {
      const fly = o.k === 'proj' || (o.k === 'cast' && (o.mode === 'fly' || G.PFX?.mods[o.id]?.meta?.options?.reach != null));
      if (fly) o._fly = Math.max(1, ms); else { o._wait = 1; o._at = performance.now() + ms; }
    }
  }
  function ev(e) {
    const a = e.id != null ? bodyOf(e.id) : null, n = a ? nm(a) : '';
    switch (e.k) {
      case 'move': if (a) a._walk = true; break;
      case 'halt': if (a) a._walk = false; break;
      case 'swing': { const tg = bodyOf(e.tg); if (!a || !tg) break; const ms = e.wind * 1000 / rtX(); G.J.windup(a, tg, ms, e.ranged);
        if (e.ranged) launch(ms, () => { // 원거리 기본 공격: 모으는 동안 날아가 판정 때 닿는다
          if (a.kind === 'mon') G.Foe.shot(R, a, tg); // 몬스터: 옛 쏘는 그림 (같은 기술의 이펙트 · 화살 · 빛줄기)
          else if (a.merc) { const k = BASIC_FX[a.def?.proj]; if (k && G.SkillFx?.TABLE[k]) G.SkillFx.play(R, a, k, tg); else if (a.def?.proj) G.fx(R, { k: 'proj', key: a.def.proj, x: a.x, y: a.y, x2: tg.x, y2: tg.y, t: e.wind }); } });
        break; }
      case 'slash': if (a) { const tg = e.tg != null ? bodyOf(e.tg) : null; G.J.windup(a, tg || { x: e.x2, y: e.y2, kind: 'pt' }, e.wind * 1000 / rtX(), false); } break; // 조종 영웅의 근접 휘두르기 (맞을 몸이 없으면 헛스윙)
      case 'shot': if (a) { const ms = Math.max(60, e.t * 1000 / rtX()), to = { x: e.x2, y: e.y2, kind: 'pt' }; G.J.windup(a, to, 120, true); // 조종 영웅의 조준 사격 (G.Battle shoot): 그 방향으로 날아가 닿은 자리까지
        launch(ms, () => { const k = BASIC_FX[a.def?.proj]; if (k && G.SkillFx?.TABLE[k]) G.SkillFx.play(R, a, k, to); else G.fx(R, { k: 'proj', key: a.def?.proj || 'arrow', x: e.x, y: e.y, x2: e.x2, y2: e.y2, t: e.t }); }); } break;
      case 'cast': if (a) { R.castBy = a; say(`${n} · ${G.D.MSKILLS[e.sk]?.n || e.sk}`); } break; // castBy: 치유 집계의 주인 (dive.js statTick)
      case 'hit': { const tg = bodyOf(e.tg); if (!a || !tg) break; if (e.kill) say(`${n} → ${nm(tg)} · 처치`); else if (e.crit) say(`${n} → ${nm(tg)} · 치명타 ${e.dmg}`); break; }
      case 'door': if (a && e.on) say(`${n} · 죽음의 문턱`); break; // 죽음의 문턱 (표시는 몸의 피 흘림 · 파티 칸)
      case 'resist': if (a) { say(`${n} · 저항`); G.fx(R, { k: 'text', x: a.x, y: a.y - 1.3, s: '저항', col: '#e8d2ff', t: 0.9, sz: 0.9, pop: true }); } break; // 데스블로를 견뎠다
      case 'dead': if (a) { say(`${n} · 죽음`); if (a.merc) a._dieT = performance.now(); } break; // 영웅도 몬스터처럼 움찔 · 넘어져 사라진다 (actors.js — 예전에는 그 자리에서 몸이 바로 없어졌다)
      case 'fightEnd': F.over = { win: e.win, wait: 0.7 }; F.round = Math.max(1, Math.ceil(e.t / G.Battle.TUNE.ROUND)); tally(e.win); break;
      case 'deny': if (a && a === G.Battle.lead(R)) rtNo(e.sk, [a.x, a.y]); break; // 명령한 스킬을 못 썼다 (쿨타임 · 사거리 · 빈 바닥)
      case 'fight': break;
      default: FXUI.show(e);
    }
  }
  // 전투 결과 표지 (data-fights — 시험이 읽는다): 실시간은 규칙이 끝난 틱에 (그 뒤 화면이 쓰러지는 그림을 잠깐 더 보인다)
  const tally = win => { document.body.dataset.fights = ((parseInt(document.body.dataset.fights, 10) || 0) + 1) + (win ? 'w' : 'l'); delete document.body.dataset.fight; };
  function frameRT(dt) {
    const f = G.S.w.fantasy;
    if (F.intro) { // 걸어 들어오기 (그동안 전투는 시작하지 않는다)
      F.intro.t += dt; let left = 0;
      for (const [e, q] of F.intro.to) { const path = [q]; G.Tactics.walk(e, path, 3.2, dt); if (path.length) left++; }
      if (left && F.intro.t < 3) return true;
      G.Tactics.snap(R); F.intro = null; begin();
    }
    if (F.over) { // 규칙은 끝났다: 쓰러지는 그림이 다 넘어갈 동안만 (화면의 시간)
      if ((F.over.wait -= dt) > 0) return true;
      end(F.over.win); return true;
    }
    F.acc += hold ? 0 : dt * rtX(); let n = 0; // hold: 튜토리얼이 짚는 동안 멈춤 (tut_ui.js — 명령은 받는다)
    while (R.bt && F.acc >= TICK() - 1e-9 && n++ < 80) {
      for (const e of all()) { e._px = e.x; e._py = e.y; }
      G.Battle.step(f, R, TICK()); F.acc -= TICK(); note();
      for (const e of G.Feed.take()) ev(e);
    }
    for (const m of R.mons) if (m.hp > 0 && m.aggro && !m.spotted) { m.spotted = true; R.seen[Math.round(m.y) * R.map.w + Math.round(m.x)] = 1; R.seenVer++; } // 전투 중에 새로 선 적(분열 · 소환 · 깨어남): 나타나는 순간 보인다
    if (!R.bt && !F.over) { F.over = { win: R.party.some(p => !p.dead), wait: 0.7 }; tally(F.over.win); } // 사건 없이 끝났으면 (안전판)
    if (n > 80) F.acc = 0; // 너무 밀렸다 (창이 쉬었다 왔다): 따라잡지 않는다
    seat(R.bt ? F.acc / TICK() : 1);
    if (R.turn) R.turn.cur = null; // 마지막으로 판정한 몸이 남는다 — 머리 위 표시 · 얼굴 방향이 읽지 않게
    G.fxTick(R, dt); F.t += dt;
    if (R.bt && R.bt.round !== F.round && F.onRound) F.onRound(R.bt.round); // 쓰는 쪽의 6초 일 (탐사: 전투 소리 · 증원)
    if (R.bt) { F.round = R.bt.round; document.body.dataset.fight = `${R.bt.t.toFixed(1)}s:${R.mons.filter(m => m.hp > 0).length}foes:${R.party.filter(p => !p.dead).length}ps`; }
    return true;
  }
  // 게임 화면을 눌렀다 (crawl.js의 누르기가 전투 중이면 여기로): 직접 조종 영웅에게 명령
  function tap(ev) { if (F?.rt) rtTap(ev); }
  // 손이 올라간 바닥 (범위 스킬의 원)
  function hover(ev) { if (F?.rt) rtHov = UI.tileAt(ev.clientX, ev.clientY); }
  // 매 화면 틱. 전투 중이면 true
  function frame(dt) { return F ? frameRT(dt) : false; }
  function end(win) {
    const f = F; F = null; G.Dice.end();
    R.castBy = null; for (const e of R.party.concat(R.mons)) e._walk = false; for (const m of R.mons.filter(o => o.hp > 0 && o.flee)) G.Fantasy.removeMon(R, m); G.Fantasy.refreshEnts(R); // 달아난 적은 떠났다 (규칙은 싸울 상대가 없으면 끝낸다)
    R.turn = null;
    f.done(win, f); // 결과 표지(data-fights)는 규칙이 끝날 때 적었다 (tally)
  }
  const nm = e => e.merc?.name || e.n || e.def?.n || '?';
  // 매 화면: 직접 조종의 스킬 단추 줄
  function hud() { if (R) rtBar(); }
  // ── 원정 전: 특수 주사위 고르기 (2개까지). ?dice=gamble,doom 이면 창 없이 그대로, ?auto면 건너뛴다. 고르면 판을 다시 굴린다 (특수 주사위가 줄에 들어간다) ──
  function dicePick(open = null, need = {}) { // open: 소문으로 열린 특수 주사위 (null이면 모두) · need: 잠긴 것이 열리는 소문
    const take = list => { G.Dice.loadout = list; if (G.Dice.board) G.Dice.newBoard(); };
    if (q.get('dice') != null) return take(q.get('dice').split(',').filter(k => G.Dice.SPECIAL.includes(k)).slice(0, 2));
    if (q.get('auto')) return;
    const box = document.createElement('div'), sel = []; box.id = 'dicepick';
    const SP = G.Dice.SPECIAL, faces = k => (G.Dice.KINDS[k].faces ? G.Dice.KINDS[k].faces.map(f => (f === 'death' ? UI.px('skull') : f)).join(' · ') : k === 'twin' ? 'd20 두 번 중 높은 쪽' : '');
    const locked = k => open && (k === 'twin' || k === 'doom') && !open.includes(k);
    const draw = () => { box.innerHTML = `<h3>특수 주사위</h3><p>둘까지 골라 간다. 운명판의 줄을 굴릴 때마다 칸 하나씩에 들어간다.</p>${SP.map(k => locked(k) ? `<button disabled><b class="die">?</b><span>잠김<small>소문 ${need[k] || '?'}에 열린다</small></span></button>` : `<button data-k="${k}" class="${sel.includes(k) ? 'on' : ''}"><b class="die k-${k}">${k === 'doom' ? '☠' : k === 'gamble' ? '20' : k === 'steady' ? '10' : '↑'}</b><span>${esc(G.Dice.KINDS[k].n)}<small>${faces(k)}</small></span></button>`).join('')}<button class="go">출발${sel.length ? ` (${sel.length})` : ' (보통 주사위만)'}</button>`; };
    box.onclick = ev => { const b = ev.target.closest('button'); if (!b || b.disabled) return; if (b.classList.contains('go')) { take(sel.slice()); box.remove(); return; } const k = b.dataset.k, i = sel.indexOf(k); if (i >= 0) sel.splice(i, 1); else if (sel.length < 2) sel.push(k); draw(); };
    draw(); $('stage').append(box);
  }
  return { start, frame, hud, dicePick, tap, hover, pause: v => { hold = !!v; }, die: dieHTML, log: t => { if (F) F.log(t); }, get on() { return !!F; }, get rt() { return !!(F && F.rt); }, get quiet() { return !!(F && F.quiet); } };
})();
