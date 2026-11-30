'use strict';
// 쿼터뷰 전투 (화면 쪽): 옛 SRD 턴제 오토배틀(G.Turn · G.Flow)을 그 자리에서 돌리고 운명판(G.Dice)을 띄운다.
// 판정 · 규칙은 옛 엔진과 js/game에 — 여기는 전투 시계 · 플레이어 기다리기 · 빙고 띠와 이펙트 · 주사위가 날아가는 연출뿐. 운명판 자체는 왼쪽 칸(js/app/side.js)이 그린다.
// 쓰는 쪽(탐사 crawl.js · 시험 장면)은 start(rt, opts)로 넘기고, 끝나면 opts.done(win, F)를 받는다.
const FIGHT = (() => {
  const { $, esc } = UI;
  let R = null, F = null;
  const dieFace = r => (r.special === 'death' ? UI.px('skull') : r.value) + (r.sym ? `<i class="sy s-${r.sym}">${G.Dice.SYM[r.sym].n}</i>` : '');
  // 칸 하나: 치명타 범위 · 자연 1 · 하플링 행운으로 다시 굴린 칸을 표시한다 (d = null이면 굴러가는 칸)
  const dieHTML = (p, d, cls = '', attr = '') => (d ? `<b class="die k-${d.kind}${G.Dice.KINDS[d.kind].sym ? ` y-${d.sym || 'none'}` : ''} ${G.Dice.mark(p, d) || ''}${d.lucky ? ' lucky' : ''} ${cls}" ${attr} title="${esc(G.Dice.KINDS[d.kind].n)}${d.lucky ? ' · 하플링 행운으로 다시 굴림' : ''}">${dieFace(d)}</b>` : `<b class="die roll ${cls}" ${attr}>?</b>`);
  const name = p => esc(p.merc?.name || '동료');
  const lineName = x => (x.t === 'r' ? `${name(x.p)} 가로줄` : `${x.c + 1}열 세로줄`) + ` · ${G.Dice.SYM[x.s].n}`;

  // 전투 시작. opts = { n: 탐사의 방 노드, mod, intro: Map(사람 → 걸어갈 자리), quiet: 운명판 연출 없이 알아서, calm: 운명판 띠 · 빙고 이펙트도 없이 (원정 모드), log(t), done(win, F), onRound(round), purse: { gold(), pay(n) } — 유지비 · 다시 굴리기 값을 낼 주머니 (없으면 공짜) }
  function start(rt, opts) {
    R = rt; R.turn = null; R.phase = 'explore'; G.S.w.fantasy.town = false;
    F = { log: () => {}, done: () => {}, purse: { gold: () => Infinity, pay: () => {} }, ...opts, acc: 0, round: 0, cur: null, t: 0, intro: opts.intro ? { t: 0, to: opts.intro } : null };
    const D = G.Dice; D.party = () => R.party.filter(p => !p.dead && p.hp > 0); D.roster = () => R.party; D.cur = () => R.turn?.cur || null; D.purse = F.purse;
    if (opts.rt) return startRT(); // 원정: 실시간 루프 (운명판 · 직접 조종 · 차례 띠 없이)
    D.end(); D.sync(); // 층의 운명판은 그대로 — 새 동료의 줄만 굴린다 (판이 없으면 새로)
    // 직접 조종 (G.Ctrl): 조종하는 사람이 파티에 없으면 첫째 칸 사람을. 봇 · 알아서 하는 전투(?auto · quiet)는 아무도 조종하지 않는다
    const C = G.Ctrl; if (q.get('auto') || opts.quiet) C.clear(); else C.all(R.party.map(p => p.merc).filter(Boolean)); // 시험 (2026-11-22): 파티 전원 직접 조종
  }
  // ── 실시간 전투 (원정, 2026-11-30 4단계): 규칙은 G.Battle이 고정 틱으로 돌린다 — 여기는 시계(배속) · 사건 그리기 · 끝 판정뿐. 규칙은 화면을 기다리지 않는다 ──
  //   배속: ×1 = 규칙의 진짜 초 (f.turnX / 2 — 원정의 turnX는 2 · 4 · 8). 그림의 자리는 틱 사이만 보간한다 (e._ix · _iy — actors.js settle이 읽는다)
  //   사건(G.Feed): swing → 모으기 동작 · 원거리 탄 / cast · hit · down · up · dead → 로그 한 줄 (스킬 · 치명타 · 처치 · 쓰러짐 · 일으킴 · 죽음) / move · halt → 걷는 그림 켜고 끄기. 그 밖의 사건은 사건 그리기(FXUI)로 넘긴다
  //   피해 숫자 · 맞는 효과 · 죽는 연출은 옛 규칙 함수가 내보내는 그대로 (boot.js J.hit · G.fx — 실시간에서는 줄 세우지 않고 바로)
  const TICK = () => G.Battle.TUNE.TICK, BASIC_FX = { fx_holy: 'sr_sflame', fx_zap: 'sr_eb' }; // 기본 공격 소마법의 이펙트 (fantasy.js allyAttack0과 같은 표)
  const all = () => R.party.concat(R.mons, R.sums || []), bodyOf = id => F.ids.get(id) || null; // F.ids: 사건의 id → 몸 (죽어 목록에서 빠진 몸도 이름을 읽게 틱마다 적어 둔다)
  const note = () => { for (const e of all()) if (e.bid != null) F.ids.set(e.bid, e); };
  const rtX = () => (G.S.w.fantasy.turnX || 2) / 2;
  function startRT() {
    G.Dice.end(); G.Ctrl.clear(); F.rt = true; F.quiet = true; F.calm = true; F.over = null; G.Feed.clear(); SEQ.rt = true; F.ids = new Map(); rtSel = null; rtHov = null; rtPv = null; rtNoAt = null;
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
    if (F.over) { // 규칙은 끝났다: 쓰러지는 그림이 다 넘어갈 동안만 (화면의 시간)
      if ((F.over.wait -= dt) > 0) return true;
      end(F.over.win); return true;
    }
    F.acc += dt * rtX(); let n = 0;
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
    if (R.bt) { F.round = R.bt.round; document.body.dataset.fight = `${R.bt.t.toFixed(1)}s:${R.mons.filter(m => m.hp > 0).length}foes:${R.party.filter(p => !p.dead).length}ps`; }
    return true;
  }
  // ── 직접 조종 (G.Ctrl): 조종하는 사람의 차례면 아래 막대(눈 · 이동력 · 기술 · 차례 끝 · 자동)와 갈 수 있는 칸을 보인다. 바닥을 누르면 걷고, 적을 누르면 친다(기술을 골랐으면 그 기술로) ──
  let pickSk = null, tipK = '';
  const foeAt = (tx, ty) => R.mons.find(o => o.hp > 0 && !o.down && G.Dnd.foot(o).some(([u, v]) => u === Math.round(tx) && v === Math.round(ty)));
  const pct = p => (p == null ? '' : p >= 0.9 ? '확정' : p <= 0.1 ? '빗나감' : `${Math.round(p * 100)}%`);
  function pvTxt(v, o) { // 그 적을 누르면 일어날 일 (한 줄)
    if (pickSk) { const s = v.skills.find(q => q.k === pickSk), P = G.Ctrl.preview(G.S.w.fantasy, R, pickSk, o.e); return `${esc(s?.n || '')} → ${esc(nm(o.e))}${P?.p != null ? ` · ${P.ab ? `내성 실패 ${pct(P.p)}` : `명중 ${pct(P.p)}`}` : ''}`; }
    if (!o.can) return `${esc(nm(o.e))} · 닿지 않는다 — 다가가야 한다`;
    return `${esc(nm(o.e))} 공격 · 명중 ${pct(o.pv?.p)}${o.pv?.dmg ? ` · 예상 피해 ${Math.round(o.pv.dmg)}` : ''}`;
  }
  // ── 눈을 스킬에 올리기 (시제품 2026-11-22 — 쓰고 버리는 시험): 차례가 온 사람의 줄에서 눈 하나를 골라 기본 공격 · 스킬 칸에 올린다. 걷기는 저절로 ──
  // 앞선 시험(눈만 주고 행동은 AI가)은 접었다 — 사용자: 「ai판단에 주사위를 주는게 애매해」. 이제 「무엇을 · 어느 눈으로」를 플레이어가 한 번에 정한다.
  // - 눈을 누르면 고르고(칸마다 그 눈의 예상 결과가 뜬다), 칸을 누르면 자세히, 같은 칸을 한 번 더 누르면 쓴다. 눈을 칸에 끌어다 놓으면 바로 쓴다.
  // - 대상: 따로 안 고르면 가장 가까운 적 (예상 결과에 이름이 적힌다). 적을 누르면 그 적으로 바꾼다. 스킬의 대상을 안 골랐으면 엔진이 고른다.
  // - 기본 공격은 닿는 자리까지 알아서 걷고 친다 (못 닿으면 다가가기만 — 눈은 안 쓴다). 스킬은 지금 자리에서 쓸 수 있을 때만 (G.Ctrl.view의 ok).
  // - 추가 행동 스킬을 쓰면 차례가 이어진다. 그 라운드의 눈이 이미 정해졌으면(굴림이 있었다) 그 눈으로 나머지를 한다 (한 라운드 = 한 눈).
  // 차례 엔진은 직접 조종과 똑같이 멈추고(G.Ctrl), 명령도 그 길로 간다 (G.Ctrl.cmd — move · atk · sk · end). 눈은 쓰기 직전에 다음 자리로 옮긴다 (G.Dice.pick).
  // 메인 게임에서도 켜져 있다 (2026-11-22, 사용자: 「메인게임에서 너가 작업한거 확인할수있게」). 주소에 ?pick=0을 한 번 붙이면 꺼지고(전원 직접 조종 시험으로 돌아간다) ?pick=1이면 다시 켜진다
  //   — 선술집 · 판 끝에서 주소의 옵션이 지워지므로 이 브라우저에 적어 둔다 (inc.pick). 시험용 ?pk=hi | lo: 가장 높은 · 낮은 눈을 넣고 AI에게 맡긴다 (캡처 · 연기 시험)
  const PICK = (() => { const v = q.get('pick'); try { if (v != null) localStorage.setItem('inc.pick', v); return (localStorage.getItem('inc.pick') ?? '1') !== '0'; } catch (e) { return v !== '0'; } })(), PK = q.get('pk');
  let pk = { e: null, t: -1, c: null, k: null, hov: null, tg: null, tip: '' }, pkDrag = null; // 이 차례에 고른 것: 칸 c · 행동 k('basic' | 스킬) · 끌다가 올려 둔 칸 hov · 대상 tg
  const amount = (dice, v) => { const m = /(?:(\d+)×)?(\d+)d(\d+)/.exec(dice || ''); return m ? (+m[1] || 1) * +m[2] * Math.ceil(v * +m[3] / 20) : 0; }; // 운명판 환산: dN = 올림(눈 × N ÷ 20)
  const hitWord = (p, save) => (p == null ? '' : save ? (p >= 0.9 ? '적이 못 버틴다' : p <= 0.1 ? '적이 버텨 낸다' : `적이 못 버틸 확률 ${Math.round(p * 100)}%`) : p >= 0.9 ? '명중 확정' : p <= 0.1 ? '빗나감' : `명중 ${Math.round(p * 100)}%`);
  // 기본 공격의 피해 (스킬 AI의 어림과 같은 식 — 무기 주사위도 그 눈, 20이면 첫 공격 치명타): 한 번의 평균 피해 × 공격 수를 눈으로 환산
  function basicDmg(f, e, v) {
    const N = G.Dnd, w = N.weapon(e) || { n: 1, d: 6, b: 0 }, n = !N.caster(e) ? N.attacks(e) : N.ebOf(e.merc) ? (N.melee(e) ? N.attacks(e) : N.tier(e)) : N.tier(e) * N.attacks(e);
    const avg = w.n * (w.d + 1) / 2 + (w.b || 0), fw = w.n * Math.max(1, Math.ceil(v * w.d / 20)), k = avg > 0 ? (fw + (w.b || 0)) / avg : 1, cr = v === 20 ? fw / Math.max(1, avg) : 0;
    return Math.max(1, Math.round(G.Fantasy.allyAtk(f, e) * (n * k + cr)));
  }
  // 대상: 고른 적, 없으면 가장 가까운 적 (보이는 적 먼저)
  function pkFoe(e) {
    const io = G.Turn.io, fs = io.foes(R).filter(o => o.hp > 0 && !o.down); if (pk.tg && fs.includes(pk.tg)) return pk.tg;
    const seen = io.seenBy(R, e), L = seen.length ? seen : fs; return L.slice().sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0] || null;
  }
  // 그 적을 칠 자리까지: { ok: 이번 차례에 닿나, path }
  function reachPlan(e, o, left) {
    const io = G.Turn.io, can = (x, y) => io.canHit(R.map, e, x, y, o); if (can(e.x, e.y)) return { ok: true, path: [] }; if (left <= 0) return { ok: false, path: [] };
    const path = G.Tactics.plan(R, e, o, left, can), end = path[path.length - 1]; return { ok: !!end && can(end.x, end.y), path };
  }
  // 그 눈(칸 c — null이면 이미 정해진 이번 라운드의 눈)을 그 행동에 올리면: { word: 한 마디 (단추에), res: 예상 결과 한 줄, desc: 스킬 설명 }
  function pkInfo(f, v, c, k) {
    const D = G.Dice, AI = G.SkillAI, K = G.D.MSKILLS, e = v.e, swapped = c != null && D.swap(e, c);
    try {
      const die = c != null ? D.peek(e) : v.die, val = die && !die.special ? die.value : 0, crit = val && val >= D.critAt(e) ? ' · 치명타' : '';
      if (k === 'basic') {
        const o = pkFoe(e); if (!o) return { word: '', res: '칠 적이 없다', desc: '' };
        const rp = reachPlan(e, o, v.left); if (!rp.ok) return { word: '닿지 않는다', res: `${nm(o)} — 이번 차례엔 닿지 않는다. 다가가기만 한다 (눈은 안 쓴다)`, desc: '' };
        const pv = AI.preview(f, R, e, 'basic', o), word = hitWord(pv?.p), n = val ? basicDmg(f, e, val) : 0;
        return { word, res: `${rp.path.length ? '다가가 ' : ''}${nm(o)}에게 ${word}${pv?.p > 0.1 && n ? ` · 피해 약 ${n}${crit}${pv.p >= 0.9 && n >= o.hp ? ' · 쓰러뜨린다' : ''}` : ''}`, desc: '' };
      }
      const walk = v.skills.find(x => x.k === k)?.ok === false, o = pk.tg || pkFoe(e), pv = o ? AI.preview(f, R, e, k, o) : null, num = G.SkillNum_of?.(k, e.merc), E = G.SkillEff_at?.(k, e.merc.cls, e.merc.lv), n = val ? amount(num?.d, val) : 0, heal = !!E?.heal && !E?.dmg;
      const hw = heal ? '' : hitWord(pv?.p, !!pv?.ab), amt = n ? `${heal ? '회복' : E?.thp && !E?.dmg ? '임시 체력' : '피해'} 약 ${n}` : '', free = !hw && !n; // free: 굴림이 없는 스킬 — 어느 눈을 올려도 같다
      return { word: free ? '눈과 상관없다' : hw || amt, res: (walk ? '다가가 ' : '') + (free ? '어느 눈을 올려도 같다' : [(pk.tg || walk) && !heal && o ? nm(o) + '에게' : '', hw, amt].filter(Boolean).join(' · ') + (hw && !pv?.ab && pv?.p > 0.1 ? crit : '')), desc: K[k]?.d || '' };
    } catch (err) { return { word: '', res: '', desc: '' }; } finally { if (swapped) D.swap(e, c); }
  }
  // 쓴다: 눈을 다음 자리로 옮기고 명령을 보낸다
  function pkUse(f, v, c, k) {
    const D = G.Dice, io = G.Turn.io, e = v.e, cmd = o => G.Ctrl.cmd(f, R, o);
    if (c != null) D.pick(e, c);
    let r = { ok: true };
    if (k === 'basic') {
      const o = pkFoe(e); if (!o) r = cmd({ end: true });
      else { const rp = reachPlan(e, o, v.left), end = rp.path[rp.path.length - 1]; if (end) cmd({ move: { x: end.x, y: end.y } }); if (G.Ctrl.cur(R)?.e === e) r = io.canHit(R.map, e, e.x, e.y, o) ? cmd({ atk: o }) : cmd({ end: true }); }
    } else {
      const sv = v.skills.find(x => x.k === k);
      if (sv && !sv.ok) { const o = pkFoe(e), rp = o ? reachPlan(e, o, v.left) : null, end = rp?.path[rp.path.length - 1]; if (end) cmd({ move: { x: end.x, y: end.y } }); r = G.Ctrl.cur(R)?.e === e ? cmd({ sk: k, tg: o || undefined }) : { ok: true }; } // 곁에서 쓰는 스킬: 다가가서
      else r = cmd({ sk: k, tg: pk.tg || undefined });
    }
    if (!r.ok) { pk.tip = r.why || '지금은 못 쓴다'; setTimeout(() => { pk.tip = ''; }, 1600); return false; }
    F.log(`${e.merc?.name || '동료'} — ${k === 'basic' ? '기본 공격' : G.D.MSKILLS[k]?.n || k}${c != null ? ` (눈 ${D.line(e)?.cells[Math.max(0, D.line(e).at - 1)]?.value ?? '?'})` : ''}.`);
    pk.c = pk.k = pk.hov = null; return true;
  }
  function pickBar() {
    const f = G.S.w.fantasy, D = G.Dice, I = F && !F.quiet ? G.Ctrl.cur(R) : null; let el = $('ctrlbar'), mark = $('picktg');
    if (!I || D.st?.round !== R.turn.round || F.fxWait || SIDE.busy) { if (el) el.remove(); if (mark) mark.remove(); return; } // 라운드 시작(줄 넘기기 · 구르기)이 끝난 뒤에
    const v = G.Ctrl.view(f, R), e = v.e, L = D.line(e), fixed = !!L && D.st.used.has(e); // fixed: 이번 라운드의 눈이 이미 정해졌다 (추가 행동 · 반응 공격에서 굴렸다)
    const cs = L && !fixed ? [...Array(D.K.COLS).keys()].filter(c => c >= L.at && !L.cells[c].special) : [];
    if (pk.e !== e || pk.t !== G.Turn.no()) pk = { e, t: G.Turn.no(), c: null, k: null, hov: null, tg: null, tip: '' };
    if (PK) { if (cs.length > 1) D.pick(e, cs.slice().sort((a, b) => (L.cells[a].value - L.cells[b].value) * (PK === 'lo' ? 1 : -1))[0]); if (el) el.remove(); G.Ctrl.cmd(f, R, { auto: true }); return; }
    if (pk.c != null && !cs.includes(pk.c)) pk.c = null; if (pk.c == null && cs.length === 1) pk.c = cs[0]; // 남은 눈이 하나면 그것
    if (pk.tg && !(pk.tg.hp > 0)) pk.tg = null;
    // 곁에서 쓰는 스킬(사거리 2칸 이하)은 지금 못 써도 이번 차례에 적 곁에 닿으면 「다가가서」 쓴다 (near). 닿는지는 차례 · 자리 · 대상이 바뀔 때만 다시 잰다
    { const o = pkFoe(e), rk = `${G.Turn.no()}|${e.x},${e.y}|${v.left}|${o ? R.mons.indexOf(o) : -1}`; if (pk.rk !== rk) { pk.rk = rk; const rp = o ? reachPlan(e, o, v.left) : null; pk.walk = !!rp && rp.ok && rp.path.length > 0; } }
    const hits = k => { const E = G.SkillEff_at?.(k, e.merc.cls, e.merc.lv); return !!E && !E.heal && !!(E.wpn || E.dmg || E.cond); }; // 적을 치는 스킬인가 (회복 · 강화는 다가갈 일이 없다)
    const near = s => !s.ok && pk.walk && !s.cd && !(s.bonus && v.bonusUsed) && (s.left == null || s.left > 0) && (G.D.SK_RANGE[s.k] ?? 0) <= 2 && hits(s.k);
    const acts = [{ k: 'basic', n: '기본 공격', ok: true, st: '' }].concat(v.skills.map(s => ({ k: s.k, n: s.n, ok: s.ok || near(s), near: near(s), st: [s.cd ? `쿨 ${s.cd}` : s.bonus ? '추가 행동' : '', s.left != null && s.left < 20 ? `${s.left}번` : ''].filter(Boolean).join(' · ') })));
    if (pk.k && !acts.some(a => a.k === pk.k && a.ok)) pk.k = null;
    const ready = fixed || pk.c != null || !cs.length, cNow = fixed || !cs.length ? null : pk.c, show = pk.hov || pk.k; // ready: 올릴 눈이 정해졌다
    // 대상 표시: 고른 적, 또는 공격을 살펴보는 중이면 그 대상
    { const o = pk.tg || (show === 'basic' ? pkFoe(e) : null); if (o) { if (!mark) { mark = document.createElement('div'); mark.id = 'picktg'; mark.innerHTML = UI.px('target'); $('floats').append(mark); } UI.place(mark, o._dx ?? o.x, o._dy ?? o.y, 1.2); mark.classList.toggle('set', !!pk.tg); } else if (mark) mark.remove(); }
    const k = `${nm(e)}|${G.Turn.no()}|${fixed ? 'F' + (v.die?.value ?? '') : cs.map(c => L.cells[c].value + (L.cells[c].sym || '')).join()}|${pk.c}|${pk.k}|${pk.hov}|${pk.tg ? R.mons.indexOf(pk.tg) : ''}|${pk.tip}|${v.left}|${v.bonusUsed}|${acts.map(a => a.k + a.ok + a.st).join()}`;
    if (!el) { el = document.createElement('div'); el.id = 'ctrlbar'; el.className = 'pick'; $('stage').append(el); }
    const actAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('#ctrlbar button[data-k]:not([disabled])')?.dataset.k || null;
    el.onpointerdown = ev => {
      const b = ev.target.closest('button'); if (!b || b.disabled) return; ev.preventDefault(); ev.stopPropagation();
      if (b.dataset.c != null) { // 눈: 누르면 고르고, 끌면 따라온다 — 칸 위에서 놓으면 쓴다
        const c = +b.dataset.c, g = { c, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, ghost: null }; pk.c = c;
        const move = m => { g.x = m.clientX; g.y = m.clientY; if (!g.ghost && Math.hypot(g.x - g.x0, g.y - g.y0) > 8) { g.ghost = document.createElement('div'); g.ghost.id = 'pickghost'; g.ghost.innerHTML = dieHTML(e, L.cells[c]); document.body.append(g.ghost); pkDrag = g; } if (g.ghost) { g.ghost.style.transform = `translate(${g.x - 20}px, ${g.y - 20}px)`; pk.hov = actAt(g.x, g.y); } };
        const up = u => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); const dragged = !!g.ghost; g.ghost?.remove(); pkDrag = null; pk.hov = null;
          if (u.type === 'pointercancel' || !dragged) return; const a = actAt(u.clientX, u.clientY); if (a) pkUse(f, G.Ctrl.view(f, R), c, a); };
        addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); return;
      }
      if (b.dataset.k != null) { const a = b.dataset.k; if (!ready) { pk.tip = '먼저 눈을 고른다'; setTimeout(() => { pk.tip = ''; }, 1400); return; } if (pk.k === a) pkUse(f, v, cNow, a); else pk.k = a; return; }
      if (b.dataset.x === 'end') { pk.c = pk.k = null; G.Ctrl.cmd(f, R, { end: true }); } else if (b.dataset.x === 'auto') { if (cNow != null) D.pick(e, cNow); pk.c = pk.k = null; G.Ctrl.cmd(f, R, { auto: true }); }
    };
    el.onpointerup = ev => ev.stopPropagation(); el.onclick = ev => ev.stopPropagation();
    if (el.dataset.k === k) return; el.dataset.k = k;
    const info = new Map(ready ? acts.filter(a => a.ok).map(a => [a.k, pkInfo(f, v, cNow, a.k)]) : []), S = show ? info.get(show) : null, dieNow = fixed ? v.die : cNow != null ? L.cells[cNow] : null;
    el.innerHTML = `<div class="cb-who"><span><b>${name(e)}</b><small>${fixed ? '이번 라운드의 눈' : '내 눈'}</small></span>`
      + (fixed ? (v.die ? dieHTML(e, v.die, 'fx') : '') : cs.map(c => `<button data-c="${c}" class="pk-die${pk.c === c ? ' on' : ''}">${dieHTML(e, L.cells[c])}</button>`).join('')) + '</div>'
      + `<div class="cb-sk">${acts.map(a => { const h = info.get(a.k); return `<button data-k="${esc(a.k)}" class="${pk.k === a.k ? 'on' : ''}${pk.hov === a.k ? ' hov' : ''}"${a.ok ? '' : ' disabled'}><b>${esc(a.n)}</b><small>${esc(h?.word || a.st || (a.ok ? '' : '지금은 못 쓴다'))}</small></button>`; }).join('')}</div>`
      + `<div class="cb-btn"><button data-x="auto">알아서</button><button data-x="end">차례 끝</button></div>`
      + (S ? `<div class="cb-pv"><b>${dieNow && !dieNow.special ? `눈 ${dieNow.value} → ` : ''}${esc(acts.find(a => a.k === show)?.n || '')}</b><span>${esc(S.res)}</span>${S.desc ? `<small>${esc(S.desc)}</small>` : ''}</div>` : '')
      + `<div class="cb-tip">${esc(pk.tip) || (!ready ? '눈을 하나 고른다 — 누르거나, 쓸 칸으로 끌어다 놓는다' : S && !pk.hov ? '같은 칸을 한 번 더 누르면 쓴다 · 적을 누르면 대상이 바뀐다' : '쓸 칸을 누르면 예상 결과가 보인다')}</div>`;
  }
  function ctrlBar() {
    if (PICK) return pickBar();
    const f = G.S.w.fantasy, v = F && !F.quiet ? G.Ctrl.view(f, R) : null; let el = $('ctrlbar');
    if (!v) { if (el) el.remove(); pickSk = null; if (R?.turn?.ph !== 'input' && R?.turn?.ov?.hand) R.turn.ov = null; return; }
    R.turn.ov = Object.assign(G.Tactics.overlay(R, v.e, v.left, G.Turn.io.reach(v.e), []), { hand: true }); // 갈 수 있는 칸 · 칠 수 있는 칸 (그리는 쪽: drawRange)
    if (pickSk && !v.skills.some(s => s.k === pickSk && s.ok)) pickSk = null;
    const d = v.die, k = `${nm(v.e)}|${d ? d.value + d.sym : '-'}|${v.left}|${v.bonusUsed}|${pickSk}|${G.Ctrl.auto}|${v.skills.map(s => s.k + s.ok + s.left + s.cd).join()}|${tipK}`;
    if (!el) { el = document.createElement('div'); el.id = 'ctrlbar'; $('stage').append(el); el.onclick = ctrlClick; }
    if (el.dataset.k === k) return; el.dataset.k = k;
    el.innerHTML = `<div class="cb-who">${d ? dieHTML(v.e, d) : '<b class="die">?</b>'}<span><b>${name(v.e)}</b><small>이동 ${v.left}칸${v.bonusUsed ? ' · 추가 행동 씀' : ''}</small></span></div>`
      + `<div class="cb-sk">${v.skills.map(s => `<button data-k="${esc(s.k)}" class="${s.k === pickSk ? 'on' : ''}"${s.ok ? '' : ' disabled'}><b>${esc(s.n)}</b><small>${s.cd ? `쿨 ${s.cd}` : s.bonus ? '추가' : '행동'}${s.left != null && s.left < 20 ? ` · ${s.left}` : ''}</small></button>`).join('')}</div>`
      + `<div class="cb-btn"><button data-c="end">차례 끝</button><button data-c="auto">이번만 자동</button><button data-c="all" class="${G.Ctrl.auto ? 'on' : ''}">모두 자동</button></div>`
      + `<div class="cb-tip">${tipK || (pickSk ? '적을 누르면 그 적에게 · 기술을 한 번 더 누르면 알아서' : '바닥을 누르면 걷고 · 적을 누르면 친다')}</div>`;
  }
  function ctrlDo(c) { const r = G.Ctrl.cmd(G.S.w.fantasy, R, c); if (!r.ok) { tipK = esc(r.why); setTimeout(() => { tipK = ''; }, 1400); } else { pickSk = null; tipK = ''; } return r.ok; }
  function ctrlClick(ev) {
    ev.stopPropagation(); const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.c === 'end') return ctrlDo({ end: true });
    if (b.dataset.c === 'auto') return ctrlDo({ auto: true });
    if (b.dataset.c === 'all') { G.Ctrl.auto = !G.Ctrl.auto; if (G.Ctrl.auto && G.Ctrl.cur(R)) ctrlDo({ auto: true }); $('ctrlbar') && ($('ctrlbar').dataset.k = ''); return; }
    const sk = b.dataset.k; if (!sk) return;
    if (pickSk === sk) return ctrlDo({ sk }); // 한 번 더: 대상은 AI가 (치유 · 강화 · 범위)
    pickSk = sk;
  }
  // 게임 화면을 눌렀다 (crawl.js의 누르기가 전투 중이면 여기로): 적이면 공격 · 기술, 바닥이면 걷기
  function tap(ev) {
    if (F?.rt) return rtTap(ev); // 실시간: 직접 조종 영웅에게 명령
    if (!F || !G.Ctrl.cur(R)) return; const [tx, ty] = UI.tileAt(ev.clientX, ev.clientY), o = foeAt(tx, ty);
    if (PICK) { if (o) pk.tg = pk.tg === o ? null : o; return; } // 눈을 스킬에 올리기: 적을 누르면 대상 (다시 누르면 푼다)
    if (o) return ctrlDo(pickSk ? { sk: pickSk, tg: o } : { atk: o });
    ctrlDo({ move: { x: Math.round(tx), y: Math.round(ty) } });
  }
  // 적 위에 손을 올리면 미리보기 (눈으로 맞음 · 빗나감)
  function hover(ev) {
    if (F?.rt) { rtHov = UI.tileAt(ev.clientX, ev.clientY); return; } // 범위 스킬의 원
    if (!F || PICK || !G.Ctrl.cur(R)) return; const [tx, ty] = UI.tileAt(ev.clientX, ev.clientY), o = foeAt(tx, ty), v = G.Ctrl.view(G.S.w.fantasy, R);
    const t = o && v ? pvTxt(v, v.foes.find(q => q.e === o) || { e: o, can: false }) : ''; if (t !== tipK) tipK = t;
  }
  // 매 화면 틱. 전투 중이면 true
  function frame(dt) {
    if (!F) return false;
    if (F.rt) return frameRT(dt);
    const T = R.turn, D = G.Dice; F.t += dt;
    // 걸어 들어오기 (그동안 전투 시계는 멈춘다)
    if (F.intro) {
      F.intro.t += dt; let left = 0;
      for (const [e, q] of F.intro.to) { const path = [q]; G.Tactics.walk(e, path, 3.2, dt); if (path.length) left++; }
      if (left && F.intro.t < 3) return true;
      G.Tactics.snap(R); F.intro = null;
    }
    if (T && T.round !== F.round && F.onRound) F.onRound(T.round); // 쓰는 쪽의 라운드 일 (탐사: 전투 소리 · 증원)
    if (T && T.round !== F.round) { F.round = T.round; if (D.loadout.includes('doom') && !D.board.asked && !F.quiet) { D.board.asked = true; bearerPick(); } } // 죽음의 주사위를 맡을 사람은 층에 한 번 묻는다
    if ($('dicebear')) return true; // 플레이어를 기다린다
    // 라운드 시작: 다 쓴 줄이 넘어가고(새로 굴리거나 붙잡거나) 빙고 효과가 켜진다
    if (T && D.st?.round !== T.round) {
      D.useRound(T.round); const L = D.fire(), S = D.st;
      for (const x of D.board.turned) { if (x.kept && !F.quiet) banner(`${UI.px('gem')} <b>${name(x.p)}</b> <span>줄을 붙잡았다 · 금화 ${x.cost}</span>`, 'insp'); F.log(x.kept ? `${x.p.merc?.name || '동료'} — 운명판의 줄을 붙잡았다 (금화 ${x.cost}).` : `${x.p.merc?.name || '동료'} — 운명판의 줄을 새로 굴렸다.`); }
      for (const x of S.first ? L : S.fx.news) F.log(`운명판 — ${lineName(x).replace(/<[^>]+>/g, '')}: ${D.lineTxt(x)}`);
      F.fxWait = !F.quiet; if (F.quiet) roundFx(); else SIDE.frame(); // 새로 굴린 줄은 왼쪽 칸에서 굴러 멈춘다 — 그 뒤에 띠 · 이펙트
    }
    if (F.fxWait) { if (SIDE.busy) return true; F.fxWait = false; roundFx(); } // 줄이 구르는 동안 전투는 멈춘다
    // 차례가 바뀌었다: 즉사 면이 다음 칸인 사람이면 쓰러진다
    if (T && T.cur !== F.cur) {
      F.cur = T.cur;
      const r = T.cur && D.dieOf(T.cur);
      if (r && r.special === 'death' && !T.cur.dead) { D.use(T.cur, 'death'); T.cur.hp = 0; T.cur.dead = true; T.cur.dying = false; F.log(`죽음의 주사위가 ${T.cur.merc?.name || '동료'}를 데려갔다.`); G.Fantasy.refreshEnts(R); }
    }
    F.acc += dt; let n = 0; while (F.acc >= 0.1 && n++ < 4) { G.tick(0.1); F.acc -= 0.1; }
    let foes = R.mons.filter(m => m.hp > 0); const ps = R.party.filter(p => !p.dead && p.hp > 0);
    // 엔진은 싸울 상대가 없다고 보는데(G.Turn.io.foes — 싸우는 중 · 달아나지 않음 · 에테르 아님) 살아 있는 적이 남았다: 그 적을 정리한다 — 예전에는 여기서 10분 시간 초과까지 멈춰 있다가 「승리」가 됐다 (2026-11-29)
    //   에테르로 달아난 적(유령의 에테르화)은 떠난 것 · 잠깐 에테르로 간 적(위상 거미)은 돌아온다 · 빙의한 유령은 몸에서 나온다 · 싸움에 안 낀 적은 싸운다
    if (foes.length && ps.length && !G.Turn.io.foes(R).length && !(G.Turn.hold && G.Turn.hold(R))) {
      for (const m of foes) { if (m.flee) { G.Fantasy.removeMon(R, m); continue; }
        if (m.possess) { const t = m.possess; m.possess = null; t.possBy = null; t.possImm = true; if (t.cond) delete t.cond.incapacitated; m.x = t.x; m.y = t.y; }
        m.ethereal = false; m._jaunt = false; m.aggro = true; }
      G.Tactics.snap(R); G.Fantasy.refreshEnts(R); foes = R.mons.filter(m => m.hp > 0);
    }
    document.body.dataset.fight = `${F.round}r:${foes.length}foes:${ps.length}ps`;
    if (!ps.length) end(false); else if (F.t > 600) { F.timeout = true; end(true); } // 시간 초과(10분): 판은 이어지지만 이긴 것이 아니다 — 쓰는 쪽(crawl.js fightDone)이 보상 없이 넘긴다
    else if (!foes.length) { if (G.Turn.hold && G.Turn.hold(R)) return true; /* 마지막 타격 · 쓰러지는 모습이 끝날 때까지 (actors.js) */ end(true); }
    return true;
  }
  function end(win) {
    const f = F; F = null; G.Dice.end(); $('fatebanners')?.remove();
    if (f.rt) { SEQ.rt = false; R.castBy = null; for (const e of R.party.concat(R.mons)) e._walk = false; for (const m of R.mons.filter(o => o.hp > 0 && o.flee)) G.Fantasy.removeMon(R, m); G.Fantasy.refreshEnts(R); } // 달아난 적은 떠났다 (규칙은 싸울 상대가 없으면 끝낸다)
    if (win && R.turn && !f.rt) { G.Story.endFight(G.S.w.fantasy, R); G.Foe.endFight(R); } // 엔진의 전투 끝 정리(turn.js finish — 죽어 가던 사람 · 붙잡힘 · 삼켜짐 풀기): 보통은 화면이 엔진의 차례 쉼보다 먼저 끝내서 건너뛰었다 (2026-11-29). 엔진이 먼저 끝냈으면 R.turn이 이미 없다
    R.turn = null; // 빙고 효과도 여기서 끝 (판은 남는다)
    if (!f.rt) { document.body.dataset.fights = ((parseInt(document.body.dataset.fights, 10) || 0) + 1) + (f.timeout ? 'd' : win ? 'w' : 'l'); delete document.body.dataset.fight; } // d = 시간 초과 (이긴 것이 아니다) · 실시간은 규칙이 끝날 때 적었다 (tally)
    f.done(win, f);
  }

  // ── 빙고 연출: 줄이 맞으면 위쪽에 띠 · 효과를 받은 사람마다 이펙트 (기호마다 다르게), 가로줄은 금빛 띠 + 후광, 영감은 반짝임 ──
  // 띠는 전투의 첫 라운드에 맞아 있는 줄 모두 · 그 뒤로는 새로 맞은 줄만. 이펙트는 새로 맞은 줄에만 (판이 층 내내 남으니 전투마다 다시 터뜨리지 않는다)
  const COMBO_FX = { atk: 'impacts/ground-slam', def: 'holy/divine-shield', arc: 'arcane/rune-circle', holy: 'holy/heal' }, ROW_FX = 'holy/halo', INSP_FX = 'pickups/collect-burst';
  const cast = (p, id) => G.fx(R, { k: 'cast', mode: 'me', id, who: p, x: p.x, y: p.y, pts: [[p.x, p.y]], t: 0.6 }); // 0.6초: 배속으로 한 화면에 여러 틱이 돌아도 그리기 전에 사라지지 않게 (재생은 한 번 — playCast)
  const chip = s => `<i class="sy s-${s}">${G.Dice.SYM[s].n}</i>`;
  function banner(html, cls = '') {
    if (F?.calm) return; // 원정 모드: 운명판 띠를 띄우지 않는다
    let box = $('fatebanners'); const host = $('turnstrip') || $('stage'); if (!box) { box = document.createElement('div'); box.id = 'fatebanners'; } if (box.parentNode !== host) host.append(box); // 차례 띠가 있으면 그 아래에 이어 쌓는다 (겹치지 않게)
    const b = document.createElement('div'); b.className = 'fb ' + cls; b.innerHTML = html; box.append(b); setTimeout(() => b.remove(), 2300);
  }
  // 화면 번쩍 (게임 화면 가장자리에서 그 빛깔이 한 번 스민다)
  function flash(col) { const st = $('stage'); if (!st || F?.quiet) return; const el = document.createElement('div'); el.className = 'fateflash'; el.style.setProperty('--hc', col); st.append(el); setTimeout(() => el.remove(), 800); }
  const HC = { atk: '#e0604a', def: '#4a8fd8', arc: '#a070e0', holy: '#e8c860' };
  function roundFx() {
    const D = G.Dice, S = D.st, fx = S?.fx; if (!fx || !F || F.calm) return; // calm (원정 모드): 운명판 빙고 연출 없이
    const got = new Set(fx.insp), rowed = new Set(); // 가로줄로 얻은 영감은 그 띠에 같이 적는다 (띠가 쌓이지 않게)
    const done = new Set(), cast1 = (p, id) => { const k = id + '|' + R.party.indexOf(p); if (!done.has(k)) { done.add(k); cast(p, id); } }; // 같은 이펙트는 한 사람에 한 번 (같은 기호의 줄이 둘이어도)
    for (const x of S.first ? fx.lines : fx.news) {
      if (x.t === 'r') { rowed.add(x.p); banner(`${chip(x.s).repeat(D.K.COLS)} <b>${name(x.p)} — 한 줄!</b> <span>${D.rowTxt(x.s)}${got.has(x.p) ? ` · ${UI.px('spark')} 영감` : ''}</span>`, 'row'); if (x.fresh) cast(x.p, ROW_FX); }
      else { banner(`${chip(x.s).repeat(Math.min(4, x.n))} <b>${D.SYM[x.s].fx}</b> <span>${D.lineTxt(x)}</span>`, `c-${x.s}${x.n >= 3 ? ' big' : ''}`); if (x.fresh) for (const p of D.party()) cast1(p, COMBO_FX[x.s]); }
    }
    { const news = fx.news.filter(x => x.fresh); if (news.length) flash(HC[news[0].s] || '#f0c070'); if (news.length >= 2) banner(`${UI.px('star')} <b>잭팟!</b> <span>한 번에 ${news.length}줄</span>`, 'jack'); } // 새로 맞은 줄: 화면이 그 빛으로 번쩍 · 둘 이상이면 잭팟
    for (const p of got) { if (!rowed.has(p)) banner(`${UI.px('spark')} <b>영웅적 영감</b> <span>${name(p)}</span>`, 'insp'); cast(p, INSP_FX); }
  }
  // ── 죽음의 주사위를 맡을 사람 (층의 첫 전투에서) ──
  function bearerPick() {
    const ps = G.Dice.party(), sug = G.Dice.bearer || G.Dice.suggestBearer(), box = document.createElement('div'); box.id = 'dicebear';
    box.innerHTML = '<h4>죽음의 주사위를 누가 맡나</h4><p>20 · 20 · 20 · 20 · 즉사 — 즉사가 나오면 맡은 사람이 쓰러진다.</p>' + ps.map((p, i) => `<button data-i="${i}" class="${p === sug ? 'sug' : ''}">${name(p)}${p === sug ? ' <small>추천</small>' : ''}</button>`).join('');
    box.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; G.Dice.setBearer(ps[+b.dataset.i]); box.remove(); };
    $('stage').append(box);
  }
  // ── 차례 띠 (위): 이번 라운드의 선제권 순서 — 지금 차례는 밝게, 쓰러진 쪽은 빠진다. 그 아래 한 줄: 지금 누가 무엇을 누구에게 (굴림 · 결과) ──
  const nm = e => e.merc?.name || e.n || e.def?.n || '?';
  // 왜 그 행동인가 (한 마디): 치유 · 이점을 준 것 · 표적을 고른 까닭. 엔진이 고른 것을 결과에서 읽는다
  function why(r) {
    if (r.foe) return '';
    const cur = R.turn?.cur, tg = R.turn?.tg, t = [];
    if (/치유|치료|회복/.test(r.what || '') || (!r.tg && /회복/.test(r.res || ''))) t.push('다친 동료가 있다');
    else if (/이점/.test(r.calc || '') || /이점/.test(r.mark || '')) t.push('이점을 얻었다');
    else if (r.atk && cur && tg && tg.kind === 'mon') { const foes = R.mons.filter(m => m.hp > 0), d = o => Math.hypot(o.x - cur.x, o.y - cur.y); t.push(foes.every(o => d(tg) <= d(o) + 0.01) ? '가장 가까운 적' : foes.every(o => tg.hp <= o.hp) ? '가장 약한 적' : '닿는 적'); }
    return t.length ? `<em class="why">${esc(t[0])}</em>` : '';
  }
  function strip() {
    const T = F && !F.rt && R.turn; let el = $('turnstrip');
    if (!T || !T.order.length) { if (el) el.remove(); $('turnmark')?.remove(); $('turntg')?.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'turnstrip'; el.innerHTML = '<div class="ts-row"><span class="ts-rd"></span><div class="ts-q"><i class="ts-wrap" title="여기서부터 다음 라운드"></i></div></div><div class="ts-act"></div>'; el._n = new Map(); $('stage').append(el); }
    // 소환수(용병 기록이 없다)는 얼굴 대신 글자 — 넘기지 않으면 UI.face가 던져 화면 루프가 멈췄다
    for (const [e, n] of el._n) { const cv = n.firstChild; if (cv.dataset.ok) continue; if (F.calm && ((e.kind === 'mon' && !MD.isMon(e)) || (e.kind !== 'mon' && !e.merc))) { if (UI.spriteFace(cv, e)) { cv.dataset.ok = '1'; n.classList.add('pic'); } continue; } /* calm (원정): 인형이 없는 몬스터 · 아군 소환수는 스프라이트 윗부분으로 */ if ((e.kind === 'mon' && !MD.isMon(e)) || (e.kind !== 'mon' && !e.merc) ? true : UI.face(cv, e.kind === 'mon' ? e : e.merc)) { cv.dataset.ok = '1'; if (e.kind !== 'mon' || MD.isMon(e)) n.classList.add('pic'); } } // 얼굴은 그림이 오는 대로
    const live = T.order.map(x => x.e).filter(e => (e.kind === 'mon' ? e.hp > 0 && R.mons.includes(e) : !e.dead || e.dying)), roll = R.roll, cur = T.cur;
    // 한 줄: 방금 끝난 행동(굴림 · 결과)이 지금 차례 사람의 것이면 그것을, 아니면 지금 하려는 일(대상)
    let act = '';
    if (roll && F.rollId !== roll.id && roll.who) { F.rollId = roll.id; F.act = { who: roll.who, foe: !!roll.foe, what: roll.what || '공격', t: F.t, html: why(roll) + `<b>${esc(roll.who)}</b> ${esc(roll.what || '공격')}${roll.tg ? ` → <b>${esc(roll.tg)}</b>` : ''}${roll.word ? ` · <i class="${roll.ok ? 'ok' : 'no'}">${esc(roll.word)}</i>` : ''}${roll.atk && roll.nat ? ` <small>d20 ${roll.nat} ${esc(roll.calc || '')}</small>` : roll.calc ? ` <small>${esc(roll.calc)}</small>` : ''}${roll.res ? ` · ${esc(roll.res)}` : ''}` }; }
    if (cur && F.act && F.act.who === nm(cur) && T.ph === 'wait') act = F.act.html;
    else if (cur && (T.ph === 'move' || T.ph === 'pre' || T.ph === 'show') && T.tg) act = `<b>${esc(nm(cur))}</b> → <b>${esc(nm(T.tg))}</b> <small>다가가 친다</small>`;
    else if (F.act) act = F.act.html;
    // 머리 위 표시: 지금 행동하는 사람(우리 = 금색 ▼, 적 = 붉은 ▼)과 그 대상(◎)
    { const foe = cur?.kind === 'mon', tg = cur && (T.ph === 'move' || T.ph === 'pre' || T.ph === 'show') ? T.tg : null;
      let a = $('turnmark'), b = $('turntg'); if (!a) { a = document.createElement('div'); a.id = 'turnmark'; b = document.createElement('div'); b.id = 'turntg'; b.innerHTML = UI.px('target'); $('floats').append(a, b); }
      { const say = cur && F.act && F.act.who === nm(cur) && F.t - F.act.t < 1.6 && !(F.calm && F.act.what === '공격') ? `${F.act.what}` : '', k = say || '▼'; /* calm (원정 모드): 기본 공격은 이름표를 띄우지 않는다 */ if (a.dataset.k !== k) { a.dataset.k = k; if (say) a.textContent = say; else a.innerHTML = UI.px('down'); } // 방금 쓴 기술의 이름을 머리 위에 (아니면 ▼ 표시)
        a.className = (foe ? 'foe' : '') + (say ? ' say' : ''); } a.style.display = cur ? '' : 'none'; if (cur) UI.place(a, cur._dx ?? cur.x, cur._dy ?? cur.y, 2.5);
      b.className = foe ? 'foe' : ''; b.style.display = tg && !F.calm ? '' : 'none'; /* calm: 대상 표시 ◎ 없이 */ if (tg) UI.place(b, tg._dx ?? tg.x, tg._dy ?? tg.y, 1.2); }
    const big = innerWidth >= 900;
    const k = `${T.round}|${big}|${live.map(e => (e === cur ? '*' : '') + nm(e) + (e.dying ? '!' : '')).join(',')}|${act}`;
    if (el.dataset.k === k) return; el.dataset.k = k;
    // 차례 띠: 얼굴을 차례대로 — 맨 왼쪽(크게)이 지금 차례, 차례가 넘어갈 때마다 한 칸씩 왼쪽 끝으로 다가온다. 끝낸 사람은 맨 뒤로. ┆ = 여기서부터 다음 라운드
    { const ci = Math.max(0, live.indexOf(cur)), q = live.slice(ci).concat(live.slice(0, ci)), N = el._n, Q = el.querySelector('.ts-q'), wr = Q.firstChild;
      const cw = big ? 50 : 40, fw = big ? 38 : 30, gap = big ? 10 : 7, dv = ci > 0 ? (big ? 12 : 9) : 0, n1 = Math.max(1, q.length - 1);
      el.querySelector('.ts-rd').textContent = `${T.round}라운드`;
      const room = el.clientWidth - el.querySelector('.ts-rd').offsetWidth - 40 - cw - gap - dv - fw, step = Math.max(12, Math.min(fw + 4, Math.floor(room / Math.max(1, n1 - 1)))); // 많으면 겹쳐 놓는다
      for (const [e, n] of N) if (!q.includes(e)) { n.remove(); N.delete(e); }
      const wrapAt = q.length - ci; // 이 자리부터 다음 라운드
      q.forEach((e, i) => { let n = N.get(e); if (!n) { n = document.createElement('span'); n.innerHTML = `<canvas width="26" height="30"></canvas><em>${esc(nm(e).slice(0, 1))}</em>`; n.title = nm(e); Q.append(n); N.set(e, n); }
        n.className = `ts-f${n.classList.contains('pic') ? ' pic' : ''}${i === 0 ? ' cur' : ''}${e.kind === 'mon' ? ' foe' : ''}${e.dying ? ' down' : ''}`;
        n.style.left = (i === 0 ? 0 : cw + gap + (i - 1) * step + (ci > 0 && i >= wrapAt ? dv : 0)) + 'px'; n.style.zIndex = 50 - i; n.style.opacity = i === 0 ? 1 : Math.max(0.5, 1 - i * 0.07); });
      wr.style.display = ci > 0 ? '' : 'none'; wr.style.left = Math.round(wrapAt === 1 ? cw + (gap + dv) / 2 : cw + gap + (wrapAt - 1) * step + (fw - step + dv) / 2) - 1 + 'px';
      Q.style.width = (cw + gap + (n1 - 1) * step + fw + dv) + 'px'; }
    { const ac = el.querySelector('.ts-act'); ac.innerHTML = act; ac.className = 'ts-act' + (F.act?.foe && act === F.act.html ? ' foe' : ''); }
  }
  // 칸을 쓰면(G.Dice.board.uses) 왼쪽 칸의 그 자리에서 주사위가 빠져나와 그 사람 머리 위로 날아간다
  function fly(u) {
    const src = SIDE.cell(u.p, u.c), fl = $('floats'); if (!src || !fl || u.d.special) return;
    const top = u.d.value === 20, low = u.d.value === 1;
    const el = document.createElement('div'); el.className = 'fatefly' + (top ? ' jack' : low ? ' doom' : ''); el.innerHTML = dieHTML(u.p, u.d) + (u.how === 'save' ? '<i>내성</i>' : ''); fl.append(el);
    // 터지는 순간: 20을 쓰는 라운드 (전부 맞고 주사위는 모두 최대) · 1을 쓰는 라운드
    if (top) { banner(`${UI.px('star')} <b>운명의 20</b> <span>${name(u.p)} — 이번 라운드는 모두 최고의 눈</span>`, 'jack'); flash('#ffd76a'); cast(u.p, ROW_FX); }
    else if (low) banner(`<b>운명의 1</b> <span>${name(u.p)} — 이번 라운드는 모두 최악의 눈</span>`, 'doom');
    UI.place(el, u.p._dx ?? u.p.x, u.p._dy ?? u.p.y, 2.7); // 끝자리: 머리 위
    const a = src.getBoundingClientRect(), b = el.getBoundingClientRect(), die = el.firstChild;
    el.style.cssText = `position:fixed; left:${b.left}px; top:${b.top}px; transform:none;`; document.body.append(el); // 게임 화면 밖(왼쪽 칸)에서 출발하니 화면 전체 위에 띄운다
    die.style.transform = `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(.8)`;
    requestAnimationFrame(() => { die.style.transition = 'transform .38s cubic-bezier(.3,.9,.4,1)'; die.style.transform = 'none'; });
    setTimeout(() => el.remove(), 1200);
  }
  // 매 화면: 차례 띠 · 쓴 칸의 주사위 날리기 (왼쪽 칸을 다시 그리기 전에 — 빠져나오는 자리는 지금 화면의 그 칸)
  function hud() {
    strip(); if (R) { ctrlBar(); rtBar(); } const B = G.Dice.board; if (!B) return;
    for (const u of B.uses.splice(0)) if (!(F && F.quiet) && !SIDE.busy) fly(u);
  }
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
  // 연계 띠: 누가 깐 것을 누가 터뜨렸나 (사건 줄의 'link' — bridge.js). 같은 차례에 같은 연계는 한 번만
  function link(e) { if (!F) return; const who = e.who.merc?.name || '동료', k = `${G.Turn.no()}|${who}|${e.set}|${e.use}`; if (F.linkK === k) return; F.linkK = k; banner(`<b>연계</b> ${esc(e.set)} → <b>${esc(e.use)}</b> <span>${esc(who)}</span>`, 'link'); }
  return { start, frame, hud, dicePick, link, tap, hover, die: dieHTML, log: t => { if (F) F.log(t); }, get on() { return !!F; }, get rt() { return !!(F && F.rt); }, get quiet() { return !!(F && F.quiet); }, pick: PICK };
})();
