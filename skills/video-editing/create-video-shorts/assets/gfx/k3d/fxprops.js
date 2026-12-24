/* fxprops.js - animated props and light effects for explainer scenes, taken from the ChatGPT Skydive shorts (2026-12-24; Leon: "really happy with the
   3D animations and the graphics"). Everything is a pure function of t. Metres. See them in examples/3d/props_demo.jpg.
   An IDEA as a thing you can see:
     voiceBars(S, n)      someone talks: bars of light driven by the real voice (voice(E) reads the envelope).  put(i, centre, height, level), done()
     ribbon(S, tex, F, path, w0, wf, { pitch, step })   "it watches a live video": a film strip of real frames leaves a screen and runs along path; set(run, t)
                          tex = an atlas of frames, F = { cols, rows, n }; wf(0..1) = the strip's height along the path
     glowCable(points)    steps chained together: set(k 0..1 lit, pulse 0..1);  m.at(point) = where along the cable a thing sits
     lightLoop(w, d, r, tube, 'y' | 'z')   a plinth's edge / an empty place on the wall lighting up: set(k, white 0..1)
     paperDart(M, L)      a message sent: a folded paper plane;   trail(S, path) + comet(S)  = its light trail: set(t, k)
     ripple(head, x, y)   the message lands on a screen: set(t, t0)
     ironWeight(M), ironPlate(M, mat)   a hard task as a heavy weight, and "even harder" as a second plate;   dust(S, y, bursts) = the impact: set(t)
     logoTile(S, M, 'assets/logo.svg', { size, pad })   an app as a solid tile that squashes under load: set(x, y, z, squash, lean)
     thinker(M)           "the AI is thinking": a sparkle in a ring that waits (turn parts.arcG);   arrowCursor(size) = a solid system pointer, press(0..1)
   Helpers: drive(S, keys) = a camera track with a gentle handheld drift;  glowSprite(hex, size);  quiet(mesh) = light that casts nothing; ADD = additive blending. */
import * as THREE from 'three';
import * as P from './props.js';
import { GLSL_CURVE } from './stage.js';
import { camTrack, clamp, smooth, ease, rng } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, AZ = new THREE.Color(0x2f95ff), EMBER = 0xff8a5b;
const pic = (src) => { const im = new Image(); im.src = src; return im; };
const glowMat = (hex, k = 1, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), ...o });
const noLight = (m) => { m.castShadow = m.receiveShadow = false; if (m.material.transparent) m.userData.noAO = true; return m; };
/* additive light that leaves the canvas alpha alone (the room behind it is opaque) */
export const ADD = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const quiet = (m) => { m.userData.noAO = true; m.userData.edgeOk = true; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; return m; };

/* a rounded-rectangle tube lying in XZ (y = its own height) */
export function rrTube(w, h, r, tube, mat) {
  const p = [], q = (cx, cz, a0) => { for (let k = 0; k <= 8; k++) { const a = a0 + (k / 8) * Math.PI / 2; p.push(V(cx + r * Math.cos(a), 0, cz + r * Math.sin(a))); } };
  q(w / 2 - r, h / 2 - r, 0); q(-w / 2 + r, h / 2 - r, Math.PI / 2); q(-w / 2 + r, -h / 2 + r, Math.PI); q(w / 2 - r, -h / 2 + r, Math.PI * 1.5);
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true, 'catmullrom', 0.1), 160, tube, 12, true), mat);
}

let GLOWT = null;
export function glowSprite(hex, size, k = 1) {
  if (!GLOWT) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, 'rgba(255,255,255,1)'); a.addColorStop(0.25, 'rgba(255,255,255,.45)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 128, 128); GLOWT = new THREE.CanvasTexture(c); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOWT, color: new THREE.Color(hex).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); s.userData.noAO = true; return s;
}

/* the voice envelope (60 values a second from T - pre) */
export const voice = (E, pre = 0.8) => (t) => { const f = clamp((t + pre) * 60, 0, E.length - 1.001), k = Math.floor(f); return E[k] + (E[k + 1] - E[k]) * (f - k); };

/* a gentle handheld drift on top of a camera track, so nothing ever stands still */
export function drive(S, keys, tAmb = 0, amp = 1) {
  const cam = camTrack(keys);
  S.onFrame((t) => { cam.apply(S.camera, t); const q = t + tAmb, r = S.camera; r.position.x += amp * 0.006 * Math.sin(q * 0.9); r.position.y += amp * 0.004 * Math.sin(q * 0.7 + 1); r.updateMatrixWorld(); });
  return cam;
}

/* bars of light with round ends: put(i, centre, height, level 0..1) every frame, then done() */
export function voiceBars(S, count) {
  const geo = new THREE.CapsuleGeometry(0.0078, 1, 10, 20), mat = new THREE.ShaderMaterial({ vertexShader: `varying vec3 vN, vP, vC; void main(){ float hh = length(instanceMatrix[1].xyz), s = sign(position.y); vec3 p = position; p.y = s * 0.5 + (position.y - s * 0.5) / hh;
        vec4 q = modelViewMatrix * instanceMatrix * vec4(p, 1.0); vP = q.xyz; vN = normalize(normalMatrix * normal); vC = instanceColor; gl_Position = projectionMatrix * q; }`,
    fragmentShader: `varying vec3 vN, vP, vC; void main(){ float k = clamp(dot(normalize(vN), normalize(-vP)), 0.0, 1.0); vec3 c = vC * mix(0.42, 1.0, pow(k, 0.8)); c += vec3(0.75, 0.92, 1.0) * pow(k, 9.0) * dot(vC, vec3(0.33)) * 0.55; gl_FragColor = vec4(c, 1.0); }` });
  const im = noLight(new THREE.InstancedMesh(geo, mat, count)), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), c = new THREE.Color(), hi = new THREE.Color(0x9fdcff), sc = V(); im.frustumCulled = false; S.scene.add(im);
  return { im, put(i, p, h, k) { im.setMatrixAt(i, m4.compose(p, q0, sc.set(1, h, 1))); im.setColorAt(i, c.set(0x2f95ff).lerp(hi, 0.65 * k).multiplyScalar(0.55 + 1.35 * k)); }, done() { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } };
}

/* the ribbon: real frames of the running recording leave the screen like film leaving a gate, sweep round the desk and funnel into the
   mark: one unbroken strip, standing on edge so its pictures face us. path = its centre line, wf(0..1) = its height along it, w0 = the reference height of a frame */
export function ribbon(S, tex, F, path, w0, wf, o) {
  const N = 260, MX = 10, pos = [], uv = [], idx = [], C = new THREE.CatmullRomCurve3(path, false, 'centripetal'), pts = C.getSpacedPoints(N), L = C.getLength(), up = V(0, 1, 0), fl = []; let flow = 0;
  for (let i = 0; i <= N; i++) { const s = i / N, w = wf(s), T = C.getTangentAt(s), sd = up.clone().addScaledVector(T, -up.dot(T)).normalize(), nn = T.clone().cross(sd); if (i) flow += (L / N) / (w / w0); fl.push(flow);
    for (let k = 0; k <= MX; k++) { const u = k / MX - 0.5, cup = 0.05 * w * (4 * u * u - 1); const p = pts[i].clone().addScaledVector(sd, u * w).addScaledVector(nn, cup); pos.push(p.x, p.y, p.z); uv.push(k / MX, flow); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < MX; k++) { const a = i * (MX + 1) + k, b = a + MX + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: tex }, run: { value: 0 }, pitch: { value: o.pitch }, w0: { value: w0 }, grid: { value: new THREE.Vector2(F.cols, F.rows) }, n: { value: F.n }, first: { value: 0 }, step: { value: o.step }, flow: { value: flow }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vP; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.0); vP=q.xyz; gl_Position=projectionMatrix*q; }',
    fragmentShader: GLSL_CURVE + `varying vec2 vUv; varying vec3 vN, vP; uniform sampler2D map; uniform float run, pitch, w0, n, first, step, flow, time; uniform vec2 grid;
      float rb(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
      void main(){ float u=run-vUv.y; if(u<0.) discard; float c=floor(u/pitch), f=fract(u/pitch); vec2 p=vec2((f-.5)*pitch, (vUv.x-.5)*w0);          // p.x runs along the strip (its picture's left to right), p.y up
        float aa=length(vec2(dFdx(p.y),dFdy(p.y)))*.9+1e-5; vec2 ph=vec2(.468*pitch, .392*w0); float d=rb(p, ph, .007);
        float hp=pitch/7.; vec2 hq=vec2(mod(p.x+hp*.5,hp)-hp*.5, abs(p.y)-.4485*w0); float h=rb(hq, vec2(hp*.27, .021*w0), .0035); if(h<0.) discard;
        vec3 col=vec3(.012,.015,.022); float k=clamp(first+c*step,0.,n-1.); vec2 cell=vec2(mod(k,grid.x), floor(k/grid.x)); vec2 q=clamp(vec2(p.x/ph.x*.5+.5, .5-p.y/ph.y*.5),.004,.996); vec2 tuv=vec2((cell.x+q.x)/grid.x, 1.-(cell.y+q.y)/grid.y);
        vec3 pic=k3dInv(min(textureLod(map,tuv,0.).rgb*1.05, vec3(.85))); float inn=smoothstep(aa,-aa,d); col=mix(col,pic,inn); col+=vec3(.12,.42,1.)*.5*exp(-abs(d)*600.)*(1.-inn);
        float e=abs(abs(vUv.x-.5)-.492)*w0; col+=vec3(.16,.5,1.)*exp(-e*380.);
        float s=exp(-pow((fract(vUv.y/flow*.7-time*.5)-.5)*8.,2.)); col+=vec3(.35,.6,1.)*s*.07; float fr=pow(clamp(1.-abs(dot(normalize(vN),normalize(-vP))),0.,1.),3.); col+=vec3(.12,.35,.8)*fr*.35; col+=vec3(.25,.6,1.2)*exp(-u*50.)*1.1;
        gl_FragColor=vec4(col,1.); }` });
  m.side = THREE.FrontSide; const g2 = g.clone(), ix = []; for (let i = 0; i < idx.length; i += 3) ix.push(idx[i], idx[i + 2], idx[i + 1]); g2.setIndex(ix); g2.computeVertexNormals();        // its other face, a mesh of its own: the AO pass sees front faces only
  const mesh = new THREE.Mesh(g, m), back = new THREE.Mesh(g2, m); mesh.add(back); for (const q of [mesh, back]) q.castShadow = q.receiveShadow = false; mesh.set = (run, t) => { m.uniforms.run.value = run; m.uniforms.time.value = t; let i = 0; while (i < N && fl[i] < run) i++; g.setDrawRange(0, i * MX * 6); g2.setDrawRange(0, i * MX * 6); /* only the part that has come out exists */ }; mesh.flow = flow; mesh.length = L; return mesh;
}

/* the generic "AI model": a glossy four-point sparkle inside a ring that waits */
export function thinker(M) {
  const g = new THREE.Group(), s = new THREE.Shape(), R = 0.046, c = 0.0105; s.moveTo(0, R); s.quadraticCurveTo(c * 0.55, c * 0.55, R, 0); s.quadraticCurveTo(c * 0.55, -c * 0.55, 0, -R); s.quadraticCurveTo(-c * 0.55, -c * 0.55, -R, 0); s.quadraticCurveTo(-c * 0.55, c * 0.55, 0, R);
  const e = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.0045, bevelSegments: 8, curveSegments: 28 }); e.translate(0, 0, -0.004);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xff8a5b, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0xff6a2e, emissiveIntensity: 0.5 }), star = new THREE.Mesh(e, mat); star.castShadow = true;
  const small = new THREE.Mesh(e, mat); small.scale.setScalar(0.36); small.position.set(0.036, -0.036, 0.004); small.castShadow = true;
  const base = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.0042, 16, 120), new THREE.MeshPhysicalMaterial({ color: 0x4a2f25, roughness: 0.35, clearcoat: 0.8 })); base.castShadow = true;
  const arc = noLight(new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.0062, 16, 90, 1.75), glowMat(EMBER, 1.5))), arcG = new THREE.Group(); arcG.add(arc);
  for (const a of [0, 1.75]) { const b = noLight(new THREE.Mesh(new THREE.SphereGeometry(0.0062, 16, 12), arc.material)); b.position.set(0.082 * Math.cos(a), 0.082 * Math.sin(a), 0); arcG.add(b); }
  const spr = glowSprite(EMBER, 0.34, 0.20); spr.position.z = -0.03; g.add(spr, star, small, base, arcG); g.parts = { star, small, arcG, mat, spr }; return g;
}

/* a plain system arrow (NOT Skydive's cursor: this is the old way), origin = its tip */
export function arrowCursor(size) {
  const pts = [[0, 0], [0, -16.4], [4.3, -12.3], [7.2, -18.6], [10.1, -17.3], [7.2, -11.1], [13.1, -10.8]], s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
  const g = new THREE.Group(), i = new THREE.Group(), k = size / 18.6; g.add(i); i.scale.setScalar(k); const ex = (d, b, z) => { const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.7, bevelSize: b, bevelOffset: 0, bevelSegments: 5, curveSegments: 4 }); e.translate(0, 0, z); return e; };
  const o = new THREE.Mesh(ex(1.4, 1.5, -1.0), new THREE.MeshPhysicalMaterial({ color: 0x101114, roughness: 0.35, clearcoat: 0.8 })), w = new THREE.Mesh(ex(1.5, 0.35, 0.2), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 0.35 }));
  for (const m of [o, w]) { m.castShadow = true; i.add(m); } g.press = (p) => { i.scale.setScalar(k * (1 - 0.13 * p)); }; return g;
}

/* a closed rounded rectangle as a thin light line (a plinth's LED edge, the empty place on the wall); facing 'y' (flat) or 'z' (on a wall) */
export function lightLoop(w, d, r, rad, plane = 'y') {
  const pts = [], c = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]];
  for (const [x, y, q] of c) for (let i = 0; i <= 8; i++) { const a = (q + i / 8) * Math.PI / 2; const u = x + r * Math.cos(a), v = y + r * Math.sin(a); pts.push(plane === 'y' ? V(u, 0, v) : V(u, v, 0)); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 220, rad, 8, true);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x000000 })); m.castShadow = m.receiveShadow = false; m.userData.edgeOk = true;
  m.set = (k, w1 = 0) => { m.material.color.copy(AZ).multiplyScalar(0.05 + 2.1 * k).lerp(new THREE.Color(3, 3.2, 3.4), w1); };
  m.set(0); return m;
}

/* the glowing cable: one tube; lit up to uK (0..1 along its length), a white pulse at uP */
export function glowCable(points, r = 0.0042) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal'), geo = new THREE.TubeGeometry(curve, 420, r, 12, false);
  const U = { uK: { value: 0 }, uP: { value: -1 }, uB: { value: 1 } };
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x15171c, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: 0xffffff, emissiveIntensity: 1 });
  mat.defines = { ...(mat.defines || {}), USE_UV: '' };
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uK, uP, uB;')
    .replace('#include <emissivemap_fragment>', `float on = 1.0 - smoothstep(uK - 0.004, uK + 0.002, vUv.x); float head = on * smoothstep(uK - 0.06, uK, vUv.x) * step(uK, 0.999);
      float pu = exp(-pow((vUv.x - uP) / 0.022, 2.0)); totalEmissiveRadiance = (vec3(0.028, 0.30, 1.0) * 1.9 * uB + vec3(1.6, 2.0, 2.4) * head) * on + vec3(2.6, 3.0, 3.4) * pu * on;`); };
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.userData.edgeOk = true;
  m.at = (p) => { let b = 0, bd = 1e9; const q = V(); for (let i = 0; i <= 600; i++) { curve.getPointAt(i / 600, q); const d = q.distanceTo(p); if (d < bd) { bd = d; b = i / 600; } } return b; };
  m.set = (k, p = -1, b = 1) => { U.uK.value = k; U.uP.value = p; U.uB.value = b; };
  return m;
}

/* ---------- a light trail: a camera-facing ribbon along path(t - s), s = 0 .. len ---------- */
export function trail(S, path, o = {}) {
  const n = o.n ?? 72, len = o.len ?? 0.3, w = o.w ?? 0.05, g = new THREE.BufferGeometry();
  const pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), idx = [];
  for (let i = 0; i <= n; i++) { uv.set([i / n, -1, i / n, 1], i * 4); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const fc = new Float32Array((n + 1) * 2);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aF', new THREE.BufferAttribute(fc, 1)); g.setIndex(idx);
  const u = { k: { value: 0 }, c: { value: new THREE.Color(o.color ?? 0x2f95ff) } };
  const m = quiet(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
    vertexShader: 'attribute vec2 aUv; attribute float aF; varying vec2 v; varying float w; void main(){ v = aUv; w = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 v; varying float w; uniform float k; uniform vec3 c; void main(){ float f = pow(1.0 - v.x, 1.4) * smoothstep(0.0, 0.04, v.x) * w * k; float e = v.y * v.y, b = exp(-e * 2.4) * (1.0 - e), h = exp(-e * 26.0); gl_FragColor = vec4(c * b * f * 1.25 + vec3(0.45, 0.80, 1.0) * h * f * 1.0, clamp(b * f * 1.0 + h * f * 0.3, 0.0, 0.94)); }' })));
  S.scene.add(m);
  const a = V(0, 0, 0), b = V(0, 0, 0), tn = V(0, 0, 0), side = V(0, 0, 0), vw = V(0, 0, 0);
  m.set = (t, k) => { u.k.value = k; m.visible = k > 0.004; if (!m.visible) return;
    for (let i = 0; i <= n; i++) { const s = t - len * i / n; a.copy(path(s)); b.copy(path(s - 0.004)); tn.copy(a).sub(b); if (tn.lengthSq() < 1e-12) tn.set(1, 0, 0); vw.copy(S.camera.position).sub(a); { const q = tn.dot(vw) / (tn.length() * vw.length() + 1e-9), f = Math.sqrt(Math.max(0, 1 - q * q)); fc[i * 2] = fc[i * 2 + 1] = f * f * smooth(0.5, 2.2, tn.length() / 0.004); } side.crossVectors(tn, vw).normalize().multiplyScalar(w * Math.pow(1 - i / n, 0.55));
      pos.set([a.x - side.x, a.y - side.y, a.z - side.z, a.x + side.x, a.y + side.y, a.z + side.z], i * 6); }
    g.attributes.position.needsUpdate = true; g.attributes.aF.needsUpdate = true; };
  return m;
}

/* a soft streak along the motion: hides the sub-frame copies of a very fast object (the 240 fps blend) */
export function comet(S, o = {}) {
  const u = { k: { value: 0 }, c: { value: new THREE.Color(o.color ?? 0x7fd0ff) } };
  const m = quiet(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...ADD, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 v; uniform float k; uniform vec3 c; void main(){ float d = dot(v, v); gl_FragColor = vec4(c * k * exp(-d * 4.0) * (1.0 - smoothstep(0.7, 1.0, d)), 0.0); }' })));
  S.scene.add(m); const X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0), M4 = new THREE.Matrix4();
  m.set = (p, vel, k, L, Hh) => { u.k.value = k; m.visible = k > 0.01; if (!m.visible) return; Z.copy(S.camera.position).sub(p).normalize(); X.copy(vel).addScaledVector(Z, -vel.dot(Z)); if (X.lengthSq() < 1e-9) X.set(1, 0, 0); X.normalize(); Y.crossVectors(Z, X); M4.makeBasis(X, Y, Z); m.quaternion.setFromRotationMatrix(M4); m.position.copy(p).addScaledVector(Z, 0.05); m.scale.set(L, Hh, 1); };
  return m;
}

/* rings running out from a point on the monitor's glass */
export function ripple(head, x, y, o = {}) {
  const u = { r: { value: 0 }, k: { value: 0 }, asp: { value: 1 } }, sz = o.size ?? 0.36;
  const m = quiet(new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), new THREE.ShaderMaterial({ ...ADD, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 v; uniform float r, k; void main(){ float d = length(v), a = exp(-pow((d - r) / 0.035, 2.0)) + 0.6 * exp(-pow((d - r * 0.62) / 0.03, 2.0)); float core = exp(-d * d * 60.0) * (1.0 - r) * 2.2; gl_FragColor = vec4(vec3(0.32, 0.72, 1.0) * (a + core) * k * (1.0 - smoothstep(0.8, 1.0, d)), 0.0); }' })));
  m.position.set(x, y, 0.0102); head.add(m);
  m.set = (t, t0, d = 0.55) => { const p = clamp((t - t0) / d, 0, 1); m.visible = p > 0 && p < 1; u.r.value = 0.95 * ease('k.out')(p); u.k.value = 0.75 * Math.pow(1 - p, 1.5); };
  return m;
}

/* dust off the desk: soft puffs rolling outwards from a contact, bursts = [{ t, x, z, n, r, k, seed }] */
export function dust(S, y, bursts) {
  const N = bursts.reduce((a, b) => a + b.n, 0), pos = new Float32Array(N * 3), al = new Float32Array(N), sz = new Float32Array(N), g = new THREE.BufferGeometry(), parts = [];
  for (const b of bursts) { const R = rng(b.seed); for (let i = 0; i < b.n; i++) { const a = R() * TAU, v = (0.35 + 0.65 * R()) * b.k; parts.push({ b, a, v, up: 0.02 + 0.06 * R(), s: 0.010 + 0.020 * R(), life: 0.45 + 0.45 * R(), r0: b.r * (0.85 + 0.3 * R()) }); } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(al, 1)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
  const m = quiet(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { H: { value: S.H } },
    vertexShader: 'attribute float al, sz; varying float a; uniform float H; void main(){ a = al; vec4 q = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = sz * projectionMatrix[1][1] * H * 0.5 / -q.z; }',
    fragmentShader: 'varying float a; void main(){ vec2 v = gl_PointCoord * 2.0 - 1.0; float d = dot(v, v); if (d > 1.0) discard; gl_FragColor = vec4(vec3(0.66, 0.56, 0.47), a * pow(1.0 - d, 2.2)); }' })));
  m.raycast = () => {}; S.scene.add(m);
  m.set = (t) => { parts.forEach((p, i) => { const s = t - p.b.t, q = s / p.life; if (q <= 0 || q >= 1) { al[i] = 0; sz[i] = 0; return; }
      const d = p.r0 + p.v * (1 - Math.exp(-s * 5.5)) / 5.5; pos[i * 3] = p.b.x + Math.cos(p.a) * d; pos[i * 3 + 1] = y + 0.006 + p.up * (1 - Math.exp(-s * 4)); pos[i * 3 + 2] = p.b.z + Math.sin(p.a) * d * 0.8; al[i] = 0.13 * Math.pow(1 - q, 1.2) * smooth(0, 0.10, q); sz[i] = p.s * (2.2 + 4.2 * q); });
    for (const k of ['position', 'al', 'sz']) g.attributes[k].needsUpdate = true; };
  return m;
}

export function paperDart(M, L = 0.1) {
  const g = new THREE.Group(), T = 0.0009, tri = (a, b, c) => { const n = V(0, 0, 0).crossVectors(V(...b).sub(V(...a)), V(...c).sub(V(...a))).normalize().multiplyScalar(T / 2), p = [a, b, c].map((q) => V(...q)), up = p.map((q) => q.clone().add(n)), dn = p.map((q) => q.clone().sub(n)), o = [];
    const f = (...q) => q.forEach((v) => o.push(v.x, v.y, v.z)); f(up[0], up[1], up[2], dn[0], dn[2], dn[1]); for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; f(up[i], dn[i], up[j], up[j], dn[i], dn[j]); } return o; };
  const N = [0, 0, 0.55], Lw = [-0.34, 0.07, -0.45], Rw = [0.34, 0.07, -0.45], a = [-0.045, 0.045, -0.45], b = [0.045, 0.045, -0.45], K = [0, -0.13, -0.40];
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([...tri(N, Lw, a), ...tri(N, a, K), ...tri(N, K, b), ...tri(N, b, Rw)], 3)); geo.computeVertexNormals();
  const m = P.add(g, geo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3, emissive: 0x9fd0ff, emissiveIntensity: 0.34, side: THREE.DoubleSide })); m.userData.edgeOk = true; g.scale.setScalar(L); return g;
}

export function ironWeight(M) {
  const G = new THREE.Group(); G.name = 'weight';
  const iron = new THREE.MeshPhysicalMaterial({ color: 0x767d89, metalness: 0.80, roughness: 0.54, envMapIntensity: 1.4, clearcoat: 0.12, clearcoatRoughness: 0.5, normalMap: M.textures.grain, normalScale: new THREE.Vector2(0.12, 0.12) });
  const bv = 0.011, b = 0.24 - bv, tp = 0.178 - bv, h = 0.205 - 2 * bv, r = 0.018, d = 0.165, s = new THREE.Shape(), Q = [[-b, 0], [b, 0], [tp, h], [-tp, h]];
  const mix = (a, c, k) => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k];
  Q.forEach((p, i) => { const q = Q[(i + 1) % 4], o = Q[(i + 3) % 4], a = mix(p, o, r / Math.hypot(p[0] - o[0], p[1] - o[1])), c = mix(p, q, r / Math.hypot(q[0] - p[0], q[1] - p[1])); if (i) s.lineTo(...a); else s.moveTo(...a); s.quadraticCurveTo(p[0], p[1], c[0], c[1]); }); s.closePath();
  const eg = new THREE.ExtrudeGeometry(s, { depth: d - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 8, curveSegments: 14 }); eg.translate(0, bv, -(d - 2 * bv) / 2);
  const body = P.add(G, eg, iron); body.name = 'body';
  const ty = 0.205; P.add(G, P.cyl(0.040, 0.050, 0.016, 48), iron, 0, ty + 0.006, 0); const ring = P.add(G, new THREE.TorusGeometry(0.050, 0.0145, 28, 80), M.steel, 0, ty + 0.052, 0); ring.name = 'ring';
  const em = new THREE.MeshPhysicalMaterial({ color: 0xff8a5b, roughness: 0.32, emissive: 0xff6a30, emissiveIntensity: 0.5, clearcoat: 0.9, clearcoatRoughness: 0.15 }), zf = d / 2 + 0.003, cy = 0.102, w = 0.043, e = 0.047;
  const bar = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0); P.add(G, new THREE.CapsuleGeometry(0.0115, L, 10, 20), em, (x0 + x1) / 2, (y0 + y1) / 2, zf, 0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2); };
  bar(-0.068, cy + w, -0.068 - e, cy); bar(-0.068 - e, cy, -0.068, cy - w); bar(0.068, cy + w, 0.068 + e, cy); bar(0.068 + e, cy, 0.068, cy - w); bar(0.019, cy + 0.060, -0.019, cy - 0.060);
  G.userData.em = em; G.half = 0.24; return G;
}

/* a second plate: a slotted iron slab that drops over the ring onto the weight (local to the weight: y 0 = its underside) */
export function ironPlate(M, mat) {
  const G = new THREE.Group(), w = 0.176, d = 0.104, r = 0.020, bv = 0.008, h = 0.062, sh = new THREE.Shape(), rr = (S2, x, y, q) => { S2.moveTo(-x + q, -y); S2.lineTo(x - q, -y); S2.quadraticCurveTo(x, -y, x, -y + q); S2.lineTo(x, y - q); S2.quadraticCurveTo(x, y, x - q, y); S2.lineTo(-x + q, y); S2.quadraticCurveTo(-x, y, -x, y - q); S2.lineTo(-x, -y + q); S2.quadraticCurveTo(-x, -y, -x + q, -y); };
  rr(sh, w - bv, d - bv, r); const ho = new THREE.Path(); rr(ho, 0.078 + bv, 0.058 + bv, 0.022); sh.holes.push(ho);
  const g = new THREE.ExtrudeGeometry(sh, { depth: h - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 7, curveSegments: 12 }); g.rotateX(-Math.PI / 2); g.translate(0, bv, 0);
  P.add(G, g, mat).name = 'plate'; G.em = new THREE.MeshPhysicalMaterial({ color: 0xff8a5b, roughness: 0.32, emissive: 0xff6a30, emissiveIntensity: 0.7, clearcoat: 0.9, clearcoatRoughness: 0.15 });
  for (const x of [-0.062, 0, 0.062]) P.add(G, new THREE.CapsuleGeometry(0.0062, 0.030, 8, 16), G.em, x, h / 2, d + 0.0008, 0, 0, Math.PI / 2);
  G.h = h; return G;
}

export function logoTile(S, M, src, o = {}) {
  const s = o.size, R = s * 0.27, dp = s * 0.34, bv = s * 0.05, h = s / 2 - bv, r = R - bv, sh = new THREE.Shape(), G = new THREE.Group(), sq = new THREE.Group(); G.add(sq);
  sh.moveTo(-h + r, -h); sh.lineTo(h - r, -h); sh.absarc(h - r, -h + r, r, -Math.PI / 2, 0); sh.lineTo(h, h - r); sh.absarc(h - r, h - r, r, 0, Math.PI / 2); sh.lineTo(-h + r, h); sh.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI); sh.lineTo(-h, -h + r); sh.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5);
  const g = new THREE.ExtrudeGeometry(sh, { depth: dp - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 8, curveSegments: 20 }); g.translate(0, s / 2, -(dp - 2 * bv) / 2);
  P.add(sq, g, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.30, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0xf4f7ff, emissiveIntensity: 0.30 })).name = 'tile';
  const c = document.createElement('canvas'); c.width = c.height = 768; const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const im = pic(src); S.ready(im.decode().then(() => { const p = 768 * o.pad; c.getContext('2d').drawImage(im, p, p, 768 - 2 * p, 768 - 2 * p); tx.needsUpdate = true; }));
  const f = P.add(sq, new THREE.PlaneGeometry(s * 0.92, s * 0.92), new THREE.MeshPhysicalMaterial({ map: tx, transparent: true, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.55 }), 0, s / 2, dp / 2 + 0.0004); f.castShadow = false;
  G.set = (x, y, z, sy, lean) => { G.position.set(x, y, z); sq.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy)); sq.rotation.z = 0; const k = Math.tan(lean); sq.matrixAutoUpdate = true; G.rotation.z = 0; G.userData.lean = k; };
  G.half = s / 2; G.h = s; return G;
}
