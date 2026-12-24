/* office.js - a self-hosting company as a detailed 3D cut-away diorama on the K3D kit (people: people2.js, house style clay).
   An open-plan office floor (desk clusters with monitors that show live UI, people typing, two colleagues walking with a coffee and
   a laptop) and, behind glass in the corner, the company's own server room: a raised floor, three 42U racks full of servers
   (drive bays, switch ports, GPU servers) with blinking LEDs, cable trays, a cooling unit, and a rack console that shows two
   marks of your choice (o.logos.left: drawn as is, o.logos.right: on a white tile) + live activity bars. A sysadmin works at the middle rack.
     import { buildOffice } from './assets/k3d/office.js';
     const O = await buildOffice(S, M, { logos: { left: imgA, right: imgB }, tOn: 1.8 });   // images: loaded HTMLImageElements
     S.scene.add(O.group); S.onLate((t) => O.update(t));    // a pure function of t, after the beat's own setters. O.anchors.console = the console screen centre (world)
   o: { logos: { left, right } (optional; omit for a console with the activity bars only), tOn (when the racks wake up),
        style ('clay' default | 'mannequin' | 'chibi'), deskH (0.75), lanes (two walker waypoint lists, see nav.js) }
   O.check(dur) = the per-frame walk / arm summary; registers 'walk:office' + 'arms:office' in the check3d registry.
   Units metres, Y up. Floor top y = 0; left wall inner face x = -5.5, back wall inner face z = -3.6. */
import * as THREE from 'three';
import { rbox, add, cyl, desk, monitor, keyboard, mouse, chair, plant, mug } from './props.js';
import { canvasTex, normalFromHeight, valueNoise, fbm } from './materials.js';
import { screenMaterial } from './screen.js';
import { rng, hash, clamp, ease, qt } from './util.js';
const smooth = (p) => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };   // 0..1 smoothstep (util.js smooth takes edges)
import * as P2 from './people2.js';
import { Nav, shuttle, runCheck, registerPeopleChecks } from './nav.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const U = 0.04445;
// canvas screens change content only on the 60 fps output grid (the full render blends 3 sub-frames per output frame; a change
// inside that window would ghost) - util.qt
const q50 = (t) => qt(t);                                                // (name kept from the 50 fps long-form kit)

function officeMaterials(M) {
  const P = (o) => new THREE.MeshPhysicalMaterial(o);
  const tileMap = canvasTex(512, 512, (g, w, h) => {      // raised-floor tiles (60 cm), some perforated
    g.fillStyle = '#9ea3aa'; g.fillRect(0, 0, w, h);
    const n = valueNoise(5);
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
      const x0 = tx * 256, y0 = ty * 256; g.fillStyle = (tx + ty) % 2 ? '#b4b8be' : '#aeb2b9'; g.fillRect(x0 + 3, y0 + 3, 250, 250);
      if ((tx + ty) % 2 === 0) { g.fillStyle = '#6d7279'; for (let r = 0; r < 14; r++) for (let c = 0; c < 14; c++) g.fillRect(x0 + 24 + c * 15, y0 + 24 + r * 15, 6, 6); }
      g.strokeStyle = 'rgba(40,44,50,.6)'; g.lineWidth = 4; g.strokeRect(x0 + 2, y0 + 2, 252, 252);
    }
  });
  const sky = canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5f8fcf'); gr.addColorStop(0.55, '#a9c9ec'); gr.addColorStop(0.85, '#e4eef8'); gr.addColorStop(1, '#f3f6fa');
    g.fillStyle = gr; g.fillRect(0, 0, w, h); const R = rng(3);
    for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(R() * w, 40 + R() * 120, 90 + R() * 120, 14 + R() * 12, 0, 0, 6.3); g.fill(); }
    for (const [layer, col, hmin, hmax] of [[0, 'rgba(150,170,195,.75)', 90, 230], [1, 'rgba(112,132,160,.9)', 60, 170]]) {
      let x = -20; while (x < w) { const bw = 40 + R() * 70, bh = hmin + R() * (hmax - hmin); g.fillStyle = col; g.fillRect(x, h - bh, bw, bh);
        g.fillStyle = layer ? 'rgba(220,232,246,.35)' : 'rgba(230,240,250,.25)'; for (let r = 0; r < bh / 16; r++) for (let c = 0; c < bw / 12; c++) if (R() > 0.35) g.fillRect(x + 4 + c * 12, h - bh + 8 + r * 16, 6, 8);
        x += bw + 6 + R() * 18; } }
  });
  return {
    wall: M.paint(0xe3e1dc), wallDark: M.paint(0x2b2f36), accentWall: M.paint(0x24364a),
    tiles: P({ map: tileMap, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.25, metalness: 0.1 }),
    rack: P({ color: 0x15161a, metalness: 0.55, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    face: P({ color: 0x2c2f35, metalness: 0.7, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.15 }),
    faceSilver: P({ color: 0xa9adb4, metalness: 1, roughness: 0.3, normalMap: M.textures.brushed, normalScale: new THREE.Vector2(0.15, 0.15) }),
    bay: P({ color: 0x0c0d0f, roughness: 0.6 }),
    grille: P({ color: 0x0e0f11, metalness: 0.6, roughness: 0.55 }),
    yellow: P({ color: 0xd9a400, roughness: 0.5, clearcoat: 0.3 }),
    sky: new THREE.MeshBasicMaterial({ map: sky, color: new THREE.Color(1.05, 1.05, 1.05) }),
    crac: P({ color: 0xd6d8db, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    whiteboard: P({ color: 0xf4f5f6, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }),
    azure: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.3, 2.4) }),
    cableB: P({ color: 0x2f6fd6, roughness: 0.5 }), cableY: P({ color: 0xe0b020, roughness: 0.5 }), cableK: P({ color: 0x1a1b1e, roughness: 0.6 }),
  };
}

/* a 42U rack, front +Z; units: [[u, kind]] from the bottom. Returns the group, the LED instances (updated per frame) and anchors. */
function rack(M, O, o = {}) {
  const g = new THREE.Group(); g.name = 'rack';
  const W = 0.6, D = 1.07, H = 2.0, uz = D / 2;
  // frame: posts, top + bottom, side panels with vent slots
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, rbox(0.045, H, 0.045, 0.006, 2), O.rack, sx * (W / 2 - 0.0225), H / 2, sz * (D / 2 - 0.0225));
  add(g, rbox(W, 0.05, D, 0.01, 2), O.rack, 0, H - 0.025, 0); add(g, rbox(W, 0.08, D, 0.01, 2), O.rack, 0, 0.04, 0);
  for (const sx of [-1, 1]) add(g, rbox(0.012, H - 0.14, D - 0.09, 0.004, 1), O.rack, sx * (W / 2 - 0.006), H / 2, 0);
  // top: vent grille + a roof fan ring
  add(g, rbox(W - 0.08, 0.006, D - 0.2, 0.002, 1), O.grille, 0, H + 0.002, 0);
  // casters/levellers
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, cyl(0.025, 0.025, 0.03, 16), M.rubber, sx * (W / 2 - 0.06), 0.0, sz * (D / 2 - 0.08));
  // rails with U holes (a thin strip each side, front)
  for (const sx of [-1, 1]) add(g, rbox(0.02, 42 * U, 0.004, 0.001, 1), M.steel, sx * (W / 2 - 0.05), 0.1 + 21 * U, uz - 0.03);
  const leds = [];   // {pos, kind, seed}
  const bays = [];
  let u = 0;
  const y0 = 0.1;
  for (const [n, kind] of o.units || []) {
    const h = n * U - 0.002, yc = y0 + (u + n / 2) * U, z = uz - 0.045;
    if (kind === 'blank') { add(g, rbox(0.48, h, 0.008, 0.002, 1), O.face, 0, yc, z); u += n; continue; }
    const face = kind === 'gpu' ? O.face : (kind === 'switch' ? O.faceSilver : O.face);
    add(g, rbox(0.5, h, 0.03, 0.004, 2), face, 0, yc, z);                                      // faceplate
    add(g, rbox(0.47, h - 0.004, 0.5, 0.004, 1), O.rack, 0, yc, z - 0.27);                      // chassis
    for (const sx of [-1, 1]) add(g, rbox(0.022, h * 0.7, 0.03, 0.006, 2), M.steel, sx * 0.22, yc, z + 0.02);   // handles
    if (kind === 'server') {   // 2U: 12 drive bays + status LEDs
      for (let k = 0; k < 12; k++) { const bx = -0.17 + (k % 6) * 0.062, by = yc + (k < 6 ? 0.02 : -0.02); bays.push([bx, by, z + 0.017]); leds.push({ p: [bx + 0.022, by + 0.012, z + 0.02], kind: 'disk', seed: leds.length }); }
      leds.push({ p: [0.19, yc + 0.025, z + 0.017], kind: 'power', seed: leds.length }); leds.push({ p: [0.19, yc + 0.008, z + 0.017], kind: 'net', seed: leds.length });
    } else if (kind === 'gpu') {   // 4U GPU server: big front grille + a row of status LEDs
      add(g, rbox(0.4, h - 0.04, 0.006, 0.002, 1), O.grille, -0.02, yc, z + 0.017);
      for (let k = 0; k < 8; k++) leds.push({ p: [-0.18 + k * 0.045, yc - h / 2 + 0.012, z + 0.02], kind: 'gpu', seed: leds.length });
      leds.push({ p: [0.21, yc + h / 2 - 0.02, z + 0.017], kind: 'power', seed: leds.length });
    } else if (kind === 'switch') {   // 1U switch: 2 rows of ports with link LEDs
      for (let k = 0; k < 24; k++) { const px = -0.2 + (k % 12) * 0.032, py = yc + (k < 12 ? 0.008 : -0.008); bays.push([px, py, z + 0.017, 'port']); leds.push({ p: [px + 0.008, py + 0.006, z + 0.02], kind: 'net', seed: leds.length }); }
    } else if (kind === 'nas') {
      for (let k = 0; k < 4; k++) { const bx = -0.15 + k * 0.1; bays.push([bx, yc, z + 0.017, 'big']); leds.push({ p: [bx + 0.03, yc + 0.03, z + 0.02], kind: 'disk', seed: leds.length }); }
    }
    u += n;
  }
  // drive bays (instanced)
  const bayG = rbox(0.055, 0.03, 0.008, 0.002, 1), portG = rbox(0.022, 0.012, 0.006, 0.001, 1), bigG = rbox(0.085, 0.14, 0.008, 0.003, 1);
  for (const [geo, sel] of [[bayG, (b) => !b[3]], [portG, (b) => b[3] === 'port'], [bigG, (b) => b[3] === 'big']]) {
    const list = bays.filter(sel); if (!list.length) continue;
    const im = new THREE.InstancedMesh(geo, O.bay, list.length); const m4 = new THREE.Matrix4();
    list.forEach((b, i) => { m4.makeTranslation(b[0], b[1], b[2]); im.setMatrixAt(i, m4); }); im.castShadow = false; im.receiveShadow = true; g.add(im);
  }
  // LEDs (instanced, per-instance colour, HDR)
  const ledG = rbox(0.006, 0.004, 0.003, 0.0012, 1);
  const lm = new THREE.InstancedMesh(ledG, M.ledInstanced(3.2), leds.length); lm.castShadow = false; lm.userData.noAO = true;
  const m4 = new THREE.Matrix4(); leds.forEach((l, i) => { m4.makeTranslation(...l.p); lm.setMatrixAt(i, m4); lm.setColorAt(i, new THREE.Color(0, 0, 0)); });
  g.add(lm);
  // a vertical cable bundle on the right side (blue + yellow patch leads)
  const cb = new THREE.Group(); g.add(cb);
  for (let k = 0; k < 5; k++) { const pts = [V(0.27, 1.95, uz - 0.08 - k * 0.01), V(0.275, 1.2, uz - 0.06 - k * 0.012), V(0.27, 0.4, uz - 0.08 - k * 0.01)];
    add(cb, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.006, 6), k % 2 ? O.cableB : O.cableY); }
  g.userData.leds = { mesh: lm, list: leds };
  g.userData.W = W; g.userData.D = D; g.userData.H = H;
  return g;
}

function ledColor(l, t, on, seed) {
  const c = new THREE.Color();
  const h = (k) => hash(Math.floor(t * k + l.seed * 1.37), l.seed + seed);
  if (l.kind === 'power') return c.setRGB(0.25, 1.0, 0.55);
  if (l.kind === 'disk') { const b = h(7) > 0.45 ? 1 : 0.12; return c.setRGB(0.25 * b, 1.0 * b, 0.45 * b).lerp(new THREE.Color(0.2 * b, 0.6 * b, 1.0 * b), on); }
  if (l.kind === 'net') { const b = h(11) > 0.3 ? 1 : 0.1; return c.setRGB(1.0 * b, 0.62 * b, 0.12 * b).lerp(new THREE.Color(0.25 * b, 1.0 * b, 0.5 * b), 0.6); }
  if (l.kind === 'gpu') { const busy = on; const b = 0.25 + 0.75 * busy * (0.6 + 0.4 * Math.sin(t * 6 + l.seed)); return c.setRGB(0.18 * b, 0.58 * b, 1.0 * b); }
  return c.setRGB(0.3, 0.3, 0.3);
}

/* the rack console: a slim display panel with a bezel; content drawn on a canvas (logos + live activity bars) */
function consoleScreen(M, logos, w = 1024, h = 576) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = screenMaterial(tex, { cap: 1.0 });
  let last = null;
  const draw = (t, on) => {
    t = q50(t); const key = Math.round(t * 25) + ':' + Math.round(on * 40); if (key === last) return; last = key;
    const g = ctx; g.clearRect(0, 0, w, h);
    const bg = g.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.5, w * 0.7); bg.addColorStop(0, '#17304F'); bg.addColorStop(1, '#0B0C0E');
    g.fillStyle = '#060708'; g.fillRect(0, 0, w, h); g.globalAlpha = on; g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // two marks, optically equal: logos.left as is (a white mark reads best), logos.right centred on a white tile
    const LH = 250, ly = h * 0.43;
    if (logos.left) { const a = logos.left.width / logos.left.height; g.drawImage(logos.left, w * 0.33 - LH * a / 2, ly - LH / 2, LH * a, LH); }
    const ts = 270, tx = w * 0.67 - ts / 2, ty = ly - ts / 2;
    if (logos.right) { g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(tx, ty, ts, ts, 58); g.fill(); }
    if (logos.right) { const q = 178, a = logos.right.width / logos.right.height; g.drawImage(logos.right, tx + ts / 2 - q * a / 2, ty + ts / 2 - q / 2, q * a, q); }
    // live activity: an azure bar graph at the bottom (tokens flowing)
    const n = 36, bw = (w - 160) / n;
    for (let i = 0; i < n; i++) { const v = 0.25 + 0.75 * Math.abs(Math.sin(t * 3.1 + i * 0.55) * Math.cos(t * 1.3 + i * 0.21)); g.fillStyle = `rgba(47,149,255,${0.45 + 0.5 * v})`;
      const bh = 12 + v * 46; g.fillRect(80 + i * bw + 2, h - 40 - bh, bw - 5, bh); }
    g.fillStyle = 'rgba(79,214,160,.95)'; g.beginPath(); g.arc(w - 60, 52, 12, 0, 6.3); g.fill();
    g.globalAlpha = 1;
    tex.needsUpdate = true;
  };
  return { material: mat, draw };
}

/* monitors in the office: a dark chat / code UI, drawn per t (no real brands; deterministic) */
function deskScreen(seed, kind) {
  const w = 640, h = 360; const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = screenMaterial(tex, { gain: 0.95 }); const R = rng(seed);
  const lines = Array.from({ length: 40 }, () => ({ ind: Math.floor(R() * 4), len: 0.2 + R() * 0.6, col: ['#7DB8FF', '#9BE3B9', '#E6E7EA', '#C7A9FF', '#6E717A'][Math.floor(R() * 5)] }));
  let last = null;
  const draw = (t) => {
    t = q50(t); const k = Math.floor(t * 8); if (k === last) return; last = k; const g = ctx;
    if (kind === 'code') {
      g.fillStyle = '#111317'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1d23'; g.fillRect(0, 0, 120, h); g.fillRect(0, 0, w, 26);
      for (let i = 0; i < 6; i++) { g.fillStyle = '#3a3f48'; g.fillRect(14, 44 + i * 22, 70 + (i * 13) % 30, 8); }
      const off = Math.floor(t * 2.2 + seed) % 20;
      for (let i = 0; i < 15; i++) { const L = lines[(i + off) % 40]; g.fillStyle = '#3c4048'; g.fillRect(132, 40 + i * 21, 14, 8); g.fillStyle = L.col; g.fillRect(156 + L.ind * 22, 40 + i * 21, L.len * 380, 8); }
      g.fillStyle = '#2F95FF'; g.fillRect(156, 40 + 14 * 21 + (k % 2) * 0, 3, 12);
    } else {
      g.fillStyle = '#171717'; g.fillRect(0, 0, w, h); g.fillStyle = '#202020'; g.fillRect(0, 0, 150, h);
      for (let i = 0; i < 7; i++) { g.fillStyle = i === 1 ? '#2c2c2c' : '#262626'; g.fillRect(12, 40 + i * 28, 126, 20); }
      const n = Math.floor(((t * 30 + seed * 7) % 260)); let y = 40, cnt = 0;
      g.fillStyle = '#2a2a2a'; g.beginPath(); g.roundRect(380, 30, 230, 34, 14); g.fill();
      for (let i = 0; i < 12 && y < h - 70; i++) { const L = lines[(i + seed) % 40]; const ww = Math.min(L.len * 420, Math.max(0, n * 6 - cnt)); cnt += L.len * 420; if (ww <= 0) break;
        g.fillStyle = '#d8d8d8'; g.fillRect(180, 84 + i * 18, ww, 7); y += 18; }
      g.fillStyle = '#262626'; g.beginPath(); g.roundRect(180, h - 52, w - 210, 34, 16); g.fill();
    }
    tex.needsUpdate = true;
  };
  return { material: mat, draw };
}

export async function buildOffice(S, M, o = {}) {
  const O = officeMaterials(M);
  const g = new THREE.Group(); g.name = 'office';
  const X0 = -5.5, X1 = 5.6, Z0 = -3.6, Z1 = 3.6, H = 2.9, T = 0.18;
  const anim = [];
  // ---------------- plinth, floors
  add(g, rbox(X1 - X0 + T + 0.34, 0.3, Z1 - Z0 + T + 0.34, 0.05, 4), M.powder, (X0 - T + X1) / 2, -0.17, (Z0 - T + Z1) / 2);
  add(g, rbox(X1 - X0 + T + 0.22, 0.02, Z1 - Z0 + T + 0.22, 0.008, 2), M.alu, (X0 - T + X1) / 2, -0.03, (Z0 - T + Z1) / 2);
  const SX1 = -1.4, SZ1 = -0.2;     // the server room: x X0..SX1, z Z0..SZ1
  const fl = M.oakFloor.clone(); fl.map = M.oakFloor.map.clone(); fl.map.repeat.set(11 / 1.6, 7.2 / 1.6); fl.map.needsUpdate = true;
  fl.roughnessMap = M.oakFloor.roughnessMap.clone(); fl.roughnessMap.repeat.copy(fl.map.repeat); fl.roughnessMap.needsUpdate = true;
  fl.color = new THREE.Color(0.95, 0.9, 0.85);
  add(g, rbox(X1 - X0 + T, 0.04, Z1 - Z0 + T, 0.01, 2), fl, (X0 - T + X1) / 2, -0.02, (Z0 - T + Z1) / 2);
  const tl = O.tiles.clone(); tl.map = O.tiles.map.clone(); tl.map.repeat.set((SX1 - X0) / 1.2, (SZ1 - Z0) / 1.2); tl.map.needsUpdate = true;
  add(g, rbox(SX1 - X0, 0.06, SZ1 - Z0, 0.004, 1), tl, (X0 + SX1) / 2, 0.03, (Z0 + SZ1) / 2);   // raised floor, 6 cm up
  // ---------------- walls: left (plain, the cooling unit side), back (server room part dark navy; office part with windows)
  add(g, rbox(T, H, Z1 - Z0 + T, 0.006, 1), O.wall, X0 - T / 2, H / 2, (Z0 - T + Z1) / 2);
  add(g, rbox(SX1 - X0 + 0.02, H, 0.02, 0.002, 1), O.accentWall, (X0 + SX1) / 2, H / 2, Z0 + 0.01);
  add(g, rbox(0.02, H, SZ1 - Z0, 0.002, 1), O.accentWall, X0 + 0.01, H / 2, (Z0 + SZ1) / 2);
  const wins = [[0.1, 1.5], [2.1, 3.5], [4.0, 5.4]]; let x = X0 - T;
  const wsill = 0.75, wtop = 2.45;
  for (const [a, b] of wins) {
    add(g, rbox(a - x, H, T, 0.006, 1), O.wall, (x + a) / 2, H / 2, Z0 - T / 2);
    add(g, rbox(b - a, wsill, T, 0.006, 1), O.wall, (a + b) / 2, wsill / 2, Z0 - T / 2); add(g, rbox(b - a, H - wtop, T, 0.006, 1), O.wall, (a + b) / 2, (H + wtop) / 2, Z0 - T / 2);
    const fr = M.blackAlu;
    add(g, rbox(b - a, 0.04, T + 0.02, 0.006, 2), fr, (a + b) / 2, wtop - 0.02, Z0 - T / 2); add(g, rbox(b - a, 0.04, T + 0.02, 0.006, 2), fr, (a + b) / 2, wsill + 0.02, Z0 - T / 2);
    for (const xx of [a + 0.02, (a + b) / 2, b - 0.02]) add(g, rbox(0.04, wtop - wsill, T + 0.02, 0.006, 2), fr, xx, (wsill + wtop) / 2, Z0 - T / 2);
    const gl = add(g, new THREE.PlaneGeometry(b - a - 0.06, wtop - wsill - 0.06), M.windowGlass, (a + b) / 2, (wsill + wtop) / 2, Z0 - T / 2); gl.castShadow = false; gl.userData.noAO = true;
    const sky = add(g, new THREE.PlaneGeometry(b - a + 0.1, wtop - wsill + 0.1), O.sky, (a + b) / 2, (wsill + wtop) / 2, Z0 - T / 2 - 0.12); sky.castShadow = false; sky.userData.noAO = true;
    add(g, rbox(b - a + 0.1, 0.03, 0.22, 0.008, 2), M.ceramic(0xe9e7e2), (a + b) / 2, wsill - 0.015, Z0 + 0.08);
    x = b;
  }
  add(g, rbox(X1 - x, H, T, 0.006, 1), O.wall, (x + X1) / 2, H / 2, Z0 - T / 2);
  for (const [lx, lz, ww, dd] of [[X0 - T / 2, (Z0 - T + Z1) / 2, T + 0.04, Z1 - Z0 + T + 0.04], [(X0 - T + X1) / 2, Z0 - T / 2, X1 - X0 + T + 0.04, T + 0.04]])
    add(g, rbox(ww, 0.04, dd, 0.01, 2), M.blackAlu, lx, H + 0.02, lz);
  add(g, rbox(X1 - SX1, 0.08, 0.015, 0.003, 1), M.ceramic(0xdedbd4), (SX1 + X1) / 2, 0.04, Z0 + 0.008);
  // ---------------- the server room: glass partitions with aluminium frames, a glass door
  // cut-away partitions (diorama style: the walls that face the camera are cut low) - glass with aluminium posts and rails
  const HP = 1.05;
  const glassP = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ry = Math.atan2(z1 - z0, x1 - x0);
    const p = new THREE.Group(); p.position.set(cx, 0, cz); p.rotation.y = -ry; g.add(p);
    const pane = add(p, new THREE.BoxGeometry(L, HP - 0.12, 0.012), M.glass, 0, (HP - 0.12) / 2 + 0.1, 0); pane.castShadow = false; pane.userData.noAO = true;
    add(p, rbox(L, 0.06, 0.07, 0.008, 2), M.alu, 0, 0.09, 0); add(p, rbox(L + 0.04, 0.05, 0.08, 0.012, 3), M.alu, 0, HP, 0);
    const n = Math.round(L / 1.1); for (let k = 0; k <= n; k++) add(p, rbox(0.05, HP, 0.06, 0.008, 2), M.alu, -L / 2 + L * k / n, HP / 2 + 0.01, 0);
    add(p, rbox(L, 0.022, 0.012, 0.004, 1), O.azure, 0, HP - 0.06, 0.04).userData.noAO = true;    // an LED strip under the rail (lights up)
    return p;
  };
  const front = glassP(X0, SZ1, SX1, SZ1), side = glassP(SX1, SZ1, SX1, Z0);
  const bands = [front.children[front.children.length - 1], side.children[side.children.length - 1]];
  bands.forEach((b) => { b.material = b.material.clone(); });
  // ---------------- racks
  const units = (variant) => variant === 0
    ? [[2, 'server'], [2, 'server'], [1, 'blank'], [4, 'gpu'], [4, 'gpu'], [1, 'blank'], [2, 'server'], [2, 'server'], [1, 'switch'], [1, 'switch'], [2, 'nas'], [2, 'nas'], [2, 'server'], [2, 'server'], [1, 'blank'], [4, 'gpu'], [2, 'server'], [2, 'server'], [1, 'switch'], [1, 'switch']]
    : variant === 1
      ? [[2, 'server'], [4, 'gpu'], [4, 'gpu'], [4, 'gpu'], [2, 'server'], [2, 'server'], [1, 'blank'], [8, 'blank'], [1, 'switch'], [1, 'switch'], [2, 'server'], [2, 'server'], [2, 'server'], [2, 'server'], [2, 'server'], [1, 'switch']]
      : [[2, 'nas'], [2, 'nas'], [2, 'server'], [2, 'server'], [1, 'blank'], [4, 'gpu'], [4, 'gpu'], [2, 'server'], [1, 'switch'], [1, 'switch'], [2, 'server'], [2, 'server'], [1, 'blank'], [4, 'gpu'], [2, 'server'], [2, 'server'], [2, 'server'], [1, 'switch'], [1, 'switch']];
  const rackX = [-4.65, -3.75, -2.85], rackZ = Z0 + 0.64;
  const racks = rackX.map((rx, i) => { const r = rack(M, O, { units: units(i) }); r.position.set(rx, 0.06, rackZ); g.add(r); return r; });
  // the console on the middle rack (in the 8U blank gap of variant 1): bezel + screen + glare
  const logos = o.logos || {};
  const con = consoleScreen(M, logos);
  const cw = 0.54, ch = 0.304;
  const cg = new THREE.Group(); cg.position.set(rackX[1], 0.06 + 0.1 + 23 * U, rackZ + 1.07 / 2 - 0.02); g.add(cg);
  add(cg, rbox(cw + 0.04, ch + 0.05, 0.03, 0.006, 3), M.gloss(0x0e0f11), 0, 0, 0.0);
  const scr = add(cg, new THREE.PlaneGeometry(cw, ch), con.material, 0, 0.006, 0.0155); scr.castShadow = false;
  const gla = add(cg, new THREE.PlaneGeometry(cw, ch), new THREE.MeshPhysicalMaterial({ color: 0, roughness: 0.06, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 0.7 }), 0, 0.006, 0.0165);
  gla.userData.noAO = true; gla.castShadow = false;
  const consoleWorld = () => cg.localToWorld(V(0, 0.006, 0.02));
  // an azure light bar along the rack tops + a soft azure fill in the room
  const bar = add(g, rbox(2.7, 0.025, 0.03, 0.006, 1), O.azure, rackX[1], 2.1, rackZ + 0.52); bar.userData.noAO = true; bar.castShadow = false;
  bar.material = bar.material.clone();
  const roomL = new THREE.PointLight(0x5aa8ff, 0, 5, 2); roomL.position.set(rackX[1], 2.2, rackZ + 1.6); g.add(roomL);
  // cable ladder above the racks with bundles
  { const y = 2.35, z0 = rackZ - 0.2;
    for (const dz of [-0.15, 0.15]) add(g, rbox(3.2, 0.05, 0.02, 0.004, 1), O.yellow, rackX[1], y, z0 + dz);
    for (let k = 0; k < 14; k++) add(g, rbox(0.02, 0.015, 0.3, 0.003, 1), O.yellow, rackX[0] - 0.4 + k * 0.23, y - 0.01, z0);
    for (let k = 0; k < 4; k++) { const pts = [V(rackX[0] - 0.7, y + 0.03 + k * 0.012, z0 - 0.08 + k * 0.05), V(rackX[1], y + 0.035 + k * 0.01, z0 - 0.07 + k * 0.05), V(rackX[2] + 0.6, y + 0.03 + k * 0.012, z0 - 0.08 + k * 0.05)];
      add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.012, 6), [O.cableB, O.cableK, O.cableY, O.cableK][k]); }
    for (const rx of rackX) { add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(rx + 0.2, y, z0), V(rx + 0.22, 2.2, z0 - 0.05), V(rx + 0.2, 2.06, rackZ - 0.3)]), 12, 0.015, 6), O.cableK); }
    for (const x of [rackX[0] - 0.5, rackX[2] + 0.5]) add(g, rbox(0.02, H - y, 0.02, 0.004, 1), M.steel, x, (H + y) / 2, z0); }
  // cooling unit (CRAC) on the left wall + a fire-extinguisher-red detail
  { const cr = new THREE.Group(); cr.position.set(X0 + 0.42, 0.06, -1.6); g.add(cr);
    add(cr, rbox(0.8, 2.0, 0.85, 0.02, 3), O.crac, 0, 1.0, 0);
    for (let k = 0; k < 9; k++) add(cr, rbox(0.012, 0.6, 0.7, 0.003, 1), O.grille, 0.402, 1.45, 0, 0, 0, 0).position.y = 0.4 + k * 0.03 + 1.0;
    add(cr, rbox(0.01, 0.65, 0.72, 0.004, 1), O.grille, 0.405, 0.55, 0);
    // the unit's status display: dark glass with a dim mint readout (QC v3: a flat BRIGHT mint panel read as a sliver at the frame
    // corner of the rack close-up; a real status display is dark with lit glyphs - emissive 0.84 x 0.5 stays under the edge check's 0.8)
    const stx = canvasTex(256, 154, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#4fd6a0';
      g.fillRect(18, 22, 120, 34); for (let i = 0; i < 6; i++) g.fillRect(18 + i * 36, 96, 24, 14 + (i * 7) % 22); g.beginPath(); g.arc(w - 30, 38, 11, 0, 6.3); g.fill(); });
    const panM = new THREE.MeshStandardMaterial({ color: 0x0c1412, roughness: 0.25, metalness: 0.1, emissive: 0x4fd6a0, emissiveMap: stx, emissiveIntensity: 0.5 });
    const pan = add(cr, rbox(0.01, 0.12, 0.2, 0.004, 1), panM, 0.41, 1.6, -0.05); pan.castShadow = false; }   // centred: fully inside the rack close-up
  // ---------------- the office: two desk clusters + people
  const screens = [];
  const desks = [];
  const DH = o.deskH ?? 0.75;
  const cluster = (cx, cz, seedBase) => {
    for (const [dx, facing] of [[-0.82, 1], [0.82, 1], [-0.82, -1], [0.82, -1]]) {
      const d = desk(M, { w: 1.5, d: 0.75, h: DH, top: M.oak }); const dz = facing > 0 ? 0.39 : -0.39;
      d.position.set(cx + dx, 0, cz + dz); d.rotation.y = facing > 0 ? 0 : Math.PI; g.add(d);
      // the desk faces: a desk with rotation PI has its "front" (+Z local) towards -Z world; the sitter sits on the +Z local side
      const mon = monitor(M, { tilt: -0.05 }); mon.position.set(0, DH, -0.2); d.add(mon);
      const sd = deskScreen(seedBase + desks.length * 5, (desks.length % 3 === 1) ? 'chat' : 'code'); mon.userData.setScreen(sd.material); screens.push(sd);
      const kb = keyboard(M, {}); kb.position.set(0, DH, 0.12); d.add(kb);
      const ms = mouse(M, {}); ms.position.set(0.32, DH, 0.14); d.add(ms);
      if (desks.length % 3 === 0) { const m = mug(M, { color: [0xece7de, 0x2f95ff, 0x1d1f24][desks.length % 3], steam: true, seed: desks.length }); m.position.set(-0.45, DH, 0.05); d.add(m); anim.push((t) => m.userData.update && m.userData.update(t)); }
      const c = chair(M, { accent: 0x3a3f48, color: 0x1c1d21 }); c.position.set(0, 0, 0.72); c.rotation.y = Math.PI; d.add(c);
      desks.push({ d, facing, kb, c, i: desks.length });
    }
    // a divider between the facing desks
    add(g, rbox(3.2, 0.36, 0.04, 0.012, 2), M.fabric(0x5b6472, 0xc8d0dc), cx, DH + 0.18, cz);
  };
  cluster(0.65, 0.95, 101); cluster(3.75, 0.95, 202);
  // the left wall (office side): a dashboard screen over a walnut credenza with books and a plant
  const dash = (() => { const w = 960, h = 540, c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const mat = screenMaterial(tex, { gain: 0.95 }); let last = null;
    const draw = (t) => { t = q50(t); const k = Math.floor(t * 12); if (k === last) return; last = k; const g = ctx;
      g.fillStyle = '#101317'; g.fillRect(0, 0, w, h);
      for (const [x, y, ww, hh] of [[30, 30, 430, 230], [500, 30, 430, 230], [30, 290, 900, 220]]) { g.fillStyle = '#171b21'; g.beginPath(); g.roundRect(x, y, ww, hh, 18); g.fill(); }
      g.strokeStyle = '#2F95FF'; g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 40; i++) { const x = 50 + i * 10, y = 200 - 90 * (0.5 + 0.45 * Math.sin(i * 0.35 + t * 1.5) * Math.cos(i * 0.11)); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      for (let i = 0; i < 10; i++) { const v = 0.3 + 0.7 * Math.abs(Math.sin(i * 0.9 + t * 1.1)); g.fillStyle = i % 3 ? '#4FD6A0' : '#2F95FF'; g.fillRect(530 + i * 40, 240 - v * 170, 26, v * 170); }
      g.fillStyle = '#2a3038'; for (let r = 0; r < 5; r++) g.fillRect(60, 320 + r * 36, 840, 18);
      g.fillStyle = '#4FD6A0'; for (let r = 0; r < 5; r++) g.fillRect(60, 320 + r * 36, 840 * (0.3 + 0.6 * ((r * 0.37 + t * 0.05) % 1)), 18);
      tex.needsUpdate = true; };
    return { mat, draw }; })();
  { const tv = new THREE.Group(); tv.position.set(X0 + 0.04, 1.62, 1.05); tv.rotation.y = Math.PI / 2; g.add(tv);
    add(tv, rbox(1.42, 0.82, 0.04, 0.01, 2), M.gloss(0x0d0e10), 0, 0, 0.02); const sc = add(tv, new THREE.PlaneGeometry(1.36, 0.765), dash.mat, 0, 0, 0.041); sc.castShadow = false;
    anim.push((t) => dash.draw(t));
    const cr = new THREE.Group(); cr.position.set(X0 + 0.25, 0, 1.05); cr.rotation.y = Math.PI / 2; g.add(cr);
    add(cr, rbox(1.9, 0.62, 0.45, 0.012, 2), M.walnut, 0, 0.36, 0); for (const sx of [-0.62, 0, 0.62]) add(cr, rbox(0.6, 0.52, 0.01, 0.006, 2), M.walnut, sx, 0.36, 0.226);
    for (const sx of [-0.8, 0.8]) for (const sz of [-1, 1]) add(cr, cyl(0.015, 0.012, 0.06, 10), M.powder, sx, 0.03, sz * 0.17);
    const R2 = rng(8); for (let k = 0; k < 9; k++) add(cr, rbox(0.035, 0.2 + R2() * 0.06, 0.15, 0.004, 1), M.plastic([0x2f4a6b, 0xb8673f, 0xe3dfd6, 0x40624f, 0x1d1f24][k % 5], 0.6), -0.8 + k * 0.045, 0.78 + 0.1, 0);
    const pl = plant(M, { seed: 71, h: 0.45, potR: 0.1, potH: 0.16, stems: 6 }); pl.position.set(0.65, 0.67, 0); cr.add(pl); anim.push((t) => pl.userData.update(t)); }
  // the lounge: a fabric sofa against the left wall, a coffee table
  const sofa = new THREE.Group(); sofa.position.set(X0 + 0.48, 0, 2.55); sofa.rotation.y = Math.PI / 2; g.add(sofa);
  { const fab = M.fabric(0x3c4f63, 0xb7c6d8);
    add(sofa, rbox(2.0, 0.28, 0.86, 0.06, 4), fab, 0, 0.26, 0); add(sofa, rbox(2.0, 0.5, 0.22, 0.08, 4), fab, 0, 0.62, -0.33);
    for (const sx of [-1, 1]) add(sofa, rbox(0.2, 0.42, 0.86, 0.07, 4), fab, sx * 1.0, 0.48, 0);
    for (const sx of [-0.45, 0.45]) { add(sofa, rbox(0.86, 0.14, 0.66, 0.06, 4), fab, sx, 0.45, 0.08); add(sofa, rbox(0.84, 0.42, 0.16, 0.07, 4), fab, sx, 0.72, -0.2).rotation.x = -0.12; }
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.35, 0.35]) add(sofa, cyl(0.025, 0.018, 0.12, 12), M.walnut, sx, 0.06, sz); }
  { const ct = new THREE.Group(); ct.position.set(X0 + 1.55, 0, 2.55); g.add(ct);
    add(ct, cyl(0.42, 0.42, 0.04, 48), M.oak, 0, 0.42, 0); add(ct, cyl(0.05, 0.06, 0.4, 16), M.powder, 0, 0.21, 0); add(ct, cyl(0.25, 0.27, 0.02, 32), M.powder, 0, 0.01, 0);
    const m3 = mug(M, { color: 0xece7de, steam: true, seed: 9 }); m3.position.set(0.12, 0.44, 0.1); ct.add(m3); anim.push((t) => m3.userData.update && m3.userData.update(t));
    const pl = plant(M, { seed: 72, h: 0.28, potR: 0.07, potH: 0.1, stems: 5, leafLen: 0.08, leafW: 0.04 }); pl.position.set(-0.15, 0.44, -0.1); ct.add(pl); anim.push((t) => pl.userData.update(t)); }

  // plants, a coffee point at the right wall, a meeting nook
  const PLANTS = [[-1.05, 3.0, 61, 1.1], [5.2, -3.1, 62, 1.25], [5.2, 3.0, 64, 1.0]];
  for (const [x, z, s, h] of PLANTS) {
    const pl = plant(M, { seed: s, h, potR: 0.18, potH: 0.4, stems: 8, leafLen: 0.2, leafW: 0.1, potColor: 0xd9d4cb }); pl.position.set(x, 0, z); g.add(pl); anim.push((t) => pl.userData.update(t));
  }
  { const k = new THREE.Group(); k.position.set(X1 - 0.35, 0, -1.7); g.add(k);
    add(k, rbox(0.6, 0.9, 1.6, 0.012, 2), M.walnut, 0, 0.45, 0); add(k, rbox(0.64, 0.04, 1.64, 0.01, 2), M.ceramic(0xe8e6e1), 0, 0.92, 0);
    add(k, rbox(0.3, 0.38, 0.28, 0.02, 3), M.chrome, -0.05, 1.13, 0.4); add(k, rbox(0.3, 0.05, 0.29, 0.01, 2), M.powder, -0.05, 1.34, 0.4);
    const m2 = mug(M, { color: 0xf4f1ea, steam: false }); m2.position.set(-0.1, 0.94, -0.2); k.add(m2); }
  // a stainless fridge and white upper cabinets beside the coffee point, a wall clock (live hands) and prints between the windows
  { const fr = new THREE.Group(); fr.position.set(X1 - 0.38, 0, -3.0); g.add(fr);
    add(fr, rbox(0.7, 1.85, 0.68, 0.02, 3), M.steel, 0, 0.925, 0); add(fr, rbox(0.66, 0.006, 0.01, 0.002, 1), M.powder, 0, 1.2, 0.342);
    for (const y of [0.7, 1.5]) add(fr, rbox(0.025, 0.32, 0.03, 0.01, 2), M.chrome, -0.3, y, 0.36);
    for (const z of [-2.15, -1.7, -1.25]) add(g, rbox(0.36, 0.6, 0.44, 0.012, 2), M.gloss(0xeeeeec), X1 - 0.18, 2.05, z); }
  { const ck = new THREE.Group(); ck.position.set(1.82, 1.95, Z0 + 0.01); g.add(ck);
    add(ck, cyl(0.2, 0.2, 0.04, 48), M.powder, 0, 0, 0.02, Math.PI / 2); add(ck, cyl(0.185, 0.185, 0.005, 48), M.ceramic(0xf4f2ee), 0, 0, 0.042, Math.PI / 2);
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; add(ck, rbox(0.008, k % 3 ? 0.02 : 0.035, 0.004, 0.001, 1), M.powder, Math.sin(a) * 0.16, Math.cos(a) * 0.16, 0.046, 0, 0, -a); }
    const hh = new THREE.Group(); hh.position.z = 0.05; ck.add(hh); add(hh, rbox(0.012, 0.1, 0.004, 0.002, 1), M.powder, 0, 0.045, 0);
    const mh = new THREE.Group(); mh.position.z = 0.054; ck.add(mh); add(mh, rbox(0.008, 0.15, 0.004, 0.002, 1), M.powder, 0, 0.07, 0);
    const sh = new THREE.Group(); sh.position.z = 0.058; ck.add(sh); add(sh, rbox(0.003, 0.16, 0.003, 0.001, 1), M.emissive(0xff8a5b, 0.9), 0, 0.06, 0);
    anim.push((t) => { const sec = 37 + t; sh.rotation.z = -sec / 60 * Math.PI * 2; mh.rotation.z = -(41 + sec / 60) / 60 * Math.PI * 2; hh.rotation.z = -(10 + 41 / 60) / 12 * Math.PI * 2; }); }
  for (const [x, art] of [[3.75, 0], [5.45, 1]]) { const pr = new THREE.Group(); pr.position.set(x === 5.45 ? 1.0 : 3.75, 1.75, Z0 + 0.01); if (x === 5.45) pr.position.set(-0.5, 1.7, Z0 + 0.01); else pr.scale.setScalar(0.76); g.add(pr);
    add(pr, rbox(0.5, 0.66, 0.03, 0.005, 2), M.powder, 0, 0, 0.015);
    const tx = canvasTex(200, 260, (c, w, h) => { const R = rng(20 + art); c.fillStyle = art ? '#e9e4da' : '#1f2a36'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 6; k++) { c.fillStyle = ['#2F95FF', '#4FD6A0', '#FF8A5B', '#d8d2c4', '#9C7CFF'][(k + art) % 5]; c.globalAlpha = 0.85; c.beginPath(); c.arc(R() * w, R() * h, 20 + R() * 50, 0, 6.3); c.fill(); } });
    add(pr, new THREE.PlaneGeometry(0.44, 0.6), new THREE.MeshPhysicalMaterial({ map: tx, roughness: 0.5 }), 0, 0, 0.031).castShadow = false; }

  // ================= THE CAST (people2.js, house style clay; mannequin / chibi optional) with planned walks and the per-frame checks
  {
    const style = o.style || P2.HOUSE_STYLE; await P2.ready(style);
    const CAST = P2.CAST;
    const mkC = (i) => { const c = P2.character(style, Object.assign({ seed: 5 + i * 3 }, CAST[i % CAST.length], {})); g.add(c.root); return c; };
    const typDesks = [0, 1, 2, 4, 5, 6, 7];
    const typists = typDesks.map((di, k) => ({ c: mkC(k), d: desks[di].d, seed: 11 + di * 3 }));
    const admin = mkC(7), w1 = mkC(8), w2 = mkC(9), sitter = mkC(10), talker = mkC(11);
    const mugW = mug(M, { color: 0x2c3a55, steam: false }); g.add(mugW); w1.attach('mug', mugW);
    const lapB = (open) => { const L = new THREE.Group(); add(L, rbox(0.32, 0.016, 0.22, 0.005, 2), M.alu, 0, 0, 0);
      if (open) { const lid = new THREE.Group(); lid.position.set(0, 0.008, -0.11); lid.rotation.x = -1.85; L.add(lid); add(lid, rbox(0.32, 0.01, 0.22, 0.005, 2), M.alu, 0, 0, 0.11);
        const ls = add(lid, new THREE.PlaneGeometry(0.29, 0.19), screenMaterial(new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = 64; c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#16191e'; x.fillRect(0, 0, 64, 40); x.fillStyle = '#2F95FF'; x.fillRect(6, 6, 30, 4); x.fillStyle = '#8a8f99'; for (let r = 0; r < 4; r++) x.fillRect(6, 14 + r * 6, 40 - r * 5, 3); return c; })()), {}), 0, -0.006, 0.11, Math.PI / 2, 0, 0); ls.castShadow = false; }
      g.add(L); return L; };
    w2.attach('laptop', lapB(false)); sitter.attach('laptop', lapB(true));
    // ---- the floor footprints (radius = the biggest character + 4 cm)
    const rad = Math.max(...[w1, w2].map((c) => c.radius)) + 0.04;
    const nav = new Nav({ bounds: [X0, Z0, X1, Z1], radius: rad });
    nav.seg(X0, Z0, X0, Z1, 0.2, 'wall').seg(X0, Z0, X1, Z0, 0.2, 'wall').seg(X1, Z0, X1, Z1, 0.05, 'edge', 0.1).seg(X0, Z1, X1, Z1, 0.05, 'edge', 0.1);
    nav.seg(X0, SZ1, SX1, SZ1, 0.08, 'partition', 1.05).seg(SX1, Z0, SX1, SZ1, 0.08, 'partition', 1.05);
    g.updateMatrixWorld(true);
    for (const { d, c } of desks) { nav.box(d.position.x, d.position.z, 1.5, 0.75, d.rotation.y, 'desk', DH + 0.5); const cp = c.getWorldPosition(V()); nav.circle(cp.x, cp.z, 0.34, 'chair', 1.3); }
    for (const [x, z] of PLANTS) nav.circle(x, z, 0.3, 'plant', 1.2);
    nav.box(X1 - 0.35, -1.7, 0.64, 1.64, 0, 'kitchen', 1.4).box(X1 - 0.38, -3.0, 0.7, 0.68, 0, 'fridge', 1.85);
    nav.box(X0 + 0.25, 1.05, 0.45, 1.9, 0, 'credenza', 0.7).box(X0 + 0.48, 2.55, 0.86, 2.0, 0, 'sofa', 0.85).circle(X0 + 1.55, 2.55, 0.42, 'table', 0.45);
    const TALK = [X0 + 1.75, 1.55], SOFA = [X0 + 0.62, 2.1];
    nav.circle(TALK[0], TALK[1], talker.radius, 'talker', 1.7);
    nav.build();
    // the Kenney minis are ~1.1 m wide with their arms (their real footprint): they walk the two wide lanes at the back
    // walker lanes (waypoints; A* plans between them); each walker shuttles there and back for any beat length (nav.shuttle)
    const LANES = o.lanes || [[[4.35, 3.1], [0.0, 2.95]], [[-0.6, -1.35], [4.35, -2.3]]];
    const lane = (wps) => [nav.route(wps), nav.route([...wps].reverse())];
    const [r1, r1b] = lane(LANES[0]), [r2, r2b] = lane(LANES[1]);
    const WV = 1.1;
    function updateCast(t) {
      for (const e of typists) {
        const d = e.d; const seat = d.localToWorld(V(0, 0, 0.74)), ry = d.rotation.y + Math.PI;
        e.c.pose(t, { mode: 'type', pos: [seat.x, 0, seat.z], rotY: ry, seat: 0.48, keys: d.localToWorld(V(0, DH + 0.02, 0.12)), look: d.localToWorld(V(0, DH + 0.42, -0.2)), lookW: 0.7 });
      }
      const cw = consoleWorld(); const ax = rackX[1] - 0.56, az = rackZ + 1.07 / 2 + 0.3; const tOn = o.tOn ?? 1.7;
      const wReach = smooth((t - (tOn - 0.42)) / 0.4) * (1 - smooth((t - (tOn + 0.45)) / 0.5));
      admin.pose(t, { mode: 'stand', pos: [ax, 0.06, az], rotY: Math.atan2(cw.x - ax, cw.z - az), look: cw, lookW: 0.9,
        reach: wReach > 0.01 ? [{ side: 'R', target: cw.clone().add(V(-0.17, -0.03 + 0.01 * Math.sin(t * 9), 0.04)), w: wReach, f: V(0, 0.4, 1), p: V(0, 0, 1) }] : [] });
      const a1 = shuttle(t, -1.4, WV, r1, r1b);
      w1.pose(t, { mode: 'walk', pos: [a1.x, 0, a1.z], rotY: a1.rotY, dist: a1.dist, gait: a1.gait, carry: 'mug', look: V(a1.x + Math.sin(a1.rotY) * 2, 1.5, a1.z + Math.cos(a1.rotY) * 2) });
      const a2 = shuttle(t, -0.6, WV, r2, r2b);
      w2.pose(t, { mode: 'walk', pos: [a2.x, 0, a2.z], rotY: a2.rotY, dist: a2.dist, gait: a2.gait, carry: 'laptop', look: V(a2.x + Math.sin(a2.rotY) * 2, 1.2, a2.z + Math.cos(a2.rotY) * 2) });
      sitter.pose(t, { mode: 'sit', pos: [SOFA[0], 0, SOFA[1]], rotY: Math.PI / 2, seat: 0.5, carry: 'laptop', look: V(TALK[0], 1.5, TALK[1]), lookW: 0.6 });
      talker.pose(t, { mode: 'talk', pos: [TALK[0], 0, TALK[1]], rotY: Math.atan2(SOFA[0] - TALK[0], SOFA[1] - TALK[1]), look: V(SOFA[0], 1.0, SOFA[1]) });
    }
    function update(t) {
      g.updateMatrixWorld(true);
      const on = smooth(clamp((t - (o.tOn ?? 1.7)) / 0.6, 0, 1));
      for (const f of anim) f(t);
      for (const s of screens) s.draw(t);
      con.draw(t, 0.15 + 0.85 * on);
      racks.forEach((r, ri) => { const { mesh, list } = r.userData.leds; list.forEach((l, i) => mesh.setColorAt(i, ledColor(l, q50(t), on, ri * 31))); mesh.instanceColor.needsUpdate = true; });
      bar.material.color.setRGB(0.4 * (0.12 + 0.88 * on), 1.45 * (0.12 + 0.88 * on), 2.6 * (0.12 + 0.88 * on));
      bands.forEach((b) => b.material.color.setRGB(0.12 + 0.25 * on, 0.45 + 0.95 * on, 0.85 + 1.75 * on));
      roomL.intensity = 4.5 * on;
      updateCast(t);
    }
    const all = { admin, w1, w2, sitter, talker }; typists.forEach((e, k) => { all['typist' + k] = e.c; });
    // EVERY person is in the check (QC v3): seated typists / the sofa sitter with their shoulder radius (0.35 m), the standing ones
    // with >= 0.3 m; the walkers' bodies and held items (real radius) are tested against all of them
    const SEATED_R = 0.35;
    const itemR = (pp) => pp.userData.navR ?? (pp.userData.navR = (() => { const b = new THREE.Box3().setFromObject(pp); return +(Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2).toFixed(3); })());
    const movers = () => [
      ...[['w1', w1], ['w2', w2]].map(([n, c]) => ({ name: n, x: c.root.position.x, z: c.root.position.z, r: c.radius, moving: true,
        items: Object.values(c.props).filter((pp) => pp.visible).map((pp) => ({ x: pp.position.x, z: pp.position.z, r: itemR(pp), h: pp.position.y })) })),
      ...typists.map((e, k) => ({ name: 'typist' + k, x: e.c.root.position.x, z: e.c.root.position.z, r: SEATED_R, moving: false })),
      { name: 'admin', x: admin.root.position.x, z: admin.root.position.z, r: Math.max(0.3, admin.radius), moving: false },
      { name: 'talker', x: TALK[0], z: TALK[1], r: Math.max(0.3, talker.radius), moving: false }, { name: 'sitter', x: SOFA[0], z: SOFA[1], r: SEATED_R, moving: false }];
    const arms = () => Object.entries(all).flatMap(([n, c]) => c.armMetrics().map((m) => Object.assign({ name: n }, m)));
    registerPeopleChecks('office', { nav, movers, arms });
    const check = (dur, fps = 60) => runCheck({ fps, dur, update, nav, movers, arms });
    g.updateMatrixWorld(true); update(0);
    return { group: g, update, check, nav, anchors: { console: consoleWorld(), rack: V(rackX[1], 1.3, rackZ) }, people: Object.values(all), racks };
  }

}
