'use strict';
// 파견 시뮬레이션 워커 (2026-11-30): 원정 규칙(js/manifest.js game 묶음) + 탐사 규칙(core · data · rooms · combat · gen · rules)을 한 번만 불러 두고
// G.Hall.sim을 돌린다 — 화면이 끊기지 않게. 주는 쪽은 js/app/dive_hall.js.
//   { k: 'est', id, job, n, ms, seed } → 판마다 { k: 'prog', id, n, ok, dead } … 끝나면 { k: 'done', id, … } (새 est가 오면 앞의 것은 버린다 · { k: 'stop' }도)
//   { k: 'run', id, job, seed } → { k: 'res', id, seed, res } (확률 계산보다 먼저)
const VER = new URLSearchParams(location.search).get('v') || '';
importScripts('../manifest.js' + (VER ? `?v=${VER}` : ''));
for (const p of [...MANIFEST.game, ...MANIFEST.explore.filter(p => /\/(core|data|rooms|combat|gen|rules)$/.test(p))]) importScripts(`../../${p}.js${VER ? `?v=${VER}` : ''}`);
G.quiet = true; G.Reward.on = true; G.Dive.TUNE.RT = true; G.Dive.hook();
let est = null, busy = false; const runs = [];
const kick = () => { if (!busy) { busy = true; setTimeout(loop, 0); } };
function loop() {
  busy = false;
  if (runs.length) { const d = runs.shift(); let res = null, err = ''; try { res = G.Hall.sim(d.job, d.seed); } catch (e) { err = String(e && e.stack || e); } postMessage({ k: 'res', id: d.id, seed: d.seed, res, err }); return kick(); }
  if (!est) return; const E = est;
  if (E.i >= E.n || performance.now() - E.t0 >= E.ms) { postMessage({ k: 'done', id: E.id, ...G.Hall.tally(E.rs, E.job.ids) }); est = null; return; }
  try { E.rs.push(G.Hall.sim(E.job, E.seed + E.i)); } catch (e) { postMessage({ k: 'err', id: E.id, err: String(e && e.stack || e) }); est = null; return; }
  E.i++; if (est === E) postMessage({ k: 'prog', id: E.id, ...G.Hall.tally(E.rs, E.job.ids) });
  kick();
}
onmessage = e => { const d = e.data || {};
  if (d.k === 'est') { est = { ...d, i: 0, rs: [], t0: performance.now() }; kick(); }
  else if (d.k === 'run') { runs.push(d); kick(); }
  else if (d.k === 'stop') est = null; };
postMessage({ k: 'ready' });
