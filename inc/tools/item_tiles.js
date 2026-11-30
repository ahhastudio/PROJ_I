// 장비 그림 복사: node tools/item_tiles.js <rltiles/item 경로>
// js/render/itemtile.js에 적힌 DCSS 물건 타일(CC0)을 assets/dcss/i/<경로의 / → _>.png로 복사한다.
const fs = require('fs'), path = require('path');
const SRC = process.argv[2] || '/mnt/d/PROJ_D/crawl/crawl-ref/source/rltiles/item';
const OUT = path.join(__dirname, '..', 'assets', 'dcss', 'i');
const IT = require('../js/render/itemtile.js');
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
let n = 0; for (const p of IT.ALL()) { const s = path.join(SRC, p + '.png'); if (!fs.existsSync(s)) { console.log('없음:', p); continue; } fs.copyFileSync(s, path.join(OUT, p.replace(/\//g, '_') + '.png')); n++; }
console.log(`복사 ${n}`);
