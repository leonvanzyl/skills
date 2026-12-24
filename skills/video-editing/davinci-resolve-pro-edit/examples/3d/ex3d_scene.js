/* Example 3D beat scene (K3D kit): the desk room with the glass gaming PC.
   Frame 0 = the monitor's screen flat-on (playing frames); on the cue word the camera pulls back to the desk; on the
   second cue it pushes into the side glass for a GPU hero shot while the GPU lights azure, and a 2D card is pinned to
   the card. Copied to W/gfx/assets/ex3d_scene.js; the page imports it via k3d_html() in gfx_ex3d.py.
   cfg (window.K3D_CFG) = { screen: {base,count,fps,w,h}, cam: [[t, pose|{...}, ease], ...], T: {gpu}, pins: [...] } */
import { createStage } from './k3d/stage.js';
import { makeMaterials } from './k3d/materials.js';
import { buildRoom, roomPoses, resolveCam, pinner, watchRoom } from './k3d/deskroom.js';
import * as THREE from 'three';
import { camTrack, ease } from './k3d/util.js';
import { watchFrame, CAM_WINDOW } from './k3d/contact.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v));

export async function run(cfg) {
  // the stage: transparent over the page's graphite stage; the shadow catcher under the room's floor slab (y = -0.1)
  const S = createStage({ fov: 30, floorY: -0.1, shadowBox: 2.8, target: [0, 0.6, -0.4], keyPos: [-3.5, 6.5, 4.5], key: 2.4, rim: 1.0, fill: 0.4,
    envIntensity: 0.62, bloom: { strength: 0.5, radius: 0.55, threshold: 1.4 } });
  const M = makeMaterials();
  const W = await buildRoom(S, M, { screen: cfg.screen });
  // 1) the camera FIRST (pins and anything that projects must run after it in the same frame)
  const qs = new URLSearchParams(location.search);              // dev: ?pose=desk | ?cam=px,py,pz,lx,ly,lz,fov
  let keys = resolveCam(cfg.cam, W, roomPoses(W));
  if (qs.get('pose')) keys = resolveCam([[0, qs.get('pose')]], W, roomPoses(W));
  if (qs.get('cam')) { const v = qs.get('cam').split(',').map(Number); keys = [[0, { p: v.slice(0, 3), l: v.slice(3, 6), fov: v[6] || 30 }]]; }
  const cam = camTrack(keys);
  S.onFrame((t) => cam.apply(S.camera, t));
  // 2) the beat's own animation, a pure function of t
  S.onFrame((t) => W.pc.userData.setGpuGlow(ease('sine.inOut')(cl((t - cfg.T.gpu) / 0.6, 0, 1))));
  // 3) 2D pins (HTML cards that follow 3D points); the page animates their INNER element
  if (cfg.pins) {
    // 'gpu' = a point just below the card, towards the glass: the 2D card sits under the GPU in the hero shot (pins must stay
    // inside the frame AT the shot they label - check with still3d.cjs --eval on the pin's transform)
    const pins = cfg.pins.map((p) => ({ ...p, at: p.at === 'gpu' ? W.anchors.gpu.clone().add(new THREE.Vector3(0.06, -0.1, 0.06)) : p.at }));
    S.onFrame(pinner(S, pins));
  }
  // 4) contact checks: everything resting in the room (scripts/check3d.cjs must print 0 problems before a full render)
  watchRoom(W);
  watchFrame(S, 'set:d3d01', { ignore: [CAM_WINDOW] });     // every shot here is INSIDE the room: no stage may show through
  S.start();                                                    // resolves buildReady, hooks CFG_RENDER + hf-seek
}
