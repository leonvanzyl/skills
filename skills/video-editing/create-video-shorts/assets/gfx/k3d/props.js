/* K3D props - detailed procedural desk-setup props (K3D kit). Units: metres, Y up, each prop's origin on the floor /
   surface it stands on, its "front" facing +Z unless noted. Every builder returns a THREE.Group with:
     .userData.update(t)   per-frame animation (RGB, LEDs, steam, sway) - call it from S.onFrame, or use animateAll(root, t)
     .userData.anchors     named points (local) for cables, pins and cameras
   import * as P from './assets/k3d/props.js';  const desk = P.desk(M, { w: 1.6 });  */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, hash, clamp, smooth } from './util.js';
import { canvasTex, printMaterial } from './materials.js';
import { glareMaterial } from './screen.js';

/* ---------- geometry helpers ---------- */
const GC = {};
export function rbox(w, h, d, r = 0.004, seg = 3) {
  const k = [w, h, d, r, seg].map((v) => +v.toFixed(5)).join(',');
  r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5, d / 2 - 1e-5);
  return GC[k] || (GC[k] = new RoundedBoxGeometry(w, h, d, seg, Math.max(1e-4, r)));
}
export function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
export function cyl(rt, rb, h, seg = 32, open = false) { const k = `c${rt},${rb},${h},${seg},${open}`; return GC[k] || (GC[k] = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)); }
/* a cable: a tube through points (world or local), radius r. Returns the mesh; mesh.userData.setPoints(pts) rebuilds it. */
export function cable(points, r = 0.004, mat, seg = 64) {
  const m = new THREE.Mesh(undefined, mat); m.castShadow = true; m.receiveShadow = true;
  m.userData.setPoints = (pts) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), false, 'centripetal');
    if (m.geometry) m.geometry.dispose();
    m.geometry = new THREE.TubeGeometry(curve, seg, r, 10, false);
  };
  m.userData.setPoints(points);
  return m;
}
/* run every userData.update(t) in a subtree */
export function animateAll(root, t) { root.traverse((o) => { if (o.userData && typeof o.userData.update === 'function') o.userData.update(t); }); }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hsl = (h, s = 1, l = 0.5) => new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l);

/* ======================================================================================================== desk */
export function desk(M, o = {}) {
  const w = o.w ?? 1.6, d = o.d ?? 0.75, h = o.h ?? 0.75, tt = 0.032;
  const g = new THREE.Group(); g.name = 'desk';
  const top = add(g, rbox(w, tt, d, 0.008, 4), o.top || M.oak, 0, h - tt / 2, 0);
  top.name = 'deskTop';
  const fm = o.frame || M.powder;
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.12);
    add(g, rbox(0.07, 0.035, d - 0.06, 0.008), fm, x, 0.0175 + 0.008, 0);                 // foot
    add(g, rbox(0.06, h - tt - 0.07, 0.06, 0.006), fm, x, (h - tt) / 2 + 0.01, 0);          // column
    add(g, rbox(0.05, 0.04, d - 0.1, 0.006), fm, x, h - tt - 0.02, 0);                      // top arm
    for (const sz of [-1, 1]) add(g, cyl(0.016, 0.018, 0.012, 20), M.rubber, x, 0.006, sz * (d / 2 - 0.06));  // levelers
  }
  add(g, rbox(w - 0.3, 0.06, 0.03, 0.006), fm, 0, h - tt - 0.05, -d / 2 + 0.12);          // cross beam
  // cable tray (open steel basket) under the back edge
  const tray = new THREE.Group(); tray.position.set(0, h - tt - 0.11, -d / 2 + 0.07); g.add(tray);
  add(tray, rbox(w * 0.55, 0.004, 0.11, 0.0015), fm, 0, -0.04, 0);
  add(tray, rbox(w * 0.55, 0.08, 0.004, 0.0015), fm, 0, 0, 0.055);
  add(tray, rbox(w * 0.55, 0.05, 0.004, 0.0015), fm, 0, -0.015, -0.055);
  g.userData.anchors = { top: V(0, h, 0), w, d, h };
  return g;
}

/* ======================================================================================================== monitor */
/* 27" 16:9 (0.597 x 0.336 visible), thin bezel, aluminium stand. Origin = the stand's base on the desk. The screen faces +Z.
   mon.userData.setScreen(material) puts a screen material on; anchors.screen = the screen centre (local). */
export function monitor(M, o = {}) {
  const sw = o.sw ?? 0.597, shh = o.sh ?? 0.336, bez = 0.0065, chin = 0.014, cy = o.cy ?? 0.43;
  const g = new THREE.Group(); g.name = 'monitor';
  const head = new THREE.Group(); head.position.set(0, cy, 0); head.rotation.x = o.tilt ?? -0.06; g.add(head);
  const fw = sw + 2 * bez, fh = shh + bez + chin, pd = 0.016;
  const yC = (chin - bez) / 2;                                         // frame centre relative to the screen centre
  add(head, rbox(fw, fh, pd, 0.004, 3), M.gloss(0x0e0f11), 0, -yC, 0);                 // front frame
  add(head, rbox(fw - 0.02, fh - 0.03, 0.03, 0.012, 4), M.plastic(0x1a1c20, 0.45), 0, -yC - 0.005, -0.022);  // rear housing
  add(head, rbox(0.2, 0.2, 0.025, 0.01, 3), M.plastic(0x1a1c20, 0.45), 0, -0.02, -0.045); // VESA bulge
  // chin detail: a thin silver line + power LED
  add(head, rbox(fw * 0.98, 0.0012, 0.001, 0.0005, 1), M.alu, 0, -shh / 2 - chin + 0.0015, pd / 2 + 0.0002);
  const led = add(head, cyl(0.0018, 0.0018, 0.001, 12), M.emissive(0xffffff, 1.4), fw / 2 - 0.02, -shh / 2 - chin / 2, pd / 2 + 0.0004, Math.PI / 2);
  led.castShadow = false;
  // screen + glare
  const scr = add(head, new THREE.PlaneGeometry(sw, shh), M.screenOff, 0, 0, pd / 2 + 0.0006);
  scr.castShadow = false; scr.name = 'screen';
  const gl = add(head, new THREE.PlaneGeometry(sw, shh), glareMaterial(), 0, 0, pd / 2 + 0.0012);
  gl.castShadow = false; gl.receiveShadow = false; gl.userData.noAO = true;
  // stand: neck + hinge + base
  const al = M.alu;
  add(g, rbox(0.07, cy - 0.04, 0.022, 0.008, 3), al, 0, (cy - 0.04) / 2 + 0.01, -0.07, -0.08);
  add(g, rbox(0.09, 0.04, 0.03, 0.01, 3), M.plastic(0x1a1c20, 0.45), 0, cy - 0.02, -0.06);
  add(g, rbox(0.26, 0.012, 0.2, 0.006, 3), al, 0, 0.006, -0.03);
  add(g, rbox(0.24, 0.002, 0.18, 0.001, 1), M.rubber, 0, 0.001, -0.03);
  g.userData.screen = scr; g.userData.head = head;
  g.userData.setScreen = (mat) => { scr.material = mat; };
  g.userData.anchors = { screen: V(0, cy, pd / 2), sw, sh: shh };
  g.userData.screenWorld = () => { scr.updateWorldMatrix(true, false); return scr.matrixWorld; };
  return g;
}

/* ======================================================================================================== keyboard */
const ROWS_FULL = [
  // [width in u, gap-before in u] per key; null rows of the nav cluster appended
  [[1, 0], [1, 1], [1, 0], [1, 0], [1, 0], [1, 0.5], [1, 0], [1, 0], [1, 0], [1, 0.5], [1, 0], [1, 0], [1, 0], [1, 0.25], [1, 0], [1, 0]],
  [[1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [2, 0], [1, 0.25], [1, 0], [1, 0]],
  [[1.5, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1.5, 0], [1, 0.25], [1, 0], [1, 0]],
  [[1.75, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [2.25, 0]],
  [[2.25, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [2.75, 0], [1, 1.25]],
  [[1.25, 0], [1.25, 0], [1.25, 0], [6.25, 0], [1.25, 0], [1.25, 0], [1.25, 0], [1.25, 0], [1, 0.25], [1, 0], [1, 0]],
];
function keycapGeo(wu, U) {
  const w = wu * U - 0.0022, d = U - 0.0022, h = 0.0085;
  const geo = new RoundedBoxGeometry(w, h, d, 2, 0.0018).clone();
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) { const k = 1 - 0.16 * (y / (h / 2)) * (0.0042 / Math.max(0.0042, w * 0.25)); p.setX(i, p.getX(i) * (1 - (1 - k) * 0.9)); p.setZ(i, p.getZ(i) * 0.86); } }
  geo.computeVertexNormals();
  return geo;
}
export function keyboard(M, o = {}) {
  const U = 0.019, g = new THREE.Group(); g.name = 'keyboard';
  const rows = ROWS_FULL;
  const keys = [];
  rows.forEach((row, r) => {
    let x = 0; const z = r * U + (r > 0 ? 0.25 * U : 0);
    for (const [wu, gap] of row) { x += gap * U; keys.push({ wu, x: x + (wu * U) / 2, z: z + U / 2, r }); x += wu * U; }
  });
  const kbW = Math.max(...keys.map((k) => k.x + (k.wu * U) / 2)) + 0.024, kbD = rows.length * U + 0.25 * U + 0.026;
  const ox = -kbW / 2 + 0.012, oz = -kbD / 2 + 0.013;
  const tilt = new THREE.Group(); tilt.rotation.x = 0.07; tilt.position.y = 0.006; g.add(tilt);
  add(tilt, rbox(kbW, 0.016, kbD, 0.006, 3), M.blackAlu, 0, 0.008, 0).name = 'kbCase';   // case (a cheap contact support: hands vs the keyboard)
  add(tilt, rbox(kbW - 0.012, 0.002, kbD - 0.012, 0.002, 1), M.plastic(0x0b0c0e, 0.7), 0, 0.0165, 0);  // plate
  // underglow LEDs (one per key, in the gaps) - per-instance colour, HDR
  const ledGeo = new THREE.PlaneGeometry(1, 1); ledGeo.rotateX(-Math.PI / 2);
  const leds = new THREE.InstancedMesh(ledGeo, M.ledInstanced(o.ledK ?? 2.6), keys.length);
  leds.castShadow = false; leds.receiveShadow = false; leds.userData.noAO = true;
  const mtx = new THREE.Matrix4();
  keys.forEach((k, i) => { mtx.makeScale(k.wu * U - 0.001, 1, U - 0.001).setPosition(ox + k.x, 0.0178, oz + k.z); leds.setMatrixAt(i, mtx); leds.setColorAt(i, new THREE.Color(0, 0, 0)); });
  tilt.add(leds);
  // keycaps: one InstancedMesh per width (no stretched corners); alphas dark, modifiers a shade lighter
  const byW = {};
  keys.forEach((k, i) => { (byW[k.wu] = byW[k.wu] || []).push(k); });
  const capDark = M.plastic(o.cap ?? 0x1c1e22, 0.62), capMod = M.plastic(o.capMod ?? 0x2b2e34, 0.6);
  for (const wu in byW) {
    const list = byW[wu];
    const im = new THREE.InstancedMesh(keycapGeo(+wu, U), +wu > 1 ? capMod : capDark, list.length);
    im.castShadow = true; im.receiveShadow = true;
    list.forEach((k, i) => { mtx.makeTranslation(ox + k.x, 0.0225, oz + k.z); im.setMatrixAt(i, mtx); });
    tilt.add(im);
  }
  // a cable from the back
  g.userData.anchors = { cableOut: V(-kbW * 0.25, 0.008, -kbD / 2), w: kbW, d: kbD };
  const speed = o.speed ?? 0.12;
  g.userData.update = (t) => {
    keys.forEach((k, i) => { const c = hsl(k.x / kbW * 0.9 - k.r * 0.03 - t * speed, 1, 0.5); leds.setColorAt(i, c); });
    leds.instanceColor.needsUpdate = true;
  };
  g.userData.update(0);
  return g;
}

/* ======================================================================================================== mouse + mat */
export function mouse(M, o = {}) {
  const g = new THREE.Group(); g.name = 'mouse';
  const L = 0.062, Wd = 0.033, H = 0.021;
  const geo = new THREE.SphereGeometry(1, 48, 32);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const back = z < 0 ? 1 + 0.18 * -z : 1;                         // fuller palm area at the back (-z)
    y = y < 0 ? y * 0.12 : y * (1 - 0.25 * (z > 0 ? z : 0));        // flat underside, lower nose
    p.setXYZ(i, x * Wd * back * (1 - 0.12 * Math.max(0, z)), y * H, z * L);
  }
  geo.computeVertexNormals();
  const body = add(g, geo, M.gloss(o.color ?? 0x15171a), 0, 0.003, 0);
  // button split + side seams (dark grooves along the surface)
  const top = (z) => H * Math.sqrt(Math.max(0, 1 - (z / L) ** 2)) * (1 - 0.25 * Math.max(0, z / L)) + 0.003;
  const pts = []; for (let k = 0; k <= 12; k++) { const z = 0.012 + (L - 0.006 - 0.012) * k / 12; pts.push(V(0, top(z) + 0.0002, z)); }
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0007, 6), M.rubber);
  // scroll wheel in its slot
  add(g, rbox(0.0075, 0.004, 0.022, 0.002), M.rubber, 0, top(0.03) - 0.0012, 0.03);
  const wheel = add(g, cyl(0.0085, 0.0085, 0.006, 24), M.rubber, 0, top(0.03) - 0.002, 0.03, 0, 0, Math.PI / 2);
  // side buttons (left)
  add(g, rbox(0.003, 0.006, 0.014, 0.0015), M.gloss(0x24272c), -Wd * 1.02, 0.013, -0.002, 0, 0.12, 0);
  add(g, rbox(0.003, 0.006, 0.014, 0.0015), M.gloss(0x24272c), -Wd * 1.0, 0.013, -0.019, 0, 0.12, 0);
  // RGB strip around the base
  const ring = [];
  for (let k = 0; k <= 64; k++) { const a = (k / 64) * Math.PI * 2; const z = Math.cos(a) * L * 0.985, x = Math.sin(a) * Wd * (z < 0 ? 1 + 0.18 * (-z / L) : 1 - 0.12 * (z / L)) * 1.0; ring.push(V(x, 0.0045, z)); }
  const strip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 96, 0.0011, 6, true), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  strip.userData.noAO = true; g.add(strip);
  g.rotation.y = o.yaw ?? -0.15;
  g.userData.update = (t) => { strip.material.color.copy(hsl(0.58 - t * 0.12, 1, 0.5)).multiplyScalar(2.4); wheel.rotation.x = 0; };
  g.userData.update(0);
  return g;
}
export function deskMat(M, o = {}) {
  const w = o.w ?? 0.9, d = o.d ?? 0.4, g = new THREE.Group(); g.name = 'deskMat';
  add(g, rbox(w, 0.003, d, 0.0014, 2), M.fabric(o.color ?? 0x1d1f24, 0x8e98a8), 0, 0.0015, 0).receiveShadow = true;
  // stitched edge
  const r = 0.012, pts = [];
  const cs = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, Math.PI / 2], [-w / 2 + r, -d / 2 + r, Math.PI], [w / 2 - r, -d / 2 + r, Math.PI * 1.5]];
  for (const [cx, cz, a0] of cs) for (let k = 0; k <= 6; k++) { const a = a0 + (k / 6) * (Math.PI / 2); pts.push(V(cx + Math.cos(a) * (r - 0.002), 0.0031, cz + Math.sin(a) * (r - 0.002))); }
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 200, 0.0011, 5, true), M.fabric(o.stitch ?? 0x3a3f48, 0xc9d2e0));
  return g;
}

/* ======================================================================================================== mug */
export function mug(M, o = {}) {
  const root = new THREE.Group(); root.name = 'mug';
  const g = new THREE.Group(); g.position.y = 0.005; root.add(g);      // the coaster's thickness lives INSIDE (callers set root.position)
  const R = 0.041, Hh = 0.096, th = 0.004;
  const prof = [V(0, 0.002, 0), V(R - 0.006, 0.0, 0), V(R - 0.001, 0.004, 0), V(R, 0.012, 0), V(R + 0.001, Hh - 0.004, 0), V(R - 0.0005, Hh, 0),
    V(R - th + 0.0005, Hh, 0), V(R - th, Hh - 0.004, 0), V(R - th - 0.0005, 0.016, 0), V(R - th - 0.006, th + 0.006, 0), V(0, th + 0.006, 0)];
  const body = add(g, new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p.x, p.y)), 64), M.ceramic(o.color ?? 0xece7de));
  const hdl = add(g, new THREE.TorusGeometry(0.026, 0.0065, 16, 40, Math.PI * 1.15), M.ceramic(o.color ?? 0xece7de), R + 0.004, Hh * 0.52, 0, 0, 0, -Math.PI * 0.575);
  hdl.scale.set(0.9, 1.15, 1);
  const coffee = add(g, new THREE.CircleGeometry(R - th - 0.0008, 48), new THREE.MeshPhysicalMaterial({ color: 0x2a150a, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 }), 0, Hh - 0.014, 0, -Math.PI / 2);
  coffee.castShadow = false;
  // coaster (cork)
  add(g, cyl(0.052, 0.052, 0.005, 48), new THREE.MeshPhysicalMaterial({ color: 0x9c7650, roughness: 0.95 }), 0, -0.0025, 0);
  if (o.steam !== false) { const st = steam(o); st.position.set(0, Hh - 0.01, 0); g.add(st); root.userData.update = st.userData.update; }
  return root;
}
/* soft steam: 3 crossed billboards with drifting procedural wisps (deterministic in t) */
export function steam(o = {}) {
  const g = new THREE.Group(); g.name = 'steam'; g.userData.noAO = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmt: { value: o.steamAmt ?? 0.32 } },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uAmt; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
      void main(){ vec2 uv=vUv; float t=uTime;
        float x=uv.x-0.5 + 0.18*(fb(vec2(uv.y*2.5 - t*0.35, 1.7))-0.5)*uv.y*2.0;
        float col=exp(-x*x/(0.012+0.05*uv.y*uv.y));
        float w=fb(vec2(uv.x*3.0, uv.y*4.0 - t*0.9)) ; float d=smoothstep(0.42,0.85,w);
        float fade=smoothstep(0.0,0.12,uv.y)*(1.0-smoothstep(0.45,1.0,uv.y));
        float a=col*d*fade*uAmt; gl_FragColor=vec4(vec3(0.92), a); }`,
  });
  for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.2), mat); m.position.y = 0.1; m.rotation.y = (k * Math.PI) / 3; m.userData.noAO = true; m.castShadow = false; m.renderOrder = 5; g.add(m); }
  g.userData.update = (t) => { mat.uniforms.uTime.value = t + (o.seed || 0); };
  return g;
}

/* ======================================================================================================== chair */
/* a gaming chair: five-star base with dual casters, gas lift, tilt mechanism, bolstered seat, tall winged backrest with
   harness slots, head + lumbar pillows, 4D armrests. Faces +Z (the sitter looks towards +Z). */
export function chair(M, o = {}) {
  const g = new THREE.Group(); g.name = 'chair';
  const body = o.body || M.leather(o.color ?? 0x17181c), acc = o.accentMat || M.leather(o.accent ?? 0x2f95ff), fab = M.fabric(o.fabric ?? 0x24262b, 0x9aa4b4);
  const base = new THREE.Group(); g.add(base);
  add(base, cyl(0.045, 0.05, 0.05, 32), M.powder, 0, 0.1, 0);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3; const arm = new THREE.Group(); arm.rotation.y = a; base.add(arm);
    const armGeo = rbox(0.33, 0.035, 0.05, 0.012, 3).clone(); const ap = armGeo.attributes.position;
    for (let i = 0; i < ap.count; i++) { const x = ap.getX(i); const s = 1 - 0.35 * ((x + 0.165) / 0.33); ap.setZ(i, ap.getZ(i) * s); ap.setY(i, ap.getY(i) * s - (x + 0.165) * 0.12); }
    armGeo.computeVertexNormals();
    add(arm, armGeo, M.blackAlu, 0.2, 0.095, 0);
    // caster: stem + fork + twin wheels
    const cs = new THREE.Group(); cs.position.set(0.355, 0.0, 0); arm.add(cs);
    add(cs, cyl(0.008, 0.008, 0.03, 12), M.chrome, 0, 0.065, 0);
    add(cs, rbox(0.05, 0.03, 0.04, 0.01), M.plastic(0x111214, 0.5), -0.008, 0.045, 0);
    for (const sz of [-1, 1]) { add(cs, cyl(0.025, 0.025, 0.014, 28), M.rubber, -0.014, 0.025, sz * 0.012, Math.PI / 2, 0, 0); add(cs, cyl(0.012, 0.012, 0.016, 16), M.chrome, -0.014, 0.025, sz * 0.012, Math.PI / 2, 0, 0); }
  }
  // gas lift + shroud
  add(g, cyl(0.014, 0.014, 0.14, 24), M.chrome, 0, 0.19, 0);
  for (let k = 0; k < 3; k++) add(g, cyl(0.028 - k * 0.002, 0.03 - k * 0.002, 0.045, 32), M.plastic(0x101113, 0.5), 0, 0.15 - k * 0.04 + 0.02, 0);
  // mechanism + paddle
  add(g, rbox(0.22, 0.045, 0.24, 0.01), M.powder, 0, 0.285, 0.0);
  add(g, rbox(0.12, 0.01, 0.02, 0.004), M.plastic(0x111214, 0.5), 0.17, 0.28, 0.06, 0, 0.3, 0);
  // seat: cushion + side bolsters + accent piping
  const seat = new THREE.Group(); seat.position.set(0, 0.36, 0.02); g.add(seat);
  add(seat, rbox(0.5, 0.06, 0.48, 0.02, 4), M.plastic(0x101113, 0.55), 0, -0.02, 0);
  const cush = add(seat, rbox(0.4, 0.08, 0.47, 0.035, 5), body, 0, 0.035, 0);
  add(seat, rbox(0.3, 0.012, 0.42, 0.006, 3), fab, 0, 0.076, 0.005);
  for (const sx of [-1, 1]) {
    add(seat, rbox(0.07, 0.1, 0.48, 0.03, 4), body, sx * 0.23, 0.05, 0, 0, 0, -sx * 0.25);
    add(seat, rbox(0.012, 0.012, 0.44, 0.005, 2), acc, sx * 0.192, 0.078, 0.0, 0, 0, -sx * 0.25);
  }
  // backrest: an extruded winged outline, reclined; a fabric centre panel; harness slots; pillows
  const back = new THREE.Group(); back.position.set(0, 0.42, -0.22); back.rotation.x = -(o.recline ?? 0.16); g.add(back);
  const sh = new THREE.Shape();
  const W0 = 0.27, Ww = 0.2, Wt = 0.16, Hh = 0.86;
  sh.moveTo(-W0, 0.02); sh.bezierCurveTo(-W0, 0.2, -Ww, 0.28, -Ww, 0.4); sh.bezierCurveTo(-Ww, 0.55, -W0 + 0.02, 0.6, -W0 + 0.02, 0.7);
  sh.bezierCurveTo(-W0 + 0.02, 0.8, -Wt, Hh, -Wt + 0.05, Hh); sh.lineTo(Wt - 0.05, Hh);
  sh.bezierCurveTo(Wt, Hh, W0 - 0.02, 0.8, W0 - 0.02, 0.7); sh.bezierCurveTo(W0 - 0.02, 0.6, Ww, 0.55, Ww, 0.4);
  sh.bezierCurveTo(Ww, 0.28, W0, 0.2, W0, 0.02); sh.lineTo(-W0, 0.02);
  // harness slots
  for (const sx of [-1, 1]) { const hp = new THREE.Path(); const cx = sx * 0.12, cy = 0.74; hp.absellipse(cx, cy, 0.022, 0.05, 0, Math.PI * 2, false); sh.holes.push(hp); }
  const bgeo = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 5, curveSegments: 24 });
  bgeo.translate(0, 0, -0.035);
  add(back, bgeo, body, 0, 0, 0);
  // centre panel (fabric) slightly proud, with accent piping
  const cp = new THREE.Shape(); const cw = 0.13;
  cp.moveTo(-cw, 0.06); cp.bezierCurveTo(-cw, 0.3, -cw + 0.02, 0.45, -cw + 0.02, 0.62); cp.lineTo(cw - 0.02, 0.62); cp.bezierCurveTo(cw - 0.02, 0.45, cw, 0.3, cw, 0.06); cp.lineTo(-cw, 0.06);
  add(back, new THREE.ExtrudeGeometry(cp, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 16 }), fab, 0, 0, 0.066);
  const pip = new THREE.CatmullRomCurve3(cp.getPoints(40).map((p) => V(p.x * 1.06, p.y, 0.09)), true);
  add(back, new THREE.TubeGeometry(pip, 120, 0.004, 6, true), acc);
  add(back, rbox(0.22, 0.09, 0.07, 0.035, 4), body, 0, 0.78, 0.09);                     // head pillow
  add(back, rbox(0.28, 0.1, 0.07, 0.04, 4), body, 0, 0.18, 0.1);                          // lumbar pillow
  // armrests
  for (const sx of [-1, 1]) {
    add(g, rbox(0.035, 0.2, 0.05, 0.008), M.plastic(0x101113, 0.5), sx * 0.27, 0.43, -0.02);
    add(g, rbox(0.03, 0.02, 0.18, 0.006), M.powder, sx * 0.26, 0.32, -0.02);
    add(g, rbox(0.085, 0.03, 0.25, 0.012, 3), M.rubber, sx * 0.27, 0.545, 0.0);
  }
  g.rotation.y = o.yaw ?? 0;
  g.userData.anchors = { seat: V(0, 0.45, 0.02) };
  return g;
}

/* ======================================================================================================== plant */
function leafGeo(len = 0.16, wid = 0.075, fold = 0.25, curl = 0.18) {
  const s = new THREE.Shape(); s.moveTo(0, 0);
  s.bezierCurveTo(wid * 0.9, len * 0.15, wid * 0.75, len * 0.75, 0, len); s.bezierCurveTo(-wid * 0.75, len * 0.75, -wid * 0.9, len * 0.15, 0, 0);
  const geo = new THREE.ShapeGeometry(s, 14); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const v = y / len; p.setZ(i, Math.abs(x) * fold - curl * v * v * len); }
  geo.computeVertexNormals();
  // midrib groove: darken nothing (normal does it); rotate so the leaf grows along +Y, faces +Z
  return geo;
}
export function plant(M, o = {}) {
  const g = new THREE.Group(); g.name = 'plant';
  const R = rng(o.seed ?? 5), potR = o.potR ?? 0.13, potH = o.potH ?? 0.22;
  const pot = [new THREE.Vector2(0, 0), new THREE.Vector2(potR * 0.78, 0), new THREE.Vector2(potR * 0.82, 0.01), new THREE.Vector2(potR, potH - 0.02),
    new THREE.Vector2(potR + 0.008, potH), new THREE.Vector2(potR - 0.006, potH), new THREE.Vector2(potR - 0.012, potH - 0.02), new THREE.Vector2(0, potH - 0.025)];
  add(g, new THREE.LatheGeometry(pot, 64), o.potMat || M.ceramic(o.potColor ?? 0xd9d4cb));
  add(g, cyl(potR - 0.01, potR - 0.01, 0.01, 48), M.soil, 0, potH - 0.03, 0);
  const lm = M.leaf(o.leaf ?? 0x2e6f3a), lm2 = M.leaf(o.leaf2 ?? 0x3f8a48);
  const stems = new THREE.Group(); stems.position.y = potH - 0.03; g.add(stems);
  const n = o.stems ?? 6, H = o.h ?? 0.7, sway = [];
  const LG = leafGeo(o.leafLen ?? 0.15, o.leafW ?? 0.075);
  const leafs = [];
  for (let s = 0; s < n; s++) {
    const a = (s / n) * Math.PI * 2 + R() * 0.6, lean = 0.12 + R() * 0.25, h = H * (0.6 + R() * 0.4);
    const sg = new THREE.Group(); sg.rotation.y = a; stems.add(sg); sway.push({ sg, ph: R() * 6, amp: 0.02 + R() * 0.02, lean });
    const pts = [V(0, 0, 0), V(lean * 0.2, h * 0.35, 0), V(lean * 0.55, h * 0.7, 0), V(lean, h, 0)];
    const curve = new THREE.CatmullRomCurve3(pts);
    add(sg, new THREE.TubeGeometry(curve, 16, 0.005, 6), M.leaf(0x3d6b2f));
    const nl = 5 + Math.floor(R() * 4);
    for (let k = 0; k < nl; k++) {
      const u = 0.3 + 0.7 * (k / nl) + R() * 0.05; const p = curve.getPointAt(Math.min(1, u));
      leafs.push({ sg, p, yaw: R() * Math.PI * 2, pitch: 0.5 + R() * 0.7, s: 0.75 + R() * 0.5 * (1 - u * 0.4), m: R() < 0.5 ? 0 : 1 });
    }
  }
  // instanced leaves (two greens), parented per stem through matrices
  for (const mi of [0, 1]) {
    const list = leafs.filter((l) => l.m === mi);
    const im = new THREE.InstancedMesh(LG, mi ? lm2 : lm, list.length); im.castShadow = true; im.receiveShadow = true;
    im.userData.list = list; g.add(im); g.userData['leaves' + mi] = im;
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  const place = (t) => {
    for (const s of sway) { s.sg.rotation.z = -Math.sin(t * 0.9 + s.ph) * s.amp; s.sg.rotation.x = Math.cos(t * 0.7 + s.ph) * s.amp * 0.6; s.sg.updateMatrix(); }
    stems.updateMatrix();
    for (const mi of [0, 1]) {
      const im = g.userData['leaves' + mi];
      im.userData.list.forEach((l, i) => {
        e.set(l.pitch, l.yaw, 0, 'YXZ'); q.setFromEuler(e); sc.setScalar(l.s);
        m4.compose(l.p, q, sc).premultiply(l.sg.matrix).premultiply(stems.matrix);
        im.setMatrixAt(i, m4);
      });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    }
  };
  g.userData.update = place; place(0);
  return g;
}

/* ======================================================================================================== desk lamp */
export function lamp(M, o = {}) {
  const g = new THREE.Group(); g.name = 'lamp';
  const mat = o.mat || M.powder;
  add(g, cyl(0.075, 0.08, 0.018, 48), mat, 0, 0.009, 0);
  add(g, cyl(0.012, 0.012, 0.02, 16), M.chrome, 0, 0.028, 0);
  const a1 = new THREE.Group(); a1.position.set(0, 0.035, 0); a1.rotation.z = o.a1 ?? -0.35; g.add(a1);
  add(a1, cyl(0.007, 0.007, 0.36, 16), mat, 0, 0.18, 0);
  add(a1, cyl(0.004, 0.004, 0.33, 8), M.chrome, 0.014, 0.18, 0);
  const j = new THREE.Group(); j.position.set(0, 0.36, 0); a1.add(j);
  add(j, cyl(0.016, 0.016, 0.03, 20), mat, 0, 0, 0, Math.PI / 2, 0, 0);
  const a2 = new THREE.Group(); a2.rotation.z = o.a2 ?? 1.6; j.add(a2);
  add(a2, cyl(0.006, 0.006, 0.32, 16), mat, 0, 0.16, 0);
  const hd = new THREE.Group(); hd.position.set(0, 0.32, 0); hd.rotation.z = o.a3 ?? 1.0; a2.add(hd);
  add(hd, cyl(0.03, 0.075, 0.12, 40, true), new THREE.MeshPhysicalMaterial({ color: 0x1b1c1f, metalness: 0.4, roughness: 0.4, clearcoat: 0.6, side: THREE.DoubleSide }), 0, -0.06, 0);
  add(hd, cyl(0.032, 0.032, 0.025, 24), mat, 0, 0.0, 0);
  const bulb = add(hd, new THREE.SphereGeometry(0.026, 24, 16), M.emissive(0xffd9a8, 6), 0, -0.1, 0); bulb.castShadow = false;
  const spot = new THREE.SpotLight(0xffd2a0, o.power ?? 3.5, 2.5, 0.75, 0.85, 2);
  spot.position.set(0, -0.1, 0); hd.add(spot);
  const tgt = new THREE.Object3D(); tgt.position.set(0, -1, 0); hd.add(tgt); spot.target = tgt;
  spot.castShadow = !!o.shadow; if (o.shadow) { spot.shadow.mapSize.set(1024, 1024); spot.shadow.radius = 6; spot.shadow.bias = -0.0005; }
  g.userData.light = spot; g.userData.bulb = bulb;
  return g;
}

/* ======================================================================================================== router */
/* a Wi-Fi router: matte body with a vent grid, four hinged antennas, a front LED row, back ports. Faces +Z (LEDs).
   router.userData.setOnline(k) 0..1 (LEDs + activity blink), anchors.wan = the WAN port (local). */
export function router(M, o = {}) {
  const g = new THREE.Group(); g.name = 'router';
  const W = 0.25, H = 0.04, D = 0.16;
  const shell = o.white ? M.gloss(0xe9eaec) : M.gloss(0x17181b);
  add(g, rbox(W, H, D, 0.012, 4), shell, 0, H / 2 + 0.006, 0);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(g, cyl(0.008, 0.009, 0.006, 16), M.rubber, x * (W / 2 - 0.025), 0.003, z * (D / 2 - 0.025));
  // vent grid on top (instanced slots)
  const slot = rbox(0.05, 0.002, 0.004, 0.0009, 1);
  const vents = new THREE.InstancedMesh(slot, M.plastic(0x050506, 0.8), 3 * 9); let vi = 0; const m4 = new THREE.Matrix4();
  for (let c = 0; c < 3; c++) for (let r = 0; r < 9; r++) { m4.makeTranslation((c - 1) * 0.062, H + 0.0062, (r - 4) * 0.011 - 0.01); vents.setMatrixAt(vi++, m4); }
  g.add(vents);
  // antennas
  const ants = [];
  [-0.105, -0.035, 0.035, 0.105].forEach((x, i) => {
    const a = new THREE.Group(); a.position.set(x, H + 0.002, -D / 2 + 0.006); g.add(a);
    add(a, cyl(0.007, 0.007, 0.016, 16), shell, 0, 0, 0, 0, 0, Math.PI / 2);
    const blade = new THREE.Group(); blade.rotation.z = (i - 1.5) * 0.12; blade.rotation.x = -0.12; a.add(blade);
    add(blade, rbox(0.017, 0.17, 0.008, 0.004, 3), shell, 0, 0.09, 0);
    ants.push(blade);
  });
  // front LEDs: power, internet, 2.4, 5G, LAN x2
  const ledG = rbox(0.009, 0.0035, 0.002, 0.0012, 1);
  const leds = new THREE.InstancedMesh(ledG, M.ledInstanced(o.ledK ?? 3.2), 6);
  leds.castShadow = false; leds.userData.noAO = true;
  for (let k = 0; k < 6; k++) { m4.makeTranslation(-0.06 + k * 0.024, H * 0.55 + 0.006, D / 2 + 0.0005); leds.setMatrixAt(k, m4); leds.setColorAt(k, new THREE.Color(0, 0, 0)); }
  g.add(leds);
  // back ports: WAN (blue-ish) + 4 LAN + power
  const portMat = M.plastic(0x08090a, 0.7);
  for (let k = 0; k < 5; k++) add(g, rbox(0.017, 0.014, 0.004, 0.001, 1), portMat, -0.06 + k * 0.024, 0.022, -D / 2 - 0.0005);
  add(g, rbox(0.019, 0.016, 0.002, 0.001, 1), M.plastic(o.wanColor ?? 0x2a5db0, 0.5), -0.06, 0.022, -D / 2 - 0.0012);
  add(g, cyl(0.005, 0.005, 0.004, 16), portMat, 0.085, 0.022, -D / 2 - 0.0005, Math.PI / 2, 0, 0);
  g.userData.anchors = { wan: V(-0.06, 0.022, -D / 2 - 0.004), power: V(0.085, 0.022, -D / 2 - 0.004), w: W, d: D };
  const state = { online: 1 };
  const green = new THREE.Color(0.25, 1.0, 0.55), amber = new THREE.Color(1.0, 0.55, 0.12), off = new THREE.Color(0.02, 0.02, 0.02);
  g.userData.setOnline = (k) => { state.online = k; };
  g.userData.update = (t) => {
    const on = state.online;
    for (let k = 0; k < 6; k++) {
      let c;
      if (k === 0) c = green.clone();                                                        // power stays on
      else if (k === 1) c = on > 0.5 ? green.clone() : amber.clone().multiplyScalar(0.9);    // internet: green -> amber
      else { const blink = hash(Math.floor(t * 9 + k * 3.7), k) > 0.35 ? 1 : 0.15; c = green.clone().multiplyScalar(on > 0.5 ? blink : 0.0); if (on <= 0.5) c = off.clone(); }
      leds.setColorAt(k, c);
    }
    leds.instanceColor.needsUpdate = true;
  };
  g.userData.update(0);
  return g;
}
/* RJ45 plug + boot on a cable end (for unplugging) */
export function rj45(M) {
  const g = new THREE.Group();
  add(g, rbox(0.012, 0.009, 0.022, 0.0015, 2), new THREE.MeshPhysicalMaterial({ color: 0xdfe7ee, roughness: 0.15, transmission: 0.6, thickness: 0.004 }), 0, 0, 0.011);
  add(g, rbox(0.014, 0.011, 0.02, 0.003, 2), M.plastic(0x2a5db0, 0.5), 0, 0, 0.03);
  return g;
}
/* wall jack: faceplate with two RJ45 sockets, on a wall facing +Z */
export function wallJack(M) {
  const g = new THREE.Group(); g.name = 'wallJack';
  add(g, rbox(0.07, 0.115, 0.01, 0.004, 2), M.gloss(0xe8e8e6), 0, 0, 0.005);
  for (const y of [0.02, -0.02]) add(g, rbox(0.016, 0.013, 0.004, 0.001, 1), M.plastic(0x0b0b0c, 0.7), 0, y, 0.0105);
  g.userData.anchors = { port: V(0, 0.02, 0.012) };
  return g;
}

/* ======================================================================================================== speakers */
export function speaker(M, o = {}) {
  const g = new THREE.Group(); g.name = 'speaker';
  const W = 0.12, H = 0.2, D = 0.15;
  add(g, rbox(W, H, D, 0.008, 3), o.wood ? M.walnut : M.plastic(0x18191c, 0.5), 0, H / 2, 0);
  add(g, rbox(W - 0.008, H - 0.008, 0.004, 0.004, 2), M.plastic(0x0d0e10, 0.6), 0, H / 2, D / 2);
  const cone = [new THREE.Vector2(0.0, -0.012), new THREE.Vector2(0.012, -0.012), new THREE.Vector2(0.04, -0.002), new THREE.Vector2(0.044, 0.0)];
  const w1 = add(g, new THREE.LatheGeometry(cone, 40), M.plastic(0x1e2024, 0.5), 0, 0.075, D / 2 + 0.002, Math.PI / 2, 0, 0);
  add(g, new THREE.TorusGeometry(0.045, 0.004, 10, 40), M.rubber, 0, 0.075, D / 2 + 0.002);
  add(g, new THREE.SphereGeometry(0.012, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.alu, 0, 0.155, D / 2 + 0.002, Math.PI / 2, 0, 0);
  add(g, new THREE.TorusGeometry(0.018, 0.003, 8, 32), M.plastic(0x2a2c31, 0.4), 0, 0.155, D / 2 + 0.003);
  return g;
}

/* ======================================================================================================== rug */
export function rug(M, o = {}) {
  const w = o.w ?? 2.0, d = o.d ?? 1.4;
  const tex = canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = o.base ?? '#3b3f48'; g.fillRect(0, 0, W, H);
    g.strokeStyle = o.line ?? '#5a606c'; g.lineWidth = 10; g.strokeRect(26, 26, W - 52, H - 52);
    g.lineWidth = 3; g.strokeRect(46, 46, W - 92, H - 92);
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 4000; i++) { const x = (i * 9301 + 49297) % 233280 / 233280 * W, y = (i * 4613 + 7919) % 23328 / 23328 * H; g.fillRect(x, y, 2, 2); }
  });
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.95, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x6a7282), normalMap: null });
  const g = new THREE.Group(); g.name = 'rug';
  add(g, rbox(w, 0.012, d, 0.005, 2), mat, 0, 0.006, 0);
  return g;
}

/* ======================================================================================================== shelf + books */
export function shelf(M, o = {}) {
  const g = new THREE.Group(); g.name = 'shelf';
  const w = o.w ?? 0.9, d = 0.2;
  add(g, rbox(w, 0.03, d, 0.004, 2), M.walnut, 0, 0, 0);
  for (const sx of [-1, 1]) add(g, rbox(0.02, 0.06, 0.12, 0.003), M.powder, sx * (w / 2 - 0.12), -0.04, -0.03);
  const R = rng(o.seed ?? 3); let x = -w / 2 + 0.04;
  const cols = [0x2f4f7a, 0xb8673f, 0xd9d4cb, 0x3c6e4f, 0x23262c, 0x8c3b3b, 0xc9a24a, 0x5a6273];
  const n = o.books ?? 9;
  for (let k = 0; k < n; k++) {
    const bw = 0.022 + R() * 0.02, bh = 0.17 + R() * 0.07, bd = 0.13 + R() * 0.04;
    const lean = k === n - 1 ? -0.25 : 0;
    const b = add(g, rbox(bw, bh, bd, 0.002, 2), M.plastic(cols[Math.floor(R() * cols.length)], 0.55), x + bw / 2, 0.015 + bh / 2, 0, 0, 0, lean);
    if (lean) b.position.x += 0.03;
    x += bw + 0.002;
  }
  if (o.extra !== false) { const pl = plant(M, { potR: 0.055, potH: 0.09, h: 0.22, stems: 5, leafLen: 0.07, leafW: 0.035, seed: 11 }); pl.position.set(w / 2 - 0.12, 0.015, 0); g.add(pl); g.userData.update = pl.userData.update; }
  return g;
}

/* ======================================================================================================== framed poster */
export function poster(M, o = {}) {
  const w = o.w ?? 0.5, h = o.h ?? 0.7, g = new THREE.Group(); g.name = 'poster';
  add(g, rbox(w, h, 0.025, 0.004, 2), M.gloss(0x141518), 0, 0, 0.0125);
  const art = printMaterial((c, W, H) => {
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0f1a2e'); gr.addColorStop(0.55, '#1c2f57'); gr.addColorStop(1, '#2f95ff'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.globalAlpha = 0.9; for (let k = 0; k < 7; k++) { c.beginPath(); c.lineWidth = 6; c.strokeStyle = k % 2 ? '#ff8a5b' : '#e8f2ff';
      for (let x = 0; x <= W; x += 8) { const y = H * 0.35 + k * 34 + Math.sin(x * 0.018 + k * 0.7) * 40; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = '#ffd9a8'; c.beginPath(); c.arc(W * 0.7, H * 0.2, W * 0.09, 0, Math.PI * 2); c.fill();
  }, 400, 560, { roughness: 0.4 });
  add(g, new THREE.PlaneGeometry(w - 0.06, h - 0.06), art, 0, 0, 0.0255);
  return g;
}

/* ======================================================================================================== the room */
/* a cut-away room diorama: oak plank floor slab, a back wall (z = -D/2) and a left wall (x = -W/2) with a window and
   skirting boards; open at the front and right. Origin = floor centre (top of the slab at y = 0).
   o.window: {z, w, h, sill} on the left wall; room.userData.anchors = {backZ, leftX, ...} */
export function room(M, o = {}) {
  const W = o.w ?? 3.6, D = o.d ?? 3.0, H = o.h ?? 2.5, T = 0.1, slab = 0.1;
  const g = new THREE.Group(); g.name = 'room';
  const fl = M.oakFloor.clone(); fl.map = M.oakFloor.map.clone(); fl.map.repeat.set(W / 1.4, D / 1.4); fl.map.needsUpdate = true;
  fl.roughnessMap = M.oakFloor.roughnessMap.clone(); fl.roughnessMap.repeat.copy(fl.map.repeat); fl.roughnessMap.needsUpdate = true;
  add(g, rbox(W, slab, D, 0.012, 3), fl, 0, -slab / 2, 0).name = 'floor';
  const wall = M.paint(o.wall ?? 0x3b3f47);
  const wallX = -W / 2 - T / 2, wallZ = -D / 2 - T / 2;
  // back wall (full)
  add(g, rbox(W + T, H, T, 0.01, 2), wall, -T / 2, H / 2, wallZ).name = 'backWall';
  // left wall with a window hole
  const win = Object.assign({ z: 0.15, w: 1.1, h: 1.15, sill: 0.95 }, o.window || {});
  const z0 = win.z - win.w / 2, z1 = win.z + win.w / 2, y0 = win.sill, y1 = win.sill + win.h;
  const seg = (za, zb, ya, yb) => { if (zb - za > 0.001 && yb - ya > 0.001) add(g, rbox(T, yb - ya, zb - za, 0.004, 1), wall, wallX, (ya + yb) / 2, (za + zb) / 2); };
  seg(-D / 2, z0, 0, H); seg(z1, D / 2, 0, H); seg(z0, z1, 0, y0); seg(z0, z1, y1, H);
  // window: frame, mullion, sill, glass, and a dusk sky outside
  const fr = M.gloss(0xe9e9e6);
  const wf = new THREE.Group(); wf.position.set(wallX, 0, win.z); g.add(wf);
  add(wf, rbox(T + 0.02, 0.05, win.w + 0.04, 0.006), fr, 0, y0 + 0.025, 0); add(wf, rbox(T + 0.02, 0.05, win.w + 0.04, 0.006), fr, 0, y1 - 0.025, 0);
  add(wf, rbox(T + 0.02, win.h, 0.05, 0.006), fr, 0, (y0 + y1) / 2, -win.w / 2 + 0.025); add(wf, rbox(T + 0.02, win.h, 0.05, 0.006), fr, 0, (y0 + y1) / 2, win.w / 2 - 0.025);
  add(wf, rbox(0.04, win.h - 0.08, 0.035, 0.005), fr, 0, (y0 + y1) / 2, 0);
  add(wf, rbox(0.04, 0.035, win.w - 0.08, 0.005), fr, 0, y0 + win.h * 0.62, 0);
  add(wf, rbox(0.2, 0.03, win.w + 0.12, 0.006), M.ceramic(0xe9e6df), 0.08, y0 - 0.015, 0);             // sill
  const glass = add(wf, new THREE.PlaneGeometry(win.w - 0.06, win.h - 0.06), M.windowGlass, 0, (y0 + y1) / 2, 0, 0, Math.PI / 2, 0);
  glass.castShadow = false; glass.userData.noAO = true;
  const skyTex = canvasTex(256, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#29466f'); gr.addColorStop(0.55, '#7a8fb5'); gr.addColorStop(0.8, '#f2b98a'); gr.addColorStop(1, '#ffd6a0'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.filter = 'blur(3px)'; c.fillStyle = 'rgba(40,52,78,.55)'; for (let k = 0; k < 14; k++) { const bw = 14 + (k * 37) % 22, bh = 18 + (k * 53) % 46; c.fillRect(k * 19 - 6, h - bh, bw, bh); }
    c.fillStyle = 'rgba(255,214,150,.7)'; for (let k = 0; k < 40; k++) { c.fillRect((k * 61) % w, h - 8 - (k * 29) % 40, 2, 2); } c.filter = 'none'; });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(win.w + 0.1, win.h + 0.1), new THREE.MeshBasicMaterial({ map: skyTex, color: new THREE.Color(o.skyK ?? 1.25, o.skyK ?? 1.25, o.skyK ?? 1.25) }));
  sky.position.set(wallX - T / 2 - 0.03, (y0 + y1) / 2, win.z); sky.rotation.y = Math.PI / 2; sky.userData.noAO = true; g.add(sky);
  // skirting boards
  add(g, rbox(W, 0.07, 0.015, 0.003), M.ceramic(0xdedbd4), 0, 0.035, -D / 2 + 0.0075);
  add(g, rbox(0.015, 0.07, D, 0.003), M.ceramic(0xdedbd4), -W / 2 + 0.0075, 0.035, 0);
  // the sun through the window: a warm spot from outside (the wall shadows everything but the opening)
  const sun = new THREE.SpotLight(o.sunColor ?? 0xffc98f, o.sun ?? 60, 12, 0.5, 0.6, 1.2);
  sun.position.set(wallX - 3.2, y1 + 1.6, win.z + 1.4);
  const sunT = new THREE.Object3D(); sunT.position.set(0.2, 0, -0.1); g.add(sunT); sun.target = sunT;
  sun.castShadow = o.sunShadow !== false; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.blurSamples = 12; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.01;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 10;
  g.add(sun);
  g.userData.sun = sun;
  g.userData.anchors = { backZ: -D / 2, leftX: -W / 2, W, D, H, win };
  return g;
}
