/* props_demo.js - every ready-made set and prop of the kit on three pages (gfx_props_demo.py builds them). Copy the lines you need. */
import * as THREE from 'three';
import { shortStage } from './k3d/portrait.js';
import { makeMaterials } from './k3d/materials.js';
import { camTrack, kf, clamp, smooth } from './k3d/util.js';
import { studioDesk, STUDIO } from './k3d/studiodesk.js';
import { livingRoom, LIVING, tennisBall } from './k3d/livingroom.js';
import { instantCamera, instantPrint, landPrints } from './k3d/instantcam.js';
import { pictureFrame, clothCover, wallHook } from './k3d/pictureframe.js';
import * as FX from './k3d/fxprops.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* a test picture, so the demo needs no files */
const pict = (label, hue) => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = `hsl(${hue} 60% 45%)`; g.fillRect(0, 0, 512, 512); g.fillStyle = '#fff'; g.font = '700 200px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 256, 256); return c.toDataURL(); };

async function desk(cfg) {                                  // the studio, the instant camera, prints landing in a pile
  const S = shortStage({ ...STUDIO }), M = makeMaterials(), W = studioDesk(S, M, { keyboard: false }), P = W.poses();
  const cam = camTrack([[0, P.wide], [2.5, P.desk, 'k.inOut']]); S.onFrame((t) => cam.apply(S.camera, t));
  const ic = instantCamera(M, { url: pict('A', 200), tripod: true }); S.scene.add(ic); S.ready(ic.ready); ic.position.set(...W.spots.camera.pos); ic.rotation.y = W.spots.camera.rotY;
  const prints = [0, 1, 2, 3].map((i) => { const p = instantPrint(M, pict(i + 1, 20 + 60 * i)); S.scene.add(p); S.ready(p.ready); return p; });
  S.onLate((t) => { ic.shoot((t - 0.4) / 1.8); prints.forEach((p, i) => p.setDevelop((t - 1.2 - i * 0.25) / 1.5));
    landPrints(t, prints.map((print, i) => ({ print, t0: 1.0 + i * 0.25, to: { pos: [0.02 + i * 0.03, W.topY, 0.22 - i * 0.01], rotY: 0.2 - i * 0.22 } })), [W.supports.desk]); });
  await S.start();
}
async function living(cfg) {                                // the living room, a frame under a cloth on a hook, the ball
  const S = shortStage({ ...LIVING }), M = makeMaterials(), R = livingRoom(S, M, {}), P = R.poses(), cam = camTrack([[0, P.wide], [2.5, P.wall, 'k.inOut']]); S.onFrame((t) => cam.apply(S.camera, t));
  const pf = pictureFrame(M, { w: 0.40, h: 0.50, url: pict('?', 25), cord: 0.07 }); pf.position.set(...R.spots.wall.pos); S.scene.add(pf); S.ready(pf.ready);
  const hk = wallHook(M); hk.position.copy(pf.hookPoint()); S.scene.add(hk); const cv = clothCover(M, pf, { color: 0x2a3f5f });
  const b = tennisBall ? tennisBall(M) : null; if (b) { S.scene.add(b); b.position.set(...R.spots.ball.pos); }
  S.onLate((t) => { cv.pull((t - 1.6) / 0.9, t); pf.swing(0.012 * Math.exp(-2.5 * Math.max(0, t - 2.4)) * Math.sin(8 * t)); });
  await S.start();
}
async function fx(cfg) {                                    // the light effects and the "idea" props
  const S = shortStage({ ...STUDIO }), M = makeMaterials(), W = studioDesk(S, M, { keyboard: false, mood: 1 }), y = W.topY, P = W.poses();
  FX.drive(S, [[0, P.desk], [4, P.wide, 'k.inOut']]);
  const wt = FX.ironWeight(M), pl = FX.ironPlate(M, wt.getObjectByName('body').material); wt.scale.setScalar(0.62); wt.position.set(-0.50, y, 0.12); wt.rotation.y = 0.35; S.scene.add(wt); wt.add(pl);
  const du = FX.dust(S, y, [{ t: 1.15, x: -0.50, z: 0.12, n: 40, r: 0.14, k: 0.5, seed: 3 }]);
  const tile = FX.logoTile(S, M, pict('C', 210), { size: 0.12, pad: 0.12 }); S.scene.add(tile);
  const th = FX.thinker(M); th.position.set(0.52, y + 0.20, 0.10); S.scene.add(th); const ar = FX.arrowCursor(0.09); ar.position.set(0.30, y + 0.22, 0.22); S.scene.add(ar);
  const cab = FX.glowCable([V(-0.10, y + 0.005, 0.30), V(0.10, y + 0.005, 0.33), V(0.32, y + 0.005, 0.28), V(0.55, y + 0.005, 0.32)]); S.scene.add(cab); const lp = FX.lightLoop(0.18, 0.14, 0.02, 0.0022); lp.position.set(0.06, y + 0.003, 0.18); S.scene.add(lp);
  const path = (t) => V(0.55 * Math.cos(1.6 * t), y + 0.62 + 0.05 * Math.sin(3 * t), 0.16 + 0.12 * Math.sin(1.6 * t)), dart = FX.paperDart(M, 0.13), tr = FX.trail(S, path, { len: 0.45, w: 0.03 }); S.scene.add(dart);
  const rp = FX.ripple(W.mon.userData.head, 0, 0.05), vb = FX.voiceBars(S, 24);
  const atlas = document.createElement('canvas'); atlas.width = 1024; atlas.height = 512; const g = atlas.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${i * 45} 55% 40%)`; g.fillRect((i % 4) * 256, (i >> 2) * 256, 256, 256); g.fillStyle = '#fff'; g.font = '700 120px sans-serif'; g.fillText(i + 1, (i % 4) * 256 + 90, (i >> 2) * 256 + 170); }
  const tex = new THREE.CanvasTexture(atlas); tex.colorSpace = THREE.SRGBColorSpace;
  const rb = FX.ribbon(S, tex, { cols: 4, rows: 2, n: 8 }, [V(0.10, y + 0.30, -0.10), V(0.62, y + 0.34, 0.02), V(0.60, y + 0.36, 0.30), V(0.05, y + 0.36, 0.34)], 0.10, () => 0.10, { pitch: 0.15, step: 1 }); S.scene.add(rb);
  S.onLate((t) => { const d = clamp((t - 0.8) / 0.35, 0, 1); pl.position.y = 0.205 + 0.5 * (1 - d * d); du.set(t); tile.set(0.06, y + 0.004, 0.18, 1 - 0.18 * Math.exp(-3 * t) * Math.abs(Math.sin(9 * t)), 0);
    th.parts.arcG.rotation.z = -2.4 * t; ar.press(smooth(1.4, 1.5, t) * (1 - smooth(1.55, 1.7, t))); cab.set(clamp(t / 2, 0, 1), (t * 0.5) % 1); lp.set(smooth(0.6, 0.9, t)); rp.set(t, 1.5, 0.8);
    const a = path(t), b = path(t + 0.01); dart.position.copy(a); dart.lookAt(b); tr.set(t, 1); rb.set(0.9 * t, t);
    for (let i = 0; i < 24; i++) vb.put(i, V(-0.62 + i * 0.022, y + 0.42, 0.10), 0.02 + 0.07 * Math.abs(Math.sin(i * 0.7 + 6 * t)), 0.5); vb.done(); });
  await S.start();
}
export async function run(cfg) { await ({ desk, living, fx })[cfg.kind](cfg); }
