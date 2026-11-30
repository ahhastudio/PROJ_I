'use strict';
// 방 표지 픽셀 그림 (2026-11-30 사용자: 「방 간단하게 표시한 상자아이콘같은거 … 그래픽 톤좀 맞춰 픽셀로」): 문 표지 · 지도 · 층 목록이 같이 쓴다
// - 글자 격자 + 팔레트 (k = 1px 검은 외곽선) → 작은 캔버스 한 번 → 정수 배율로만 (흐리지 않게 — CSS image-rendering: pixelated)
// - ROOMPX.html(이름, 배율, 재질) → <img> · ROOMPX.draw(캔버스 2d, 이름, x, y, 배율, 재질) · ROOMPX.size(이름) → [w, h]
const ROOMPX = (() => {
  const PAL = { k: '#1a0e08', y: '#ffd45a', Y: '#e09a2a', o: '#a0601a', W: '#fff3b8', w: '#efe3c8', v: '#b7a888', r: '#ff4a32', R: '#a8281a', s: '#eef1f6', S: '#9aa3b2', b: '#8a5a2c', a: '#c08a4a', c: '#5e3a1a', d: '#2a1a10', t: '#c9b27a', T: '#8a7448' };
  // 재질 (상자): a 뚜껑 빛 · b 몸 · c 그늘 · m 자물쇠
  const MAT = { wood: { a: '#c08a4a', b: '#8a5a2c', c: '#5e3a1a', m: '#ffd45a' }, silver: { a: '#f4f6fa', b: '#b9c0cc', c: '#6f7888', m: '#ffd45a' }, gold: { a: '#fff3b8', b: '#ffcf4a', c: '#b8761a', m: '#e9603f' }, dim: { y: '#b8aa8c', Y: '#8a7c62' } };
  const G = {
    coin: ['...kkkkk...', '..kWWWyyk..', '.kWWyyyyYk.', 'kWyyoooyyYk', 'kWyoyyyoyYk', 'kyyoyyyoyYk', 'kyyoyyyoYYk', 'kyyyoooyYYk', '.kyyyyyYYk.', '..kYYYYYk..', '...kkkkk...'],
    chest: ['.kkkkkkkkk.', 'kaaaaaaaaak', 'kbbbbbbbbbk', 'kccccmcccck', 'kkkkmmmkkkk', 'kbbbmkmbbbk', 'kbbbbmbbbbk', 'kbbbbbbbbbk', 'kccccccccck', '.kkkkkkkkk.'],
    crown: ['.k...k...k.', 'kyk.kyk.kyk', 'kyykyWykyyk', 'kyWyyyyyyyk', 'kyyryyyryyk', 'kyyyyyyyyyk', 'kYYYYYYYYYk', 'kkkkkkkkkkk'],
    skull: ['.kkkkkkk.', 'kwwwwwwwk', 'kwwwwwwvk', 'kwkkwkkvk', 'kwkkwkkvk', 'kwwwkwwvk', '.kwwwwvk.', '.kwkwkvk.', '..kkkkk..'],
    ask: ['..kkkkk..', '.kyyyyyk.', 'kyykkkyyk', 'kyk...kyk', 'kkk..kyyk', '....kyyk.', '...kyyk..', '...kyk...', '...kkk...', '...kyk...', '...kkk...'],
    tent: ['.....k.....', '....ktk....', '...kttTk...', '..kttTTTk..', '.kttTkTTTk.', 'kttTkdkTTTk', 'ktTkdddkTTk', 'kkkkkkkkkkk'],
    sack: ['..kk...kk..', '...kkkkk...', '....kyk....', '..kkbbbkk..', '.kbbbbbbbk.', 'kbabbkbbbbk', 'kbabkykbbbk', 'kbbbbkbbbck', 'kbbbbbbbcck', '.kccccccck.', '..kkkkkkk..'],
    swords: ['kk.......kk', 'ksk.....ksk', '.ksk...ksk.', '..ksk.ksk..', '...kskSk...', '....kSk....', '...kSkSk...', '.kkSk.kSkk.', 'kbkk...kkbk', 'kbk.....kbk', 'kk.......kk'],
    bang: ['kkkk', 'kyYk', 'kyYk', 'kyYk', 'kyYk', 'kyYk', 'kkkk', '....', 'kkkk', 'kyYk', 'kkkk'],
    down: ['kkkkkkkkk', 'kyyyyyyYk', '.kyyyyYk.', '..kyyYk..', '...kYk...', '....k....'],
    door: ['..kkkkk..', '.kbabcbk.', 'kbbabcbbk', 'kbbabcbbk', 'kbbabcbbk', 'kbbabcyyk', 'kbbabcbbk', 'kbbabcbbk', 'kbbabcbbk', 'kkkkkkkkk'],
    pin: ['..kkkkk..', '.krrrrrk.', 'krrwwwrRk', 'krwwwwwRk', 'krwwwwwRk', 'krrwwwrRk', '.krrrrRk.', '.kRrrRRk.', '..kRRRk..', '..kRRRk..', '...kRk...', '....k....'],
  };
  const cache = new Map();
  function cv(n, v) {
    const key = n + '|' + (v || ''); if (cache.has(key)) return cache.get(key);
    const rows = G[n] || G.ask, P = { ...PAL, ...(MAT[v] || {}) }, c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
    const x = c.getContext('2d'); rows.forEach((r, j) => [...r].forEach((ch, i) => { if (P[ch]) { x.fillStyle = P[ch]; x.fillRect(i, j, 1, 1); } }));
    const o = { c, url: c.toDataURL() }; cache.set(key, o); return o;
  }
  const size = n => [(G[n] || G.ask)[0].length, (G[n] || G.ask).length];
  const html = (n, k = 2, v = '', cls = '') => { const [w, h] = size(n); return `<img class="spr${cls ? ' ' + cls : ''}" src="${cv(n, v).url}" width="${w * k}" height="${h * k}" alt="">`; };
  function draw(x, n, X, Y, k = 2, v = '') { const [w, h] = size(n), s = x.imageSmoothingEnabled; x.imageSmoothingEnabled = false; x.drawImage(cv(n, v).c, Math.round(X), Math.round(Y), w * k, h * k); x.imageSmoothingEnabled = s; }
  return { html, draw, size, has: n => !!G[n] };
})();
