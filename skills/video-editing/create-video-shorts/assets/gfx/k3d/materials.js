/* K3D materials - one PBR library for every 3D beat (K3D kit). All textures are procedural (canvas, seeded), so
   nothing is downloaded. Glossy surfaces get clearcoat (crisp strip reflections from the studio env), fabrics get
   sheen, brushed metals get anisotropy - the "shine, reflections, sheens" look.
     import { makeMaterials } from './assets/k3d/materials.js';
     const M = makeMaterials();             // cached per page
     M.oak, M.walnut, M.oakFloor, M.steel, M.alu, M.blackAlu, M.powder, M.chrome, M.glass, M.windowGlass,
     M.plastic(color), M.gloss(color), M.fabric(color), M.leather(color), M.ceramic(color), M.terracotta, M.leaf(color),
     M.rubber, M.soil, M.pcb, M.paint(color), M.emissive(color, intensity), M.screenOff, M.mesh (fan grille / dust filter)
   Units are metres; textures repeat about once per 0.5-1 m unless noted (set .repeat on a clone for big surfaces). */
import * as THREE from 'three';
import { rng } from './util.js';

/* ---------- noise ---------- */
function valueNoise(seed) {
  const R = rng(seed), P = new Float32Array(256 * 256);
  for (let i = 0; i < P.length; i++) P[i] = R();
  const at = (x, y) => P[((y & 255) << 8) | (x & 255)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n, x, y, oct = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); f *= 2; a *= 0.5; } return s; }

function canvasTex(w, h, draw, srgb = true, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function pixels(w, h, fn) {               // fn(x, y) -> [r, g, b] 0..255
  return (g) => { const im = g.createImageData(w, h), d = im.data; let k = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y); d[k++] = c[0]; d[k++] = c[1]; d[k++] = c[2]; d[k++] = 255; }
    g.putImageData(im, 0, 0); };
}
/* height function -> tangent-space normal map */
function normalFromHeight(w, h, H, strength = 2) {
  const hh = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hh[y * w + x] = H(x, y);
  const at = (x, y) => hh[((y + h) % h) * w + ((x + w) % w)];
  return canvasTex(w, h, pixels(w, h, (x, y) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  }), false);
}

/* ---------- wood ---------- */
function woodPixel(n, n2, x, y, base, dark, freq = 22) {
  const w = fbm(n, x * 0.004, y * 0.06, 4);                       // slow wobble across the grain
  const ring = Math.sin((x * 0.0009 + w * 1.6 + fbm(n2, x * 0.002, y * 0.02, 3) * 0.6) * freq * Math.PI * 2);
  const fine = fbm(n2, x * 0.02, y * 0.6, 3);                     // fine pores along the grain
  const k = Math.pow(0.5 + 0.5 * ring, 2.2) * 0.55 + fine * 0.35 + w * 0.2;
  return [0, 1, 2].map((i) => base[i] + (dark[i] - base[i]) * Math.min(1, Math.max(0, k)));
}
function woodTex(seed, base, dark, size = 1024) {
  const n = valueNoise(seed), n2 = valueNoise(seed + 7);
  // grain runs along +x (u) of the texture
  return canvasTex(size, size, pixels(size, size, (x, y) => woodPixel(n, n2, y, x, base, dark)));
}
function plankTex(seed, base, dark, planks = 6, size = 1024) {
  const n = valueNoise(seed), n2 = valueNoise(seed + 3), R = rng(seed + 11);
  const pw = size / planks, tint = Array.from({ length: planks * 3 }, () => 0.88 + R() * 0.2), off = Array.from({ length: planks * 3 }, () => R() * 4000);
  const joints = Array.from({ length: planks }, () => R() * size);
  return canvasTex(size, size, pixels(size, size, (x, y) => {
    const p = Math.floor(x / pw), seg = y > joints[p] ? 1 : 0, id = p * 2 + seg;
    let c = woodPixel(n, n2, y + off[id], x + off[id] * 0.3, base, dark, 16).map((v) => v * tint[id]);
    const ex = Math.min(x - p * pw, (p + 1) * pw - x), ey = Math.abs(y - joints[p]);
    if (ex < 1.6 || ey < 1.2) c = c.map((v) => v * 0.45);          // the seams
    return c;
  }));
}
function plankRough(seed, planks = 6, size = 512) {
  const n = valueNoise(seed + 5);
  return canvasTex(size, size, pixels(size, size, (x, y) => { const pw = size / planks, ex = Math.min(x % pw, pw - (x % pw));
    const v = ex < 1.2 ? 230 : 120 + fbm(n, x * 0.02, y * 0.2, 3) * 70; return [v, v, v]; }), false);
}

/* ---------- materials ---------- */
let _M = null;
export function makeMaterials() {
  if (_M) return _M;
  const P = (o) => new THREE.MeshPhysicalMaterial(o);
  const cache = {};
  const memo = (k, f) => cache[k] || (cache[k] = f());

  const oakMap = woodTex(3, [198, 160, 118], [140, 98, 62]);
  const walnutMap = woodTex(9, [112, 76, 52], [58, 36, 24]);
  const floorMap = plankTex(21, [176, 132, 92], [118, 80, 50]);
  const brushed = normalFromHeight(512, 512, ((n) => (x, y) => fbm(n, x * 0.004, y * 0.9, 3))(valueNoise(31)), 1.2);
  const weave = normalFromHeight(256, 256, (x, y) => { const u = (x % 16) / 16, v = (y % 16) / 16, a = Math.sin(u * Math.PI), b = Math.sin(v * Math.PI);
    return ((Math.floor(x / 16) + Math.floor(y / 16)) % 2 ? a * 0.6 + b * 0.25 : b * 0.6 + a * 0.25); }, 2.2);
  const grain = normalFromHeight(256, 256, ((n) => (x, y) => fbm(n, x * 0.15, y * 0.15, 3))(valueNoise(41)), 1.4);
  const plaster = normalFromHeight(256, 256, ((n) => (x, y) => fbm(n, x * 0.05, y * 0.05, 4))(valueNoise(51)), 0.8);
  const soilN = normalFromHeight(256, 256, ((n) => (x, y) => fbm(n, x * 0.12, y * 0.12, 4))(valueNoise(61)), 3.5);
  brushed.repeat.set(2, 2); weave.repeat.set(8, 8); grain.repeat.set(6, 6); plaster.repeat.set(3, 3);

  const M = {
    textures: { oakMap, walnutMap, floorMap, brushed, weave, grain, plaster },
    oak: P({ map: oakMap, roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.22, sheen: 0 }),
    walnut: P({ map: walnutMap, roughness: 0.45, clearcoat: 0.55, clearcoatRoughness: 0.18 }),
    oakFloor: P({ map: floorMap, roughnessMap: plankRough(21), roughness: 0.9, clearcoat: 0.25, clearcoatRoughness: 0.3 }),
    steel: P({ color: 0xb9bec6, metalness: 1, roughness: 0.3, normalMap: brushed, normalScale: new THREE.Vector2(0.25, 0.25) }),
    alu: P({ color: 0xd3d7dd, metalness: 1, roughness: 0.26, normalMap: brushed, normalScale: new THREE.Vector2(0.15, 0.15) }),
    blackAlu: P({ color: 0x1d1f23, metalness: 0.85, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.18, normalMap: brushed, normalScale: new THREE.Vector2(0.12, 0.12) }),
    gunmetal: P({ color: 0x4a4e55, metalness: 0.9, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.15 }),
    powder: P({ color: 0x1b1c1f, metalness: 0.35, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    chrome: P({ color: 0xeef1f5, metalness: 1, roughness: 0.07 }),
    copper: P({ color: 0xd08a5a, metalness: 1, roughness: 0.3 }),
    gold: P({ color: 0xe8c26a, metalness: 1, roughness: 0.25 }),
    // tempered glass: transmission (the interior shows through, sharp), a faint smoke tint, crisp strip reflections
    glass: P({ color: 0xe4eaf0, metalness: 0, roughness: 0.03, transmission: 1, thickness: 0.004, ior: 1.52, specularIntensity: 1, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.02 }),
    windowGlass: P({ color: 0xe8eef5, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.006, ior: 1.5, envMapIntensity: 1.2 }),
    rubber: P({ color: 0x121315, roughness: 0.9, normalMap: grain, normalScale: new THREE.Vector2(0.3, 0.3) }),
    soil: P({ color: 0x2b1e15, roughness: 1, normalMap: soilN, normalScale: new THREE.Vector2(1, 1) }),
    terracotta: P({ color: 0xb8673f, roughness: 0.78, clearcoat: 0.1 }),
    screenOff: P({ color: 0x050607, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04 }),
    mesh: P({ color: 0x15161a, metalness: 0.6, roughness: 0.5 }),
    pcb: P({ color: 0x24282e, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.2, metalness: 0.1 }),

    plastic: (c = 0x2a2c31, r = 0.58) => memo('pl' + c + r, () => P({ color: c, roughness: r, metalness: 0, normalMap: grain, normalScale: new THREE.Vector2(0.05, 0.05) })),
    gloss: (c = 0x16181c) => memo('gl' + c, () => P({ color: c, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 })),
    fabric: (c = 0x30333a, sheen = 0xb8c2d0) => memo('fa' + c + sheen, () => P({ color: c, roughness: 0.92, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(sheen).multiplyScalar(0.55), normalMap: weave, normalScale: new THREE.Vector2(0.55, 0.55) })),
    leather: (c = 0x1c1d21) => memo('le' + c, () => P({ color: c, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.35, sheenRoughness: 0.4, sheenColor: new THREE.Color(0x8a93a3), normalMap: grain, normalScale: new THREE.Vector2(0.35, 0.35) })),
    ceramic: (c = 0xeeeae2) => memo('ce' + c, () => P({ color: c, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 })),
    leaf: (c = 0x2f7a3e) => memo('lf' + c, () => P({ color: c, roughness: 0.45, clearcoat: 0.45, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new THREE.Color(0x9fdc9a).multiplyScalar(0.4), side: THREE.DoubleSide })),
    paint: (c = 0x3a3d44) => memo('pa' + c, () => P({ color: c, roughness: 0.88, normalMap: plaster, normalScale: new THREE.Vector2(0.25, 0.25) })),
    // emissive: HDR intensity > 1 blooms (the bloom threshold is 1.0); <= 1 stays a flat lit colour
    emissive: (c = 0x2f95ff, k = 3) => memo('em' + c + k, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: c, emissiveIntensity: k, roughness: 0.4 })),
    // a per-instance-coloured LED material (InstancedMesh.setColorAt drives the colour; intensity via the material)
    ledInstanced: (k = 3.5) => memo('li' + k, () => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k) }); m.userData.hdr = k; return m; }),
  };
  _M = M;
  return M;
}

/* a canvas-texture material with an emissive label/print (no trademarks): e.g. a poster or a sticker */
export function printMaterial(draw, w = 512, h = 512, o = {}) {
  const t = canvasTex(w, h, draw, true);
  return new THREE.MeshPhysicalMaterial(Object.assign({ map: t, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.3 }, o));
}
export { canvasTex, valueNoise, fbm, normalFromHeight };
