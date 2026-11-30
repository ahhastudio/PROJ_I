'use strict';
// 그리기 루프 (2026-11-17 2단계): 옛 legacy/iso/main.js의 frame()에서 그리기만 남겼다 — 옛 흐름(G.tick) · 옛 HUD(drawBrief · ui · 말풍선) · 지휘(CMD) · 상태창 · 도감은 뺐다.
let last = now(), fps = 0, fN = 0, fT = now(), cost = 0;
function frame(tt) {
  const n = now(); let dt = Math.min(.25, (n - last) / 1000); last = n;
  const t = n / 1000, r = rt();
  (DIVEUI.on ? DIVEUI : CRAWL).frame(JU.gdt(dt)); // 원정 모드(dive.html)면 원정이 전투 · 화면을 돌린다. 게임 시간은 타격 경직(멈춤) · 느려짐을 탄다 — 예전에는 멈춤 값을 쓰지 않던 acc에만 걸어 히트스톱이 없었다 (2026-11-23)
  if (!r.map || !r.party) { requestAnimationFrame(frame); return; }
  if (TOP.on) { TOP.draw(r, dt); requestAnimationFrame(frame); return; } // 탑뷰 시험 (?view=top — js/render/topview.js)
  const c0 = now();
  const ref = r.party.find(p => !p.dead) || r.hero;
  if (r.map?.redraw) { r.map.redraw = false; win.map = null; }
  if (win.map !== r.map) { fxLive.length = 0; for (const P of r.map.props || []) { P._fx = null; P._zz = null; P._zzOn = false; P._cand = null; } const b0 = now(); bakeFloor(r.map); bake0 = now() - b0; canvas.style.transition = 'none'; canvas.style.opacity = 0; requestAnimationFrame(() => requestAnimationFrame(() => { canvas.style.transition = 'opacity .35s'; canvas.style.opacity = 1; })); for (const e of r.party.concat(r.mons)) { e._rx = e._dx = e.x; e._ry = e._dy = e.y; e._ldx = e.x; e._ldy = e.y; } const c0 = camFor(ref.x, ref.y); cam.x = c0[0]; cam.y = c0[1]; }
  // 싸울 때는 싸우는 사람들 가운데를, 아니면 파티 가운데를 본다
  // 원정 모드: DIVEUI.camAt이 고른 자리(방에 있는 동안은 그 방 가운데 — 들어섬 · 배치 · 전투 · 문 고르기가 한 틀)로, 이동 속도 상한을 두고 따라간다
  const dc = typeof DIVEUI !== 'undefined' && DIVEUI.on ? DIVEUI.camAt(r) : null;
  if (dc) { const c1 = camFor(dc[0], dc[1]), k = 1 - Math.exp(-dt * 3.2); let mx = (c1[0] - cam.x) * k, my = (c1[1] - cam.y) * k; const l = Math.hypot(mx, my), cap = (r.turn ? 160 : 600) * dt; /* 전투 중에는 천천히 · 방에 들어설 때는 배치 전에 방이 다 보이게 빨리 */ if (l > cap) { mx *= cap / l; my *= cap / l; } const d0 = Math.hypot(c1[0] - cam.x, c1[1] - cam.y), mn = 70 * dt; if (l < mn) { if (d0 <= mn) { mx = c1[0] - cam.x; my = c1[1] - cam.y; } else { mx *= mn / (l || 1); my *= mn / (l || 1); } } cam.x += mx; cam.y += my; } // 끝자락은 일정한 속도로 붙인다 — 지수로 느려지면 한 픽셀씩 드문드문 끊겨 바닥이 떨려 보였다
  else { const list = (r.turn ? r.turn.order.map(x => x.e).filter(e => e.kind !== 'mon' ? !e.dead : r.mons.includes(e)) : r.party.filter(p => !p.dead)); let ax = 0, ay = 0, n0 = 0; for (const e of list) { ax += e.x; ay += e.y; n0++; } if (n0) { const c1 = camFor(ax / n0, ay / n0), k = 1 - Math.exp(-dt * 3.2); cam.x += (c1[0] - cam.x) * k; cam.y += (c1[1] - cam.y) * k; } }
  syncFog(r); copyView(); if (window.DEP_DRAW) DEP_DRAW(); /* 배치 칸: 바닥과 같은 프레임에 */ if (VOXON) VOX.light(r, t); /* 복셀 층: 파티 둘레만 빛 */
  if (win.map === r.map) document.body.dataset.floor = 'ready';
  pix.set(bakedPix); zb.set(bakedZ);
  drawProps(r, t); if (VOXON) VOX.flush(t); /* 복셀 소품 */ drawTufts(t); HDBG.mark(0); // 선 그림 배경: 소품까지 그린 상태
  if (SPR) {
    settle(r, dt);
    const recs = r.mons.concat(r.party).map(e => prep(e, r, t, dt)).filter(Boolean).concat(prepDying(r, t, dt)); // 쓰러지는 적도 (엔진 목록에서는 이미 빠졌다)
    flushShadow(); applyShadows(bakedZ); shadeEdges(); HDBG.mark(1); // 그림자까지
    drawRange(r); drawAim(r, t); drawDecals(); stepFx(dt); paintFx(true); HDBG.mark(2); // 바닥 이펙트(횃불 빛)까지
    if (D25) MD.zref(zb); // 시안: 시체 · 땅 위 그림은 서 있는 인물을 가리지 않는다
    for (const R0 of QPX.corpses(r, recs)) drawRec(R0, t);
    for (const R0 of recs) drawRec(R0, t);
    if (MINI_ON || D25) MD.snap();
    // 쓰러져 사망 내성 중인 사람 · 죽음의 문턱에 선 사람은 피를 흘린다
    for (const p of r.party) { const bl = p.dying || (p.door && !p.dead); if (bl && !p._bleed) p._bleed = pfx('status/bleeding', wx(p._dx ?? p.x), wy(p._dy ?? p.y), 0, { e: p }); else if (!bl && p._bleed) { p._bleed.fx.stop(); p._bleed = null; } }
    drawParts(dt);
  } else {
  // 깊이 순서는 Z 버퍼가 맡는다
  for (const e of r.mons) drawEnt(e, r, t);
  for (const e of r.party) drawEnt(e, r, t);
  flushShadow(); applyShadows(bakedZ); shadeEdges();
  const st = r.turn;
  if (st && st.cur && !st.cur.dead && inWin(st.cur.x, st.cur.y)) { const e = st.cur, m = e._model || {}, p = project(wx(e._rx + (e._ox || 0)), wy(e._ry + (e._oy || 0)), (m.blob || m.mush ? 1.9 : 3.15) * (m.b || 1) * FIG); drawArrowAt(p.sx, p.sy - 3, t, e.kind === 'mon' ? C.red : [255, 214, 10]); }
  }
  if (SPR) { paintFx(false); drawDaze(r, t); }
  drawFx(r); drawNums();
  { const [jx, jy] = JU.step(dt), k = canvas.clientWidth / W; canvas.style.transform = Math.abs(jx) + Math.abs(jy) > .3 ? `translate(${(jx * k / 3).toFixed(1)}px,${(jy * k / 3).toFixed(1)}px)` : ''; } // 버퍼 px → 화면 (×3 기준 그대로)
  HDBG.put(ctx, image); // 선 그림 배경이면 배경 픽셀만 투명하게
  HDBG.present();
  if (MINI_ON || D25) MD.present();
  VFX.present(); // 선 그림 이펙트 층 (인형 위)
  cost += (now() - c0); fN++;
  if (n - fT > 1000) { fps = fN; $('fps').textContent = q.has('debug') ? `${fps}fps · 프레임 ${(cost / fN).toFixed(1)}ms · 굽기 ${(bake0 || 0).toFixed(0)}ms` : ''; G.isoStat = { fps, ms: cost / fN, bake: bake0 }; fN = 0; cost = 0; fT = n; }
  drawOver(r); runVis(r); // 미니맵은 양피지 지도(CRAWL)
  document.body.dataset.ents = r.party.length + r.mons.length;
  requestAnimationFrame(frame);
}
G.iso = { f, rt, win, graves };
const boot = () => { fit(); requestAnimationFrame(() => { setZoom(HUD.zoom(), true); fit(); last = now(); frame(); }); }; // 확대는 화면 너비 기준 (hud.js)
if (DNG) loadTex().then(boot); else boot();
