'use strict';
// 튜토리얼 화면 (규칙은 js/game/tut.js — G.Tuto): 글 없이 다음에 누를 곳 하나만 밝게 · 나머지는 살짝 어둡게 · 픽셀 손가락이 그곳을 톡톡 · 구석에 「건너뛰기」
// - 0.15초마다 지금 짚을 곳을 고른다 (길드 단계 → 원정 중 처음 한 번씩). 짚은 곳을 누르면(단추의 처리가 끝난 뒤) 다음 단계
// - 전투 짚기(이동 · 표적 · 스킬)는 그 전투가 시작될 때 하나씩 · 짚는 동안 전투가 멈춘다 (FIGHT.pause — 명령은 받는다)
// - 원정 화면(dive_ui.js)이 bind({ S, put, R, run, guild })로 상태를 건넨다
const TUTUI = (() => {
  const $ = id => document.getElementById(id), q1 = s => document.querySelector(s);
  let ctx = null, cur = null, t0 = 0, dim = null, ring = null, hand = null, skipB = null, btSeen = null, fstep = null, shown = {};
  // 픽셀 손 (12 × 14 · 손끝 = 4, 0): o 외곽 · w 살 · s 그늘
  const HAND = ['....oo......', '...owwo.....', '...owwo.....', '...owwo.....', '...owwooo...', '...owwowwoo.', '.ooowwowwowo', 'owwowwwwwwwo', 'owwwwwwwwwwo', '.owwwwwwwwso', '..owwwwwwwso', '..owwwwwwsso', '...osssssso.', '....oooooo..'];
  const HC = { o: '#1a0e08', w: '#f6e8c8', s: '#c9a070' }, HK = 3;
  function handCv() { const c = document.createElement('canvas'); c.width = 12; c.height = 14; const x = c.getContext('2d'); HAND.forEach((r, y) => [...r].forEach((ch, X) => { if (HC[ch]) { x.fillStyle = HC[ch]; x.fillRect(X, y, 1, 1); } })); c.id = 'tu-hand'; c.style.width = 12 * HK + 'px'; c.style.height = 14 * HK + 'px'; return c; }
  function mount() {
    if (dim) return; dim = document.createElement('div'); dim.id = 'tu-dim'; ring = document.createElement('i'); ring.id = 'tu-ring'; hand = handCv();
    skipB = document.createElement('button'); skipB.id = 'tu-skip'; skipB.textContent = '건너뛰기';
    skipB.onpointerdown = ev => ev.stopPropagation(); skipB.onpointerup = ev => ev.stopPropagation(); skipB.onclick = ev => { ev.stopPropagation(); skip(); };
    dim.append(ring, hand); document.body.append(dim, skipB);
  }
  const off = () => { if (dim) { dim.hidden = true; } };
  // 짚을 곳 → 화면 사각형 { x, y, w, h, round }
  const rectOf = el => { if (!el || !el.isConnected) return null; const r = el.getBoundingClientRect(); return r.width || r.height ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
  const unionOf = els => { const rs = els.map(rectOf).filter(Boolean); if (!rs.length) return null; const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y)); return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y }; };
  const vis = s => [...document.querySelectorAll(s)].find(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed') || null;
  // 게임 판 위의 한 점 (타일 좌표 · 높이 z) → 둥근 사각형
  const stageAt = (x, y, z, r) => { const st = $('stage'); if (!st || typeof UI === 'undefined') return null; const sb = st.getBoundingClientRect(), [px, py] = UI.toStage(x, y, z); return { x: sb.left + px - r, y: sb.top + py - r, w: 2 * r, h: 2 * r, round: true }; };
  function draw(rc, hr) {
    mount(); dim.hidden = false; const P = 6, k = Date.now() % 1000 < 500; // 테두리 깜빡 (두 단계)
    Object.assign(ring.style, { left: Math.round(rc.x - P) + 'px', top: Math.round(rc.y - P) + 'px', width: Math.round(rc.w + 2 * P) + 'px', height: Math.round(rc.h + 2 * P) + 'px', borderRadius: rc.round ? '50%' : '0' });
    ring.classList.toggle('k', k);
    const H = hr || rc, fx = H.x + H.w / 2, fy = H.y + H.h / 2 + (H.round ? 0 : Math.min(H.h / 2 - 4, 10)); // hr: 여럿을 밝힐 때 손가락은 첫째에 // 손끝 = 가운데 (단추는 조금 아래)
    hand.style.left = Math.round(fx - 4 * HK - HK / 2) + 'px'; hand.style.top = Math.round(fy) + 'px';
  }
  // ── 단계 표: el() = 짚을 곳 (사각형 또는 요소 · 없으면 아직) · tap = 누르면 마치는 요소 (기본 el) · stage = 판을 누르면 마침 · gone = 이 요소가 사라지면 마침 · auto = 초 뒤 저절로 · pause = 전투 멈춤
  const S = () => ctx.S(), T = () => G.Tuto, dv = () => document.body.dataset.dive;
  const guildOn = () => dv() === 'guild' && !$('dv-gacha');
  const MAIN = {
    rc: { el: () => guildOn() && !$('dv-rc') && vis('#dv-guild .dv-gtabs [data-tab="recruit"]') },
    post: { el: () => guildOn() && vis('#dv-rc .rc-post[data-post="0"][data-big=""]') },
    pick: { el: () => guildOn() && !$('dv-lic') && (vis('#dv-rc .rc-a.s5') || vis('#dv-rc .rc-a.s4') || vis('#dv-rc .rc-a.s3') || vis('#dv-rc .rc-a')) },
    hire: { el: () => guildOn() && vis('#dv-lic .rc-hire') },
    close: { el: () => guildOn() && !$('dv-lic') && vis('#dv-rc .dv-x'), none: () => guildOn() && !$('dv-rc') && !$('dv-lic') },
    crown: { el: () => guildOn() && !q1('.dv-panel:not(#dv-guild)') && vis('#dv-guild .in-lb') },
    go: { el: () => guildOn() && !q1('.dv-panel:not(#dv-guild)') && vis('#dv-guild .in-bot .in-go') },
    f1: { now: true, el: () => guildOn() && vis('#dv-guild .fl-c[data-go="1"]') }, // now: 누르는 즉시 (출발이 화면을 다시 연다 — 저장보다 먼저)
    clear: { el: () => $('dv-clr') && vis('#dv-clr .hl-cs'), hand: () => vis('#dv-clr .hl-c'), gone: 'dv-clr' },
    seat: { el: () => guildOn() && !q1('.dv-panel:not(#dv-guild)') && vis('#dv-guild .dv-gtabs [data-tab="recruit"]') },
    fac: { el: () => guildOn() && !q1('.dv-panel:not(#dv-guild)') && vis('#dv-guild .dv-gtabs [data-tab="tree"]') },
    disp: { el: () => guildOn() && !q1('.dv-panel:not(#dv-guild)') && (vis('#dv-guild .fl-db') || vis('#dv-guild .in-bot .in-go')), tap: () => vis('#dv-guild .fl-db') },
  };
  const R = () => ctx.R(), lead = () => (R()?.bt ? G.Battle.lead(R()) || R().party.find(p => !p.dead) || null : null); // 조종 영웅 (없으면 첫 영웅)
  const foe = () => { const L = lead(), r = R(); if (!L || !r) return null; const st = $('stage'), sb = st.getBoundingClientRect(), onScr = m => { const [px, py] = UI.toStage(m._dx ?? m.x, m._dy ?? m.y, 0.7); return px > 40 && py > 60 && px < sb.width - 40 && py < sb.height - 150; }; // 화면 안에 보이는 적만
    return r.mons.filter(m => m.hp > 0 && m.aggro && m.spotted && onScr(m)).sort((a, b) => Math.hypot(a.x - L.x, a.y - L.y) - Math.hypot(b.x - L.x, b.y - L.y))[0] || null; };
  const RUN = {
    // 이동: 발밑 고리를 1.3초 짚은 뒤 앞쪽 바닥 한 점 — 판을 누르면 그리로 걷고 전투가 다시 흐른다
    move: { pause: true, stage: true, el: () => { const L = lead(); if (!L) return null; if (performance.now() - t0 < 1300) return stageAt(L.x, L.y, 0, 22); const m = foe(), tx = m ? L.x + (m.x - L.x) * 0.4 : L.x + 2, ty = m ? L.y + (m.y - L.y) * 0.4 : L.y; return stageAt(tx, ty, 0, 16); } },
    target: { pause: true, stage: true, el: () => { const m = foe(); return m ? stageAt(m._dx ?? m.x, m._dy ?? m.y, 0.7, 24) : null; } },
    skill: { pause: true, el: () => vis('#rtbar button[data-k]:not(.cd):not([disabled])'), miss: 1500 },
    loot: { el: () => { const L = [...document.querySelectorAll('#dv-l3 .l3-c')]; return L.length ? unionOf(L) : null; }, hand: () => q1('#dv-l3 .l3-c'), gone: 'dv-l3' },
    door: { el: () => vis('.dv-door:not(.shut):not(.seen)') || vis('.dv-door:not(.shut)'), tap: () => [...document.querySelectorAll('.dv-door')] },
    camp: { el: () => T().hurt(CRAWL.st?.party) && !$('dv-l3') && vis('#dv-pick .pk-rest:not([disabled])') },
    brink: { el: () => vis('#dv-bar .dv-p.door .dr-ic') || vis('#dv-dock .dk-p.door .dr-ic'), auto: 2200 },
  };
  // 지금 짚을 것 하나
  function pick() {
    const s = S(); if (!T().on(s)) return null;
    if (ctx.run()) { // 원정 중
      const r = R(); if (ctx.run().over) return null;
      if (r?.bt && r.bt !== btSeen) { btSeen = r.bt; fstep = T().fight(s); } // 새 전투: 이번에 짚을 것 하나
      if (!r?.bt) fstep = null;
      if (fstep && T().want(s, fstep)) return fstep;
      for (const id of ['brink', 'loot', 'camp', 'door']) if (T().want(s, id) && RUN[id].el()) return id;
      return null;
    }
    const id = T().cur(s); return id && MAIN[id] ? id : null;
  }
  const def = id => MAIN[id] || RUN[id];
  function finish(id) { const s = S(), ok = T().done(s, id); if (cur === id) { cur = null; off(); FIGHT.pause(false); } if (!ok) return; ctx.put(); // 규칙이 먼저 지나갔어도 (3택 1을 고르면 그 단계는 저절로 지나간다) 짚기는 끝낸다
    if (MAIN[id] && !MAIN[id].now && dv() === 'guild' && !$('dv-gacha')) { if (!q1('.dv-panel:not(#dv-guild)')) ctx.guild(); else ctx.rc?.(); } } // 모집 창: 공짜 공고가 보이게 다시 그린다 // 길드: 다음 단계의 탭이 나타나게 다시 그린다
  function tick() {
    if (!ctx) return; const id = pick();
    if (id !== cur && cur && shown[cur] && def(cur).gone && !$(def(cur).gone)) return finish(cur); // 짚던 것이 사라졌다 (보상을 골랐다 · 3택 1을 골랐다)
    if (id !== cur) { if (cur && def(cur).pause) FIGHT.pause(false); cur = id; t0 = performance.now(); shown[id] = false; }
    if (!id) return off();
    const d = def(id);
    if (d.none?.()) return finish(id);
    const el = d.el(), rc = el && (el.nodeType ? rectOf(el) : el);
    if (!rc) { if (d.gone && shown[id] && !$(d.gone)) return finish(id); if (d.miss && performance.now() - t0 > d.miss) return finish(id); if (d.pause) FIGHT.pause(false); return off(); } // 짚을 곳이 안 보이면 멈추지 않는다
    if (el.nodeType && !shown[id] && (rc.y < 0 || rc.y + rc.h > innerHeight)) el.scrollIntoView({ block: 'center' }); // 좁은 화면: 짚을 곳이 창 밖이면 보이게 굴린다
    shown[id] = true; if (d.pause) FIGHT.pause(true);
    draw(rc, d.hand && rectOf(d.hand()));
    if (d.auto && performance.now() - t0 > d.auto) finish(id);
  }
  function loop() { if (cur) { const d = def(cur), el = d?.el(), rc = el && (el.nodeType ? rectOf(el) : el); if (rc) draw(rc, d.hand && rectOf(d.hand())); } requestAnimationFrame(loop); }
  // 누르기: 짚은 곳 안을 누르면 (단추의 처리가 끝난 뒤) 마친다
  const inside = (d, t) => { const L = d.tap ? d.tap() : d.el(); return [].concat(L || []).some(e => e && e.nodeType && e.contains(t)); };
  function onTap(ev) { if (!cur || !shown[cur]) return; const id = cur, d = def(id); if (d.auto || d.gone && !d.tap && !d.stage) return;
    const ok = d.stage ? ev.target.closest?.('#stage') && ev.target.tagName === 'CANVAS' && performance.now() - t0 > 300 : inside(d, ev.target);
    if (ok) { if (d.now) finish(id); else setTimeout(() => finish(id), 0); } }
  function skip() { const s = S(); T().skip(s); G.Dive.ensure(s, G.S?.w?.fantasy); ctx.put(); cur = null; off(); FIGHT.pause(false); skipB?.remove(); skipB = null; if (dv() === 'guild') ctx.guild(); }
  function bind(o) {
    ctx = o; if (!T().on(S())) return; mount(); off();
    document.addEventListener('click', onTap, true); document.addEventListener('pointerup', ev => { if (cur && def(cur).stage) onTap(ev); }, true);
    setInterval(() => { tick(); if (!T().on(S()) && skipB) { skipB.remove(); skipB = null; off(); } }, 150); requestAnimationFrame(loop);
  }
  return { bind, get cur() { return cur; } };
})();
