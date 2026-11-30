'use strict';
// 직업 · 종족 시너지 (화면 없이, 2026-11-29 사용자: 「직업 종족 시너지를 만들어볼까해」 · 조합은 길드 편성에서 맞춘다 — A안)
// 직업은 계열 넷으로 묶는다 (무예 · 신성 · 비전 · 야생). 살아 있는 영웅 수가 단계(2 · 3명)에 닿으면 그 계열 영웅에게 수치가 붙는다.
// 종족은 고용 때 아홉 중 무작위라 둘은 저절로 겹친다 (다섯 명이면 약 74%) — 종족은 3명부터.
// 붙는 수치는 엔진의 잠깐 효과(e.bf)와 같은 키: hit 명중 · ac 방어 · dmgB 피해 · dcB 주문 DC · save 내성 · moveK 이동 배율. 전투가 시작될 때마다 다시 센다 (그 사이 쓰러진 사람은 빠진다).
G.Syn = (() => {
  const LINE = {
    martial: { n: '무예', cls: ['dragoon', 'barbarian', 'monk', 'rogue'], at: [[2, { dmgB: 2 }], [3, { dmgB: 4, hit: 1 }]] },
    divine: { n: '신성', cls: ['cleric', 'paladin'], at: [[2, { save: 2 }], [3, { save: 3, ac: 1 }]] },
    arcane: { n: '비전', cls: ['mage', 'archmage', 'warlock', 'bard'], at: [[2, { dcB: 1 }], [3, { dcB: 2, hit: 1 }]] },
    primal: { n: '야생', cls: ['archer', 'scout'], at: [[2, { hit: 1 }], [3, { hit: 2, moveK: 0.2 }]] },
  };
  const RACE = {
    human: { at: [[3, { hit: 1, save: 1 }]] }, elf: { at: [[3, { hit: 2 }]] }, dwarf: { at: [[3, { ac: 1, save: 1 }]] },
    halfling: { at: [[3, { ac: 2 }]] }, gnome: { at: [[3, { save: 2 }]] }, dragonborn: { at: [[3, { dmgB: 2 }]] },
    tiefling: { at: [[3, { dcB: 1, dmgB: 1 }]] }, orc: { at: [[3, { dmgB: 3 }]] }, goliath: { at: [[3, { ac: 1, dmgB: 1 }]] },
  };
  const KN = { hit: '명중', ac: 'AC', dmgB: '피해', dcB: 'DC', save: '내성', moveK: '이동' };
  const lineOf = m => Object.keys(LINE).find(k => LINE[k].cls.includes(m?.cls)) || null;
  const raceOf = m => (m ? G.Res.species(m) : null);
  // 목록: ms = 영웅(merc)들 → [{ k, kind, n, cnt, at, tier(켜진 단계 0~), fx(켜진 수치) }] — 센 것이 있는 줄만, 켜진 것 · 많은 것 먼저
  function list(ms) {
    const out = [], add = (kind, k, def, n, cnt) => { if (!cnt) return; let tier = -1; def.at.forEach(([c], i) => { if (cnt >= c) tier = i; }); out.push({ k, kind, n, cnt, at: def.at.map(a => a[0]), tier, fx: tier >= 0 ? def.at[tier][1] : null }); };
    for (const k in LINE) add('line', k, LINE[k], LINE[k].n, ms.filter(m => lineOf(m) === k).length);
    for (const k in RACE) add('race', k, RACE[k], G.SRD?.SPECIES?.[k]?.n || k, ms.filter(m => raceOf(m) === k).length);
    return out.sort((a, b) => (b.tier >= 0) - (a.tier >= 0) || b.cnt - a.cnt);
  }
  // 한 영웅에게 붙는 수치 (켜진 계열 · 종족 합)
  function fxOf(m, L) { const o = {}; for (const s of L) if (s.fx && (s.kind === 'line' ? lineOf(m) === s.k : raceOf(m) === s.k)) for (const k in s.fx) o[k] = (o[k] || 0) + s.fx[k]; return o; }
  const fxTxt = fx => Object.entries(fx || {}).map(([k, v]) => `${KN[k] || k} +${k === 'moveK' ? `${Math.round(v * 100)}%` : v}`).join(' · ');
  // 전투 시작: 살아 있는 영웅만 세어 bf.syn을 새로 단다
  function apply(rt) {
    const ps = (rt?.party || []).filter(p => p.merc && !p.dead && (p.hp > 0 || p.door)), L = list(ps.map(p => p.merc));
    for (const p of rt?.party || []) { if (!p.merc) continue; const fx = ps.includes(p) ? fxOf(p.merc, L) : {}; if (Object.keys(fx).length) (p.bf = p.bf || {}).syn = Object.assign({ until: Infinity }, fx); else if (p.bf) delete p.bf.syn; }
    return L;
  }
  return { LINE, RACE, lineOf, raceOf, list, fxOf, fxTxt, apply };
})();
