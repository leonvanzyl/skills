/* k3d/pictureframe.js - a framed picture: a mitred, bevelled wood moulding (the grain runs along every side), a bevel-cut mat, the print and glass
   with the room's reflections (K3D kit). Metres, front +Z.
     import { pictureFrame } from './k3d/pictureframe.js';
     const pf = pictureFrame(M, { w: 0.40, h: 0.50, url: 'assets/x_dog.png', place: 'hang' });  S.scene.add(pf);  S.ready(pf.ready);
     pf.position.set(0, 1.6, -1.5);                 // 'hang': the point on the wall behind its centre
     S.onLate((t) => pf.reveal((t - t0) / 0.9));
   o { w, h        the OUTER size (default 0.40 x 0.50)
       wood        a material (default M.oak; M.walnut, M.gloss(0x141518) ...),  mould 0.026 (its width), depth 0.024
       mat         0.055 (the mat's width all round, 0 = none), matColor 0xf0ece3
       url | texture, focus [0.5, 0.5]   the picture is cover-cropped to the window; focus = the point that stays in view
       place       'hang' origin = the wall point behind its centre (back at z = 0) | 'stand' origin = the surface, on its easel leg, leaning back
                   | 'lean' origin = the surface under its lower front edge, leaning back by o.angle against a wall }
     .setPicture(url | texture) -> Promise,  .ready (pass to S.ready),  .window = { w, h } of the visible picture (make the image that shape)
     .reveal(k)  0..1: blank paper -> a light sweeps across and leaves the picture behind it (<= 0 blank, >= 1 done, the default)
     .swing(a)   a small tilt on its nail (rad; 'hang' only: e.g. a damped 0.03 * exp(-3u) * sin(9u) when it is hung)
     .picturePoint(u, v) -> world V3 of a point on the picture (0..1 from the top left) for pins
     o.cord 0.07 ('hang' only)   a visible picture cord running up to a hook that far above the frame; .swing then turns about the hook, and
                   .hookPoint() -> world V3 of the wall point for wallHook() (call it while the frame hangs where it belongs)
   wallHook(M, { size 1, metal M.gold })   a brass picture hook. Origin = the wall point behind the spot where the cord rests (front +Z, 0.045 high)
   clothCover(M, pf, { color 0x2a3f5f, dir, seed })   a velvet cloth draped over the frame pf (it follows the frame; made to its size) and pulled off:
     .pull(k, t = 0)   0 = draped, still .. 1 = gone (hidden). Give ~0.9 s, k linear: the easing is inside. t (optional) lets the hem breathe
     dir [x, y, z] = how far it travels, in frame heights. Default: 'hang' pulls it down and off to the right [0.55, -2.3, 0.5]; 'stand' and 'lean' pull it
     UP and away [0.8, 2.2, 0.45] so it never meets the surface. It leaves forward first, so it never cuts through the moulding */
import * as THREE from 'three';
import { rbox, add, cyl } from './props.js';
import { clamp, lerp, smooth } from './util.js';
import { glareMaterial } from './screen.js';
import { photoMaterial, loadPicture } from './instantcam.js';
import { canvasTex, valueNoise, fbm } from './materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
let PAPER = null;

export function pictureFrame(M, o = {}) {
  const W = o.w ?? 0.40, H = o.h ?? 0.50, mw = o.mould ?? 0.026, dp = o.depth ?? 0.024, mt = o.mat ?? 0.055, place = o.place || 'hang';
  const root = new THREE.Group(), nail = new THREE.Group(), g = new THREE.Group(); root.name = 'pictureFrame'; root.add(nail); nail.add(g);          // g: centre of the frame, back at z = 0
  const iw = W / 2 - mw, ih = H / 2 - mw;                                                                                                  // the moulding's inner half sizes
  // the moulding's profile: a = across (0 inner edge .. mw outer edge), z = height off the wall. Rounded shoulders, a cove towards the picture
  const P = [], arc = (cx, cz, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; P.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } };
  const r1 = 0.0035, r2 = 0.0018; P.push([0, dp * 0.42], [0, dp * 0.60 - r2]); arc(r2, dp * 0.60 - r2, r2, Math.PI, Math.PI * 0.62, 4);
  { const x0 = P[P.length - 1][0], z0 = P[P.length - 1][1], x1 = mw * 0.52, z1 = dp - 0.0012; for (let i = 1; i <= 10; i++) { const u = i / 10; P.push([x0 + (x1 - x0) * u, z0 + (z1 - z0) * (1 - Math.pow(1 - u, 1.9))]); } }
  P.push([mw - r1 - 0.004, dp]); arc(mw - r1, dp - r1, r1, Math.PI / 2, 0, 6); P.push([mw, r2]); arc(mw - r2, r2, r2, 0, -Math.PI / 2, 3); P.push([0.003, 0]);
  const len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const wood = o.wood || M.oak;
  for (let s = 0; s < 4; s++) {
    const hv = s % 2 === 0, L = hv ? iw : ih, D = hv ? ih : iw, pos = [], uv = [], idx = [], off = s * 0.23 + 0.1, N = 8;
    for (let e = 0; e <= N; e++) P.forEach(([a, z], j) => { const x = (e / N * 2 - 1) * (L + a); pos.push(x, D + a, z); uv.push(x / 0.62 + off, len[j] / 0.62 + off * 1.7); });
    const n = P.length; for (let e = 0; e < N; e++) for (let j = 0; j < n - 1; j++) { const a = e * n + j, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx); q.computeVertexNormals();
    add(g, q, wood, 0, 0, 0, 0, 0, -s * Math.PI / 2).name = 'moulding';
  }
  // the backing, the mat with its bevel-cut window, the print, the glass
  const zp = dp * 0.36; add(g, rbox(W - 0.012, H - 0.012, 0.004, 0.001, 1), new THREE.MeshPhysicalMaterial({ color: 0x8a6a4a, roughness: 0.92 }), 0, 0, 0.0035);
  const pw = 2 * (iw - mt), ph = 2 * (ih - mt), bev = mt > 0 ? 0.0022 : 0;
  if (mt > 0) {
    PAPER = PAPER || canvasTex(512, 512, (c, w, h) => { const n = valueNoise(12), im = c.createImageData(w, h); for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 244 + 14 * (fbm(n, x * 0.3, y * 0.3, 3) - 0.45); im.data[k++] = v; im.data[k++] = v; im.data[k++] = v; im.data[k++] = 255; } c.putImageData(im, 0, 0); });
    const s = new THREE.Shape(); s.moveTo(-iw - 0.002, -ih - 0.002); s.lineTo(iw + 0.002, -ih - 0.002); s.lineTo(iw + 0.002, ih + 0.002); s.lineTo(-iw - 0.002, ih + 0.002); s.closePath();
    const hx = pw / 2 + bev, hy = ph / 2 + bev, hl = new THREE.Path(); hl.moveTo(-hx, -hy); hl.lineTo(-hx, hy); hl.lineTo(hx, hy); hl.lineTo(hx, -hy); hl.closePath(); s.holes.push(hl);
    const mg = new THREE.ShapeGeometry(s), mu = mg.attributes.uv; for (let i = 0; i < mu.count; i++) mu.setXY(i, mu.getX(i) / 0.25, mu.getY(i) / 0.25);
    add(g, mg, new THREE.MeshPhysicalMaterial({ color: o.matColor ?? 0xf0ece3, map: PAPER, roughness: 0.93 }), 0, 0, zp + bev).castShadow = false;
    const core = new THREE.MeshPhysicalMaterial({ color: 0xfbfaf6, roughness: 0.8, side: THREE.DoubleSide }), bp = [], bi = [];
    const c0 = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]], c1 = [[-pw / 2, -ph / 2], [pw / 2, -ph / 2], [pw / 2, ph / 2], [-pw / 2, ph / 2]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, k = bp.length / 3; bp.push(...c0[i], zp + bev, ...c0[j], zp + bev, ...c1[j], zp, ...c1[i], zp); bi.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi); bg.computeVertexNormals(); add(g, bg, core).castShadow = false;
  }
  const mat = photoMaterial({ blank: o.blank ?? 0xd9d6cd, roughness: 0.6, clearcoat: 0.12, env: 0.4, self: o.self ?? 0.2 });
  const pic = add(g, new THREE.PlaneGeometry(pw, ph), mat, 0, 0, zp + 0.0002); pic.castShadow = false; pic.name = 'picture';
  const gl = add(g, new THREE.PlaneGeometry(iw * 2 + 0.002, ih * 2 + 0.002), glareMaterial({ roughness: 0.05, env: o.glare ?? 0.75 }), 0, 0, dp * 0.46); gl.castShadow = gl.receiveShadow = false; gl.userData.noAO = true; gl.name = 'glass';
  // how it stands
  if (place === 'hang') {
    const cord = o.cord || 0, py = cord ? H / 2 + cord : H / 2 - 0.02; nail.position.y = py; g.position.y = -py;
    if (cord) { const cm = new THREE.MeshPhysicalMaterial({ color: 0x9a7f58, roughness: 0.75, sheen: 0.4, sheenColor: new THREE.Color(0xe8d3ac) }), c = V(0, py, 0.0145); for (const s of [-1, 1]) { const a = V(s * W * 0.32, H / 2 - 0.035, 0.0005), d = c.clone().sub(a), m = add(g, cyl(0.0013, 0.0013, 1, 8), cm); m.position.copy(a).addScaledVector(d, 0.5); m.scale.y = d.length(); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); } }
    root.hookPoint = () => { root.updateWorldMatrix(true, false); return root.localToWorld(V(0, py, 0)); };
  }
  else {
    const a = o.angle ?? (place === 'stand' ? 0.20 : 0.16); g.rotation.x = -a; g.position.set(0, H / 2 * Math.cos(a), 0); g.position.z = -H / 2 * Math.sin(a) - (place === 'stand' ? 0 : dp * Math.cos(a));
    if (place === 'stand') {                                             // an easel leg hinged on the back: its foot reaches the surface
      const y0 = H * 0.22, hinge = V(0, H / 2 * Math.cos(a) + y0 * Math.cos(a), -H / 2 * Math.sin(a) - y0 * Math.sin(a)), spread = 0.42, L = hinge.y / Math.cos(spread), leg = new THREE.Group(); leg.position.copy(hinge); leg.rotation.x = spread; root.add(leg);
      add(leg, rbox(W * 0.26, L - 0.002, 0.004, 0.0016, 2), new THREE.MeshPhysicalMaterial({ color: 0x4a3626, roughness: 0.8 }), 0, -L / 2 + 0.002, -0.003); add(leg, cyl(0.004, 0.004, W * 0.3, 16), M.steel, 0, 0, 0, 0, 0, Math.PI / 2);
    }
  }
  root.window = { w: pw, h: ph }; root.material = mat; root.parts = { frame: g, picture: pic, glass: gl };
  root.setPicture = (s) => loadPicture(s).then((t) => { mat.setPicture(t, pw / ph, o.focus); return root; });
  root.ready = root.setPicture(o.texture || o.url || null);
  root.reveal = (k) => { mat.userData.u.uWipe.value = clamp(k, 0, 1); };
  root.swing = (a) => { nail.rotation.z = a; };
  root.picturePoint = (u, v) => g.localToWorld(V((u - 0.5) * pw, (0.5 - v) * ph, zp));
  root.userData.size = { w: W, h: H, d: dp }; root.userData.place = place;
  return root;
}

/* ---------- the hook ---------- */
export function wallHook(M, o = {}) {
  const g = new THREE.Group(), q = new THREE.Group(), mt = o.metal || M.gold; g.name = 'wallHook'; g.add(q); q.scale.setScalar(o.size ?? 1);
  const rose = new THREE.LatheGeometry([[0, 0.0052], [0.006, 0.0050], [0.0085, 0.0040], [0.0105, 0.0036], [0.0128, 0.0026], [0.0138, 0.0010], [0.0138, 0]].reverse().map(([r, y]) => new THREE.Vector2(r, y)), 56); rose.rotateX(Math.PI / 2); add(q, rose, mt, 0, 0.0215, 0);
  add(q, new THREE.SphereGeometry(0.0034, 24, 14), M.steel, 0, 0.0265, 0.0040).scale.z = 0.55; add(q, rbox(0.0052, 0.0007, 0.0006, 0.0002, 1), M.rubber, 0, 0.0265, 0.0058, 0, 0, 0.5);
  const pts = [V(0, 0.0215, 0.003), V(0, 0.0125, 0.0060), V(0, 0.0015, 0.0082), V(0, -0.0050, 0.0142), V(0, -0.0012, 0.0212), V(0, 0.0085, 0.0240)]; add(q, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.0026, 14, false), mt); add(q, new THREE.SphereGeometry(0.0041, 24, 16), mt, 0, 0.0092, 0.0242);
  return g;
}

/* ---------- the cloth ---------- */
export function clothCover(M, pf, o = {}) {
  const { w: W, h: H, d: dp } = pf.userData.size, hang = pf.userData.place === 'hang', NX = 48, nt = 4, nr = 4, nf = 46, NY = nt + nr + nf, ph = (o.seed ?? 1) * 1.7;
  const hem = hang ? 0.035 : -0.004, ov = 0.022, z0 = dp + 0.0035, rc = 0.006, n = (NX + 1) * (NY + 1), rest = new Float32Array(n * 3), S0 = new Float32Array(n);
  const D = V(...(o.dir || (hang ? [0.55, -2.3, 0.5] : [0.8, 2.2, 0.45]))).multiplyScalar(H), down = D.y < 0, G = V(W * 0.38, down ? -H / 2 - hem : H / 2, z0), dU = V(D.x, D.y, 0).normalize();
  let far = 0;
  for (let j = 0, k = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, k++) {
    const u = i / NX * 2 - 1, x = u * (W / 2 + ov); let y, z, v = 0;
    if (j <= nt) { y = H / 2 + 0.0035; z = lerp(0.002, z0 - rc, j / nt); } else if (j <= nt + nr) { const a = (j - nt) / nr * Math.PI / 2; y = H / 2 + 0.0035 - rc + rc * Math.cos(a); z = z0 - rc + rc * Math.sin(a); } else { v = (j - nt - nr) / nf; y = lerp(H / 2 + 0.0035 - rc, -H / 2 - hem, v) + 0.004 * v * Math.sin(u * 7 + ph); z = z0; }
    // folds: none at the top edge, deepening towards the hem; always outwards, never into the frame
    const A = 0.0026 * smooth(0, 0.06, v) + 0.0165 * Math.pow(v, 0.85), f = u * 10.5 + 0.9 * Math.sin(u * 3.1 + ph) + v * 0.7 * Math.sin(u * 2 + ph * 2); z += A * Math.pow(0.5 + 0.5 * Math.sin(f + ph), 1.35) + 0.35 * A * (0.5 + 0.5 * Math.sin(f * 2.3 + 1.1));
    const e = clamp((Math.abs(x) - (W / 2 + 0.004)) / (ov - 0.004), 0, 1); z = Math.max(0.002, z - e * e * dp * 0.62); if (e > 0 && j <= nt + nr) y -= 0.004 * e;                          // the sides fall back round the frame
    rest[k * 3] = x; rest[k * 3 + 1] = y; rest[k * 3 + 2] = z; S0[k] = Math.hypot(x - G.x, y - G.y); far = Math.max(far, S0[k]);
  }
  const idx = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(rest.slice(), 3); geo.setAttribute('position', at); geo.setIndex(idx); geo.computeVertexNormals();
  const col = new THREE.Color(o.color ?? 0x2a3f5f), mat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.88, sheen: 1, sheenRoughness: 0.38, sheenColor: col.clone().lerp(new THREE.Color(0xffffff), 0.45), side: THREE.DoubleSide }), m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'cloth'; pf.parts.frame.add(m);
  let last = null; const L = 0.30;                                        // L: how far the last corner trails the hand
  m.pull = (k, t = 0) => {
    k = clamp(k, 0, 1); m.visible = k < 0.999; if (!m.visible) return m; const key = k.toFixed(5) + '|' + (t * 240 | 0); if (key === last) return m; last = key;
    const P = at.array; for (let i = 0; i < n; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2], s = S0[i] / far, q = clamp(k * (1 + L) - L * s, 0, 1), go = q * q * (1.6 - 0.6 * q), out = 1 - Math.pow(1 - clamp(q * 3.2, 0, 1), 2), v = clamp(0.5 - y / H, 0, 1.1);
      const rx = x - G.x, ry = y - G.y, al = rx * dU.x + ry * dU.y, gx = rx - al * dU.x, gy = ry - al * dU.y, c = lerp(1, 0.42, smooth(0.05, 0.8, q));                                    // it gathers towards the hand
      const wave = Math.sin(Math.PI * Math.min(1, q * 1.15)) * (0.5 + 0.5 * Math.sin(s * 13 - k * 11 + ph)) * 0.16 * H, br = 0.0016 * v * (0.5 + 0.5 * Math.sin(t * 1.6 + x * 9));
      P[i * 3] = G.x + al * dU.x + gx * c + D.x * go; P[i * 3 + 1] = G.y + al * dU.y + gy * c + D.y * go; P[i * 3 + 2] = z + br + (0.10 * H + 0.012) * out + D.z * go + wave;
    }
    at.needsUpdate = true; geo.computeVertexNormals(); const a = 1 - smooth(0.82, 0.99, k); mat.transparent = a < 1; mat.opacity = a; return m;
  };
  m.pull(0); return m;
}
