'use strict';
// 기술 수치표 만들기: node test/gen_skill_nums.js → js/rules/skill_nums.js
// 설명을 손으로 옮기지 않는다. 실제 기술 코드를 돌려 굴린 주사위 · 내성 · 상태를 기록하므로, 코드를 고치면 다시 돌리면 된다.
const fs = require('fs'), vm = require('vm'), path = require('path'); const ROOT = path.join(__dirname, '..');
const LOAD = require('./_load.js');
// 무작위를 고정한다 (장면마다 같은 씨앗에서 — 다시 돌려도 글자 그대로 같은 표가 나오게 · gen_skill_eff.js와 같은 방식)
const M = Object.create(Math); let rs = 1; const seed = n => { rs = n * 7919 >>> 0; };
M.random = () => { rs = (rs + 0x6D2B79F5) >>> 0; let x = rs; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const ctx = { console, Math: M, JSON, Date, btoa, atob }; vm.createContext(ctx);
const lab = fs.readFileSync(ROOT + '/test/party_lab.js', 'utf8');
for (const n of LOAD.NAMES.game) if (n !== 'skill_nums') vm.runInContext(fs.readFileSync(LOAD.jsPath(n), 'utf8'), ctx, { filename: n + '.js' });
const G = ctx.G, D = G.D, GD = G.Guild, F = G.Fantasy, DN = G.Dnd; G.quiet = true; G.Foe.retreatOn = false;
if (G.SkillAI) G.SkillAI.rank = list => list.slice(); // 기록할 때는 AI의 판단을 끈다 (gen_skill_eff.js와 같다): AI는 소마법의 값을 이 표로 매기는데 만드는 동안은 표가 없어 0점 — 값이 낮다고 안 쓰면 수치가 안 잡힌다
const LEVELS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 20];
// 계열 스킬(ln_ — js/rules/lines.js)은 직업 풀에 없다: 그 스킬이 든 계열 빌드의 직업으로 잰다 (2026-11-30 — 전에는 직업을 못 찾아 위저드로 재서, 무기 대신 위저드의 소마법 「서리 광선 1d8 냉기」가 찍혔다)
const classOf = k => { for (const c in D.MPOOL) if (D.MPOOL[c].includes(k)) return c; const L = D.MSKILLS[k]?.lv; if (L && typeof L === 'object') return Object.keys(L)[0]; for (const a in D.ADV) if (D.ADV[a].sig?.includes(k)) return D.ADV[a].base; for (const b of G.Lines?.LIST || []) if (b.core.includes(k)) return b.cls; return null; };
// 무기 표시 (2026-11-30 사용자: 「파이터는 들고있는 무기에 따라 기술수치가 다 달라져야」): 재는 영웅의 무기를 「표시 무기」로 바꿔 든다 — 속성(근접 · 사거리 · 양손 · 숙달)은 그대로, 주사위만 WNdWD · 피해 종류 'W'.
//   굴린 주사위의 면이 WD면 무기에서 온 것: WN개 묶음마다 「1dW」(그 무기의 주사위 한 번 몫 — 대검이면 2d6), 남는 낱개는 「1dw」(그 무기 면의 주사위 하나 — 무술 주사위 · 「무기 주사위 둘」). 읽는 쪽은 G.SkillNum_of가 영웅이 지금 든 무기로 바꾼다
const WN = 7, WD = 97, WT = 'W';
const mark = m => { const S = G.SRD, q = S.WEAPON[S.eq(m).w]; S.WEAPON.gen_mark = { ...q, dn: q.dn ? WN : 0, dd: WD, vd: q.vd ? WD : 0, t: WT }; m.eq.w = 'gen_mark'; }; // S.eq를 먼저 불러 전투 방식의 무기 맞춤을 끝낸 뒤 바꾼다
const wTok = x => { const [n, d] = x.split('d').map(Number); if (d !== WD) return x; const a = Math.floor(n / WN), b = n % WN; return [a ? `${a}dW` : '', b ? `${b}dw` : ''].filter(Boolean).join(' + '); };
// 장면: one = 적 하나 · many = 적 다섯 · crowd = 적 아홉 (넓은 범위 주문은 「적 수 > 휘말리는 아군 × 2」일 때만 쓴다 — srd.js AREA.aim) · humanoid · undead = 그 종류의 적 하나 (인간형 포박 · 언데드 퇴치). 앞 장면에서 아무것도 안 잡혔을 때만 다음 장면
//   같은 주사위를 여러 번 굴리면 「N×」로 적되 many만 뺀다 (대상마다 굴린 것이라) — crowd까지 오는 것은 한 번 굴려 모두에게 주는 넓은 주문이라 그대로 적는다 (유성 폭풍 2×20d6)
const SCENES = ['one', 'many', 'crowd', 'humanoid', 'undead'], SPOTS = { many: [[1, 0], [1, 1], [2, 1], [3, 0], [2, -1]], crowd: [[1, 0], [1, 1], [2, 1], [3, 0], [2, -1], [1, -1], [2, 0], [3, 1], [3, -1]] };
function fixture(cls, lv, sc, k) {
  seed(1); G.newState(); const f = G.S.w.fantasy, L = GD.leader(f); f.leaderNew = false; f.autoTr = false; f.autoParty = false; L.lv = lv; const c = GD.make(f, cls, { lv }), o2 = GD.make(f, 'dragoon', { lv }); seed(2); c.opts = G.Opt.roll(c); for (const g in c.opts) if (c.opts[g].includes(k)) c.opts[g] = [k, ...c.opts[g].filter(q => q !== k)]; mark(c); /* 선택 기능(전투 방식 · 계약 · 메타매직)의 차례를 여기서 굴려 둔다 — 레벨마다 같은 차례 (그냥 두면 처음 쓰일 때 굴려 레벨마다 무기 · 메타매직이 바뀐다) · 재는 기술이 선택 기능이면 맨 앞 */ f.mercs.push(c, o2); f.lineup = [c.uid, o2.uid]; F.syncAllies(f); f.frontLock = Object.keys(D.F.factions).find(k => k !== 'swamp'); f.floor = f.maxFloor = f.checkpoint = f.start = 6; f.town = true; f.townT = 99; G.Exp.depart(f, F.rt(f));
  const rt = F.rt(f), m = rt.map, best = m.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)), a = rt.party.find(p => p.merc === c), others = rt.party.filter(p => p !== a); rt.mons = []; rt.chests = []; rt.seen.fill(1); a.x = best.cx; a.y = best.cy; others.forEach((p, i) => { p.x = best.cx - 1 - i; p.y = best.cy; }); others[0].hp = others[0].max * 0.3; a.hp = a.max * 0.3;
  const band = D.F.bands[F.band(6)].mons, ds = SPOTS[sc] || [[1, 0]]; ds.forEach(([x, y], i) => F.spawnMon(rt, 6, band[i % band.length], best.cx + x, best.cy + y, false, { aggro: true, spotted: true, major: true, hp: 1e7, max: 1e7 })); if (sc === 'humanoid' || sc === 'undead') rt.mons.forEach(o => { o.ty = sc; if (o.stat) o.stat = { ...o.stat, ty: sc }; }); F.refreshEnts(rt); rt.turn = { map: m, round: 1, order: [], i: 0, cur: a, ph: 'wait', t: 1, low: 1, downs: 0 };
  return { f, rt, a };
}
const d0 = DN.dice, s0 = DN.saveRoll, g0 = DN.give, d20 = DN.d20, h0 = F.hurt, act0 = GD.active; let rec = null;
DN.dice = (n, d) => { if (rec && n > 0 && d > 0) rec.dice.push(`${n}d${d}`); return n * (d + 1) / 2; };
DN.d20 = () => 17;
DN.saveRoll = function (tg, k, dc) { if (rec && tg.kind === 'mon') { rec.sv = rec.sv || k; return false; } return s0.apply(this, arguments); };
DN.give = function (rt, e, k) { if (rec && e.kind === 'mon') rec.c.add(k); return g0.apply(this, arguments); };
F.hurt = function (f, rt, m, dmg, src, by) { if (rec && m.kind === 'mon' && G.Foe.dtype) rec.t = rec.t || G.Foe.dtype; return h0.apply(this, arguments); };
function once(k, cls, lv, sc) {
  let X; try { X = fixture(cls, lv, sc, k); } catch (e) { return null; } const { f, rt, a } = X, S = G.Skill.SK[k]; GD.active = () => [k]; rec = { dice: [], sv: null, c: new Set(), t: null };
  try { const seen = rt.mons.slice(); a.lastBonus = null; a.slotUsed = false; G.Skill.tick(f, rt, a, 0, seen, 'free'); G.Skill.tick(f, rt, a, 0, seen); a.slotUsed = false; G.Skill.tick(f, rt, a, 0, seen, true); if (S?.rider && seen[0]) { a.lastBonus = null; a.slotUsed = false; a.lastHitSk = null; G.Skill.onHit(f, rt, a, seen[0]); } } catch (e) { rec.err = e.message; }
  const r = rec; rec = null; GD.active = act0; return r;
}
const out = {}; let n = 0; const none = [];
for (const k of Object.keys(G.Skill.SK)) {
  const L0 = D.MSKILLS[k]?.lv, S = G.Skill.SK[k], classes = L0 && typeof L0 === 'object' ? Object.keys(L0) : [classOf(k) || 'archmage'], per = {};
  for (const cls of classes) {
    const entries = []; let last = ''; const min = GD.skLv(cls, k);
    for (const lv of LEVELS) { if (lv < min) continue; let i = 0, r = once(k, cls, lv, SCENES[0]); while ((!r || (!r.dice.length && !r.sv && !r.c.size)) && ++i < SCENES.length) r = once(k, cls, lv, SCENES[i]) || r; if (!r) continue; const many = SCENES[i] === 'many'; const cnt = {}; for (const x of r.dice.map(wTok)) cnt[x] = (cnt[x] || 0) + 1; const dice = Object.entries(cnt).map(([x, c]) => (c > 1 && !many && !S.heal ? `${c}×${x}` : x)).join(' + '), e = {}; if (dice) e.d = dice; if (r.t) e.t = r.t; if (r.sv) e.sv = r.sv; if (r.c.size) e.c = [...r.c]; const j = JSON.stringify(e); if (j !== '{}' && j !== last) { entries.push([lv, e]); last = j; } }
    if (entries.length) per[cls] = entries;
  }
  const vals = Object.values(per); if (!vals.length) { none.push(k); continue; } n++; const same = vals.every(v => JSON.stringify(v) === JSON.stringify(vals[0])) && vals.length === classes.length; out[k] = same ? { '*': vals[0] } : per;
}
fs.writeFileSync(LOAD.jsPath('skill_nums'), `'use strict';\n// test/gen_skill_nums.js가 만든다. 손으로 고치지 않는다. { 기술: { 직업 또는 *: [[레벨부터, { d: 주사위, t: 피해 종류, sv: 내성, c: 상태 }]] } }. 고정 수정치는 들어 있지 않다\n// 무기에서 온 수치는 표시만 해 둔다 (2026-11-30): 주사위 「NdW」 = 그 영웅이 든 무기의 주사위 N번 몫 · 「Ndw」 = 그 무기 주사위 면으로 N개 · t 'W' = 그 무기의 피해 종류. 화면 · AI는 G.SkillNum_of(k, 영웅)로 읽는다 — 지금 든 무기(G.Dnd.gearWeapon)로 바꿔 준다\nG.SkillNum = ${JSON.stringify(out)};\nG.SkillNum_at = (k, cls, lv) => { const P = G.SkillNum[k]; if (!P) return null; const L = P['*'] || P[cls] || Object.values(P)[0]; let e = L[0][1]; for (const q of L) if (q[0] <= lv) e = q[1]; return e; };\nG.SkillNum_of = (k, m) => { const e = G.SkillNum_at(k, m.cls, m.lv); if (!e || !(e.t === 'W' || /d[Ww]/.test(e.d || ''))) return e; const w = G.Dnd.gearWeapon(m), o = { ...e }; if (e.d) o.d = e.d.replace(/(\\d+)d([Ww])/g, (_, n, c) => \`\${c === 'W' ? n * w.n : n}d\${w.d}\`); if (e.t === 'W') o.t = w.t; return o; };\n`);
console.log(`수치 있음 ${n} · 없음 ${none.length}`);
for (const k of ['sr_fireball', 'sr_mm', 'sr_mhw', 'sr_rof', 'sr_hword', 'sr_meteor', 'sr_smite', 'sr_hold', 'sr_cleave', 'ln_carve']) console.log(k, JSON.stringify(out[k])?.slice(0, 220));
