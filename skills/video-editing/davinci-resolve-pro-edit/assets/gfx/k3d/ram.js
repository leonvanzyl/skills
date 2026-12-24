/* K3D ram - a DDR5 RGB memory stick (unbranded): PCB with the key notch and latch notches, 2 x 148 gold fingers, 16 DRAM
   chips + PMIC, a two-piece anodised heat spreader with a brushed accent facet, and a frosted RGB light bar on top whose
   colour flows along its length (smooth hue rotation, deterministic in t).
     import { makeRam } from './assets/k3d/ram.js';
     const r = makeRam({ M });  scene.add(r.group);  r.update(t);
   Units metres: 0.1335 long (X), PCB 0.031 tall (Y, fingers at -Y), ~0.0075 thick (Z). Origin = stick centre;
   r.bottom = y of the finger edge (stand it on a floor at y = -r.bottom).
   r.spreader (group: lift / hide it to show the chips), r.chips[] (emissive, r.setChips(k, color)), r.setRgb({mode:'cycle'|'solid', color, k}) */
import { THREE, rng, rbox, rrect, poly, extrude, inst, T, mesh, mats, pcbTexture, chipGlowTexture, canvasTex, labelTexture, clamp } from './hw.js';

export const RAM_DIM = { L: 0.1335, H: 0.031 };

export function makeRam(opts = {}) {
  const M = mats(opts.M);
  const L = RAM_DIM.L, H = RAM_DIM.H, pT = 0.00127;
  const y0 = -0.021, y1 = y0 + H;                     // PCB bottom (fingers) / top
  const group = new THREE.Group(); group.name = 'ram';
  const board = new THREE.Group(), spreader = new THREE.Group(), bar = new THREE.Group();
  group.add(board, spreader, bar);

  /* ---------- PCB ---------- */
  const nx = -0.0035, nw = 0.0012, nd = 0.0042;      // key notch (slightly off centre, DDR5)
  const ln = 0.0013, ly = y0 + 0.0165;               // latch notches on the short edges
  const s = new THREE.Shape();
  s.moveTo(-L / 2, y0 + 0.0012); s.lineTo(-L / 2 + 0.0012, y0); s.lineTo(nx - nw / 2, y0); s.lineTo(nx - nw / 2, y0 + nd - nw / 2);
  s.absarc(nx, y0 + nd - nw / 2, nw / 2, Math.PI, 0, true); s.lineTo(nx + nw / 2, y0); s.lineTo(L / 2 - 0.0012, y0); s.lineTo(L / 2, y0 + 0.0012);
  s.lineTo(L / 2, ly - ln); s.absarc(L / 2, ly, ln, -Math.PI / 2, Math.PI / 2, true); s.lineTo(L / 2, y1 - 0.0008);
  s.lineTo(L / 2 - 0.0008, y1); s.lineTo(-L / 2 + 0.0008, y1); s.lineTo(-L / 2, y1 - 0.0008);
  s.lineTo(-L / 2, ly + ln); s.absarc(-L / 2, ly, ln, Math.PI / 2, -Math.PI / 2, true); s.closePath();
  const pcbMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const tx = pcbTexture(1024, 256, opts.seed || 17, '#121417', '#1c2228'); tx.repeat.set(1 / L, 1 / H); tx.offset.set(0.5, -y0 / H); pcbMat.map = tx;
  board.add(mesh(extrude(s, pT, 0.0002, 12, 1), pcbMat, 0, 0, -pT / 2));
  const pads = [];
  for (let x = -L / 2 + 0.0035; x < L / 2 - 0.003; x += 0.00085) {
    if (Math.abs(x - nx) < 0.0011) continue;
    pads.push(T(x, y0 + 0.0021, pT / 2 + 0.00003), T(x, y0 + 0.0021, -pT / 2 - 0.00003));
  }
  board.add(inst(new THREE.BoxGeometry(0.00058, 0.0036, 0.00006), M.gold, pads));
  // DRAM chips (8 a side) + PMIC + SPD
  const chips = [];
  const chipG = rbox(0.0102, 0.0118, 0.001, 0.00025);
  const xs = [-0.054, -0.0405, -0.027, -0.0135, 0.0135, 0.027, 0.0405, 0.054];
  [1, -1].forEach((side) => xs.forEach((x) => {
    const m = M.epoxy.clone(); m.emissive = new THREE.Color(0x2f95ff); m.emissiveIntensity = 0; m.emissiveMap = chipGlowTexture();
    const c = mesh(chipG, m, x, y0 + 0.0135, side * (pT / 2 + 0.0005)); chips.push(c); board.add(c);
  }));
  board.add(mesh(rbox(0.006, 0.006, 0.0009, 0.0002), M.epoxy, 0, y0 + 0.0125, pT / 2 + 0.00045));
  board.add(mesh(rbox(0.003, 0.002, 0.0007, 0.0002), M.epoxy, 0.007, y0 + 0.024, pT / 2 + 0.00035));
  const R2 = rng(9), smd = [];
  for (let i = 0; i < 70; i++) smd.push(T(-L / 2 + 0.004 + R2() * (L - 0.008), y0 + 0.0065 + R2() * 0.003, (R2() < 0.5 ? 1 : -1) * (pT / 2 + 0.0002)));
  board.add(inst(new THREE.BoxGeometry(0.0012, 0.0006, 0.0004), M.smd, smd));

  /* ---------- heat spreader: two faceted plates + a top rail ---------- */
  const hy0 = y0 + 0.0085, hy1 = y1 + 0.0062, hT = 0.0014, gap = 0.0021;
  const plate = () => {
    const p = new THREE.Shape(), c = 0.0016;
    p.moveTo(-L / 2 + c, hy0); p.lineTo(L / 2 - c, hy0); p.lineTo(L / 2, hy0 + c); p.lineTo(L / 2, hy1 - 0.004);
    p.lineTo(L / 2 - 0.004, hy1); p.lineTo(0.018, hy1); p.lineTo(0.012, hy1 - 0.0028); p.lineTo(-0.034, hy1 - 0.0028); p.lineTo(-0.040, hy1);
    p.lineTo(-L / 2 + 0.004, hy1); p.lineTo(-L / 2, hy1 - 0.004); p.lineTo(-L / 2, hy0 + c); p.closePath();
    return p;
  };
  const shell = M.ramShell || new THREE.MeshPhysicalMaterial({ color: 0x2a2d33, metalness: 0.85, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const accent = M.silver;
  const labels = [];
  [1, -1].forEach((side) => {
    const g = extrude(plate(), hT, 0.0005, 12, 2);
    const m = mesh(g, shell, 0, 0, side > 0 ? gap : -gap - hT); spreader.add(m);
    // a brushed silver facet strip across the plate, and two debossed lines
    const fac = poly([[-0.052, hy0 + 0.004], [-0.044, hy0 + 0.004], [-0.018, hy1 - 0.0045], [-0.026, hy1 - 0.0045]]);
    spreader.add(mesh(extrude(fac, 0.0005, 0.00015, 4, 1), accent, 0, 0, side > 0 ? gap + hT - 0.0001 : -gap - hT - 0.0004));
    // angled ridges on the right half
    const zf = side > 0 ? gap + hT + 0.00012 : -gap - hT - 0.00012;
    const ridges = [];
    for (let i = 0; i < 13; i++) ridges.push(T(0.022 + i * 0.0029, (hy0 + hy1) / 2 + 0.0004, zf, 0, 0, -0.55));
    spreader.add(inst(rbox(0.0011, 0.019, 0.00045, 0.0002), shell, ridges));
    // engraved label plate
    const lp = mesh(rbox(0.026, 0.0068, 0.0003, 0.0008), M.shroudDeep, -0.006, hy0 + 0.0072, zf);
    spreader.add(lp);
    if (side > 0) {
      const lab = labelTexture(512, 128, (g, w, h) => { g.fillStyle = 'rgba(200,206,214,.9)'; g.font = '600 74px Figtree, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('DDR5', w / 2, h / 2 + 4); });
      labels.push(lab.ready);
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.0055), new THREE.MeshStandardMaterial({ map: lab.tex, transparent: true, roughness: 0.6, metalness: 0.4, depthWrite: false }));
      decal.position.set(-0.006, hy0 + 0.0072, zf + 0.0002); decal.userData.noAO = true; spreader.add(decal);
    }
  });
  // top rail that carries the light bar
  spreader.add(mesh(rbox(L - 0.002, 0.0026, 2 * (gap + hT) + 0.0004, 0.0008), shell, 0, hy1 - 0.0013, 0));

  /* ---------- RGB light bar: frosted diffuser, hue flows along X ---------- */
  const rgbCanvas = document.createElement('canvas'); rgbCanvas.width = 256; rgbCanvas.height = 4;
  const rgbTex = new THREE.CanvasTexture(rgbCanvas); rgbTex.colorSpace = THREE.SRGBColorSpace;
  const barMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: rgbTex, emissiveIntensity: 1.5, roughness: 0.5 });
  const diff = mesh(rbox(L - 0.006, 0.0048, 0.0046, 0.0018), barMat, 0, hy1 + 0.0022, 0, { cast: false }); bar.add(diff);
  // a thin frosted cap over the LEDs (softens the glow; the bloom does the rest)
  const cap = mesh(rbox(L - 0.0055, 0.0012, 0.005, 0.0005), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, transmission: 0.6, thickness: 0.001, transparent: true, opacity: 0.35 }), 0, hy1 + 0.0044, 0, { cast: false });
  cap.userData.noAO = true; bar.add(cap);
  let rgb = { mode: opts.rgbMode || 'cycle', color: new THREE.Color(opts.rgbColor ?? 0x2f95ff), k: 1, speed: opts.rgbSpeed ?? 0.09, phase: opts.phase ?? 0 };
  const paint = (t) => {
    const g = rgbCanvas.getContext('2d');
    if (rgb.mode === 'solid') { g.fillStyle = '#' + rgb.color.getHexString(); g.fillRect(0, 0, 256, 4); }
    else for (let i = 0; i < 256; i += 2) { const h = (((rgb.phase + t * rgb.speed + i / 256 * 0.6) % 1) + 1) % 1; g.fillStyle = `hsl(${(h * 360).toFixed(1)},100%,55%)`; g.fillRect(i, 0, 2, 4); }
    rgbTex.needsUpdate = true;
    barMat.emissiveIntensity = (opts.rgbIntensity ?? 1.5) * rgb.k;
  };

  group.traverse((o) => { if (o.isMesh && o.castShadow !== false) { o.castShadow = true; o.receiveShadow = true; } });
  diff.castShadow = false; cap.castShadow = false;
  const api = {
    group, board, spreader, bar, chips, dim: RAM_DIM, bottom: y0, top: hy1 + 0.0046, ready: Promise.all(labels),
    update(t) { paint(t); },
    setRgb(o) { if (o.color != null) rgb.color = new THREE.Color(o.color); Object.assign(rgb, o, { color: rgb.color }); },
    setChips(k, color) { chips.forEach((c) => { if (color != null) c.material.emissive.set(color); c.material.emissiveIntensity = k * 2.2; }); },
  };
  api.update(0);
  return api;
}
