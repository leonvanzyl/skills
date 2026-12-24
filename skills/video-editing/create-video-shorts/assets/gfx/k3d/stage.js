/* K3D stage - the shared Three.js renderer for every 3D beat (the pro-edit K3D kit).
   One WebGL canvas per graphic, TRANSPARENT over the page's HTML graphite stage (ground gradient, beams, azure horizon
   wave), under the page's vignette and every 2D card. Look: studio PMREM environment (dark room + soft strips) that
   slowly turns (specular sweep), warm key + cool rim + hemisphere fill, soft VSM shadows on a shadow-catcher floor,
   GTAO contact occlusion (also on the transparent floor: it darkens the stage under objects), a silhouette halo pass
   (soft coloured rim glow behind dark objects, explainer-broll's "rim halo"), bloom only on emissives (HDR > 1),
   and a faithful tone curve (identity below 0.62, soft shoulder above: design-system colours and real screen
   footage stay exact; highlights roll off).

   Usage (page module):
     import { createStage, THREE } from './assets/k3d/stage.js';
     const S = createStage({ fov: 30 });           // canvas #k3d inserted before #vignette (or o.canvas)
     S.scene.add(myGroup);  S.onFrame((t) => { ...animate from t... });
     S.ready(promise) ...;  S.start();             // resolves window.__hf.buildReady.k3d, hooks CFG_RENDER + hf-seek
   Time: the engine's CFG_RENDER(t) (beat-relative seconds) drives S.render(t); hf-seek waits for async screen frames. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export { THREE };

/* ---------- the tone curve (shared with screen.js: screens pre-apply the inverse so footage shows exactly) ---------- */
export const KNEE = 0.62;
export const GLSL_CURVE = /* glsl */`
float k3dCurve1(float x){ float k=${KNEE.toFixed(3)}; return x<=k? x : k+(1.0-k)*(1.0-exp(-(x-k)/(1.0-k))); }
vec3 k3dCurve(vec3 c){ return vec3(k3dCurve1(c.r),k3dCurve1(c.g),k3dCurve1(c.b)); }
float k3dInv1(float y){ float k=${KNEE.toFixed(3)}; y=min(y,0.995); return y<=k? y : k-(1.0-k)*log(1.0-(y-k)/(1.0-k)); }
vec3 k3dInv(vec3 c){ return vec3(k3dInv1(c.r),k3dInv1(c.g),k3dInv1(c.b)); }
vec3 k3dSRGB(vec3 c){ c=max(c,vec3(0.)); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-0.055, step(vec3(0.0031308),c)); }
`;

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, exposure: { value: 1.0 }, sat: { value: 1.0 }, tWide: { value: null }, tTight: { value: null }, hWide: { value: 0 }, hTight: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: GLSL_CURVE + /* glsl */`
uniform sampler2D tDiffuse, tWide, tTight; uniform float exposure, sat, hWide, hTight; varying vec2 vUv;
vec3 grade(vec3 c){ c*=exposure; float l=dot(c,vec3(0.2126,0.7152,0.0722)); c=mix(vec3(l),c,sat); return k3dSRGB(k3dCurve(c)); }
void main(){
  vec4 s=texture2D(tDiffuse,vUv); float a=clamp(s.a,0.0,1.0); vec3 o;
  if(a>0.002 && a<0.998){ vec3 c=min(s.rgb/a,vec3(8.0)); o=grade(c)*a; }   // anti-aliased edges / glass / shadows: grade unpremultiplied
  else o=grade(s.rgb);                                                      // opaque, or pure glow over the stage (additive)
  // the halo composites BEHIND the object here (not before the grade: un-premultiplying a half-covered edge pixel lost its share of
  // the glow = a dark 1 px outline round bright objects)
  if(a<0.998 && hWide+hTight>0.0) o+=grade(texture2D(tWide,vUv).rgb*hWide+texture2D(tTight,vUv).rgb*hTight)*(1.0-a);
  gl_FragColor=vec4(o,a);
}`,
};

/* ---------- halo pass: a soft coloured glow around the silhouettes of objects with userData.halo (explainer-broll's
   silhouette bloom: a wide aura + a tight rim), drawn only where the stage shows through (behind the object) ---------- */
class HaloPass extends Pass {
  constructor(scene, camera, o = {}) {
    super();
    this.scene = scene; this.camera = camera; this.needsSwap = true;
    this.wide = o.wide ?? 0.6; this.tight = o.tight ?? 0.55; this.scaleDown = o.scaleDown ?? 0.5;
    this.dpr = o.dpr ?? 1; this.wideSigma = o.wideSigma ?? 30; this.tightSigma = o.tightSigma ?? 9;   // layout px (CSS blur radii)
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.rtMask = rt(); this.rtA = rt(); this.rtB = rt(); this.rtWide = rt(); this.rtTight = rt();
    this.flat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.black = new THREE.MeshBasicMaterial({ color: 0x000000, colorWrite: true });
    this.blur = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() }, sigma: { value: 6 } },
      vertexShader: GradeShader.vertexShader,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 dir; uniform float sigma; varying vec2 vUv;
        void main(){ vec4 acc=vec4(0.); float wsum=0.; for(int i=-24;i<=24;i++){ float x=float(i)*2.5/24.0; float w=exp(-0.5*x*x);
          acc+=texture2D(tDiffuse,vUv+dir*x*sigma)*w; wsum+=w; } gl_FragColor=acc/wsum; }`,
    });
    this.comp = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tWide: { value: null }, tTight: { value: null }, tMask: { value: null }, wide: { value: 0.6 }, tight: { value: 0.55 } },
      vertexShader: GradeShader.vertexShader,
      fragmentShader: `uniform sampler2D tDiffuse,tWide,tTight,tMask; uniform float wide,tight; varying vec2 vUv;
        void main(){ vec4 s=texture2D(tDiffuse,vUv);
          s.rgb=min(max(s.rgb,vec3(0.0)),vec3(12.0));               // firefly clamp + NaN guard (max/min drop NaN on D3D/ANGLE)
          s.a=min(max(s.a,0.0),1.0);
          vec3 h=texture2D(tWide,vUv).rgb*wide+texture2D(tTight,vUv).rgb*tight;
          float behind=1.0-clamp(s.a,0.0,1.0);
          gl_FragColor=vec4(s.rgb+h*behind, s.a); }`,
    });
    this.fsq = new FullScreenQuad(null);
  }
  setSize(w, h) {
    const W = Math.max(4, Math.round(w * this.scaleDown)), H = Math.max(4, Math.round(h * this.scaleDown));
    for (const r of [this.rtMask, this.rtA, this.rtB, this.rtWide, this.rtTight]) r.setSize(W, H);
    this.px = new THREE.Vector2(1 / W, 1 / H);
  }
  render(renderer, writeBuffer, readBuffer) {
    const objs = []; let any = false;
    if (this.off) { this._copy(renderer, writeBuffer, readBuffer, null); return; }
    this.scene.traverse((o) => { if (o.isMesh) objs.push(o); });
    // mask: halo objects in their halo colour, every other mesh black (occludes), nothing else
    const saved = new Map(); const savedBg = this.scene.background, savedEnv = this.scene.environment;
    this.scene.background = null;
    for (const m of objs) {
      let h = null, p = m; while (p) { if (p.userData && p.userData.halo != null) { h = p.userData.halo; break; } p = p.parent; }
      saved.set(m, [m.material, m.visible]);
      if (m.userData.noAO || (m.material && m.material.transparent && !h)) { m.visible = false; continue; }
      if (h && (h.a ?? 1) > 0.001) { any = true; const c = new THREE.Color(h.color ?? h); const k = (h.a ?? 1); m.material = this._mat(c.r * k, c.g * k, c.b * k); }
      else m.material = this.black;
    }
    if (any) {
      const oc = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha();
      renderer.setRenderTarget(this.rtMask); renderer.setClearColor(0x000000, 0); renderer.clear();
      renderer.render(this.scene, this.camera);
      renderer.setClearColor(oc, oa);
    }
    for (const [m, [mat, vis]] of saved) { m.material = mat; m.visible = vis; }
    this.scene.background = savedBg; this.scene.environment = savedEnv;
    if (!any || this.off) { this._copy(renderer, writeBuffer, readBuffer, null); return; }
    const blur2 = (src, dst, sig) => {
      this.fsq.material = this.blur; this.blur.uniforms.sigma.value = sig;
      this.blur.uniforms.tDiffuse.value = src.texture; this.blur.uniforms.dir.value.set(this.px.x, 0);
      renderer.setRenderTarget(this.rtA); renderer.clear(); this.fsq.render(renderer);
      this.blur.uniforms.tDiffuse.value = this.rtA.texture; this.blur.uniforms.dir.value.set(0, this.px.y);
      renderer.setRenderTarget(dst); renderer.clear(); this.fsq.render(renderer);
    };
    blur2(this.rtMask, this.rtWide, this.wideSigma * this.dpr * this.scaleDown);    // the aura
    blur2(this.rtMask, this.rtTight, this.tightSigma * this.dpr * this.scaleDown);  // the rim
    this._copy(renderer, writeBuffer, readBuffer, true);
  }
  _mat(r, g, b) { const k = `${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)}`; this._mats = this._mats || {}; return this._mats[k] || (this._mats[k] = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) })); }
  _copy(renderer, writeBuffer, readBuffer, halo) {
    const u = this.comp.uniforms;
    u.tDiffuse.value = readBuffer.texture; u.tWide.value = this.rtWide.texture; u.tTight.value = this.rtTight.texture;
    u.wide.value = halo && !this.grade ? this.wide : 0; u.tight.value = halo && !this.grade ? this.tight : 0;
    if (this.grade) { const g = this.grade.uniforms; g.tWide.value = this.rtWide.texture; g.tTight.value = this.rtTight.texture; g.hWide.value = halo ? this.wide : 0; g.hTight.value = halo ? this.tight : 0; }
    this.fsq.material = this.comp;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.fsq.render(renderer);
  }
}

/* ---------- studio environment: a dark room with soft strip lights (crisp, premium reflections) ---------- */
export function studioEnvironment(renderer, o = {}) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: o.wall ?? 0x16171a, side: THREE.BackSide }));
  room.position.y = 4; env.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: o.floor ?? 0x0c0d0f }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.99; env.add(floor);
  const strip = (w, h, color, k, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); env.add(m); return m;
  };
  // big soft top box, warm key strip (front-left), cool rim strips (back-right), a faint floor bounce card
  strip(7, 4, 0xffffff, o.top ?? 3.2, [0, 9.5, 0], [0, 0, 0]);
  strip(1.4, 7, 0xffe0c2, o.key ?? 6.0, [-8.5, 4, 5], [0, 1, 0]);
  strip(1.0, 7, 0xbfdcff, o.rim ?? 5.0, [8.5, 4, -5], [0, 1, 0]);
  strip(0.6, 6, 0xd8e8ff, o.rim2 ?? 3.0, [3, 4, -9.5], [0, 1, 0]);
  strip(6, 1.2, 0xffffff, o.bounce ?? 0.6, [0, -1.5, 8], [0, 1, 0]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.02);
  pmrem.dispose();
  return rt.texture;
}

/* ---------- the stage ---------- */
export function createStage(o = {}) {
  // canvas size in layout px: o.w x o.h, else the page's #root (a short: 1080 x 1920)
  const root0 = document.getElementById('root');
  const W = o.w || (root0 && root0.offsetWidth) || 1080, H = o.h || (root0 && root0.offsetHeight) || 1920;
  const dpr = o.dpr || Math.min(2, window.devicePixelRatio || 1);
  let canvas = o.canvas;
  if (typeof canvas === 'string') canvas = document.getElementById(canvas);
  if (!canvas) {
    canvas = document.createElement('canvas'); canvas.id = o.id || 'k3d';
    Object.assign(canvas.style, { position: 'absolute', left: '0px', top: '0px', width: W + 'px', height: H + 'px', zIndex: o.z ?? 1, pointerEvents: 'none' });
    const root = document.getElementById('root') || document.body;
    const before = o.before ? document.getElementById(o.before) : document.getElementById('vignette');
    if (before && before.parentNode === root) root.insertBefore(canvas, before); else root.appendChild(canvas);
  }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NoToneMapping;          // the grade pass does it
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = o.shadows !== false;
  renderer.shadowMap.type = (o.shadowType || 'vsm') === 'pcf' ? THREE.PCFShadowMap : THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(o.fov || 30, W / H, o.near || 0.05, o.far || 120);
  // o.anchor = [x, y] layout px: where the camera's look-at point lands on the canvas (an off-centre principal point via
  // setViewOffset; fov stays the canvas's own vertical fov). A short's split puts it at [540, 470], a full visual at [540, 720].
  const anchor = o.anchor || [W / 2, H / 2];
  if (o.anchor) camera.setViewOffset(W, H, W / 2 - anchor[0], H / 2 - anchor[1], W, H);
  camera.position.set(0, 1.6, 6); camera.lookAt(0, 0.6, 0);

  // environment: studio strips (default) or none
  if (o.env !== false) {
    scene.environment = studioEnvironment(renderer, o.envOpts || {});
    scene.environmentIntensity = o.envIntensity ?? 0.55;
  }
  scene.environmentRotation = new THREE.Euler(0, o.envYaw ?? 0, 0);

  // lights: warm key (shadows), cool rim (+ a moving sweep), hemisphere fill
  const L = {};
  L.key = new THREE.DirectionalLight(o.keyColor ?? 0xffe3c8, o.key ?? 2.4);
  L.key.position.set(...(o.keyPos || [-4, 7, 5]));
  L.key.castShadow = o.shadows !== false;
  const sh = L.key.shadow; const ss = o.shadowSize || 2048;
  sh.mapSize.set(ss, ss); sh.bias = o.shadowBias ?? -0.0004; sh.normalBias = o.normalBias ?? 0.012;
  sh.radius = o.shadowRadius ?? 5; sh.blurSamples = o.blurSamples ?? 16;
  const sb = o.shadowBox || 3.5;
  Object.assign(sh.camera, { left: -sb, right: sb, top: sb, bottom: -sb, near: 0.5, far: 30 });
  sh.camera.updateProjectionMatrix();
  L.keyTarget = new THREE.Object3D(); L.keyTarget.position.set(...(o.target || [0, 0.5, 0])); scene.add(L.keyTarget); L.key.target = L.keyTarget;
  L.rim = new THREE.DirectionalLight(o.rimColor ?? 0xa9cfff, o.rim ?? 1.6);
  L.rim.position.set(...(o.rimPos || [5, 4, -5]));
  L.rim.target = L.keyTarget;
  L.fill = new THREE.HemisphereLight(o.skyColor ?? 0xcfe0ff, o.groundColor ?? 0x2a2420, o.fill ?? 0.35);
  scene.add(L.key, L.rim, L.fill);

  // shadow catcher: soft shadows + AO onto the HTML stage
  let floor = null;
  if (o.floor !== false) {
    floor = new THREE.Mesh(new THREE.PlaneGeometry(o.floorSize ?? 16, o.floorSize ?? 16), new THREE.ShadowMaterial({ color: 0x000000, opacity: o.floorShadow ?? 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = o.floorY ?? 0; floor.receiveShadow = true; floor.userData.catcher = true;
    scene.add(floor);
  }

  // post: render (MSAA, half float) -> GTAO (alpha-aware blend) -> halo -> bloom (HDR emissives) -> grade
  const rt = new THREE.WebGLRenderTarget(W * dpr, H * dpr, { type: THREE.HalfFloatType, samples: o.msaa ?? 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setSize(W, H);
  const renderPass = new RenderPass(scene, camera); renderPass.clearAlpha = 0;
  composer.addPass(renderPass);
  let gtao = null; const aoFloor = !!o.aoFloor;          // AO onto the transparent catcher: only for low-angle-safe shots
  if (o.ao !== false) {
    const ao = Object.assign({ radius: 0.22, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false }, o.ao || {});
    gtao = new GTAOPass(scene, camera, W * dpr, H * dpr, undefined, ao, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    gtao.blendIntensity = o.aoIntensity ?? 1.0;
    // alpha-aware blend: AO darkening composites as black OVER the pixel, so it also shows on the transparent floor
    gtao.blendMaterial.fragmentShader = `uniform float intensity; uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ float ao=mix(1.0, texture2D(tDiffuse,vUv).r, intensity); gl_FragColor=vec4(vec3(ao),1.0-ao); }`;
    Object.assign(gtao.blendMaterial, { blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, blendEquationAlpha: THREE.AddEquation });
    gtao.blendMaterial.needsUpdate = true;
    // glass, glare sheets, steam, lines: not in the AO g-buffer
    const ov = gtao._overrideVisibility.bind(gtao);
    gtao._overrideVisibility = function () {
      ov();
      scene.traverse((m) => { if (m.visible && (m.userData.noAO || (m.userData.catcher && !aoFloor) || (m.isMesh && m.material && m.material.transparent && !m.userData.catcher))) { m.visible = false; this._visibilityCache.push(m); } });
    };
    composer.addPass(gtao);
  }
  const halo = new HaloPass(scene, camera, Object.assign({ dpr }, o.halo || {}));
  if (o.halo === false) { halo.wide = 0; halo.tight = 0; halo.off = true; }
  composer.addPass(halo);
  let bloom = null;
  if (o.bloom !== false) {
    const b = Object.assign({ strength: 0.55, radius: 0.55, threshold: 1.0 }, o.bloom || {});
    bloom = new UnrealBloomPass(new THREE.Vector2(W * dpr, H * dpr), b.strength, b.radius, b.threshold);
    // bloom adds COLOUR only : the stock additive blend also added the blurred alpha, which turned the
    // whole bloom footprint semi-opaque near-black over the 2D stage. Alpha stays the scene's; glow over the stage is
    // premultiplied additive light in the grade.
    const bm = bloom.blendMaterial;
    Object.assign(bm, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    bm.needsUpdate = true;
    composer.addPass(bloom);
  }
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.exposure.value = o.exposure ?? 1.0;
  grade.uniforms.sat.value = o.saturation ?? 1.0;
  composer.addPass(grade); halo.grade = grade;                              // the grade draws the halo behind the object

  /* ---------- frame driving ---------- */
  const frameFns = [], lateFns = [], prepFns = [], readies = [];
  let lastT = 0;
  const S = {
    THREE, renderer, scene, camera, composer, lights: L, floor, gtao, halo, bloom, grade, canvas, W, H, dpr, anchor,
    sweep: o.sweep ?? 0.035,                  // environment yaw speed (rad/s): the slow specular sweep
    onFrame(fn) { frameFns.push(fn); return S; },             // fn(t): camera, beat state (setGpuGlow, setOnline, setPower ...)
    onLate(fn) { lateFns.push(fn); return S; },               // fn(t) after every onFrame: model update(t) / animateAll - so a
                                                              // state set this frame is applied this frame (frames are seeked out of order)
    onPrepare(fn) { prepFns.push(fn); return S; },          // fn(t) -> Promise | null (async frame loads)
    ready(p) { readies.push(p); return S; },
    prepare(t) { const ps = prepFns.map((f) => f(t)).filter(Boolean); return ps.length ? Promise.all(ps) : null; },
    skip: null,                               // (t) => true: nothing visible, skip the GPU work
    render(t) {
      lastT = t;
      if (S.skip && S.skip(t)) { if (!S._cleared) { renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.clear(); S._cleared = true; } return; }
      S._cleared = false;
      scene.environmentRotation.y = (o.envYaw ?? 0) + t * S.sweep;
      for (const f of frameFns) f(t);
      for (const f of lateFns) f(t);
      composer.render();
    },
    /* the scene's state at t WITHOUT drawing (camera, models, pins): used by scripts/check3d.cjs over every output frame */
    pose(t) { lastT = t; scene.environmentRotation.y = (o.envYaw ?? 0) + t * S.sweep; for (const f of frameFns) f(t); for (const f of lateFns) f(t); scene.updateMatrixWorld(true); },
    get t() { return lastT; },
    /* world point -> layout px of the canvas (a short: 1080x1920) for HTML pins */
    project(v) { const p = (v.isVector3 ? v.clone() : new THREE.Vector3(...v)).project(camera); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H, p.z]; },
    /* fit the key light's shadow frustum to a box around a centre */
    shadowFrame(center, half) { L.keyTarget.position.set(...center); const c = sh.camera; c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.updateProjectionMatrix(); },
    start() {
      window.__hf = window.__hf || {}; window.__hf.buildReady = window.__hf.buildReady || {};
      const done = Promise.all(readies).then(async () => {
        S.loaded = true;                                                      // canvasScreen() redraws once from here on
        await (S.prepare(0) || null);
        // compile every material once (no shader compile stalls mid-render)
        renderer.compile(scene, camera);
        S.render(window.__hfThreeTime || 0);
      });
      const prev = window.CFG_RENDER;
      window.CFG_RENDER = function (t, cam) { if (prev) prev(t, cam); S.render(t); };
      window.addEventListener('hf-seek', (e) => {
        const t = e.detail.time; const p = S.prepare(t);
        if (p) e.detail.waitUntil(p.then(() => S.render(t)));
        else if (!window.__timelines || !Object.keys(window.__timelines).length) S.render(t);
      });
      if (window.__k3dResolve) done.then(() => window.__k3dResolve(), (err) => { console.error('k3d build failed', err); window.__k3dReject && window.__k3dReject(err); });
      else window.__hf.buildReady.k3d = done;
      return done;
    },
  };
  window.__K3D = S;
  return S;
}
