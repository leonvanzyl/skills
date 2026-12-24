/* Example 3D scene for a short (K3D kit, 9:16): a split run. A Clay typist at a walnut desk, the 27" monitor streaming a chat
   (a drawn canvas screen; with a real recording use footageScreen + screen_frames()), keyboard, mouse, a mug with steam, the
   chair. Frame 0 = the desk landed at rest in the split's content area; on the cue word the camera pushes in past the typist's
   right shoulder to the monitor; a 2D glass pill is pinned above the monitor (the page pops its inner element).
   Copied to W/gfx/assets/ex3d_scene.js; the page imports it through k3d_html() (scripts/gfx_ex3d.py).
   cfg (window.K3D_CFG) = { cam: [[t, {p, l, fov}, ease], ...], tPush, tLand, pins: [{id, w, h}] } */
import * as THREE from 'three';
import { shortStage, watchSafe } from './k3d/portrait.js';
import { makeMaterials } from './k3d/materials.js';
import * as P from './k3d/props.js';
import * as P2 from './k3d/people2.js';
import { canvasScreen } from './k3d/screen.js';
import { camTrack, qt } from './k3d/util.js';
import { watch } from './k3d/contact.js';
import { registerPeopleChecks } from './k3d/nav.js';
import { pinner } from './k3d/deskroom.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* a generic dark chat app streaming an answer (no brand). Redrawn only when the output-frame clock steps (qt), so the text
   never changes inside a blend window */
function chatScreen(S) {
  const prompt = 'Build me a booking page.';
  const answer = ['Done. Three files:', '', '  index.html  the form', '  styles.css  the look', '  book.js     the dates', '', 'Open index.html.'];
  const total = answer.join('').length;
  return canvasScreen(S, { w: 1280, h: 720, key: (t) => Math.min(total, Math.floor((qt(t) + 0.4) * 52)), draw: (g, t, w, h) => {
    g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#202227'; g.fillRect(0, 0, 230, h);
    for (let k = 0; k < 6; k++) { g.fillStyle = k === 1 ? '#2c2f36' : '#25272c'; g.beginPath(); g.roundRect(18, 70 + k * 54, 194, 38, 8); g.fill(); }
    g.fillStyle = '#34373e'; g.beginPath(); g.roundRect(w - 560, 40, 510, 76, 26); g.fill();
    g.fillStyle = '#eceef1'; g.font = '500 38px Figtree, sans-serif'; g.fillText(prompt, w - 532, 91);
    let left = Math.min(total, Math.floor((qt(t) + 0.4) * 52)), y = 196;
    g.font = '500 42px "Geist Mono", monospace';
    for (const s of answer) {
      const part = s.slice(0, Math.max(0, Math.min(s.length, left))); left -= s.length;
      if (part) { g.fillStyle = s.startsWith('  ') ? '#8fc2ff' : '#e6e7ea'; g.fillText(part, 290, y); }
      y += 64; if (left <= 0) break;
    }
    g.fillStyle = '#26282d'; g.beginPath(); g.roundRect(290, h - 100, w - 340, 70, 24); g.fill();
    g.fillStyle = '#7e818a'; g.font = '400 34px Figtree, sans-serif'; g.fillText('Message the agent', 320, h - 54);
  } });
}

export async function run(cfg) {
  // the stage: transparent over the page's graphite stage; the camera's look-at lands on the split's anchor (540, 470)
  const S = shortStage({ fov: 30, shadowBox: 1.3, target: [0, 0.7, 0.1], keyPos: [-2.4, 4.4, 3.0], key: 2.6, rim: 1.8, rimPos: [2.4, 2.2, -2.2],
    fill: 0.42, envIntensity: 0.75, ao: { radius: 0.06, thickness: 0.12 }, bloom: { strength: 0.5, radius: 0.5, threshold: 1.2 } });
  const M = makeMaterials();
  const world = new THREE.Group(); S.scene.add(world);
  world.userData.halo = { color: 0x2f95ff, a: 0.16 };                       // separates the dark desk from the dark stage
  const dk = P.desk(M, { w: 1.3, d: 0.7, top: M.walnut }); world.add(dk);   // origin on the floor, top at y 0.75, front edge z +0.35
  const topY = dk.userData.anchors.h;
  const mon = P.monitor(M, { cy: 0.43 }); mon.position.set(0, topY, -0.2); world.add(mon);
  const mat = P.deskMat(M, { w: 0.8, d: 0.34 }); mat.position.set(0, topY, 0.12); world.add(mat);
  const kb = P.keyboard(M); kb.position.set(-0.06, topY + 0.003, 0.12); world.add(kb);
  const ms = P.mouse(M); ms.position.set(0.28, topY + 0.003, 0.15); world.add(ms);
  const mug = P.mug(M, { color: 0xe9e4da, steam: true }); mug.position.set(-0.47, topY, 0.02); world.add(mug);
  mon.userData.setScreen(chatScreen(S).material);
  // the typist (house style Clay), ~0.48 m behind the keyboard centre facing it; the chair 0.04 m further back
  world.updateMatrixWorld(true);
  const kbw = kb.getWorldPosition(V(0, 0, 0));
  const ch = P.chair(M, { color: 0x17181c, accent: 0x2f95ff }); ch.position.set(kbw.x, 0.012, kbw.z + 0.52); ch.rotation.y = Math.PI; world.add(ch);
  const c = P2.character({ ...P2.CAST[1], seed: 3 }); world.add(c.root);
  const keys = kbw.clone().add(V(0, 0.035, 0));                              // the home row: fingertips on the caps, not in the case
  const look = mon.userData.head.localToWorld(V(0, 0, 0.01));
  // 1) the camera FIRST (pins project with this frame's camera)
  const cam = camTrack(cfg.cam);
  S.onFrame((t) => cam.apply(S.camera, t));
  // 2) the scene's own motion, a pure function of t (typing, steam, the screen; onLate = after the state setters)
  S.onLate((t) => { c.pose(t, { mode: 'type', pos: [kbw.x, 0, kbw.z + 0.48], rotY: Math.PI, seat: 0.48, keys, look, lookW: 0.6 }); P.animateAll(world, t); });
  // 3) 2D pins: the glass pill above the monitor (the page animates its INNER element)
  if (cfg.pins) S.onFrame(pinner(S, cfg.pins.map((p) => ({ ...p, at: mon.userData.head.localToWorld(V(-0.13, 0.2, 0.02)) }))));
  // 4) the physical checks (scripts/check3d.cjs must print 0 problems before render_full.sh renders the page)
  const deskTop = { box: dk.getObjectByName('deskTop') }, matS = { box: mat };
  watch('desk:mug', mug, [deskTop, matS], { static: true });
  watch('desk:keyboard', kb, [matS], { static: true, step: 2 });
  watch('desk:mouse', ms, [matS], { static: true });
  watch('desk:monitor', mon, [deskTop], { static: true, step: 2 });
  watch('typist:desk', c.root, [deskTop, matS, kb.getObjectByName('kbCase')]);  // hands + forearms vs the desk and the keyboard case (a box would flag the tilted case; the keycaps add cost)
  registerPeopleChecks('typist', { movers: () => [{ name: 'typist', x: c.root.position.x, z: c.root.position.z, r: 0.35, moving: false }],
    arms: () => c.armMetrics().map((m) => ({ name: 'typist', ...m })) });
  // the subject stays in the split's content area (y 40-900): the desk top, the monitor and the typist's head while wide,
  // the monitor once the push has landed (the desk legs and the typist's legs fade out below 900 on purpose)
  watchSafe(S, 'wide', [dk.getObjectByName('deskTop'), mon], { to: cfg.tPush });
  watchSafe(S, 'screen', [mon.userData.head], { from: cfg.tLand });
  await S.start();                                                           // resolves buildReady, hooks CFG_RENDER + hf-seek
}
