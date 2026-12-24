/* K3D chip - "the model as a chip": a desktop-CPU-style package with an (optional) official mark printed on a nickel
   heat spreader (IHS) and laser-etched label lines - plus a company variant (anodised colour + its own badge).
     import { makeChip } from './assets/k3d/chip.js';
     const c = makeChip({ M, variant: 'stock' | 'custom', badge: 'ACME', tint: 0x2f95ff,
       mark: 'assets/<brand>_mark.png',                                  // an OFFICIAL logo file only (none = no mark)
       title: 'MODEL 7B', sub: '7B · Q4_K_M', foot: 'OPEN WEIGHTS · LOCAL',  // stock etch, 3 lines
       customSub: 'FINE-TUNED', customFoot: 'YOUR DATA · LOCAL' });       // custom etch (title = badge)
     await c.ready;  scene.add(c.group);  c.update(t);
   Units metres: substrate 0.040 square x 0.0013, IHS top at y = 0.0047; origin = substrate centre, lying flat (Y up).
   c.setTraces(k) 0..1 lights the substrate circuit traces (azure, flowing toward the IHS - "learning"),
   c.setGlow(k) an azure rim light on the IHS edge, c.setVariant(p) 0..1 cross-fades stock -> custom (colour + label). */
import { THREE, rng, rbox, rrect, poly, extrude, inst, T, mesh, mats, canvasTex, loadImage, clamp } from './hw.js';

export const CHIP_DIM = { S: 0.040, top: 0.0047 };

function substrateTex(seed, base = '#173326') {
  return canvasTex(1024, 1024, (g, w, h) => {
    const R = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,180,140,.16)'; g.lineWidth = 3;
    for (let k = 0; k < 140; k++) { const x = R() * w, y = R() * h, l = 40 + R() * 200; g.beginPath(); if (R() < 0.5) { g.moveTo(x, y); g.lineTo(x + l, y); } else { g.moveTo(x, y); g.lineTo(x, y + l); } g.stroke(); }
    g.fillStyle = 'rgba(214,176,90,.75)';                     // a gold pin-1 triangle
    g.beginPath(); g.moveTo(28, 28); g.lineTo(110, 28); g.lineTo(28, 110); g.closePath(); g.fill();
  });
}
/* emissive circuit traces radiating from under the IHS to the substrate edge (lit progressively by a uniform) */
function traceTex(seed) {
  return canvasTex(1024, 1024, (g, w, h) => {
    const R = rng(seed); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    const c = w / 2, inner = w * 0.4, outer = w * 0.49;
    for (let side = 0; side < 4; side++) for (let i = 0; i < 16; i++) {
      const p = -inner + 30 + (i * (2 * inner - 60)) / 15, jog = (R() - 0.5) * 40;
      const pts = [[p, -inner], [p, -inner - 18], [p + jog, -inner - 40], [p + jog, -outer]];
      g.lineWidth = 3 + (i % 3 === 0 ? 2 : 0); g.beginPath();
      pts.forEach(([x, y], k) => { const a = (side * Math.PI) / 2, X = c + x * Math.cos(a) - y * Math.sin(a), Y = c + x * Math.sin(a) + y * Math.cos(a); k ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.stroke();
      const a = (side * Math.PI) / 2, ex = p + jog, ey = -outer;
      g.beginPath(); g.arc(c + ex * Math.cos(a) - ey * Math.sin(a), c + ex * Math.sin(a) + ey * Math.cos(a), 6, 0, 7); g.fillStyle = '#fff'; g.fill();
    }
  }, { srgb: false });
}

export function makeChip(opts = {}) {
  const M = mats(opts.M);
  const S = CHIP_DIM.S, sT = 0.0013;
  const group = new THREE.Group(); group.name = 'chip';
  const tilt = new THREE.Group(); group.add(tilt);          // everything; lying flat, Y up

  /* substrate with corner keys + gold lands underneath */
  const sub = rrect(S, S, 0.0012);
  const subMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: substrateTex(opts.seed || 4, opts.substrate || '#173326'), roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const subG = extrude(sub, sT, 0.0002, 8, 1); subG.rotateX(-Math.PI / 2);
  // ExtrudeGeometry UVs are in metres: map the texture over the square
  subMat.map.repeat.set(1 / S, 1 / S); subMat.map.offset.set(0.5, 0.5);
  tilt.add(mesh(subG, subMat, 0, 0, 0));
  // emissive traces layer (a decal just above the substrate)
  const trTex = traceTex(9);
  const trMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2f95ff).multiplyScalar(0), alphaMap: trTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const tr = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.995, S * 0.995), trMat); tr.rotation.x = -Math.PI / 2; tr.position.y = sT + 0.00004; tr.userData.noAO = true; tilt.add(tr);
  const lands = [];
  for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) { const x = -S / 2 + 0.0022 + i * 0.00137, z = -S / 2 + 0.0022 + j * 0.00137; lands.push(T(x, -0.00003, z)); }
  tilt.add(inst(new THREE.CylinderGeometry(0.00042, 0.00042, 0.00006, 10), M.gold, lands, { cast: false }));
  // SMD caps along two edges of the IHS footprint
  const caps = [];
  for (let i = 0; i < 14; i++) { caps.push(T(-0.0136 + i * 0.0021, sT + 0.0003, 0.0178)); caps.push(T(0.0178, sT + 0.0003, -0.0136 + i * 0.0021, 0, Math.PI / 2, 0)); }
  tilt.add(inst(rbox(0.0011, 0.0006, 0.0006, 0.0001), M.smd, caps));

  /* IHS: a flange + a bevelled plateau */
  const nickel = new THREE.MeshPhysicalMaterial({ color: 0xdadde1, metalness: 1, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 1.7 });
  const tintC = new THREE.Color(opts.tint ?? 0x2f95ff);
  const anod = new THREE.MeshPhysicalMaterial({ color: tintC, metalness: 0.75, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.35, iridescenceIOR: 1.4 });
  const ihs = new THREE.Group(); tilt.add(ihs);
  const fl = extrude(rrect(0.0335, 0.0335, 0.0022), 0.0009, 0.0003, 16, 2); fl.rotateX(-Math.PI / 2);
  const pl = extrude(rrect(0.0292, 0.0292, 0.0026), 0.0025, 0.0007, 24, 3); pl.rotateX(-Math.PI / 2);
  const flM = mesh(fl, nickel, 0, sT + 0.0001, 0), plM = mesh(pl, nickel, 0, sT + 0.001, 0);
  ihs.add(flM, plM);
  // ears/notches on the flange (Intel-style skirt detail)
  const topY = sT + 0.001 + 0.0025;

  /* the printed / etched top: the official mark (opts.mark) + text. Two canvases (stock, custom) cross-faded */
  const mk = (variant) => {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const draw = (img) => {
      const g = c.getContext('2d'); g.clearRect(0, 0, 1024, 1024);
      const ink = variant === 'custom' ? 'rgba(236,244,255,.95)' : 'rgba(22,24,29,.96)';
      if (img && variant === 'stock') g.drawImage(img, 92, 92, 300, 300);
      if (variant === 'custom') {           // the company's badge: a rounded square with its monogram
        g.fillStyle = 'rgba(255,255,255,.95)'; const x = 92, y = 92, s = 300, r = 70;
        g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + s, y, x + s, y + s, r); g.arcTo(x + s, y + s, x, y + s, r); g.arcTo(x, y + s, x, y, r); g.arcTo(x, y, x + s, y, r); g.fill();
        g.fillStyle = '#' + tintC.clone().multiplyScalar(0.8).getHexString(); g.font = '700 200px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText((opts.badge || 'ACME')[0], x + s / 2, y + s / 2 + 12);
        if (img) {                          // the model's mark on its own white tile beside the company badge
          const x2 = x + s + 50, s2 = 210, y2 = y + (s - s2) / 2, r2 = 50;
          g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.moveTo(x2 + r2, y2); g.arcTo(x2 + s2, y2, x2 + s2, y2 + s2, r2); g.arcTo(x2 + s2, y2 + s2, x2, y2 + s2, r2); g.arcTo(x2, y2 + s2, x2, y2, r2); g.arcTo(x2, y2, x2 + s2, y2, r2); g.fill();
          g.drawImage(img, x2 + 30, y2 + 30, s2 - 60, s2 - 60);
        }
      }
      g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.font = '700 150px Figtree, sans-serif';
      g.fillText(variant === 'custom' ? (opts.badge || 'ACME') : (opts.title || 'MODEL'), 92, 640);
      g.font = '500 64px "Geist Mono", monospace';
      g.fillText(variant === 'custom' ? (opts.customSub || 'FINE-TUNED') : (opts.sub || 'OPEN WEIGHTS'), 96, 760);
      g.fillStyle = variant === 'custom' ? 'rgba(236,244,255,.62)' : 'rgba(22,24,29,.7)';
      g.font = '500 48px "Geist Mono", monospace';
      g.fillText(variant === 'custom' ? (opts.customFoot || 'YOUR DATA · LOCAL') : (opts.foot || 'RUNS LOCALLY'), 96, 860);
      tex.needsUpdate = true;
    };
    draw(null);
    return { tex, draw };
  };
  const labS = mk('stock'), labC = mk('custom');
  const decal = (tex, o) => {
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: o, roughness: 0.55, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.0272, 0.0272), m); d.rotation.x = -Math.PI / 2; d.position.y = topY + 0.00003; d.userData.noAO = true; ihs.add(d); return d;
  };
  const dS = decal(labS.tex, 1), dC = decal(labC.tex, 0);
  const fontsReady = document.fonts ? Promise.all(['700 150px Figtree', '500 64px "Geist Mono"'].map((f) => document.fonts.load(f).catch(() => null))) : Promise.resolve();
  const ready = Promise.all([fontsReady, (opts.mark ? loadImage((opts.base || '') + opts.mark).catch(() => null) : Promise.resolve(null))]).then(([, img]) => { labS.draw(img); labC.draw(img); });

  /* azure rim glow around the IHS (a thin emissive ring at the flange) */
  const ringS = rrect(0.0345, 0.0345, 0.0026); ringS.holes.push(rrect(0.0336, 0.0336, 0.0022, 0, 0, THREE.Path));
  const ringG = extrude(ringS, 0.0004, 0.0001, 16, 1); ringG.rotateX(-Math.PI / 2);
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x2f95ff, emissiveIntensity: 0 });
  const ring = mesh(ringG, glowMat, 0, sT + 0.0001, 0, { cast: false }); ihs.add(ring);

  group.traverse((o) => { if (o.isMesh && o.castShadow !== false && !o.userData.noAO) { o.castShadow = true; o.receiveShadow = true; } });
  ring.castShadow = false;
  let vk = opts.variant === 'custom' ? 1 : 0;
  const api = {
    group, ihs, ready, dim: CHIP_DIM, top: topY,
    update(t) {
      const k = api._traces || 0;
      trMat.color.copy(new THREE.Color(0x2f95ff)).multiplyScalar(k * (1.6 + 0.4 * Math.sin(t * 5.0)));
    },
    setTraces(k) { api._traces = k; },
    setGlow(k) { glowMat.emissiveIntensity = k * 3; },
    setVariant(p) {
      vk = clamp(p, 0, 1);
      dS.material.opacity = 1 - vk; dC.material.opacity = vk;
      const c = new THREE.Color(0xcfd2d6).lerp(tintC, vk);
      [flM, plM].forEach((m) => { m.material = vk > 0.001 ? anod : nickel; });
      anod.color.copy(c); anod.metalness = 1 - 0.25 * vk; anod.iridescence = 0.35 * vk;
    },
  };
  api.setVariant(vk);
  api.update(0);
  return api;
}
