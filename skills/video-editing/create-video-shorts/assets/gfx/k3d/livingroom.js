/* k3d/livingroom.js - a cosy living room (warm oak floor, off-white walls, the boxy white sofa, the
   chunky wooden table and bench), with a sun patch from the window, a rug, cushions, a pendant lamp and a plant. A cut-away that fills a 9:16 frame.
     import { livingRoom, LIVING, tennisBall } from './k3d/livingroom.js';
     const S = shortStage({ ...LIVING });   const R = livingRoom(S, M, {});   const P = R.poses(), cam = camTrack([[0, P.wide], [2, P.rug, 'k.inOut']]);
   Frame (metres): floor top y 0; the back wall's face z -1.90, the left wall's x -2.30 (the window, sun from the left); open to the front and right. Walls 3.7 high.
     The sofa stands against the back wall (centre x 0.05, 1.9 wide, seat y 0.44, back top 0.86); the table right (x 1.35), its bench in front of it.
   o { sofa, table, rug, plant, pendant, cushions: true; sun 1 (the patch's strength), tAmb 0, checks true }
   R.poses(mode = S.mode) -> { wide, sofa, wall, rug, ball, cover } (each { p, l, fov }):  wide the whole room;  sofa the sofa and the wall over it;  wall the picture spot close;
     rug a spot on the rug, close;  ball low on the floor;  cover everything below y 620
   R.spots { pos, rotY }: rug (on the rug, facing the camera), sofaSeat (a character or a prop on the seat), wall (a picture's hook: [0.05, 1.62, -1.90]; 0.5 x 0.62 fits), table, ball, door (out of
     frame right: walk / run in from here), row(i, n)
   R.lane = [from, to]: a clear floor lane across the front (x -0.9 .. 1.5, z 0.95) for a walk or a fetch
   R.supports { floor, rug, seat, table } for landOn / restOn / watch;  R.fit(points | objects, opts);  R.sun(k) dims the patch
   tennisBall(M) is re-exported from ./ball.js. */
import * as THREE from 'three';
import * as P from './props.js';
import { watch } from './contact.js';
import { fitPose, boxPoints, RECT } from './fitpose.js';
import { canvasTex, valueNoise, fbm, normalFromHeight } from './materials.js';
import { rng } from './util.js';
export { tennisBall } from './ball.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* createStage options: late-morning light - a warm sun from the window side, a bright sky fill */
export const LIVING = { fov: 26, floorY: -0.12, keyPos: [-3.0, 5.2, 4.2], key: 2.0, keyColor: 0xffe2bf, rim: 0.7, rimPos: [3.2, 2.6, 1.0], rimColor: 0xcfe2ff, fill: 0.85, skyColor: 0xfff2e2, groundColor: 0x8a5a36, envIntensity: 0.62, shadowBox: 2.9,
  target: [0, 0.6, -0.4], ao: { radius: 0.09, thickness: 0.25 }, bloom: { strength: 0.3, radius: 0.5, threshold: 1.6 }, halo: false };

const SUN = 46, BOUNCE = 0.6;                                            // set so that the sun patch on the pale rug stays below clipping (o.sun / R.sun(k) scale both)
let TX = null;
function textures() {
  if (TX) return TX;
  // narrow oak strips : long joints, a calm grain, warm orange brown
  const n = valueNoise(301), n2 = valueNoise(302), R = rng(303), PL = 10, S = 2048, pw = S / PL, rows = []; for (let p = 0; p < PL; p++) { const j = [R() * 0.5, 0.5 + R() * 0.5]; rows.push({ j, t: [0, 1, 2].map(() => 0.86 + R() * 0.24), o: [0, 1, 2].map(() => R() * 900) }); }
  const px = (x, y) => { const p = Math.floor(x / pw), r = rows[p], v = y / S, s = v < r.j[0] ? 0 : v < r.j[1] ? 1 : 2, q = s === 2 ? 0 : s, lx = x - p * pw, ex = Math.min(lx, pw - lx), ey = Math.min(...r.j.map((j) => Math.abs(v - j))) * S; return { p, q, lx, seam: ex < 2.0 || ey < 1.8, o: r.o[q], t: r.t[q] }; };
  const floor = canvasTex(S, S, (g, w, h) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = px(x, y), a = fbm(n, c.lx * 0.018 + c.o, y * 0.0022 + c.o, 3), ring = 0.5 + 0.5 * Math.sin((c.lx * 0.02 + a * 7) * 3.1), f = fbm(n2, x * 0.22, y * 0.012, 2); let m = Math.min(1, ring * 0.36 + f * 0.42); let t = c.t * (c.seam ? 0.5 : 1); d[k++] = (206 - 52 * m) * t; d[k++] = (146 - 52 * m) * t; d[k++] = (90 - 42 * m) * t; d[k++] = 255; } g.putImageData(im, 0, 0); });
  const rough = canvasTex(512, 512, (g, w, h) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 118 + 60 * fbm(n2, x * 0.5, y * 0.04, 2); d[k++] = v; d[k++] = v; d[k++] = v; d[k++] = 255; } g.putImageData(im, 0, 0); }, false);
  const linen = normalFromHeight(256, 256, (x, y) => { const a = Math.sin((x % 8) / 8 * Math.PI), b = Math.sin((y % 8) / 8 * Math.PI); return ((x >> 3) + (y >> 3)) % 2 ? a : b; }, 1.6);
  const sky = canvasTex(512, 512, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#a9cdf0'); a.addColorStop(0.62, '#e6f0f6'); a.addColorStop(1, '#f6ead2'); g.fillStyle = a; g.fillRect(0, 0, w, h); g.filter = 'blur(9px)'; const q = rng(5); for (let i = 0; i < 46; i++) { g.fillStyle = ['rgba(120,156,92,.75)', 'rgba(150,180,110,.7)', 'rgba(96,134,84,.75)'][i % 3]; g.beginPath(); g.arc(q() * w, h * (0.74 + q() * 0.3), 26 + q() * 44, 0, 7); g.fill(); } g.filter = 'none'; });
  const rug = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#e4dccd'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c7a988'; g.lineWidth = 9; for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) { const x = (c + 0.5) / 6 * w, y = (r + 0.5) / 6 * h, s = 58; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.stroke(); } g.strokeStyle = '#8fa0ae'; g.lineWidth = 16; g.strokeRect(26, 26, w - 52, h - 52); const q = rng(8); for (let i = 0; i < 26000; i++) { g.fillStyle = q() > 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(80,60,40,.10)'; g.fillRect(q() * w, q() * h, 2, 5); } });
  return (TX = { floor, rough, linen, sky, rug });
}
const cloth = (c, k = 9) => { const t = textures().linen.clone(); t.repeat.set(k, k); t.needsUpdate = true; return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.94, sheen: 0.7, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffffff).multiplyScalar(0.35), normalMap: t, normalScale: new THREE.Vector2(0.35, 0.35) }); };
/* a cushion: a box whose faces bulge and whose edges stay soft */
function cushion(w, h, d, puff = 0.25, r = 0.04) { const g = new THREE.BoxGeometry(w, h, d, 18, 10, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2), z = p.getZ(i) / (d / 2); const e = (a, b) => (1 - Math.pow(Math.abs(a), 4)) * (1 - Math.pow(Math.abs(b), 4)); const nx = x * (w / 2 - r * (1 - e(y, z)) + r * 0.25 * e(y, z)), ny = y * (h / 2) * (1 - 0.34 * (1 - e(x, z)) * (r / 0.04) * 0.6 + puff * 0.55 * e(x, z)), nz = z * (d / 2 - r * (1 - e(x, y)) + r * 0.25 * e(x, y)); p.setXYZ(i, nx, ny, nz); } g.computeVertexNormals(); return smoothSeams(g); }
function smoothSeams(g) { const p = g.attributes.position, n = g.attributes.normal, m = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 5e4)).join(); (m.get(k) || m.set(k, []).get(k)).push(i); } const v = V(); for (const L of m.values()) if (L.length > 1) { v.set(0, 0, 0); for (const i of L) v.add(V(n.getX(i), n.getY(i), n.getZ(i))); v.normalize(); for (const i of L) n.setXYZ(i, v.x, v.y, v.z); } return g; }

/* a square scatter cushion: full in the middle, thin seams, corners that point out */
function pillow(w, h) { const g = new THREE.BoxGeometry(2, 2, 2, 24, 6, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = Math.pow(Math.max(0, (1 - x ** 4) * (1 - z ** 4)), 0.48); p.setXYZ(i, w / 2 * x * (1 - 0.075 * (1 - z * z) * Math.abs(x)), y * (h / 2 * t + 0.004), w / 2 * z * (1 - 0.075 * (1 - x * x) * Math.abs(z))); } g.computeVertexNormals(); return smoothSeams(g); }

export function sofa(M, o = {}) {
  const g = new THREE.Group(), w = o.w ?? 1.9, mat = cloth(o.color ?? 0xeeebe4), add = (geo, x, y, z, rx = 0, ry = 0, rz = 0, m = mat) => P.add(g, geo, m, x, y, z, rx, ry, rz); g.name = 'sofa';
  add(P.rbox(w, 0.20, 0.86, 0.035, 5), 0, 0.17, 0); add(P.rbox(w - 0.02, 0.62, 0.20, 0.055, 6), 0, 0.55, -0.33, -0.07);
  for (const s of [-1, 1]) { add(P.rbox(0.19, 0.50, 0.84, 0.05, 6), s * (w / 2 - 0.095), 0.36, 0.0); for (const z of [-0.34, 0.34]) add(P.cyl(0.022, 0.015, 0.075, 20), s * (w / 2 - 0.12), 0.0375, z, 0, 0, 0, M.oak); }
  const iw = (w - 0.38) / 2; for (const s of [-1, 1]) { const c = add(cushion(iw - 0.006, 0.17, 0.64, 0.22, 0.03), s * iw / 2, 0.345, 0.075); c.name = 'seat'; add(cushion(iw - 0.02, 0.17, 0.40, 0.35, 0.045), s * iw / 2, 0.625, -0.185, Math.PI / 2 - 0.20); }
  g.userData.seatY = 0.44; return g;
}
/* the furniture: a thick top on splayed slab legs */
export function plankTable(M, o = {}) {
  const g = new THREE.Group(), w = o.w ?? 1.15, d = o.d ?? 0.62, h = o.h ?? 0.62, t = o.t ?? 0.05; g.name = 'plankTable'; const wood = (() => { const m = M.oak.clone(); m.color = new THREE.Color(0xf0b47c); return m; })();
  P.add(g, P.rbox(w, t, d, 0.010, 4), wood, 0, h - t / 2, 0).name = 'tableTop';
  for (const s of [-1, 1]) for (const z of [-1, 1]) { const e = P.rbox(0.105, h - t, 0.075, 0.009, 3).clone(), p = e.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getY(i) / (h - t); p.setX(i, p.getX(i) * (0.82 + 0.45 * k) + s * k * 0.05); } e.computeVertexNormals(); P.add(g, e, wood, s * (w / 2 - 0.16), (h - t) / 2, z * (d / 2 - 0.075)); }
  P.add(g, P.rbox(w - 0.36, 0.055, 0.03, 0.006, 2), wood, 0, h - t - 0.05, 0); return g;
}

export function livingRoom(S, M, o = {}) {
  const T = textures(), world = new THREE.Group(), tAmb = o.tAmb || 0, BZ = -1.90, LX = -2.30; world.name = 'livingRoom'; S.scene.add(world);
  /* the shell: floor, two walls (a window in the left one), skirting; the kit's room, redressed for daylight */
  const RW = 4.9, RD = 5.6, room = P.room(M, { w: RW, d: RD, h: 3.7, wall: 0xe6ddd0, window: { z: 0.55 - (BZ + RD / 2), w: 1.35, h: 1.55, sill: 0.78 }, sun: 0, sunShadow: false, skyK: 1.0 }); room.position.set(LX + RW / 2, 0, BZ + RD / 2); world.add(room);
  const fm = new THREE.MeshPhysicalMaterial({ map: T.floor.clone(), roughnessMap: T.rough, roughness: 0.95, clearcoat: 0.22, clearcoatRoughness: 0.32 }); fm.map.repeat.set(RW / 1.05, RD / 1.9); fm.map.needsUpdate = true; const floor = room.getObjectByName('floor'); floor.material = fm;
  room.traverse((m) => { if (m.isMesh && m.material.isMeshBasicMaterial && m.material.map) { m.material = new THREE.MeshBasicMaterial({ map: T.sky, color: new THREE.Color(1.35, 1.35, 1.35) }); } }); room.userData.sun.visible = false;
  // the sun patch: a tight warm spot through the window's own opening (the wall casts the shadow of its frame)
  const sun = new THREE.SpotLight(0xffd29a, SUN * (o.sun ?? 1), 14, 0.34, 0.35, 1.25); sun.position.set(LX - 3.3, 4.15, 2.05); sun.target.position.set(-0.55, 0, 0.25); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.radius = 3; sun.shadow.blurSamples = 10; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.camera.near = 1.2; sun.shadow.camera.far = 11; world.add(sun, sun.target);
  // curtains beside the window
  const cm = cloth(0xf3ede2, 6); cm.side = THREE.DoubleSide; const curtain = (z, w) => { const g = new THREE.PlaneGeometry(w, 2.5, 60, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w, v = p.getY(i) / 2.5; p.setZ(i, 0.035 * Math.sin(u * 42) * (0.75 + 0.35 * (0.5 - v)) + 0.012 * Math.sin(u * 17 + v * 3)); p.setX(i, p.getX(i) * (0.9 + 0.16 * (0.5 - v))); } g.computeVertexNormals(); const m = P.add(world, g, cm, LX + 0.10, 1.36, z, 0, Math.PI / 2, 0); return m; };
  const cur = [curtain(-0.34, 0.42), curtain(1.44, 0.42)]; P.add(world, P.cyl(0.011, 0.011, 2.3, 20), M.gold, LX + 0.10, 2.62, 0.55, Math.PI / 2); for (const z of [-0.6, 1.7]) P.add(world, new THREE.SphereGeometry(0.024, 20, 14), M.gold, LX + 0.10, 2.62, z);
  const R = { world, room, floor, sunLight: sun };
  /* furniture */
  if (o.sofa !== false) { R.sofa = sofa(M); R.sofa.position.set(0.05, 0, BZ + 0.47); world.add(R.sofa);
    if (o.cushions !== false) { const pil = (c, x, rz, s = 1) => P.add(R.sofa, pillow(0.43 * s, 0.17), cloth(c, 7), x, 0.652, 0.045, Math.PI / 2 - 0.34, 0, rz); R.pillows = [pil(0x6f93b8, -0.56, 0.10), pil(0xd98b5a, 0.55, -0.12, 0.92)]; } }
  if (o.table !== false) { R.table = plankTable(M, {}); R.table.position.set(1.48, 0, -0.85); R.table.rotation.y = -0.10; world.add(R.table); R.bench = plankTable(M, { w: 0.92, d: 0.28, h: 0.36, t: 0.04 }); R.bench.position.set(1.52, 0, -0.18); R.bench.rotation.y = -0.16; world.add(R.bench);
    const b = P.plant(M, { potR: 0.055, potH: 0.10, h: 0.24, stems: 6, leafLen: 0.075, leafW: 0.036, seed: 12, potColor: 0xd9cbb6 }); b.position.set(1.22, 0.62, -0.92); world.add(b); R.pot = b; }
  if (o.rug !== false) { const w = 1.75, d = 1.25, g = new THREE.Group(); g.name = 'rug'; P.add(g, P.rbox(w, 0.012, d, 0.005, 2), new THREE.MeshPhysicalMaterial({ map: T.rug, color: 0xe0dad0, roughness: 1, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xfff3e0).multiplyScalar(0.3) }), 0, 0.006, 0);
    const fr = new THREE.InstancedMesh(P.rbox(0.0045, 0.004, 0.045, 0.0018, 1), new THREE.MeshPhysicalMaterial({ color: 0xe9e1d2, roughness: 1 }), 220), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), rr = rng(6); for (let i = 0; i < 220; i++) { const s = i % 2 ? 1 : -1, x = ((i >> 1) + 0.5) / 110 - 0.5; q.setFromEuler(new THREE.Euler(0, (rr() - 0.5) * 0.5 + (s > 0 ? 0 : Math.PI), 0)); m4.compose(V(x * (w - 0.02), 0.003, s * (d / 2 + 0.018)), q, V(1, 1, 0.8 + rr() * 0.4)); fr.setMatrixAt(i, m4); } fr.receiveShadow = true; g.add(fr); g.position.set(0.12, 0, 0.42); g.rotation.y = 0.05; world.add(g); R.rug = g; }
  if (o.plant !== false) { R.plant = P.plant(M, { potR: 0.17, potH: 0.32, h: 1.25, stems: 8, leafLen: 0.23, leafW: 0.11, seed: 21, potColor: 0xcdbfa9 }); R.plant.position.set(-1.52, 0, BZ + 0.42); world.add(R.plant); }
  if (o.pendant !== false) { const g = new THREE.Group(); g.position.set(0.95, 2.36, -0.95); world.add(g); P.add(g, P.cyl(0.004, 0.004, 1.5, 8), M.plastic(0x2a2622, 0.6), 0, 0.86, 0); const sh = new THREE.LatheGeometry([[0.035, 0.13], [0.06, 0.125], [0.15, 0.07], [0.205, 0], [0.200, 0], [0.145, 0.064], [0.058, 0.116], [0.0, 0.118]].map(([x, y]) => new THREE.Vector2(x, y)), 64); const m = new THREE.MeshPhysicalMaterial({ color: 0xd8c09a, roughness: 0.55, side: THREE.DoubleSide, clearcoat: 0.3 }); P.add(g, sh, m); const b = P.add(g, new THREE.SphereGeometry(0.036, 24, 16), M.emissive(0xffdfb4, 1.1), 0, 0.045, 0); b.castShadow = false; R.pendant = g; }
  S.onLate((t) => { const q = t + tAmb; P.animateAll(world, q); cur.forEach((c, i) => { c.rotation.y = Math.PI / 2 + 0.012 * Math.sin(q * 0.9 + i * 2); }); if (R.pendant) R.pendant.rotation.z = 0.008 * Math.sin(q * 0.8); });
  R.sun = (k) => { sun.intensity = SUN * k; };
  /* supports, spots, checks */
  R.supports = { floor: { box: floor }, rug: R.rug ? { box: R.rug.children[0] } : null, seat: R.sofa ? R.sofa : null, table: R.table ? { box: R.table.getObjectByName('tableTop') } : null };
  const ry = R.rug ? 0.012 : 0;
  R.spots = { rug: { pos: [0.10, ry, 0.40], rotY: 0.18 }, sofaSeat: { pos: [-0.36, 0.452, BZ + 0.56], rotY: 0.15 }, wall: { pos: [0.05, 1.62, BZ], rotY: 0 }, table: { pos: [1.52, 0.62, -0.80], rotY: -0.3 }, ball: { pos: [0.52, ry + 0.0345, 0.62], rotY: 0 }, door: { pos: [2.3, 0, 0.95], rotY: -Math.PI / 2 }, row: (i, n = 5) => ({ pos: [0.1 + (i - (n - 1) / 2) * (1.3 / Math.max(1, n - 1)), ry, 0.55], rotY: 0 }) };
  R.lane = [[-0.9, 0, 0.95], [1.5, 0, 0.95]];
  world.updateMatrixWorld(true);
  if (o.checks !== false) { const f = [R.supports.floor, R.supports.rug].filter(Boolean); for (const [n, x] of [['sofa', R.sofa], ['table', R.table], ['bench', R.bench], ['plant', R.plant]]) if (x) watch('living:' + n, x, f, { static: true, step: 3 }); if (R.pot) watch('living:pot', R.pot, [R.supports.table], { static: true, step: 2 }); }
  R.fit = (what, q = {}) => fitPose(S, Array.isArray(what) && what.length && !what[0].isObject3D ? what : boxPoints(what), q);
  R.poses = (mode = S.mode) => {
    const fv = mode !== 'split', RC = fv ? RECT.fv : RECT.split, box = (x0, y0, z0, x1, y1, z1) => { const a = []; for (let i = 0; i < 8; i++) a.push([i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]); return a; };
    return {
      wide: fitPose(S, box(-1.0, 0, BZ, 1.15, fv ? 2.3 : 1.55, 0.9), { az: 12, el: fv ? 15 : 17, rect: fv ? [10, 130, 1070, 1225] : [10, 45, 1070, 895] }),
      sofa: fitPose(S, box(-0.92, 0.08, BZ, 1.02, fv ? 2.05 : 1.75, BZ + 0.9), { az: 9, el: 9, rect: RC }),
      wall: fitPose(S, box(-0.22, 1.28, BZ, 0.32, 1.96, BZ + 0.02), { az: 6, el: 2, rect: fv ? [140, 200, 940, 1150] : [180, 60, 900, 880] }),
      rug: fitPose(S, box(-0.14, 0, 0.18, 0.34, 0.42, 0.62), { az: 14, el: 11, rect: fv ? [90, 260, 990, 1200] : [140, 70, 940, 885] }),
      ball: fitPose(S, box(0.0, 0, 0.3, 0.7, 0.25, 0.75), { az: 10, el: 14, rect: RC }),
      cover: fitPose(S, box(-0.95, 0, BZ + 0.1, 1.05, 0.86, 0.9), { az: 12, el: 13, rect: fv ? RECT.coverFv : [40, 640, 1040, 960] }),
    };
  };
  return R;
}
