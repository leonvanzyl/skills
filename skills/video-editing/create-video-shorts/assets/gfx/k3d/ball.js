/* k3d/ball.js - a tennis ball: optic-yellow felt with real fuzz and the rubber seam. Radius 0.033 m, origin = its CENTRE
   (rest it at y = 0.0345: the fuzz stands 1.5 mm proud).
     import { tennisBall } from './k3d/ball.js';   const b = tennisBall(M, { r: 0.033, fuzz: true });
     b.roll(dx, dz)  -> sets the rotation for a ball that has rolled that far (m) from its start: no sliding. Pure, no state. */
import * as THREE from 'three';
import { rng } from './util.js';
import { canvasTex, valueNoise, fbm, normalFromHeight } from './materials.js';

let FELT = null;
function felt() {
  if (FELT) return FELT;
  const n = valueNoise(77), n2 = valueNoise(78);
  const map = canvasTex(512, 256, (g, w, h) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 0.86 + 0.24 * (fbm(n, x * 0.11, y * 0.11, 4) - 0.45); d[k++] = 214 * v; d[k++] = 232 * v; d[k++] = 44 * v; d[k++] = 255; } g.putImageData(im, 0, 0); });
  const nrm = normalFromHeight(512, 256, (x, y) => fbm(n2, x * 0.3, y * 0.3, 3), 2.4);
  return (FELT = new THREE.MeshPhysicalMaterial({ map, normalMap: nrm, roughness: 1, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xe9ff6a).multiplyScalar(0.55) }));
}
export const seamPoint = (a) => new THREE.Vector3(0.75 * Math.cos(a) + 0.25 * Math.cos(3 * a), 0.75 * Math.sin(a) - 0.25 * Math.sin(3 * a), 0.8660254 * Math.sin(2 * a));   // the classic seam, on the unit sphere
export function tennisBall(M, o = {}) {
  const r = o.r ?? 0.033, root = new THREE.Group(), g = new THREE.Group(); root.name = 'tennisBall'; root.add(g);
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), felt()); m.castShadow = m.receiveShadow = true; g.add(m);
  // the seam: a flat rubber ribbon lying in the felt
  const N = 220, pos = [], nor = [], idx = [], hw = r * 0.058, P = []; for (let i = 0; i <= N; i++) P.push(seamPoint((i / N) * Math.PI * 2));
  for (let i = 0; i <= N; i++) { const p = P[i], tan = P[(i + 1) % N].clone().sub(P[(i + N - 1) % N]).normalize(), side = new THREE.Vector3().crossVectors(p, tan).normalize();
    for (const [s, h, k] of [[-1, 0.995, -0.6], [-0.7, 1.012, -0.25], [0, 1.016, 0], [0.7, 1.012, 0.25], [1, 0.995, 0.6]]) { const v = p.clone().multiplyScalar(r).addScaledVector(side, s * hw).normalize().multiplyScalar(r * h); pos.push(v.x, v.y, v.z); const q = p.clone().addScaledVector(side, k).normalize(); nor.push(q.x, q.y, q.z); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 1, c = a + 5, d = b + 5; idx.push(a, b, c, b, d, c); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); sg.setIndex(idx);
  const seam = new THREE.Mesh(sg, new THREE.MeshPhysicalMaterial({ color: 0xeef0e2, roughness: 0.62, side: THREE.DoubleSide })); seam.receiveShadow = true; g.add(seam);
  if (o.fuzz !== false) {
    const R = rng(o.seed ?? 9), n = o.strands ?? 5200, sm = P.filter((_, i) => i % 3 === 0);
    const sgeo = new THREE.ConeGeometry(0.0085 * r, 1, 3, 1, true); sgeo.translate(0, 0.5, 0); const nn = sgeo.attributes.normal; for (let i = 0; i < nn.count; i++) { nn.setXYZ(i, nn.getX(i) * 0.4, 1, nn.getZ(i) * 0.4); }
    const im = new THREE.InstancedMesh(sgeo, new THREE.MeshPhysicalMaterial({ color: 0xd9ea3c, roughness: 1, sheen: 0.6, sheenColor: new THREE.Color(0xe9ff6a) }), n);
    const p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), mt = new THREE.Matrix4(); let k = 0, c = new THREE.Color();
    for (let i = 0; i < n * 2 && k < n; i++) { const y = 1 - 2 * R(), a = R() * Math.PI * 2, rr = Math.sqrt(1 - y * y); p.set(rr * Math.cos(a), y, rr * Math.sin(a));
      if (sm.some((v) => v.distanceToSquared(p) < 0.0075)) continue;
      d.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.9).add(p).normalize(); q.setFromUnitVectors(up, d); s.set(1, r * (0.03 + 0.035 * R()), 1);
      mt.compose(p.multiplyScalar(r * 0.995), q, s); im.setMatrixAt(k, mt); const v = 0.8 + 0.35 * R(); im.setColorAt(k, c.setRGB(v, v, v)); k++; }
    im.count = k; im.receiveShadow = true; im.castShadow = false; im.userData.noAO = true; im.computeBoundingSphere(); g.add(im);
  }
  const ax = new THREE.Vector3(); root.userData.r = r;
  root.roll = root.userData.roll = (dx, dz) => { const L = Math.hypot(dx, dz); if (L < 1e-9) { g.quaternion.identity(); return; } ax.set(dz / L, 0, -dx / L); g.quaternion.setFromAxisAngle(ax, L / r); };
  return root;
}
