/* K3D gpu - the hero graphics card: RTX 4090 / 5090 Founders-Edition inspired, UNBRANDED (no NVIDIA / GeForce marks).
   import { makeGPU } from './assets/k3d/gpu.js';
   const g = makeGPU({ M });          // M = optional material overrides (materials.js) by key
   scene.add(g.group); ... g.update(t);   // fans spin, light bar breathes - a pure function of t
   Units: metres, 0.304 x 0.137 x 0.058 (a 3-slot card). Origin = card centre.
     +X: from the PCIe bracket (at -X) to the far end   +Y: top edge (light bar + 12V-2x6 socket); PCIe fingers at -Y
     +Z: fan side (front)                                -Z: backplate
   In an ATX tower: fans face DOWN, the top edge faces the glass, the bracket sits at the case rear:
     g.group.rotation.set(Math.PI / 2, 0, 0) puts the fans down and the top edge toward -Z of the case; adjust to taste.
   Parts for close-ups: g.parts.cooler (shroud + frame + fans + fins + light bar; lift it to show the board),
     g.parts.pcb (board, GPU die, 12 VRAM chips, VRM, fingers, 12V-2x6), g.parts.backplate, g.parts.bracket,
     g.vram[i].material (emissive; g.setVram(i, k) lights chip i at 0..1), g.lift(p) (0..1 cooler off), g.slotPoint. */
import { THREE, rng, rbox, rrect, rrectEnd, circle, poly, extrude, grid, latheZ, inst, T, mesh, mats, mergeGeometries, pcbTexture, dieTexture, chipGlowTexture, clamp, lerp } from './hw.js';

export const GPU_DIM = { L: 0.304, H: 0.137, T: 0.058 };

/* one fan blade: a swept, twisted, cambered thin solid between r0 and r1 */
function bladeGeo({ r0 = 0.0175, r1 = 0.051, c0 = 0.017, c1 = 0.026, sweep = 0.45, p0 = 40, p1 = 23, camber = 0.06, thick = 0.001 } = {}) {
  const pt = (u, v, w) => {
    const r = r0 + (r1 - r0) * u;
    const tip = u > 0.78 ? Math.sqrt(Math.max(0.05, 1 - ((u - 0.78) / 0.22) ** 2 * 0.8)) : 1;
    const chord = (c0 + (c1 - c0) * u) * tip;
    const cw = chord / r, thc = sweep * Math.pow(u, 1.4), th = thc + (v - 0.5) * cw;
    const pitch = ((p0 + (p1 - p0) * u) * Math.PI) / 180;
    const z = (v - 0.5) * chord * Math.tan(pitch) + camber * (1 - (2 * v - 1) ** 2) * chord + (w - 0.5) * thick;
    return [r * Math.cos(th), r * Math.sin(th), z];
  };
  const parts = [
    grid(14, 7, (u, v) => pt(u, v, 1)),
    grid(14, 7, (u, v) => pt(u, 1 - v, 0)),
    grid(14, 1, (u, w) => pt(u, 0, w)),
    grid(14, 1, (u, w) => pt(u, 1, 1 - w)),
    grid(7, 1, (v, w) => pt(1, v, 1 - w)),
  ];
  return mergeGeometries(parts);
}

function makeFan(M, { R = 0.051, hubR = 0.0185, blades = 11, seed = 1 } = {}) {
  const fan = new THREE.Group(), rotor = new THREE.Group();
  fan.add(rotor);
  const bg = bladeGeo({ r0: hubR - 0.001, r1: R - 0.0006 });
  const step = (Math.PI * 2) / blades;
  rotor.add(inst(bg, M.fanBlade, Array.from({ length: blades }, (_, i) => T(0, 0, 0, 0, 0, i * step + seed * 0.3))));
  // a thin tip ring ties the blades together (reads cleanly when spinning)
  const ring = latheZ([[R - 0.0007, -0.0032], [R + 0.0006, -0.0034], [R + 0.0011, -0.0026], [R + 0.0011, 0.0026], [R + 0.0006, 0.0034], [R - 0.0007, 0.0032], [R - 0.0007, -0.0032]], 128);
  rotor.add(mesh(ring, M.fanBlade));
  // hub: a domed glossy cap with a fine silver ring
  const hub = latheZ([[0, 0.0048], [0.006, 0.0047], [0.011, 0.0043], [0.0155, 0.0036], [hubR, 0.0024], [hubR + 0.0002, 0.0012], [hubR + 0.0002, -0.0045], [hubR - 0.0012, -0.0055]], 72);
  rotor.add(mesh(hub, M.fanHub));
  const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.00028, 8, 96), M.nickel);
  capRing.position.z = 0.00445; rotor.add(capRing);
  // stator behind the rotor: motor housing + 4 struts
  const stator = new THREE.Group(); stator.position.z = -0.0095; fan.add(stator);
  stator.add(mesh(new THREE.CylinderGeometry(hubR * 0.92, hubR * 0.92, 0.006, 48).rotateX(Math.PI / 2), M.shroudDeep));
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2, len = R + 0.004 - hubR * 0.8;
    const s = mesh(rbox(len, 0.0036, 0.0026, 0.0008), M.shroudDeep, Math.cos(a) * (hubR * 0.8 + len / 2), Math.sin(a) * (hubR * 0.8 + len / 2), 0);
    s.rotation.z = a; stator.add(s);
  }
  return { fan, rotor };
}

/* the silver centre bridge between the fans: a bowtie hugging both fan bezels (the FE "X" frame) */
function bridgeShape(x1, x2, Rb, yT, wMid, wTop) {
  const n = 36, right = [], left = [];
  for (let i = 0; i <= n; i++) {
    const y = yT - (2 * yT * i) / n;
    const lineX = wMid + (wTop - wMid) * Math.abs(y) / yT;
    const cx2 = Math.abs(y) < Rb ? x2 - Math.sqrt(Rb * Rb - y * y) : 1;
    right.push([Math.min(lineX, cx2), y]);
    const cx1 = Math.abs(y) < Rb ? x1 + Math.sqrt(Rb * Rb - y * y) : -1;
    left.push([Math.max(-lineX, cx1), y]);
  }
  return poly([...right, ...left.reverse()]);
}

/* DisplayPort / HDMI outlines in the bracket plane (sx = card z, sy = card y) */
function dpOutline(cz, cy, w = 0.0063, h = 0.016, PathT = THREE.Path, grow = 0) {
  const a = w / 2 + grow, b = h / 2 + grow, c = 0.0022;
  return poly([[cz - a, cy - b], [cz + a, cy - b], [cz + a, cy + b - c], [cz + a - c, cy + b], [cz - a, cy + b]], PathT);
}
function hdmiOutline(cz, cy, PathT = THREE.Path, grow = 0) {
  const w = 0.0046 / 2 + grow, t = 0.014 / 2 + grow, bt = 0.0105 / 2 + grow;
  return poly([[cz - w, cy - t], [cz + w, cy - bt], [cz + w, cy + bt], [cz - w, cy + t]], PathT);
}

export function makeGPU(opts = {}) {
  const M = mats(opts.M);
  const { L, H, T: TH } = GPU_DIM;
  const zF = TH / 2, zB = -TH / 2, bw = 0.0045;
  const group = new THREE.Group(); group.name = 'gpu';
  const cooler = new THREE.Group(); cooler.name = 'cooler';
  const pcb = new THREE.Group(); pcb.name = 'pcb';
  const backplate = new THREE.Group(); backplate.name = 'backplate';
  const bracket = new THREE.Group(); bracket.name = 'bracket';
  group.add(pcb, cooler, backplate, bracket);

  const fanX = [-0.074, 0.074], R = 0.051, Rb = 0.0585;

  /* ---------- frame: a brushed-silver front rim, a dark back rim, solid end caps; the fin stack shows between the
     rims along both long edges (flow-through look) ---------- */
  const zRimF = zF - 0.022, zRimB = zB + 0.009, endW = 0.016;
  const ring = () => { const s = rrect(L, H, 0.010); s.holes.push(rrect(L - 2 * bw, H - 2 * bw, 0.006, 0, 0, THREE.Path)); return s; };
  cooler.add(mesh(extrude(ring(), zF - zRimF, 0.0014, 32, 4), M.silver, 0, 0, zRimF));
  cooler.add(mesh(extrude(ring(), zRimB - zB, 0.0012, 32, 4), M.gunmetal, 0, 0, zB));
  [-1, 1].forEach((s) => {
    const cap = rrectEnd(s * (L / 2 - endW), s * L / 2, H, 0.010);
    cap.holes.push(rrect(endW - bw - 0.002, H - 2 * bw, 0.003, s * (L / 2 - endW / 2 - bw / 2 + 0.001), 0, THREE.Path));
    cooler.add(mesh(extrude(cap, zRimF - zRimB + 0.002, 0.0006, 24, 2), M.silverSatin, 0, 0, zRimB - 0.001));
  });
  // posts that tie the rims together every so often along the long edges
  [[-0.122, -1], [0.122, -1], [0.0, -1], [0.122, 1]].forEach(([x, s]) => (cooler.add(mesh(rbox(0.004, 0.003, zRimF - zRimB + 0.001, 0.0008), M.shroudDeep, x, s * (H / 2 - 0.0016), (zRimF + zRimB) / 2))));

  /* ---------- front shroud with two fan openings ---------- */
  const sh = rrect(L - 2 * bw + 0.0006, H - 2 * bw + 0.0006, 0.0065);
  fanX.forEach((x) => sh.holes.push(circle(x, 0, Rb)));
  cooler.add(mesh(extrude(sh, 0.0026, 0.0007, 96), M.shroud, 0, 0, zF - 0.0028));
  // bowtie bridge, slightly proud
  cooler.add(mesh(extrude(bridgeShape(fanX[0], fanX[1], Rb + 0.0022, H / 2 - bw + 0.0002, 0.0105, 0.036), 0.0016, 0.0005), M.silver, 0, 0, zF - 0.0009));
  // end chevrons on the front, echoing the frame
  [-1, 1].forEach((s) => {
    const xe = s * (L / 2 - bw), xi = s * (L / 2 - bw - 0.0075);
    const ch = poly(s > 0 ? [[xi, H / 2 - bw], [xe, H / 2 - bw], [xe, -H / 2 + bw], [xi, -H / 2 + bw], [xi + s * 0.004, 0]] : [[xe, H / 2 - bw], [xi, H / 2 - bw], [xi + s * 0.004, 0], [xi, -H / 2 + bw], [xe, -H / 2 + bw]]);
    cooler.add(mesh(extrude(ch, 0.0016, 0.0005), M.silver, 0, 0, zF - 0.0009));
  });
  // fan bezels (bell-mouth lips) + duct walls
  const lip = latheZ([[Rb + 0.0012, -0.0004], [Rb + 0.0012, 0.0006], [Rb + 0.0002, 0.0011], [Rb - 0.0026, 0.0011], [Rb - 0.0044, 0.0004], [R + 0.0024, -0.0018], [R + 0.0016, -0.0042], [R + 0.0016, -0.0215]], 128);
  const fans = [];
  fanX.forEach((x, i) => {
    const l = mesh(lip, M.gunmetal, x, 0, zF); l.material = M.gunmetal; cooler.add(l);
    const f = makeFan(M, { R, seed: i + 1 });
    f.fan.position.set(x, 0, zF - 0.0085); cooler.add(f.fan); fans.push(f.rotor);
  });

  /* ---------- fin stacks + heat pipes (seen through the fans and the flow-through window) ---------- */
  const pcbX1 = 0.018, pcbZ0 = zB + 0.0055, pcbT = 0.0016, pcbTop = pcbZ0 + pcbT;
  const finPitch = 0.0021, finY = H - 0.0045;
  const zTopFin = zF - 0.0225;
  const zA0 = zRimB - 0.0005, zB0 = zB + 0.0035, zMid = (zRimF + zRimB) / 2;
  const finsA = [], finsB = [];
  for (let x = -L / 2 + bw + 0.006; x < L / 2 - bw - 0.004; x += finPitch) (x < pcbX1 + 0.002 ? finsA : finsB).push(T(x, 0, 0));
  const fa = inst(new THREE.BoxGeometry(0.00035, finY, zTopFin - zA0), M.fin, finsA); fa.position.z = (zTopFin + zA0) / 2; cooler.add(fa);
  const fb = inst(new THREE.BoxGeometry(0.00035, finY, zTopFin - zB0), M.fin, finsB); fb.position.z = (zTopFin + zB0) / 2; cooler.add(fb);
  // fin-stack top rails (they catch a line of light between the blades)
  [-1, 1].forEach((s) => cooler.add(mesh(rbox(L - 2 * bw - 0.01, 0.0022, 0.0035, 0.0008), M.finDark, 0, s * (finY / 2 - 0.0011), zTopFin - 0.0015)));
  const pipeG = new THREE.CapsuleGeometry(0.0029, 0.245, 8, 20).rotateZ(Math.PI / 2);
  [-0.036, -0.012, 0.012, 0.036].forEach((y, i) => cooler.add(mesh(pipeG, M.copper, 0.006 + (i % 2) * 0.004, y, (zTopFin + zA0) / 2 + 0.001)));

  /* ---------- light bar + 12V-2x6 on the top edge ---------- */
  const lbX = -0.058, lbW = 0.082;
  const plX0 = lbX - lbW / 2 - 0.012, plX1 = 0.026;   // a solid top-edge plate carries the light bar and the power socket
  cooler.add(mesh(rbox(plX1 - plX0, 0.004, zRimF - zRimB + 0.002, 0.001), M.silverSatin, (plX0 + plX1) / 2, H / 2 - 0.002, zMid));
  cooler.add(mesh(rbox(lbW + 0.006, 0.0016, 0.013, 0.0007), M.shroudDeep, lbX, H / 2 + 0.0002, zMid));
  const lightbar = mesh(rbox(lbW, 0.0018, 0.0042, 0.0008), M.light.clone(), lbX, H / 2 + 0.0004, zMid, { cast: false });
  lightbar.name = 'lightbar'; cooler.add(lightbar);
  // two short engraved strokes either side of the bar (unbranded)
  [-1, 1].forEach((s) => cooler.add(mesh(rbox(0.006, 0.0012, 0.0012, 0.0005), M.gunmetal, lbX + s * (lbW / 2 + 0.008), H / 2 + 0.0002, zMid)));
  // screws along the top edge of the frame
  const screwG = latheZ([[0, 0.0007], [0.0012, 0.00065], [0.0019, 0.0003], [0.0021, 0], [0.0021, -0.0004]], 24);
  const screwTop = [[-0.14, 0.006], [0.14, 0.006], [-0.14, -0.018], [0.14, -0.018]].map(([x, z]) => T(x, H / 2 + 0.0001, z, -Math.PI / 2, 0, 0));
  cooler.add(inst(screwG, M.gunmetal, screwTop));

  /* ---------- PCB with the GPU, 12 VRAM chips, VRM, PCIe fingers ---------- */
  const px0 = -L / 2 + 0.004, py0 = -H / 2 + 0.004, py1 = H / 2 - 0.010;
  const fx0 = -L / 2 + 0.045, fW = 0.089, fy0 = -H / 2 - 0.0085, notchX = fx0 + 0.0117;
  const board = poly([[px0, py0], [fx0 - 0.003, py0], [fx0 - 0.003, fy0 + 0.004], [fx0, fy0], [notchX - 0.001, fy0], [notchX - 0.001, fy0 + 0.0075], [notchX + 0.001, fy0 + 0.0075], [notchX + 0.001, fy0],
    [fx0 + fW, fy0], [fx0 + fW + 0.003, fy0 + 0.004], [fx0 + fW + 0.003, py0], [pcbX1, py0], [pcbX1, py1], [px0, py1]]);
  const boardG = extrude(board, pcbT, 0.0003, 4, 1);
  const bw_ = pcbX1 - px0, bh_ = py1 - fy0;
  const pcbMat = M.pcbBoard || new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  if (!M.pcbBoard) { const tx = pcbTexture(1280, 1024, 11); tx.repeat.set(1 / bw_, 1 / bh_); tx.offset.set(-px0 / bw_, -fy0 / bh_); pcbMat.map = tx; }
  pcb.add(mesh(boardG, pcbMat, 0, 0, pcbZ0));
  // gold fingers both faces, with the key gap
  const fingers = [];
  for (let x = fx0 + 0.0006; x < fx0 + fW - 0.0004; x += 0.001) {
    if (Math.abs(x - notchX) < 0.0016) continue;
    fingers.push(T(x, fy0 + 0.0039, pcbTop + 0.00004), T(x, fy0 + 0.0039, pcbZ0 - 0.00004));
  }
  pcb.add(inst(new THREE.BoxGeometry(0.0007, 0.0066, 0.00008), M.gold, fingers));
  // GPU package + die
  const dX = -0.072, dY = -0.004, zc = pcbTop;
  pcb.add(mesh(rbox(0.046, 0.046, 0.0012, 0.0005), M.substrate || new THREE.MeshPhysicalMaterial({ color: 0x1d3328, roughness: 0.45, clearcoat: 0.6 }), dX, dY, zc + 0.0006));
  const dieMat = M.die.clone(); dieMat.map = dieTexture(512, 512, 5, 'gpu');
  const die = mesh(rbox(0.026, 0.024, 0.0008, 0.0002), dieMat, dX, dY, zc + 0.0016); die.name = 'die'; pcb.add(die);
  const R1 = rng(21), smdPkg = [];
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; const rr = 0.0185 + (i % 2) * 0.0015; smdPkg.push(T(dX + Math.cos(a) * rr * 1.05, dY + Math.sin(a) * rr, zc + 0.0014)); }
  pcb.add(inst(new THREE.BoxGeometry(0.0012, 0.0007, 0.0005), M.smd, smdPkg));
  // 12 VRAM chips around the die (24 GB)
  const vramPos = [];
  [-0.03, -0.01, 0.01, 0.03].forEach((x) => { vramPos.push([dX + x, dY + 0.039]); vramPos.push([dX + x, dY - 0.039]); });
  [-0.012, 0.012].forEach((y) => { vramPos.push([dX - 0.041, dY + y]); vramPos.push([dX + 0.041, dY + y]); });
  const vramG = rbox(0.014, 0.012, 0.0011, 0.0003);
  const vram = vramPos.map(([x, y], i) => {
    const m = M.epoxy.clone(); m.emissive = new THREE.Color(0x2f95ff); m.emissiveIntensity = 0; m.emissiveMap = chipGlowTexture();
    const c = mesh(vramG, m, x, y, zc + 0.00055); c.name = 'vram' + i; pcb.add(c);
    return c;
  });
  const dots = vramPos.map(([x, y]) => T(x - 0.0055, y + 0.0042, zc + 0.00112));
  pcb.add(inst(new THREE.CylinderGeometry(0.0005, 0.0005, 0.00004, 12).rotateX(Math.PI / 2), M.plasticGrey, dots));
  // VRM: chokes, power stages, polymer caps
  const chokes = [], stages = [], caps = [];
  for (let y = -0.052; y <= 0.046; y += 0.0086) { chokes.push(T(-0.010, y, zc + 0.0023)); stages.push(T(-0.0185, y, zc + 0.0005)); caps.push(T(0.0055, y + 0.002, zc + 0.002)); }
  for (let y = -0.040; y <= 0.034; y += 0.0086) { chokes.push(T(-0.128, y, zc + 0.0023)); stages.push(T(-0.1195, y, zc + 0.0005)); }
  pcb.add(inst(rbox(0.0068, 0.0068, 0.0046, 0.0008), M.choke, chokes));
  pcb.add(inst(rbox(0.005, 0.0052, 0.001, 0.0002), M.epoxy, stages));
  pcb.add(inst(new THREE.CylinderGeometry(0.0024, 0.0024, 0.004, 24).rotateX(Math.PI / 2), M.cap, caps));
  // SMD scatter in free areas
  const keep = [[dX, dY, 0.06, 0.092], [dX, dY, 0.096, 0.04], [-0.01, 0, 0.03, 0.12], [-0.128, 0, 0.02, 0.09], [-0.145, -0.005, 0.02, 0.08]];
  const R2 = rng(5), smd = [];
  for (let i = 0; i < 700 && smd.length < 260; i++) {
    const x = px0 + 0.004 + R2() * (pcbX1 - px0 - 0.008), y = py0 + 0.004 + R2() * (py1 - py0 - 0.008);
    if (keep.some(([cx, cy, w, h]) => Math.abs(x - cx) < w / 2 && Math.abs(y - cy) < h / 2)) continue;
    smd.push(T(x, y, zc + 0.0003, 0, 0, R2() < 0.5 ? 0 : Math.PI / 2));
  }
  pcb.add(inst(new THREE.BoxGeometry(0.0016, 0.0008, 0.0006), M.smd, smd));
  // 12V-2x6 socket: sits in a dark recess on the top edge
  const pwX = 0.0045, sockTop = H / 2 + 0.0026;
  pcb.add(mesh(rbox(0.030, 0.0016, 0.0145, 0.0006), M.shroudDeep, pwX, H / 2 + 0.0002, zMid));
  pcb.add(mesh(rbox(0.0206, 0.012, 0.0086, 0.0009), M.plastic, pwX, sockTop - 0.006, zMid));
  const pins = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) pins.push(T(pwX - 0.0075 + i * 0.003, sockTop + 0.00003, zMid - 0.0016 + j * 0.0032));
  pcb.add(inst(rbox(0.0022, 0.0002, 0.0022, 0.0003), M.hole, pins, { cast: false }));
  const sense = [];
  for (let i = 0; i < 4; i++) sense.push(T(pwX - 0.0045 + i * 0.003, sockTop + 0.00003, zMid + 0.0035));
  pcb.add(inst(new THREE.BoxGeometry(0.0011, 0.0002, 0.0009), M.hole, sense, { cast: false }));
  pcb.add(mesh(rbox(0.006, 0.0014, 0.0016, 0.0004), M.plastic, pwX, sockTop - 0.0004, zMid - 0.0052)); // latch

  /* ---------- backplate with the flow-through window ---------- */
  const bp = rrect(L - 2 * bw + 0.0006, H - 2 * bw + 0.0006, 0.0065);
  const winX = 0.081, winW = 0.096, winH = 0.104;
  bp.holes.push(rrect(winW, winH, 0.009, winX, 0, THREE.Path));
  backplate.add(mesh(extrude(bp, 0.0024, 0.0006, 48), M.shroud, 0, 0, zB));
  for (let i = 0; i < 9; i++) {
    const y = -winH / 2 + 0.009 + (i * (winH - 0.018)) / 8;
    backplate.add(mesh(rbox(winW + 0.002, 0.0024, 0.0018, 0.0007), M.silverSatin, winX, y, zB + 0.0012));
  }
  // back bridge + stamped X-bracket plate behind the die
  backplate.add(mesh(extrude(rrect(0.006, H - 2 * bw, 0.002), 0.0014, 0.0004), M.silver, winX - winW / 2 - 0.009, 0, zB - 0.0006));
  backplate.add(mesh(extrude(rrect(0.07, 0.07, 0.008), 0.0012, 0.0004), M.gunmetal, dX, dY, zB - 0.0007));
  const bscrews = [[dX - 0.026, dY - 0.026], [dX + 0.026, dY - 0.026], [dX - 0.026, dY + 0.026], [dX + 0.026, dY + 0.026],
    [-0.138, 0.054], [-0.138, -0.054], [0.02, 0.056], [0.02, -0.056], [0.142, 0.056], [0.142, -0.056]].map(([x, y]) => T(x, y, zB - 0.0006, Math.PI / 2, 0, 0));
  backplate.add(inst(screwG, M.gunmetal, bscrews));

  /* ---------- PCIe bracket with DP x3 + HDMI and a hex vent ---------- */
  const yb0 = -H / 2 - 0.0035, yb1 = yb0 + 0.120, zp = pcbTop + 0.0042;
  const portsY = [-0.047, -0.0255, -0.004, 0.0175];
  const br = poly([[zB - 0.0008, yb0], [zF + 0.0008, yb0], [zF + 0.0008, yb1], [zB - 0.0008, yb1]]);
  portsY.forEach((y, i) => br.holes.push(i === 3 ? hdmiOutline(zp, y) : dpOutline(zp, y)));
  const hexR = 0.00235, dzh = hexR * 2.05, dyh = hexR * 1.8;
  for (let c = 0; ; c++) {
    const z = zp + 0.0085 + c * dzh * 0.87; if (z > zF - 0.003) break;
    for (let y = yb0 + 0.006 + (c % 2) * dyh / 2; y < yb1 - 0.006; y += dyh) {
      const h = new THREE.Path(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; const p = [z + Math.cos(a) * hexR * 0.86, y + Math.sin(a) * hexR * 0.86]; k ? h.lineTo(...p) : h.moveTo(...p); } h.closePath();
      br.holes.push(h);
    }
  }
  for (let y = 0.031; y < yb1 - 0.006; y += dyh) { const z = zp; const h = new THREE.Path(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; const p = [z + Math.cos(a) * hexR * 0.86, y + Math.sin(a) * hexR * 0.86]; k ? h.lineTo(...p) : h.moveTo(...p); } h.closePath(); br.holes.push(h); }
  const brG = extrude(br, 0.0011, 0.0003, 6, 1); brG.rotateY(-Math.PI / 2);
  bracket.add(mesh(brG, M.steel, -L / 2 - 0.0004, 0, 0));
  bracket.add(mesh(rbox(0.011, 0.0011, zF - zB + 0.0016, 0.0003), M.steel, -L / 2 - 0.0015 - 0.0055, yb1 - 0.00055, 0));
  bracket.add(mesh(rbox(0.0011, 0.009, 0.0105, 0.0003), M.steel, -L / 2 - 0.001, yb0 - 0.0045, zB + 0.009));
  // port shells + tongues
  portsY.forEach((y, i) => {
    const shp = i === 3 ? hdmiOutline(zp, y, THREE.Shape, 0.0004) : dpOutline(zp, y, 0.0063, 0.016, THREE.Shape, 0.0004);
    shp.holes.push(i === 3 ? hdmiOutline(zp, y) : dpOutline(zp, y));
    const g = extrude(shp, 0.009, 0.0001, 6, 1); g.rotateY(-Math.PI / 2);
    bracket.add(mesh(g, M.nickel, -L / 2 + 0.0088, 0, 0));
    const back = i === 3 ? hdmiOutline(zp, y, THREE.Shape) : dpOutline(zp, y, 0.0063, 0.016, THREE.Shape);
    const bg = extrude(back, 0.001, 0, 4, 1); bg.rotateY(-Math.PI / 2);
    bracket.add(mesh(bg, M.plastic, -L / 2 + 0.0075, 0, 0));
    bracket.add(mesh(rbox(0.006, i === 3 ? 0.010 : 0.0118, 0.0012, 0.0003), M.plastic, -L / 2 + 0.0035, y, zp + (i === 3 ? 0 : -0.0006)));
  });

  /* ---------- API ---------- */
  group.traverse((o) => { if (o.isMesh) { o.castShadow = o.castShadow !== false; o.receiveShadow = true; } });
  lightbar.castShadow = false;
  const coolerHome = cooler.position.clone();
  const api = {
    group, cooler, pcb, backplate, bracket, fans, vram, lightbar, die,
    parts: { cooler, pcb, backplate, bracket, fans, vram, lightbar, die },
    dim: GPU_DIM,
    slotPoint: new THREE.Vector3(fx0 + fW / 2, fy0, pcbZ0 + pcbT / 2),
    rps: opts.rps ?? 1.15,
    update(t) {
      fans.forEach((r, i) => { r.rotation.z = -(t * api.rps + i * 0.17) * Math.PI * 2; });
      lightbar.material.emissiveIntensity = (opts.lightIntensity ?? 3.2) * (0.92 + 0.08 * Math.sin(t * 1.3));
    },
    setVram(i, k, color) { const m = vram[i].material; if (color != null) m.emissive.set(color); m.emissiveIntensity = k * 2.2; },
    // cooler off: rises along +Z (away from the board) and drifts along +Y; opacity to 'fade' (0..1)
    lift(p, { dz = 0.085, dy = 0.03, fade = 0 } = {}) {
      cooler.position.set(coolerHome.x, coolerHome.y + dy * p, coolerHome.z + dz * p);
      if (fade) api.coolerOpacity(1 - fade * p);
    },
    coolerOpacity(a) {
      if (!api._cm) { api._cm = new Map(); cooler.traverse((o) => { if (o.isMesh) { const m = o.material.clone(); m.transparent = true; api._cm.set(o, m); o.material = m; } }); }
      api._cm.forEach((m, o) => { m.opacity = a; m.depthWrite = a > 0.98; o.castShadow = a > 0.5; o.visible = a > 0.01; });
    },
  };
  api.update(0);
  return api;
}
