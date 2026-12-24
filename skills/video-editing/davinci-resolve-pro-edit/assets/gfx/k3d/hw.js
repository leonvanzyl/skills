/* K3D hw - shared hardware helpers for gpu.js / ram.js / chip.js / apple.js (ES module, Three.js r187).
   Units: metres. Every builder is deterministic (seeded); animation is a pure function of t (update(t)).
   Materials are premium product-render PBR: anodised / brushed / clear-coated metal, epoxy, PCB with a
   procedural trace map. If a page passes the kit's materials in (opts.M), those override these by key. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, RoundedBoxGeometry, mergeGeometries };

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, p) => a + (b - a) * p;
export const smooth = (a, b, x) => { const p = clamp((x - a) / (b - a), 0, 1); return p * p * (3 - 2 * p); };
/* the house curves (explainer-broll anim.ts): easeOut = bezier(.16,1,.3,1), easeInOut = bezier(.65,0,.35,1) */
export function bezier(x1, y1, x2, y2) {
  const A = (a1, a2) => 1 - 3 * a2 + 3 * a1, B = (a1, a2) => 3 * a2 - 6 * a1, C = (a1) => 3 * a1;
  const calc = (t, a1, a2) => ((A(a1, a2) * t + B(a1, a2)) * t + C(a1)) * t;
  const slope = (t, a1, a2) => 3 * A(a1, a2) * t * t + 2 * B(a1, a2) * t + C(a1);
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const s = slope(t, x1, x2); if (Math.abs(s) < 1e-6) break; t -= (calc(t, x1, x2) - x) / s; }
    t = clamp(t, 0, 1);
    let lo = 0, hi = 1;
    for (let i = 0; i < 20 && Math.abs(calc(t, x1, x2) - x) > 1e-6; i++) { if (calc(t, x1, x2) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return calc(t, y1, y2);
  };
}
export const easeOut = bezier(0.16, 1, 0.3, 1);
export const easeInOut = bezier(0.65, 0, 0.35, 1);
/* progress of a tween that starts at t0 and lasts d, eased */
export const prog = (t, t0, d, e = easeInOut) => e(clamp((t - t0) / d, 0, 1));

/* ---------------- materials ---------------- */
const P = (o) => new THREE.MeshPhysicalMaterial(o);
let _M = null;
export function mats(over) {
  if (!_M) {
    _M = {
      // anodised dark shroud with a satin sheen and a thin clear coat (premium product-render look)
      shroud: P({ color: 0x24272c, metalness: 0.85, roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.22, sheen: 0.35, sheenRoughness: 0.4, sheenColor: 0x8aa4c8 }),
      shroudDeep: P({ color: 0x15171a, metalness: 0.7, roughness: 0.5 }),
      silver: P({ color: 0xd3d7dc, metalness: 1, roughness: 0.26, clearcoat: 0.35, clearcoatRoughness: 0.2 }),
      silverSatin: P({ color: 0xaeb3b9, metalness: 1, roughness: 0.4 }),
      gunmetal: P({ color: 0x5a5f66, metalness: 1, roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
      fanBlade: P({ color: 0x1d1e22, metalness: 0.0, roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.5, side: THREE.DoubleSide }),
      fanHub: P({ color: 0x17181b, metalness: 0.2, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
      fin: P({ color: 0xa9aeb4, metalness: 1, roughness: 0.38 }),
      finDark: P({ color: 0x5d6268, metalness: 1, roughness: 0.45 }),
      copper: P({ color: 0xd08a5c, metalness: 1, roughness: 0.26, clearcoat: 0.3 }),
      nickel: P({ color: 0xc9cbcf, metalness: 1, roughness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.1 }),
      gold: P({ color: 0xf0c060, metalness: 1, roughness: 0.22 }),
      epoxy: P({ color: 0x121316, metalness: 0.0, roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
      steel: P({ color: 0xa4a8ad, metalness: 1, roughness: 0.48 }),
      plastic: P({ color: 0x0e0f11, metalness: 0, roughness: 0.55 }),
      plasticGrey: P({ color: 0x3b3e44, metalness: 0, roughness: 0.5 }),
      choke: P({ color: 0x4a4d52, metalness: 0.6, roughness: 0.45 }),
      cap: P({ color: 0x2a2c30, metalness: 0.8, roughness: 0.35 }),
      smd: P({ color: 0x7a6a55, metalness: 0.2, roughness: 0.5 }),
      die: P({ color: 0xffffff, metalness: 0.35, roughness: 0.22, iridescence: 0.8, iridescenceIOR: 1.6, iridescenceThicknessMinimum: 160, iridescenceThicknessMaximum: 460, clearcoat: 1, clearcoatRoughness: 0.06 }),
      hole: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.9 }),
      // emissives (bloom picks these up; keep everything else under the bloom threshold)
      light: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3.2, roughness: 0.4 }),
      ledAzure: new THREE.MeshStandardMaterial({ color: 0x2f95ff, emissive: 0x2f95ff, emissiveIntensity: 3, roughness: 0.4 }),
    };
  }
  if (!over) return _M;
  // adopt only the shared metals from a kit material library (materials.js makeMaterials) so the video matches;
  // everything else (shroud, silver frame, blades, epoxy...) is tuned for the hardware close-ups
  const out = Object.assign({}, _M);
  for (const k of ['gold', 'copper']) if (over[k] && over[k].isMaterial) out[k] = over[k];
  return out;
}

/* ---------------- geometry ---------------- */
export function rbox(w, h, d, r = 0.001, seg = 3) {
  r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5, d / 2 - 1e-5);
  return new RoundedBoxGeometry(w, h, d, seg, Math.max(r, 1e-5));
}
/* rounded rectangle (centre cx, cy) as a Shape or a hole Path */
export function rrect(w, h, r, cx = 0, cy = 0, PathT = THREE.Shape) {
  const p = new PathT(), x = cx - w / 2, y = cy - h / 2;
  r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + h - r); p.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  p.lineTo(x + r, y + h); p.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + r); p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}
/* the end of a rounded rectangle: x0 (inner, square corners) to the outer end xe (rounded), full height h */
export function rrectEnd(x0, xe, h, r, PathT = THREE.Shape) {
  const p = new PathT(), s = Math.sign(xe - x0);
  if (s > 0) {
    p.moveTo(x0, -h / 2); p.lineTo(xe - r, -h / 2); p.absarc(xe - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
    p.lineTo(xe, h / 2 - r); p.absarc(xe - r, h / 2 - r, r, 0, Math.PI / 2, false); p.lineTo(x0, h / 2);
  } else {
    p.moveTo(x0, h / 2); p.lineTo(xe + r, h / 2); p.absarc(xe + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
    p.lineTo(xe, -h / 2 + r); p.absarc(xe + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false); p.lineTo(x0, -h / 2);
  }
  p.closePath();
  return p;
}
export function circle(cx, cy, r, PathT = THREE.Path) { const p = new PathT(); p.absarc(cx, cy, r, 0, Math.PI * 2, false); return p; }
export function poly(pts, PathT = THREE.Shape) { const p = new PathT(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; }
/* extrude a shape along +Z from z=0 to z=depth with a rounded bevel that keeps the outline exact */
export function extrude(shape, depth, bevel = 0.0006, curveSegments = 24, bevelSegments = 3) {
  const b = Math.min(bevel, depth / 2.2);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-5, depth - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments, curveSegments, steps: 1 });
  g.translate(0, 0, b);
  return g;
}
/* a parametric grid surface f(u,v) -> [x,y,z] */
export function grid(nu, nv, f) {
  const pos = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...f(i / nu, j / nv));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/* lathe a (r, z) profile around the Z axis */
export function latheZ(pts, seg = 64) {
  const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2); // lathe axis Y -> Z
  return g;
}
export function inst(geo, mat, mats4, { cast = true, receive = true } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, mats4.length);
  mats4.forEach((M4, i) => m.setMatrixAt(i, M4));
  m.instanceMatrix.needsUpdate = true; m.castShadow = cast; m.receiveShadow = receive;
  return m;
}
const _o = new THREE.Object3D();
export function T(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); _o.scale.set(sx, sy, sz); _o.updateMatrix(); return _o.matrix.clone();
}
export function mesh(geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false;
  if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
  if (o.name) m.name = o.name;
  return m;
}
export function shadows(obj, cast = true, receive = true) { obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } }); return obj; }

/* ---------------- procedural textures (seeded; canvas) ---------------- */
export function canvasTex(w, h, draw, { srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
/* PCB copper traces + vias + silkscreen, used as the board's colour map */
export function pcbTexture(w, h, seed = 7, base = '#14171b', trace = '#1f262c', silk = 'rgba(220,224,230,.55)') {
  return canvasTex(w, h, (g) => {
    const R = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let k = 0; k < 260; k++) {           // orthogonal / 45deg traces in bundles
      let x = R() * w, y = R() * h; const n = 2 + Math.floor(R() * 5), sp = 5 + R() * 4;
      const dir = Math.floor(R() * 4), len1 = 40 + R() * 260, len2 = 20 + R() * 180, bend = R() < 0.5 ? 1 : -1;
      g.strokeStyle = trace; g.lineWidth = 1.6 + R() * 1.6;
      for (let i = 0; i < n; i++) {
        const o = i * sp; g.beginPath();
        if (dir % 2 === 0) { g.moveTo(x, y + o); g.lineTo(x + len1, y + o); g.lineTo(x + len1 + len2 * 0.7, y + o + bend * len2 * 0.7); }
        else { g.moveTo(x + o, y); g.lineTo(x + o, y + len1); g.lineTo(x + o + bend * len2 * 0.7, y + len1 + len2 * 0.7); }
        g.stroke();
      }
    }
    g.fillStyle = '#2a3036';
    for (let k = 0; k < 420; k++) { g.beginPath(); g.arc(R() * w, R() * h, 1.6 + R() * 1.4, 0, 7); g.fill(); }
    g.strokeStyle = silk; g.lineWidth = 1.4;
    for (let k = 0; k < 26; k++) { const x = R() * w, y = R() * h, a = 10 + R() * 40, b = 8 + R() * 24; g.strokeRect(x, y, a, b); }
  });
}
/* a die shot: a floorplan of blocks with fine cell texture (CPU / GPU / cache regions) */
export function dieTexture(w, h, seed = 3, plan = 'gpu') {
  return canvasTex(w, h, (g) => {
    const R = rng(seed);
    g.fillStyle = '#3b4250'; g.fillRect(0, 0, w, h);
    const block = (x, y, bw, bh, col, cell) => {
      g.fillStyle = col; g.fillRect(x, y, bw, bh);
      g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
      for (let yy = y + cell; yy < y + bh; yy += cell) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + bw, yy); g.stroke(); }
      for (let xx = x + cell; xx < x + bw; xx += cell * 1.6) { g.beginPath(); g.moveTo(xx, y); g.lineTo(xx, y + bh); g.stroke(); }
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, bw - 2, bh - 2);
    };
    if (plan === 'gpu') {   // a grid of SM clusters around a central cache
      const cols = 8, rows = 6, m = w * 0.04, gw = (w - 2 * m) / cols, gh = (h - 2 * m) / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const tone = ['#4a5466', '#535d70', '#465062'][Math.floor(R() * 3)];
        block(m + c * gw + 3, m + r * gh + 3, gw - 6, gh - 6, tone, 6 + R() * 4);
      }
      block(w * 0.3, h * 0.42, w * 0.4, h * 0.16, '#6a5f7e', 5);
    }
  });
}
/* text/logo plate for engravings: returns a CanvasTexture (white ink on transparent) */
export function inkTexture(w, h, draw) {
  return canvasTex(w, h, (g) => { g.clearRect(0, 0, w, h); draw(g, w, h); });
}
export function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = src; });
}

/* ---------------- a product-photography studio environment (for dev + stills) ----------------
   a dark room with soft boxes: a big warm key panel front-left-top, a cool strip right/back (rim), a top
   panel and a low floor bounce. Turn it with scene.environmentRotation.y to sweep highlights across metal. */
export function studioEnvScene() {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 12), new THREE.MeshBasicMaterial({ color: 0x0b0c0f, side: THREE.BackSide }));
  room.position.y = 2; s.add(room);
  const panel = (w, h, col, k, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0.3, 0); s.add(m); return m;
  };
  panel(3.2, 2.2, 0xfff1e0, 5.0, -3.2, 3.2, 3.6);   // key softbox
  panel(0.7, 4.2, 0xcfe2ff, 6.0, 4.2, 1.8, -2.6);   // rim strip
  panel(0.6, 3.6, 0xffffff, 3.0, 4.6, 1.2, 3.0);    // side kicker strip
  panel(4.0, 2.0, 0xffffff, 1.6, 0.0, 5.5, 0.5);    // top panel
  panel(5.0, 0.8, 0x9fb4d6, 0.6, 0, -0.8, 4.5);     // floor bounce
  return s;
}
let _env = null;
export function studioEnv(renderer) {
  if (!_env) { const pm = new THREE.PMREMGenerator(renderer); _env = pm.fromScene(studioEnvScene(), 0.02).texture; pm.dispose(); }
  return _env;
}

/* a memory chip's lit face: glow strongest at the rim, faint markings (no brands) - used as emissiveMap */
let _chipGlow = null;
export function chipGlowTexture() {
  if (_chipGlow) return _chipGlow;
  _chipGlow = canvasTex(256, 224, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const grd = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.62);
    grd.addColorStop(0, 'rgba(255,255,255,0.55)'); grd.addColorStop(0.7, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.55)';
    [[40, 70, 150], [40, 100, 110], [40, 130, 128]].forEach(([x, y, l]) => g.fillRect(x, y, l, 9));
    g.beginPath(); g.arc(30, 30, 9, 0, 7); g.fill();
  });
  return _chipGlow;
}

/* engraved / printed labels: a canvas drawn with the page fonts once they are loaded (Figtree / Geist Mono are
   @font-face in every beat page). Returns { tex, ready }. draw(g, w, h) paints white ink on transparent. */
export function labelTexture(w, h, draw, fonts = ['600 40px Figtree', '500 40px "Geist Mono"']) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paint = () => { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); draw(g, w, h); tex.needsUpdate = true; };
  paint();
  const ready = (document.fonts ? Promise.all(fonts.map((f) => document.fonts.load(f).catch(() => null))) : Promise.resolve()).then(paint);
  return { tex, ready };
}
