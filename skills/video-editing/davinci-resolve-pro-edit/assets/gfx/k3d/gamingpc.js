/* K3D gaming PC - a mid-tower with a tempered-glass side (-X) and front (+Z), smoked; inside: motherboard with VRM
   heatsinks, rear-IO shroud, chipset + M.2 heatsinks, 4 RGB RAM sticks, an AIO pump with an RGB ring and sleeved tubes
   to a front 360 radiator behind three RGB fans (spinning milky blades, colour-cycling rings), two top exhaust fans,
   a rear fan, the GPU (gpu.js if present, else a placeholder) in the top x16 slot with its 12V cable, a PSU
   shroud with vents, sleeved 24-pin + CPU cables, front I/O, feet. Units metres; origin = floor centre; front = +Z.
     import { makeGamingPC } from './assets/k3d/gamingpc.js';
     const pc = await makeGamingPC(M, { gpu: true });   S.scene.add(pc);   S.onFrame((t) => pc.userData.update(t));
     pc.userData.setGpuGlow(k)   0..1: the GPU lit azure (light bar + interior azure light)
     pc.userData.setRgb({ mode: 'cycle' | 'solid', color, k })   pc.userData.setPower(k) 0..1 (fans + RGB off -> on) */
import * as THREE from 'three';
import { rbox, add, cyl, cable } from './props.js';
import { rng, hash, palette } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hsl = (h, s = 1, l = 0.5) => new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l);

/* ---------- a 120/140 mm RGB fan: frame (square with a round throat), corner screws, 9 swept milky blades, hub, two
   LED rings (instanced segments). Axis = +Z (air blows towards -Z). fan.userData.spin(t), fan.userData.colors(fn) */
const _fanGeo = {};
function bladeGeo(r0, r1, sweep = 0.55, pitch = 0.35) {
  const k = `${r0},${r1},${sweep},${pitch}`; if (_fanGeo[k]) return _fanGeo[k];
  const s = new THREE.Shape(); const N = 14;
  const a0 = -0.28, a1 = 0.28;                                        // angular width at the root / tip
  const pt = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  const P = [];
  for (let i = 0; i <= N; i++) { const u = i / N, r = r0 + (r1 - r0) * u, a = a0 * (1 - 0.15 * u) + sweep * u * u; P.push(pt(r, a)); }
  for (let i = N; i >= 0; i--) { const u = i / N, r = r0 + (r1 - r0) * u, a = a1 * (1 + 0.6 * u) + sweep * u * u; P.push(pt(r, a)); }
  s.moveTo(...P[0]); for (let i = 1; i < P.length; i++) s.lineTo(...P[i]);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 1, curveSegments: 4 });
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const a = Math.atan2(y, x); p.setZ(i, p.getZ(i) + a * pitch * 0.03); }
  geo.computeVertexNormals();
  return (_fanGeo[k] = geo);
}
export function fan(M, o = {}) {
  const S = o.size ?? 0.12, T = 0.025, g = new THREE.Group(); g.name = 'fan'; o.ledK = o.ledK ?? 2.4;
  const fr = new THREE.Shape(); const h = S / 2, r = 0.008;
  fr.moveTo(-h + r, -h); fr.lineTo(h - r, -h); fr.quadraticCurveTo(h, -h, h, -h + r); fr.lineTo(h, h - r); fr.quadraticCurveTo(h, h, h - r, h); fr.lineTo(-h + r, h); fr.quadraticCurveTo(-h, h, -h, h - r); fr.lineTo(-h, -h + r); fr.quadraticCurveTo(-h, -h, -h + r, -h);
  const throat = new THREE.Path(); throat.absarc(0, 0, S * 0.475, 0, Math.PI * 2, true); fr.holes.push(throat);
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = new THREE.Path(); c.absarc(sx * (h - 0.0075), sy * (h - 0.0075), 0.0024, 0, Math.PI * 2, true); fr.holes.push(c); }
  const fgeo = new THREE.ExtrudeGeometry(fr, { depth: T - 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 40 });
  fgeo.translate(0, 0, -(T - 0.004) / 2);
  add(g, fgeo, o.frameMat || M.plastic(0x141518, 0.45));
  // motor strut + hub (back side)
  add(g, cyl(S * 0.17, S * 0.17, 0.006, 32), M.plastic(0x141518, 0.45), 0, 0, -T / 2 + 0.003, Math.PI / 2, 0, 0);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; add(g, rbox(S * 0.36, 0.004, 0.003, 0.001, 1), M.plastic(0x141518, 0.45), Math.cos(a) * S * 0.33, Math.sin(a) * S * 0.33, -T / 2 + 0.003, 0, 0, a); }
  // rotor: hub + blades
  const rotor = new THREE.Group(); rotor.position.z = 0.001; g.add(rotor);
  const bladeMat = o.bladeMat || new THREE.MeshPhysicalMaterial({ color: 0xf2f4f7, roughness: 0.35, transmission: 0.35, thickness: 0.002, emissive: 0x000000, emissiveIntensity: 1, clearcoat: 0.5 });
  const hub = add(rotor, cyl(S * 0.16, S * 0.165, 0.016, 40), bladeMat, 0, 0, 0, Math.PI / 2, 0, 0);
  add(rotor, cyl(S * 0.12, S * 0.12, 0.0015, 40), M.gloss(0x101113), 0, 0, 0.0085, Math.PI / 2, 0, 0);
  const nb = o.blades ?? 9, bg = bladeGeo(S * 0.15, S * 0.465);
  for (let k = 0; k < nb; k++) { const b = add(rotor, bg, bladeMat, 0, 0, -0.002); b.rotation.z = (k / nb) * Math.PI * 2; b.castShadow = true; }
  // LED rings (front and back lips of the throat)
  let ring = null;
  if (o.rgb !== false) {
    const segs = 36, rg = rbox(0.0062, 0.0022, 0.0022, 0.0009, 1);
    ring = new THREE.InstancedMesh(rg, M.ledInstanced(o.ledK ?? 3.2), segs * 2);
    ring.castShadow = false; ring.userData.noAO = true;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let side = 0; side < 2; side++) for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2; q.setFromAxisAngle(V(0, 0, 1), a + Math.PI / 2);
      m4.compose(V(Math.cos(a) * S * 0.482, Math.sin(a) * S * 0.482, side ? -T / 2 + 0.0005 : T / 2 - 0.0005), q, V(1, 1, 1));
      ring.setMatrixAt(side * segs + k, m4); ring.setColorAt(side * segs + k, new THREE.Color(0, 0, 0));
    }
    g.add(ring);
  }
  // corner rubber pads
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(g, rbox(0.012, 0.012, 0.002, 0.003, 1), M.rubber, sx * (h - 0.0075), sy * (h - 0.0075), T / 2 + 0.0002);
  const segs = 36;
  g.userData.rotor = rotor; g.userData.ring = ring; g.userData.bladeMat = bladeMat;
  g.userData.spin = (t, rps = 2.2, ph = 0) => { rotor.rotation.z = -(t * rps * Math.PI * 2 + ph); };
  g.userData.colors = (fn, glowK = 0.35) => {                     // fn(angle 0..1) -> Color (HDR multiplier applied by the material)
    if (!ring) return;
    let acc = new THREE.Color(0, 0, 0);
    for (let side = 0; side < 2; side++) for (let k = 0; k < segs; k++) { const c = fn(k / segs); ring.setColorAt(side * segs + k, c); if (!side) acc.add(c); }
    ring.instanceColor.needsUpdate = true;
    bladeMat.emissive.copy(acc.multiplyScalar(1 / segs)).multiplyScalar(glowK);
  };
  return g;
}

/* ---------- RAM stick with heat spreader + RGB bar (stands on the board, height along local +Y) */
function ramStick(M, ledMat) {
  const g = new THREE.Group();
  add(g, rbox(0.133, 0.031, 0.0013, 0.0004, 1), M.pcb, 0, 0.016, 0);
  for (const sz of [-1, 1]) add(g, rbox(0.134, 0.036, 0.0022, 0.001, 2), M.gunmetal, 0, 0.021, sz * 0.0018);
  add(g, rbox(0.128, 0.006, 0.0062, 0.002, 2), M.blackAlu, 0, 0.040, 0);
  const bar = new THREE.Mesh(rbox(0.126, 0.007, 0.005, 0.0022, 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  bar.position.y = 0.0465; bar.userData.noAO = true; g.add(bar);
  g.userData.bar = bar;
  return g;
}

/* ---------- placeholder GPU (when gpu.js is missing): same API as N's makeGPU */
function placeholderGPU(M) {
  const g = new THREE.Group();
  add(g, rbox(0.304, 0.137, 0.045, 0.006, 3), M.gunmetal, 0, 0, 0.008);
  add(g, rbox(0.3, 0.134, 0.004, 0.003, 2), M.blackAlu, 0, 0, -0.018);
  const fans = [-0.07, 0.075].map((x) => { const f = fan(M, { size: 0.105, rgb: false, blades: 11 }); f.position.set(x, 0, 0.031); g.add(f); return f; });
  const bar = add(g, rbox(0.11, 0.006, 0.02, 0.002, 1), M.emissive(0xffffff, 1.2), 0.05, 0.069, 0.01);
  add(g, rbox(0.016, 0.12, 0.002, 0.0005, 1), M.steel, -0.152, -0.005, -0.005);
  return { group: g, update: (t) => fans.forEach((f, i) => f.userData.spin(t, 1.6, i)), parts: { lightbar: bar, fans }, slotPoint: V(-0.085, -0.075, -0.012) };
}

export async function makeGamingPC(M, o = {}) {
  const W = 0.235, H = 0.49, D = 0.465, FT = 0.024;                // case outer; feet height
  const pc = new THREE.Group(); pc.name = 'gamingPC';
  const body = new THREE.Group(); body.position.y = FT; pc.add(body);
  const frameM = o.caseMat || M.blackAlu;
  // ---- chassis: right panel, top (mesh insert), bottom, rear, glass front + side
  add(body, rbox(0.006, H, D, 0.003, 2), frameM, W / 2 - 0.003, H / 2, 0);
  add(body, rbox(W, 0.012, D, 0.005, 2), frameM, 0, 0.006, 0);
  const topP = add(body, rbox(W, 0.01, D, 0.004, 2), frameM, 0, H - 0.005, 0);
  add(body, rbox(W - 0.05, 0.002, D - 0.08, 0.001, 1), M.mesh, 0, H + 0.0002, -0.01);
  add(body, rbox(W, H, 0.008, 0.003, 2), frameM, 0, H / 2, -D / 2 + 0.004);
  // pillars (front edge, glass corners)
  for (const [x, z] of [[-W / 2 + 0.006, D / 2 - 0.006], [W / 2 - 0.006, D / 2 - 0.006], [-W / 2 + 0.006, -D / 2 + 0.006]]) add(body, rbox(0.012, H, 0.012, 0.004, 2), frameM, x, H / 2, z);
  add(body, rbox(0.012, 0.012, D, 0.004, 2), frameM, -W / 2 + 0.006, H - 0.006, 0);
  add(body, rbox(0.012, 0.012, D, 0.004, 2), frameM, -W / 2 + 0.006, 0.006, 0);
  add(body, rbox(W, 0.012, 0.012, 0.004, 2), frameM, 0, H - 0.006, D / 2 - 0.006);
  add(body, rbox(W, 0.012, 0.012, 0.004, 2), frameM, 0, 0.006, D / 2 - 0.006);
  // glass: side (-X) and front (+Z); dark frit border; thumbscrews
  const glass = o.glassMat || M.glass;
  const gs = add(body, rbox(0.004, H - 0.016, D - 0.016, 0.002, 2), glass, -W / 2 + 0.002, H / 2, 0); gs.castShadow = false; gs.name = 'sideGlass';
  const gf = add(body, rbox(W - 0.016, H - 0.016, 0.004, 0.002, 2), glass, 0, H / 2, D / 2 - 0.002); gf.castShadow = false; gf.name = 'frontGlass';
  const frit = new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.25, clearcoat: 1 });
  for (const [y, h] of [[0.02, 0.022], [H - 0.02, 0.022]]) add(body, rbox(0.0025, h, D - 0.03, 0.001, 1), frit, -W / 2 + 0.0035, y, 0);
  add(body, rbox(0.0025, H - 0.06, 0.02, 0.001, 1), frit, -W / 2 + 0.0035, H / 2, -D / 2 + 0.02);
  add(body, rbox(0.0025, H - 0.06, 0.012, 0.001, 1), frit, -W / 2 + 0.0035, H / 2, D / 2 - 0.016);
  for (const [y, z] of [[0.03, -D / 2 + 0.03], [H - 0.03, -D / 2 + 0.03], [0.03, D / 2 - 0.03], [H - 0.03, D / 2 - 0.03]]) add(body, cyl(0.006, 0.006, 0.006, 20), M.chrome, -W / 2 - 0.003, y, z, 0, 0, Math.PI / 2);
  // feet
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { add(pc, rbox(0.05, FT - 0.004, 0.06, 0.008, 3), M.gunmetal, x * (W / 2 - 0.035), FT / 2 + 0.002, z * (D / 2 - 0.05)); add(pc, rbox(0.044, 0.004, 0.054, 0.0015, 1), M.rubber, x * (W / 2 - 0.035), 0.002, z * (D / 2 - 0.05)); }
  // front I/O on the top front edge
  const io = new THREE.Group(); io.position.set(0, H + 0.0005, D / 2 - 0.035); body.add(io);
  const pwr = add(io, cyl(0.009, 0.009, 0.004, 32), M.alu, -0.06, 0.002, 0);
  const pwrRing = add(io, new THREE.TorusGeometry(0.0095, 0.0011, 8, 40), M.emissive(0x2f95ff, 1.5), -0.06, 0.0035, 0, Math.PI / 2, 0, 0); pwrRing.castShadow = false;
  add(io, cyl(0.004, 0.004, 0.003, 16), M.alu, -0.035, 0.0015, 0);
  for (const x of [-0.005, 0.02]) { add(io, rbox(0.0135, 0.002, 0.006, 0.0008, 1), M.plastic(0x050506), x, 0.0008, 0); add(io, rbox(0.009, 0.0022, 0.0018, 0.0005, 1), M.plastic(0x2f6fd0, 0.5), x, 0.0009, -0.001); }
  add(io, rbox(0.0095, 0.002, 0.0035, 0.0015, 1), M.plastic(0x050506), 0.042, 0.0008, 0);
  add(io, cyl(0.0022, 0.0022, 0.002, 16), M.plastic(0x050506), 0.06, 0.0008, 0);

  // ---- interior: tray, PSU shroud, motherboard
  const xTray = W / 2 - 0.022;
  add(body, rbox(0.003, H - 0.03, D - 0.03, 0.001, 1), M.plastic(0x0f1012, 0.55), xTray, H / 2, 0);
  const shH = 0.1;
  add(body, rbox(W - 0.03, 0.004, D - 0.02, 0.002, 1), frameM, -0.012, shH, 0);
  add(body, rbox(0.004, shH, D - 0.02, 0.002, 1), frameM, -W / 2 + 0.02, shH / 2, 0);
  { const slot = rbox(0.004, 0.0012, 0.03, 0.0006, 1); const im = new THREE.InstancedMesh(slot, M.plastic(0x050506, 0.9), 40); const m4 = new THREE.Matrix4(); let k = 0;
    for (let c = 0; c < 8; c++) for (let r = 0; r < 5; r++) { m4.makeTranslation(-W / 2 + 0.045 + r * 0.012, shH + 0.0025, -D / 2 + 0.06 + c * 0.04); im.setMatrixAt(k++, m4); } body.add(im); }
  const shStrip = add(body, rbox(0.002, 0.004, D - 0.06, 0.001, 1), M.ledInstanced(2.4), -W / 2 + 0.0185, shH - 0.012, 0); shStrip.userData.noAO = true; shStrip.castShadow = false;
  // rear: 7 slot covers + IO opening + rear fan
  for (let k = 0; k < 7; k++) add(body, rbox(0.022, 0.0035, 0.002, 0.0005, 1), M.steel, 0.02, 0.135 + k * 0.0203, -D / 2 + 0.009);

  const board = new THREE.Group(); board.rotation.y = -Math.PI / 2;
  const xFace = xTray - 0.008;
  board.position.set(xFace, H - 0.035 - 0.305, -D / 2 + 0.018);
  body.add(board);
  const BU = 0.244, BV = 0.305;
  // board in local (u -> front, v -> up, w -> towards the glass)
  add(board, rbox(BU, BV, 0.0016, 0.002, 1), M.pcb, BU / 2, BV / 2, -0.0008);
  const bl = (u0, u1, v0, v1, h, mat, r = 0.002) => add(board, rbox(u1 - u0, v1 - v0, h, r, 2), mat, (u0 + u1) / 2, (v0 + v1) / 2, h / 2);
  // rear IO shroud + VRM heatsinks with fins
  bl(0.0, 0.034, 0.16, 0.302, 0.038, M.gunmetal, 0.004);
  bl(0.036, 0.165, 0.268, 0.296, 0.026, M.gunmetal, 0.003);
  bl(0.036, 0.064, 0.16, 0.266, 0.026, M.gunmetal, 0.003);
  { const fin = rbox(0.0012, 0.026, 0.008, 0.0004, 1); const im = new THREE.InstancedMesh(fin, M.blackAlu, 30); const m4 = new THREE.Matrix4();
    for (let k = 0; k < 30; k++) { m4.makeTranslation(0.04 + k * 0.0042, 0.282, 0.03); im.setMatrixAt(k, m4); } board.add(im); }
  // CPU socket area, chipset, M.2 heatsinks, PCIe slots, 24-pin, SATA, small parts
  bl(0.075, 0.145, 0.18, 0.25, 0.006, M.plastic(0x1e2024, 0.5));
  bl(0.165, 0.228, 0.025, 0.085, 0.014, M.gunmetal, 0.004);
  bl(0.04, 0.15, 0.092, 0.112, 0.006, M.gunmetal, 0.002);
  bl(0.04, 0.15, 0.04, 0.06, 0.006, M.gunmetal, 0.002);
  bl(0.228, 0.242, 0.17, 0.22, 0.016, M.plastic(0x0d0e10, 0.6), 0.0015);           // 24-pin socket
  bl(0.212, 0.226, 0.03, 0.07, 0.008, M.plastic(0x0d0e10, 0.6), 0.001);            // SATA
  { const R = rng(17); const cap = cyl(0.003, 0.003, 0.008, 12); const im = new THREE.InstancedMesh(cap, M.alu, 18); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
    for (let k = 0; k < 18; k++) { m4.compose(V(0.07 + R() * 0.09, 0.06 + R() * 0.1, 0.004), q, V(1, 1, 1)); im.setMatrixAt(k, m4); } board.add(im); }
  // DIMM slots + RAM
  const ledRam = [];
  for (let k = 0; k < 4; k++) {
    const u = 0.172 + k * 0.0095;
    bl(u - 0.003, u + 0.003, 0.155, 0.292, 0.007, M.plastic(0x101113, 0.5), 0.001);
    const st = ramStick(M); st.rotation.z = Math.PI / 2; st.rotation.y = Math.PI / 2;
    // stick: its length along v, height along w (towards the glass), thickness along u
    st.rotation.set(0, 0, 0);
    const holder = new THREE.Group(); holder.position.set(u, 0.2235, 0.004);
    holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)));
    holder.add(st); board.add(holder); ledRam.push(st.userData.bar);
  }
  // AIO pump block on the CPU
  const pump = new THREE.Group(); pump.position.set(0.11, 0.215, 0.006); board.add(pump);
  add(pump, rbox(0.058, 0.058, 0.012, 0.006, 3), M.blackAlu, 0, 0, 0.006);
  add(pump, cyl(0.03, 0.032, 0.026, 48), M.blackAlu, 0, 0, 0.025, Math.PI / 2, 0, 0);
  const pumpCap = add(pump, cyl(0.026, 0.026, 0.003, 48), new THREE.MeshPhysicalMaterial({ color: 0x0c0d10, metalness: 0.9, roughness: 0.12, clearcoat: 1 }), 0, 0, 0.0395, Math.PI / 2, 0, 0);
  const pumpRing = new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.0018, 10, 64), M.ledInstanced(3.0)); pumpRing.position.z = 0.0385; pumpRing.userData.noAO = true; pump.add(pumpRing);
  const pumpRingMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); pumpRing.material = pumpRingMat;
  // fittings for the tubes (towards the front)
  for (const dv of [-0.014, 0.014]) add(pump, cyl(0.006, 0.006, 0.014, 16), M.chrome, 0.034, dv, 0.025, 0, 0, Math.PI / 2);

  // ---- fans: 3 front (behind the front glass, on a 360 radiator), 2 top exhaust, 1 rear
  const fans = [];
  const ringMat = M.ledInstanced(3.2);
  const frontZ = D / 2 - 0.03;
  const rad = add(body, rbox(0.122, 0.39, 0.027, 0.004, 2), M.blackAlu, -0.01, shH + 0.2, frontZ - 0.042);
  { const fin = rbox(0.112, 0.0007, 0.024, 0.0003, 1); const im = new THREE.InstancedMesh(fin, M.gunmetal, 120); const m4 = new THREE.Matrix4();
    for (let k = 0; k < 120; k++) { m4.makeTranslation(-0.01, shH + 0.012 + k * 0.0031, frontZ - 0.042); im.setMatrixAt(k, m4); } body.add(im); }
  for (let k = 0; k < 3; k++) { const f = fan(M, { size: 0.12 }); f.position.set(-0.01, shH + 0.075 + k * 0.124, frontZ - 0.012); body.add(f); fans.push({ f, ph: k * 0.7, rps: 2.2, hue0: k * 0.08 }); }
  for (let k = 0; k < 2; k++) { const f = fan(M, { size: 0.12 }); f.rotation.x = -Math.PI / 2; f.position.set(-0.01, H - 0.025, -0.08 - k * 0.124 + 0.12); body.add(f); fans.push({ f, ph: 1.3 + k, rps: 1.9, hue0: 0.3 + k * 0.08 }); }
  { const f = fan(M, { size: 0.12 }); f.rotation.y = Math.PI; f.position.set(0.0, H - 0.1, -D / 2 + 0.022); body.add(f); fans.push({ f, ph: 2.1, rps: 2.0, hue0: 0.5 }); }

  // ---- the GPU
  let gpu = null;
  if (o.gpu !== false) {
    try { const mod = await import('./gpu.js'); if (mod && mod.makeGPU) gpu = mod.makeGPU({ M }); } catch (e) { gpu = null; }
    if (!gpu) gpu = placeholderGPU(M);
    const gg = gpu.group;
    gg.rotation.set(Math.PI / 2, 0, 0);
    gg.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(gg);
    // the card's PCIe finger point in the board frame; put the bracket end at the case's rear wall (u ~ -0.006)
    const sp = gpu.slotPoint.clone().applyEuler(gg.rotation);
    const vSlot = 0.135, wSlot = 0.0115;
    const uOff = -0.006 - bb.min.x;                                  // shift so the card's rear end sits at u = -0.006
    gg.position.set(uOff, vSlot - sp.y, wSlot - sp.z);
    board.add(gg);
    bl(uOff + sp.x - 0.045, uOff + sp.x + 0.045, vSlot - 0.004, vSlot + 0.004, 0.011, M.plastic(0x0f1012, 0.5), 0.001);
    add(board, rbox(0.09, 0.0088, 0.0102, 0.001, 1), M.steel, uOff + sp.x, vSlot, 0.0058);
  }
  const gpuLight = new THREE.PointLight(0x2f95ff, 0, 0.28, 2.0);
  gpuLight.position.set(-0.04, shH + 0.1, -0.06); body.add(gpuLight);   // mid-air under the card: near a surface it burns a hot spot

  // ---- sleeved cables: 24-pin (from the shroud to the socket), CPU 8-pin (top-left), GPU 12V (shroud -> card top)
  const sleeve = o.sleeveMat || M.fabric(0x1a1b1f, 0x9aa4b4);
  const P = (u, v, w) => { const p = V(u, v, w); board.localToWorld(p); body.worldToLocal(p); return p; };
  body.updateMatrixWorld(true);
  for (let k = 0; k < 6; k++) {
    const dv = 0.17 + k * 0.0085;
    body.add(cable([P(0.242, dv, 0.012), P(0.26, dv, 0.03), V(-0.02 + k * 0.0, shH + 0.02, D / 2 - 0.095 + k * 0.004), V(0.0, shH - 0.01, D / 2 - 0.1 + k * 0.004)], 0.0026, sleeve, 24));
  }
  for (let k = 0; k < 3; k++) body.add(cable([P(0.02 + k * 0.006, 0.3, 0.01), P(0.02 + k * 0.006, 0.31, 0.03), V(W / 2 - 0.03, H - 0.02, -D / 2 + 0.06 + k * 0.006)], 0.0024, sleeve, 16));
  if (gpu) { for (let k = 0; k < 4; k++) body.add(cable([V(-0.03 - k * 0.006, shH, 0.03), V(-0.035 - k * 0.006, shH + 0.04, 0.03), V(-0.04 - k * 0.006, shH + 0.075, 0.02)], 0.0024, sleeve, 16)); }
  // AIO tubes: pump -> radiator (two sleeved curves)
  for (const dv of [-0.014, 0.014]) body.add(cable([P(0.155, 0.215 + dv, 0.031), P(0.2, 0.215 + dv, 0.04), V(-0.03, shH + 0.26 + dv * 3, frontZ - 0.1), V(-0.02, shH + 0.3 + dv * 3, frontZ - 0.06)], 0.0055, M.fabric(0x141518, 0x8a94a4), 40));

  const topStrip = add(body, rbox(0.004, 0.003, D - 0.08, 0.0012, 1), M.emissive(0xdfe9ff, 1.25), -W / 2 + 0.03, H - 0.016, 0); topStrip.castShadow = false; topStrip.userData.noAO = true;
  const inFill = new THREE.PointLight(0xdfe9ff, 0.5, 0.7, 1.4); inFill.position.set(-0.07, H - 0.06, 0.0); body.add(inFill);
  // interior RGB spill (one soft point light following the cycle) - keeps the interior lit through the glass
  const spill = new THREE.PointLight(0x9c7cff, 0.0, 0.8, 1.2); spill.position.set(-0.095, H * 0.78, 0.1); body.add(spill);

  // ---- animation
  const st = { mode: 'cycle', color: new THREE.Color(0x2f95ff), k: 1, power: 1, gpu: 0, speed: o.rgbSpeed ?? 0.07 };
  pc.userData.setRgb = (r) => { Object.assign(st, r); if (r.color != null) st.color = new THREE.Color(r.color); };
  pc.userData.setPower = (k) => { st.power = k; };
  pc.userData.setGpuGlow = (k) => { st.gpu = k; };
  const tmp = new THREE.Color();
  pc.userData.update = (t) => {
    const pw = st.power, base = (a, off = 0) => (st.mode === 'solid' ? tmp.copy(st.color) : (st.mode === 'rainbow' ? hsl(off + a - t * st.speed, 1, 0.52) : palette(off + a - t * st.speed))).clone().multiplyScalar(pw * st.k);
    for (const { f, ph, rps, hue0 } of fans) { f.userData.spin(t * pw, rps, ph); f.userData.colors((a) => base(a * 0.22, hue0), 0.16 * pw); }
    pumpRingMat.color.copy(base(0.0, 0.62)).multiplyScalar(2.6);
    ledRam.forEach((b, i) => { b.material.color.copy(base(0.0, 0.15 + i * 0.05)).multiplyScalar(2.2); });
    shStrip.material = M.ledInstanced(2.4); shStrip.material.color.copy(base(0, 0.4)).multiplyScalar(2.2);
    spill.color.copy(base(0, 0.3)); spill.intensity = 0.45 * pw;
    pwrRing.material.emissiveIntensity = 1.5 * pw; inFill.intensity = 0.5 * pw; topStrip.material.emissiveIntensity = 1.25 * pw;
    if (gpu) {
      gpu.update && gpu.update(t * Math.max(0.15, pw));
      const lb = gpu.parts && gpu.parts.lightbar;
      const lb2 = gpu.lightbar || lb;
      if (lb2 && lb2.material && lb2.material.emissive) { const lb = lb2; lb.material.emissive.setRGB(1, 1, 1).lerp(new THREE.Color(0x2f95ff), st.gpu); lb.material.emissiveIntensity = (1.2 + 2.4 * st.gpu) * pw; }
    }
    gpuLight.intensity = st.gpu * (0.9 + 0.1 * Math.sin(t * 4.0)) * 1.6;
  };
  // the strip needs its own material (per-PC colour)
  shStrip.material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  pc.userData.update = ((u) => (t) => { const m = shStrip.material; u(t); shStrip.material = m; m.color.copy((st.mode === 'solid' ? st.color : palette(0.4 - t * st.speed))).multiplyScalar(2.2 * st.power * st.k); })(pc.userData.update);
  pc.userData.update(0);
  pc.userData.gpu = gpu; pc.userData.board = board; pc.userData.fans = fans; pc.userData.size = { W, H: H + FT, D };
  pc.userData.anchors = { gpu: V(0.0, FT + 0.28, -0.07), top: V(0, FT + H, 0), front: V(0, FT + H / 2, D / 2), side: V(-W / 2, FT + H / 2, 0) };
  return pc;
}
