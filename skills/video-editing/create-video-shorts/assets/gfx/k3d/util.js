/* K3D util - deterministic helpers shared by every 3D scene (K3D kit).
   import { rng, ease, kf, clamp, lerp, smooth, hsl } from './assets/k3d/util.js'; */
import * as THREE from 'three';

/* the output-frame clock (create-video-shorts: 60 fps output). render_full.sh captures at 240 fps and blends the captures at
   n/60 - 4.2 ms, n/60 and n/60 + 4.2 ms into output frame n (measured; the one at +8.3 ms is dropped). Anything that STEPS - a
   counter, typed text, a footage frame, an LED switching - must read qt(t): constant over every blend window, stepping half an
   output frame past the grid (QO = 8.3 ms, the dropped capture), so each output frame shows exactly one value (a step inside
   the window = a double-exposed frame). Measured clean for switches in (n/60 + 4.2, n/60 + 12.5] ms. */
export const OUT_FPS = 60;
export const QO = 0.5 / OUT_FPS;
export function qt(t, fps = OUT_FPS) { return Math.floor(t * fps + 0.5 + 1e-6) / fps; }
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, p) => a + (b - a) * p;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

/* seeded PRNG (mulberry32): const R = rng(7); R() -> [0,1) */
export function rng(seed = 1) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/* hash noise in [0,1) for an integer + seed (stateless) */
export function hash(i, seed = 0) { let h = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(seed | 0, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2d); h ^= h >>> 15; return (h >>> 0) / 4294967296; }

/* easing by name (GSAP names); uses gsap.parseEase when the page has gsap, else built-ins */
const BUILTIN = {
  linear: (p) => p,
  'sine.inOut': (p) => -(Math.cos(Math.PI * p) - 1) / 2,
  'sine.out': (p) => Math.sin((p * Math.PI) / 2),
  'sine.in': (p) => 1 - Math.cos((p * Math.PI) / 2),
  'power1.inOut': (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2),
  'power2.inOut': (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
  'power3.inOut': (p) => (p < 0.5 ? 8 * p ** 4 : 1 - Math.pow(-2 * p + 2, 4) / 2),
  'power2.out': (p) => 1 - Math.pow(1 - p, 3),
  'power3.out': (p) => 1 - Math.pow(1 - p, 4),
  'power2.in': (p) => p * p * p,
  'power1.in': (p) => p * p,
  'power1.out': (p) => 1 - (1 - p) * (1 - p),
};
/* cubic-bezier easing (CSS semantics) */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t, sy = (t) => ((ay * t + by) * t + cy) * t, dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x; for (let i = 0; i < 8; i++) { const e = sx(t) - x, d = dx(t); if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break; t -= e / d; }
    let lo = 0, hi = 1; if (Math.abs(sx(t) - x) > 1e-5) { t = x; for (let i = 0; i < 30; i++) { const v = sx(t); if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; } }
    return sy(t);
  };
}
/* the house curves (the channel's approved motion: explainer-broll): fast start + long settle for landings/reveals,
   a symmetric S for camera moves */
BUILTIN['k.out'] = bezier(0.16, 1, 0.3, 1);
BUILTIN['k.inOut'] = bezier(0.65, 0, 0.35, 1);
BUILTIN['k.flip'] = bezier(0.45, 0, 0.25, 1);
/* damped spring 0 -> 1 (Remotion-style physics, mass 1), t seconds since start.
   pops: damping 12-16, stiffness 200-220 (visible overshoot); settling layout: damping 18-22, stiffness 120-160 */
export function spring(t, damping = 14, stiffness = 210, mass = 1) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass), z = damping / (2 * Math.sqrt(stiffness * mass));
  if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + (z * w0 / wd) * Math.sin(wd * t)); }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}
const _ez = {};
export function ease(name = 'power2.inOut') {
  if (typeof name === 'function') return name;
  if (_ez[name]) return _ez[name];
  let f = BUILTIN[name];
  if (!f && window.gsap && window.gsap.parseEase) f = window.gsap.parseEase(name);
  return (_ez[name] = f || BUILTIN['power2.inOut']);
}

/* keyframe track of numbers / arrays / objects of numbers.
   kf([[t0, v0], [t1, v1, 'power2.inOut'], ...]) -> (t) => value ; the ease on a key shapes the segment ENDING at it.
   Values may be numbers, arrays or {k: number}. Missing keys in objects carry forward. */
export function kf(keys) {
  keys = keys.slice().sort((a, b) => a[0] - b[0]);
  // carry object keys forward
  let cur = null;
  keys = keys.map((k) => {
    if (k[1] && typeof k[1] === 'object' && !Array.isArray(k[1])) { cur = Object.assign({}, cur || {}, k[1]); return [k[0], Object.assign({}, cur), k[2]]; }
    return k;
  });
  const mixv = (a, b, p) => {
    if (typeof a === 'number') return a + (b - a) * p;
    if (Array.isArray(a)) return a.map((x, i) => x + (b[i] - x) * p);
    const o = {}; for (const k in b) o[k] = (a[k] ?? b[k]) + (b[k] - (a[k] ?? b[k])) * p; return o;
  };
  const copy = (v) => (Array.isArray(v) ? v.slice() : v && typeof v === 'object' ? Object.assign({}, v) : v);   // never hand out the stored key
  return (t) => {
    if (t <= keys[0][0]) return copy(keys[0][1]);
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (t < b[0]) { const p = ease(b[2] || 'power2.inOut')(clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1)); return mixv(a[1], b[1], p); }
    }
    return copy(keys[keys.length - 1][1]);
  };
}

/* camera rig track: keys [[t, {p:[x,y,z], l:[x,y,z], fov}], ...]; position and look-at interpolate separately
   (so a pull-back feels like a dolly, not a swing). apply(camera, t) */
export function camTrack(keys) {
  const f = kf(keys.map((k) => [k[0], { px: k[1].p[0], py: k[1].p[1], pz: k[1].p[2], lx: k[1].l[0], ly: k[1].l[1], lz: k[1].l[2], fov: k[1].fov ?? 30, roll: k[1].roll ?? 0 }, k[2]]));
  const tmp = new THREE.Vector3();
  return {
    at: f,
    apply(camera, t) {
      const c = f(t);
      camera.position.set(c.px, c.py, c.pz);
      camera.up.set(Math.sin(c.roll), Math.cos(c.roll), 0);
      camera.lookAt(tmp.set(c.lx, c.ly, c.lz));
      if (Math.abs(camera.fov - c.fov) > 1e-4) { camera.fov = c.fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();                                   // so S.project() is exact for this t (HTML pins)
      return c;
    },
  };
}

/* smooth hue-cycling RGB colour (HSL), deterministic in t */
export function rgbAt(t, phase = 0, speed = 0.08, s = 1, l = 0.55) { return new THREE.Color().setHSL((((phase + t * speed) % 1) + 1) % 1, s, l); }

/* the RGB palette loop (a designed "colour changer": azure -> iris -> magenta -> ember -> iris -> cyan -> azure; no
   muddy yellow-greens). phase 0..1 (wraps) -> THREE.Color (linear, ~unit brightness) */
const PAL = [0x2f95ff, 0x7a5cff, 0xd14bff, 0xff5a8a, 0xff8a5b, 0xb05cff, 0x3fd0ff].map((h) => new THREE.Color(h));
export function palette(ph) {
  ph = ((ph % 1) + 1) % 1; const n = PAL.length, x = ph * n, i = Math.floor(x), f = x - i;
  const s = f * f * (3 - 2 * f);
  return PAL[i % n].clone().lerp(PAL[(i + 1) % n], s);
}
/* set every mesh in a group to cast / receive shadows */
export function shadows(obj, cast = true, receive = true) {
  obj.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = receive; } });
  return obj;
}
/* exclude from the AO g-buffer (glass, screens' glare, steam) */
export function noAO(obj) { obj.traverse((m) => { m.userData.noAO = true; }); obj.userData.noAO = true; return obj; }

/* mesh shorthand: mesh(geo, mat, [x,y,z], [rx,ry,rz], parent) */
export function mesh(geo, mat, pos, rot, parent) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
