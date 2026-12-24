/* K3D deskroom - a ready-made world: a cut-away home office on the graphite stage (the approved look of the Ollama +
   Qwen 4 edit: "the room, PC and GPU are phenomenal"). Walnut desk against the back wall, a 27" monitor (any screen
   material: real recording frames via screen.js), RGB keyboard, mouse on a stitched mat, mug with steam, desk lamp,
   speakers, the glass-panel RGB gaming PC ON the desk (GPU inside), a gaming chair on a rug, a plant, a bookshelf, a
   poster, a window with the evening sun, and a router on a sideboard with its network cable to a wall jack.
     import { buildRoom, roomPoses, resolveCam, pinner, plugRig } from './assets/k3d/deskroom.js';
     const W = await buildRoom(S, M, { screen: frames });  // frames = screen_frames() output (or o.screenMat)
     const P = roomPoses(W);                                  // named camera poses: room, desk, router, deskTop, screen
     const cam = camTrack(resolveCam([[0, 'screen'], [2.4, 'desk', 'k.inOut']], W, P));
   Room frame (metres): floor top y = 0, back wall z = -1.5, left wall x = -1.8, open towards +x / +z. Put the stage's
   shadow catcher under the slab: createStage({ floorY: -0.1 }). Everything animates through P.animateAll(world, t)
   (registered here). Options: wall, sun (spot intensity), halo (false | alpha), gpu (false = no GPU), chair, mug, plant,
   sideboard, screen | screenMat. Returns handles + anchors (world points for pins / cameras).
   Contact: roomSupports(W) gives the flat supports for landOn / restOn; watchRoom(W) registers the props with check3d.
   o.ext (m) = a deeper room (forward), o.tAmb = the ambient clock offset (continuing beats). */
import * as THREE from 'three';
import * as P from './props.js';
import { makeGamingPC } from './gamingpc.js';
import { footageScreen } from './screen.js';
import { ease, clamp } from './util.js';
import { watch } from './contact.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export async function buildRoom(S, M, o = {}) {
  const world = new THREE.Group(); world.name = 'roomWorld'; S.scene.add(world);
  // o.ext (m): the room runs that much further FORWARD (+z); back wall, window and furniture stay put - for shots from inside
  // the front edge (a push-in saw past the left wall's cut end; contact.watchFrame finds it)
  const ext = o.ext || 0;
  const R = P.room(M, { w: 3.6, d: 3.0 + ext, h: 2.45, wall: o.wall ?? 0x55595f, window: { z: 0.2 - ext / 2, w: 1.15, h: 1.15, sill: 0.92 }, sun: o.sun ?? 55, sunShadow: o.sunShadow });
  R.position.z = ext / 2;
  world.add(R);
  if (o.halo !== false) world.userData.halo = { color: 0x2f95ff, a: typeof o.halo === 'number' ? o.halo : 0.22 };
  const topY = 0.75;
  const desk = P.desk(M, { w: 1.7, d: 0.74, top: M.walnut }); desk.position.set(0.05, 0, -1.1); world.add(desk);
  const mon = P.monitor(M, { cy: 0.43 }); mon.position.set(0.02, topY, -1.24); world.add(mon);
  const mat = P.deskMat(M, { w: 0.9, d: 0.4 }); mat.position.set(0.0, topY, -0.93); world.add(mat);
  const kb = P.keyboard(M); kb.position.set(-0.1, topY + 0.003, -0.95); world.add(kb);
  const ms = P.mouse(M); ms.position.set(0.3, topY + 0.003, -0.92); world.add(ms);
  const mug = P.mug(M, { color: 0xe9e4da }); mug.position.set(-0.55, topY, -0.98); mug.visible = o.mug !== false; world.add(mug);
  const lp = P.lamp(M, { a1: -0.42, a2: 1.75, a3: 1.05, power: o.lamp ?? 1.1 }); lp.position.set(-0.72, topY, -1.33); lp.rotation.y = 1.1; world.add(lp);
  for (const [x, ry] of [[-0.43, 0.18], [0.37, -0.22]]) { const sp = P.speaker(M, { wood: false }); sp.scale.setScalar(0.85); sp.position.set(x, topY, -1.3); sp.rotation.y = ry; world.add(sp); }
  // the gaming PC on the desk's right end, glass side towards the viewer (front +x)
  const pc = await makeGamingPC(M, { gpu: o.gpu !== false });
  pc.position.set(0.66, topY, -1.13); pc.rotation.y = Math.PI / 2 - 0.12; world.add(pc);
  const rg = P.rug(M, { w: 2.1, d: 1.5, base: '#373b44', line: '#596070' }); rg.position.set(0.12, 0, -0.35); world.add(rg);
  // the chair sits LEFT of the desk, out of the camera paths into the screen (it wiped moves when it stood in front)
  const ch = P.chair(M, { color: 0x17181c, accent: 0x2f95ff, yaw: Math.PI - 0.95 }); ch.position.set(-0.66, 0.012, -0.42); ch.visible = o.chair !== false; world.add(ch);
  const pl = P.plant(M, { potR: 0.16, potH: 0.3, h: 1.05, stems: 7, leafLen: 0.2, leafW: 0.1, seed: 4, potColor: 0x2a2c31 }); pl.position.set(-1.42, 0, -1.13); pl.visible = o.plant !== false; world.add(pl);
  const sh = P.shelf(M, { w: 0.85, books: 10 }); sh.position.set(-0.45, 1.58, -1.4); world.add(sh);
  const po = P.poster(M, { w: 0.5, h: 0.68 }); po.position.set(0.95, 1.55, -1.5); world.add(po);
  // sideboard + router + wall jack + network cable (left wall, front part); the jack sits above the sideboard so it shows
  const sb = new THREE.Group(); sb.position.set(-1.57, 0, 0.92); sb.visible = o.sideboard !== false; world.add(sb);
  P.add(sb, P.rbox(0.44, 0.5, 0.9, 0.01, 3), M.walnut, 0, 0.29, 0);
  for (const z of [-0.22, 0.22]) { P.add(sb, P.rbox(0.004, 0.42, 0.42, 0.002, 1), M.oak, 0.222, 0.29, z); P.add(sb, P.rbox(0.012, 0.012, 0.09, 0.005, 2), M.steel, 0.235, 0.42, z * 0.15 + (z > 0 ? -0.15 : 0.15)); }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.add(sb, P.cyl(0.012, 0.009, 0.04, 12), M.powder, x * 0.18, 0.02, z * 0.4);
  const rt = P.router(M, { white: false }); rt.position.set(0.0, 0.54, -0.05); rt.rotation.y = Math.PI / 2; sb.add(rt);
  const jack = P.wallJack(M); jack.position.set(-1.8, 0.9, 1.16); jack.rotation.y = Math.PI / 2; jack.visible = o.sideboard !== false; world.add(jack);
  world.updateMatrixWorld(true);
  const wan = rt.localToWorld(rt.userData.anchors.wan.clone());
  const port = jack.localToWorld(jack.userData.anchors.port.clone());
  const plug = P.rj45(M); plug.visible = o.sideboard !== false; world.add(plug);
  const netPts = [wan, wan.clone().add(V(-0.05, -0.004, 0.0)), V(-1.755, 0.575, (wan.z + port.z) / 2), V(-1.765, 0.8, port.z - 0.02)];
  const netCable = P.cable([...netPts, port], 0.0032, M.plastic(0x2a5db0, 0.45), 80); netCable.visible = o.sideboard !== false;
  world.add(netCable);
  world.add(P.cable([V(0.02, topY + 0.02, -1.3), V(0.0, topY - 0.08, -1.42), V(0.2, 0.5, -1.45), V(0.9, 0.06, -1.45), V(1.1, 0.03, -1.2)], 0.004, M.plastic(0x101113, 0.6)));
  world.add(P.cable([V(-0.12, topY + 0.008, -1.08), V(-0.14, topY - 0.02, -1.42), V(0.1, 0.62, -1.44)], 0.0022, M.plastic(0x101113, 0.6)));
  let scr = null;
  if (o.screen) { scr = footageScreen(S, o.screen); mon.userData.setScreen(scr.material); }
  else if (o.screenMat) mon.userData.setScreen(o.screenMat);
  const anchors = {
    screen: mon.userData.head.localToWorld(V(0, 0, 0.01)), router: rt.localToWorld(V(0, 0.05, 0)), jack: port.clone(),
    pc: pc.localToWorld(pc.userData.anchors.gpu.clone()), pcTop: pc.localToWorld(pc.userData.anchors.top.clone()),
    gpu: pc.localToWorld(pc.userData.anchors.gpu.clone()), deskLeft: V(-0.55, topY, -0.95),
  };
  // o.tAmb: the ambient clock (fans, RGB, steam, sway) starts there - a beat continuing the previous one's last frame passes
  // the previous duration (and createStage({ envYaw: tAmb * 0.035 }) for the specular sweep): the cut is seamless
  S.onLate((t) => P.animateAll(world, t + (o.tAmb || 0)));        // after the beat's state setters (see stage.onLate)
  return { world, room: R, desk, mon, kb, ms, mug, lamp: lp, pc, chair: ch, plant: pl, router: rt, jack, plug, netCable, netPts, scr, anchors, wan, port, topY };
}

/* the room's flat supports ({box}: desk top, desk mat, sideboard top) for restOn / landOn / watch */
export function roomSupports(W) {
  return { deskTop: { box: W.desk.getObjectByName('deskTop') }, mat: { box: W.world.getObjectByName('deskMat') }, side: { box: W.router.parent.children[0] } };
}
/* register the room's resting props with the contact check (scripts/check3d.cjs); the plug is checked every frame */
export function watchRoom(W) {
  const { deskTop, mat, side } = roomSupports(W);
  watch('room:mug', W.mug, [deskTop, mat], { static: true });
  watch('room:keyboard', W.kb, [mat], { static: true, step: 2 });
  watch('room:mouse', W.ms, [mat], { static: true });
  watch('room:lamp', W.lamp, [deskTop], { static: true });
  watch('room:pc', W.pc, [deskTop], { static: true, step: 4 });
  watch('room:router', W.router, [side], { static: true });
  watch('room:plug', W.plug, [side]);
}

/* a pose that frames the monitor's screen flat-on: the screen spans `frac` of the frame width with its centre at layout
   (cx, cy); camera and target shift together parallel to the screen, so it stays square-on (the legible "app" shot).
   Frame size and principal point come from the stage (window.__K3D: W, H, anchor). Default on a short: frac 0.92, centred
   on the anchor (a split's content area / a full visual's capture frame). */
export function screenPose(W, o = {}) {
  const S = window.__K3D || {}, LW = S.W || 1080, LH = S.H || 1920, an = S.anchor || [LW / 2, LH / 2];
  const fov = o.fov ?? 30, frac = o.frac ?? 0.92, cx = o.cx ?? an[0], cy = o.cy ?? an[1];
  const head = W.mon.userData.head; head.updateMatrixWorld(true);
  const q = head.getWorldQuaternion(new THREE.Quaternion());
  const n = V(0, 0, 1).applyQuaternion(q).normalize(), r = V(1, 0, 0).applyQuaternion(q).normalize(), u = V(0, 1, 0).applyQuaternion(q).normalize();
  const c = head.localToWorld(V(0, 0, 0.0095));
  const th = Math.tan(THREE.MathUtils.degToRad(fov / 2)), tw = th * LW / LH;
  const d = 0.597 / (2 * tw * frac);
  const fw = 2 * d * tw, fh = 2 * d * th;
  const off = r.clone().multiplyScalar(((an[0] - cx) / LW) * fw).add(u.clone().multiplyScalar(-((an[1] - cy) / LH) * fh));
  const l = c.clone().add(off);
  return { p: l.clone().addScaledVector(n, d).toArray(), l: l.toArray(), fov };
}

/* named poses of the room - framed for the 16:9 long-form (tested at 4K there). On a 9:16 short use them only as a starting
   point (`{pose, dp, dl, fov}`) and check every pose with still3d.cjs; screen and gpu adapt to the frame. */
export function roomPoses(W) {
  return {
    room: { p: [4.3, 3.0, 4.8], l: [0.0, 0.72, -0.6], fov: 30 },        // the whole diorama
    roomBig: { p: [3.05, 2.25, 3.35], l: [-0.25, 0.78, -0.35], fov: 30 }, // the room landed big
    wide: { p: [3.15, 2.3, 3.45], l: [0.62, 0.82, -0.5], fov: 30 },       // room left, space for 2D cards right (x 1550-1770)
    desk: { p: [1.72, 1.44, 0.93], l: [0.24, 0.91, -1.1], fov: 30 },      // medium-wide: monitor, keyboard, the glass PC
    items: { p: [1.85, 1.62, 1.35], l: [0.02, 1.08, -1.1], fov: 30 },     // desk + room above it for pinned cards
    router: { p: [0.6, 1.4, 2.3], l: [-1.55, 0.7, 0.45], fov: 30 },       // sideboard, router, wall jack
    jack: { p: [-0.1, 1.18, 1.9], l: [-1.65, 0.74, 0.62], fov: 30 },
    deskTop: { p: [-0.3, 1.33, -0.43], l: [-0.5, 0.75, -0.96], fov: 30 }, // looking down at the desk's left half (papers)
    gpu: gpuPose(W),                                                       // through the side glass: the GPU hero
    screen: screenPose(W),
  };
}

/* through the PC's side glass at the GPU (fans down, light bar towards the glass): dist = metres from the glass side */
export function gpuPose(W, o = {}) {
  W.pc.updateMatrixWorld(true);
  const tgt = W.pc.localToWorld(W.pc.userData.anchors.gpu.clone());
  const n = V(-1, 0, 0).applyQuaternion(W.pc.getWorldQuaternion(new THREE.Quaternion())).normalize();   // the glass normal
  const p = tgt.clone().addScaledVector(n, o.dist ?? 0.58).add(V(o.dx ?? 0.08, o.up ?? 0.16, 0));
  return { p: p.toArray(), l: tgt.clone().add(V(0, -0.02, 0)).toArray(), fov: o.fov ?? 30 };
}

/* camera keys -> camTrack keys: [t, poseName | {p,l,fov} | {pose, dp:[dx,dy,dz], dl:[..], fov} | {screen:{frac,cx,cy}}, ease] */
export function resolveCam(keys, W, P) {
  return keys.map(([t, k, e]) => {
    let v;
    if (typeof k === 'string') v = P[k];
    else if (k.screen) v = screenPose(W, k.screen);
    else if (k.pose) { const b = P[k.pose]; v = { p: b.p.map((x, i) => x + ((k.dp || [])[i] || 0)), l: b.l.map((x, i) => x + ((k.dl || [])[i] || 0)), fov: k.fov ?? b.fov }; }
    else v = k;
    if (!v) throw new Error('unknown camera pose ' + JSON.stringify(k));
    return [t, { p: v.p, l: v.l, fov: v.fov ?? 30 }, e || 'k.inOut'];
  });
}

/* HTML pins: elements (#id) placed every frame on a projected world point (register AFTER the camera's onFrame).
   pin = {id, at:[x,y,z] | Vector3, w, h, ref (distance where scale = 1), kmin, kmax}. Animate opacity / pop on an INNER
   element (the pin owns the outer element's transform). Keep a pinned card's scale floor so its text stays >= 22 px. */
export function pinner(S, pins) {
  const els = pins.map((p) => ({ ...p, el: document.getElementById(p.id), v: p.at.isVector3 ? p.at : V(...p.at) }));
  return () => {
    for (const p of els) {
      if (!p.el) continue;
      const [x, y] = S.project(p.v);
      let k = 1;
      if (p.ref) k = Math.min(p.kmax ?? 1.25, Math.max(p.kmin ?? 0.92, p.ref / S.camera.position.distanceTo(p.v)));
      p.el.style.transform = `translate(${(x - p.w / 2).toFixed(2)}px,${(y - p.h / 2).toFixed(2)}px) scale(${k.toFixed(4)})`;
    }
  };
}

/* the network plug: seated in the wall jack, pulled out at T.unplug (out along the wall normal, then it drops onto the
   sideboard); the router's internet LED turns amber and its Wi-Fi LEDs go dark 0.25 s later */
export function plugRig(W, T = {}) {
  const { plug, netCable, port } = W;
  const n = V(1, 0, 0);
  const pts0 = W.netPts.map((p) => p.clone());
  const ramp = (t, t0, d, e) => ease(e)(clamp((t - t0) / d, 0, 1));
  return (t) => {
    const k = T.unplug != null ? ramp(t, T.unplug, 0.55, 'power2.inOut') : 0;
    const drop = T.unplug != null ? ramp(t, T.unplug + 0.35, 0.5, 'power2.in') : 0;
    const tip = port.clone().addScaledVector(n, -0.016 + 0.16 * k).add(V(0, -0.27 * drop, 0.03 * k));
    plug.position.copy(tip); plug.lookAt(tip.clone().addScaledVector(n, -1)); plug.rotateY(Math.PI); plug.rotateX(-0.9 * drop);
    const tail = plug.localToWorld(V(0, 0, 0.042));
    const bend = tail.clone().add(V(0.05 + 0.04 * k, -0.05 - 0.05 * drop, -0.02));
    netCable.userData.setPoints([...pts0.slice(0, 3), pts0[3].clone().lerp(bend, k), tail]);
    W.router.userData.setOnline(t < (T.unplug ?? 1e9) + 0.25 ? 1 : 0);
  };
}

/* a printed paper sheet (A5, slight curl) with a canvas print: draw(ctx, w, h) on a 600 x 848 canvas; land it with
   contact.landOn (supports: the desk top, the mat, the sheets below) and watch() it. Text on paper is
   fine in 3D when the camera looks down at it fairly square (big headings >= ~40 layout px); keep paper albedo ~0.9,
   pure white blows out under the lamp / sun. */
export function paperSheet(draw, o = {}) {
  const W_ = 600, H_ = 848, c = document.createElement('canvas'); c.width = W_; c.height = H_; const g = c.getContext('2d');
  g.fillStyle = o.paper || '#E4E4DF'; g.fillRect(0, 0, W_, H_); draw(g, W_, H_);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(o.w ?? 0.148, o.h ?? 0.21, 12, 16); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, hw = (o.w ?? 0.148) / 2, hh = (o.h ?? 0.21) / 2;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.0008 + 0.0014 * (x / hw) ** 2 + 0.0012 * Math.max(0, -z / hh) ** 3); }   // curl <= ~2 mm: stacks rest cleanly
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.8, sheen: 0.15, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide }));
  m.castShadow = true; m.receiveShadow = true; m.userData.redraw = () => { tex.needsUpdate = true; };
  return m;
}
