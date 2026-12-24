/* K3D apple - an Apple-silicon style package (unified memory): ONE substrate carrying the SoC die (a CPU cluster and a GPU
   cluster on the same die) and four LPDDR memory packages around it, joined by a memory fabric. An official logo file
   (opts.logo, e.g. a white Apple logo from the project's captures) is silkscreened small on the corner; none = no logo.
     import { makeApple } from './assets/k3d/apple.js';
     const a = makeApple({ M });  await a.ready;  scene.add(a.group);  a.update(t);
   Units metres: substrate 0.058 x 0.046 x 0.0012, lying flat (Y up), origin = substrate centre.
   a.setCpu(k) / a.setGpu(k): light the CPU / GPU cluster on the die (azure, 0..1)
   a.setPool(k): the unified memory lights up as ONE pool (all four packages + the fabric ring), data beads flow from
                 the pool into BOTH clusters.   a.anchors: {cpu, gpu, pool, die} world-space Vector3s (for 2D pins). */
import { THREE, rng, rbox, rrect, extrude, inst, T, mesh, mats, canvasTex, chipGlowTexture, loadImage, clamp } from './hw.js';

export const APPLE_DIM = { W: 0.058, D: 0.046 };

function socTexture() {
  return canvasTex(1024, 860, (g, w, h) => {
    const R = rng(13);
    g.fillStyle = '#39404c'; g.fillRect(0, 0, w, h);
    const block = (x, y, bw, bh, col, cell) => {
      g.fillStyle = col; g.fillRect(x, y, bw, bh);
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
      for (let yy = y + cell; yy < y + bh; yy += cell) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + bw, yy); g.stroke(); }
      for (let xx = x + cell * 1.5; xx < x + bw; xx += cell * 1.5) { g.beginPath(); g.moveTo(xx, y); g.lineTo(xx, y + bh); g.stroke(); }
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
    };
    // CPU cluster (left): 8 performance cores + shared L2, 4 efficiency cores
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) block(40 + j * 150, 60 + i * 125, 138, 112, ['#5b6475', '#566072'][(i + j) % 2], 9);
    block(40, 570, 288, 80, '#6d6488', 7);                       // L2
    for (let i = 0; i < 4; i++) block(40 + i * 72, 668, 64, 70, '#4d5668', 6);  // E cores
    // system level cache + fabric (centre column)
    block(350, 60, 70, 740, '#645c7e', 6);
    // GPU cluster (right): a grid of cores
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) block(440 + j * 112, 60 + i * 112, 104, 104, ['#4c5a6e', '#53617a', '#4a566a'][Math.floor(R() * 3)], 8);
    block(440, 740, 560, 60, '#5e5677', 6);                       // neural engine / media
  });
}
/* the memory fabric: buses from each package into a ring around the die, and from the ring into both clusters */
const BUS = (() => {
  const dW = 0.0245, dD = 0.0205, ring = { w: 0.031, d: 0.026 };
  const pk = [[-0.0215, -0.0078], [-0.0215, 0.0078], [0.0215, -0.0078], [0.0215, 0.0078]];
  return { dW, dD, ring, pk };
})();
function fabricTex(Wm, Dm) {
  return canvasTex(1160, 920, (g, w, h) => {
    const sx = w / Wm, sz = h / Dm, X = (x) => w / 2 + x * sx, Z = (z) => h / 2 + z * sz;
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineCap = 'round';
    const { ring, pk, dW } = BUS;
    g.lineWidth = 9; const r = 30;
    const x0 = X(-ring.w / 2), x1 = X(ring.w / 2), z0 = Z(-ring.d / 2), z1 = Z(ring.d / 2);
    g.beginPath(); g.moveTo(x0 + r, z0); g.arcTo(x1, z0, x1, z1, r); g.arcTo(x1, z1, x0, z1, r); g.arcTo(x0, z1, x0, z0, r); g.arcTo(x0, z0, x1, z0, r); g.stroke();
    g.lineWidth = 4;
    pk.forEach(([px, pz]) => { const s = Math.sign(px); for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(X(px - s * 0.0052), Z(pz + k * 0.0011)); g.lineTo(X(s * ring.w / 2), Z(pz + k * 0.0011)); g.stroke(); } });
    // ring -> CPU (left half of the die) and ring -> GPU (right half), top and bottom
    [[-0.0065, -1], [-0.0065, 1], [0.0065, -1], [0.0065, 1]].forEach(([x, s]) => { for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(X(x + k * 0.0011), Z(s * ring.d / 2)); g.lineTo(X(x + k * 0.0011), Z(s * BUS.dD / 2)); g.stroke(); } });
  }, { srgb: false });
}

export function makeApple(opts = {}) {
  const M = mats(opts.M);
  const Wm = APPLE_DIM.W, Dm = APPLE_DIM.D, sT = 0.0012;
  const group = new THREE.Group(); group.name = 'apple';
  // substrate
  const subG = extrude(rrect(Wm, Dm, 0.0016), sT, 0.0002, 10, 1); subG.rotateX(-Math.PI / 2);
  const subTex = canvasTex(1160, 920, (g, w, h) => {
    const R = rng(31); g.fillStyle = '#121915'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(140,170,150,.12)'; g.lineWidth = 2;
    for (let k = 0; k < 160; k++) { const x = R() * w, y = R() * h, l = 30 + R() * 160; g.beginPath(); if (R() < 0.5) { g.moveTo(x, y); g.lineTo(x + l, y); } else { g.moveTo(x, y); g.lineTo(x, y + l); } g.stroke(); }
  });
  subTex.repeat.set(1 / Wm, 1 / Dm); subTex.offset.set(0.5, 0.5);
  group.add(mesh(subG, new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: subTex, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.2 }), 0, 0, 0));
  // BGA underneath + SMD caps around the edge
  const balls = [];
  for (let i = 0; i < 34; i++) for (let j = 0; j < 27; j++) balls.push(T(-Wm / 2 + 0.0025 + i * 0.0016, -0.0002, -Dm / 2 + 0.0025 + j * 0.0016));
  group.add(inst(new THREE.SphereGeometry(0.00045, 8, 6), M.nickel, balls, { cast: false }));
  const R1 = rng(5), caps = [];
  for (let i = 0; i < 90; i++) {
    const e = Math.floor(R1() * 4), u = R1() - 0.5;
    const x = e < 2 ? u * (Wm - 0.006) : (e === 2 ? -1 : 1) * (Wm / 2 - 0.0022 - R1() * 0.001);
    const z = e >= 2 ? u * (Dm - 0.006) : (e === 0 ? -1 : 1) * (Dm / 2 - 0.0022 - R1() * 0.001);
    caps.push(T(x, sT + 0.0003, z, 0, R1() < 0.5 ? 0 : Math.PI / 2, 0));
  }
  group.add(inst(rbox(0.0008, 0.00045, 0.0004, 0.0001), M.smd, caps));
  // the fabric (emissive decal on the substrate)
  const fab = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: fabricTex(Wm, Dm), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const fabM = new THREE.Mesh(new THREE.PlaneGeometry(Wm, Dm), fab); fabM.rotation.x = -Math.PI / 2; fabM.position.y = sT + 0.00005; fabM.userData.noAO = true; group.add(fabM);
  // SoC die (CPU | cache | GPU)
  const { dW, dD, pk } = BUS;
  const socMat = M.die.clone(); socMat.map = socTexture();
  const die = mesh(rbox(dW, 0.0008, dD, 0.0002), socMat, 0, sT + 0.0004, 0); group.add(die);
  const dieTop = sT + 0.0008 + 0.00003;
  const overlay = (x0, x1) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2f95ff), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const o = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * dW, dD * 0.93), m); o.rotation.x = -Math.PI / 2; o.position.set(((x0 + x1) / 2 - 0.5) * dW, dieTop, 0); o.userData.noAO = true; group.add(o); return m;
  };
  const cpuOv = overlay(0.03, 0.33), gpuOv = overlay(0.42, 0.98);
  // memory packages
  const memMats = [];
  pk.forEach(([x, z]) => {
    const m = M.epoxy.clone(); m.emissive = new THREE.Color(0x2f95ff); m.emissiveIntensity = 0; m.emissiveMap = chipGlowTexture(); memMats.push(m);
    group.add(mesh(rbox(0.0098, 0.0011, 0.0132, 0.0003), m, x, sT + 0.00055, z));
  });
  // data beads flowing round the ring and into both clusters
  const nB = 28, beadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fd0ff).multiplyScalar(3) });
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.00042, 10, 8), beadMat, nB); beads.userData.noAO = true; beads.castShadow = false; group.add(beads);
  const ringPath = new THREE.CurvePath();
  { const r = BUS.ring, y = sT + 0.0003, P = (x, z) => new THREE.Vector3(x, y, z);
    const c = [P(-r.w / 2, -r.d / 2), P(r.w / 2, -r.d / 2), P(r.w / 2, r.d / 2), P(-r.w / 2, r.d / 2)];
    for (let i = 0; i < 4; i++) ringPath.add(new THREE.LineCurve3(c[i], c[(i + 1) % 4])); }
  // the logo, silkscreened on the corner
  const logoMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, transparent: true, opacity: 0.85, roughness: 0.5, depthWrite: false });
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.0042 * 911 / 1119, 0.0042), logoMat); logo.rotation.x = -Math.PI / 2;
  logo.position.set(-Wm / 2 + 0.0055, sT + 0.00004, Dm / 2 - 0.0058); logo.visible = false; logo.userData.noAO = true; group.add(logo);
  const ready = (opts.logo ? loadImage((opts.base || '') + opts.logo) : Promise.reject(new Error('no logo'))).then((img) => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; logoMat.map = t; logoMat.needsUpdate = true; logo.visible = opts.logoVisible !== false; }).catch(() => null);

  group.traverse((o) => { if (o.isMesh && !o.userData.noAO) { o.castShadow = true; o.receiveShadow = true; } });
  const st = { cpu: 0, gpu: 0, pool: 0 };
  const _m = new THREE.Matrix4(), _v = new THREE.Vector3();
  const api = {
    group, ready, dim: APPLE_DIM,
    anchors: { cpu: new THREE.Vector3((0.18 - 0.5) * dW, dieTop, 0), gpu: new THREE.Vector3((0.7 - 0.5) * dW, dieTop, 0), die: new THREE.Vector3(0, dieTop, 0), pool: new THREE.Vector3(0.0215, sT + 0.0011, 0.0078), poolL: new THREE.Vector3(-0.0215, sT + 0.0011, -0.0078) },
    setCpu(k) { st.cpu = k; }, setGpu(k) { st.gpu = k; }, setPool(k) { st.pool = k; },
    update(t) {
      cpuOv.opacity = 0.32 * st.cpu; gpuOv.opacity = 0.32 * st.gpu;
      memMats.forEach((m) => { m.emissiveIntensity = 2.0 * st.pool; });
      fab.color.setRGB(0.18, 0.58, 1).multiplyScalar(st.pool * (1.3 + 0.2 * Math.sin(t * 4)));
      for (let i = 0; i < nB; i++) {
        const u = (((i / nB + t * 0.12) % 1) + 1) % 1;
        ringPath.getPointAt(u, _v);
        const s = st.pool > 0.02 ? st.pool : 0;
        _m.makeScale(s, s, s).setPosition(_v); beads.setMatrixAt(i, _m);
      }
      beads.instanceMatrix.needsUpdate = true;
    },
  };
  api.update(0);
  return api;
}
