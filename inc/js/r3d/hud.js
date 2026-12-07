// 숄더뷰 화면 배치 (?cam=shoulder — 배치 화면 · 전투 공용): 왼쪽 위 = 동료 목록(얼굴 · 체력), 가운데 위 = 조준한 적 · 우두머리 체력, 가운데 아래 = 주인공 판(얼굴 · 체력 · 스킬 줄).
// 원래 아래 파티 칸(.dv-ps)과 스킬 줄(#rtbar)은 숨긴다 — 스킬 칸 누르기 · 숫자키는 숨은 #rtbar 단추를 누른다(고르기 · 쿨타임은 fight.js 그대로). 동료를 누르면 숨은 파티 칸을 누른다(상태창).
const CSS = `
body.shd .dv-ps, body.shd #rtbar { display:none !important; }
#shd { position:absolute; inset:0; pointer-events:none; z-index:6; font-family:"Jua","Galmuri11",sans-serif; color:#fff4e0; }
#shd .pt { position:absolute; left:12px; top:84px; display:flex; flex-direction:column; gap:6px; pointer-events:auto; }
#shd .pm { display:grid; grid-template-columns:34px 92px; grid-template-rows:auto 9px; column-gap:7px; align-items:center; padding:4px 8px 5px 4px; background:rgba(14,10,20,.72); border:2px solid #1a1222; border-radius:12px; box-shadow:0 3px 0 rgba(0,0,0,.35); cursor:pointer; }
#shd .pm canvas { grid-row:1 / 3; width:34px; height:34px; border-radius:9px; background:#2a2236; }
#shd .pm b { font-size:12px; font-weight:normal; line-height:1.1; white-space:nowrap; overflow:hidden; }
#shd .bar { position:relative; height:9px; border-radius:6px; background:#2a1a1a; border:2px solid #120c10; overflow:hidden; }
#shd .bar i { position:absolute; left:0; top:0; bottom:0; background:linear-gradient(#ff8a6a,#d8443a); border-radius:4px; }
#shd .pm.low .bar i { background:linear-gradient(#ffd06a,#e07a2a); }
#shd .pm.door { border-color:#c0303a; animation:shdP .8s infinite alternate; } @keyframes shdP { to { box-shadow:0 0 12px #ff3a3a; } }
#shd .pm.dead { opacity:.4; filter:grayscale(1); }
#shd .tg { position:absolute; left:50%; top:58px; transform:translateX(-50%); width:min(420px, 46vw); text-align:center; display:none; }
#shd .tg b { font-size:14px; font-weight:normal; text-shadow:0 2px 0 #000; } #shd .tg .bar { height:12px; margin-top:3px; } #shd .tg.boss .bar { height:16px; border-color:#3a0c0c; }
#shd .me { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); display:grid; grid-template-columns:64px auto; column-gap:10px; align-items:end; padding:7px 12px 8px 7px; background:rgba(14,10,20,.78); border:3px solid #1a1222; border-radius:16px; box-shadow:0 4px 0 rgba(0,0,0,.4); pointer-events:auto; }
#shd .me canvas { width:64px; height:64px; border-radius:12px; background:#2a2236; }
#shd .me .hp { display:flex; align-items:center; gap:8px; margin-bottom:6px; } #shd .me .hp .bar { width:240px; height:14px; } #shd .me .hp span { font-size:13px; min-width:56px; }
#shd .me .hp b { font-size:15px; font-weight:normal; margin-right:4px; }
#shd .sk { display:flex; gap:6px; }
#shd .sk button { flex:none; image-rendering:pixelated; position:relative; width:42px; height:42px; border-radius:10px; border:2px solid #120c10; background:#2a2236 center / 80% no-repeat; box-shadow:0 3px 0 rgba(0,0,0,.4); cursor:pointer; padding:0; color:#fff; font-family:inherit; }
#shd .sk button::after { content:""; position:absolute; inset:0; border-radius:8px; background:conic-gradient(rgba(0,0,0,.66) calc(var(--skp,0) * 360deg), transparent 0); }
#shd .sk button.on { border-color:#ffd45a; box-shadow:0 0 0 2px #ffd45a, 0 3px 0 rgba(0,0,0,.4); }
#shd .sk button.off { filter:grayscale(.7) brightness(.7); }
#shd .sk em { position:absolute; left:3px; top:1px; font-size:11px; font-style:normal; z-index:1; text-shadow:0 1px 0 #000; }
#shd .sk u { position:absolute; inset:0; display:grid; place-items:center; font-size:15px; text-decoration:none; z-index:1; text-shadow:0 2px 0 #000; }
`;
export function makeHud() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  document.body.classList.add('shd');
  const root = document.createElement('div'); root.id = 'shd';
  root.innerHTML = '<div class="pt"></div><div class="tg"><b></b><div class="bar"><i></i></div></div><div class="me"><canvas width="128" height="128"></canvas><div><div class="hp"><b></b><div class="bar"><i></i></div><span></span></div><div class="sk"></div></div></div>';
  document.getElementById('stage').append(root);
  const $ = s => root.querySelector(s), pt = $('.pt'), me = $('.me'), tg = $('.tg');
  const stop = ev => ev.stopPropagation(); for (const el of [pt, me]) { el.onpointerdown = stop; el.onpointerup = stop; }
  pt.onclick = ev => { const row = ev.target.closest('.pm'); if (!row) return; const card = document.querySelectorAll('.dv-ps .dv-p')[+row.dataset.i]; card?.click(); };
  me.onclick = ev => { const b = ev.target.closest('.sk button'); if (b) { document.querySelector(`#rtbar button[data-k="${b.dataset.k}"]`)?.click(); return; } if (!ev.target.closest('.sk')) document.querySelectorAll('.dv-ps .dv-p')[+me.dataset.i]?.click(); };
  let ptKey = '', meKey = '', skKey = '';
  const pct = (e) => Math.max(0, Math.min(1, (e.hp || 0) / Math.max(1, e.max || 1)));
  const face = (cv, m) => { if (!cv.dataset.ok && m && typeof UI !== 'undefined' && UI.face(cv, m)) cv.dataset.ok = '1'; };
  return {
    update(r, aim) {
      const pu = typeof CRAWL !== 'undefined' ? CRAWL.policy?.lead?.() : null, P = r.party || [];
      const L = (r.bt && G.Battle.lead(r)) || P.find(p => p.merc && p.merc.uid === pu) || P[0];
      // 동료 목록
      const mates = P.map((p, i) => [p, i]).filter(([p]) => p !== L && p.merc), k1 = mates.map(([p]) => p.merc.uid).join();
      if (k1 !== ptKey) { ptKey = k1; pt.innerHTML = mates.map(([p, i]) => `<div class="pm" data-i="${i}"><canvas width="68" height="68"></canvas><b></b><div class="bar"><i></i></div></div>`).join(''); }
      [...pt.children].forEach((row, j) => { const p = mates[j]?.[0]; if (!p) return; face(row.querySelector('canvas'), p.merc); const nb = row.querySelector('b'); if (nb.textContent !== p.merc.name) nb.textContent = p.merc.name;
        row.querySelector('i').style.width = (pct(p) * 100).toFixed(1) + '%'; row.classList.toggle('dead', !!p.dead); row.classList.toggle('door', !!p.door && !p.dead); row.classList.toggle('low', !p.dead && pct(p) < 0.35); });
      // 주인공 판
      if (L && L.merc) { me.style.display = ''; me.dataset.i = P.indexOf(L);
        if (meKey !== L.merc.uid) { meKey = L.merc.uid; const cv = me.querySelector('canvas'); delete cv.dataset.ok; skKey = ''; }
        face(me.querySelector('canvas'), L.merc); me.querySelector('.hp b').textContent = L.merc.name;
        me.querySelector('.hp i').style.width = (pct(L) * 100).toFixed(1) + '%'; me.querySelector('.hp span').textContent = `${Math.max(0, Math.ceil(L.hp))}/${L.max}`;
        const sk = r.bt ? G.Battle.skills(r) : (G.Builds?.slots(L.merc) || []).filter(k => k && G.Skill.SK[k]?.run && !G.Skill.SK[k].rider).map(k => ({ k, ok: true, cd: 0, full: 1 }));
        const sel = document.querySelector('#rtbar button.on')?.dataset.k, k2 = sk.map(s => s.k).join();
        const box = me.querySelector('.sk'); if (k2 !== skKey) { skKey = k2; box.innerHTML = sk.map((s, i) => `<button data-k="${s.k}" style="background-image:url(${typeof SKUI !== 'undefined' ? SKUI.icon(s.k) : ''})" title="${(G.D.MSKILLS[s.k]?.n || s.k).replace(/"/g, '')}"><em>${i + 1}</em><u></u></button>`).join(''); }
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
