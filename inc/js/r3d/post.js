// r3d 합성 (원정 · 길드 공용): 장면 → 깊이 · 노멀 외곽선(물체 색의 어두운 톤 · 꺾인 면은 옅게) → 블룸 → 출력
// lin: 원근 카메라의 깊이를 거리로 펴서 외곽선 문턱을 직교와 같게 (숄더뷰)
import * as THREE from 'three';
import { EffectComposer } from '../../pix3d/lib/postprocessing/EffectComposer.js';
import { RenderPass } from '../../pix3d/lib/postprocessing/RenderPass.js';
import { ShaderPass } from '../../pix3d/lib/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../../pix3d/lib/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../pix3d/lib/postprocessing/OutputPass.js';

// 화면 배율 상한: 휴대폰은 1.5 · 그 밖은 2 (아이폰 3배 화면에서 합성 버퍼가 커져 페이지가 죽던 것)
export const dprCap = () => Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
export function makePost(renderer, scene, cam, { ink = 1, cr = 0.5, bloom = 0.55, lin = false } = {}) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, cam));
  let rtN = null; const normMat = new THREE.MeshNormalMaterial();
const inkPass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tN: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, far: { value: cam.far - cam.near }, cr: { value: cr }, pn: { value: lin ? cam.near : 0 }, pf: { value: cam.far } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse, tN, tD; uniform vec2 px; uniform float far, cr, pn, pf; varying vec2 vUv;
    float D(vec2 u){ float z = texture2D(tD, u).r; return pn > 0. ? pn * pf / (pf - z * (pf - pn)) - pn : z * far; }
    vec3 N(vec2 u){ return texture2D(tN, u).rgb * 2. - 1.; }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv); float d = D(vUv); vec3 n = N(vUv); float sil = 0., cre = 0.;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * .7854; vec2 o = vec2(cos(a), sin(a)) * px; float dd = D(vUv + o) - d;
        sil = max(sil, smoothstep(.12, .3, dd));
        if (abs(dd) < .12) cre = max(cre, smoothstep(.55, .8, 1. - dot(n, N(vUv + o))));
      }
      if (d > far * .999) sil = cre = 0.;
      vec3 ink = c.rgb * vec3(.16, .12, .22) + vec3(.002, .001, .006);
      c.rgb = mix(c.rgb, ink, max(sil, cre * cr));
      gl_FragColor = c;
    }` });
  if (ink > 0) composer.addPass(inkPass);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), bloom, 0.4, 0.9));
  composer.addPass(new OutputPass());
  function resize(w, h, dpr) {
    const CW = Math.round(w * dpr), CH = Math.round(h * dpr);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h);
    rtN?.dispose(); rtN = new THREE.WebGLRenderTarget(CW, CH, { depthTexture: new THREE.DepthTexture(CW, CH) });
    const U = inkPass.uniforms, p = Math.max(1, Math.round(dpr * 1.3)); U.tN.value = rtN.texture; U.tD.value = rtN.depthTexture; U.px.value.set(p / CW, p / CH); U.far.value = cam.far - cam.near; if (lin) { U.pn.value = cam.near; U.pf.value = cam.far; }
  }
  function render(dt) {
    if (ink > 0 && rtN) { scene.overrideMaterial = normMat; const bg = scene.background; scene.background = null; renderer.setClearColor(0x8080ff, 1);
      renderer.setRenderTarget(rtN); renderer.render(scene, cam); renderer.setRenderTarget(null); scene.overrideMaterial = null; scene.background = bg; }
    composer.render(dt);
  }
  return { resize, render };
}
