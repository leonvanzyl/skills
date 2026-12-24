/* k3d/fitpose.js - camera poses that FIT: put a set of world points into a rectangle of the 1080x1920 frame (K3D kit, portrait).
     import { fitPose, boxPoints, RECT } from './k3d/fitpose.js';
     const pose = fitPose(S, boxPoints(monitor), { az: 18, el: 10, fov: 26, rect: RECT.split });       // { p, l, fov } for camTrack keys
   fitPose(S, points, o)   points = [[x, y, z] | V3, ...]; o { az (deg round +Y from the front, + = from his right / +X), el (deg up), fov, rect [x0, y0, x1, y1]
     layout px, fill 1 (how much of the rect), roll }. The points' projected box is centred in the rect and touches it on its tighter side.
   boxPoints(obj | [objs], pad = 0)   the 8 corners of the world box of what is visible
   RECT.split / RECT.fv / RECT.cover (split run 0: below the cover title) / RECT.coverFv */
import * as THREE from 'three';

export const RECT = { split: [40, 60, 1040, 890], fv: [40, 140, 1040, 1215], cover: [50, 640, 1030, 895], coverFv: [50, 640, 1030, 1215] };

export function boxPoints(objs, pad = 0) {
  const b = new THREE.Box3(); for (const o of [].concat(objs)) { o.updateWorldMatrix(true, true); b.expandByObject(o); } b.expandByScalar(pad);
  const out = []; for (let i = 0; i < 8; i++) out.push(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)); return out;
}
export function fitPose(S, points, o = {}) {
  const H = S.H || 1920, W = S.W || 1080, an = S.anchor || [W / 2, H / 2], fov = o.fov ?? 26, f = H / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const az = THREE.MathUtils.degToRad(o.az ?? 0), el = THREE.MathUtils.degToRad(o.el ?? 10), R = o.rect || RECT[S.mode] || RECT.fv, fill = o.fill ?? 1;
  const pts = points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), n = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));        // from the subject to the camera
  const r = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), u = new THREE.Vector3().crossVectors(n, r), l = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
  let d = 3; const q = new THREE.Vector3(), rw = (R[2] - R[0]) * fill, rh = (R[3] - R[1]) * fill, cx = (R[0] + R[2]) / 2, cy = (R[1] + R[3]) / 2;
  for (let i = 0; i < 60; i++) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of pts) { q.copy(p).sub(l); const z = Math.max(0.02, d - q.dot(n)), x = an[0] + q.dot(r) / z * f, y = an[1] - q.dot(u) / z * f; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = Math.max((x1 - x0) / rw, (y1 - y0) / rh); d *= 1 + (k - 1) * 0.8;
    l.addScaledVector(r, ((x0 + x1) / 2 - cx) / f * d * 0.9).addScaledVector(u, -((y0 + y1) / 2 - cy) / f * d * 0.9);
  }
  const p = l.clone().addScaledVector(n, d);
  return { p: p.toArray().map((v) => +v.toFixed(4)), l: l.toArray().map((v) => +v.toFixed(4)), fov, ...(o.roll ? { roll: o.roll } : {}) };
}
