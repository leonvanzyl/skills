/* k3d/studiodesk.js - a creator's evening studio, built for 9:16: a walnut desk with a big monitor, keyboard, mouse, a steaming mug and a lamp, a
   slatted wood wall with two guitars, a plant and warm practicals, and an LED wash that goes from ember to azure.
     import { studioDesk, STUDIO } from './k3d/studiodesk.js';
     const S = shortStage({ ...STUDIO });                                          // the evening light; add your own options after it
     const W = studioDesk(S, M, { screen: frames });                                // frames = screen_frames(...) config, or screenMat
     const P = W.poses(), cam = camTrack([[0, P.wide], [2.1, P.desk, 'k.inOut'], [3.4, P.screen, 'k.inOut']]);
     S.onFrame((t) => cam.apply(S.camera, t));   S.onFrame((t) => W.mood(k(t)));       // 0 = ember, 1 = azure
   Frame (metres): the desk's centre at x 0, z 0; 1.7 wide, 0.8 deep, its top at y 0.75 (W.topY); front edge z +0.40; the wall z -0.62; floor y 0. It animates
   itself (S.onLate). Give no floorY: STUDIO carries it.
   o { screen (footageScreen config) | screenMat (any screen.js material; default = a calm wallpaper), monitor { w 0.74 } , keyboard true (false = also no mouse
       and mat: a clear desk for five objects), mug true, lamp true, guitars true, plant true, rug true, person null | index of people2 CAST (a Clay typist in
       the chair, W.person.pose options in W.personPose), mood 0.0..1 | 'ember' | 'azure' (default 'ember'), tAmb 0 }
   W.poses(mode = S.mode) -> { wide, desk, screen, overShoulder, cover, left, right, top }: each { p, l, fov }, framed for a split (y 40-900) or a full visual (120-1230):
       wide  the whole desk, monitor and guitars      desk  monitor + the props round it      screen  the monitor flat-on, 1000 px wide (a real recording reads)
       overShoulder  from behind the sitter's right shoulder (use person)      cover  all of it below y 620 (run 0, frame 0; the wall above is calm for the title)
       left / right  the desk's left end (camera, prints) / right end (a guest)      top  looking down on the desk's front half (prints, the row)
   W.screenPose({ frac 0.93, rect [x0, y0, x1, y1] (0..1 of the screen: go close on a part of the recording), cy })   W.fit(points | objects, { az, el, fov, rect })
   W.spots: places with room, { pos, rotY }: guest (right end, looking in), guestFront, camera (left, for the instant camera), prints (left front), hero (hovering over
       the monitor), heroDesk, wall (a picture's hook over the monitor), row(i, n = 5) (a line of objects along the front; with keyboard: false they get the full depth)
   W.mood(k | 'ember' | 'azure'), W.dim(k) (1 = normal, 0 = the practicals and LEDs off: a power cut, a focus moment), W.setScreen(material)
   W.supports { desk, mat } for landOn / restOn / watch; W.watchAll() registers its own props with check3d (done by default). */
import * as THREE from 'three';
import * as P from './props.js';
import * as P2 from './people2.js';
import { registerPeopleChecks } from './nav.js';
import { footageScreen, canvasScreen } from './screen.js';
import { watch } from './contact.js';
import { fitPose, boxPoints, RECT } from './fitpose.js';
import { guitar } from './guitar.js';
import { clamp, lerp } from './util.js';
import { canvasTex, valueNoise, fbm } from './materials.js';
export { guitar, fitPose, boxPoints, RECT };

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* createStage options for this set: a soft warm key from the front left (the room's ceiling light, low), a cool rim, little fill: evening */
export const STUDIO = { fov: 26, floorY: -0.06, keyPos: [-2.2, 3.6, 3.4], key: 1.75, keyColor: 0xffe4c8, rim: 1.1, rimPos: [2.6, 2.4, 0.4], rimColor: 0x9fc4ff, fill: 0.36, envIntensity: 0.5, shadowBox: 1.7, target: [0, 0.95, 0],
  ao: { radius: 0.05, thickness: 0.12 }, bloom: { strength: 0.42, radius: 0.6, threshold: 1.25 }, halo: false };
const EMBER = new THREE.Color(0xff8f55), AZURE = new THREE.Color(0x2f8cff);

/* a small globe lamp: opal glass on a brass foot (warm; W.dim drives it) */
export function globeLamp(M, o = {}) {
  const g = new THREE.Group(), r = o.r ?? 0.062; g.name = 'globeLamp'; P.add(g, P.cyl(0.048, 0.052, 0.012, 48), M.gold, 0, 0.006, 0); P.add(g, P.cyl(0.006, 0.006, 0.05, 20), M.gold, 0, 0.035, 0); P.add(g, P.cyl(0.024, 0.02, 0.014, 36), M.gold, 0, 0.062, 0);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xfff1dc, emissive: 0xffb56a, emissiveIntensity: 0.74, roughness: 0.6 }), s = P.add(g, new THREE.SphereGeometry(r, 48, 32), mat, 0, 0.066 + r * 0.95, 0); s.castShadow = false;
  const l = new THREE.PointLight(0xffb070, o.power ?? 0.32, 2.4, 2); l.position.set(0, 0.066 + r, r + 0.05); g.add(l); g.userData.set = (k) => { mat.emissiveIntensity = 0.04 + 0.70 * k; l.intensity = (o.power ?? 0.32) * k; }; return g;
}
/* long-grain walnut (the grain runs along u): slow cathedral figure, fine pores */
let WAL = null;
export function longWalnut() {
  if (WAL) return WAL; const n = valueNoise(611), n2 = valueNoise(612);
  return (WAL = canvasTex(2048, 1024, (g, w, h) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = fbm(n, x * 0.0016, y * 0.0075, 3), ring = 0.5 + 0.5 * Math.sin((y * 0.012 + a * 7.5) * 5.6), fine = fbm(n2, x * 0.010, y * 0.42, 2), band = fbm(n, x * 0.0006 + 40, y * 0.018, 2), m = Math.min(1, Math.pow(ring, 1.7) * 0.40 + fine * 0.42 + band * 0.25);
    d[k++] = 138 - 66 * m; d[k++] = 94 - 50 * m; d[k++] = 64 - 37 * m; d[k++] = 255; } g.putImageData(im, 0, 0); }));
}
/* the default screen: a calm wallpaper (soft azure and ember dunes), nothing to read */
function wallpaper(S) {
  return canvasScreen(S, { w: 1280, h: 720, key: () => 0, draw: (g, t, w, h) => {
    const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#0d1526'); a.addColorStop(0.55, '#1a3260'); a.addColorStop(1, '#2f6fc4'); g.fillStyle = a; g.fillRect(0, 0, w, h);
    const s = g.createRadialGradient(w * 0.68, h * 0.36, 0, w * 0.68, h * 0.36, 300); s.addColorStop(0, 'rgba(255,196,150,.95)'); s.addColorStop(0.16, 'rgba(255,160,110,.55)'); s.addColorStop(1, 'rgba(255,138,91,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    ['#1f4a8c', '#183a72', '#102a56', '#0a1c3c'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.52 + i * 0.12) + Math.sin(x * (0.0042 + i * 0.0011) + i * 1.9) * (46 - i * 6) + Math.sin(x * 0.011 + i) * 9); g.lineTo(w, h); g.fill(); });
  } });
}

export function studioDesk(S, M, o = {}) {
  const world = new THREE.Group(); world.name = 'studio'; S.scene.add(world);
  const topY = 0.75, WZ = -0.62, tAmb = o.tAmb || 0;
  /* ---- the room: a slatted wood wall over a dark base, an oak floor, a rug ---- */
  const wall = new THREE.Group(); world.add(wall);
  P.add(wall, P.rbox(6.4, 3.5, 0.06, 0.004, 1), new THREE.MeshPhysicalMaterial({ color: 0x15130f, roughness: 0.95 }), 0, 1.70, WZ - 0.052).name = 'wall';
  { const pitch = 0.052, n = 118, sg = P.rbox(0.036, 3.4, 0.022, 0.0045, 3).clone(), u = sg.attributes.uv, p = sg.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getY(i) / 1.7, p.getX(i) / 0.55 + p.getZ(i) * 1.6);
    const sm = new THREE.MeshPhysicalMaterial({ map: longWalnut(), color: 0xd6ccc2, roughness: 0.6, clearcoat: 0.14, clearcoatRoughness: 0.5 });
    sm.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_INSTANCING\n vMapUv += vec2(fract(instanceMatrix[3][0] * 7.31), fract(instanceMatrix[3][0] * 3.77));\n#endif'); }; sm.customProgramCacheKey = () => 'studio-slat';
    const im = new THREE.InstancedMesh(sg, sm, n), m4 = new THREE.Matrix4(), c = new THREE.Color(); for (let i = 0; i < n; i++) { im.setMatrixAt(i, m4.makeTranslation((i - (n - 1) / 2) * pitch, 1.70, WZ - 0.011)); const v = 0.86 + 0.28 * (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1); im.setColorAt(i, c.setRGB(v, v * 0.985, v * 0.96)); } im.castShadow = im.receiveShadow = true; im.name = 'slats'; wall.add(im); }
  { const fm = M.oakFloor.clone(); fm.map = M.oakFloor.map.clone(); fm.map.repeat.set(7.2, 4.2); fm.map.needsUpdate = true; fm.roughnessMap = M.oakFloor.roughnessMap.clone(); fm.roughnessMap.repeat.copy(fm.map.repeat); fm.roughnessMap.needsUpdate = true; fm.color = new THREE.Color(0x8f8478); P.add(world, P.rbox(6.4, 0.05, 6.0, 0.006, 2), fm, 0, -0.025, WZ + 2.97).name = 'floor'; }
  P.add(world, P.rbox(6.4, 0.09, 0.016, 0.004, 2), M.plastic(0x1a1816, 0.6), 0, 0.045, WZ + 0.008);
  if (o.rug !== false) { const r = P.rug(M, { w: 2.0, d: 1.35, base: '#26262b', line: '#3d3e46' }); r.position.set(0, 0, 0.85); r.children[0].material.sheenColor.multiplyScalar(0.22); world.add(r); }
  /* ---- the desk and what stands on it ---- */
  const topM = M.walnut.clone(); Object.assign(topM, { map: longWalnut(), roughness: 0.6, clearcoat: 0.16, clearcoatRoughness: 0.55 });                 // satin: glossy walnut mirrored every small light as a blown spot
  const desk = P.desk(M, { w: 1.7, d: 0.8, top: topM }); world.add(desk); const deskTop = desk.getObjectByName('deskTop');
  const mw = (o.monitor && o.monitor.w) || 0.74, mh = mw * 9 / 16, mon = P.monitor(M, { sw: mw, sh: mh, cy: 0.115 + mh / 2, tilt: -0.045 }); mon.position.set(0, topY, -0.20); world.add(mon);
  const kbOn = o.keyboard !== false, W = { world, wall, desk, mon, topY, wallZ: WZ };
  if (kbOn) {
    W.mat = P.deskMat(M, { w: 0.80, d: 0.30, color: 0x202227 }); W.mat.position.set(0.02, topY, 0.165); W.kb = P.keyboard(M, { ledK: 1.7 }); W.kb.position.set(-0.07, topY + 0.003, 0.165); W.ms = P.mouse(M); W.ms.position.set(0.27, topY + 0.003, 0.18); world.add(W.mat, W.kb, W.ms);
    const ku = W.kb.userData.update; W.kb.userData.update = null; W.kbLight = (t) => ku(t);
  }
  if (o.mug !== false) { W.mug = P.mug(M, { color: 0xe6dfd2 }); W.mug.position.set(kbOn ? 0.475 : -0.44, topY, kbOn ? 0.20 : -0.12); W.mug.rotation.y = -0.6; world.add(W.mug); }
  if (o.lamp !== false) { W.lamp = P.lamp(M, { a1: 0.30, a2: -1.42, a3: 1.42, power: 1.7 }); W.lamp.position.set(-0.745, topY, -0.25); W.lamp.rotation.y = -0.30; world.add(W.lamp); }
  W.globe = globeLamp(M); W.globe.position.set(0.755, topY, -0.29); world.add(W.globe);
  W.speakers = [-1, 1].map((s) => { const sp = P.speaker(M, { wood: true }); sp.scale.setScalar(0.92); sp.position.set(s * 0.475, topY, -0.27); sp.rotation.y = -s * 0.2; sp.traverse((m) => { if (m.material === M.walnut) m.material = topM; }); world.add(sp); return sp; });
  /* ---- the wall: two guitars, softly lit; a plant beside the desk ---- */
  if (o.guitars !== false) { const a = guitar(M, { kind: 'acoustic' }), e = guitar(M, { kind: 'electric' }); a.position.set(-0.70, 2.16, WZ); a.rotation.z = 0; e.position.set(0.70, 2.10, WZ); world.add(a, e); W.guitars = [a, e]; }
  if (o.plant !== false) { const pl = P.plant(M, { potR: 0.15, potH: 0.28, h: 0.95, stems: 7, leafLen: 0.19, leafW: 0.09, seed: 4, potColor: 0x2c2d31 }); pl.position.set(1.22, 0, -0.26); world.add(pl); W.plant = pl; }
  /* ---- light: the LED wash on the wall (mood), warm picture lights on the guitars, the screen's own spill ---- */
  const led = [[-0.33, 1.13], [0, 1.18], [0.33, 1.13]].map(([x, y]) => { const l = new THREE.PointLight(0xffffff, 1, 2.0, 2); l.position.set(x, y, WZ + 0.26); world.add(l); return l; });
  const strip = P.add(world, P.rbox(1.5, 0.006, 0.006, 0.002, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, topY - 0.045, -0.392); strip.castShadow = false; strip.userData.noAO = true; strip.userData.edgeOk = true;       // an LED strip under the desk's back edge
  const under = new THREE.PointLight(0xffffff, 0.5, 1.8, 2); under.position.set(0, 0.62, -0.48); world.add(under);
  const pics = [-0.70, 0.70].map((x) => { const l = new THREE.SpotLight(0xffc490, 3.4, 3.2, 0.44, 0.9, 2); l.position.set(x * 0.92, 2.95, WZ + 0.95); l.target.position.set(x, 1.45, WZ); world.add(l, l.target); return l; });
  const glow = new THREE.SpotLight(0xbcd4ff, 0.55, 1.6, 1.0, 1, 2); glow.position.set(0, topY + 0.40, -0.16); glow.target.position.set(0, topY, 0.42); world.add(glow, glow.target);
  const st = { mood: 0, dim: 1 }, c = new THREE.Color();
  const apply = () => { const m = st.mood, k = st.dim; c.copy(EMBER).lerp(AZURE, m); if (m > 0 && m < 1) { const h = 4 * m * (1 - m); c.lerp(new THREE.Color(0xb06cff), 0.35 * h); }
    led.forEach((l, i) => { l.color.copy(c); l.intensity = (i === 1 ? 0.50 : 0.34) * k * lerp(1, 1.9, m); }); under.color.copy(c); under.intensity = 0.34 * k * lerp(1, 1.8, m); strip.material.color.copy(c).multiplyScalar(0.05 + 1.9 * k); pics.forEach((l) => { l.intensity = 3.4 * k; });
    if (W.lamp) { W.lamp.userData.light.intensity = 1.7 * k; W.lamp.userData.bulb.visible = k > 0.03; } W.globe.userData.set(k); };
  W.mood = (k) => { st.mood = k === 'ember' ? 0 : k === 'azure' ? 1 : clamp(k, 0, 1); apply(); }; W.dim = (k) => { st.dim = clamp(k, 0, 1.3); apply(); }; W.mood(o.mood ?? 0);
  /* ---- the screen ---- */
  W.setScreen = (mat) => mon.userData.setScreen(mat);
  if (o.screen) { W.scr = footageScreen(S, o.screen); W.setScreen(W.scr.material); } else W.setScreen(o.screenMat || (W.scr = wallpaper(S)).material);
  /* ---- somebody at the desk ---- */
  if (o.person != null) {
    const ch = P.chair(M, { color: 0x1b1c20, accent: 0x3a4250 }); ch.position.set(-0.07, 0.012, 0.165 + 0.52); ch.rotation.y = Math.PI; world.add(ch); W.chair = ch;
    const pc = P2.character({ ...P2.CAST[o.person], seed: 3 }); world.add(pc.root); W.person = pc; W.personPose = { mode: 'type', pos: [-0.07, 0, 0.165 + 0.48], rotY: Math.PI, seat: 0.48, keys: V(-0.07, topY + 0.038, 0.165), look: V(0, topY + 0.3, -0.2), lookW: 0.6 };
    registerPeopleChecks('studio', { movers: () => [{ name: 'studio', x: pc.root.position.x, z: pc.root.position.z, r: 0.35, moving: false }], arms: () => pc.armMetrics().map((m) => ({ name: 'studio', ...m })) });
  }
  S.onLate((t) => { if (W.person) W.person.pose(t + tAmb, W.personPose); if (W.kbLight) W.kbLight(t + tAmb); P.animateAll(world, t + tAmb); });
  /* ---- supports, spots ---- */
  W.supports = { desk: { box: deskTop }, mat: W.mat ? { box: W.mat } : null }; const sup = [W.supports.desk, W.supports.mat].filter(Boolean);
  const rowZ = kbOn ? 0.345 : 0.17;
  W.spots = { guest: { pos: [0.63, topY, 0.06], rotY: -0.50 }, guestFront: { pos: [0.50, topY, 0.17], rotY: -0.4 }, camera: { pos: [-0.56, topY, 0.07], rotY: 0.42 }, prints: { pos: [-0.56, topY, 0.285], rotY: 0.2 }, hero: { pos: [0, topY + 0.115 + mh + 0.135, -0.14], rotY: 0 }, heroDesk: { pos: [0.50, topY + 0.13, 0.10], rotY: -0.25 },
    wall: { pos: [0, 1.93, WZ], rotY: 0 }, row: (i, n = 5) => ({ pos: [(i - (n - 1) / 2) * (1.36 / Math.max(1, n - 1)), topY, rowZ], rotY: 0 }) };
  W.watchAll = () => { watch('studio:monitor', mon, [W.supports.desk], { static: true, step: 2 }); for (const [n, x] of [['kb', W.kb], ['mouse', W.ms], ['mug', W.mug], ['lamp', W.lamp], ['globe', W.globe], ['spL', W.speakers[0]], ['spR', W.speakers[1]]]) if (x) watch('studio:' + n, x, sup, { static: true, step: 2 }); if (W.person) watch('studio:person', W.person.root, [...sup, W.kb && W.kb.getObjectByName('kbCase')].filter(Boolean)); };
  if (o.checks !== false) W.watchAll();
  /* ---- cameras ---- */
  world.updateMatrixWorld(true);
  const scrPt = (u, v) => mon.userData.head.localToWorld(V((u - 0.5) * mw, (0.5 - v) * mh, 0.0095));
  W.screenPoint = scrPt; W.anchors = { screen: scrPt(0.5, 0.5), lamp: V(-0.6, topY + 0.35, -0.1), guitars: [V(-0.70, 1.55, WZ + 0.1), V(0.70, 1.55, WZ + 0.05)] };
  W.fit = (what, q = {}) => fitPose(S, Array.isArray(what) && what.length && !what[0].isObject3D ? what : boxPoints(what), q);
  W.screenPose = (q = {}) => { const r = q.rect || [0, 0, 1, 1], fv = S.mode !== 'split', x = [540 - 540 * (q.frac ?? 0.93), 540 + 540 * (q.frac ?? 0.93)], cy = q.cy ?? (fv ? 690 : 475), hh = (fv ? 540 : 415);
    return fitPose(S, [scrPt(r[0], r[1]), scrPt(r[2], r[1]), scrPt(r[2], r[3]), scrPt(r[0], r[3])], { az: q.az ?? 0, el: q.el ?? 2.6, fov: q.fov ?? 26, rect: [x[0], cy - hh, x[1], cy + hh] }); };
  W.poses = (mode = S.mode) => {
    const fv = mode !== 'split', R = fv ? RECT.fv : RECT.split, box = (x0, y0, z0, x1, y1, z1) => { const a = []; for (let i = 0; i < 8; i++) a.push([i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]); return a; };
    const top = topY + 0.115 + mh;
    return {
      wide: fitPose(S, box(-0.86, 0.70, -0.4, 0.86, fv ? 2.36 : 1.98, 0.40), { az: fv ? 13 : 12, el: fv ? 11 : 9, rect: fv ? [10, 130, 1070, 1215] : [10, 40, 1070, 895] }),
      desk: fitPose(S, box(-0.62, topY - 0.03, -0.2, 0.74, top + 0.04, 0.34), { az: fv ? 13 : 12, el: fv ? 17 : 14, rect: fv ? [15, 140, 1065, 1215] : [15, 50, 1065, 890] }),
      screen: W.screenPose({}),
      overShoulder: fitPose(S, [scrPt(0, 0), scrPt(1, 0), scrPt(1, 1), scrPt(0, 1), V(0.05, topY, 0.30)], { az: 24, el: fv ? 17 : 14, rect: fv ? [70, 330, 1010, 1000] : [120, 90, 1010, 700] }),
      cover: fitPose(S, box(-0.86, topY - 0.03, -0.4, 0.86, top, 0.40), { az: 10, el: 9, rect: fv ? RECT.coverFv : [40, 640, 1040, 960] }),
      left: fitPose(S, box(-0.82, topY - 0.02, -0.12, -0.28, topY + 0.30, 0.38), { az: 14, el: 20, rect: R }),
      right: fitPose(S, box(0.30, topY - 0.02, -0.2, 0.86, topY + 0.42, 0.34), { az: -12, el: 13, rect: R }),
      top: fitPose(S, box(-0.72, topY, 0.0, 0.72, topY + 0.02, 0.39), { az: 0, el: 52, rect: R }),
    };
  };
  return W;
}
