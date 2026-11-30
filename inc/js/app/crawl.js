'use strict';
// 탐사 진행 (화면 쪽): 지도 시제품의 탐사 규칙(RUN — js/explore)으로 한 층. 파티는 플레이어가 쿼터뷰에서 직접 움직인다.
// - 층 변환 · 출구 · 길 찾기는 js/game/floor.js (화면 없이), 전투는 js/app/fight.js, 양피지 미니맵은 js/app/pmap.js.
// - 이동: 바닥을 누르면 열린 곳 안에서 길을 찾아 걷는다. 열린 곳 = 들어가 본 방 + 지나간 통로 + 아직 안 지나간 출구의 문 앞.
//   (사용자, 2026-11-17: 「파티를 플레이어가 직접 움직이게 할거야 … 한번 열린 맵은 자유롭게 자유이동 가능하게」)
// - 저절로 걷기 (2026-11-18, 사용자: 「갈림길이 매 방마다 되게 많아서 매번 선택을 하는 문제」): 방 일이 끝나면 앞으로 가는 길로 저절로 간다.
//   길이 하나면 그대로, 둘 이상이면 갈림길 창에서 고른다 (한 판에 세 번쯤). 돌아가는 길 · 지나간 길은 출구로 치지 않는다.
//   문 행동도 저절로: 잠긴 문은 따기 → 부수기, 그래도 안 되면 대가가 있는 방법(열림 주문 · 두루마리)만 묻는다. 어두운 길은 횃불이 있으면 켠다.
//   구조물(야영 모닥불 · 상인)이 있는 방은 들어서면 다가가 장면을 연다. 사건 · 전투는 방에 들어서면 바로.
// - 가 본 방은 도착 처리를 다시 하지 않는다 (보물 · 사건 · 야영은 한 번, 상인은 다시).
const CRAWL = (() => {
  const FL = G.Floor, { $, esc } = UI;
  const KIND = { open: '통로', locked: '잠긴 문', trap: '함정 복도', dark: '어두운 길', hidden: '숨은 통로' };
  const ICON = { open: 'arrow', locked: 'lock', trap: 'warn', dark: 'moon', hidden: 'dots', camp: 'tent', shop: 'coin' }, icon = k => UI.px(k); // 픽셀 아이콘 이름 (app.css .px-*) // 그림 글자(이모지)는 쓰지 않는다 — 기기마다 모양이 다르고 화면 틀과 안 어울린다
  const NEAR = 1.6; // 이만큼 다가가면 안내 표지 · 구조물이 열린다
  let st = null, iso = null, R = null, walk = null, marks = [], cutscene = false, roomLab = null; // roomLab: 방 검수 장면(?scene=rooms)의 방
  let open = null, roomAt = null; // 열린 타일 · 타일 → 방
  const deferred = {}; // 방 id → 구조물 장면 (야영 · 상인)
  let nearKey = null, idleT = 0; // 지금 열린 구조물 장면의 대상 · 저절로 걷기까지 기다린 시간
  let doorTiles = new Set(); // 지금 방의 안 지나간 출구 문 칸 (거기까지는 걸어갈 수 있다)
  let via = [], rush = false; // 원정: 지나온 방을 건너뛰어 가는 중 — 남은 방 차례 (멈추지 않고 지나간다) · 그동안 빠른 걸음
  let form = null, dep = null; // 원정: 방에 들어서며 자리로 걷기 { to: Map(사람 → [x, y]), t, then } · 이 방의 배치 { Z: 배치 구역(G.Dive.depZone), slots }
  const say = () => UI.say(st.log);
  // 소문 (판 밖, 설계 5-12 — 코드 이름은 renown): 이 브라우저에 쌓인다
  const RENOWN = 'inc.renown', renownLoad = () => { try { return +localStorage.getItem(RENOWN) || 0; } catch (e) { return 0; } }, renownSave = v => { try { localStorage.setItem(RENOWN, String(v)); } catch (e) { /* 저장 못 해도 판은 돈다 */ } };
  let unl = [], lvSnap = null; const tally = { fights: 0, elites: 0, boss: false, bossFloor: 0 };
  const TI = (x, y) => FL.index(iso.w, x, y);
  const centerOf = id => FL.centerOf(st.map, id);
  const lead = () => R.party.find(p => !p.dead) || R.party[0];

  // 시험용 ?auto=N: 아직 안 지나간 첫 출구로 걸어가 첫 선택지 · 첫 장면 선택을 N번 (연기 시험 · 캡처용). 화면 루프로 돈다
  let autoN = 0, autoT = 0;
  // 원정 모드 (dive.html — js/app/dive_ui.js가 CRAWL.policy로 건다): 묻는 창은 그대로 띄우고, 정책(G.Dive.POL)이 고른 단추를 잠깐 뒤에 누른다.
  // 결과 · 장비 창은 건너뛰고(장비는 정책이 끼우거나 판다), 전투는 아무도 조종하지 않으며(quiet) 운명판 띠도 띄우지 않는다(calm). 없으면(null) 기존 그대로
  let POL = null;
  const autoClick = (box, i) => { if (POL) box.style.display = 'none'; /* 원정: 창은 숨긴 채 고른다 */ if (POL) setTimeout(() => { if (box.isConnected) box.querySelector(`button[data-i="${i}"]`)?.click(); }, POL.wait()); };
  function autoStep(dt) {
    if (!autoN || (st && st.done)) return; autoT += dt; if (autoT < 0.4) return; autoT = 0;
    if (REWARDUI.active) { if (q.get('rhold')) return; const b = $('reward')?.querySelector('.rw-go, .rw-cards button'); if (b && !b.classList.contains('rw-go') || b && !$('reward').classList.contains('rw-record')) b.click(); return; } // 전투 결과 · 고르기: 처음 것 (기록 화면에서는 멈춘다) ?rhold=1이면 결과 창에서 멈춘다 (캡처용)
    if (FIGHT.on) { const bb = $('dicebear')?.querySelector('button'); if (bb) return bb.click(); return; }
    const b = $('crawlscene')?.querySelector('button:not([disabled])') || $('exitsign')?.querySelector('button[data-i="0"]');
    if (b) { if ($('exitsign')) autoN--; b.click(); return; }
  }

  // ── 열린 곳 (걸을 수 있는 타일) · 보이는 곳 ──
  function mark([x, y]) { const K = FL.K; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) open[(y * K + j) * iso.w + x * K + i] = 1; }
  const openRoom = id => st.map._lay.room[id].cells.forEach(mark);
  const openCor = eid => st.map._lay.cor[eid].cells.forEach(mark);
  function refreshSeen() {
    // 열린 타일과 그 둘레 한 칸(벽 · 문)이 보인다
    const s = R.seen; s.fill(0);
    for (let k = 0; k < open.length; k++) if (open[k]) { const x = k % iso.w, y = (k / iso.w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < iso.w && Y < iso.h) s[Y * iso.w + X] = 1; } }
    R.seenVer = (R.seenVer || 0) + 1;
  }
  const walkable = k => (!!open[k] && '.>,'.includes(iso.c[k])) || doorTiles.has(k); // 열린 곳이라도 장애물('o') · 물('~')은 못 지난다 (손으로 짠 방)
  const exits = () => FL.exits(st.map, st.at);
  const beyond = n => FL.beyond(n, RUN.TYPE);
  function doorsOf() { const s = new Set(); for (const ex of exits()) if (!ex.e.walked) s.add(TI(ex.door[0], ex.door[1])); return s; }

  // ── 누르기 · 걷기 ──
  const tileAtScreen = UI.tileAt; // 누른 곳 → 바닥 타일 좌표
  // 그 타일로 걷는다 (못 가는 곳이면 가까운 걸을 수 있는 칸으로)
  function moveTo(tx, ty) {
    if (!walkable(TI(tx, ty))) { let best = null, bd = 10; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const X = tx + dx, Y = ty + dy; if (X < 0 || Y < 0 || X >= iso.w || Y >= iso.h) continue; if (walkable(TI(X, Y))) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [Math.round(X), Math.round(Y)]; } } } if (!best) return false; [tx, ty] = best; }
    const L = lead(), pts = FL.findPath(iso.w, iso.h, walkable, L.x, L.y, tx, ty); if (!pts) return false;
    nearKey = null; closeSign(); go(pts.length ? pts : [[tx, ty]], null); return true;
  }
  function onTap(ev) {
    if (HUD.closeSheet()) return; // 캐릭터 시트가 열려 있으면 바닥을 누르면 닫는다
    if (POL) return; // 원정: 누르기 걷기 없음 — 방은 문을 골라 옮긴다 (끌기는 배치 때만 — dive_ui.js)
    if (FIGHT.on) return FIGHT.tap(ev); // 멈춤식 직접 조종 (G.Ctrl)
    if (cutscene || FIGHT.on || PREPUI.active || REWARDUI.active || CHECKUI.active || $('crawlscene') || $('dicepick') || SIDE.busy || st.done) return;
    const [tx, ty] = tileAtScreen(ev.clientX, ev.clientY); moveTo(tx, ty);
  }
  const trail = [];
  function go(pts, then) { walk = { pts, i: 0, then }; }
  function frame(dt) {
    if (!R) return;
    if (FIGHT.frame(dt)) return;
    if (POL) dt *= G.Turn.speed(G.S.w.fantasy) || 1; // 원정 모드: 걷기 · 문 열기도 배속을 따른다 (전투는 엔진이 배속을 안다)
    if (PREPUI.frame(dt)) return; // 문 앞 준비 중: 시간이 멈춘다
    if (!st) return; // 시험 전투(?fight=test)는 탐사 층이 없다 — 전투가 끝나면 멈춘다
    const L = lead();
    if (form) { // 원정: 저마다 제 자리로 (배치 중에는 끌어 옮긴 자리로 계속)
      form.t += dt; let left = 0; for (const [p, q] of form.to) { if (p.dead) continue; const path = [{ x: q[0], y: q[1] }]; G.Tactics.walk(p, path, 9, dt); if (path.length) left++; }
      if ((!left || form.t > 3) && form.then) { const t = form.then; form = null; t(); } trail.length = 0; trail.push([L.x, L.y]); return;
    }
    if (walk) {
      const P = walk.pts[walk.i], v = (cutscene ? 6 : 5) * (POL ? 1.8 : 1) * (rush ? 2 : 1) * dt, /* 원정: 걷는 시간은 결정이 없는 시간 — 빠르게 (2026-11-26 오토배틀러 축) */ dx = P[0] - L.x, dy = P[1] - L.y, d = Math.hypot(dx, dy);
      if (d <= v) { L.x = P[0]; L.y = P[1]; walk.i++; } else { L.x += dx / d * v; L.y += dy / d * v; }
      if (walk.i >= walk.pts.length) { const t = walk.then; walk = null; if (t) t(); }
    }
    // 따라오는 사람: 앞사람이 지나간 자리를 0.9칸 간격으로
    const last = trail[0]; if (!last || Math.hypot(last[0] - L.x, last[1] - L.y) > 0.15) { trail.unshift([L.x, L.y]); if (trail.length > 80) trail.pop(); }
    let gap = 0, j = 0; const k = 1 - Math.exp(-dt * 10);
    R.party.forEach(p => { if (p === L) return; gap += 0.9; let acc = 0; while (j < trail.length - 1 && acc < gap) { acc += Math.hypot(trail[j][0] - trail[j + 1][0], trail[j][1] - trail[j + 1][1]); j++; } const T0 = trail[Math.min(j, trail.length - 1)] || [L.x, L.y]; p.x += (T0[0] - p.x) * k; p.y += (T0[1] - p.y) * k; });
    if (!cutscene) { if (!POL) track(L); if (!walk) near(L); } // 원정은 걸어서 방을 옮기지 않는다 (누르기 걷기 없음)
    if (busy() || st.here.auto) idleT = 0; else if ((idleT += dt) > 0.4) { idleT = 0; autoNext(); } // 전투 · 보상 · 장면이 끝나고 잠깐 뒤 저절로 다음 길
  }
  // 걸어서 다른 방에 들어섰다 (열린 곳 안의 이동): 지금 방을 바꾼다
  function track(L) {
    const id = roomAt[TI(L.x, L.y)]; if (id < 0 || id === st.at) return;
    st.at = id; st.path.push(id); st.here = {}; doorTiles = doorsOf(); showMarks(); PMAP.draw(); document.body.dataset.room = st.at;
  }
  // 다가갔나: 구조물 (출구는 표지를 누르거나 저절로 간다)
  function near(L) {
    let hit = null;
    { const o = lootAt[st.at]; if (o && !FIGHT.on && !st.scene && Math.hypot(o.x - L.x, o.y - L.y) < NEAR) return openLoot(o); } // 상자 · 떨어진 장비
    const sc = deferred[st.at]; if (sc) { const [x, y] = centerOf(st.at); if (Math.hypot(x - L.x, y - L.y) < NEAR) hit = { key: 's' + st.at, sc }; }
    if (!hit) { nearKey = null; return; }
    if (hit.key === nearKey) return; nearKey = hit.key;
    st.scene = hit.sc; delete deferred[st.at]; showMarks(); scene();
  }

  // ── 표지 · 안내 표지 · 장면 ──
  function clearMarks() { for (const m of marks) m.el.remove(); marks = []; }
  function showMarks() {
    clearMarks(); if (st.done) return;
    for (const ex of POL && RUN.X?.keyed ? [] : ahead()) { // 원정은 방을 정리하면 문 위 표지로 (dive_ui.js routeWin)
      const k = FL.kindOf(ex.e), el = document.createElement('div');
      el.className = 'exitmark'; el.innerHTML = `<b>${icon(ICON[k] || 'arrow')}</b><small>${esc(KIND[k] || '통로')}</small>`;
      el.onclick = () => { if (!busy()) takeExit(ex); };
      $('floats').append(el); marks.push({ el, x: ex.door[0], y: ex.door[1], ex });
    }
    const sc = deferred[st.at];
    { const o = lootAt[st.at]; if (o) { const el = document.createElement('div'); el.className = 'exitmark struct loot'; el.innerHTML = `<b>${icon(o.kind === 'chest' ? 'chest' : 'gem')}</b><small>${o.kind === 'chest' ? '상자' : '장비'}</small>`; el.onclick = () => moveTo(o.x, o.y); $('floats').append(el); marks.push({ el, x: o.x, y: o.y }); } }
    if (sc) { const [x, y] = centerOf(st.at), el = document.createElement('div'); el.className = 'exitmark struct'; el.innerHTML = `<b>${icon(ICON[sc.kind] || 'star')}</b><small>${esc(sc.title)}</small>`; el.onclick = () => moveTo(x, y); $('floats').append(el); marks.push({ el, x, y }); }
  }
  function closeSign() { const s = $('exitsign'); if (s) s.remove(); }
  // 앞으로 가는 길: 이 방에서 나가는 길 중 안 지나간 것 (돌아가는 길 · 못 연 문은 빼고)
  const ahead = () => exits().filter(x => x.e.a === st.at && !x.e.walked && !x.e.stuck);
  // 지금 저절로 움직이면 안 되는 때: 걷는 중 · 전투 · 문 열기 · 창이 떠 있음
  const busy = () => cutscene || !!walk || !!form || FIGHT.on || PREPUI.active || REWARDUI.active || CHECKUI.active || GEARUI.active || !!($('crawlscene') || $('dicepick') || $('exitsign') || $('csheet')) || SIDE.busy || !!st.done || !!(POL?.busy && POL.busy()); // POL.busy: 원정의 레벨업 카드 창
  // 방 일이 끝났다: 새 길이 하나면 그리로, 둘 이상이면 갈림길 창. 새 길이 없으면 가 본 방으로 (앞으로만 — 길은 거꾸로 돌지 않는다)
  function autoNext() {
    { const o = lootAt[st.at]; if (o && !st.here.loot) { st.here.loot = true; if (moveTo(o.x, o.y)) return; } } // 이 방에 놓인 장비부터 줍는다
    st.here.auto = true;
    if (POL?.fork && RUN.X?.keyed) { // 원정 (2026-11-26, FTL처럼): 방을 정리하면 다음 방 고르기 — 플레이어가 고를 때까지 기다린다 (2026-11-27 시간제한 없음). 자동 재출발 · ?fork=0이면 묻지 않고 정책이 (다쳤으면 먼저 야영)
      POL.arrive?.(st); // 입구 방도 이웃 방의 종류 · 상태가 보이게 (방마다 한 번)
      G.Tactics.snap(R); // 서서 기다리는 동안 한 칸에 한 사람 (2026-11-27 사용자: 「서로 다른칸에 세우고 idle 모션으로」 — 입구 방은 모두 한 칸에서 시작했다)
      const opts = exits().filter(x => !x.e.stuck); if (!opts.length) return;
      // path = 지나는 방 차례 (G.Dive.routes — 끝이 가려는 방): 사이의 가 본 방은 일 · 고르기 없이 빠르게 지나간다 (물자는 방마다)
      const go = path => { const ex = opts.find(x => x.to === path[0]); if (!ex) return; via = path.slice(1); rush = via.length > 0; takeExit(ex); };
      if (POL.routeWin && POL.routeWin(st, opts, go, rest)) return;
      if (POL.wantRest?.(st)) rest(); return go([opts[POL.fork(st, opts)].to]);
    }
    const fresh = ahead().filter(x => !st.map.nodes[x.to].visited), opts = fresh.length ? fresh : exits().filter(x => x.e.a === st.at && !x.e.stuck);
    if (!opts.length) return;
    if (opts.length === 1) return takeExit(opts[0]);
    fork(opts);
  }
  // 정리한 방에서 야영 (원정): 물자로 전체 회복 — 엔진 쪽 자원(주문 슬롯 · 기술 횟수)도 긴 휴식
  function rest() { if (!POL?.rest || !POL.rest(st, G.Party.members(G.S.w.fantasy))) return false; for (const [p, m] of pair()) if (!m.dead) p.hp = p.max; say(); PMAP.draw(); return true; }
  // 화면에서 그 문이 어느 쪽인가 (쿼터뷰: 화면 x ∝ x − y, 화면 y ∝ (x + y) / 2) — 갈림길 창의 길을 지도와 맞춰 보게
  const DIRS = [['→', '오른쪽'], ['↘', '오른쪽 아래'], ['↓', '아래'], ['↙', '왼쪽 아래'], ['←', '왼쪽'], ['↖', '왼쪽 위'], ['↑', '위'], ['↗', '오른쪽 위']];
  const dirOf = ([x, y]) => { const L = lead(), dx = x - L.x, dy = y - L.y, top = typeof TOP !== 'undefined' && TOP.on; return DIRS[((Math.round((top ? Math.atan2(dy, dx) : Math.atan2((dx + dy) / 2, dx - dy)) / (Math.PI / 4)) % 8) + 8) % 8]; }; // 탑뷰(TOP)는 칸 방향 그대로
  // 갈림길 번호: 창의 길과 지도 위 표지에 같은 번호 (방향이 겹쳐도 — 출구 넷인 방에서 「왼쪽 위」가 둘이던 것)
  const NUM = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  function fork(opts) {
    closeSign(); const box = document.createElement('div'); box.id = 'exitsign';
    opts.forEach((x, i) => { const mk = marks.find(q => q.ex && q.ex.e.id === x.e.id); if (mk) mk.el.querySelector('b').textContent = NUM[i] || '›'; });
    box.innerHTML = '<h4>갈림길</h4><p>어느 길로 갈까 — 번호는 지도 위 표지와 같다</p>' + opts.map((x, i) => { const k = FL.kindOf(x.e), [ar, dw] = dirOf(x.door); return `<button data-i="${i}"><b class="fk-n">${NUM[i] || ''}</b> ${ar} ${esc(dw)} · ${esc(KIND[k] || '통로')} <small>너머: ${esc(beyond(st.map.nodes[x.to]))}</small></button>`; }).join('') +
      '<button data-i="x" class="x">둘러본다</button>';
    box.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; closeSign(); if (b.dataset.i !== 'x') takeExit(opts[+b.dataset.i]); };
    $('stage').append(box); if (POL) autoClick(box, POL.fork(st, opts));
  }
  // 그 출구로: 문 앞까지 걸어가서 저절로 들어간다
  function takeExit(ex) {
    closeSign(); clearMarks(); nearKey = null; st.here.auto = true;
    const L = lead(), pts = FL.findPath(iso.w, iso.h, walkable, L.x, L.y, ex.door[0], ex.door[1]);
    cutscene = true; go(pts && pts.length ? pts : [ex.door], () => { cutscene = false; enter(ex); });
  }
  function enter(ex) {
    if (st.map.nodes[ex.to].visited || ex.e.walked) return choose(ex, { run: null }); // 가 본 방: 그냥 지나간다
    if (POL && RUN.X?.keyed) { const a = RUN.moveActs(st, ex.ed)[0]; if (!a.pre()) return autoNext(); say(); if (st.done) return end(); return choose(ex, a); } // 문의 장애물: 재주로 넘거나(못 넘는 문은 고를 때 막힌다) 결과를 안고 들어간다 — 적이 있는 방도 방 안 배치 구역에 들어서서 싸운다 (enterFight)
    if (prepable(ex)) return prepDoor(ex); // 적이 있는 방: 문을 저절로 연다
    const acts = RUN.moveActs(st, ex.ed);
    if (ex.e.kind === 'locked' && !ex.e.opened) return unlock(ex, acts);
    choose(ex, acts.find(a => a.cost === '횃불 1') || acts[0]); // 어두운 길은 횃불이 있으면 켜고
  }
  // 잠긴 문 (적이 없는 방 — 보물 방 등): 따기 → 부수기를 저절로. 그래도 안 되면 대가가 있는 방법만 묻는다, 없으면 이 문은 두고 간다
  function unlock(ex, acts) {
    const tries = acts.filter(q => q.id === 'pick' || q.id === 'break'), from = st.at;
    const step = i => (i < tries.length ? askWho(tries[i], () => { choose(ex, tries[i]); if (st.at === from) step(i + 1); }) : stuck());
    const stuck = () => {
    const paid = acts.filter(q => q.id === 'knock' || q.id === 'kscroll'), leave = () => { ex.e.stuck = true; st.here.auto = false; showMarks(); };
    if (!paid.length) { st.log.push({ t: '이 문은 열 수 없다 — 다른 길로.' }); say(); return leave(); }
    const box = document.createElement('div'); box.id = 'exitsign';
    box.innerHTML = `<h4>잠긴 문</h4><p>자물쇠도, 힘으로도 안 열린다. 너머: ${esc(beyond(st.map.nodes[ex.to]))}</p>` +
      paid.map((a, i) => `<button data-i="${i}">${esc(a.label)}${a.cost ? ` <small>${esc(a.cost)}</small>` : ''}${a.note ? ` <small>${esc(a.note)}</small>` : ''}</button>`).join('') + '<button data-i="x" class="x">두고 간다</button>';
    box.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; closeSign(); if (b.dataset.i === 'x') leave(); else choose(ex, paid[+b.dataset.i]); };
    $('stage').append(box); if (POL) { const i = POL.paid(st, paid, ex.to); autoClick(box, i < 0 ? 'x' : i); }
    };
    step(0);
  }
  // ── 누가 할까: 탐험 판정은 그 사람의 운명판 다음 칸을 쓴다 — 좋은 눈을 전투에 아낄지 플레이어가 고른다 (기술 보정 + 다음 칸의 눈이 높은 순) ──
  // o = { title, dc, cands: [{ name, bonus, p: 그 사람(판의 줄) }], back() — 있으면 「돌아간다」 }, cb(고른 cands의 번호)
  function pickWho(o, cb) {
    const box = document.createElement('div'); box.id = 'crawlscene'; box.className = 'who';
    const rows = o.cands.map((c, i) => { const d = c.p ? G.Dice.peek(c.p) : null, v = d && !d.special ? d.value : null; return { ...c, i, d: v == null ? null : d, tot: (v ?? 10.5) + c.bonus }; }).sort((a, b) => b.tot - a.tot);
    box.innerHTML = `<h3>${esc(o.title)} — 누가 할까</h3><p>난이도 ${o.dc}. 판정하는 사람의 운명판 다음 칸을 쓴다.</p>` + rows.map(c => `<button data-i="${c.i}">${c.d ? FIGHT.die(c.p, c.d) : '<b class="die">?</b>'} ${esc(c.name)} <small>보정 ${c.bonus >= 0 ? '+' : '−'}${Math.abs(c.bonus)}</small>${c.d ? ` <i class="${c.tot >= o.dc ? 'ok' : 'no'}">합 ${c.tot}</i>` : ' <small>눈을 모른다 (새로 굴린다)</small>'}</button>`).join('') + (o.back ? '<button data-i="x" class="x">돌아간다</button>' : '');
    box.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; box.remove(); if (b.dataset.i === 'x') o.back(); else cb(+b.dataset.i); };
    $('stage').append(box); if (POL) autoClick(box, POL.who(o.cands));
  }
  // 탐사 규칙(RUN)의 판정 행동 a: 할 수 있는 사람이 둘 이상이면 묻고(st.by), 아니면 바로
  function askWho(a, then, back) {
    const cs = a.check && a.who ? RUN.checkers(st, a.check) : []; if (cs.length < 2) return then();
    pickWho({ title: a.label || a.n, dc: a.check.dc, back, cands: cs.map(c => ({ name: c.m.n, bonus: c.bonus, p: pair().find(([, x]) => x === c.m)?.[0] })) }, i => { st.by = cs[i].m; then(); });
  }
  function choose(ex, a) {
    if (a.prep) return prepDoor(ex);
    closeSign(); const from = st.at;
    if (!a.run) { ex.e.walked = true; if (POL?.move && RUN.X?.keyed) { POL.move(st); say(); if (st.done) { via = []; rush = false; return end(); } } } else a.run(); // 원정: 가 본 방으로 옮겨도 물자 1 (새 방은 탐사 규칙이 센다) — 굶주려 전멸하면 거기서 끝
    if (st.at === from && a.run) { say(); return; } // 자물쇠를 못 땄다 등: 부른 쪽(unlock)이 다음 방법을 해 본다
    // 통로를 지나 새 방으로 (잠깐 자동으로 걷는다). 그 통로와 방은 이제 열린 곳
    openCor(ex.e.id); openRoom(ex.to); refreshSeen();
    cutscene = true; nearKey = null; clearMarks();
    const dv = POL && RUN.X?.keyed, n = st.map.nodes[ex.to];
    if (dv && st.scene?.kind === 'fight' && st.at === ex.to) foes(n, ex.path[ex.path.length - 1]); // 적은 들어서는 동안 방 안쪽에 보인다
    go([...ex.path, inside(ex)], () => { cutscene = false; if (st.at !== ex.to) { st.at = ex.to; st.path.push(ex.to); st.here = {}; } if (!dv) return arrived();
      if (via.length) { // 지나온 방: 멈추지 않고 다음 문으로
        const nx = exits().find(x => x.to === via[0] && !x.e.stuck); via = via.slice(1); document.body.dataset.room = st.at; PMAP.draw();
        if (nx) { st.here.auto = true; return takeExit(nx); } via = []; }
      rush = false;
      // 원정 (2026-11-27): 어느 방이든 입구 쪽 배치 구역에 진형대로 선 뒤 일이 일어난다 (문 → 들어섬 → 일어남 → 문)
      const Z = G.Dive.depZone(iso, roomAt, ex.to, ex.path[ex.path.length - 1]); dep = { Z, slots: POL.slots(Z, R.party) }; form = { to: dep.slots, t: 0, then: arrived }; });
  }
  // 새 방에 들어서서 멈출 곳: 가운데까지 가지 않고 문에서 세 칸쯤 안쪽 (다음 길로 이어 걸을 때 덜 멈칫하게)
  const inside = ex => { const [cx, cy] = centerOf(ex.to), [dx, dy] = ex.path[ex.path.length - 1], L = Math.hypot(cx - dx, cy - dy), k = Math.min(1, 3 / (L || 1)); return [dx + (cx - dx) * k, dy + (cy - dy) * k]; };
  const purse = { gold: () => st.gold, pay: n => { st.gold -= n; } }; // 운명판의 유지비 · 다시 굴리기 값 (G.Dice.purse)
  // 운명판을 이 판(탐사)에 잇는다: 줄을 가진 사람 · 주머니 · 탐험 판정의 d20 (RUN.fate — 그 사람의 다음 칸). 층에 들어설 때마다 newBoard
  function bindDice() {
    const D = G.Dice; D.party = () => R.party.filter(p => !p.dead && p.hp > 0); D.roster = () => R.party; D.cur = () => R.turn?.cur || null; D.purse = purse;
    // 다음 긴 휴식까지 남은 전투를 지도로 (G.Res.fightsLeft가 기록과 섞는다): 이 층에 남은 적 방의 6할(갈림길이라 다 가지 않는다) + 홀수 층이면 다음 층 몫. 이 층에 안 간 야영 방이 있으면 더 빨리 쉰다
    G.Res.paceHint = () => { const ns = st?.map?.nodes; if (!ns) return null; const left = ns.filter(n => n.hostile && !n.visited).length, all = ns.filter(n => n.hostile).length, camp = ns.some(n => n.type === 'camp' && !n.visited); return Math.round(left * (camp ? 0.35 : 0.6)) + (st.floor % 2 && !camp ? Math.round(all * 0.6) : 0); };
    RUN.fate = m => { const p = pair().find(([, x]) => x === m)?.[0]; return p && !p.dead ? D.take(p) : null; };
  }
  // ── 방에 놓인 장비: 보물 방의 상자 · 바닥에 떨어진 장비 (2026-11-19). 다가가면 열고 → 물건 정보 → 「누구에게」 또는 가방 (js/app/gear_ui.js) ──
  // 처음 들어선 방에서 한 번 굴린다. 적이 있는 방이면 싸움이 끝난 뒤에 걸어간다 (autoNext)
  const lootAt = {}, P_FLOOR = 0.12; // 바닥 장비가 있을 확률 (입구 · 우두머리 방 빼고, 시험값)
  function placeLoot() {
    const n = st.map.nodes[st.at]; if (!n || n.lootDone) return; n.lootDone = true;
    const f = G.S.w.fantasy, chest = n.type === 'treasure' || !!n.chest, ds = chest ? G.Gear.drops(st.floor, n.bonus ? 'elite' : 'treasure', Math.random, f, R.party).concat(n.bonus ? G.Gear.drops(st.floor, 'treasure', Math.random, f, R.party) : []) : n.type !== 'start' && n.type !== 'boss' && Math.random() < P_FLOOR ? [G.Gear.roll(st.floor, 'fight', Math.random, f, R.party)].filter(Boolean) : [];
    if (!ds.length) return;
    const [cx, cy] = centerOf(st.at), spot = [[1.5, -1], [-1.5, 1], [1.5, 1], [-1.5, -1], [0, 0]].map(([dx, dy]) => [Math.round(cx + dx), Math.round(cy + dy)]).find(([x, y]) => roomAt[TI(x, y)] === st.at && walkable(TI(x, y))) || [cx, cy];
    const o = lootAt[st.at] = { kind: chest ? 'chest' : 'drop', x: spot[0], y: spot[1], ds };
    if (chest) { o.ent = { kind: 'obj', chest: true, t: 'x_chest', x: o.x, y: o.y, s: 0.9 }; R.chests.push(o.ent); G.Fantasy.refreshEnts(R); }
  }
  function openLoot(o) {
    delete lootAt[st.at]; if (o.ent) { R.chests = R.chests.filter(c => c !== o.ent); G.Fantasy.refreshEnts(R); }
    st.log.push({ t: `${o.kind === 'chest' ? '상자' : '바닥'}: ${o.ds.map(d => G.Gear.info(d).n).join(' · ')}.`, c: 'good' }); say(); showMarks();
    if (POL?.chest && o.kind === 'chest') POL.chest('wood'); // 원정 화면: 상자가 열리는 그림 (나무 · 은 · 금)
    if (POL?.gem && o.kind === 'chest') POL.gem(st, st.map.nodes[st.at].bonus ? 'boss' : 'treasure'); // 잠김 · 봉인을 연 방은 보석 둘 // 원정: 상자 · 보물 방의 보석
    if (POL) { const sold = POL.gear(G.S.w.fantasy, R.party.filter(p => p.merc && !p.dead).map(p => p.merc), o.ds, st.floor); refreshHP(); if (sold) { st.gold += sold; st.log.push({ t: `쓰지 않을 장비를 팔았다 · 금화 ${sold}.` }); say(); } return; }
    GEARUI.found(o.ds, o.kind === 'chest' ? '상자' : '떨어진 장비', null);
  }
  function arrived() {
    placeLoot(); if (POL?.arrive) POL.arrive(st);
    document.body.dataset.room = st.at; document.body.dataset.moves = (+(document.body.dataset.moves || 0) + 1);
    if (st.combat) { const c = st.combat; st.log.push({ t: `전투 ${c.rounds.length}라운드 — ${c.win ? '이겼다' : '졌다'}.` }); st.combat = null; }
    // 야영 · 상인은 구조물로: 다가가면 연다
    if (st.scene && (st.scene.kind === 'camp' || st.scene.kind === 'shop')) { deferred[st.at] = st.scene; st.scene = null; }
    { const n = st.map.nodes[st.at]; if (POL && n.bonus && n.ev === 'captive' && st.scene?.kind === 'event') { st.scene = null; rescue(); } } // 방 상태: 창살을 열었으면 갇힌 사람은 바로 합류
    say(); doorTiles = doorsOf(); PMAP.draw();
    if (POL && RUN.X?.keyed && st.scene?.kind === 'fight' && dep) return enterFight(st.map.nodes[st.at]);
    if (st.scene) return scene();
    if (st.done) return end();
    showMarks();
    if (deferred[st.at] && !st.here.struct) { st.here.struct = true; const [x, y] = centerOf(st.at); moveTo(x, y); return; } // 야영 · 상인: 다가가서 연다
    if (!busy() && !st.here.auto) autoNext(); // 이 방에 할 일이 없으면 기다리지 않고 이어 걷는다
  }
  // 구출 (드문 사건): 그 판에만 함께하는 사람 하나. 선술집의 자리 수와 별개다
  function rescue() {
    const f = G.S.w.fantasy, m = G.Party.rescued(f), L = lead();
    G.Party.join(f, R, m, st, { x: L.x - 0.7, y: L.y + 0.5 }); trail.length = 0; trail.push([L.x, L.y]);
    st.log.push({ t: `합류: ${m.name} (${G.Guild.def(m).n})`, c: 'good' }); document.body.dataset.rescued = m.name;
  }
  function scene() {
    const s = st.scene, box = document.createElement('div'); box.id = 'crawlscene';
    box.innerHTML = `<h3>${esc(s.title)}</h3><p>${esc(s.text || '')}</p>` + s.choices.map((c, i) => `<button data-i="${i}"${c.off && c.off() ? ' disabled' : ''}>${esc(c.n)}${c.p != null && c.p < 1 ? ` <i>${Math.round(c.p * 100)}%</i>` : ''}${c.who ? ` <small>${esc(c.who)}</small>` : ''}${c.sub ? ` <small>${esc(c.sub)}</small>` : ''}</button>`).join('');
    GEARUI.shopHook(box, s, st, R.party); // 상인 · 야영지: 「장비」 줄 (js/app/gear_ui.js)
    box.onclick = ev => {
      const b = ev.target.closest('button'); if (!b || b.disabled) return; box.remove();
      const kind = s.kind, at = st.at, ch = s.choices[+b.dataset.i];
      if (kind === 'fight' && (ch.n === '싸운다' || ch.n === '기습한다')) { st.scene = null; return startFight(st.map.nodes[at], { ambush: ch.n === '기습한다' }); }
      askWho(ch, () => {
      st.lastCheck = null; const g0 = st.gold; RUN.choose(st, +b.dataset.i);
      const go = () => {
        if (POL && (kind === 'event' || kind === 'camp')) POL.note?.(s, ch, st.lastCheck, st.gold - g0); // 원정: 사건 결과를 한 줄로 (창은 숨겼다)
        if (st.pend) { const pd = st.pend, n = st.map.nodes[at]; st.pend = null; st.scene = null; { const cap = RUN.zone(st.floor).seats[st.floor - RUN.zone(st.floor).floors[0]] + 1, c = Math.min(pd.g.count, cap); n.g = { ...pd.g, count: c, label: `${pd.g.name} ${c}`, units: pd.g.units || [[pd.g.name, c]] }; } if (POL && RUN.X?.keyed && dep) { foes(n, dep.Z.door); return enterFight(n); } /* 원정: 이 싸움도 배치부터 */ return startFight(n, pd.mod); } // 사건이 틀어졌다 · 들켰다: 그 방에서 싸운다
        if (st.flags.ally) { st.flags.ally = false; rescue(); }
        if (kind === 'rest' && !st.scene) return descend(); // 야영지를 떠난다
        if ((kind === 'camp' || kind === 'rest') && ch.n === '긴 휴식') { G.Dice.rested(G.Party.members(G.S.w.fantasy)); if (POL) G.Res.longRest(G.Party.members(G.S.w.fantasy)); } // 긴 휴식: 인간은 영웅적 영감 (SRD) · 원정은 엔진 쪽 주문 슬롯 · 기술 횟수도 되찾는다
        if (kind === 'shop' && !st.scene) { deferred[at] = s; nearKey = 's' + at; } // 상인은 다시 와도 연다 (곁에 선 채로 바로 다시 열리지는 않게 — 떠났다가 돌아오면 연다)
        arrived();
      };
      // 판정을 굴렸으면 굴림 장면을 먼저 (d20 → 보정 → 성공 / 실패 → 결과 글). 그 뒤에 이어 간다
      const c = st.lastCheck; if (c && !autoN && !POL) CHECKUI.show({ ...c, text: st.log[c.at]?.t || '' }, go); else go();
      }, scene);
    };
    $('stage').append(box);
    if (POL && s.kind === 'event' && POL.event) { // 원정: 사건은 최초 1회 — 해결된 것은 그냥 지나가고, 계획에서 고른 선택지는 그대로, 아니면 선택 창(답이 없으면 자리를 피함)
      box.style.display = 'none'; const pick = i => { if (!box.isConnected) return; if (i == null) { box.remove(); st.scene = null; return arrived(); } box.querySelector(`button[data-i="${i}"]`)?.click(); };
      const dec = POL.event(st, s); if (dec === 'done') { st.log.push({ t: `${s.title} · 해결됨`, k: 'dv' }); return pick(null); } if (typeof dec === 'number') return setTimeout(() => pick(dec), POL.wait());
      return POL.eventWin(st, s, pick);
    }
    if (POL) autoClick(box, POL.scene(st, s));
  }
  // 판 끝: 기록 → 소문 (풀 넓히기) → 선술집으로
  function end() {
    clearMarks(); closeSign(); if (REWARDUI.active) return;
    if (POL) { document.body.dataset.done = st.done; return POL.end(st); } // 원정: 소문 · 선술집 · 기록 화면 없이 원정 쪽으로
    const before = renownLoad(), sum = { win: st.done === 'win', rooms: st.map.nodes.filter(n => n.visited).length, fights: tally.fights, elites: tally.elites, boss: tally.boss, lv: Math.max(...R.party.map(p => p.merc?.lv || 1)), gold: st.gold, floor: st.floor, bossFloor: tally.bossFloor, names: R.party.map(p => p.merc?.name).filter(Boolean) };
    sum.gain = G.Reward.renown(sum); sum.total = before + sum.gain; renownSave(sum.total);
    { const m = TAVERNUI.load(), r = G.Tavern.finish(m, sum); sum.seat = r.seat; sum.lured = r.cls.map(c => (G.Guild.def({ cls: c }) || {}).n || c); TAVERNUI.save(m); } // 선술집: 닿은 층 · 잡은 우두머리 층 · 벽의 명패
    sum.fresh = G.Reward.UNLOCKS.filter(u => sum.total >= u.at && before < u.at).map(u => u.n);
    document.body.dataset.done = st.done;
    REWARDUI.record(sum, () => { location.href = location.pathname + KEEPQ; });
  }

  // ── 전투로 넘기기: 탐사 규칙(RUN)의 파티 체력과 쿼터뷰 인물을 차례로 맞춘다 (파이터 ↔ 파이터, 위저드 ↔ 위저드, 클레릭 ↔ 클레릭) ──
  const pair = () => R.party.map((p, i) => [p, st.party[i]]).filter(([p, m]) => p && m);
  // 치유 물약은 전투 동안 엔진 가방으로 (엔진 AI가 마신다) — 전투가 끝나면 남은 만큼 돌아온다
  const POT = 'Potion of Healing', bag = () => G.Items.bag(G.S.w.fantasy);
  function syncToG() { for (const [p, m] of pair()) { if (m.dead) { p.hp = 0; p.dead = true; } else p.hp = Math.max(1, Math.round(p.max * m.hp / m.max)); } bag()[POT] = st.items.potion || 0; lvSnap = R.party.map(p => ({ p, lv: p.merc?.lv })); }
  function syncToRUN() { for (const [p, m] of pair()) { const hp = Math.max(0, p.hp); m.hp = Math.round(m.max * hp / p.max); if (p.dead || hp <= 0) { m.hp = 0; m.dead = true; } } st.items.potion = bag()[POT] || 0; }
  function startFight(n, mod) {
    clearMarks(); closeSign(); syncToG();
    G.Encounter.spawnRoom(R, st.map._lay.room[n.id].cells.map(FL.tile), wave0(n), lead(), { boss: n.type === 'boss' && !R.wave?.list.length, spots: st.map._lay.room[n.id].spawns }).forEach(wvMark); // spots: 손으로 짠 방의 몬스터 자리
    FIGHT.start(R, { n, mod, log: t => { st.log.push({ t }); say(); }, purse, done: fightDone, quiet: !!POL, calm: !!POL });
    st.log.push({ t: `${n.g.label} — 전투가 시작된다.` }); say();
  }
  // ── 문 열기 (설계 5-11): 아직 안 가 본, 적이 있는 방으로 가는 열린 길 · 잠긴 문 · 못 찾은 함정 길 (어두운 길은 안내 표지 그대로) — 문 앞에 서면 저절로 연다 ──
  const prepable = ex => { const n = st.map.nodes[ex.to], k = ex.e.kind; return n.hostile && !n.visited && (k === 'open' || k === 'locked' || k === 'hidden' || (k === 'trap' && !ex.e.seen.trap)); };
  const cellTiles = ([x, y]) => { const K = FL.K, cx = Math.floor(x / K), cy = Math.floor(y / K), out = []; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) out.push((cy * K + j) * iso.w + cx * K + i); return out; };
  const noiseGrid = () => ({ w: iso.w, h: iso.h, pass: k => iso.c[k] !== '#' });
  // 통로를 지나 방 문 앞까지 걸어간다 — 방 안은 시야 밖이라 안 보이고, 적은 잠들었거나 모른다 (소리는 문 칸에서 줄어든다: doorTiles)
  function prepDoor(ex) {
    closeSign(); clearMarks(); nearKey = null;
    const n = st.map.nodes[ex.to], door = ex.path[ex.path.length - 1], lane = ex.path.slice(0, -1), dts = cellTiles(door);
    openCor(ex.e.id); refreshSeen(); // 문은 벽으로 굽지 않는다 — 다시 굽기는 화면이 깜빡이고 인물 · 카메라가 튄다(main.js). 방 안은 시야가 가린다
    syncToG();
    const mons = G.Encounter.spawnRoom(R, st.map._lay.room[n.id].cells.map(FL.tile), wave0(n), { x: door[0], y: door[1] }, { boss: n.type === 'boss' && !R.wave?.list.length, hidden: true, spots: st.map._lay.room[n.id].spawns });
    mons.forEach(wvMark);
    if (n.alert) for (const m of mons) m.aware = 'alert'; // 이미 우리를 기다린다
    // 다른 방의 적도 소리를 듣는다 (쫓아오면 전투 중에 증원)
    const others = st.map.nodes.filter(o => o.hostile && !o.visited && o.id !== n.id).map(o => { const [x, y] = centerOf(o.id); return { x, y, aware: o.alert ? 'alert' : 'idle', node: o }; });
    const stop = lane.length ? lane[lane.length - 1] : [lead().x, lead().y];
    cutscene = true;
    go(lane.length ? lane : [stop], () => {
      cutscene = false;
      PREPUI.open(R, { door: { x: door[0], y: door[1] }, doorTiles: dts, out: { x: stop[0] - door[0], y: stop[1] - door[1] }, locked: ex.e.kind === 'locked' && !ex.e.opened, noDoor: ex.e.kind !== 'locked', mons, others,
        items: { tools: st.party.some(m => m.cls === 'rogue' && !m.dead) || st.items.tools ? 1 : 0 },
        reveal: () => { openRoom(ex.to); refreshSeen(); },
        ask: (o, cb) => pickWho({ title: o.n, dc: o.dc, cands: o.cands.map(c => ({ name: c.w.merc?.name || '동료', bonus: c.bonus, p: c.w })) }, i => cb(o.cands[i].w)),
        onOpen: S => doorFight(ex, n, S, others) });
    });
  }
  // 문이 열렸다 (기존 게임): 탐사 규칙(RUN)으로 방에 들어서고(기록 · 정보 — 못 찾은 함정은 여기서 터진다) 그 자리에서 싸운다
  function doorFight(ex, n, S, others) {
    ex.e.opened = true;
    RUN.moveActs(st, ex.ed)[0].run(); st.scene = null; if (!S.surprise) n.alert = true;
    say(); doorTiles = doorsOf(); PMAP.draw(); document.body.dataset.room = st.at; document.body.dataset.moves = (+(document.body.dataset.moves || 0) + 1);
    if (st.done) return end();
    syncToG(); G.Encounter.applyPrep(R, S);
    const waiting = others.filter(o => o.aware === 'hunt');
    FIGHT.start(R, { n, mod: {}, log: t => { st.log.push({ t }); say(); }, purse, done: fightDone, onRound: r => fightRound(r, waiting, others), quiet: false, calm: false });
    st.log.push({ t: `${n.g.label} — 전투가 시작된다.` }); say();
  }
  // 원정의 적 (2026-11-27 방 안에서 싸운다): 들어서는 동안 방 안쪽(문에서 먼 칸부터)에 첫 무리 — 다음 무리는 G.Turn.refill
  function foes(n, door) {
    syncToG();
    G.Encounter.spawnRoom(R, st.map._lay.room[n.id].cells.map(FL.tile), wave0(n), { x: door[0], y: door[1] }, { boss: n.type === 'boss' && !R.wave?.list.length, spots: st.map._lay.room[n.id].spawns }).forEach(wvMark);
    if (R.wave) R.wave.door = door;
  }
  // 원정: 진형대로 선 파티 앞에 적이 보인다 → 배치(몇 초, 끌어 옮기기 — dive_ui.js POL.deploy) → 전투. 선공은 여기 한 곳에서 (2026-11-24 · 11-27):
  //   어둠(빛 없이 들어선 길 · 방) = 적 선공 · 배치 없음 / 잠든 무리 = 우리 선공 · 잠든 적은 첫 차례를 넘기고 맞으면 깬다 / 모르고 들어섬(탐사 규칙의 기습 시도 n.surprisedNow)은 영웅의 매복 살피기(G.Mission.roll 지각)로 — 성공 우리 선공 · 실패 적 선공(배치 없음).
  //   로그 줄은 차례 엔진이 정한 최종 선공을 보고 화면이 한 줄 남긴다 (DIVEUI — R.dvWhy)
  function enterFight(n) {
    st.scene = null; clearMarks(); closeSign(); syncToG();
    for (const r0 of R.map.rooms || []) r0.ambush = false; R.dvWhy = null; R.dvDraw = false; R.prepSurprise = false; R.nextFirst = null;
    const mons = R.mons.filter(m => m.hp > 0); form = { to: dep.slots, t: 0, then: null }; // 배치 동안: 끌어 옮긴 자리로 걷는다
    if (n.darkIn || st.roomDark === n.id) { R.nextFirst = 'foes'; R.dvWhy = 'dark'; }
    else if (n.sleepy && !n.alert) { G.Encounter.applyPrep(R, { asleep: mons, surprise: true }); R.nextFirst = 'party'; R.dvWhy = 'sleep'; }
    else if (n.surprisedNow) { const look = G.Mission.roll(G.S.w.fantasy, R, 'perception'); R.nextFirst = look && look.ok ? 'party' : 'foes'; R.dvWhy = look && look.ok ? 'look' : 'ambush'; R.roll = null; }
    R.dvDark = st.roomDark === st.at; if (R.dvDark) st.log.push({ t: '어둠 속 전투', k: 'dv' }); // 어두운 방을 빛 없이: 엔진 어둠 (G.Dive가 빛을 끈다)
    const d = dep; // 소음 증원은 원정에서 뺐다 (2026-11-27 사용자: 「소음은 빼는걸로 · 해당 방 전투에서 선공 뺏기는 정도로」 — 부수면 안쪽이 알아채는 것만 남는다). 옛 게임(doorFight)은 그대로
    const go = () => { if (FIGHT.on || dep !== d) return; form = null; dep = null; for (const [p, [x, y]] of d.slots) if (!p.dead) { p.x = x; p.y = y; } G.Tactics.snap(R);
      FIGHT.start(R, { n, mod: {}, log: t => { st.log.push({ t }); say(); }, purse, done: fightDone, quiet: true, calm: true });
      st.log.push({ t: `${n.g.label} — 전투가 시작된다.` }); say(); };
    if (R.nextFirst !== 'foes' && POL.deploy?.(d.Z, d.slots, go)) return; // 적 선공이면 배치 없이
    go();
  }
  // 전투 라운드마다: 싸우는 소리(8)가 층에 퍼지고, 쫓아오는 다른 방 적은 걸어서 닿으면(6타일/라운드) 이 방으로 들어온다
  function fightRound(round, waiting, others) {
    const live = R.party.filter(p => !p.dead).concat(R.mons.filter(m => m.hp > 0)), c = { x: live.reduce((a, e) => a + e.x, 0) / live.length, y: live.reduce((a, e) => a + e.y, 0) / live.length };
    if (round > 1) { const ev = G.Noise.emit(noiseGrid(), c, G.Noise.LV.round, others.filter(o => !o.joined)); G.Feed.push(ev.some(e => e.k === 'aware') ? ev : []); /* 파문은 다른 방의 적이 들었을 때만 — 라운드마다 퍼지면 화면이 어지럽다 */ for (const o of others) if (o.aware === 'hunt' && !waiting.includes(o)) waiting.push(o); }
    const D = waiting.some(o => o.eta == null) ? G.Noise.field(noiseGrid(), c.x, c.y, 400) : null;
    for (const o of waiting) {
      if (o.joined) continue;
      if (o.eta == null) { const d = D[FL.index(iso.w, o.x, o.y)]; o.eta = round + Math.ceil((Number.isFinite(d) ? d : 30) / 6); }
      if (round < o.eta) continue;
      o.joined = true; o.node.hostile = false; o.node.alert = true;
      G.Encounter.spawnRoom(R, st.map._lay.room[st.at].cells.map(FL.tile), units(o.node.g), lead(), {});
      st.log.push({ t: `${o.node.g.label} — 싸우는 소리를 듣고 달려왔다!` }); say();
    }
  }
  // 적 무리: 구역 규칙표가 그 층의 기준 인원으로 정한 그대로 (파티 수로 깎거나 불리지 않는다)
  const units = g => g.units || [[g.name, g.count]];
  // 원정: 적이 차례로 몰려온다 (POL.waves — G.Dive). R.wave = { list: 남은 무리들, i: 지금 몇째, n: 모두, k: 값 배율, node }
  const wvMark = m => { if (R.wave) m.wvK = R.wave.k; };
  function wave0(n) { R.wave = null; if (!POL?.waves) return units(n.g); const w = POL.waves(n.g, n.type === 'boss' ? 'boss' : n.type === 'elite' ? 'elite' : 'fight', R.party.filter(p => p.merc && !p.dead).length, st.floor); R.wave = { list: w.list.slice(1), i: 1, n: w.list.length, k: w.k, node: n, all: w.list }; return w.list[0]; }
  // 다음 무리가 들어오는 자리 (2026-11-28 사용자: 「뒷줄 쪽에서 갑자기 소환되는게 불합리」): 들어온 문이 아닌 다른 문 중 영웅에게서 먼 문 · 없으면 들어온 문에서 가장 먼 안쪽.
  //   영웅과 WV_GAP타일 안에는 안 나온다 · 남은 적이 하나가 되면 라운드마다 그 자리에 표시 (G.Turn.onRound)
  const WV_GAP = 4, hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function wvAt(w) {
    if (w.A) return w.A; const id = w.node.id, cells = st.map._lay.room[id].cells.map(FL.tile), live = R.party.filter(p => !p.dead).map(p => [p.x, p.y]), d0 = w.door;
    const far = c => (live.length ? Math.min(...live.map(e => hyp(e, c))) : 99);
    const ds = FL.exits(st.map, id).map(e => e.door).filter(p => !d0 || hyp(p, d0) > 3);
    return (w.A = ds.length ? ds.sort((a, b) => far(b) - far(a))[0] : d0 ? cells.slice().sort((a, b) => hyp(b, d0) - hyp(a, d0))[0] : cells[0]);
  }
  function wvCells(w) {
    const A = wvAt(w), all = st.map._lay.room[w.node.id].cells.map(FL.tile), live = R.party.filter(p => !p.dead), busy = R.party.concat(R.mons.filter(m => m.hp > 0));
    const free = all.filter(([x, y]) => !busy.some(e => Math.abs(e.x - x) < 1 && Math.abs(e.y - y) < 1)), ok = free.filter(c => !live.some(e => hyp([e.x, e.y], c) < WV_GAP));
    return (ok.length ? ok : free.length ? free : all).sort((a, b) => hyp(a, A) - hyp(b, A)).slice(0, 12);
  }
  G.Turn.onRound = (f, rt) => { const w = R?.wave; if (!FIGHT.on || rt !== R || !w || !w.list.length || R.mons.filter(m => m.hp > 0).length > 1) return;
    const A = wvAt(w); G.fx(R, { k: 'ring', x: A[0], y: A[1], r: 1.6, col: '#ff6a4a', t: 2.4 }); G.fx(R, { k: 'text', x: A[0], y: A[1] - 1.1, s: '!', col: '#ff6a4a', t: 1.6 }); };
  G.Turn.refill = (f, rt) => {
    const w = R?.wave; if (!FIGHT.on || rt !== R || !w || !w.list.length || !R.party.some(p => !p.dead && p.hp > 0)) return false;
    const us = w.list.shift(), boss = w.node.type === 'boss' && !w.list.length; w.i++;
    const cells = wvCells(w), A = wvAt(w); w.A = null; // 무리마다 자리를 새로 (그때 영웅 자리에서)
    const ms = G.Encounter.spawnRoom(R, cells, us, { x: A[0], y: A[1] }, { boss });
    for (const m of ms) { wvMark(m); G.fx(R, { k: 'text', x: m.x, y: m.y - 1.1, s: '!', col: '#ffd45a', t: 0.8 }); } G.Story.heat(f, ms); G.Lore.meet(f, R, ms);
    return ms.length > 0;
  };
  // 전투가 끝났다: 졌으면 판 끝, 이겼으면 금화 · 경험치 · 전리품 → 레벨업 고르기 → 정예 · 보스 3택1 (설계 5-12)
  function fightDone(win, F) {
    R.dvDark = false;
    const n = F.n; syncToRUN(); n.hostile = false;
    if (!win || !st.party.some(m => !m.dead)) { st.done = 'lose'; st.log.push({ t: '전멸.' }); say(); return end(); }
    if (F.timeout) { // 시간 초과(10분 — fight.js): 이긴 것이 아니다. 남은 적은 물러가고, 금화 · 전리품 · 우두머리 처치 없이 방을 지나간다 (판은 이어진다)
      for (const m of R.mons.filter(o => o.hp > 0)) G.Fantasy.removeMon(R, m); if (R.wave) R.wave.list.length = 0; G.Fantasy.refreshEnts(R); R.dvDraw = true;
      st.log.push({ t: '전투가 끝나지 않았다 — 적이 물러갔다. 얻은 것은 없다.', k: 'dv' }); say();
      refreshHP(); const L = lead(); trail.length = 0; trail.push([L.x, L.y]); refreshSeen(); doorTiles = doorsOf(); PMAP.draw(); showMarks(); return;
    }
    const type = n.type === 'boss' ? 'boss' : n.type === 'elite' ? 'elite' : 'fight', f = G.S.w.fantasy;
    const gold = type === 'boss' ? 60 + RUN.d(st.rng, 20) : type === 'elite' ? 35 + RUN.d(st.rng, 15) : 6 + n.g.count * 2 + (n.g.tier === 'heavy' ? 15 : 0); st.gold += gold;
    const loot = G.Reward.loot(type, n.g.count || 1); for (const l of loot) st.items[l.k] = (st.items[l.k] || 0) + l.n;
    tally.fights++; if (type === 'elite') tally.elites++; if (type === 'boss') { tally.boss = true; if (st.floor % 2 === 0) tally.bossFloor = st.floor; }
    const xp = R.party.filter(p => p.merc).map(p => ({ p, lv0: lvSnap?.find(s => s.p === p)?.lv ?? p.merc.lv, lv: p.merc.lv, xp: p.merc.xp, need: G.Guild.needOf(p.merc) }));
    st.log.push({ t: `전투에서 이겼다 (${F.round}라운드). 금화 ${gold}${loot.length ? ' · ' + loot.map(l => `${l.name} ${l.n}`).join(' · ') : ''}.` }); say();
    const next = () => {
      refreshHP();
      if (type === 'boss') {
        if (POL) { st.done = 'win'; PMAP.draw(); return setTimeout(end, POL.wait()); } // 원정 (2026-11-27 한 판 = 한 층): 우두머리를 잡으면 그 판은 승리로 끝나 길드로 (승리 띠가 지나간 뒤)
        if (RUN.ZONES.some(z => st.floor + 1 >= z.floors[0] && st.floor + 1 <= z.floors[1])) { st.log.push({ t: `${n.g.name}가 쓰러졌다. 아래로 내려가는 계단이 있다.` }); if (st.floor % 2) return descend(); RUN.campsite(st, RUN.zone(st.floor).n); say(); PMAP.draw(); return scene(); } // 구역의 끝이면 야영지에서 쉬고 내려간다
        st.done = 'win'; st.log.push({ t: `${n.g.name}가 쓰러졌다. 여기가 마지막 층이다.` }); say(); PMAP.draw(); return end();
      }
      const L = lead(); trail.length = 0; trail.push([L.x, L.y]);
      refreshSeen(); doorTiles = doorsOf(); PMAP.draw(); showMarks();
    };
    if (POL?.chest && (type === 'elite' || type === 'boss')) POL.chest(type === 'boss' ? 'gold' : 'silver');
    if (POL?.gem && (type === 'elite' || type === 'boss')) POL.gem(st, type, gold); // 원정: 보석 (보물로만)
    if (POL) { const sold = POL.gear(f, R.party.filter(p => p.merc && !p.dead).map(p => p.merc), G.Gear.drops(st.floor, type, Math.random, f, R.party), st.floor); if (sold) { st.gold += sold; st.log.push({ t: `쓰지 않을 장비를 팔았다 · 금화 ${sold}.` }); say(); } return next(); } // 원정: 결과 창 · 3택1 없이 (장비는 정책이 끼우거나 판다)
    REWARDUI.show({ title: `${n.g.label} — 이겼다 (${F.round}라운드)`, gold, xp, loot, gear: G.Gear.drops(st.floor, type, Math.random, f, R.party).map(d => G.Gear.take(f, d, st.floor)), big: type === 'fight' ? null : G.Reward.bigOffer(f, R.party, type), type, f }, next);
  }
  // 다음 층으로: 파티 · 금화 · 물자 · 기록은 그대로 들고, 층(지도 · 적 · 길)만 새로 세운다
  function descend() {
    const o = st; st = RUN.newRun(o.seed + (o.floor + 1) * 977, o.party.map(m => m.cls), o.floor + 1); // 기존 게임만 (원정은 한 판 = 한 층 — 내려가지 않는다)
    st.party = o.party; st.gold = o.gold; st.items = o.items; st.log = o.log.concat(st.log); st.real = true;
    for (const k in deferred) delete deferred[k]; for (const k in lootAt) delete lootAt[k]; clearMarks(); closeSign(); walk = null; nearKey = null;
    R.mons = []; R.chests = []; R.fields = []; layFloor(); G.Fantasy.refreshEnts(R); G.Dice.newBoard(); // 새 층: 운명판을 새로 굴린다 (왼쪽 칸에서 굴러 멈춘다)
    PMAP.attach(st); say(); showMarks(); document.body.dataset.room = st.at; document.body.dataset.depth = st.floor;
  }
  // 층을 쿼터뷰 지도로 깔고 파티를 입구에 세운다 (판 시작 · 내려갈 때)
  function layFloor() {
    const fl = FL.fromRun(st.map, RUN.TYPE); iso = fl.iso; roomAt = fl.roomAt; open = new Uint8Array(iso.w * iso.h);
    if (!R) return;
    R.map = iso; R.seen = new Uint8Array(iso.w * iso.h);
    const [x, y] = centerOf(st.at); R.party.forEach((p, i) => { p.x = x - 0.6 * i; p.y = y + 0.3 * i; p._dx = p._rx = p.x; p._dy = p._ry = p.y; });
    trail.length = 0; openRoom(st.at); refreshSeen(); doorTiles = doorsOf();
  }
  // 레벨업 · 건강 +1 뒤: 최대 체력을 다시 (지금 체력 비율은 그대로)
  function refreshHP() { const f = G.S.w.fantasy; for (const a of R.party) if (a.merc && !a.dead) { const k = a.max ? a.hp / a.max : 1; a.max = a.kind === 'hero' ? G.Fantasy.heroHP(f) : G.Fantasy.allyHP(f, a); a.hp = Math.max(1, Math.round(a.max * k)); } }

  return {
    // 층을 만들고 쿼터뷰 지도를 돌려준다
    renown: () => renownLoad(),
    start(seed, picks = ['dragoon'], floor = 0) { // floor: 그 층에서 시작 (원정 모드의 출발 층 — 없으면 ?floor= 또는 1층)
      G.Reward.stockShop(RUN.ITEMS); // 상인이 기름 · 마름쇠 · 도둑 도구도 판다
      st = RUN.newRun(seed, picks.map(p => G.Party.RUN_CLS[typeof p === 'string' ? p : p.cls] || 'fighter'), floor || +q.get('floor') || 1); st.real = true; layFloor(); // real: 싸움은 실제 전투로 (rules.js fight) · 시험용 ?floor=N: 그 층에서 시작 // 선술집에서 고른 파티 (탐사 규칙의 직업으로)
      // 시작 물자 (소문으로 열린 만큼 더)
      unl = G.Reward.unlocked(renownLoad());
      return iso;
    },
    // 세계가 서면: 파티를 입구에, 입구 방을 연다, 누르기 · 표지
    attach(r) {
      R = r; R.seen = new Uint8Array(iso.w * iso.h); FXUI.attach(R);
      { const ms = G.Party.members(G.S.w.fantasy); ms.forEach(m => { m.insp = false; }); G.Dice.rested(ms); } // 새 판: 영웅적 영감은 인간만 하나 (SRD 인간 — 수완)
      st.party.forEach((m, i) => { const a = r.party[i]?.merc; if (a) { m.n = a.name; m.uid = a.uid; } }); // 탐사 기록에도 그 사람들의 이름
      bindDice(); G.Dice.newBoard(); // 이 층의 운명판
      { const [x, y] = centerOf(st.at); r.party.forEach((p, i) => { p.x = x - 0.6 * i; p.y = y + 0.3 * i; p._dx = p._rx = p.x; p._dy = p._ry = p.y; }); }
      openRoom(st.at); refreshSeen(); doorTiles = doorsOf();
      canvas.addEventListener('pointerup', onTap); canvas.addEventListener('pointermove', ev => FIGHT.hover(ev)); // 직접 조종: 적 위 미리보기
      PMAP.attach(st); say(); showMarks(); document.body.dataset.room = st.at; // 들어설 때 특수 주사위를 고르지 않는다 (2026-11-19 뺐다 — 주사위는 사람마다 가진 것이다. 시험용 ?dice=gamble,doom은 남긴다)
      if (q.get('dice')) FIGHT.dicePick();
      autoN = +q.get('auto') || 0;
      if (q.get('loot')) { const n = st.map.nodes[st.at], f0 = G.S.w.fantasy, [cx, cy] = centerOf(st.at), chest = q.get('loot') === 'chest', o = lootAt[st.at] = { kind: chest ? 'chest' : 'drop', x: Math.round(cx + 2), y: Math.round(cy), ds: [G.Gear.roll(+q.get('floor') || 1, 'elite', Math.random, f0, R.party)].filter(Boolean) }; n.lootDone = true; if (chest) { o.ent = { kind: 'obj', chest: true, t: 'x_chest', x: o.x, y: o.y, s: 0.9 }; R.chests.push(o.ent); G.Fantasy.refreshEnts(R); } showMarks(); } // 시험용 ?loot=chest|drop: 입구 방에 상자 · 떨어진 장비
      if (q.get('gear')) GEARUI.found(Array.from({ length: +q.get('gear') || 1 }, (_, i) => G.Gear.roll(+q.get('floor') || 1, i ? 'elite' : 'boss', Math.random, G.S.w.fantasy, R.party)).filter(Boolean), '시험 장비', null); // 시험용 ?gear=N: 입구에서 장비 N개
      // 시험용 ?ev=사건 이름 · ?ev=campsite: 입구에서 그 사건(야영지)을 바로 연다
      if (q.get('ev') === 'campsite') { RUN.campsite(st, RUN.zone(st.floor).n); scene(); } // 구역 끝 야영지
      else if (q.get('ev')) { const ev = RUN.EVENTS.find(x => x.id === q.get('ev')); if (ev) { st.scene = { kind: 'event', title: ev.t, text: ev.d, choices: RUN.eventScene(st, st.map.nodes[st.at], ev.id) }; scene(); } }
      // 시험용 ?tap=x,y: 그 타일을 화면 좌표로 바꿔 누른 것처럼 (화면 ↔ 타일 변환 확인)
      if (q.get('tap')) setTimeout(() => { const [tx, ty] = q.get('tap').split(',').map(Number), a = project(wx(tx), wy(ty), 0), rc = canvas.getBoundingClientRect(); const cx = rc.left + a.sx / canvas.width * rc.width, cy = rc.top + a.sy / canvas.height * rc.height, back = tileAtScreen(cx, cy); document.body.dataset.tap = back.map(v => v.toFixed(2)).join(','); }, 1500);
    },
    frame(dt) { frame(dt); autoStep(dt); for (const m of marks) UI.place(m.el, m.x, m.y, 2.2); FIGHT.hud(); if (!POL) { SIDE.frame(); HUD.frame(); } FXUI.frame(dt); }, // 원정 모드는 운명판 칸 · 위 바 대신 원정의 바 (dive_ui.js)
    // 화면 틀(hud.js)이 읽는 것: 층 · 지금 상태 · 금화 · 물자 · 파티(탐사 중 체력은 탐사 규칙 쪽 비율, 싸우는 동안은 엔진 쪽)
    view() {
      if (!R) return null;
      const T = R.turn, fighting = FIGHT.on;
      const party = R.party.map((a, i) => { const rm = st?.party[i], hp = fighting || !rm ? Math.min(a.max, a.hp + (a._hpLag || 0)) /* 아직 닿지 않은 타격은 닿을 때 (boot.js SEQ) */ : Math.round(a.max * rm.hp / Math.max(1, rm.max)); return { a, m: a.merc, hp: Math.round(hp), max: a.max, dead: !!(a.dead || rm?.dead), cur: fighting && T?.cur === a }; });
      return { title: (iso || R.map)?.title || '', sub: fighting ? `${T?.round || 1}라운드` : PREPUI.active ? (PREPUI.noDoor ? '다가간다' : '문을 연다') : st?.done ? '끝' : '탐사', fighting, gold: st ? st.gold : null, items: st ? st.items : null, party };
    },
    // 방 검수 (?scene=rooms&i=N&e=K): 손으로 짠 방(js/explore/rooms.js) 하나를 복셀로 — 적 구성 K번을 몬스터 자리에 세워 본다. 걷기 · 전투 없음
    roomStart(i) {
      const L = RUN.ROOMS, n = ((i % L.length) + L.length) % L.length, t = L[n], room = RUN.gen.fromTemplate(t, 3, 3), Z = RUN.ZONES.find(z => z.id === t.zone) || RUN.ZONES[0];
      if (t.tags.includes('start') || t.tags.includes('boss')) room.decor.push({ k: 'stairs', x: room.x + 1, y: room.y + 1 }); // 생성기가 입구 · 우두머리 방에 놓는 계단
      const m = { nodes: [{ id: 0, type: t.tags[0], row: 0, info: 3, visited: true, notes: [] }], edges: [], rows: [[0]], seed: 1, floor: Z.floors[0], zone: t.zone, _lay: { COLS: room.w + 6, ROWS: room.h + 6, room: { 0: room }, cor: {}, frame: '검수' } };
      st = { map: m, party: [], items: {}, gold: 0, log: [], at: 0, here: { auto: true }, path: [0], floor: Z.floors[0], done: null };
      const fl = FL.fromRun(m, RUN.TYPE); iso = fl.iso; roomAt = fl.roomAt; open = new Uint8Array(iso.w * iso.h); iso.title = `방 검수 ${n + 1}/${L.length} · ${t.n}`;
      roomLab = { n, t, room };
      return iso;
    },
    roomsTest(r) {
      R = r; R.seen = new Uint8Array(iso.w * iso.h).fill(1); R.seenVer = 1; FXUI.attach(R); PMAP.hide();
      const { n, t, room } = roomLab, K = FL.K, e = +q.get('e') || 0, enc = t.enc.length ? t.enc[e % t.enc.length] : null;
      // 파티: 방 가운데에 가장 가까운 빈 바닥 (등불이 방을 넓게 비추게)
      const free = (x, y) => '.>,'.includes(iso.c[y * iso.w + x]) && !room.spawns.some(s => s.tx === x && s.ty === y), cx = Math.round((room.x + room.w / 2) * K), cy = Math.round((room.y + room.h / 2) * K);
      let best = [cx, cy], bd = 1e9; for (let y = room.y * K; y < (room.y + room.h) * K; y++) for (let x = room.x * K; x < (room.x + room.w) * K; x++) if (free(x, y)) { const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < bd) { bd = d; best = [x, y]; } }
      r.party.forEach((p, k) => { p.x = best[0] + k * 1.2; p.y = best[1] + 1; p._dx = p._rx = p.x; p._dy = p._ry = p.y; });
      // 적: 첫 종류(앞장서는 놈)는 우두머리(3) · 앞줄(1) 자리부터, 나머지는 뒷줄(2) · 앞줄 자리부터
      if (enc) {
        const pool = k => room.spawns.filter(s => s.k === k), used = new Set(), take = ks => { for (const k of ks) for (const s of pool(k)) { const key = s.tx + ',' + s.ty; if (!used.has(key)) { used.add(key); return s; } } return null; };
        enc.u.forEach(([name, cnt], ui) => { for (let c = 0; c < cnt; c++) { const s = take(ui === 0 ? [3, 1, 2] : [2, 1, 3]); if (!s) return; const nm = G.Encounter.monName(name); G.Fantasy.spawnMon(R, 1, { n: nm, ...G.D.F.mon[nm] }, s.tx, s.ty, false, { aggro: false, spotted: true, major: true }); } });
        G.Fantasy.refreshEnts(R);
      }
      const box = document.createElement('div'); box.id = 'roomlab';
      box.style.cssText = 'position:absolute;top:64px;left:10px;z-index:21;max-width:min(320px,80vw);padding:8px 10px;border-radius:6px;border:1px solid #6d5a3c;background:rgba(20,16,12,.92);color:#e8dcc4;font:12px/1.5 sans-serif';
      const go = (di, de) => `?scene=rooms&i=${n + di}&e=${de == null ? 0 : de}`;
      box.innerHTML = `<b style="font-size:14px">${esc(t.n)}</b> <small>${esc(t.id)} · ${t.tags.join(' · ')} · ${room.w}×${room.h}칸</small><br>` +
        (enc ? `적 구성 ${e % t.enc.length + 1}/${t.enc.length}: ${esc(enc.n)} — ${enc.u.map(([a, c]) => `${esc(a)} ${c}`).join(' · ')}<br>` : '') + `<small>${esc(t.note || '')}</small><br>` +
        `<a href="${go(-1)}" style="color:#f0c070">◀ 이전</a> · <a href="${go(1)}" style="color:#f0c070">다음 ▶</a>` + (t.enc.length > 1 ? ` · <a href="${go(0, e + 1)}" style="color:#f0c070">적 구성 바꾸기</a>` : '');
      $('stage').append(box);
      document.body.dataset.room = 'lab:' + t.id;
    },
    // 시험 전투 (?fight=test): 복도로 들어와 방에서 적과 맞닥뜨려 싸운다 (탐사 규칙 없이)
    fightTest(r) {
      PMAP.hide(); R = r; FXUI.attach(R);
      const room = r.map.rooms.find(x => x.id === 'A') || r.map.rooms[0], n = { id: -1, type: 'fight', g: { label: '시험 전투', name: '적', count: r.mons.length, units: [] } };
      // 걸어 들어올 자리: 첫 사람은 방 입구 안쪽, 나머지는 그 뒤로 (진형을 맞추지 않는다)
      const intro = new Map(r.party.map((p, i) => [p, { x: room.x + 2 - (i ? 1.2 : 0), y: room.cy + (i === 1 ? -1.2 : i === 2 ? 1.2 : 0) }]));
      FIGHT.start(R, { n, intro, done: (win, F) => { const d = document.createElement('div'); d.className = 'record-stub'; d.innerHTML = `${win ? `시험 전투: 이겼다 (${F.round}라운드)` : '시험 전투: 졌다'} <button onclick="location.reload()">다시 보기</button>`; $('stage').append(d); } });
      if (q.get('dice') != null) FIGHT.dicePick(); if (q.get('auto')) autoN = 99; // ?dice=는 고르는 창 없이 그대로 넣는다
    },
    // 문 열기 시험 (?scene=door): 복도 끝으로 걸어와 잠긴 문을 저절로 연다(따기 → 걷어차기) → 열리면 그 자리에서 전투
    doorTest(r) {
      PMAP.hide(); R = r; FXUI.attach(R);
      const m = r.map, d = m.door, room = m.rooms.find(x => x.id === 'A'), n = { id: -1, type: 'fight', g: { label: '고블린 방', name: '적', count: r.mons.length, units: [] } };
      const intro = new Map(r.party.map((p, i) => [p, { x: d.x - 2.4 - (i ? 1.2 : 0), y: d.y + (i === 1 ? -1.1 : i === 2 ? 1.1 : 0) }]));
      PREPUI.open(R, { door: d, out: { x: -1, y: 0 }, locked: true, mons: r.mons.filter(x => x.hp > 0), items: { tools: 1 }, intro,
        reveal: () => { for (let y = room.y - 1; y <= room.y + room.h; y++) for (let x = room.x - 1; x <= room.x + room.w; x++) if (x >= 0 && y >= 0 && x < m.w && y < m.h) R.seen[y * m.w + x] = 1; R.seenVer = (R.seenVer || 0) + 1; },
        onOpen: S => { G.Encounter.applyPrep(R, S); FIGHT.start(R, { n, quiet: true, done: (win, F) => { const el = document.createElement('div'); el.className = 'record-stub'; el.innerHTML = `${win ? `문 앞 준비 시험: 이겼다 (${F.round}라운드)` : '문 열기 시험: 졌다'} <button onclick="location.reload()">다시 해 보기</button>`; $('stage').append(el); } }); } });
    },
    // 보상 시험 (?scene=reward): 파티를 한 레벨 올리고 전투 결과 → 레벨업 고르기 → 정예 3택1 → 기록 화면을 차례로
    rewardTest(r) {
      PMAP.hide(); R = r; const f = G.S.w.fantasy, mo = r.mons[0];
      const xp = r.party.filter(p => p.merc).map(p => { const lv0 = p.merc.lv; p.merc.xp = G.Guild.needOf(p.merc) - 1; return { p, lv0 }; });
      G.Guild.onKill(f, r, mo);
      const rows = xp.map(x => ({ ...x, lv: x.p.merc.lv, xp: x.p.merc.xp, need: G.Guild.needOf(x.p.merc) }));
      REWARDUI.show({ title: '시험 보상 — 이겼다 (4라운드)', gold: 37, xp: rows, loot: G.Reward.loot('elite', 3), big: G.Reward.bigOffer(f, r.party, 'elite'), type: 'elite', f }, () => {
        REWARDUI.record({ win: true, rooms: 7, fights: 4, elites: 1, boss: true, lv: Math.max(...r.party.map(p => p.merc?.lv || 1)), gold: 128, gain: 33, total: 33, fresh: G.Reward.UNLOCKS.filter(u => u.at <= 33).map(u => u.n) }, () => location.reload());
      });
      // ?step=N: 첫 단추를 N번 눌러 다음 창으로 (캡처용)
      let k = 0; const n = +q.get('step') || 0, tick = () => { if (k++ >= n) return; const b = $('reward')?.querySelector('.rw-cards button, .rw-go'); if (b) b.click(); setTimeout(tick, 250); }; setTimeout(tick, 400);
    },
    get st() { return st; }, get between() { return cutscene; }, /* 방 사이를 걷는 중 (원정 카메라 — dive_ui.js camAt) */ refreshHP, set policy(p) { POL = p; }, // policy: 원정 모드의 자동 정책 (dive_ui.js) // refreshHP: 장비를 바꾼 뒤 최대 체력을 다시 (js/app/gear_ui.js)
  };
})();
