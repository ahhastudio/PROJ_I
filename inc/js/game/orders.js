// 짧은 명령 (드래곤즈 도그마의 폰 명령을 옮김 — 파티 전체에 하나): AI 동료가 무엇을 노리고 어디에 서는지만 바꾼다. 직접 조종 영웅은 따르지 않는다.
//   go 가라 = 지금 AI 그대로 (흩어져 알아서 공격) · me 나에게 = 주인공 곁(NEAR칸)을 지키며 주인공 둘레(GUARD칸)의 적만 · wait 대기 = 그 자리에서 닿는 적만 (걷지 않는다)
//   help 도와줘 = 주인공을 노리는 적부터 (없으면 주인공에게 가장 가까운 적)
// 실시간 전투 루프(G.Battle — js/game/battle.js decide)가 make(kit)로 제 도구를 넘겨 만들고 AI 차례마다 steer를 부른다. 탐험의 따라오기(js/app/crawl.js)는 of(rt)가 'wait'이면 멈춘다. DOM 없음
G.Order = (() => {
  const K = ['go', 'me', 'wait', 'help'], N = { go: '가라', me: '나에게', wait: '대기', help: '도와줘' };
  const TUNE = { NEAR: 3.5, GUARD: 5 };
  const of = rt => (rt && K.includes(rt.order) ? rt.order : 'go');
  const set = (rt, k) => { if (rt && K.includes(k)) rt.order = k; return of(rt); };
  // 한 동료의 표적 지정 (전술 지도에서 끌어 놓기): 그 적이 쓰러질 때까지 명령보다 먼저. mon = null이면 푼다
  const focus = (rt, bid, mon) => { if (!rt) return; rt.focusOf = rt.focusOf || {}; if (mon) rt.focusOf[bid] = mon.bid; else delete rt.focusOf[bid]; };
  const focusOf = (rt, bid) => rt?.focusOf?.[bid] ?? null;
  function make(K0) {
    const { foes, canHit, route, go, walk, hold, idOf, lead, TUNE: BT } = K0;
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    // AI 동료 e의 이번 차례: true = 여기서 처리함(걷거나 섰다) · 몸 = 이 적을 노려라 · null = 평소대로
    function steer(f, rt, bt, e, u) {
      const L = lead(rt); if (!e.merc || e === L) return null;
      const fs = foes(rt).filter(o => o.hp > 0 && !o.down), fb = focusOf(rt, e.bid);
      if (fb != null) { const m = fs.find(o => o.bid === fb); if (m) return m; focus(rt, e.bid, null); } // 지정한 적이 쓰러졌으면 풀린다
      const od = of(rt); if (od === 'go') return null;
      if (od === 'wait') { const at = fs.find(o => canHit(rt.map, e, e.x, e.y, o)); if (at) return at; hold(u, BT.IDLE); return true; }
      if (!L || L.dead) return null;
      if (od === 'me') {
        if (d(e, L) > TUNE.NEAR) { const p = route(rt, bt, e, u, L.x, L.y); if (p) { go(rt, bt, e, u, p, true, false); walk(f, rt, bt, e, u); return true; } }
        const near = fs.filter(o => d(o, L) <= TUNE.GUARD); if (!near.length) { hold(u, BT.IDLE); return true; }
        return near.reduce((a, o) => (d(o, e) < d(a, e) ? o : a));
      }
      if (od === 'help') { const on = fs.filter(o => bt.u[o.bid]?.tg === L.bid), L2 = on.length ? on : fs; if (!L2.length) return null; return L2.reduce((a, o) => (d(o, L) < d(a, L) ? o : a)); }
      return null;
    }
    return { steer };
  }
  return { K, N, TUNE, of, set, focus, focusOf, make };
})();
