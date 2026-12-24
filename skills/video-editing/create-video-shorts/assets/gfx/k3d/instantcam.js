/* k3d/instantcam.js - an unbranded retro instant camera and its white-bordered prints (K3D kit). Metres, Y up, front +Z (the lens).
     import { instantCamera, instantPrint } from './k3d/instantcam.js';
     const cam = instantCamera(M, { tripod: true, url: 'assets/x_photo.jpg' });  S.scene.add(cam);  S.ready(cam.ready);
     S.onLate((t) => cam.shoot((t - t0) / 1.8));          // 0..1 over ~1.8 s: button, flash, the print slides out (k <= 0: at rest)
   instantCamera(M, o): 0.118 wide, 0.104 high, 0.122 deep. Origin = the surface it stands on (under the body's centre; under the tripod with
     tripod: true, which lifts it 0.13). o { body 0xefe6d6, face 0x26282d, accent 0xe9683c, tripod, url | texture (the print's picture), light (1; the
     flash's real light, 0 = none) }
     .shoot(k)       pure. 0-0.10 the button goes down, 0.10-0.24 the flash, 0.26-0.92 the print comes out with the motor's shake
     .setPicture(url | texture) -> Promise;  .print = the instantPrint in the slot (hide it when you hand over)
     .printPose()    -> { position, quaternion } of the print in world space (k = 1: fully out, still held): start your own flight there
     .lensPoint(), .flashPoint() -> world V3
   instantPrint(M, url | texture | null, o { w 0.088, r 0.0042 (corner radius at w 0.088), curl 0.0014 (m, <= 0.002), focus [0.5, 0.5] (which part of a non-square picture stays) }): a
     Group lying FLAT, picture up (+Y), its top edge towards -Z, origin = the centre of its underside (so contact.landOn / restOn / watch work
     like a paper sheet; rotation.x = PI / 2 stands it up facing +Z). w x 1.216 w, 0.8 mm thick, picture 0.9 w square.
     .setDevelop(k) 0 = grey-green blank -> 1 = the finished photo;  .setPicture(...);  .ready (Promise: pass to S.ready)
   landPrints(t, items, base, o): lands and stacks prints, each ON the ones under it on every frame (call it from S.onLate). items = [{ print, t0, to: { pos, rotY },
     from: { pos, rot } (optional: default falls from 0.18 above, tumbling a little), dur 0.55 }, ...] bottom first; base = [{ box: deskTop }, ...].
   liftOver(upper, lower): raises `upper` so it lies on `lower` (two prints), however deep the pile. Use it for a hand-placed stack.
   photoMaterial(tex, o), loadPicture(url) are shared with k3d/pictureframe.js. */
import * as THREE from 'three';
import { rbox, cyl, add } from './props.js';
import { clamp, lerp, smooth, rng } from './util.js';
import { glareMaterial } from './screen.js';
import { landOn } from './contact.js';
import { normalFromHeight } from './materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- a photo: loading, cropping, developing ---------- */
export function loadPicture(src) {
  if (!src) return Promise.resolve(null);
  if (src.isTexture) { src.colorSpace = THREE.SRGBColorSpace; return Promise.resolve(src); }
  return new THREE.TextureLoader().loadAsync(src).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
}
/* a glossy photo print: uDev 0 = undeveloped, 1 = the picture; uWipe = a diagonal reveal with a bright leading edge (picture frames) */
export function photoMaterial(o = {}) {
  const U = { uMap: { value: null }, uHas: { value: 0 }, uDev: { value: o.develop ?? 1 }, uWipe: { value: 1 }, uUV: { value: new THREE.Vector4(1, 1, 0, 0) }, uBlank: { value: new THREE.Color(o.blank ?? 0x8b9089) }, uSelf: { value: o.self ?? 0.24 } };
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: o.roughness ?? 0.34, clearcoat: o.clearcoat ?? 0.75, clearcoatRoughness: 0.12, envMapIntensity: o.env ?? 0.8 });
  m.defines = Object.assign(m.defines || {}, { USE_UV: '' });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uMap; uniform float uHas, uDev, uWipe, uSelf; uniform vec4 uUV; uniform vec3 uBlank;
        float pH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float pN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(pH(i), pH(i + vec2(1, 0)), f.x), mix(pH(i + vec2(0, 1)), pH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
        vec3 pic = uHas > 0.5 ? texture2D(uMap, vUv * uUV.xy + uUV.zw).rgb : uBlank;
        float mot = pN(vUv * 5.0) * 0.6 + pN(vUv * 13.0) * 0.4, ed = 0.18 * smoothstep(0.55, 0.05, min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y)) * 3.0);
        float d1 = smoothstep(0.0, 0.62, uDev * 1.25 - mot * 0.22 - ed), d2 = smoothstep(0.30, 1.0, uDev * 1.18 - mot * 0.16 - ed * 0.6);
        float lum = dot(pic, vec3(0.2126, 0.7152, 0.0722));
        vec3 milky = uBlank * (0.92 + 0.10 * mot);
        vec3 ghost = mix(milky, vec3(0.20, 0.30, 0.33) * (0.35 + 1.5 * lum), 0.85);
        vec3 col = mix(mix(milky, ghost, d1), pic, d2);
        float w = vUv.x * 0.75 + (1.0 - vUv.y) * 0.25, wp = uWipe * 1.3 - 0.15, on = smoothstep(wp + 0.05, wp - 0.05, w), band = exp(-pow((w - wp) / 0.045, 2.0) * 1.0) * step(0.001, uWipe) * step(uWipe, 0.999);
        col = mix(uBlank, col, uWipe >= 0.999 ? 1.0 : on);
        diffuseColor.rgb = col;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uSelf + vec3(0.9, 0.96, 1.0) * band * 0.55;');
  };
  m.customProgramCacheKey = () => 'k3dphoto';
  m.userData.u = U;
  /* cover-fit the picture into a w:h window, keeping the focus point in view */
  m.setPicture = (tex, aspect = 1, focus = [0.5, 0.5]) => { U.uMap.value = tex; U.uHas.value = tex ? 1 : 0; if (!tex) return; const im = tex.image, a = (im.width || im.videoWidth || 1) / (im.height || im.videoHeight || 1); let sx = 1, sy = 1; if (a > aspect) sx = aspect / a; else sy = a / aspect; U.uUV.value.set(sx, sy, clamp(focus[0] - sx / 2, 0, 1 - sx), clamp(1 - focus[1] - sy / 2, 0, 1 - sy)); };
  return m;
}

/* ---------- the print ---------- */
export function instantPrint(M, src = null, o = {}) {
  const w = o.w ?? 0.088, h = w * 1.216, th = 0.0008 * (w / 0.088), curl = Math.min(0.002, o.curl ?? 0.0014), g = new THREE.Group(); g.name = 'instantPrint';
  const bend = (x, z) => curl * (0.55 * (x / (w / 2)) ** 2 + 0.45 * Math.max(0, -z / (h / 2)) ** 2.4);          // the edges lift, the middle rests: <= 2 mm
  // the card: a thin solid with a soft edge
  // grid lines sit close together inside the corner radius, so each corner is a true arc (one even grid had a single vertex there: the corner came out cut straight)
  const r = (o.r ?? 0.0042) * (w / 0.088), CN = 6, line1 = (len, n) => { const c = []; for (let k = CN; k >= 0; k--) c.push(r * (1 - Math.tan((k / CN) * Math.PI / 4))); const a = c.map((d) => d - len / 2), m = len - 2 * r; for (let k = 1; k < n; k++) a.push(-len / 2 + r + m * k / n); return a.concat(c.slice().reverse().map((d) => len / 2 - d)); };
  const GX = line1(w, 10), GZ = line1(h, 12), NX = GX.length - 1, NZ = GZ.length - 1, pos = [], uv = [], idx = [], ring = [];
  const inset = (x, z) => { const cx = Math.max(0, Math.abs(x) - (w / 2 - r)), cz = Math.max(0, Math.abs(z) - (h / 2 - r)); if (cx > 0 && cz > 0) { const l = Math.hypot(cx, cz); if (l > r) { x = Math.sign(x) * (w / 2 - r + cx / l * r); z = Math.sign(z) * (h / 2 - r + cz / l * r); } } return [x, z]; };
  for (const top of [1, 0]) for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const [x, z] = inset(GX[i], GZ[j]), e = (i === 0 || i === NX || j === 0 || j === NZ) ? th * 0.28 : 0; pos.push(x, bend(x, z) + (top ? th - e : e), z); uv.push(GX[i] / w + 0.5, 0.5 - GZ[j] / h); }
  const S1 = (NX + 1) * (NZ + 1), at = (i, j, b) => b * S1 + j * (NX + 1) + i;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { idx.push(at(i, j, 0), at(i, j + 1, 0), at(i + 1, j, 0), at(i + 1, j, 0), at(i, j + 1, 0), at(i + 1, j + 1, 0)); idx.push(at(i, j, 1), at(i + 1, j, 1), at(i, j + 1, 1), at(i + 1, j, 1), at(i + 1, j + 1, 1), at(i, j + 1, 1)); }
  for (let i = 0; i <= NX; i++) ring.push([i, 0]); for (let j = 1; j <= NZ; j++) ring.push([NX, j]); for (let i = NX - 1; i >= 0; i--) ring.push([i, NZ]); for (let j = NZ - 1; j > 0; j--) ring.push([0, j]);
  const base = pos.length / 3; for (const [i, j] of ring) for (const b of [0, 1]) { const k = at(i, j, b) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); uv.push(0, 0); }
  for (let k = 0; k < ring.length; k++) { const a = base + k * 2, b = base + ((k + 1) % ring.length) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const card = add(g, geo, new THREE.MeshPhysicalMaterial({ color: 0xe9e8e2, roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.3 })); card.name = 'card';
  // the picture window, a hair proud of the card and following its curl, in a thin recess line
  const pw = w * 0.898, cz = -h / 2 + w * 0.051 + pw / 2, win = (s, y) => { const q = new THREE.PlaneGeometry(s, s, 14, 14); q.rotateX(-Math.PI / 2); const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + cz; p.setXYZ(i, x, bend(x, z) + th + y, z); } q.computeVertexNormals(); return q; };
  const line = add(g, win(pw + 0.0011 * (w / 0.088), 0.00003), new THREE.MeshStandardMaterial({ color: 0xb9b8b2, roughness: 0.7 })); line.castShadow = false;
  const mat = photoMaterial(o), pic = add(g, win(pw, 0.00009), mat); pic.castShadow = false; pic.name = 'picture';
  g.userData.size = { w, h, th }; g.userData.bend = bend; g.material = mat;
  g.setDevelop = (k) => { mat.userData.u.uDev.value = clamp(k, 0, 1); };
  g.setPicture = (s) => loadPicture(s).then((t) => { mat.setPicture(t, 1, o.focus); return g; });
  g.ready = g.setPicture(src);
  return g;
}

/* ---------- stacking ---------- */
const _p = V(), _q = V(), _inv = new THREE.Matrix4();
export function liftOver(a, b, eps = 0.0003) {                            // both surfaces are known exactly: compare them where they overlap, from both sides (a corner of b under the middle of a counts too)
  a.updateMatrixWorld(true); b.updateMatrixWorld(true); const A = a.userData.size, B = b.userData.size, fa = a.userData.bend, fb = b.userData.bend; let up = 0;
  const run = (P, sP, yP, Q, sQ, yQ, sign) => { _inv.copy(Q.matrixWorld).invert(); for (let i = 0; i <= 12; i++) for (let j = 0; j <= 14; j++) { const x = (i / 12 - 0.5) * sP.w, z = (j / 14 - 0.5) * sP.h; _p.set(x, yP(x, z), z).applyMatrix4(P.matrixWorld); _q.copy(_p).applyMatrix4(_inv); if (Math.abs(_q.x) > sQ.w / 2 || Math.abs(_q.z) > sQ.h / 2) continue; const y = _p.y; _q.set(_q.x, yQ(_q.x, _q.z), _q.z).applyMatrix4(Q.matrixWorld); up = Math.max(up, sign * (_q.y - y)); } };
  run(a, A, (x, z) => fa(x, z), b, B, (x, z) => fb(x, z) + B.th + 0.0001, 1); run(b, B, (x, z) => fb(x, z) + B.th + 0.0001, a, A, (x, z) => fa(x, z), -1);
  if (up > -eps && up !== 0) { a.position.y += up + eps; a.updateMatrixWorld(true); } return up;
}
export function landPrints(t, items, base = [], o = {}) {
  const down = []; for (const [i, it] of items.entries()) {
    const p = it.print, to = it.to, f = it.from || { pos: [to.pos[0] + (i % 2 ? -0.06 : 0.07), to.pos[1] + 0.18, to.pos[2] + 0.09], rot: [0.55, (to.rotY || 0) + (i % 2 ? -0.7 : 0.7), i % 2 ? 0.3 : -0.3] };
    landOn(p, { t, t0: it.t0, dur: it.dur ?? 0.55, from: f, to: { pos: to.pos, rot: [0, to.rotY || 0, 0] }, wobble: it.wobble ?? 0.08, supports: base, ease: it.ease });
    if (!p.visible) continue; for (const q of down) liftOver(p, q); down.push(p);
  }
}

/* ---------- the camera ---------- */
let RIB = null, KNURL = null;
function roundedShape(P) {                                               // [[x, y, r], ...] -> a Shape with rounded corners
  const s = new THREE.Shape(), n = P.length;
  P.forEach(([x, y, r], i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], da = Math.hypot(a[0] - x, a[1] - y), db = Math.hypot(b[0] - x, b[1] - y), k = Math.min(r, da * 0.48, db * 0.48);
    const p0 = [x + (a[0] - x) / da * k, y + (a[1] - y) / da * k], p1 = [x + (b[0] - x) / db * k, y + (b[1] - y) / db * k]; if (i) s.lineTo(...p0); else s.moveTo(...p0); s.quadraticCurveTo(x, y, ...p1); });
  s.closePath(); return s;
}
/* smooth shading across the small facets of an extrusion, hard edges above maxA (rad) kept */
export function creaseNormals(geo, maxA = 0.62) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, F = [], m = new Map(), a = V(), b = V(), c = V(), out = new Float32Array(n * 3), cm = Math.cos(maxA);
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); F.push(b.clone().sub(a).cross(c.clone().sub(a))); }        // area-weighted face normals
  const U = F.map((f) => f.clone().normalize()); for (let i = 0; i < n; i++) { const k = Math.round(p.getX(i) * 2e5) + ',' + Math.round(p.getY(i) * 2e5) + ',' + Math.round(p.getZ(i) * 2e5); (m.get(k) || m.set(k, []).get(k)).push(i); }
  for (const L of m.values()) for (const i of L) { const f = (i / 3) | 0; a.set(0, 0, 0); for (const j of L) { const q = (j / 3) | 0; if (U[f].dot(U[q]) > cm) a.add(F[q]); } a.normalize(); if (!a.lengthSq()) a.copy(U[f]); out[i * 3] = a.x; out[i * 3 + 1] = a.y; out[i * 3 + 2] = a.z; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
const knurled = (r, h, n = 72, d = 0.0006, hole = 0) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, q = i % 2 ? r : r - d; i ? s.lineTo(q * Math.cos(a), q * Math.sin(a)) : s.moveTo(q, 0); } s.closePath(); if (hole) { const q = new THREE.Path(); q.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(q); } return new THREE.ExtrudeGeometry(s, { depth: h - 0.0008, bevelEnabled: true, bevelSize: 0.0004, bevelThickness: 0.0004, bevelSegments: 2, curveSegments: hole ? 64 : 1 }); };

export function instantCamera(M, o = {}) {
  const root = new THREE.Group(); root.name = 'instantCamera';
  const up = o.tripod ? 0.13 : 0.0, shake = new THREE.Group(); shake.position.y = up; root.add(shake);
  const W = 0.112, shell = new THREE.MeshPhysicalMaterial({ color: o.body ?? 0xefe6d6, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  const dark = M.plastic(o.face ?? 0x26282d, 0.5), black = M.plastic(0x0d0e10, 0.45), gloss = M.gloss(0x0b0c0e), acc = M.gloss(o.accent ?? 0xe9683c);
  const g = new THREE.Group(); g.position.y = 0.003; shake.add(g);
  const solid = (P, w, mat, B = 0.003) => { const e = new THREE.ExtrudeGeometry(roundedShape(P), { depth: w - 2 * B, bevelEnabled: true, bevelSize: B, bevelOffset: -B, bevelThickness: B, bevelSegments: 5, curveSegments: 14 }); e.translate(0, 0, -(w - 2 * B) / 2); e.rotateY(-Math.PI / 2); return add(g, creaseNormals(e), mat); };       // shape x -> +z, y -> y, extruded along x
  // the body in two halves: the lower film box with the print mouth, the upper optics housing (a dark seam between them)
  solid([[-0.055, 0, 0.006], [0.064, 0, 0.007], [0.066, 0.027, 0.007], [0.047, 0.034, 0.010], [-0.057, 0.034, 0.003]], W + 0.004, shell).name = 'camBody';
  solid([[-0.0545, 0.0325, 0.002], [0.044, 0.0325, 0.002], [0.044, 0.0375, 0.002], [-0.0545, 0.0375, 0.002]], W - 0.002, black, 0.001);
  solid([[-0.057, 0.036, 0.004], [0.046, 0.036, 0.004], [0.037, 0.099, 0.013], [0.010, 0.101, 0.02], [-0.042, 0.090, 0.018], [-0.057, 0.066, 0.014]], W + 0.002, shell, 0.004);
  for (const x of [-1, 1]) for (const z of [-0.04, 0.045]) add(g, cyl(0.005, 0.0055, 0.0035, 20), M.rubber, x * 0.043, -0.0013, z);
  // the front plate, leaning back with the housing
  const th = -Math.atan2(0.009, 0.063), F = new THREE.Group(); F.position.set(0, 0.0675, 0.0422); F.rotation.x = th; g.add(F);
  add(F, rbox(0.104, 0.053, 0.005, 0.0024, 4), dark, 0, 0, 0);
  add(F, rbox(0.104, 0.0018, 0.0054, 0.0008, 2), acc, 0, -0.0235, 0);
  // lens: base ring, focus ring (knurled), chrome ring, the barrel with its steps, two glass elements
  const L = new THREE.Group(); L.position.set(0.001, 0.0015, 0.0025); F.add(L);
  const zc = (rt, rb, h, mat, z, n = 72) => add(L, cyl(rt, rb, h, n), mat, 0, 0, z + h / 2, Math.PI / 2, 0, 0);
  zc(0.0262, 0.0272, 0.005, black, 0); add(L, knurled(0.0238, 0.0085, 84, 0.0006, 0.0212), black, 0, 0, 0.005);
  add(L, new THREE.TorusGeometry(0.0222, 0.0009, 12, 84), M.chrome, 0, 0, 0.0136);
  const lathe = (P, mat) => { const q = new THREE.LatheGeometry(P.map(([r, z]) => new THREE.Vector2(r, z)), 84); q.rotateX(Math.PI / 2); return add(L, q, mat); };
  lathe([[0.0216, 0.0128], [0.0216, 0.0158], [0.0208, 0.0166], [0.0196, 0.0162], [0.0186, 0.0142], [0.0186, 0.0126], [0.0166, 0.0120], [0.0166, 0.0104], [0.0146, 0.0098], [0.0146, 0.0084], [0.0126, 0.0078], [0.0126, 0.0060], [0.0, 0.0052]], new THREE.MeshPhysicalMaterial({ color: 0x1c1e24, roughness: 0.42, clearcoat: 0.5, side: THREE.DoubleSide }));
  const coat = (c, ir) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: ir, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, envMapIntensity: 1.5 });
  const dome = (r, R, z, mat) => { const a = Math.asin(r / R), q = new THREE.SphereGeometry(R, 56, 18, 0, Math.PI * 2, 0, a); q.rotateX(Math.PI / 2); return add(L, q, mat, 0, 0, z - R * Math.cos(a)); };
  const im = coat(0x2b2f6e, 1.7); Object.assign(im, { emissive: new THREE.Color(0x141a4a), emissiveIntensity: 0.8 }); const iris = dome(0.0118, 0.017, 0.0072, im); iris.castShadow = false;
  const front = dome(0.0186, 0.041, 0.0136, Object.assign(glareMaterial({ roughness: 0.03, env: 2.0 }), { iridescence: 0.9, iridescenceIOR: 1.6, iridescenceThicknessMinimum: 240, iridescenceThicknessMaximum: 380 })); front.castShadow = false; front.receiveShadow = false; front.userData.noAO = true;
  for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.225, tk = add(L, rbox(0.0007, i % 4 ? 0.0016 : 0.0026, 0.0004, 0.0001, 1), M.plastic(0xd8d9d4, 0.6), Math.sin(a) * 0.0251, Math.cos(a) * 0.0251, 0.0051); tk.rotation.z = -a; tk.castShadow = false; }
  // flash (viewer's left, above the button): a chrome reflector behind a ribbed window
  RIB = RIB || normalFromHeight(128, 128, (x) => Math.abs(((x % 8) / 8) - 0.5) * 2, 2.4);
  const fl = new THREE.Group(); fl.position.set(-0.0365, 0.0125, 0.0026); F.add(fl);
  add(fl, rbox(0.026, 0.0215, 0.005, 0.002, 3), gloss, 0, 0, 0.0008);
  const refl = add(fl, rbox(0.0215, 0.017, 0.001, 0.0004, 1), new THREE.MeshPhysicalMaterial({ color: 0xcfd6de, metalness: 0.9, roughness: 0.32, normalMap: RIB, normalScale: new THREE.Vector2(0.9, 0.9), clearcoat: 1, clearcoatRoughness: 0.06 }), 0, 0, 0.0033); refl.castShadow = false;
  const lampM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), lamp = add(fl, new THREE.PlaneGeometry(0.0215, 0.017), lampM, 0, 0, 0.0041); lamp.castShadow = lamp.receiveShadow = false; lamp.userData.noAO = true;
  // the viewfinder (viewer's right): a window in front, a tube through the top, the eyecup behind
  const vf = new THREE.Group(); vf.position.set(0.0368, 0.0135, 0.0026); F.add(vf);
  add(vf, rbox(0.0235, 0.0185, 0.0055, 0.0022, 3), gloss, 0, 0, 0.001); add(vf, rbox(0.0165, 0.0115, 0.001, 0.0008, 2), coat(0x141c30, 1.5), 0, 0, 0.0038).castShadow = false;
  add(g, rbox(0.024, 0.018, 0.012, 0.004, 3), M.rubber, 0.0368, 0.076, -0.056, 0.10); add(g, rbox(0.012, 0.008, 0.002, 0.001, 2), gloss, 0.0368, 0.076, -0.0625, 0.10);
  // under them: the shutter button, the light cell and the exposure slider
  const btnC = add(F, cyl(0.0082, 0.0088, 0.004, 48), black, -0.0365, -0.0115, 0.0035, Math.PI / 2); btnC.name = 'buttonCollar';
  const btn = add(F, new THREE.LatheGeometry([[0, 0.0052], [0.004, 0.0050], [0.0058, 0.0044], [0.0064, 0.0032], [0.0064, 0]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 48), acc, -0.0365, -0.0115, 0.0050, Math.PI / 2); btn.name = 'shutterButton';
  add(F, cyl(0.0032, 0.0036, 0.002, 28), gloss, 0.0295, -0.0085, 0.0032, Math.PI / 2); add(F, new THREE.SphereGeometry(0.0021, 20, 12), coat(0x2b2118, 1.4), 0.0295, -0.0085, 0.0040).scale.z = 0.5;
  add(F, rbox(0.0145, 0.0034, 0.0012, 0.0012, 2), black, 0.0415, -0.0085, 0.0030); add(F, rbox(0.0034, 0.0046, 0.0028, 0.001, 2), acc, 0.0432, -0.0085, 0.0038);
  // the print mouth in the lower lip: a dark slot, two steel rollers behind it, a rubber wiper
  const mouth = new THREE.Group(); mouth.position.set(0, 0.0165, 0.0635); mouth.rotation.x = -0.06; g.add(mouth);
  add(mouth, rbox(0.097, 0.0092, 0.006, 0.0022, 3), dark, 0, 0, -0.0005); add(mouth, rbox(0.0915, 0.0036, 0.0042, 0.0012, 2), M.plastic(0x040405, 0.9), 0, 0, 0.0009).receiveShadow = false;
  for (const y of [-1, 1]) add(mouth, cyl(0.00085, 0.00085, 0.0905, 16), M.steel, 0, y * 0.0021, 0.0024, 0, 0, Math.PI / 2);
  // strap lugs with rings, the film door's line, the counter window, a soft leather-look panel on the sides
  for (const s of [-1, 1]) { add(g, cyl(0.0042, 0.0046, 0.003, 24), M.steel, s * (W / 2 + 0.0022), 0.074, -0.026, 0, 0, Math.PI / 2); const r = add(g, new THREE.TorusGeometry(0.0062, 0.0009, 10, 36), M.chrome, s * (W / 2 + 0.0052), 0.0695, -0.026); r.rotation.y = 0.25 * s; add(g, rbox(0.0012, 0.022, 0.085, 0.0006, 1), M.leather(0x2b2d32), s * (W / 2 + 0.0018), 0.0175, 0.000); add(g, rbox(0.0008, 0.0008, 0.09, 0.0003, 1), black, s * (W / 2 + 0.0019), 0.0065, 0.0); }
  add(g, rbox(0.018, 0.009, 0.0012, 0.0005, 1), gloss, -0.034, 0.052, -0.0573);
  // the print waiting in the slot
  const pr = instantPrint(M, o.texture || o.url || null, { w: 0.0865, curl: 0.0008, focus: o.focus }), hold = new THREE.Group(); hold.position.copy(mouth.position); hold.rotation.copy(mouth.rotation); g.add(hold); hold.add(pr);
  const PH = pr.userData.size.h; root.print = pr; root.ready = pr.ready; root.setPicture = pr.setPicture;
  // the flash's light
  const lp = new THREE.SpotLight(0xf2f7ff, 0, 4, 1.05, 0.8, 1.1); lp.position.set(-0.036, 0.082, 0.056); lp.target.position.set(-0.03, 0.06, 1); g.add(lp, lp.target);     // forward only: it never lights the camera itself
  if (o.tripod) {
    const T = new THREE.Group(); root.add(T); add(T, cyl(0.013, 0.013, 0.006, 36), black, 0, up - 0.0025, 0); add(T, cyl(0.0065, 0.0065, 0.012, 24), M.steel, 0, up - 0.011, 0); add(T, new THREE.SphereGeometry(0.0095, 32, 20), M.chrome, 0, up - 0.022, 0);
    add(T, cyl(0.0125, 0.011, 0.018, 36), black, 0, up - 0.036, 0); const kn = add(T, knurled(0.006, 0.008, 28), acc, 0.012, up - 0.036, 0); kn.rotation.y = Math.PI / 2;
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 6, L3 = new THREE.Group(); L3.position.set(0, up - 0.043, 0); L3.rotation.y = a; T.add(L3); const len = Math.hypot(0.070, up - 0.043 - 0.004), tl = Math.atan2(0.070, up - 0.043 - 0.004), leg = new THREE.Group(); leg.rotation.x = -tl; L3.add(leg);
      add(leg, cyl(0.0052, 0.0045, len * 0.55, 20), M.blackAlu, 0, -len * 0.275, 0.004); add(leg, cyl(0.0033, 0.0033, len * 0.5, 16), M.alu, 0, -len * 0.74, 0.004); add(leg, cyl(0.0053, 0.0053, 0.006, 20), acc, 0, -len * 0.55, 0.004); add(L3, new THREE.SphereGeometry(0.0062, 20, 14), M.rubber, 0, -(up - 0.043) + 0.0063, 0.074); }
  }
  const R = rng(4), ph = [R() * 6, R() * 6];
  root.shoot = (k) => {
    const press = k <= 0 ? 0 : k < 0.07 ? smooth(0, 0.07, k) : 1 - smooth(0.14, 0.24, k); btn.position.z = 0.0050 - 0.0024 * press;
    const f = k < 0.10 || k > 0.26 ? 0 : k < 0.115 ? (k - 0.10) / 0.015 : Math.exp(-(k - 0.115) * 34); lampM.color.setRGB(3.6 * f, 3.9 * f, 4.3 * f); lp.intensity = (o.light ?? 1) * 1.1 * f;
    const e = k <= 0.26 ? 0 : clamp((k - 0.26) / 0.66, 0, 1), out = e * e * (3 - 2 * e) * 0.35 + e * 0.65;                                                     // the motor: nearly even speed
    pr.visible = k > 0.262; pr.position.set(0, -0.0004, -PH / 2 - 0.002 + (PH * 0.90) * out); const run = e > 0 && e < 1 ? 1 : 0;
    shake.position.set(run * 0.00022 * Math.sin(k * 420 + ph[0]), up + run * 0.00018 * Math.abs(Math.sin(k * 510 + ph[1])) - 0.0, 0); g.rotation.x = -0.012 * press * (k > 0 && k < 0.3 ? 1 : 0) * (o.tripod ? 1 : 0);
  };
  root.printPose = () => { pr.updateWorldMatrix(true, false); const p = V(), q = new THREE.Quaternion(), s = V(); pr.matrixWorld.decompose(p, q, s); return { position: p, quaternion: q, scale: s.x }; };
  root.lensPoint = () => L.localToWorld(V(0, 0, 0.0136)); root.flashPoint = () => fl.localToWorld(V(0, 0, 0.004));
  root.parts = { body: g, lens: L, flash: fl, button: btn, mouth };
  root.userData.size = { w: W + 0.004, h: up + 0.104, d: 0.122 };
  root.shoot(0);
  return root;
}
