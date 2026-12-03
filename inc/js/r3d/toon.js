// r3d 툰 재질 (pix3d/toon_main.js에서 옮김): 램버트가 모은 빛을 알베도로 나눠 조도만 BAND 단계로 끊고, 어두운 단은 남보라로 색을 튼다.
// 캐릭터(char)는 방 조명과 무관한 키 라이트 + 횃불 쪽 가장자리 빛. 던전 재질은 우리 색으로 다시 칠한다(Quaternius 재질은 단색).
import * as THREE from 'three';

const Q = new URLSearchParams(location.search), num0 = (k, d) => Q.has(k) ? +Q.get(k) : d;
export const BAND = num0('band', 3), SHADE = num0('shade', 1), RIM = num0('rim', 1), RECOL = Q.get('recol') !== '0';
const SHC = new THREE.Color(0.42, 0.5, 1.0).lerp(new THREE.Color(1, 1, 1), 1 - SHADE);
const KEYC = new THREE.Color(0.75, 0.72, 0.85).multiplyScalar(num0('key', 1.35));
// 가장 어두운 단의 바닥 (0~1, 감마 공간): 빛이 안 닿는 곳도 이만큼은 보인다 — ?lift= (예전 0.15)
const MIN_Q = num0('lift', 0.55);
export const v3 = c => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;

export function toon(mat, char) {
  const B = BAND.toFixed(1), prev = mat.onBeforeCompile, LIFT = MIN_Q.toFixed(2), LIFT_C = Math.min(0.9, MIN_Q + 0.12).toFixed(2);
  mat.onBeforeCompile = sh => {
    prev?.call(mat, sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
    { vec3 dc = max(diffuseColor.rgb, vec3(1e-3)), irr = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / dc;
      ${char ? `irr += ${v3(KEYC)} * (.35 + max(dot(normal, normalize(vec3(-.45, .6, .65))), 0.));` : ''}
      float L = max(irr.r, max(irr.g, irr.b)); vec3 hue = L > 1e-4 ? irr / L : vec3(1.);
      float g = pow(L, 1. / 2.2), q = g;
      ${BAND > 0 ? `{ float x = g * ${B}, w = fwidth(x) * .75; q = (floor(x) + smoothstep(.5 - w, .5 + w, fract(x))) / ${B}; q = max(q, ${char ? LIFT_C : LIFT}); }` : ''}
      vec3 tint = mix(${v3(SHC)}, vec3(1.), smoothstep(.15, .75, q));
      reflectedLight.directDiffuse = dc * hue * tint * pow(q, 2.2) + dc * ${v3(SHC)} * .035;
      reflectedLight.indirectDiffuse = vec3(0.);
      ${char ? `{ float rim = 1. - max(normal.z, 0.), side = dot(normalize(normal.xy + 1e-4), normalize(vec2(-.55, .83)));
        reflectedLight.directDiffuse += vec3(1., .72, .42) * ${(0.55 * RIM).toFixed(2)} * smoothstep(.52, .58, rim) * smoothstep(-.1, .3, side) * (.4 + .6 * dc / max(max(dc.r, dc.g), dc.b)); }` : ''} }`);
  };
  const k0 = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => 'toon' + char + (k0 ? k0() : '');
  return mat;
}

// 우리 색: 차가운 청회색 돌 · 남색 바닥 · 붉은 갈색 나무 · 놋쇠 (횃불 주황과 보색)
const RECOLOR = { Wall_Dark: 0x5a6878, Wall_Medium: 0x4e5a6a, Wall_Highlights: 0x748690, Grey_Floor: 0x58627c, DarkGrey_Floor: 0x40455c, Marble: 0x8e94a8, Statue: 0x6a7080,
  Wood: 0x8a4e30, DarkWood: 0x56302a, LightWood: 0xa86a3a, Metal: 0x4c526a, DarkMetal: 0x2c2e3e, Iron: 0x5a3a36, Steel: 0x9aa4b8, LightSteel: 0xb8c2d4, DarkSteel: 0x6a6a68,
  Gold: 0xe0aa44, Bag: 0x9a7048, Thread: 0x3a4a9a, Main: 0xa83a40, Bone: 0xe8d8b4, Ceramic: 0x8a5a44, Cobweb: 0xd8dce8, Bars: 0x9aa0b4 };
const conv = new Map();
// 던전 조각 재질 → 툰 램버트 (원본 재질마다 하나, 공유). torch: 스스로 빛나는 불꽃
export function roomMat(s, torch) {
  const key = s.uuid + !!torch; if (conv.has(key)) return conv.get(key);
  const nm = (s.name || '').replace(/\.\d+$/, ''), col = RECOL && RECOLOR[nm] != null ? new THREE.Color(RECOLOR[nm]) : s.color.clone().multiplyScalar(RECOL ? 1.6 : 1);
  const t = toon(new THREE.MeshLambertMaterial({ color: col, map: s.map, transparent: s.transparent, alphaTest: s.alphaTest, side: s.side }), false);
  if (torch || nm === 'Fire') { t.emissive = new THREE.Color(0xff9a3a); t.emissiveIntensity = 2.6; }
  conv.set(key, t); return t;
}
