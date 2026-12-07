// 숄더뷰 화면 배치 (?cam=shoulder — 배치 화면 · 전투 공용): 왼쪽 위 = 동료 목록(얼굴 · 체력), 가운데 위 = 조준한 적 · 우두머리 체력, 가운데 아래 = 주인공 판(얼굴 · 체력 · 스킬 줄).
// 원래 아래 파티 칸(.dv-ps)과 스킬 줄(#rtbar)은 숨긴다 — 스킬 칸 누르기 · 숫자키는 숨은 #rtbar 단추를 누른다(고르기 · 쿨타임은 fight.js 그대로). 동료를 누르면 숨은 파티 칸을 누른다(상태창).
const CSS = `
body.shd .dv-ps, body.shd #rtbar { display:none !important; }
#shd { position:absolute; inset:0; pointer-events:none; z-index:6; font-family:"Jua","Galmuri11",sans-serif; color:#fff4e0; }
#shd .pt { position:absolute; left:14px; top:86px; display:flex; flex-direction:column; gap:7px; pointer-events:auto; }
#shd .pm { display:grid; grid-template-columns:30px 84px; grid-template-rows:auto 6px; column-gap:7px; align-items:center; cursor:pointer; filter:drop-shadow(0 2px 2px rgba(0,0,0,.7)); }
#shd .pm canvas { grid-row:1 / 3; width:30px; height:30px; border-radius:50%; background:radial-gradient(#3a3050,#15101e); box-shadow:0 0 0 2px rgba(255,240,220,.85); }
#shd .pm b { font-size:12px; font-weight:normal; line-height:1.15; white-space:nowrap; overflow:hidden; text-shadow:0 1px 2px #000; }
#shd .bar { position:relative; height:6px; border-radius:99px; background:rgba(10,6,14,.6); overflow:hidden; box-shadow:inset 0 0 0 1px rgba(255,255,255,.12); }
#shd .bar i { position:absolute; left:0; top:0; bottom:0; background:linear-gradient(90deg,#ff5a4a,#ff9a6a); border-radius:99px; box-shadow:0 0 6px rgba(255,110,80,.6); transition:width .15s; }
#shd .pm.low .bar i { background:linear-gradient(90deg,#ff9a2a,#ffd06a); }
#shd .pm.door canvas { box-shadow:0 0 0 2px #ff3a3a; animation:shdP .7s infinite alternate; } @keyframes shdP { to { box-shadow:0 0 0 2px #ff3a3a, 0 0 12px #ff3a3a; } }
#shd .pm.dead { opacity:.35; filter:grayscale(1); }
#shd .tg { position:absolute; left:50%; top:60px; transform:translateX(-50%); width:min(380px, 42vw); text-align:center; display:none; filter:drop-shadow(0 2px 2px rgba(0,0,0,.7)); }
#shd .tg b { font-size:13px; font-weight:normal; letter-spacing:.04em; } #shd .tg .bar { height:7px; margin-top:4px; } #shd .tg.boss .bar { height:10px; }
#shd .me { position:absolute; left:50%; bottom:14px; transform:translateX(-50%); display:flex; align-items:center; gap:12px; padding:10px 22px 10px 10px; pointer-events:auto;
  background:radial-gradient(ellipse at 50% 100%, rgba(8,5,12,.62), rgba(8,5,12,.35) 55%, transparent 75%); }
#shd .me canvas { width:54px; height:54px; border-radius:50%; background:radial-gradient(#3a3050,#15101e); box-shadow:0 0 0 2px rgba(255,240,220,.9), 0 3px 8px rgba(0,0,0,.6); flex:none; }
#shd .me .mhp { display:grid; grid-template-columns:1fr auto; row-gap:4px; width:230px; margin-bottom:8px; filter:drop-shadow(0 1px 2px rgba(0,0,0,.8)); } #shd .me .mhp .bar { grid-column:1 / 3; height:8px; } #shd .me .mhp span { font-size:12px; opacity:.85; align-self:end; }
#shd .me .mhp b { font-size:14px; font-weight:normal; line-height:1; }
#shd .msk { display:flex; gap:7px; }
#shd .msk button { flex:none; image-rendering:pixelated; position:relative; width:40px; height:40px; border-radius:11px; border:0; background:rgba(20,14,30,.55) center / 78% no-repeat; box-shadow:inset 0 0 0 1.5px rgba(255,240,220,.35), 0 2px 5px rgba(0,0,0,.5); cursor:pointer; padding:0; color:#fff; font-family:inherit; }
#shd .msk button::after { content:""; position:absolute; inset:0; border-radius:11px; background:conic-gradient(rgba(0,0,0,.62) calc(var(--skp,0) * 360deg), transparent 0); }
#shd .msk button.on { box-shadow:inset 0 0 0 2px #ffd45a, 0 0 10px rgba(255,212,90,.7); }
#shd .msk button.off { filter:grayscale(.8) brightness(.6); }
#shd .msk em { position:absolute; left:4px; top:2px; font-size:11px; line-height:1; font-style:normal; z-index:2; color:#fff4e0; text-shadow:0 1px 2px #000, 0 0 3px #000; }
#shd .msk u { position:absolute; inset:0; z-index:2; display:grid; place-items:center; font-size:15px; text-decoration:none; z-index:1; text-shadow:0 1px 3px #000; }
body.shd .dv-door.near .ds-card { outline:3px solid #ffd45a; box-shadow:0 0 18px rgba(255,212,90,.7); transform:scale(1.25); transform-origin:50% 100%; }
body.shd .dv-door.near::after { content:"E"; position:absolute; left:50%; top:-26px; transform:translateX(-50%); width:22px; height:22px; border-radius:6px; background:#fff4e0; color:#1a1222; font:14px/22px "Jua",sans-serif; text-align:center; box-shadow:0 2px 0 rgba(0,0,0,.5); }
#shd .od { position:absolute; left:14px; display:flex; gap:5px; pointer-events:auto; }
#shd .od button { position:relative; height:24px; padding:0 9px 0 20px; border:0; border-radius:99px; background:rgba(14,10,20,.6); color:#fff4e0; font:12px "Jua",sans-serif; box-shadow:inset 0 0 0 1.5px rgba(255,240,220,.25); cursor:pointer; }
#shd .od button i { position:absolute; left:5px; top:5px; width:13px; height:13px; border-radius:4px; background:rgba(255,240,220,.85); color:#1a1222; font:10px/13px "Jua",sans-serif; font-style:normal; text-align:center; }
#shd .od button.on { background:rgba(255,212,90,.9); color:#1a1222; box-shadow:0 0 10px rgba(255,212,90,.6); } #shd .od button.on i { background:#1a1222; color:#ffe9a8; }
`;
export function makeHud() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  document.body.classList.add('shd');
  const root = document.createElement('div'); root.id = 'shd';
  root.innerHTML = '<div class="od"></div><div class="pt"></div><div class="tg"><b></b><div class="bar"><i></i></div></div><div class="me"><canvas width="108" height="108"></canvas><div><div class="mhp"><b></b><span></span><div class="bar"><i></i></div></div><div class="msk"></div></div></div>';
  document.getElementById('stage').append(root);
  const $ = s => root.querySelector(s), pt = $('.pt'), me = $('.me'), tg = $('.tg'), od = $('.od');
  od.innerHTML = [['go', 'Z'], ['me', 'X'], ['wait', 'C'], ['help', 'V']].map(([k, c]) => `<button data-o="${k}"><i>${c}</i>${G.Order?.N[k] || k}</button>`).join(''); // 짧은 명령 (G.Order)
  let order3 = null; od.onpointerdown = ev => ev.stopPropagation(); od.onclick = ev => { const b = ev.target.closest('button'); if (b && order3) order3(b.dataset.o); };
  const stop = ev => ev.stopPropagation(); for (const el of [pt, me]) { el.onpointerdown = stop; el.onpointerup = stop; }
  pt.onclick = ev => { const row = ev.target.closest('.pm'); if (!row) return; const card = document.querySelectorAll('.dv-ps .dv-p')[+row.dataset.i]; card?.click(); };
  me.onclick = ev => { const b = ev.target.closest('.msk button'); if (b) { document.querySelector(`#rtbar button[data-k="${b.dataset.k}"]`)?.click(); return; } if (!ev.target.closest('.msk')) document.querySelectorAll('.dv-ps .dv-p')[+me.dataset.i]?.click(); };
  let ptKey = '', meKey = '', skKey = '';
  const pct = (e) => Math.max(0, Math.min(1, (e.hp || 0) / Math.max(1, e.max || 1)));
  const face = (cv, m) => { if (!cv.dataset.ok && m && typeof UI !== 'undefined' && UI.face(cv, m)) cv.dataset.ok = '1'; };
  return {
    set order3(f) { order3 = f; },
    update(r, aim) {
      { const o = G.Order?.of(r) || 'go'; for (const b of od.children) b.classList.toggle('on', b.dataset.o === o); }
      const pu = typeof CRAWL !== 'undefined' ? CRAWL.policy?.lead?.() : null, P = r.party || [];
      const L = (r.bt && G.Battle.lead(r)) || P.find(p => p.merc && p.merc.uid === pu) || P[0];
      // 동료 목록
      const mates = P.map((p, i) => [p, i]).filter(([p]) => p !== L && p.merc), k1 = mates.map(([p]) => p.merc.uid).join();
      if (k1 !== ptKey) { ptKey = k1; pt.innerHTML = mates.map(([p, i]) => `<div class="pm" data-i="${i}"><canvas width="68" height="68"></canvas><b></b><div class="bar"><i></i></div></div>`).join(''); }
      od.style.top = (86 + pt.offsetHeight + (pt.children.length ? 8 : 0)) + 'px';
      [...pt.children].forEach((row, j) => { const p = mates[j]?.[0]; if (!p) return; face(row.querySelector('canvas'), p.merc); const nb = row.querySelector('b'); if (nb.textContent !== p.merc.name) nb.textContent = p.merc.name;
        row.querySelector('i').style.width = (pct(p) * 100).toFixed(1) + '%'; row.classList.toggle('dead', !!p.dead); row.classList.toggle('door', !!p.door && !p.dead); row.classList.toggle('low', !p.dead && pct(p) < 0.35); });
      // 주인공 판
      if (L && L.merc) { me.style.display = ''; me.dataset.i = P.indexOf(L);
        if (meKey !== L.merc.uid) { meKey = L.merc.uid; const cv = me.querySelector('canvas'); delete cv.dataset.ok; skKey = ''; }
        face(me.querySelector('canvas'), L.merc); me.querySelector('.mhp b').textContent = L.merc.name;
        me.querySelector('.mhp i').style.width = (pct(L) * 100).toFixed(1) + '%'; me.querySelector('.mhp span').textContent = `${Math.max(0, Math.ceil(L.hp))}/${L.max}`;
        const sk = r.bt ? G.Battle.skills(r) : (G.Builds?.slots(L.merc) || []).filter(k => k && G.Skill.SK[k]?.run && !G.Skill.SK[k].rider).map(k => ({ k, ok: true, cd: 0, full: 1 }));
        const sel = document.querySelector('#rtbar button.on')?.dataset.k, k2 = sk.map(s => s.k).join();
        const box = me.querySelector('.msk'); if (k2 !== skKey) { skKey = k2; box.innerHTML = sk.map((s, i) => `<button data-k="${s.k}" style="background-image:url(${typeof SKUI !== 'undefined' ? SKUI.icon(s.k) : ''})" title="${(G.D.MSKILLS[s.k]?.n || s.k).replace(/"/g, '')}"><em>${i + 1}</em><u></u></button>`).join(''); }
        [...box.children].forEach((b, i) => { const s = sk[i]; if (!s) return; const p = s.cd > 0 ? Math.max(0.02, Math.min(1, s.cd / Math.max(1, s.full))) : 0; b.style.setProperty('--skp', p.toFixed(3));
          const t = s.cd > 0 ? String(Math.ceil(s.cd)) : ''; const u = b.querySelector('u'); if (u.textContent !== t) u.textContent = t; b.classList.toggle('on', sel === s.k); b.classList.toggle('off', !s.ok && !(s.cd > 0)); }); }
      else me.style.display = 'none';
      // 조준한 적 · 우두머리
      const boss = (r.mons || []).find(m => m.boss && m.hp > 0 && m.aggro), t = r.bt ? (aim || boss) : null;
      if (t) { tg.style.display = 'block'; tg.classList.toggle('boss', t === boss); const n = t.n || t.def?.n || ''; const b = tg.querySelector('b'); if (b.textContent !== n) b.textContent = n; tg.querySelector('i').style.width = (pct(t) * 100).toFixed(1) + '%'; }
      else tg.style.display = 'none';
    },
  };
}
