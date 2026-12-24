/* framecheck.js - the FRAME-EDGE SLIVER check (QC v3, g12: "a flat bright mint rectangle ... sliced by the top-left frame corner for
   the last ~0.8 s"). A small BRIGHT object that sits partly inside the frame reads as a mistake (something peeking in), so:
     registerSliverCheck(S, 'edge:g12', { hold: 0.2 })
   registers 'edge:<name>' in the check3d registry. At every checked frame it projects each bright mesh's world box through the
   stage camera; the mesh is a SLIVER when its on-screen box is cut by the frame edge (2 % .. 97 % of it visible) and the visible
   part is small (< maxFrac of the frame, default 2 %). A sliver that lasts longer than hold seconds is a violation (an object
   crossing the edge during a move is fine; one that parks there is not):
     { what: 'edge-sliver', value_ms, limit_ms, at: [x, y, z], who: mesh name, vis_px, frac }
   Bright = emissive (max channel x intensity >= minEm, default 0.8) or an unlit (Basic) material with a light colour. Opt a mesh
   out with mesh.userData.edgeOk = true, or in (any material) with mesh.userData.bright = true. o.rect = the frame inside the
   canvas in NDC [x0, y0, x1, y1] (default S.frameRect, else the whole canvas; portrait.js opens a split's faded bottom); o.active(t) = false skips t (a canvas hidden then). check3d.cjs runs frames in time order; a jump back resets the runs. */
import * as THREE from 'three';
import { checks } from './contact.js';

const _v = new THREE.Vector3(), _b = new THREE.Box3();

function isBright(m, minEm) {
  if (m.userData.edgeOk) return false;
  if (m.userData.bright) return true;
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  return mats.some((mt) => {
    if (!mt || mt.visible === false) return false;
    if (mt.emissive && Math.max(mt.emissive.r, mt.emissive.g, mt.emissive.b) * (mt.emissiveIntensity ?? 1) >= minEm) return true;
    if ((mt.isMeshBasicMaterial || mt.isSpriteMaterial) && mt.color && Math.max(mt.color.r, mt.color.g, mt.color.b) >= minEm && !mt.transparent) return true;
    return false;
  });
}
function shown(m) { for (let o = m; o; o = o.parent) if (o.visible === false) return false; return true; }

export function registerSliverCheck(S, name = 'frame', o = {}) {
  const hold = o.hold ?? 0.2, maxFrac = o.maxFrac ?? 0.02, minEm = o.minEm ?? 0.8, R = o.rect || S.frameRect || [-1, -1, 1, 1];
  const fw = R[2] - R[0], fh = R[3] - R[1];
  let list = null, lastT = -1e9; const runs = new Map();
  checks().add('edge:' + name, (t) => {
    if (t < lastT) runs.clear(); lastT = t;
    if (o.active && !o.active(t)) { runs.clear(); return []; }
    if (!list) { list = []; S.scene.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && isBright(m, minEm)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); list.push(m); } }); }
    const cam = S.camera; cam.updateMatrixWorld(); const out = [];
    const px = (S.W || 1080) * (S.H || 1920) / 4;   // NDC area 4 -> CSS pixels of the canvas
    for (const m of list) {
      let sliver = false, info = null;
      if (shown(m)) {
        _b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, behind = 0;
        for (let k = 0; k < 8; k++) {
          _v.set(k & 1 ? _b.max.x : _b.min.x, k & 2 ? _b.max.y : _b.min.y, k & 4 ? _b.max.z : _b.min.z).applyMatrix4(cam.matrixWorldInverse);
          if (_v.z > -cam.near) { behind++; continue; }
          _v.applyMatrix4(cam.projectionMatrix);
          x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
        }
        if (!behind) {
          const full = (x1 - x0) * (y1 - y0);
          const vw = Math.min(x1, R[2]) - Math.max(x0, R[0]), vh = Math.min(y1, R[3]) - Math.max(y0, R[1]);
          const vis = vw > 0 && vh > 0 ? vw * vh : 0, frac = full > 0 ? vis / full : 0;
          if (vis * px >= 6 && frac > 0.02 && frac < 0.97 && vis / (fw * fh) < maxFrac) { sliver = true; info = { vis_px: Math.round(vis * px), frac: +frac.toFixed(2) }; }
        }
      }
      if (!sliver) { runs.delete(m); continue; }
      if (!runs.has(m)) runs.set(m, t);
      const dur = t - runs.get(m);
      if (dur > hold + 1e-6) {
        m.getWorldPosition(_v);
        out.push({ what: 'edge-sliver', value_ms: Math.round(dur * 1000), limit_ms: Math.round(hold * 1000), at: _v.toArray().map((v) => +v.toFixed(3)),
          who: m.name || (m.parent && m.parent.name) || m.material.type, ...info });
      }
    }
    return out;
  });
}
