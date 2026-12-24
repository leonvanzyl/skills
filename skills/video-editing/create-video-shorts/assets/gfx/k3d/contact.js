/* K3D contact - things that LAND or REST on surfaces never go through them (Leon, Ollama + Qwen 4 review: "these are also
   clipping through the table ... there needs to be something folded into the skill to avoid elements clipping through
   tables"). Everything works on world-space vertices measured straight DOWN against the supports' top surfaces:
     restOn(obj, supports, o)   lift obj (position.y only, never down) so none of its vertices is inside a support; call it
                                EVERY frame after the object's pose for t is set; stacked objects list the ones below them
     landOn(obj, o)             a landing that cannot undershoot: k.out fall from o.from to o.to, the tilt settles flat with no
                                overshoot, a damped wobble only on yaw (sideways), then restOn
     watch(name, obj, supports, o)   registers obj with the page's check registry (window.__check3d); scripts/check3d.cjs
                                runs it at every output frame - it must report 0 problems before a full render
   A support is a Mesh / Group (raycast onto its meshes: curled paper, stacked sheets, curved tops) or { box: obj } (its world
   AABB top as a flat surface - fast and exact for desk tops, mats, shelves, sideboards). A vertex is "inside" when the top
   above it is higher by more than the limit and by less than the support's thickness (deeper = it is UNDER the support). */
import * as THREE from 'three';
import { ease } from './util.js';

const _ray = new THREE.Raycaster(), _down = new THREE.Vector3(0, -1, 0), _o = new THREE.Vector3();

function meshesOf(o) { const out = []; o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.visible !== false) out.push(m); }); return out; }
/* supports -> descriptors with their world boxes computed ONCE per call */
function prep(supports) {
  return supports.filter(Boolean).map((s) => {
    const obj = s.box || s.mesh || s;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    return s.box ? { kind: 'box', box } : { kind: 'mesh', box, meshes: meshesOf(obj) };
  });
}
function topAt(s, x, z) {
  const b = s.box;
  if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) return null;
  if (s.kind === 'box') return b.max.y;
  _ray.set(_o.set(x, b.max.y + 1, z), _down); _ray.far = b.max.y - b.min.y + 2;
  const hit = _ray.intersectObjects(s.meshes, false)[0];
  return hit ? hit.point.y : null;
}
/* world vertices of obj (every `step`-th vertex of every visible, non-instanced mesh) */
export function worldVerts(obj, step = 1) {
  obj.updateMatrixWorld(true);
  const out = [];
  obj.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.visible === false || !m.geometry.attributes.position) return;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  });
  return out;
}
/* deepest point of obj relative to the support tops below it: max over vertices of (top - y); positive = inside,
   negative = clearance; vertices more than the support's thickness (or maxDepth) below a top are under it, not inside */
function deepest(obj, sups, o = {}) {
  const maxDepth = o.maxDepth ?? 0.08, near = o.near ?? 0.02;
  obj.updateMatrixWorld(true);
  const ob = new THREE.Box3().setFromObject(obj);
  const cand = sups.filter((s) => ob.max.x >= s.box.min.x && ob.min.x <= s.box.max.x && ob.max.z >= s.box.min.z && ob.min.z <= s.box.max.z
    && ob.min.y <= s.box.max.y + near && ob.max.y >= s.box.max.y - maxDepth);
  if (!cand.length) return { d: -Infinity, at: null };
  let worst = -Infinity, at = null;
  for (const v of worldVerts(obj, o.step ?? 1)) for (const s of cand) {
    const top = topAt(s, v.x, v.z); if (top == null) continue;
    const d = top - v.y;
    if (d < Math.min(maxDepth, s.box.max.y - s.box.min.y + 1e-4) && d > worst) { worst = d; at = v; }
  }
  return { d: worst, at };
}
/* how far obj is inside its supports: { depth (metres, >= 0), at: [x, y, z] | null } */
export function penetration(obj, supports, o = {}) {
  const { d, at } = deepest(obj, prep(supports), o);
  return d > 0 ? { depth: d, at: at.toArray().map((q) => +q.toFixed(4)) } : { depth: 0, at: null };
}
/* lift obj (position.y only, never down) so its lowest point over any support sits eps above it; returns the lift (m) */
export function restOn(obj, supports, o = {}) {
  const eps = o.eps ?? 0.0006;
  const { d } = deepest(obj, prep(supports), o);
  if (d > -eps) { obj.position.y += d + eps; obj.updateMatrixWorld(true); return d + eps; }
  return 0;
}
/* a landing that cannot undershoot. o = { t, t0, dur, from: {pos:[x,y,z], rot:[x,y,z]}, to: {pos, rot}, supports, wobble,
   eps, ease }: position and tilt ease with k.out (no overshoot below the target); yaw adds a damped sideways wobble;
   hidden before t0; restOn runs last so the sheet / object ends ON the surface, never in it */
export function landOn(obj, o) {
  const p = Math.max(0, Math.min(1, (o.t - o.t0) / (o.dur ?? 0.5)));
  const e = ease(o.ease || 'k.out')(p), f = o.from, to = o.to;
  obj.visible = o.t >= o.t0;
  obj.position.set(...to.pos.map((v, i) => f.pos[i] + (v - f.pos[i]) * e));
  const u = Math.max(0, o.t - o.t0), yaw = (o.wobble ?? 0.12) * Math.exp(-u * 6) * Math.sin(u * 16) * (1 - e * 0.5);
  obj.rotation.set(f.rot[0] + (to.rot[0] - f.rot[0]) * e, f.rot[1] + (to.rot[1] - f.rot[1]) * e + yaw, f.rot[2] + (to.rot[2] - f.rot[2]) * e);
  obj.updateMatrixWorld(true);
  return o.supports && o.supports.length ? restOn(obj, o.supports, { eps: o.eps }) : 0;
}

/* ---------- the page's check registry: one API for every physical check (contact here; people in nav.js) ----------
   window.__check3d = { list, add(name, fn), run(t) }; fn(t) runs after the scene is posed at t (S.pose) and returns
   VIOLATIONS ONLY: [{ what, value_mm, limit_mm, at }] (+ optional fields). run(t) tags each with { check: name, t }.
   scripts/check3d.cjs runs it at every output frame, prints one JSON line per violation + a summary, exit 1 on any. */
export function checks() {
  if (!window.__check3d) {
    const list = [];
    window.__check3d = { list, add(name, fn) { list.push({ name, fn }); },
      run(t) { return list.flatMap((c) => (c.fn(t) || []).map((v) => ({ check: c.name, t: +(+t).toFixed(3), ...v }))); } };
  }
  return window.__check3d;
}
/* register obj (resting / landing) against its supports (an array, or a function returning one for t): a violation when it
   is more than limit (default 1 mm) inside. o.static = check once (props that never move), o.step = vertex subsampling */
export function watch(name, obj, supports, o = {}) {
  const limit = o.limit ?? 0.001; let done = false;
  checks().add(name, (t) => {
    if (obj.visible === false || (o.static && done)) return [];
    done = true;
    const { depth, at } = penetration(obj, typeof supports === 'function' ? supports(t) : supports, o);
    return depth > limit ? [{ what: 'penetration', value_mm: +(depth * 1000).toFixed(2), limit_mm: +(limit * 1000).toFixed(2), at }] : [];
  });
}

/* ---------- the set fills the frame (QC, Ollama + Qwen 4 v3: a push-in showed the cut-away wall's end, the slab edge and the
   stage's dot grid at the frame edge for 1.3 s - "breaks the inside-a-room illusion"). watchFrame renders a small coverage
   mask with the shot's camera (every visible mesh opaque, the shadow catcher off) and reports the share of the frame where
   nothing of the set is drawn, i.e. where the 2D stage would show through. Register it for the stretches that must read as
   INSIDE the place (a diorama's wide shot may show its cut edges on purpose):
     watchFrame(S, 'set:g10', { from: 2.4, to: 7.6, ignore: [CAM_WINDOW] })
   o: { from, to (s) | when(t) -> bool, ignore: [[x0, y0, x1, y1], ...] layout px (2D cards; portrait.js KEEP.split = the part a
   split fades out), limit (share, default 0), w, h (mask size: 108 x 192 on a portrait canvas) }.
   Violation: { what: 'set-edge', value_pct, limit_pct, at: [x, y] layout px }.
   userData.noCover = true on a mesh leaves it out of the mask (a glow sprite, a 2D-like overlay plane). */
export const CAM_WINDOW = [0, 0, 0, 0];               // a short has no webcam window over its graphics (kept for the long-form API)
export function watchFrame(S, name, o = {}) {
  const LW = S.W || 1080, LH = S.H || 1920;
  const w = o.w ?? (LW >= LH ? 192 : 108), h = o.h ?? (LW >= LH ? 108 : 192), buf = new Uint8Array(w * h * 4);
  let rt = null; const white = new THREE.MeshBasicMaterial({ color: 0xffffff }), cc = new THREE.Color();
  checks().add(name, (t) => {
    if ((o.from != null && t < o.from) || (o.to != null && t > o.to) || (o.when && !o.when(t))) return [];
    const R = S.renderer, sc = S.scene;
    rt = rt || new THREE.WebGLRenderTarget(w, h);
    const prevT = R.getRenderTarget(), prevBg = sc.background, prevOv = sc.overrideMaterial, ca = R.getClearAlpha(); R.getClearColor(cc);
    const off = []; sc.traverse((m) => { if (m.visible && (m.isMesh || m.isPoints || m.isLine) && (m.material?.isShadowMaterial || m.userData.noCover || !m.isMesh)) { off.push(m); m.visible = false; } });
    sc.background = null; sc.overrideMaterial = white;
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(sc, S.camera);
    R.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    R.setRenderTarget(prevT); R.setClearColor(cc, ca); sc.background = prevBg; sc.overrideMaterial = prevOv; off.forEach((m) => (m.visible = true));
    let n = 0, at = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (buf[(y * w + x) * 4 + 3] > 0) continue;
      const px = (x + 0.5) / w * LW, py = (1 - (y + 0.5) / h) * LH;        // GL rows run bottom-up
      if ((o.ignore || []).some(([a, b, c, d]) => px >= a && px <= c && py >= b && py <= d)) continue;
      n++; if (!at) at = [Math.round(px), Math.round(py)];
    }
    const share = n / (w * h), lim = o.limit ?? 0;
    return share > lim ? [{ what: 'set-edge', value_pct: +(share * 100).toFixed(2), limit_pct: +(lim * 100).toFixed(2), at }] : [];
  });
}
