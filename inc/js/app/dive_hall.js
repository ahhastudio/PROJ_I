'use strict';
// 길드의 파견 · 층 클리어 3택 1 화면 (2026-11-30 — 규칙은 js/game/hall.js G.Hall, 시설 단계는 js/game/dive.js TREE · BRANCH)
// - 시뮬레이션은 워커(js/app/hall_worker.js)에서. 워커를 못 쓰면(만들기 실패 · 오류) 메인 스레드에서 프레임마다 조금씩 (G.Hall.runner — 원정 세계를 바꿔 끼웠다 되돌린다)
// - 파견 판(#dv-disp): 칸마다 보낸 영웅 얼굴 · 층 · 남은 시간 · 보낼 때의 확률 / 빈 칸 → 층 · 영웅을 고르는 동안 확률이 채워진다 / 결과 카드(#dv-dres) / 층 클리어 3택 1(#dv-clr). 설명 문장 없이 수치 · 아이콘 · 이름만
const DIVEHALL = (() => {
  const { $, esc } = UI, D = G.Dive, H = G.Hall;
  let ctx = null; // { get: () => 저장, put, guild }
  const S = () => ctx.get(), save = () => ctx.put(S());
  // ── 시뮬레이션 돌리기 (워커 · 대체 길) ──
  let wk = null, wkBad = false, estId = 0, estCb = null; const wait = new Map();
  function worker() {
    if (wk || wkBad) return wk;
    try { wk = new Worker(`js/app/hall_worker.js?v=${typeof VER !== 'undefined' ? VER : ''}`); } catch (e) { wkBad = true; return null; }
    wk.onmessage = e => { const d = e.data || {};
      if ((d.k === 'prog' || d.k === 'done') && d.id === estId && estCb) estCb(d, d.k === 'done');
      if (d.k === 'res') { const w = wait.get(d.id); wait.delete(d.id); if (w) w(d.res); } };
    wk.onerror = () => { wk = null; wkBad = true; const L = [...wait.values()]; wait.clear(); for (const w of L) w(null); if (estCb && last) local.est(last); }; // 워커가 죽었다: 메인 스레드로
    return wk;
  }
  let last = null; // 마지막 확률 계산 { job, n, ms, seed }
  // 대체 길: 프레임마다 BUDGET ms
  const BUDGET = 8, local = {
    est(o) { const id = estId, rs = [], t0 = performance.now(); let i = 0, r = H.runner(o.job, o.seed);
      const go = () => { if (id !== estId) return; const out = r.step(BUDGET); if (out) { rs.push(out); i++; const done = i >= o.n || performance.now() - t0 >= o.ms; estCb?.({ ...H.tally(rs, o.job.ids) }, done); if (done) return; r = H.runner(o.job, o.seed + i); } setTimeout(go, 16); }; setTimeout(go, 0); },
    run(job, seed) { return new Promise(ok => { const r = H.runner(job, seed), go = () => { const out = r.step(BUDGET); if (out) ok(out); else setTimeout(go, 16); }; setTimeout(go, 0); }); },
  };
  function est(job, cb) { estId++; estCb = cb; if (!job) { wk?.postMessage({ k: 'stop' }); return; } last = { job, n: H.TUNE.N, ms: H.TUNE.MS, seed: (Math.random() * 1e9) >>> 0 }; const w = worker(); if (w) w.postMessage({ k: 'est', id: estId, ...last }); else local.est(last); }
  let runN = 0;
  function run(job, seed) { const w = worker(); if (!w) return local.run(job, seed); const id = ++runN; return new Promise(ok => { wait.set(id, ok); w.postMessage({ k: 'run', id, job, seed }); }); }
  // 결과가 아직 없는 파견 (보낸 직후 창이 닫혔다): 같은 씨앗으로 다시
  const going = new Set();
  function fill() { const s = S(); H.list(s).forEach((d, i) => { if (!d || d.res || !d.job || going.has(d.seed)) return; going.add(d.seed); run(d.job, d.seed).then(res => { going.delete(d.seed); if (res && H.setRes(S(), i, d.seed, res)) { save(); paint(); } }); }); }
  // ── 그림 조각 ──
  const clsN = c => G.Guild.def({ cls: c })?.n || c;
  const mmss = t => { const s0 = Math.ceil(t / 1000); return `${Math.floor(s0 / 60)}:${String(s0 % 60).padStart(2, '0')}`; };
  const faces = (box, get) => box.querySelectorAll('canvas[data-hf]').forEach(cv => { const m = get(cv.dataset.hf); const go = () => { if (m && cv.isConnected && !UI.face(cv, m)) setTimeout(go, 400); }; go(); });
  const stars = n => `<i class="dv-stars">${'★'.repeat(n || 1)}</i>`;
  const RAR = r => D.RARITY[r || 0];
  // ── 파견 판 ──
  let sel = null, pick = { fl: 1, ids: [] }, estNow = null;
  // fl: 그 층을 미리 고른 채 빈 칸 하나를 연다 (길드 층 목록의 파견 단추)
  function open(fl) { sel = null; const i = fl ? H.list(S()).findIndex(d => !d) : -1; if (i >= 0) { sel = i; pick = { fl, ids: [] }; } paint(true); fill(); if (sel != null) restimate(); }
  function paint(force) {
    const box = $('dv-disp'); if (!box && !force) return; const s = S(), now = Date.now(), L = H.list(s), el = box || panel('dv-disp');
    const used = L.filter(Boolean).length, out = D.away(s);
    const slot = (d, i) => { if (!d) return `<button class="hl-s empty${sel === i ? ' on' : ''}" data-s="${i}"><b>＋</b></button>`; const v = H.view(s, i, now);
      return `<button class="hl-s${v.done ? ' done' : ''}" data-s="${i}"><span class="hl-fs">${d.ids.map(h => `<canvas data-hf="${h}" width="26" height="30"></canvas>`).join('')}</span><b class="hl-fl">${d.fl}층</b><span class="hl-t" data-t="${i}">${v.done ? UI.px('chest') : !d.res && now >= d.t1 ? '…' : mmss(v.left)}</span>${d.p != null ? `<small class="hl-p">${d.p}%</small>` : ''}</button>`; };
    let pk = '';
    if (sel != null) {
      const cand = D.heroes(s).filter(h => !out.has(h) && s.roster[h]).sort((a, b) => s.roster[a].m.lv - s.roster[b].m.lv);
      pick.ids = pick.ids.filter(h => cand.includes(h)); if (!(pick.fl >= 1 && pick.fl <= s.deep)) pick.fl = 1;
      const fls = Array.from({ length: s.deep || 0 }, (_, i) => i + 1);
      pk = `<div class="hl-pick"><div class="dv-fls hl-fls">${fls.map(f => `<button data-fl="${f}" class="${f === pick.fl ? 'on' : ''}">${f}층</button>`).join('')}</div>`
        + `<div class="hl-hs">${cand.map(h => { const m = s.roster[h].m, on = pick.ids.includes(h); return `<button class="hl-h${on ? ' on' : ''}" data-h="${h}"${!on && pick.ids.length >= H.TUNE.MAX_IDS ? ' disabled' : ''}><canvas data-hf="${h}" width="26" height="30"></canvas><b>${esc(m.name)}</b><small>${esc(clsN(m.cls))}</small>${stars(m.star)}<em>Lv ${m.lv}</em><i class="hl-d" data-d="${h}"></i></button>`; }).join('')}</div>`
        + `<div class="hl-est"><b class="hl-ok">—</b><small class="hl-n"></small></div>`
        + `<div class="dv-row"><button class="hl-go"${H.can(s, sel, pick.ids, pick.fl) === true ? '' : ' disabled'}>보내기 · ${pick.fl * H.TUNE.MIN}분</button></div></div>`;
    }
    el.innerHTML = `<header><h2>파견 <small>${used}/${H.slots(s)}</small></h2><div class="dv-res"><span class="chip c-gold">${UI.px('coin')} ${s.gold}</span><button class="chip dv-x">닫기</button></div></header>`
      + `<div class="hl-slots">${L.map(slot).join('')}</div>` + pk;
    faces(el, h => s.roster[h]?.m || L.find(d => d?.ids.includes(h))?.job?.roster?.[h]?.m);
    el.onclick = ev => { const b = ev.target.closest('button'); if (!b || b.disabled) return;
      if (b.classList.contains('dv-x')) { est(null); el.remove(); ctx.guild(); return; }
      if (b.dataset.s != null) { const i = +b.dataset.s, d = H.list(S())[i]; if (!d) { sel = sel === i ? null : i; paint(); restimate(); return; } if (H.view(S(), i, Date.now()).done) { H.reveal(S(), i, Date.now()); save(); paint(); cards(); } return; }
      if (b.dataset.fl) { pick.fl = +b.dataset.fl; paint(); restimate(); return; }
      if (b.dataset.h) { const h = b.dataset.h, k = pick.ids.indexOf(h); if (k >= 0) pick.ids.splice(k, 1); else if (pick.ids.length < H.TUNE.MAX_IDS) pick.ids.push(h); paint(); restimate(); return; }
      if (b.classList.contains('hl-go')) send(); };
    if (estNow) showEst(estNow, estNow.final);
  }
  function restimate() { estNow = null; const s = S(); if (sel == null || !pick.ids.length || H.can(s, sel, pick.ids, pick.fl) !== true) { est(null); return; } est(H.job(s, pick.ids, pick.fl), (t, final) => { estNow = { ...t, final }; showEst(t, final); }); }
  function showEst(t, final) { const box = $('dv-disp'); if (!box) return; const ok = box.querySelector('.hl-ok'), n = box.querySelector('.hl-n'); if (!ok) return;
    ok.textContent = `${t.ok}%`; ok.className = `hl-ok${t.ok >= 80 ? ' hi' : t.ok < 50 ? ' lo' : ''}`; n.textContent = `${t.n}/${H.TUNE.N}${final ? '' : ' …'}`;
    for (const [h, p] of Object.entries(t.dead || {})) { const q = box.querySelector(`.hl-d[data-d="${h}"]`); if (q) { q.innerHTML = `${UI.px('skull')}${p}%`; q.classList.toggle('lo', p > 0); } } }
  function send() { const s = S(), i = sel, seed = (Math.random() * 4294967296) >>> 0, d = H.send(s, i, pick.ids, pick.fl, Date.now(), seed, estNow ? estNow.ok : null); if (!d) return;
    est(null); estNow = null; sel = null; pick.ids = []; save(); paint(); fill(); }
  function panel(id) { let el = $(id); if (!el) { el = document.createElement('div'); el.id = id; el.className = 'dv-panel'; el.onpointerup = ev => ev.stopPropagation(); document.body.append(el); } return el; }
  // ── 결과 카드 ──
  function cards() { const s = S(), c = (s.dispRep || [])[0]; if (!c) return false; const el = panel('dv-dres');
    el.innerHTML = `<header><h2 class="${c.ok ? '' : 'dv-bad'}">${UI.px(c.ok ? 'crown' : 'x')} ${c.fl}층</h2></header>`
      + `<ul class="rp-hs hl-rs">${c.heroes.map((h, j) => `<li class="${h.dead ? 'dead' : ''}"><canvas data-hf="${j}" width="26" height="30"></canvas><b>${esc(h.n)}</b><small>${esc(clsN(h.cls))}</small><em>${h.dead ? `<span class="dv-bad">${UI.px('skull')} 사망</span>` : h.lv1 > h.lv0 ? `Lv ${h.lv0} → <b>${h.lv1}</b>` : `Lv ${h.lv1}`}</em></li>`).join('')}</ul>`
      + `<div class="dv-res"><span class="chip c-gold">${UI.px('coin')} +${c.gold}</span></div>`
      + (c.gear.length ? `<p class="dv-items">${c.gear.map(e => `<span class="r${e.r}">${RAR(e.r)} · ${esc(e.n)}</span>${e.sold ? ` <small>${UI.px('coin')}</small>` : ''}`).join('<br>')}</p>` : '')
      + `<div class="dv-row"><button class="hl-okb">확인</button></div>`;
    faces(el, j => c.heroes[+j]?.m);
    el.onclick = ev => { if (!ev.target.closest('.hl-okb')) return; S().dispRep.shift(); save(); el.remove(); if (!cards()) { if (!$('dv-disp')) ctx.guild(); else paint(); } };
    return true; }
  // ── 층 클리어 3택 1 ──
  function clearWin() { const s = S(), P = s.clearPick; if (!P) return false; const el = panel('dv-clr');
    const one = (o, i) => { if (o.k === 'gear') return `<button class="hl-c" data-c="${i}"><b class="r${o.r}">${esc(RAR(o.r))}</b><small>${esc(o.e.n)}</small></button>`;
      if (o.k === 'gold') return `<button class="hl-c" data-c="${i}"><b>${UI.px('coin')} +${o.n}</b><small>금화</small></button>`;
      return `<button class="hl-c" data-c="${i}"><b>XP +${Math.round(o.p * 100)}%</b><small>명단</small></button>`; };
    el.innerHTML = `<header><h2>${UI.px('crown')} ${P.fl}층</h2></header><div class="hl-cs">${P.opts.map(one).join('')}</div>`;
    el.onclick = ev => { const b = ev.target.closest('[data-c]'); if (!b) return; H.clearTake(S(), +b.dataset.c); save(); el.remove(); ctx.guild(); };
    return true; }
  // ── 길드에 있는 동안 1초마다: 남은 시간 · 다 된 파견은 공개 · 카드 ──
  const blocking = () => !!document.querySelector('#dv-rep,#dv-sheet,#dv-rc,#dv-book,#dv-lic,#dv-hero,#dv-dex,#dv-bag,#dv-inv,#dv-dres,#dv-clr');
  function tick() {
    if (!ctx || document.body.dataset.dive !== 'guild') return; const s = S(), now = Date.now();
    const due = H.due(s, now); if (due.length && !$('dv-disp')) { for (const i of due) H.reveal(s, i, now); save(); }
    const box = $('dv-disp'); if (box) H.list(s).forEach((d, i) => { const q = box.querySelector(`[data-t="${i}"]`); if (!q || !d) return; if (H.view(s, i, now).done) { if (!q.closest('.done')) paint(); } else if (d.res || now < d.t1) q.textContent = mmss(H.left(d, now)); });
    const g = $('dv-guild'); if (g) g.querySelectorAll('[data-dt]').forEach(q => { const i = +q.dataset.dt, d = H.list(s)[i], b = q.querySelector('b'); if (!d || !b) return; if (H.view(s, i, now).done) { q.classList.add('done'); b.innerHTML = UI.px('chest'); } else if (d.res || now < d.t1) b.textContent = mmss(H.left(d, now)); });
    const tab = document.querySelector('.dv-gtabs [data-tab="disp"] small'); if (tab) tab.textContent = tabTxt(s);
    if (!blocking() && !box) { if (s.clearPick) clearWin(); else if ((s.dispRep || []).length) cards(); }
  }
  // 길드 층 목록의 층 칸: 그 층에 나가 있는 파견 (얼굴 · 남은 시간 — tick이 센다)
  const floorTag = (s, f, now = Date.now()) => H.list(s).map((d, i) => { if (!d || d.fl !== f) return ''; const done = H.view(s, i, now).done;
    return `<span class="fl-dp${done ? ' done' : ''}" data-dt="${i}">${d.ids.map(h => `<canvas data-hf="${h}" width="26" height="30"></canvas>`).join('')}<b>${done ? UI.px('chest') : !d.res && now >= d.t1 ? '…' : mmss(H.left(d, now))}</b></span>`; }).join('');
  const floorFaces = box => faces(box, h => S().roster[h]?.m || H.list(S()).find(d => d?.ids.includes(h))?.job?.roster?.[h]?.m);
  const tabTxt = s => `${H.list(s).filter(Boolean).length}/${H.slots(s)}`;
  function bind(o) { ctx = o; fill(); setInterval(tick, 1000); }
  return { bind, open, tick, tabTxt, floorTag, floorFaces, est, run, fill, cards, clearWin, mode: () => (wk ? 'worker' : wkBad ? 'local' : '') };
})();
