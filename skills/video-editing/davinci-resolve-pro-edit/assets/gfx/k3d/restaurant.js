/* restaurant.js - a warm neighbourhood restaurant / bistro as a detailed 3D cut-away diorama (Three.js on the K3D kit; people:
   people2.js, house style clay; no legible text anywhere - the chalkboard carries chalk lines only).
   Oak plank floor on a graphite plinth, two cut-away walls (deep-green wainscot, warm plaster, exposed brick behind the bar),
   tall windows with a dusk street outside, a walnut bar with a marble top, brass rail, beer taps and stools, a back bar with
   shelves of glass bottles lit by warm LED strips, an espresso machine, pendant lamps, wall sconces, oak barrels, a kitchen
   door with a lit porthole, a chalkboard, framed pictures, plants; tables laid with plates of food, wine glasses and candles;
   guests eating, drinking and talking; a waiter with a tray, a waitress carrying plates and a bartender polishing a glass.
   Everything moves from the scene time T (deterministic): people, candle flames, the plants, the light flicker.

   import { buildRestaurant } from './assets/k3d/restaurant.js';
   const R = await buildRestaurant(S, M, { dock: [-2.3, 2.15] });   // S = K3D stage, M = makeMaterials()
   S.scene.add(R.group); S.onLate((t) => R.update(T(t)));   // a pure function of the scene time; keep R.group at the origin (move the camera)
   R.dockPoint (THREE.Vector3, the long table's top centre, world) - where a 2D card can dock; R.check(t0, dur) = the per-frame
   walk / arm summary; registers 'walk:restaurant' + 'arms:restaurant'. o: { dock: [x, z], style, foods: [Object3D x6] }.
   Units: metres, Y up. Floor top y = 0, back wall inner face z = -3.3, left wall inner face x = -4.5, front edge z = 3.3,
   right edge x = 4.5 (the cut-away sides face the camera at front-right). */
import * as THREE from 'three';
import { rbox, add, cyl, plant, steam } from './props.js';
import { canvasTex, normalFromHeight, valueNoise, fbm } from './materials.js';
import { rng, hash, clamp, ease } from './util.js';
const smooth = (p) => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };   // 0..1 smoothstep (util.js smooth takes edges)
import * as P2 from './people2.js';
import { Nav, runCheck, registerPeopleChecks, shuttle } from './nav.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const V2 = (x, y) => new THREE.Vector2(x, y);
const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map((p) => V2(p[0], p[1])), seg);

/* ------------------------------------------------------------------ materials of this place */
function placeMaterials(M) {
  const P = (o) => new THREE.MeshPhysicalMaterial(o);
  const brickH = (() => { const n = valueNoise(77);
    return (x, y) => { const bw = 64, bh = 24, row = Math.floor(y / bh), off = (row % 2) * bw / 2; const bx = (x + off) % bw, by = y % bh;
      const mortar = Math.min(bx, bw - bx, by, bh - by) < 2.2 ? 0 : 1; return mortar * (0.75 + 0.25 * fbm(n, x * 0.08, y * 0.08, 3)); }; })();
  const brickMap = canvasTex(512, 512, (g, w, h) => {
    const R = rng(5), n = valueNoise(78); const im = g.createImageData(w, h), d = im.data;
    const tint = []; for (let i = 0; i < 400; i++) tint.push([150 + R() * 50, 70 + R() * 30, 52 + R() * 22]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const bw = 64, bh = 24, row = Math.floor(y / bh), off = (row % 2) * bw / 2, col = Math.floor((x + off) / bw);
      const bx = (x + off) % bw, by = y % bh, k = (y * w + x) * 4; const edge = Math.min(bx, bw - bx, by, bh - by);
      const tt = tint[(row * 13 + col * 7) % 400]; const f = 0.82 + 0.3 * fbm(n, x * 0.05, y * 0.05, 4);
      const c = edge < 2.2 ? [118, 108, 98] : [tt[0] * f, tt[1] * f, tt[2] * f];
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
  const brickN = normalFromHeight(512, 512, brickH, 3);
  const marbleMap = canvasTex(1024, 512, (g, w, h) => {
    const n = valueNoise(91), n2 = valueNoise(92); const im = g.createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = fbm(n, x * 0.006, y * 0.012, 5); const vein = Math.abs(Math.sin((x * 0.004 + y * 0.009 + v * 3.2) * Math.PI * 2));
      const thin = Math.pow(1 - vein, 18) * 0.85 + Math.pow(1 - Math.abs(Math.sin((x * 0.011 - y * 0.004 + fbm(n2, x * 0.01, y * 0.01, 4) * 2.4) * 6.28)), 40) * 0.5;
      const base = 22 + 16 * fbm(n2, x * 0.02, y * 0.02, 3); const k = (y * w + x) * 4;
      d[k] = base + thin * 150; d[k + 1] = base + 6 + thin * 150; d[k + 2] = base + 4 + thin * 140; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
  const staveMap = canvasTex(512, 512, (g, w, h) => {
    const n = valueNoise(33), R = rng(9); const im = g.createImageData(w, h), d = im.data; const sw = w / 16;
    const tints = Array.from({ length: 16 }, () => 0.85 + R() * 0.25);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const s = Math.floor(x / sw), e = Math.min(x % sw, sw - (x % sw)); const gr = fbm(n, x * 0.03, y * 0.004 + s * 9, 4);
      const t = tints[s] * (0.75 + 0.35 * gr) * (e < 1.5 ? 0.4 : 1); const k = (y * w + x) * 4;
      d[k] = 150 * t; d[k + 1] = 98 * t; d[k + 2] = 58 * t; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
  const slate = canvasTex(512, 384, (g, w, h) => {   // chalkboard: chalk dish lines (no legible text), a little drawing
    g.fillStyle = '#1d2321'; g.fillRect(0, 0, w, h);
    const R = rng(4); g.strokeStyle = 'rgba(235,232,222,.82)'; g.lineCap = 'round';
    g.lineWidth = 5; g.beginPath(); g.moveTo(150, 48); g.bezierCurveTo(190, 30, 320, 30, 362, 48); g.stroke();      // a title flourish
    for (let r = 0; r < 7; r++) { const y = 96 + r * 38; let x = 48; g.lineWidth = 3.2; g.beginPath(); g.moveTo(x, y);
      const n = 6 + Math.floor(R() * 8); for (let k = 0; k < n; k++) { x += 14 + R() * 12; g.lineTo(x, y + (R() - 0.5) * 7); } g.stroke();
      g.beginPath(); g.moveTo(w - 120, y); g.lineTo(w - 70 - R() * 20, y); g.stroke(); }
    g.lineWidth = 2; g.strokeStyle = 'rgba(235,232,222,.35)'; g.strokeRect(18, 14, w - 36, h - 28);
    g.globalAlpha = 0.08; g.fillStyle = '#fff'; for (let k = 0; k < 900; k++) g.fillRect(R() * w, R() * h, 2, 1);
  });
  const art = (seed, pal) => canvasTex(256, 320, (g, w, h) => {
    const R = rng(seed); g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 7; k++) { g.fillStyle = pal[1 + (k % (pal.length - 1))]; g.globalAlpha = 0.55 + R() * 0.4; g.beginPath();
      g.ellipse(R() * w, R() * h, 30 + R() * 90, 20 + R() * 70, R() * 3, 0, 6.3); g.fill(); }
    g.globalAlpha = 1;
  });
  const sky = canvasTex(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1b2b4a'); gr.addColorStop(0.45, '#3f5a86'); gr.addColorStop(0.72, '#c98c6a'); gr.addColorStop(0.86, '#f3b97f'); gr.addColorStop(1, '#ffd49a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#141b29'; for (let k = 0; k < 8; k++) { const bw = 26 + (k * 37) % 34, bh = 60 + (k * 53) % 120; g.fillRect(k * 34 - 6, h - bh, bw, bh);
      g.fillStyle = 'rgba(255,205,140,.85)'; for (let r = 0; r < 6; r++) if ((k + r) % 3) g.fillRect(k * 34 + 4, h - bh + 10 + r * 16, 5, 6); g.fillStyle = '#141b29'; }
    // a street lamp glow
    const rg = g.createRadialGradient(w * 0.7, h * 0.78, 2, w * 0.7, h * 0.78, 70); rg.addColorStop(0, 'rgba(255,214,150,.9)'); rg.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  const paper = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#8b2c22'; g.fillRect(0, 18, w, 6); g.fillStyle = '#3a3226'; g.fillRect(20, 32, 88, 4); g.fillRect(30, 42, 68, 3); });
  const label2 = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#1e1e1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#d7b56d'; g.fillRect(0, 10, w, 3); g.fillRect(0, 51, w, 3); g.fillRect(34, 26, 60, 10); });
  const glassC = (c, k = 1) => P({ color: c, metalness: 0, roughness: 0.05, transmission: 0.92, thickness: 0.02 * k, ior: 1.5, attenuationColor: new THREE.Color(c), attenuationDistance: 0.12, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.03 });
  return {
    plaster: M.paint(0xd9c6a6),
    plasterDark: M.paint(0xc9b291),
    green: P({ color: 0x1f4436, roughness: 0.4, clearcoat: 0.45, clearcoatRoughness: 0.22, normalMap: M.textures.grain, normalScale: V2(0.06, 0.06) }),
    greenDeep: P({ color: 0x173328, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.25 }),
    brick: P({ map: brickMap, normalMap: brickN, normalScale: V2(1.1, 1.1), roughness: 0.86 }),
    marble: P({ map: marbleMap, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, metalness: 0 }),
    brass: P({ color: 0xd8a85c, metalness: 1, roughness: 0.24, clearcoat: 0.3, clearcoatRoughness: 0.1 }),
    iron: P({ color: 0x1c1c1e, metalness: 0.75, roughness: 0.38, clearcoat: 0.3 }),
    stave: P({ map: staveMap, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    slate: P({ map: slate, roughness: 0.92 }),
    art1: P({ map: art(3, ['#e4d3b4', '#b5472e', '#2f5d4f', '#d99a4e']), roughness: 0.6 }),
    art2: P({ map: art(8, ['#23343a', '#d7a256', '#8fb3a8', '#e8dcc5']), roughness: 0.6 }),
    art3: P({ map: art(13, ['#efe3cf', '#4a6b8a', '#c6693f', '#273238']), roughness: 0.6 }),
    sky: new THREE.MeshBasicMaterial({ map: sky, color: new THREE.Color(1.15, 1.15, 1.15) }),
    paperLabel: P({ map: paper, roughness: 0.7 }),
    darkLabel: P({ map: label2, roughness: 0.5, clearcoat: 0.4 }),
    bottle: { green: glassC(0x2f6b3e, 2), amber: glassC(0xb06a24, 2), clear: glassC(0xe3eaee, 0.5), blue: glassC(0x34588c, 2), smoke: glassC(0x5d5a55, 2) },
    glass: P({ color: 0xffffff, metalness: 0, roughness: 0.03, transmission: 1, thickness: 0.003, ior: 1.5, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.02 }),
    wine: P({ color: 0x5a0d1c, roughness: 0.06, transmission: 0.55, thickness: 0.04, attenuationColor: new THREE.Color(0x5a0d1c), attenuationDistance: 0.03, clearcoat: 1 }),
    beer: P({ color: 0xd28a2a, roughness: 0.08, transmission: 0.6, thickness: 0.05, attenuationColor: new THREE.Color(0xc77a1e), attenuationDistance: 0.06, clearcoat: 1 }),
    foam: P({ color: 0xf4efe4, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(0xffffff) }),
    wax: P({ color: 0xf1e7d2, roughness: 0.45, transmission: 0.25, thickness: 0.02, sheen: 0.4 }),
    flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 3.3, 1.2) }),
    bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(6.0, 4.4, 2.6) }),
    bulbSoft: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 1.0) }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.6, 1.2) }),
    porthole: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.0, 0.55) }),
    linen: M.fabric(0xe8e2d6, 0xffffff),
    runner: M.fabric(0x6b4a33, 0xd9b38a),
    leatherG: M.leather(0x2d4a3e),
    leatherR: M.leather(0x5b2620),
    plinth: P({ color: 0x18191c, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.2, metalness: 0.2 }),
    trim: P({ color: 0x2a2b2f, roughness: 0.35, metalness: 0.6, clearcoat: 0.5 }),
  };
}

/* ------------------------------------------------------------------ small things */
function bottle(R, kind, i) {
  const g = new THREE.Group();
  const shapes = {
    wine: [[0, 0], [0.036, 0], [0.038, 0.006], [0.038, 0.2], [0.034, 0.23], [0.016, 0.26], [0.014, 0.31], [0.016, 0.315], [0.014, 0.32], [0, 0.32]],
    spirit: [[0, 0], [0.042, 0], [0.045, 0.008], [0.045, 0.16], [0.04, 0.18], [0.017, 0.2], [0.015, 0.25], [0, 0.25]],
    gin: [[0, 0], [0.04, 0], [0.042, 0.01], [0.04, 0.14], [0.034, 0.17], [0.022, 0.185], [0.02, 0.22], [0, 0.22]],
    squat: [[0, 0], [0.05, 0], [0.052, 0.01], [0.05, 0.11], [0.03, 0.13], [0.016, 0.145], [0.015, 0.18], [0, 0.18]],
  };
  const pts = shapes[kind];
  const cols = ['green', 'amber', 'clear', 'amber', 'smoke', 'blue', 'green', 'clear'];
  const m = R.bottle[cols[i % cols.length]];
  const b = add(g, lathe(pts, 28), m); b.userData.noAO = true;
  const top = pts[pts.length - 2];
  add(g, cyl(top[0] * 1.15, top[0] * 1.15, 0.025, 16), i % 3 ? R.brass : R.iron, 0, top[1] - 0.008, 0);
  // the label band
  const h = pts[3][1] - pts[2][1], r = pts[3][0];
  const lab = add(g, new THREE.CylinderGeometry(r + 0.0015, r + 0.0015, Math.min(0.09, h * 0.5), 24, 1, true, -1.2, 2.4), i % 2 ? R.paperLabel : R.darkLabel, 0, pts[2][1] + h * 0.42, 0);
  lab.castShadow = false;
  return g;
}
function wineGlass(R, wine = true) {
  const g = new THREE.Group();
  const gm = add(g, lathe([[0, 0], [0.032, 0], [0.032, 0.003], [0.004, 0.006], [0.0035, 0.09], [0.02, 0.1], [0.036, 0.13], [0.034, 0.17], [0.0325, 0.17], [0.0345, 0.13], [0.019, 0.102], [0, 0.098]], 32), R.glass);
  gm.userData.noAO = true; gm.castShadow = false;
  if (wine) { const w = add(g, lathe([[0, 0.1], [0.02, 0.104], [0.032, 0.125], [0.033, 0.128], [0, 0.128]], 24), R.wine); w.userData.noAO = true; w.castShadow = false; }
  return g;
}
function pint(R) {
  const g = new THREE.Group();
  const gm = add(g, lathe([[0, 0], [0.03, 0], [0.033, 0.12], [0.036, 0.15], [0.0335, 0.15], [0.031, 0.12], [0.028, 0.006], [0, 0.006]], 28), R.glass);
  gm.userData.noAO = true; gm.castShadow = false;
  const b = add(g, lathe([[0, 0.006], [0.0275, 0.006], [0.0305, 0.12], [0.032, 0.128], [0, 0.128]], 24), R.beer); b.userData.noAO = true; b.castShadow = false;
  add(g, lathe([[0, 0.128], [0.032, 0.128], [0.0345, 0.145], [0.02, 0.15], [0, 0.151]], 24), R.foam);
  return g;
}
function plate(M, food) {
  const g = new THREE.Group();
  add(g, lathe([[0, 0], [0.07, 0], [0.09, 0.008], [0.13, 0.016], [0.134, 0.02], [0.128, 0.021], [0.086, 0.012], [0, 0.01]], 48), M.ceramic(0xf2efe8));
  if (food) { const f = food.clone(); f.position.y = 0.012; g.add(f); }
  return g;
}
function cutlery(M, g, x, z, rot) {
  const k = new THREE.Group(); k.position.set(x, 0.002, z); k.rotation.y = rot; g.add(k);
  add(k, rbox(0.012, 0.003, 0.19, 0.001, 1), M.chrome, -0.16, 0, 0); add(k, rbox(0.016, 0.003, 0.2, 0.001, 1), M.chrome, 0.16, 0, 0);
  return k;
}
function candle(R, M) {
  const g = new THREE.Group();
  const jar = add(g, lathe([[0, 0], [0.034, 0], [0.036, 0.08], [0.033, 0.08], [0.031, 0.004], [0, 0.004]], 28), R.glass); jar.userData.noAO = true; jar.castShadow = false;
  add(g, cyl(0.029, 0.029, 0.045, 24), R.wax, 0, 0.026, 0);
  const fl = add(g, new THREE.SphereGeometry(0.008, 12, 10), R.flame, 0, 0.062, 0); fl.scale.set(0.8, 2.2, 0.8); fl.castShadow = false; fl.userData.noAO = true;
  const light = new THREE.PointLight(0xffa654, 0.55, 1.6, 2); light.position.set(0, 0.09, 0); g.add(light);
  g.userData.flame = fl; g.userData.light = light;
  return g;
}
function tableRound(R, M, r = 0.42, top = 'walnut') {
  const g = new THREE.Group(); const h = 0.75;
  add(g, cyl(r, r, 0.04, 56), M[top], 0, h - 0.02, 0);
  add(g, cyl(r - 0.01, r - 0.02, 0.012, 56), R.iron, 0, h - 0.045, 0);
  add(g, cyl(0.035, 0.04, h - 0.1, 20), R.iron, 0, (h - 0.06) / 2 + 0.03, 0);
  add(g, cyl(0.24, 0.26, 0.03, 40), R.iron, 0, 0.015, 0);
  g.userData.topY = h;
  return g;
}
function tableRect(R, M, w, d, top = 'oak') {
  const g = new THREE.Group(); const h = 0.75;
  add(g, rbox(w, 0.045, d, 0.012, 3), M[top], 0, h - 0.0225, 0);
  add(g, rbox(w - 0.14, 0.08, d - 0.14, 0.008, 2), M.walnut, 0, h - 0.085, 0);       // apron
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, cyl(0.026, 0.02, h - 0.045, 16), M.walnut, sx * (w / 2 - 0.08), (h - 0.045) / 2, sz * (d / 2 - 0.08));
  g.userData.topY = h;
  return g;
}
/* a bentwood bistro chair; the sitter faces +Z; seat height 0.46 */
function bistroChair(R, M, seatMat) {
  const g = new THREE.Group(); const sh = 0.46, wood = M.walnut;
  add(g, cyl(0.2, 0.2, 0.05, 36), seatMat, 0, sh - 0.01, 0);
  add(g, new THREE.TorusGeometry(0.2, 0.014, 10, 40), wood, 0, sh - 0.03, 0, Math.PI / 2);
  for (const [x, z] of [[-0.15, 0.13], [0.15, 0.13], [-0.14, -0.13], [0.14, -0.13]]) {
    const l = add(g, cyl(0.016, 0.012, sh - 0.03, 12), wood, x * 1.08, (sh - 0.03) / 2, z * 1.08); l.rotation.set(z * 0.25, 0, -x * 0.25);
  }
  add(g, new THREE.TorusGeometry(0.15, 0.009, 8, 36), wood, 0, 0.17, 0, Math.PI / 2);   // leg ring
  // back: two posts + curved hoop + spindles
  for (const sx of [-1, 1]) { const p = add(g, cyl(0.014, 0.016, 0.44, 12), wood, sx * 0.15, sh + 0.2, -0.16); p.rotation.x = -0.12; }
  const hoop = add(g, new THREE.TorusGeometry(0.15, 0.016, 10, 30, Math.PI), wood, 0, sh + 0.38, -0.185, 0, 0, 0); hoop.rotation.x = -0.12;
  for (const x of [-0.05, 0.05]) { const s = add(g, cyl(0.008, 0.008, 0.36, 8), wood, x, sh + 0.2, -0.17); s.rotation.x = -0.12; }
  g.userData.seatH = sh;
  return g;
}
function barStool(R, M) {
  const g = new THREE.Group(); const sh = 0.76;
  add(g, cyl(0.19, 0.18, 0.07, 36), R.leatherR, 0, sh - 0.02, 0);
  add(g, cyl(0.17, 0.17, 0.02, 36), R.brass, 0, sh - 0.065, 0);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; const l = add(g, cyl(0.013, 0.013, sh - 0.06, 10), R.iron, Math.cos(a) * 0.15, (sh - 0.06) / 2, Math.sin(a) * 0.15);
    l.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16); }
  add(g, new THREE.TorusGeometry(0.19, 0.011, 8, 40), R.brass, 0, 0.28, 0, Math.PI / 2);
  g.userData.seatH = sh;
  return g;
}
function barrel(R, M, h = 0.95) {
  const g = new THREE.Group(); const r0 = 0.3, bulge = 0.06, pts = [];
  for (let i = 0; i <= 16; i++) { const y = (i / 16) * h; pts.push([r0 + bulge * Math.sin(Math.PI * i / 16), y]); }
  const body = lathe([[0, 0], ...pts, [0, h]], 48);
  add(g, body, R.stave);
  for (const f of [0.08, 0.3, 0.7, 0.92]) { const y = f * h, r = r0 + bulge * Math.sin(Math.PI * f) + 0.004; add(g, new THREE.TorusGeometry(r, 0.012, 8, 48), R.iron, 0, y, 0, Math.PI / 2).scale.set(1, 1, 0.6); }
  add(g, cyl(r0 - 0.01, r0 - 0.01, 0.01, 40), M.oak, 0, h - 0.004, 0);
  return g;
}
function pendant(R, M, drop = 0.9) {
  const g = new THREE.Group();
  add(g, cyl(0.004, 0.004, drop, 6), R.iron, 0, -drop / 2, 0).castShadow = false;
  add(g, cyl(0.05, 0.05, 0.02, 24), R.brass, 0, -0.01, 0);
  const sh = add(g, lathe([[0.012, 0], [0.03, -0.01], [0.1, -0.08], [0.16, -0.17], [0.165, -0.18], [0.158, -0.18], [0.155, -0.172], [0.095, -0.085], [0.025, -0.015], [0.01, -0.005]], 48),
    new THREE.MeshPhysicalMaterial({ color: 0x1f3a30, metalness: 0.4, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), 0, -drop, 0);
  add(g, new THREE.TorusGeometry(0.161, 0.006, 8, 48), R.brass, 0, -drop - 0.178, 0, Math.PI / 2);
  const b = add(g, new THREE.SphereGeometry(0.05, 24, 16), R.bulb, 0, -drop - 0.12, 0); b.castShadow = false; b.userData.noAO = true;
  const light = new THREE.PointLight(0xffc78a, 7.5, 5.0, 2); light.position.set(0, -drop - 0.16, 0); g.add(light);
  g.userData.light = light;
  return g;
}
function sconce(R) {
  const g = new THREE.Group();
  add(g, cyl(0.045, 0.045, 0.02, 24), R.brass, 0, 0, 0.01, Math.PI / 2);
  add(g, cyl(0.008, 0.008, 0.16, 8), R.brass, 0, 0.04, 0.08, Math.PI / 2 - 0.6);
  const sh = add(g, lathe([[0.02, 0], [0.06, 0.05], [0.075, 0.12], [0.07, 0.12], [0.055, 0.052], [0.016, 0.004]], 32), new THREE.MeshPhysicalMaterial({ color: 0xfff1dc, roughness: 0.5, transmission: 0.3, thickness: 0.01, emissive: 0xffc888, emissiveIntensity: 0.55, side: THREE.DoubleSide }), 0, 0.08, 0.15);
  sh.castShadow = false;
  const b = add(g, new THREE.SphereGeometry(0.02, 16, 12), R.bulbSoft, 0, 0.1, 0.15); b.castShadow = false;
  const L = new THREE.PointLight(0xffc27e, 0.9, 2.4, 2); L.position.set(0, 0.16, 0.2); g.add(L);
  return g;
}
function frameArt(R, M, mat, w, h) {
  const g = new THREE.Group();
  add(g, rbox(w + 0.08, h + 0.08, 0.04, 0.006, 2), M.walnut, 0, 0, 0.02);
  add(g, rbox(w + 0.02, h + 0.02, 0.02, 0.003, 1), M.ceramic(0xf1ece1), 0, 0, 0.032);
  const a = add(g, new THREE.PlaneGeometry(w - 0.06, h - 0.06), mat, 0, 0, 0.043); a.castShadow = false;
  return g;
}

/* ------------------------------------------------------------------ the place */
export async function buildRestaurant(S, M, o = {}) {
  const R = placeMaterials(M);
  const g = new THREE.Group(); g.name = 'restaurant';
  const W0 = -4.5, W1 = 4.5, D0 = -3.3, D1 = 3.3, H = 3.05, T = 0.2;
  const anim = [];   // per-frame functions (T)

  // food: procedural dishes (a seared steak with greens, a pasta mound, a burger, roast chicken, fries, bread) - o.foods overrides
  const dish = (k) => { const w = new THREE.Group(); const P = (c, r = 0.5) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: 0.3 });
    if (k === 0) { const m = add(w, new THREE.CapsuleGeometry(0.035, 0.07, 6, 16), P(0x6b2a1c, 0.45), 0, 0.02, 0, 0, 0, Math.PI / 2); m.scale.set(1, 0.45, 1.3); for (let q = 0; q < 4; q++) add(w, new THREE.SphereGeometry(0.018, 10, 8), P(0x4f8a3a, 0.6), 0.05 + q * 0.012, 0.015, -0.03 + q * 0.02); }
    else if (k === 1) { add(w, lathe([[0, 0], [0.07, 0], [0.05, 0.03], [0.02, 0.045], [0, 0.048]], 24), P(0xe7c46a, 0.55), 0, 0, 0); add(w, new THREE.SphereGeometry(0.02, 10, 8), P(0xb3361f, 0.4), 0.01, 0.045, 0); }
    else if (k === 2) { add(w, cyl(0.045, 0.05, 0.025, 24), P(0xc98a4a, 0.6), 0, 0.012, 0); add(w, cyl(0.048, 0.048, 0.014, 24), P(0x5a2d1c, 0.5), 0, 0.03, 0); add(w, new THREE.SphereGeometry(0.046, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), P(0xd59a52, 0.5), 0, 0.037, 0); }
    else if (k === 3) { const m = add(w, new THREE.SphereGeometry(0.045, 16, 12), P(0xa55a2a, 0.4), 0, 0.025, 0); m.scale.set(1.3, 0.6, 1); add(w, cyl(0.007, 0.007, 0.06, 8), P(0xe9e2d2, 0.6), 0.06, 0.03, 0, 0, 0, Math.PI / 2); }
    else if (k === 4) { for (let q = 0; q < 9; q++) add(w, rbox(0.008, 0.008, 0.06, 0.002, 1), P(0xe8b64c, 0.6), -0.03 + (q % 3) * 0.02, 0.01 + Math.floor(q / 3) * 0.008, -0.01 + (q % 2) * 0.01, 0, q * 0.7, 0.1); }
    else { add(w, rbox(0.08, 0.035, 0.06, 0.012, 3), P(0xc08a4e, 0.7), 0, 0.02, 0); }
    return w; };
  const foods = o.foods || [0, 1, 2, 3, 4, 5].map(dish);

  // ---------------- plinth + floor
  add(g, rbox(W1 - W0 + T + 0.36, 0.3, D1 - D0 + T + 0.36, 0.05, 4), R.plinth, (W0 - T + W1) / 2, -0.17, (D0 - T + D1) / 2);
  add(g, rbox(W1 - W0 + T + 0.24, 0.02, D1 - D0 + T + 0.24, 0.008, 2), R.brass, (W0 - T + W1) / 2, -0.03, (D0 - T + D1) / 2);
  const fl = M.oakFloor.clone(); fl.map = M.oakFloor.map.clone(); fl.map.repeat.set(9 / 1.6, 6.6 / 1.6); fl.map.needsUpdate = true;
  fl.roughnessMap = M.oakFloor.roughnessMap.clone(); fl.roughnessMap.repeat.copy(fl.map.repeat); fl.roughnessMap.needsUpdate = true;
  fl.color = new THREE.Color(0.86, 0.78, 0.7); fl.clearcoat = 0.45; fl.clearcoatRoughness = 0.18;
  add(g, rbox(W1 - W0 + T, 0.04, D1 - D0 + T, 0.01, 2), fl, (W0 - T + W1) / 2, -0.02, (D0 - T + D1) / 2).name = 'floor';

  // ---------------- walls (cut-away): left wall with two windows, back wall with the kitchen door
  const winZ = [-1.15, 1.75], winW = 1.25, sill = 0.85, wTop = 2.55;
  const wallSeg = (mat, x0, x1, y0, y1, z0, z1) => { if (x1 - x0 > 1e-3 && y1 - y0 > 1e-3 && z1 - z0 > 1e-3) add(g, rbox(x1 - x0, y1 - y0, z1 - z0, 0.004, 1), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); };
  // left wall core (plaster) with window holes
  { const x0 = W0 - T, x1 = W0; let z = D0 - T;
    for (const wz of winZ) { wallSeg(R.plaster, x0, x1, 0, H, z, wz - winW / 2); wallSeg(R.plaster, x0, x1, 0, sill, wz - winW / 2, wz + winW / 2); wallSeg(R.plaster, x0, x1, wTop, H, wz - winW / 2, wz + winW / 2); z = wz + winW / 2; }
    wallSeg(R.plaster, x0, x1, 0, H, z, D1); }
  // back wall core with the kitchen door hole (x 2.6 .. 3.6, h 2.25)
  const doorX = 3.15, doorW = 1.0, doorH = 2.25;
  wallSeg(R.plaster, W0, doorX - doorW / 2, 0, H, D0 - T, D0); wallSeg(R.plaster, doorX + doorW / 2, W1, 0, H, D0 - T, D0); wallSeg(R.plaster, doorX - doorW / 2, doorX + doorW / 2, doorH, H, D0 - T, D0);
  // exposed brick behind the bar (back wall, x -4.5 .. 0.4)
  add(g, rbox(4.9, H - 1.05, 0.02, 0.002, 1), R.brick, W0 + 2.45, 1.05 + (H - 1.05) / 2, D0 + 0.011).material.map.repeat.set(4.9 / 1.6, (H - 1.05) / 0.6);
  // wainscot (green panelling with raised frames) + walnut cap rail + skirting, on both walls
  const wains = (along, a0, a1, skip = []) => {
    const hW = 1.05;
    for (let a = a0; a < a1 - 0.05;) {
      let b = Math.min(a1, a + 0.9); const sk = skip.find((s) => b > s[0] && a < s[1]);
      if (sk) { if (a < sk[0] - 0.05) b = sk[0]; else { a = sk[1]; continue; } }
      const c = (a + b) / 2, L = b - a;
      if (along === 'x') { add(g, rbox(L, hW, 0.025, 0.003, 1), R.green, c, hW / 2, D0 + 0.0125); add(g, rbox(L - 0.14, hW - 0.32, 0.02, 0.01, 2), R.greenDeep, c, hW / 2 + 0.03, D0 + 0.03); }
      else { add(g, rbox(0.025, hW, L, 0.003, 1), R.green, W0 + 0.0125, hW / 2, c); add(g, rbox(0.02, hW - 0.32, L - 0.14, 0.01, 2), R.greenDeep, W0 + 0.03, hW / 2 + 0.03, c); }
      a = b;
    }
    if (along === 'x') { add(g, rbox(a1 - a0, 0.05, 0.06, 0.01, 2), M.walnut, (a0 + a1) / 2, 1.075, D0 + 0.03); add(g, rbox(a1 - a0, 0.12, 0.035, 0.004, 1), M.walnut, (a0 + a1) / 2, 0.06, D0 + 0.03); }
    else { add(g, rbox(0.06, 0.05, a1 - a0, 0.01, 2), M.walnut, W0 + 0.03, 1.075, (a0 + a1) / 2); add(g, rbox(0.035, 0.12, a1 - a0, 0.004, 1), M.walnut, W0 + 0.03, 0.06, (a0 + a1) / 2); }
  };
  wains('z', D0, D1, winZ.map((z) => [z - winW / 2 - 0.02, z + winW / 2 + 0.02]));
  wains('x', 0.4, W1, [[doorX - doorW / 2 - 0.1, doorX + doorW / 2 + 0.1]]);
  // wall cap trims (the cut edge catches the light)
  add(g, rbox(T + 0.04, 0.05, D1 - D0 + T + 0.04, 0.012, 2), M.walnut, W0 - T / 2, H + 0.025, (D0 - T + D1) / 2);
  add(g, rbox(W1 - W0 + T + 0.04, 0.05, T + 0.04, 0.012, 2), M.walnut, (W0 - T + W1) / 2, H + 0.025, D0 - T / 2);
  // crown moulding inside
  add(g, rbox(0.07, 0.07, D1 - D0, 0.02, 2), R.plasterDark, W0 + 0.035, H - 0.035, 0);
  add(g, rbox(W1 - W0, 0.07, 0.07, 0.02, 2), R.plasterDark, 0, H - 0.035, D0 + 0.035);

  // ---------------- windows (left wall)
  for (const wz of winZ) {
    const wf = new THREE.Group(); wf.position.set(W0 - T / 2, 0, wz); g.add(wf);
    const fr = R.iron, yc = (sill + wTop) / 2, hh = wTop - sill;
    add(wf, rbox(T + 0.03, 0.05, winW, 0.008, 2), fr, 0, wTop - 0.025, 0); add(wf, rbox(T + 0.03, 0.05, winW, 0.008, 2), fr, 0, sill + 0.025, 0);
    add(wf, rbox(T + 0.03, hh, 0.05, 0.008, 2), fr, 0, yc, -winW / 2 + 0.025); add(wf, rbox(T + 0.03, hh, 0.05, 0.008, 2), fr, 0, yc, winW / 2 - 0.025);
    for (const f of [1 / 3, 2 / 3]) add(wf, rbox(0.04, 0.025, winW - 0.06, 0.004, 1), fr, 0.02, sill + hh * f, 0);
    add(wf, rbox(0.04, hh - 0.06, 0.025, 0.004, 1), fr, 0.02, yc, 0);
    add(wf, rbox(0.3, 0.035, winW + 0.16, 0.008, 2), R.marble, 0.12, sill - 0.0175, 0);                 // sill
    const gl = add(wf, new THREE.PlaneGeometry(winW - 0.08, hh - 0.08), M.windowGlass, 0, yc, 0, 0, Math.PI / 2, 0); gl.castShadow = false; gl.userData.noAO = true;
    const sky = add(wf, new THREE.PlaneGeometry(winW + 0.3, hh + 0.3), R.sky, -0.16, yc, 0, 0, Math.PI / 2, 0); sky.castShadow = false; sky.receiveShadow = false; sky.userData.noAO = true;
    // a small plant on the sill
    const pl = plant(M, { seed: 11 + Math.round(wz * 10), h: 0.3, potR: 0.07, potH: 0.11, stems: 5, leafLen: 0.08, leafW: 0.04, potColor: 0xb8673f });
    pl.position.set(0.12, sill, -winW / 2 + 0.2); wf.add(pl); anim.push((t) => pl.userData.update(t));
  }
  // sconce between the windows
  { const s = sconce(R); s.position.set(W0 + 0.005, 1.85, (winZ[0] + winZ[1]) / 2); s.rotation.y = Math.PI / 2; g.add(s); }

  // ---------------- the bar: counter (walnut panels, marble top, brass foot rail), back bar, shelves of bottles
  const bx0 = -4.35, bx1 = -0.35, bzF = -1.55, bzB = -2.17, bH = 1.08;
  const bc = (bx0 + bx1) / 2, bl = bx1 - bx0;
  add(g, rbox(bl, bH - 0.12, bzF - bzB - 0.06, 0.01, 2), M.walnut, bc, (bH - 0.12) / 2 + 0.08, (bzF + bzB) / 2 - 0.02);
  add(g, rbox(bl - 0.04, 0.08, bzF - bzB - 0.16, 0.006, 1), R.iron, bc, 0.04, (bzF + bzB) / 2 - 0.05);              // kick recess
  for (let k = 0; k < 6; k++) {                                                                                          // front panels
    const x = bx0 + bl * (k + 0.5) / 6;
    add(g, rbox(bl / 6 - 0.08, 0.62, 0.03, 0.012, 2), R.greenDeep, x, 0.53, bzF - 0.015);
    add(g, rbox(bl / 6 - 0.16, 0.5, 0.02, 0.006, 2), M.walnut, x, 0.53, bzF + 0.002);
  }
  add(g, rbox(bl + 0.02, 0.06, 0.05, 0.01, 2), M.walnut, bc, 0.9, bzF - 0.005);
  add(g, rbox(bl + 0.18, 0.055, bzF - bzB + 0.16, 0.012, 3), R.marble, bc, bH - 0.0275, (bzF + bzB) / 2 + 0.04).name = 'barTop';
  add(g, rbox(bl + 0.2, 0.018, 0.02, 0.004, 1), R.brass, bc, bH - 0.064, bzF + 0.115);
  // brass foot rail + brackets
  add(g, cyl(0.022, 0.022, bl - 0.1, 24), R.brass, bc, 0.2, bzF + 0.17, 0, 0, Math.PI / 2);
  for (let k = 0; k < 5; k++) { const x = bx0 + 0.15 + (bl - 0.3) * k / 4; add(g, rbox(0.03, 0.03, 0.18, 0.008, 2), R.brass, x, 0.2, bzF + 0.085); }
  // beer taps (chrome column, three handles)
  { const tp = new THREE.Group(); tp.position.set(-2.35, bH, -1.82); g.add(tp);
    add(tp, cyl(0.05, 0.06, 0.04, 24), M.chrome, 0, 0.02, 0); add(tp, cyl(0.03, 0.03, 0.34, 20), M.chrome, 0, 0.19, 0);
    add(tp, rbox(0.34, 0.06, 0.06, 0.02, 3), M.chrome, 0, 0.36, 0);
    for (const x of [-0.11, 0, 0.11]) { add(tp, cyl(0.009, 0.009, 0.08, 10), M.chrome, x, 0.31, 0.04, 0.5); add(tp, rbox(0.022, 0.13, 0.022, 0.008, 2), x === 0 ? R.brass : M.walnut, x, 0.44, 0.02); }
    add(tp, rbox(0.42, 0.015, 0.12, 0.004, 1), R.iron, 0, 0.0075, 0.06); }
  // bar-top dressing: glasses, a cocktail shaker, a bowl of lemons
  { const p1 = pint(R); p1.position.set(-3.45, bH, -1.72); g.add(p1); const p2 = pint(R); p2.position.set(-1.05, bH, -1.7); g.add(p2);
    const w1 = wineGlass(R); w1.position.set(-0.75, bH, -1.78); g.add(w1);
    add(g, lathe([[0, 0], [0.04, 0], [0.045, 0.12], [0.035, 0.16], [0.03, 0.19], [0.012, 0.21], [0, 0.215]], 28), M.chrome, -1.7, bH, -1.95);
    add(g, lathe([[0, 0], [0.06, 0], [0.11, 0.05], [0.12, 0.07], [0.115, 0.07], [0.105, 0.052], [0.055, 0.008], [0, 0.008]], 36), M.ceramic(0xe9e4da), -4.0, bH, -1.9);
    for (let k = 0; k < 4; k++) { const l = add(g, new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xf2cf3a, roughness: 0.45, clearcoat: 0.6 }), -4.0 + Math.cos(k * 1.7) * 0.05, bH + 0.045 + (k > 2 ? 0.03 : 0), -1.9 + Math.sin(k * 1.7) * 0.05); l.scale.set(1, 0.85, 1.2); } }
  // back bar: cabinet + shelves + bottles + warm LED strips + mirror
  const bbx0 = -4.4, bbx1 = -0.45, bbZ = D0 + 0.24, bbl = bbx1 - bbx0, bbc = (bbx0 + bbx1) / 2;
  add(g, rbox(bbl, 0.92, 0.44, 0.01, 2), M.walnut, bbc, 0.46, D0 + 0.22);
  for (let k = 0; k < 5; k++) add(g, rbox(bbl / 5 - 0.04, 0.7, 0.02, 0.01, 2), R.greenDeep, bbx0 + bbl * (k + 0.5) / 5, 0.46, D0 + 0.445);
  for (let k = 0; k < 5; k++) add(g, cyl(0.008, 0.008, 0.12, 8), R.brass, bbx0 + bbl * (k + 0.5) / 5 + 0.25, 0.62, D0 + 0.47, 0, 0, Math.PI / 2);
  add(g, rbox(bbl + 0.06, 0.04, 0.5, 0.008, 2), R.marble, bbc, 0.94, D0 + 0.24);
  add(g, rbox(bbl - 0.2, 1.28, 0.01, 0.002, 1), new THREE.MeshPhysicalMaterial({ color: 0x9aa3a8, metalness: 1, roughness: 0.06 }), bbc, 1.68, D0 + 0.03);   // mirror
  const shelfY = [1.32, 1.72, 2.12];
  const bottleKinds = ['wine', 'spirit', 'gin', 'squat'];
  let bi = 0;
  for (const y of shelfY) {
    add(g, rbox(bbl - 0.1, 0.04, 0.26, 0.008, 2), M.oak, bbc, y, D0 + 0.15);
    const led = add(g, rbox(bbl - 0.16, 0.008, 0.012, 0.002, 1), R.led, bbc, y - 0.025, D0 + 0.26); led.castShadow = false; led.userData.noAO = true;
    for (let k = 0; k < 7; k++) add(g, rbox(0.025, 0.1, 0.2, 0.004, 1), R.brass, bbx0 + 0.15 + (bbl - 0.3) * k / 6, y - 0.07, D0 + 0.12);
    const n = 15; const RR = rng(Math.round(y * 100));
    for (let k = 0; k < n; k++) {
      const x = bbx0 + 0.2 + (bbl - 0.4) * (k + RR() * 0.3) / n;
      const b = bottle(R, bottleKinds[(bi + Math.floor(RR() * 3)) % 4], bi++); b.position.set(x, y + 0.02, D0 + 0.16 + (RR() - 0.5) * 0.06); b.rotation.y = RR() * 6; g.add(b);
    }
    const sl = new THREE.PointLight(0xffb067, 1.4, 1.8, 2); sl.position.set(bbc, y - 0.06, D0 + 0.4); g.add(sl);
  }
  // espresso machine on the back bar
  { const em = new THREE.Group(); em.position.set(-1.1, 0.96, D0 + 0.26); g.add(em);
    add(em, rbox(0.55, 0.38, 0.4, 0.03, 3), M.chrome, 0, 0.19, 0); add(em, rbox(0.56, 0.06, 0.41, 0.02, 3), R.iron, 0, 0.4, 0);
    for (const x of [-0.14, 0.14]) { add(em, cyl(0.035, 0.03, 0.05, 20), R.iron, x, 0.16, 0.22); add(em, rbox(0.025, 0.025, 0.14, 0.008, 2), M.walnut, x, 0.18, 0.31); }
    for (const x of [-0.18, 0, 0.18]) { add(em, cyl(0.035, 0.035, 0.012, 24), R.iron, x, 0.32, 0.205, Math.PI / 2); add(em, cyl(0.028, 0.028, 0.004, 24), M.ceramic(0xf3efe6), x, 0.32, 0.212, Math.PI / 2); }
    for (const x of [-0.12, 0.12]) add(em, lathe([[0, 0], [0.03, 0], [0.034, 0.06], [0.031, 0.06], [0.027, 0.004], [0, 0.004]], 20), M.ceramic(0xf3efe6), x, 0.0, 0.2); }
  // bar stools
  const stoolX = [-3.85, -3.1, -2.35, -1.6, -0.85], stoolZ = -1.12;
  const stools = stoolX.map((x) => { const s = barStool(R, M); s.position.set(x, 0, stoolZ); g.add(s); return s; });
  // pendant lamps over the bar
  const pendants = [];
  for (const x of [-3.55, -2.35, -1.15]) { const p = pendant(R, M, 0.95); p.position.set(x, H, -1.86); g.add(p); pendants.push(p); }

  // ---------------- back-right: kitchen door with a lit porthole, chalkboard, pictures, barrels, host stand
  { const d = new THREE.Group(); d.position.set(doorX, 0, D0 - T / 2); g.add(d);
    add(d, rbox(doorW + 0.14, 0.07, T + 0.06, 0.01, 2), M.walnut, 0, doorH + 0.035, 0);
    for (const s of [-1, 1]) add(d, rbox(0.07, doorH, T + 0.06, 0.01, 2), M.walnut, s * (doorW / 2 + 0.035), doorH / 2, 0);
    const leaf = add(d, rbox(doorW - 0.02, doorH - 0.02, 0.05, 0.01, 2), R.green, 0, doorH / 2, 0.02);
    add(d, new THREE.TorusGeometry(0.16, 0.025, 12, 40), R.brass, 0, 1.55, 0.05);
    const ph = add(d, new THREE.CircleGeometry(0.15, 40), R.porthole, 0, 1.55, 0.046); ph.castShadow = false; ph.userData.noAO = true;
    add(d, rbox(0.5, 0.25, 0.012, 0.004, 1), R.brass, 0, 0.32, 0.05);   // kick plate
    const kl = new THREE.PointLight(0xffd2a0, 1.2, 2.2, 2); kl.position.set(0, 1.5, 0.4); d.add(kl); }
  { const cb = new THREE.Group(); cb.position.set(1.55, 1.85, D0 + 0.005); g.add(cb);
    add(cb, rbox(1.1, 0.84, 0.04, 0.008, 2), M.walnut, 0, 0, 0.02); add(cb, new THREE.PlaneGeometry(1.0, 0.74), R.slate, 0, 0, 0.041).castShadow = false; }
  { const a1 = frameArt(R, M, R.art1, 0.42, 0.52); a1.position.set(4.05, 1.85, D0 + 0.005); g.add(a1);
    const a2 = frameArt(R, M, R.art2, 0.5, 0.62); a2.position.set(W0 + 0.005, 1.8, 0.3); a2.rotation.y = Math.PI / 2; g.add(a2);
    const a3 = frameArt(R, M, R.art3, 0.36, 0.44); a3.position.set(W0 + 0.005, 1.95, 2.9); a3.rotation.y = Math.PI / 2; g.add(a3); }
  { const s2 = sconce(R); s2.position.set(0.75, 1.9, D0 + 0.01); g.add(s2); const s3 = sconce(R); s3.position.set(2.35, 1.9, D0 + 0.01); g.add(s3); }
  { const b1 = barrel(R, M); b1.position.set(4.05, 0, -2.75); g.add(b1); const b2 = barrel(R, M, 0.8); b2.position.set(3.95, 0, -2.0); b2.scale.setScalar(0.9); g.add(b2);
    const b3 = barrel(R, M, 0.9); b3.rotation.z = Math.PI / 2; b3.position.set(0.95, 0.36, -2.95); b3.scale.setScalar(0.72);
    const cr = new THREE.Group(); cr.add(b3); g.add(cr); for (const x of [0.62, 1.28]) add(g, rbox(0.06, 0.14, 0.5, 0.01, 2), M.walnut, x, 0.07, -2.95);
    const pl = plant(M, { seed: 41, h: 0.55, potR: 0.1, potH: 0.16, stems: 6 }); pl.position.set(4.05, 0.95, -2.75); g.add(pl); anim.push((t) => pl.userData.update(t)); }
  { const hs = new THREE.Group(); hs.position.set(3.85, 0, 2.55); hs.rotation.y = -0.6; g.add(hs);
    add(hs, rbox(0.55, 1.05, 0.4, 0.02, 3), M.walnut, 0, 0.525, 0); add(hs, rbox(0.6, 0.04, 0.46, 0.01, 2), R.marble, 0, 1.07, 0);
    add(hs, rbox(0.42, 0.7, 0.02, 0.01, 2), R.greenDeep, 0, 0.52, 0.205); add(hs, rbox(0.3, 0.015, 0.22, 0.004, 1), R.iron, 0, 1.1, 0.02).rotation.x = -0.15; }
  // the right-hand plant sits by the host stand: the staff aisle along the right edge stays clear of it (a tray on the left hand)
  const PLANTS = [[-4.05, 2.95, 51, 1.1], [4.15, 3.0, 52, 1.2], [-0.15, -2.95, 53, 0.9]];
  for (const [x, z, s, h] of PLANTS) {
    const pl = plant(M, { seed: s, h, potR: 0.17, potH: 0.36, stems: 8, leafLen: 0.2, leafW: 0.1, potMat: R.iron }); pl.position.set(x, 0, z); g.add(pl); anim.push((t) => pl.userData.update(t));
  }

  // ---------------- dining: tables, chairs, settings
  const dock = o.dock || [-2.3, 2.15];
  const TABLES = [
    { id: 'T1', kind: 'round', x: -3.45, z: 0.15, seats: [[-0.15, 1], [Math.PI - 0.15, 1]] },
    { id: 'T2', kind: 'square', x: -1.35, z: 0.25, w: 0.85, d: 0.85, seats: [[0, 1], [Math.PI / 2, 1], [Math.PI, 1], [-Math.PI / 2, 0]] },
    { id: 'T3', kind: 'round', x: 0.95, z: -0.2, seats: [[Math.PI / 2 + 0.2, 1], [-Math.PI / 2 + 0.2, 1]] },
    { id: 'T4', kind: 'rect', x: dock[0], z: dock[1], w: 1.9, d: 0.9, seats: [[0, 1, -0.5], [0, 1, 0.5], [Math.PI, 1, -0.5], [Math.PI, 0, 0.5]], dock: true },
    { id: 'T5', kind: 'square', x: 0.75, z: 2.1, w: 0.8, d: 0.8, seats: [[0, 1], [Math.PI, 1]] },
    { id: 'T6', kind: 'round', x: 2.75, z: 0.65, seats: [[0.4, 1], [0.4 + Math.PI, 0]] },
  ];
  const seated = []; // {table, angle, x, z, rotY, chair, plate}
  const chairsAll = [];
  let fi = 0;
  for (const tb of TABLES) {
    const t = tb.kind === 'round' ? tableRound(R, M) : tableRect(R, M, tb.w, tb.d, tb.kind === 'rect' ? 'oak' : 'walnut');
    t.position.set(tb.x, 0, tb.z); g.add(t); tb.group = t;
    const top = new THREE.Group(); top.position.set(tb.x, 0.75, tb.z); g.add(top);
    // candle in the centre (the long table: off-centre, its middle stays clear for the lease)
    const cd = candle(R, M); cd.position.set(tb.dock ? 0.62 : 0, 0, tb.dock ? 0.0 : 0); top.add(cd);
    anim.push((T) => { const f = 0.85 + 0.15 * Math.sin(T * 13 + fi * 2.1) * Math.sin(T * 7.3 + fi); cd.userData.flame.scale.set(0.8, 2.2 * f, 0.8); cd.userData.light.intensity = 0.55 * f; });
    if (tb.dock) { const r = add(top, rbox(1.5, 0.004, 0.34, 0.002, 1), R.runner, 0, 0.002, 0); r.castShadow = false; }   // a linen runner
    for (const [ang, occ, off] of tb.seats) {
      const rad = tb.kind === 'round' ? 0.58 : (Math.abs(Math.sin(ang)) > 0.5 ? tb.w / 2 + 0.17 : tb.d / 2 + 0.17);
      const dx = Math.sin(ang), dz = Math.cos(ang);
      const ox = off ? off : 0;                                         // along-table offset (long table)
      const cx = tb.x + dx * rad + (Math.abs(dz) > 0.5 ? ox : 0), cz = tb.z + dz * rad + (Math.abs(dx) > 0.5 ? ox : 0);
      const ch = bistroChair(R, M, (fi % 2) ? R.leatherG : R.leatherR); ch.position.set(cx, 0, cz); ch.rotation.y = ang + Math.PI; g.add(ch);
      chairsAll.push([cx, cz]);
      // the place setting, toward the sitter
      const px = dx * (tb.kind === 'round' ? 0.27 : rad - 0.4) + (Math.abs(dz) > 0.5 ? ox : 0), pz = dz * (tb.kind === 'round' ? 0.27 : rad - 0.4) + (Math.abs(dx) > 0.5 ? ox : 0);
      const pl = plate(M, occ ? foods[fi % foods.length] : null); pl.position.set(px, 0, pz); top.add(pl);
      if (occ && fi % 3 === 0) { const st = steam({ seed: fi * 1.7, steamAmt: 0.26 }); st.position.set(0, 0.02, 0); st.scale.setScalar(1.6); pl.add(st); anim.push((T) => st.userData.update(T)); }
      cutlery(M, pl, 0, 0, Math.atan2(dx, dz));
      const wg = wineGlass(R, occ && fi % 3 !== 1); wg.position.set(px + dz * 0.17 - dx * 0.08, 0, pz - dx * 0.17 - dz * 0.08); top.add(wg);
      if (occ) seated.push({ tb, ang, x: cx, z: cz, rotY: ang + Math.PI, plate: V(tb.x + px, 0.77, tb.z + pz), glass: V(tb.x + px + dz * 0.17 - dx * 0.08, 0.8, tb.z + pz - dx * 0.17 - dz * 0.08), i: fi });
      fi++;
    }
  }
  const dockPoint = V(dock[0], 0.75, dock[1]);


  // ================= THE CAST (people2.js, the house style 'clay'): guests seated ON their chairs (knees under the table), staff on
  // nav.js routes around every table, chair, stool, the bar, the barrels and each other; IK targets in each person's own frame
  {
    const style = o.style || P2.HOUSE_STYLE; await P2.ready(style);
    const CL = P2.CLOTH, SK = P2.SKIN, HR = P2.HAIR;
    const tops = [CL.terracotta, CL.navy, CL.sage, CL.cream, CL.plum, CL.mustard, CL.slate, CL.burgundy, CL.teal, CL.olive, CL.camel, CL.rust, CL.denim, CL.khaki];
    const spec = (i) => { const c = Object.assign({}, P2.CAST[i % P2.CAST.length]); if (i >= P2.CAST.length) { c.top = tops[(i * 5) % tops.length]; c.skin = SK[(i * 2 + 1) % SK.length]; } return c; };
    const people = [];
    const SEATED_R = 0.35;   // a seated person's shoulder radius: an obstacle for walkers and for what they carry
    const fork = () => { const f = new THREE.Group(); add(f, rbox(0.012, 0.14, 0.006, 0.003, 1), M.chrome, 0, -0.05, 0); return f; };
    seated.forEach((s, k) => { const c = P2.character(style, Object.assign({ seed: 17 + k * 7 }, spec(k))); g.add(c.root); c.hold('R', fork(), [0, -0.07, 0.02]); people.push({ c, role: 'guest', s, k, seed: 17 + k * 7 }); });
    const barG = [[stools[1], spec(13), 5], [stools[3], spec(14), 9]].map(([st, sp, sd]) => { const c = P2.character(style, Object.assign({ seed: sd }, sp)); g.add(c.root); const e = { c, role: 'bar', st, seed: sd }; people.push(e); return e; });
    const staff = (sp, sd) => { const c = P2.character(style, Object.assign({ seed: sd }, sp)); g.add(c.root); return c; };
    const waiter = staff({ sex: 'm', skin: SK[3], hair: HR.black, hairStyle: 'short', top: '#ebe8e1', bottom: '#25262a', shoes: '#1d1d1f' }, 2);
    const waitress = staff({ sex: 'f', skin: SK[1], hair: HR.auburn, hairStyle: 'bun', top: '#ebe8e1', bottom: '#25262a', skirt: true, shoes: '#1d1d1f' }, 4);
    const bartender = staff({ sex: 'm', skin: SK[4], hair: HR.dark, hairStyle: 'quiff', top: '#25262a', bottom: '#25262a', shoes: '#1d1d1f' }, 3);
    const tray = new THREE.Group(); g.add(tray);
    add(tray, cyl(0.2, 0.19, 0.015, 40), M.chrome, 0, 0, 0); add(tray, new THREE.TorusGeometry(0.195, 0.006, 8, 40), M.chrome, 0, 0.008, 0, Math.PI / 2);
    { const a = pint(R); a.position.set(-0.07, 0.008, 0.02); tray.add(a); const b = wineGlass(R); b.position.set(0.08, 0.008, -0.03); tray.add(b); const c = wineGlass(R); c.position.set(0.03, 0.008, 0.09); tray.add(c); }
    waiter.attach('tray', tray);
    const pL = plate(M, foods[0]), pR = plate(M, foods[2]); g.add(pL); g.add(pR); waitress.attach('plateL', pL); waitress.attach('plateR', pR);
    const bGlass = pint(R); bartender.hold('L', bGlass, [0.0, -0.09, 0.03]);
    // ---- the floor footprints
    const rad = Math.max(waiter.radius, waitress.radius);
    const nav = new Nav({ bounds: [W0, D0, W1, D1], radius: rad, margin: 0.025 });
    nav.seg(W0 - T / 2, D0, W0 - T / 2, D1, T, 'wall').seg(W0, D0 - T / 2, W1, D0 - T / 2, T, 'wall').seg(W1, D0, W1, D1, 0.04, 'edge', 0.1).seg(W0, D1, W1, D1, 0.04, 'edge', 0.1);
    nav.box(bc, (bzF + bzB) / 2 + 0.04, bl + 0.2, (bzF - bzB) + 0.18, 0, 'bar', bH).box(bbc, D0 + 0.22, bbl + 0.06, 0.5, 0, 'backbar', 2.4);
    for (const st of stools) nav.circle(st.position.x, st.position.z, 0.2, 'stool', 0.8);
    for (const tb of TABLES) { if (tb.kind === 'round') nav.circle(tb.x, tb.z, 0.42, 'table', 0.8); else nav.box(tb.x, tb.z, tb.w, tb.d, 0, 'table', 0.8); }
    for (const [cx, cz] of chairsAll) nav.circle(cx, cz, 0.24, 'chair', 0.95);
    nav.circle(4.05, -2.75, 0.37, 'barrel', 1.5).circle(3.95, -2.0, 0.33, 'barrel', 0.8).box(0.95, -2.95, 0.95, 0.55, 0, 'barrel', 0.7);
    for (const [x, z] of PLANTS) nav.circle(x, z, 0.26, 'plant', 1.2);
    nav.box(3.85, 2.55, 0.6, 0.46, -0.6, 'host', 1.1);
    // seated people steer the staff (QC v3: a tray went through a seated guest): shoulders SEATED_R + the carried items' reach beyond
    // the walker's own radius (tray ~0.49 m, plates ~0.47 m from the centre). Height 0.01: these padded circles steer BODIES; held
    // items are tested against the people themselves (movers, r = SEATED_R)
    const ITEM_PAD = o.itemPad ?? 0.21;
    for (const s of seated) nav.circle(s.x, s.z, SEATED_R + ITEM_PAD, 'guest', 0.01);
    for (const e of barG) nav.circle(e.st.position.x, e.st.position.z + 0.03, SEATED_R + ITEM_PAD, 'guest', 0.01);
    nav.build();
    const BT = [-2.85, -2.6];   // the bartender (between the back bar and the counter)
    // the staff SERVE tables from the kitchen door and walk back (nav.shuttle: eased stops, a turn on the spot, a hold at each end).
    // The lanes run where a body + its tray / plates clear every table, chair, stool, barrel, plant and seated person: with the
    // default layout that is the right-hand aisle (waiter -> between T5 and T6) and the back aisle (waitress -> T3). o.waiterLane /
    // o.waitressLane / o.waiterT0 / o.waitressT0 override them (route() throws on a waypoint inside a footprint).
    const LANE_W = o.waiterLane || [[3.05, -2.62], [3.85, -0.6], [3.75, 1.75], [2.15, 1.75]];
    const LANE_S = o.waitressLane || [[3.0, -2.6], [1.6, -1.35], [0.45, -1.25]];
    const lane = (wps) => [nav.route(wps, { turn: 0.6 }), nav.route([...wps].reverse(), { turn: 0.6 })];
    const [rW, rWb] = lane(LANE_W), [rS, rSb] = lane(LANE_S);
    // equal periods (the waitress makes n trips per waiter trip) so one clear period is clear for ANY beat length; her phase is the
    // one (of 48) that keeps the two furthest apart over that period
    const VW = 0.85, VS = 0.8, HW = 2.2, TW0 = o.waiterT0 ?? -3.0;
    const legT = (R, v) => R.length / v + Math.min(0.45, R.length / v / 2);
    const perW = legT(rW, VW) + legT(rWb, VW) + 2 * HW, legsS = legT(rS, VS) + legT(rSb, VS);
    const nS = Math.max(1, Math.floor(perW / (legsS + 2 * 1.2))), HS = (perW / nS - legsS) / 2;
    let sep = -1, TS0 = 0;
    for (let k = 0; k < 48; k++) { const ph = perW * k / 48; let m = Infinity;
      for (let i = 0; i < 400; i++) { const t = perW * i / 400, p = shuttle(t, TW0, VW, rW, rWb, { hold: HW }), q = shuttle(t, ph, VS, rS, rSb, { hold: HS }); m = Math.min(m, Math.hypot(p.x - q.x, p.z - q.z)); }
      if (m > sep) { sep = m; TS0 = ph; } }
    if (o.waitressT0 != null) TS0 = o.waitressT0;
    function update(T) {
      for (const f of anim) f(T);
      for (const e of people) {
        const { c, seed } = e;
        if (e.role === 'guest') {
          const s = e.s; const R2 = (n) => hash(n, seed); const per = 4.2 + R2(1) * 2.2, ph = R2(2) * per, u = ((T + ph) % per) / per, mode = seed % 3;
          const fwd = V(Math.sin(s.rotY), 0, Math.cos(s.rotY)), side = V(Math.cos(s.rotY), 0, -Math.sin(s.rotY));
          const edgeR = s.plate.clone().add(side.clone().multiplyScalar(-0.1)).add(fwd.clone().multiplyScalar(-0.1)).add(V(0, 0.05, 0));
          const edgeL = s.plate.clone().add(side.clone().multiplyScalar(0.12)).add(fwd.clone().multiplyScalar(-0.12)).add(V(0, 0.03, 0));
          let k = 0, base = edgeR;
          if (mode === 0) k = smooth((u - 0.35) / 0.18) * (1 - smooth((u - 0.62) / 0.2));
          else if (mode === 1) { k = smooth((u - 0.5) / 0.2) * (1 - smooth((u - 0.78) / 0.18)); base = s.glass.clone().add(V(0, 0.06, 0)); }
          const talkLift = mode === 2 ? 0.08 * (0.5 + 0.5 * Math.sin(T * 1.7 + seed)) : 0;
          const partner = people.find((q) => q !== e && q.role === 'guest' && q.s.tb === s.tb);
          c.pose(T, { mode: 'sit', pos: [s.x, 0, s.z], rotY: s.rotY, seat: 0.46, look: partner && ((T + ph) % 9) < 6 ? V(partner.s.x, 1.1, partner.s.z) : s.plate, lookW: 0.75,
            reach: [{ side: 'R', target: (q) => base.clone().add(V(0, talkLift, 0)).lerp(q.mouth(), k * 0.85), f: V(0, 0.2, 1), p: V(0.3, -1, 0) },
                    { side: 'L', target: edgeL, f: V(0.1, -0.1, 1), p: V(0, -1, 0) }] });
        } else if (e.role === 'bar') {
          const st = e.st.position; const u = ((T + seed) % 6) / 6, k = smooth((u - 0.45) / 0.15) * (1 - smooth((u - 0.72) / 0.15));
          c.pose(T, { mode: 'sit', pos: [st.x, 0, st.z + 0.03], rotY: Math.PI, seat: 0.76,
            look: e === barG[1] ? V(stools[1].position.x, 1.45, stoolZ) : V(BT[0], 1.5, BT[1]), lookW: 0.7,
            reach: [{ side: 'R', target: (q) => V(st.x - 0.1, bH + 0.08, -1.66).lerp(q.mouth(), k * 0.85), f: V(0, 0.4, 1), p: V(1, 0, 0) },
                    { side: 'L', target: V(st.x + 0.15, bH + 0.03, -1.66), f: V(0, -0.1, 1), p: V(0, -1, 0) }] });
        }
      }
      // the bartender: polishing a glass at his chest (both hands in his own frame), glancing at the bar guests
      const bx = BT[0] + 0.25 * Math.sin(T * 0.25), a = T * 5.0;
      bartender.pose(T, { mode: 'stand', pos: [bx, 0, BT[1]], rotY: 0.05, look: V(stools[1].position.x + 0.5 * Math.sin(T * 0.3), 1.45, stoolZ), lookW: 0.6,
        reach: [{ side: 'L', target: (q) => q.local(0.05, 1.12, 0.3), f: V(-0.3, 0.6, 1), p: V(-1, 0, 0) },
                { side: 'R', target: (q) => q.local(-0.09 + Math.cos(a) * 0.04, 1.14 + Math.sin(a) * 0.03, 0.3), f: V(0.4, 0.5, 1), p: V(1, 0, 0) }] });
      const aw = shuttle(T, TW0, VW, rW, rWb, { hold: HW });
      waiter.pose(T, { mode: 'walk', pos: [aw.x, 0, aw.z], rotY: aw.rotY, dist: aw.dist, gait: aw.gait, carry: 'tray', look: V(aw.x + Math.sin(aw.rotY) * 2, 1.5, aw.z + Math.cos(aw.rotY) * 2) });
      const as = shuttle(T, TS0, VS, rS, rSb, { hold: HS });
      waitress.pose(T, { mode: 'walk', pos: [as.x, 0, as.z], rotY: as.rotY, dist: as.dist, gait: as.gait, carry: 'plates', look: V(as.x + Math.sin(as.rotY) * 2, 1.4, as.z + Math.cos(as.rotY) * 2) });
    }
    // EVERY person is in the check (QC v3: the waiter's tray went through a seated guest): seated guests and bar guests are static
    // obstacles with their shoulder radius, held items carry their real radius and are tested against all of them
    const itemR = (pp) => pp.userData.navR ?? (pp.userData.navR = (() => { const b = new THREE.Box3().setFromObject(pp); return +(Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2).toFixed(3); })());
    const movers = () => [
      ...[['waiter', waiter], ['waitress', waitress]].map(([n, c]) => ({ name: n, x: c.root.position.x, z: c.root.position.z, r: c.radius, moving: true,
        items: Object.values(c.props).filter((pp) => pp.visible).map((pp) => ({ x: pp.position.x, z: pp.position.z, r: itemR(pp), h: pp.position.y })) })),
      { name: 'bartender', x: bartender.root.position.x, z: bartender.root.position.z, r: Math.max(0.3, bartender.radius), moving: false },
      ...barG.map((e, i) => ({ name: 'bar' + i, x: e.c.root.position.x, z: e.c.root.position.z, r: SEATED_R, moving: false })),
      ...people.filter((e) => e.role === 'guest').map((e) => ({ name: 'guest' + e.k, x: e.c.root.position.x, z: e.c.root.position.z, r: SEATED_R, moving: false }))];
    const all = [...people.map((e) => e.c), waiter, waitress, bartender];
    const arms = () => all.flatMap((c, i) => c.armMetrics().map((m) => Object.assign({ name: (people[i] ? people[i].role + i : ['waiter', 'waitress', 'bartender'][i - people.length]) }, m)));
    registerPeopleChecks('restaurant', { nav, movers, arms });
    const check = (t0, dur, fps = 50) => runCheck({ fps, dur, update: (t) => update(t0 + t), nav, movers, arms });
    update(0);
    return { group: g, update, dockPoint, people: all, tables: TABLES, materials: R, pendants, nav, check, routes: { waiter: rW, waitress: rS, waiterBack: rWb, waitressBack: rSb, period: perW, trips: nS, holds: [HW, HS], separation: sep } };
  }

}
