/* people2.js - the HOUSE character style for every 3D scene with people (Leon, Dec 2026: "a stylized look is perfect ...
   something that you could easily recreate going forward"). Default style 'clay':
     'clay'      (DEFAULT) a procedural figure: head ~1:5.5, rounded tapered limbs, mitten hands with a thumb, a sculpted hair cap,
                 two soft dark oval eyes + a hint of brows (no nose / mouth); matte clay / satin with a soft sheen; clothes as colour
                 blocks (top, trousers or skirt, shoes); diverse skin tones, hair and genders (CAST).
     'mannequin' the same rig, faceless porcelain egg heads, natural ~1:7 proportions, one satin skin tone.
     'chibi'     the same rig at toy proportions (head ~1:3), glossy dot eyes, rosy cheeks.
   A RIGID JOINTED HIERARCHY (rounded parts parented to joint pivots, joints covered by spheres): nothing to skin, nothing tears.
   Everything is a pure function of t (call pose(t, ...) every frame from S.onLate / S.onFrame):
     import * as P2 from './k3d/people2.js';
     const c = P2.character({ ...P2.CAST[0], seed: 3 });            // style defaults to 'clay'; or P2.character('chibi', spec)
     scene.add(c.root);
     c.pose(t, { mode: 'type', pos: [x, 0, z], rotY, seat: 0.48, keys: V3, look: V3 });   (keys = the home-row centre)
   modes: 'idle' | 'stand' | 'walk' (+ dist = metres walked: the gait is tied to distance; + gait 0..1 eases into / out of a stop)
          | 'sit' | 'type' | 'wave' | 'talk'
   carry: 'mug' | 'tray' | 'plates' | 'laptop' (props attached with c.attach(name, obj): mug, tray, plateL / plateR, laptop)
   reach: [{ side: 'L'|'R', target: V3 or (c) => V3, w, f: fingers dir, p: palm dir }] - extra hand targets (a fork to c.mouth())
   look: V3 (head + neck share a clamped yaw / pitch), hold(side, obj): an object rides in a hand.
   IK RULES (review 2): every two-hand target is built in the CHARACTER's own frame (+X = its LEFT; a typist faces the desk, so the
   desk's +X is the typist's RIGHT - that swap crossed the forearms into an X); typing hands ~0.28 m apart on the home row, elbows
   out and down; twoBoneIK clamps every target to <= 0.9 x (upper + fore) from the shoulder and >= 0.42 (elbows always bent,
   never stretched); relaxed / walking arms keep >= 40 deg of elbow bend. c.armMetrics() -> per arm {reach, elbow deg} for the
   check (reach <= 0.95, elbow 25-160 deg); c.radius = the floor footprint from the scaled proportions (nav.js). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sm = (p) => { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); };
function hash(i, seed = 0) { let h = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(seed | 0, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2d); h ^= h >>> 15; return (h >>> 0) / 4294967296; }

/* ---------------------------------------------------------------- palettes (calm real colours; azure is reserved for state) */
export const SKIN = ['#e8c4a6', '#dba67f', '#c48a5c', '#a06a44', '#77492f', '#523222'];
export const HAIR = { black: '#1e1b19', dark: '#3a2a20', brown: '#6a4a33', auburn: '#8c4428', blonde: '#d6b06c', grey: '#bdb8b0' };
export const CLOTH = { navy: '#2c3a55', slate: '#4b5563', olive: '#5d6b45', terracotta: '#b4654b', mustard: '#c99f3e', cream: '#e8e0cc',
  charcoal: '#2b2d31', denim: '#4a6584', burgundy: '#6c2e3a', sage: '#8ea58a', camel: '#ad885a', white: '#ebe8e1', rust: '#9c4f2e',
  teal: '#3e6b6b', plum: '#5c4462', khaki: '#a49a78' };

/* ---------------------------------------------------------------- proportions per style (metres) */
const PROPS = {
  clay: { foot: 0.08, shin: 0.36, thigh: 0.37, pelvis: 0.1, torso: 0.36, neck: 0.05, head: 0.33, upper: 0.25, fore: 0.23, hand: 0.1,
    shoulder: 0.19, hip: 0.1, rUpper: [0.063, 0.055], rFore: [0.053, 0.046], rThigh: [0.095, 0.072], rShin: [0.069, 0.056], waist: 0.15, chest: 0.172,
    depth: 0.7, headW: 0.88, neckR: 0.05 },
  mannequin: { foot: 0.07, shin: 0.42, thigh: 0.43, pelvis: 0.09, torso: 0.44, neck: 0.08, head: 0.245, upper: 0.30, fore: 0.265, hand: 0.105,
    shoulder: 0.18, hip: 0.088, rUpper: [0.05, 0.041], rFore: [0.041, 0.033], rThigh: [0.08, 0.056], rShin: [0.056, 0.04], waist: 0.12, chest: 0.155,
    depth: 0.62, headW: 0.78, neckR: 0.042 },
  chibi: { foot: 0.075, shin: 0.2, thigh: 0.21, pelvis: 0.07, torso: 0.3, neck: 0.03, head: 0.46, upper: 0.17, fore: 0.155, hand: 0.085,
    shoulder: 0.15, hip: 0.08, rUpper: [0.055, 0.05], rFore: [0.05, 0.045], rThigh: [0.075, 0.066], rShin: [0.064, 0.058], waist: 0.135, chest: 0.15,
    depth: 0.72, headW: 0.98, neckR: 0.05 },
};

/* ---------------------------------------------------------------- geometry */
const GC = {};
function taper(r0, r1, L, seg = 28) {   // a capsule from y=0 (radius r0) down to y=-L (radius r1)
  const k = `t${r0},${r1},${L}`; if (GC[k]) return GC[k];
  const pts = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.sin(a)), -L - r1 * Math.cos(a))); }
  for (let i = 0; i <= 8; i++) { const b = (i / 8) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, r0 * Math.cos(b)), r0 * Math.sin(b))); }
  return (GC[k] = new THREE.LatheGeometry(pts, seg));
}
function lathe(pts, seg = 40) { return new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(1e-4, p[0]), p[1])), seg); }
function sphere(r, w = 32, h = 24) { const k = `s${r},${w}`; return GC[k] || (GC[k] = new THREE.SphereGeometry(r, w, h)); }
function rbox(w, h, d, r) { const k = `b${w},${h},${d},${r}`; return GC[k] || (GC[k] = new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4))); }
function mesh(geo, mat, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
const joint = (parent, x, y, z, name) => { const j = new THREE.Group(); j.name = name; j.position.set(x, y, z); parent.add(j); j.userData.rest = j.position.clone(); return j; };

/* ---------------------------------------------------------------- materials */
const MC = {};
function mat(style, hex, kind = 'cloth') {
  const k = style + hex + kind; if (MC[k]) return MC[k];
  const c = new THREE.Color(hex);
  const o = { color: c, metalness: 0 };
  if (style === 'clay') Object.assign(o, kind === 'eye' ? { roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.2 }
    : { roughness: kind === 'hair' ? 0.5 : 0.64, sheen: kind === 'skin' ? 0.22 : 0.42, sheenRoughness: 0.6, sheenColor: c.clone().offsetHSL(0, -0.05, kind === 'skin' ? 0.12 : 0.2), clearcoat: kind === 'skin' ? 0.1 : 0.04, clearcoatRoughness: 0.6 });
  else if (style === 'mannequin') Object.assign(o, kind === 'skin' ? { roughness: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.28, sheen: 0.25, sheenColor: new THREE.Color(0xffffff) }
    : { roughness: 0.52, sheen: 0.6, sheenRoughness: 0.45, sheenColor: c.clone().offsetHSL(0, -0.05, 0.25) });
  else Object.assign(o, kind === 'eye' ? { roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }
    : { roughness: kind === 'hair' ? 0.32 : 0.42, clearcoat: 0.45, clearcoatRoughness: 0.28, sheen: 0.2, sheenColor: c.clone().offsetHSL(0, 0, 0.2) });
  return (MC[k] = new THREE.MeshPhysicalMaterial(o));
}

/* ================================================================ the procedural figure (clay / mannequin / chibi) */
class Figure {
  constructor(style, s = {}) {
    this.style = style; this.s = s; const P = this.P = Object.assign({}, PROPS[style]);
    const f = s.sex === 'f';
    if (f) { P.shoulder *= 0.92; P.hip *= 1.05; P.waist *= 0.9; P.chest *= 0.96; }
    const sc = s.scale || 1;
    const skinHex = style === 'mannequin' ? '#ece4d8' : (s.skin || SKIN[1]);
    const M = this.M = {
      skin: mat(style, skinHex, 'skin'), top: mat(style, s.top || CLOTH.navy), bottom: mat(style, s.bottom || CLOTH.charcoal),
      shoes: mat(style, s.shoes || '#25262a', 'shoe'), hair: mat(style, s.hair || HAIR.dark, 'hair'),
      eye: mat(style, style === 'chibi' ? '#151515' : '#191413', 'eye'), white: mat(style, '#ffffff', 'eye'),
    };
    const sleeve = s.sleeves === 'short' ? M.skin : M.top;
    const root = this.root = new THREE.Group(); root.name = 'fig_' + style; root.scale.setScalar(sc);
    const legY = P.foot + P.shin + P.thigh;
    const J = this.J = {};
    J.hips = joint(root, 0, legY, 0, 'hips');
    // pelvis (trousers) + the skirt option
    mesh(lathe([[0.0, -P.pelvis * 0.85], [P.hip * 1.15, -P.pelvis * 0.7], [P.hip * 1.55, -P.pelvis * 0.15], [P.waist * 1.04, P.pelvis * 0.9], [0, P.pelvis * 1.0]], 40), M.bottom, J.hips).scale.z = P.depth * 1.05;
    if (s.skirt) mesh(lathe([[0, 0], [P.waist * 1.05, P.pelvis * 0.6], [P.hip * 1.75, -P.thigh * 0.15], [P.hip * 2.3, -P.thigh * 0.75], [P.hip * 2.25, -P.thigh * 0.78], [0, -P.thigh * 0.2]], 40), M.bottom, J.hips).scale.z = 0.85;
    // spine + torso (top colour), neck, head
    J.spine = joint(J.hips, 0, P.pelvis * 0.9, 0, 'spine');
    const T = P.torso;
    const torso = mesh(lathe([[0, -0.02], [P.waist, 0.0], [P.waist * 1.03, T * 0.22], [P.chest, T * 0.58], [P.shoulder * 0.98, T * 0.86], [P.shoulder * 0.82, T * 0.98], [P.neckR * 1.9, T * 1.05], [P.neckR * 1.1, T * 1.07], [0, T * 1.07]], 44), M.top, J.spine);
    torso.scale.z = P.depth;
    J.neck = joint(J.spine, 0, T * 1.0, 0, 'neck');
    mesh(new THREE.CylinderGeometry(P.neckR, P.neckR * 1.08, P.neck + 0.05, 20), M.skin, J.neck, 0, P.neck / 2, 0);
    J.head = joint(J.neck, 0, P.neck, 0, 'head');
    this.buildHead();
    // arms
    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      const sh = J['sh' + side] = joint(J.spine, sx * (P.shoulder - P.rUpper[0] * 0.55), T * 0.86, 0, 'sh' + side);
      mesh(sphere(P.rUpper[0] * 1.04), M.top, sh);                             // shoulder cap
      mesh(taper(P.rUpper[0], P.rUpper[1], P.upper), s.sleeves === 'short' ? M.skin : M.top, sh);
      if (s.sleeves === 'short') mesh(taper(P.rUpper[0] * 1.08, P.rUpper[0] * 1.02, P.upper * 0.42), M.top, sh);
      const el = J['el' + side] = joint(sh, 0, -P.upper, 0, 'el' + side);
      mesh(sphere(P.rFore[0] * 1.06), sleeve, el);
      mesh(taper(P.rFore[0], P.rFore[1], P.fore), s.sleeves === 'long' || !s.sleeves ? M.top : M.skin, el);
      if (!s.sleeves || s.sleeves === 'long') mesh(taper(P.rFore[1] * 1.12, P.rFore[1] * 1.1, P.fore * 0.12), M.top, el, 0, -P.fore * 0.86, 0);
      const wr = J['wr' + side] = joint(el, 0, -P.fore, 0, 'wr' + side);
      this.buildHand(wr, sx);
    }
    // legs
    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      const hp = J['hp' + side] = joint(J.hips, sx * P.hip, 0, 0, 'hp' + side);
      const legMat = s.skirt ? M.skin : M.bottom;
      mesh(taper(P.rThigh[0], P.rThigh[1], P.thigh), legMat, hp);
      const kn = J['kn' + side] = joint(hp, 0, -P.thigh, 0, 'kn' + side);
      mesh(sphere(P.rShin[0] * 1.08), legMat, kn);
      mesh(taper(P.rShin[0], P.rShin[1], P.shin), legMat, kn);
      const an = J['an' + side] = joint(kn, 0, -P.shin, 0, 'an' + side);
      const fl = P.foot * 2.9 * (style === 'chibi' ? 1.25 : 1);
      mesh(rbox(P.rShin[1] * 2.3, P.foot, fl, P.foot * 0.45), M.shoes, an, 0, -P.foot * 0.5, fl * 0.3);
    }
    this.joints = Object.values(J);
    for (const j of this.joints) j.userData.rq = j.quaternion.clone();
    this.props = {};
    this.height = (legY + P.pelvis * 0.9 + T + P.neck + P.head) * sc;
    this.seed = s.seed || 1;
  }

  buildHead() {
    const { P, M, style, s, J } = this;
    const hr = P.head / 2, rx = hr * P.headW, ry = hr, rz = hr * (style === 'chibi' ? 0.95 : 0.92);
    const hc = J.headC = joint(J.head, 0, ry * 0.92, style === 'chibi' ? 0.0 : 0.01, 'headC');
    const head = mesh(sphere(1, 48, 36), M.skin, hc); head.scale.set(rx, ry, rz);
    this.headR = { rx, ry, rz };
    // a point on the face (u: -1..1 across, v: -1..1 up), with its outward normal, for facial features
    const onFace = (x, y, inset = 0) => { const zz = rz * Math.sqrt(Math.max(0.02, 1 - (x / rx) ** 2 - (y / ry) ** 2)) - inset;
      const n = V(x / (rx * rx), y / (ry * ry), zz / (rz * rz)).normalize(); return { p: V(x, y, zz), n }; };
    const place = (m, f) => { m.position.copy(f.p); m.lookAt(f.p.clone().add(f.n)); hc.add(m); m.castShadow = false; return m; };
    this.eyes = [];
    if (style === 'clay') {
      for (const sx of [1, -1]) {
        const e = new THREE.Mesh(sphere(rx * 0.125, 24, 16), M.eye); e.scale.set(0.74, 1.0, 0.42); place(e, onFace(sx * rx * 0.34, -ry * 0.04, 0.005)); this.eyes.push(e);
        if (s.brows !== false) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(rx * 0.022, rx * 0.12, 4, 8), mat(style, s.hair || HAIR.dark, 'hair'));
          b.rotation.z = Math.PI / 2; const f = onFace(sx * rx * 0.36, ry * 0.24, 0.003); const g = new THREE.Group(); place(g, f); b.rotation.set(0, 0, Math.PI / 2 + sx * 0.12); g.add(b); }
      }
    } else if (style === 'chibi') {
      for (const sx of [1, -1]) {
        const e = new THREE.Mesh(sphere(rx * 0.12, 24, 16), M.eye); e.scale.set(0.86, 1.08, 0.5); place(e, onFace(sx * rx * 0.34, -ry * 0.16, 0.006)); this.eyes.push(e);
        const hl = new THREE.Mesh(sphere(rx * 0.035, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.95, 0.95) })); hl.position.set(-rx * 0.04, rx * 0.05, rx * 0.05); e.add(hl);
        const ck = new THREE.Mesh(new THREE.CircleGeometry(rx * 0.13, 28), new THREE.MeshBasicMaterial({ color: 0xff8f88, transparent: true, opacity: 0.38, depthWrite: false }));
        place(ck, onFace(sx * rx * 0.55, -ry * 0.36, -0.002)); ck.userData.noAO = true;
      }
    }
    // hair (clay / chibi): a sculpted cap that leaves the face open (front hairline above the brows, sides to the ears, back
    // to the nape) + the style's extra volumes
    if (style !== 'mannequin' && s.hairStyle !== 'bald') {
      const hs = s.hairStyle || 'short', hm = M.hair, k = hs === 'buzz' ? 1.025 : (style === 'chibi' ? 1.07 : 1.055);
      const add = (geo, sx, sy, sz, x, y, z, rx_ = 0, ry_ = 0, rz_ = 0) => { const m = new THREE.Mesh(geo, hm); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx_, ry_, rz_); m.castShadow = true; m.receiveShadow = true; hc.add(m); return m; };
      add(new THREE.SphereGeometry(1, 48, 32, 0, Math.PI * 2, 0, 1.58), rx * k, ry * k, rz * k, 0, ry * 0.02, -rz * 0.02, -0.52);              // the crown, tilted back
      add(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), rx * (k - 0.012), ry * (k - 0.02), rz * (k - 0.015), 0, -ry * 0.05, -rz * 0.03, -1.75);   // the back, down to the nape
      for (const sx of [1, -1]) add(sphere(1, 28, 20), rx * 0.3, ry * 0.42, rz * 0.5, sx * rx * 0.8, ry * 0.12, -rz * 0.22);   // over the ears
      if (hs === 'short' || hs === 'quiff') add(sphere(1, 28, 20), rx * 0.62, ry * 0.26, rz * 0.5, rx * 0.12, ry * 0.86, rz * 0.3, 0, 0, -0.22);
      if (hs === 'bob' || hs === 'long') { for (const sx of [1, -1]) add(sphere(1, 32, 24), rx * 0.36, ry * 0.72, rz * 0.72, sx * rx * 0.82, -ry * 0.18, -rz * 0.18);
        add(sphere(1, 32, 24), rx * 0.95, ry * 0.7, rz * 0.5, 0, -ry * 0.22, -rz * 0.62);
        add(sphere(1, 28, 20), rx * 0.75, ry * 0.22, rz * 0.45, rx * 0.15, ry * 0.68, rz * 0.5, 0, 0, -0.35); }                     // the fringe, swept
      if (hs === 'long') add(rbox(rx * 1.6, ry * 1.4, rz * 0.5, rx * 0.24), 1, 1, 1, 0, -ry * 0.95, -rz * 0.6, 0.12);
      if (hs === 'bun') add(sphere(rx * 0.38), 1, 1, 1, 0, ry * 0.78, -rz * 0.62);
      if (hs === 'puffs') for (const sx of [1, -1]) add(sphere(rx * 0.34), 1, 1, 1, sx * rx * 0.72, ry * 0.75, -rz * 0.15);
      if (hs === 'curly') for (let i = 0; i < 11; i++) { const a2 = (i / 11) * Math.PI * 2; add(sphere(rx * 0.27, 20, 14), 1, 1, 1, Math.cos(a2) * rx * 0.72, ry * (0.7 + 0.1 * Math.sin(a2 * 3)), Math.sin(a2) * rz * 0.6 - rz * 0.18); }
    }
  }

  buildHand(wr, sx) {
    const { P, M, style } = this;
    const hand = new THREE.Group(); wr.add(hand); hand.name = 'hand';
    const w = P.rFore[1] * 1.9, h = P.hand, d = P.rFore[1] * (style === 'chibi' ? 1.4 : 1.05);
    mesh(rbox(d, h, w, Math.min(d, w) * 0.48), M.skin, hand, 0, -h * 0.5, 0);       // the mitten: thin across x (the palm faces the body)
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(d * 0.32, h * 0.32, 4, 10), M.skin);
    th.position.set(-sx * d * 0.25, -h * 0.28, w * 0.48); th.rotation.set(0.55, 0, -sx * 0.25); th.castShadow = true; hand.add(th);
    this.hands = this.hands || {}; this.hands[sx > 0 ? 'L' : 'R'] = hand;
  }

  /* ----- pose helpers */
  reset() { for (const j of this.joints) { j.quaternion.copy(j.userData.rq); if (j.userData.rest) j.position.copy(j.userData.rest); } }
  rot(j, x = 0, y = 0, z = 0) { this.J[j].rotation.set(x, y, z, 'XYZ'); }
  local(x, y, z) { return this.root.localToWorld(V(x / this.root.scale.x, y / this.root.scale.y, z / this.root.scale.z)); }
  sideV() { return V(Math.cos(this.root.rotation.y), 0, -Math.sin(this.root.rotation.y)); }
  fwdV() { return V(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y)); }
  bone(name) { return this.J[name]; }

  /* a wrist orientation in the character's frame: fingers along f, palm facing p (both in root space) */
  orientHand(side, f, p) {
    const j = this.J['wr' + side];
    const Y = f.clone().normalize().negate();                       // the hand's local -Y = fingers
    const X = (side === 'L' ? p.clone().negate() : p.clone()).normalize();   // palm normal: -X (left) / +X (right)
    const Xo = X.clone().sub(Y.clone().multiplyScalar(X.dot(Y))).normalize();
    const Z = Xo.clone().cross(Y);
    const m = new THREE.Matrix4().makeBasis(Xo, Y, Z);
    const qLocalRoot = new THREE.Quaternion().setFromRotationMatrix(m);
    const qWorld = this.root.getWorldQuaternion(new THREE.Quaternion()).multiply(qLocalRoot);
    const pq = j.parent.getWorldQuaternion(new THREE.Quaternion());
    j.quaternion.copy(pq.invert().multiply(qWorld)); j.updateMatrixWorld(true);
  }

  armIK(side, target, pole, w = 1) { twoBoneIK(this.J['sh' + side], this.J['el' + side], this.J['wr' + side], target, pole, w); }

  look(target, w = 1) {
    if (!target) return;
    this.root.updateMatrixWorld(true);
    const hp = this.J.head.getWorldPosition(V());
    const d = target.clone().sub(hp); const ry = this.root.rotation.y;
    const lx = d.x * Math.cos(ry) - d.z * Math.sin(ry), lz = d.x * Math.sin(ry) + d.z * Math.cos(ry);
    const yaw = clamp(Math.atan2(lx, lz), -1.0, 1.0) * w, pitch = clamp(-Math.atan2(d.y, Math.hypot(lx, lz)), -0.5, 0.6) * w;
    this.J.neck.rotation.y += yaw * 0.4; this.J.neck.rotation.x += pitch * 0.35;
    this.J.head.rotation.y += yaw * 0.6; this.J.head.rotation.x += pitch * 0.65;
  }

  blink(t) {
    const sd = this.seed * 7.31; const per = 3.2 + hash(1, this.seed) * 2.2; const u = ((t + sd) % per) / per;
    const k = u > 0.96 ? Math.sin((u - 0.96) / 0.04 * Math.PI) : 0;
    for (const e of this.eyes) e.scale.y = (this.style === 'chibi' ? 1.08 : 1.0) * (1 - 0.9 * k);
  }

  /* ----- the actions */
  pose(t, a = {}) {
    const { P, J } = this; this.reset();
    const r = this.root; const s = this.seed;
    if (a.pos) r.position.set(a.pos[0], a.pos[1] || 0, a.pos[2]); if (a.rotY != null) r.rotation.y = a.rotY;
    const mode = a.mode || 'idle';
    const breath = Math.sin(t * 1.7 + s);
    // ---- legs / pelvis
    // gait: a.gait (0..1, default 1) = how much of the walk cycle shows; it blends into the standing pose, so a walker eases
    // into a stop and out of it without a pop (nav.js walkK / shuttle give it from the speed)
    const walkPose = () => {
        const stride = (P.thigh + P.shin) * 1.75 * r.scale.x, ph = (a.dist || 0) / stride * Math.PI * 2;
        for (const [side, o] of [['L', 0], ['R', Math.PI]]) {
          const p = ph + o, sw = Math.sin(p);
          this.rot('hp' + side, -0.46 * sw, 0, 0);
          this.rot('kn' + side, 0.08 + 0.75 * Math.pow(Math.max(0, Math.cos(p - 0.35)), 1.4), 0, 0);
          this.rot('an' + side, -0.18 * sw + 0.25 * Math.max(0, -Math.cos(p + 0.6)) * 0.6, 0, 0);
          if (!a.carry || (a.carry === 'mug' && side === 'L') || (a.carry === 'tray' && side === 'R')) {
            this.rot('sh' + side, 0.36 * Math.sin(p + Math.PI), 0, (side === 'L' ? 1 : -1) * 0.07);
            this.rot('el' + side, -(0.7 + 0.22 * Math.max(0, Math.sin(p + Math.PI))), 0, 0);   // >= 40 deg: reach stays < 0.95 of the chain
          }
        }
        J.hips.position.y = J.hips.userData.rest.y + 0.022 * Math.cos(2 * ph) * r.scale.x - 0.01;
        J.hips.rotation.set(0, 0.09 * Math.sin(ph), 0.035 * Math.cos(ph));
        J.spine.rotation.set(0.05, -0.12 * Math.sin(ph), -0.03 * Math.cos(ph));
        J.head.rotation.y = 0.05 * Math.sin(ph);
    };
    const standPose = () => {
        const ws = Math.sin(t * 0.42 + s * 1.7);
        J.hips.position.x = 0.018 * ws; J.hips.rotation.z = -0.025 * ws;
        this.rot('hpL', 0, 0, 0.03 + 0.02 * ws); this.rot('hpR', 0, 0, -0.03 + 0.02 * ws);
        this.rot('knL', Math.max(0, 0.08 * ws), 0, 0); this.rot('knR', Math.max(0, -0.08 * ws), 0, 0);
        J.spine.rotation.set(0.01 * breath, 0, 0.02 * ws);
        J.neck.rotation.set(0.02 * Math.sin(t * 0.7 + s), 0.06 * Math.sin(t * 0.33 + s), 0);
        for (const [side, sx] of [['L', 1], ['R', -1]]) { this.rot('sh' + side, 0.02 * breath, 0, sx * (0.09 + 0.01 * breath)); this.rot('el' + side, -0.7 - 0.03 * breath, 0, 0); this.rot('wr' + side, 0, sx * 0.1, 0); }
    };
    if (mode === 'walk') {
      const k = Math.min(1, Math.max(0, a.gait ?? 1));
      if (k >= 1) walkPose(); else if (k <= 0) standPose();
      else { standPose(); const snap = this.joints.map((j) => [j.quaternion.clone(), j.position.clone()]); this.reset(); walkPose();
        this.joints.forEach((j, i) => { const q = j.quaternion.clone(), v = j.position.clone(); j.quaternion.slerpQuaternions(snap[i][0], q, k); j.position.lerpVectors(snap[i][1], v, k); }); }
    } else if (mode === 'type' || mode === 'sit') {
      const seat = (a.seat ?? 0.48) / r.scale.y;
      J.hips.position.y = seat + P.pelvis * 0.55;
      J.hips.position.z = -0.02;
      for (const [side, sx] of [['L', 1], ['R', -1]]) {
        this.rot('hp' + side, -1.5, 0, sx * 0.06);
        const dangle = seat - (P.shin + P.foot);
        this.rot('kn' + side, dangle > 0.05 ? 1.15 : 1.5, 0, 0);
        this.rot('an' + side, 0.0, 0, 0);
      }
      J.spine.rotation.set((mode === 'type' ? 0.1 : -0.05) + 0.012 * breath, 0, 0);
      J.neck.rotation.x = mode === 'type' ? 0.08 : 0;
    } else standPose();   // idle / stand / wave / talk
    r.updateMatrixWorld(true);
    // ---- arms by IK (all targets in the character's own frame: +X = its LEFT)
    const S = this.sideV(), F = this.fwdV(), U = V(0, 1, 0);
    const shW = (side) => this.J['sh' + side].getWorldPosition(V());
    const elbowPole = (side) => shW(side).add(S.clone().multiplyScalar((side === 'L' ? 1 : -1) * 0.5)).add(U.clone().multiplyScalar(-0.7)).add(F.clone().multiplyScalar(-0.25));
    const handAt = (side, p, fDir, palm) => { this.armIK(side, p, elbowPole(side)); this.orientHand(side, fDir, palm); };
    const rootQ = this.root.quaternion;
    const toRoot = (v) => v.clone().applyQuaternion(rootQ.clone().invert());
    if (mode === 'type' && a.keys) {
      const half = 0.14 * r.scale.x;
      for (const [side, sx, ph] of [['L', 1, 0], ['R', -1, 2.3]]) {
        const tap = Math.max(0, Math.sin(t * 14 + ph + s)) * 0.011 + Math.max(0, Math.sin(t * 9.3 + ph * 1.7 + s)) * 0.006;
        const p = a.keys.clone().add(S.clone().multiplyScalar(sx * half)).add(U.clone().multiplyScalar(0.035 + tap)).add(F.clone().multiplyScalar(-0.02));
        handAt(side, p, V(sx * -0.12, -0.18, 1), V(0, -1, 0.05));
      }
    }
    if (mode === 'wave') {
      const sh = shW('R'), w = Math.sin(t * 7.5) * 0.09;
      const p = sh.clone().add(S.clone().multiplyScalar(-0.2 + w)).add(U.clone().multiplyScalar(0.36 * r.scale.y)).add(F.clone().multiplyScalar(0.12));
      this.armIK('R', p, sh.clone().add(S.clone().multiplyScalar(-0.6)).add(U.clone().multiplyScalar(-0.4)).add(F.clone().multiplyScalar(-0.2)));
      this.orientHand('R', V(-w * 2, 1, 0.1), V(0, 0, 1));
    }
    if (mode === 'talk') {
      const c = this.J.spine.getWorldPosition(V()).add(U.clone().multiplyScalar(P.torso * 0.55 * r.scale.y)).add(F.clone().multiplyScalar(0.3 * r.scale.z));
      for (const [side, sx, ph] of [['L', 1, 0], ['R', -1, 1.9]]) {
        const g1 = Math.sin(t * 2.1 + ph + s), g2 = Math.sin(t * 3.3 + ph * 2 + s);
        const p = c.clone().add(S.clone().multiplyScalar(sx * (0.17 + 0.05 * g1))).add(U.clone().multiplyScalar(0.04 * g2 + (side === 'R' ? 0.06 : -0.02)));
        handAt(side, p, V(sx * 0.3, 0.35, 1), V(-sx * 0.4, 0.6, 0.2));
      }
    }
    const T = P.torso * r.scale.y, waist = this.J.spine.getWorldPosition(V());
    const at = (side, up, fwd) => waist.clone().add(S.clone().multiplyScalar(side)).add(U.clone().multiplyScalar(up)).add(F.clone().multiplyScalar(fwd));
    if (a.carry === 'mug') handAt('R', at(-0.15 * r.scale.x, T * 0.3, 0.27 * r.scale.z), V(0, 0.1, 1), V(1, 0, 0));
    if (a.carry === 'tray') handAt('L', at(0.17 * r.scale.x, T * 0.78, 0.24 * r.scale.z), V(0, 0.05, 1), V(0, 1, 0));
    if (a.carry === 'laptop') for (const [side, sx] of [['L', 1], ['R', -1]]) handAt(side, at(sx * 0.14 * r.scale.x, T * 0.12, 0.3 * r.scale.z), V(-sx * 0.2, 0, 1), V(0, 1, 0));
    if (a.carry === 'plates') for (const [side, sx] of [['L', 1], ['R', -1]]) handAt(side, at(sx * 0.17 * r.scale.x, T * 0.32, 0.3 * r.scale.z), V(-sx * 0.15, 0, 1), V(0, 1, 0));
    for (const q of (a.reach || [])) { const tg = typeof q.target === 'function' ? q.target(this) : q.target; this.armIK(q.side, tg, q.pole || elbowPole(q.side), q.w ?? 1); if (q.f) this.orientHand(q.side, q.f, q.p || V(0, 0, 1)); }
    if (a.look) this.look(a.look, a.lookW ?? 0.85);
    this.blink(t);
    this.root.updateMatrixWorld(true);
    // carried props follow the hands
    if (this.props.mug) { const h = this.hands.R; h.updateWorldMatrix(true, false); const p = h.localToWorld(V(0.05, -this.P.hand * 0.55, 0.0)); this._place(this.props.mug, p.add(V(0, -0.05, 0))); this.props.mug.rotation.y = r.rotation.y + Math.PI / 2; this.props.mug.visible = a.carry === 'mug'; }
    if (this.props.tray) { const p = this.hands.L.localToWorld(V(0, 0, 0)); this._place(this.props.tray, p.add(V(0, 0.03, 0))); this.props.tray.rotation.y = r.rotation.y; this.props.tray.visible = a.carry === 'tray'; }
    for (const [nm, side] of [['plateL', 'L'], ['plateR', 'R']]) if (this.props[nm]) { const h = this.hands[side]; h.updateWorldMatrix(true, false); const p = h.localToWorld(V(0, -this.P.hand * 0.45, 0));
      this._place(this.props[nm], p.add(V(0, 0.035, 0))); this.props[nm].rotation.y = r.rotation.y; this.props[nm].visible = a.carry === 'plates'; }
    if (this.props.laptop) { const w0 = this.J.spine.getWorldPosition(V()); const p = w0.add(U.clone().multiplyScalar(P.torso * 0.12 * r.scale.y + 0.01)).add(F.clone().multiplyScalar(0.3 * r.scale.z)); this._place(this.props.laptop, p); this.props.laptop.rotation.set(-0.1, r.rotation.y, 0, 'YXZ'); this.props.laptop.visible = a.carry === 'laptop'; }
  }
  attach(name, obj) { this.props[name] = obj; return obj; }
  _place(obj, pW) { if (obj.parent) { obj.parent.updateWorldMatrix(true, false); obj.parent.worldToLocal(pW); } obj.position.copy(pW); }
  /* the mouth (world) of the current pose: in front of the head centre, a little below it */
  mouth() { const c = this.J.headC.getWorldPosition(V()); const f = V(0, 0, 1).applyQuaternion(this.J.headC.getWorldQuaternion(new THREE.Quaternion()));
    return c.add(f.multiplyScalar(this.headR.rz * this.root.scale.z * 1.25)).add(V(0, -this.headR.ry * 0.38 * this.root.scale.y, 0)); }
  /* put an object (a fork, a glass) in a hand: it rides on the wrist, along the fingers */
  hold(side, obj, offset = [0, -0.06, 0.02]) { this.hands[side].add(obj); obj.position.set(...offset); return obj; }
  /* per arm: reach = shoulder-to-wrist / chain length, elbow = the angle at the elbow in degrees (180 = straight) */
  armMetrics() {
    this.root.updateMatrixWorld(true);
    return ['L', 'R'].map((side) => { const S0 = this.J['sh' + side].getWorldPosition(V()), E = this.J['el' + side].getWorldPosition(V()), W = this.J['wr' + side].getWorldPosition(V());
      const a = S0.clone().sub(E), b = W.clone().sub(E); return { side, chain: a.length() + b.length(), reach: S0.distanceTo(W) / (a.length() + b.length()), elbow: THREE.MathUtils.radToDeg(a.angleTo(b)), at: W.toArray().map((v) => +v.toFixed(3)) }; });
  }
  get radius() { const P = this.P; return (Math.max(P.shoulder + P.rUpper[0], P.head / 2 * P.headW, P.hip * 1.6 + P.rThigh[0]) + 0.03) * this.root.scale.x; }
}

/* ---------------------------------------------------------------- world-space two-bone IK (b3 a child of b2, b2 of b1) */
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
function rotateWorld(bone, qWorld) {
  bone.parent.getWorldQuaternion(_q1); bone.getWorldQuaternion(_q2);
  _q3.copy(qWorld).multiply(_q2); bone.quaternion.copy(_q1.invert().multiply(_q3)); bone.updateMatrixWorld(true);
}
function aim(bone, from, to) {
  const o = bone.getWorldPosition(V()); const a = from.clone().sub(o), b = to.clone().sub(o);
  if (a.lengthSq() < 1e-12 || b.lengthSq() < 1e-12) return;
  rotateWorld(bone, new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize()));
}
export function twoBoneIK(b1, b2, b3, target, pole, w = 1) {
  const A = b1.getWorldPosition(V()), B = b2.getWorldPosition(V()), C = b3.getWorldPosition(V());
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  const T = C.clone().lerp(target, w);
  const dir = T.clone().sub(A); let d = dir.length(); dir.normalize();
  d = clamp(d, Math.max(Math.abs(l1 - l2), (l1 + l2) * 0.42) + 1e-4, (l1 + l2) * 0.9);     // never stretched: <= 0.9 of the chain; never folded flat
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const pv = pole.clone().sub(A); pv.sub(dir.clone().multiplyScalar(pv.dot(dir))); if (pv.lengthSq() < 1e-10) pv.set(0, -1, 0); pv.normalize();
  const E = A.clone().add(dir.clone().multiplyScalar(a)).add(pv.multiplyScalar(h));
  aim(b1, B, E);
  aim(b2, b3.getWorldPosition(V()), A.clone().add(dir.clone().multiplyScalar(d)));
}

/* ================================================================ the casts (diverse skin tones, hair, genders) */
export const CAST = [
  { sex: 'f', skin: SKIN[4], hair: HAIR.black, hairStyle: 'puffs', top: CLOTH.mustard, bottom: CLOTH.charcoal, shoes: '#2a2321' },   // tops always contrast with the skin (a terracotta top on deep skin reads as bare)
  { sex: 'm', skin: SKIN[1], hair: HAIR.brown, hairStyle: 'short', top: CLOTH.navy, bottom: CLOTH.khaki, shoes: '#3a2a20' },
  { sex: 'f', skin: SKIN[0], hair: HAIR.auburn, hairStyle: 'bob', top: CLOTH.sage, bottom: CLOTH.denim, shoes: '#ebe8e1' },
  { sex: 'm', skin: SKIN[5], hair: HAIR.black, hairStyle: 'buzz', top: CLOTH.cream, bottom: CLOTH.slate, sleeves: 'short', shoes: '#25262a' },
  { sex: 'f', skin: SKIN[2], hair: HAIR.dark, hairStyle: 'bun', top: CLOTH.plum, bottom: CLOTH.charcoal, skirt: true, shoes: '#25262a' },
  { sex: 'm', skin: SKIN[3], hair: HAIR.dark, hairStyle: 'curly', top: CLOTH.mustard, bottom: CLOTH.navy, shoes: '#ebe8e1' },
  { sex: 'f', skin: SKIN[1], hair: HAIR.blonde, hairStyle: 'long', top: CLOTH.slate, bottom: CLOTH.camel, shoes: '#3a2a20' },
  { sex: 'm', skin: SKIN[0], hair: HAIR.grey, hairStyle: 'short', top: CLOTH.burgundy, bottom: CLOTH.charcoal, shoes: '#25262a' },
  { sex: 'm', skin: SKIN[2], hair: HAIR.black, hairStyle: 'quiff', top: CLOTH.teal, bottom: CLOTH.khaki, sleeves: 'short', shoes: '#ebe8e1' },
  { sex: 'f', skin: SKIN[5], hair: HAIR.black, hairStyle: 'curly', top: CLOTH.mustard, bottom: CLOTH.denim, shoes: '#25262a' },
  { sex: 'f', skin: SKIN[3], hair: HAIR.auburn, hairStyle: 'long', top: CLOTH.cream, bottom: CLOTH.olive, shoes: '#3a2a20' },
  { sex: 'm', skin: SKIN[4], hair: HAIR.dark, hairStyle: 'short', top: CLOTH.olive, bottom: CLOTH.slate, shoes: '#25262a' },
];
export async function ready() { }          // procedural: nothing to load (kept for call-site symmetry)
export const HOUSE_STYLE = 'clay';
/* character(spec) or character(style, spec): style 'clay' (default) | 'mannequin' | 'chibi' */
export function character(style, spec) {
  if (typeof style === 'object' || style == null) { spec = style || {}; style = HOUSE_STYLE; }
  return new Figure(style, Object.assign({ scale: 1.0 }, spec || {}));
}
