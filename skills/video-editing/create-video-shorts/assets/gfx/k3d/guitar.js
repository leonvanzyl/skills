/* k3d/guitar.js - two unbranded guitars for a studio wall (K3D kit): bound bodies, frets, inlays, strings, bridge, pickups, tuners. Metres, front +Z.
     import { guitar } from './k3d/guitar.js';   const g = guitar(M, { kind: 'acoustic' | 'electric' });  g.position.set(-0.7, 2.2, wallZ);
   Origin = the point ON THE WALL behind the nut: it hangs down from there on its padded hanger (o.hanger false = none). Acoustic: 0.40 wide, body bottom
   0.85 below the nut, 0.18 of headstock above. Electric: 0.33 wide, 0.75 below. g.userData.update(t) = strings and body still, only a hair of sway (o.sway 0.004). */
import * as THREE from 'three';
import { rbox, cyl, add } from './props.js';
import { canvasTex, valueNoise, fbm } from './materials.js';

const spline = (P, n = 160) => new THREE.CatmullRomCurve3(P.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal').getSpacedPoints(n).slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y));
const mirror = (P) => [...P, ...P.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
const ACO = mirror([[0, 0], [0.10, 0.008], [0.168, 0.052], [0.197, 0.13], [0.186, 0.212], [0.148, 0.278], [0.134, 0.316], [0.142, 0.362], [0.148, 0.412], [0.126, 0.463], [0.07, 0.486], [0, 0.49]]);
const ELE = [[0, 0], [0.09, 0.006], [0.145, 0.05], [0.158, 0.11], [0.140, 0.175], [0.113, 0.225], [0.111, 0.262], [0.128, 0.305], [0.127, 0.338], [0.104, 0.349], [0.074, 0.332], [0.042, 0.316], [0, 0.325], [-0.042, 0.345], [-0.075, 0.372], [-0.104, 0.403], [-0.130, 0.411], [-0.147, 0.385], [-0.142, 0.33], [-0.122, 0.275], [-0.120, 0.235], [-0.150, 0.17], [-0.166, 0.11], [-0.150, 0.045], [-0.09, 0.006]];
const TX = {};
function woodFace(key, base, dark, edge, out) {                          // a wood face with a soft burst towards the outline (uv = x / 0.42 + 0.5, y / 0.52 + 0.03)
  return TX[key] || (TX[key] = canvasTex(840, 1040, (g, w, h) => {
    const n = valueNoise(key.length * 7 + 3), im = g.createImageData(w, h); for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) { const m = Math.abs(x - w / 2), v = 0.5 + 0.5 * Math.sin((m * 0.05 + fbm(n, m * 0.01, y * 0.003, 3) * 3.2) * 6.28 * 0.55), q = v * 0.5 + fbm(n, m * 0.35, y * 0.012, 2) * 0.35; for (let i = 0; i < 3; i++) im.data[k++] = base[i] + (dark[i] - base[i]) * Math.min(1, q); im.data[k++] = 255; }
    g.putImageData(im, 0, 0);
    if (edge) { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'), path = (z) => { z.beginPath(); out.forEach((p, i) => { const x = (p.x / 0.42 + 0.5) * w, y = (1 - (p.y / 0.52 + 0.03)) * h; i ? z.lineTo(x, y) : z.moveTo(x, y); }); z.closePath(); };
      q.fillStyle = edge; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'destination-out'; q.filter = 'blur(46px)'; q.translate(w / 2, h * 0.62); q.scale(0.74, 0.78); q.translate(-w / 2, -h * 0.62); path(q); q.fill(); g.drawImage(c, 0, 0); }
  }));
}
function plate(P, d, bev, mat, uvs = true) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(P), { depth: d - 2 * bev, bevelEnabled: true, bevelSize: bev, bevelOffset: -bev, bevelThickness: bev, bevelSegments: 5, curveSegments: 4 }); g.translate(0, 0, bev);
  if (uvs) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 0.42 + 0.5, p.getY(i) / 0.52 + 0.03); }
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}
const disc = (r, n = 64) => new THREE.CircleGeometry(r, n);

export function guitar(M, o = {}) {
  const ac = (o.kind || 'acoustic') === 'acoustic', root = new THREE.Group(), sway = new THREE.Group(), g = new THREE.Group(); root.name = 'guitar'; root.add(sway); sway.add(g);
  const OUT = spline(ac ? ACO : ELE), T = ac ? 0.098 : 0.045, NUT = ac ? 0.852 : 0.755, SC = 0.648, brY = NUT - SC, joinY = ac ? 0.485 : 0.325, bottomFb = ac ? 0.395 : 0.292;
  const lac = (o2) => new THREE.MeshPhysicalMaterial(Object.assign({ roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }, o2)), dark = lac({ color: 0x2a1710, roughness: 0.5, clearcoat: 0.35 }), mahog = lac({ color: 0x6a3520 });
  let zt;                                                                 // the top's surface
  if (ac) {
    g.add(plate(OUT, T, 0.004, mahog, false)); const top = OUT.map((p) => p.clone().multiplyScalar(1)).map((p) => new THREE.Vector2(p.x * 0.972, 0.245 + (p.y - 0.245) * 0.977));
    const f = plate(top, 0.003, 0.001, lac({ map: woodFace('spruce', [226, 178, 112], [184, 126, 66], 'rgba(92,44,16,.85)', OUT) })); f.position.z = T - 0.0012; g.add(f); zt = T + 0.0018;
    const bd = new THREE.CatmullRomCurve3(OUT.map((p) => new THREE.Vector3(p.x * 0.986, 0.245 + (p.y - 0.245) * 0.988, T - 0.0008)), true); add(g, new THREE.TubeGeometry(bd, 260, 0.0019, 6, true), lac({ color: 0xece2cc }));
    const hy = 0.345; add(g, disc(0.0605), lac({ color: 0x2c1a10 }), 0, hy, zt + 0.0002).castShadow = false; add(g, new THREE.RingGeometry(0.0545, 0.0568, 72), lac({ color: 0xe9dcc0 }), 0, hy, zt + 0.0004).castShadow = false; add(g, disc(0.0505), new THREE.MeshStandardMaterial({ color: 0x070504, roughness: 1 }), 0, hy, zt + 0.0006).castShadow = false; add(g, new THREE.TorusGeometry(0.0505, 0.0011, 8, 72), dark, 0, hy, zt + 0.0006);
    { const s = new THREE.Shape(); s.absarc(0, hy, 0.0635, -0.15, -1.75, true); s.bezierCurveTo(0.03, 0.20, 0.115, 0.205, 0.128, 0.255); s.bezierCurveTo(0.135, 0.30, 0.09, 0.315, 0.0628, hy - 0.0095); const q = add(g, new THREE.ExtrudeGeometry(s, { depth: 0.0008, bevelEnabled: false, curveSegments: 40 }), lac({ color: 0x24110a }), 0, 0, zt); q.castShadow = false; }
    { const s = new THREE.Shape(); s.moveTo(-0.082, -0.012); s.quadraticCurveTo(0, -0.028, 0.082, -0.012); s.quadraticCurveTo(0.09, 0, 0.082, 0.010); s.quadraticCurveTo(0, 0.016, -0.082, 0.010); s.quadraticCurveTo(-0.09, 0, -0.082, -0.012); add(g, new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 3 }), dark, 0, brY - 0.004, zt); }
    add(g, rbox(0.072, 0.0026, 0.004, 0.0008, 2), lac({ color: 0xf3ecdc }), 0, brY, zt + 0.0078, 0, 0, 0.03); for (let i = 0; i < 6; i++) add(g, new THREE.SphereGeometry(0.0028, 14, 10), lac({ color: 0xf3ecdc }), (i - 2.5) * 0.0108, brY - 0.0135 - 0.002 * (1 - Math.abs(i - 2.5) / 2.5), zt + 0.0062);
  } else {
    g.add(plate(OUT, T, 0.0085, lac({ map: woodFace(o.color || 'burst', [222, 128, 48], [168, 74, 22], 'rgba(20,8,5,.97)', OUT) }))); zt = T;
    { const s = new THREE.Shape(spline([[0.036, 0.300], [0.082, 0.318], [0.103, 0.325], [0.101, 0.292], [0.088, 0.255], [0.094, 0.205], [0.118, 0.150], [0.122, 0.100], [0.098, 0.066], [0.060, 0.080], [0.043, 0.13], [0.036, 0.2], [-0.036, 0.2], [-0.05, 0.255], [-0.078, 0.31], [-0.096, 0.355], [-0.074, 0.352], [-0.044, 0.322], [-0.033, 0.305]], 150)); add(g, new THREE.ExtrudeGeometry(s, { depth: 0.0014, bevelEnabled: true, bevelSize: 0.0006, bevelThickness: 0.0006, bevelSegments: 2, curveSegments: 4 }), lac({ color: 0xefe7d4 }), 0, 0, zt); }
    for (const [y, a] of [[0.272, 0], [0.205, 0], [0.142, 0.16]]) { const p = new THREE.Group(); p.position.set(0, y, zt + 0.0018); p.rotation.z = a; g.add(p); const s = new THREE.Shape(); s.absarc(-0.033, 0, 0.0082, Math.PI / 2, Math.PI * 1.5, false); s.absarc(0.033, 0, 0.0082, -Math.PI / 2, Math.PI / 2, false); add(p, new THREE.ExtrudeGeometry(s, { depth: 0.0045, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 3 }), lac({ color: 0xf4eedf })); for (let i = 0; i < 6; i++) add(p, cyl(0.0024, 0.0024, 0.001, 14), M.steel, (i - 2.5) * 0.0100, 0, 0.0060, Math.PI / 2).castShadow = false; }
    add(g, rbox(0.072, 0.034, 0.004, 0.0015, 2), M.chrome, 0, brY - 0.010, zt + 0.002); for (let i = 0; i < 6; i++) add(g, rbox(0.0092, 0.0145, 0.006, 0.0016, 2), M.steel, (i - 2.5) * 0.0104, brY - 0.003, zt + 0.0068);
    for (const [x, y] of [[0.074, 0.166], [0.098, 0.132], [0.104, 0.090]]) { add(g, cyl(0.0098, 0.0118, 0.010, 32), lac({ color: 0xf4eedf }), x, y, zt + 0.0068, Math.PI / 2); add(g, cyl(0.007, 0.0098, 0.003, 32), lac({ color: 0xf4eedf }), x, y, zt + 0.0132, Math.PI / 2); }
    add(g, cyl(0.004, 0.005, 0.003, 20), M.chrome, 0.077, 0.21, zt + 0.003, Math.PI / 2); add(g, cyl(0.0013, 0.0016, 0.012, 12), M.chrome, 0.077, 0.21, zt + 0.0085, Math.PI / 2 - 0.35);
  }
  // the neck: a rounded back, the fingerboard with frets and dots, the nut
  const zf = zt + (ac ? 0.0062 : 0.0098), hw = (y) => 0.0215 + (NUT - y) / (NUT - bottomFb) * 0.0068;
  { const n = 14, seg = 20, pos = [], idx = []; for (let i = 0; i <= n; i++) { const y = joinY - 0.01 + (NUT - joinY + 0.012) * i / n, w = hw(y) * 0.985, th = 0.0185 - 0.0035 * i / n + (i < 2 ? 0.012 * (2 - i) / 2 : 0); for (let k = 0; k <= seg; k++) { const a = Math.PI * k / seg; pos.push(-Math.cos(a) * w, y, zf - 0.004 - Math.pow(Math.sin(a), 0.8) * th); } } for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); const nm = (ac ? mahog : lac({ color: 0xcf9a5c })).clone(); nm.side = THREE.DoubleSide; add(g, q, nm); }
  { const s = new THREE.Shape(); s.moveTo(-hw(bottomFb), bottomFb); s.lineTo(hw(bottomFb), bottomFb); s.lineTo(0.0215, NUT); s.lineTo(-0.0215, NUT); s.closePath(); add(g, new THREE.ExtrudeGeometry(s, { depth: 0.0035, bevelEnabled: true, bevelSize: 0.0006, bevelOffset: -0.0006, bevelThickness: 0.0006, bevelSegments: 2 }), dark, 0, 0, zf - 0.0046); }
  const nf = ac ? 19 : 21; for (let i = 1; i <= nf; i++) { const y = NUT - SC * (1 - Math.pow(2, -i / 12)); if (y > bottomFb + 0.003) add(g, cyl(0.00085, 0.00085, hw(y) * 2, 8), M.steel, 0, y, zf - 0.0001, 0, 0, Math.PI / 2); }
  for (const i of [3, 5, 7, 9, 12, 15, 17]) { const y = NUT - SC * (1 - (Math.pow(2, -i / 12) + Math.pow(2, -(i - 1) / 12)) / 2); if (y < bottomFb + 0.01) continue; for (const x of i === 12 ? [-0.009, 0.009] : [0]) add(g, disc(0.0027, 24), lac({ color: 0xf0eadb }), x, y, zf + 0.0004).castShadow = false; }
  add(g, rbox(0.0435, 0.004, 0.0066, 0.001, 2), lac({ color: 0xf6f1e4 }), 0, NUT + 0.001, zf - 0.0008);
  // the headstock, leaning back, three tuners a side
  const H = new THREE.Group(); H.position.set(0, NUT + 0.002, zf - 0.006); H.rotation.x = -0.21; g.add(H);
  { const P = mirror([[0, 0.170], [0.020, 0.176], [0.034, 0.166], [0.0325, 0.12], [0.030, 0.05], [0.0225, 0.012], [0.0215, 0]]); add(H, new THREE.ExtrudeGeometry(new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.011, bevelEnabled: true, bevelSize: 0.0016, bevelThickness: 0.0016, bevelSegments: 3 }), ac ? dark : lac({ color: 0xcf9a5c }), 0, 0, -0.012); }
  const posts = []; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const y = 0.043 + i * 0.045, x = s * 0.0185; add(H, cyl(0.0052, 0.0052, 0.002, 24), M.chrome, x, y, 0.0015, Math.PI / 2); add(H, cyl(0.0029, 0.0033, 0.014, 20), M.chrome, x, y, 0.007, Math.PI / 2); add(H, cyl(0.0022, 0.0022, 0.022, 12), M.chrome, s * 0.042, y, -0.007, 0, 0, Math.PI / 2); const b = add(H, new THREE.SphereGeometry(0.0085, 20, 14), ac ? lac({ color: 0xf3ecdc }) : M.chrome, s * 0.055, y, -0.007); b.scale.set(0.7, 1, 0.45); posts.push([x, y]); }
  // six strings, each from its post over the nut to the bridge
  H.updateMatrix(); const sm = M.steel, bz = zt + (ac ? 0.0098 : 0.0108), V = (x, y, z) => new THREE.Vector3(x, y, z), rod = (a, b, r) => { const m = add(g, cyl(r, r, 1, 6), sm); const d = b.clone().sub(a); m.position.copy(a).addScaledVector(d, 0.5); m.scale.y = d.length(); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.castShadow = false; };
  for (let i = 0; i < 6; i++) { const xn = (i - 2.5) * 0.0071, xb = (i - 2.5) * 0.0106, r = 0.00075 - i * 0.00007, [px, py] = posts[i < 3 ? i : 5 - (i - 3)], top = V(px - Math.sign(px) * 0.003, py, 0.010).applyMatrix4(H.matrix); rod(V(xb, brY, bz), V(xn, NUT + 0.001, zf + 0.0030), r); rod(V(xn, NUT + 0.001, zf + 0.0030), top, r); }
  // hang it: the back 24 mm off the wall, the nut on the origin
  g.position.set(0, -NUT, 0.024 + (ac ? 0 : 0.018));
  if (o.hanger !== false) { const hz = g.position.z + zf - 0.012, w = new THREE.Group(); root.add(w); add(w, rbox(0.062, 0.095, 0.018, 0.005, 3), M.walnut, 0, 0.012, 0.009); add(w, cyl(0.0048, 0.0048, hz, 16), M.blackAlu, 0, 0.012, hz / 2, Math.PI / 2); add(w, cyl(0.0048, 0.0048, 0.052, 16), M.blackAlu, 0, 0.012, hz - 0.018, 0, 0, Math.PI / 2); for (const s of [-1, 1]) { add(w, cyl(0.0078, 0.0078, 0.040, 24), M.rubber, s * 0.0295, 0.012, hz - 0.002, Math.PI / 2 - 0.12); add(w, new THREE.SphereGeometry(0.0078, 18, 12), M.rubber, s * 0.0295, 0.0145, hz + 0.018); } }
  const sw = o.sway ?? 0.004, ph = ac ? 0 : 2; root.userData.update = (t) => { sway.rotation.z = sw * Math.sin(t * 0.8 + ph); };
  return root;
}
