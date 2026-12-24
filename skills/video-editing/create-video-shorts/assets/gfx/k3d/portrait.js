/* portrait.js - the K3D kit on a 9:16 short (create-video-shorts: 1080x1920, 60 fps). references/3d-kit.md has the rules.
     import { shortStage, watchSafe, mapToQuad } from './k3d/portrait.js';
     const S = shortStage({ fov: 26, floorY: -0.1, ... });     // any createStage option; mode comes from K3D_CFG.mode
   - The canvas is full-frame and transparent, under the vignette and the 2D world (#viewport, z 2): the graphite stage, beams
     and wave show around the 3D, the page's cards sit above it. A split's canvas fades out with the 2D world (y 900 -> 1060).
   - The camera's look-at point lands on the engine's anchor (split [540, 470], fv [540, 720]): aim the camera at the
     subject's centre and it sits in the middle of the content area; fov / distance set its size.
   - SAFE[mode] is where the subject must stay (layout px); watchSafe() checks it at every output frame (check3d.cjs), with
     the cover rule on run 0. The frame-edge sliver check (framecheck.js) is registered for every page. */
import * as THREE from 'three';
import { createStage } from './stage.js';
import { checks } from './contact.js';
import { registerSliverCheck } from './framecheck.js';

export const FRAME = [1080, 1920];
export const ANCHOR = { split: [540, 470], fv: [540, 720] };
// the subject's area per layout (editing-spec section 4-6): a split's content is y 40-900 (its bottom edge at 880-900; captions
// 941-1114, the camera card from 1200 with the head popping out above it); a full visual's is above y 1230 (captions 1290-1560)
export const SAFE = { split: [24, 40, 1056, 900], fv: [24, 120, 1056, 1230] };
export const COVER_Y = 620;       // frame 0 of run 0 (the hook) is the cover: the title card fills y 262-603, keep the 3D below 620
export const KEEP = { split: [0, 900, 1080, 1920] };   // what a split fades out / covers (watchFrame ignore)
const MASK = 'linear-gradient(to bottom,#000 0,#000 900px,transparent 1060px)';

export function shortStage(o = {}) {
  const cfg = window.K3D_CFG || {};
  const mode = o.mode || cfg.mode || 'split';
  const wrap = document.createElement('div'); wrap.id = 'k3dwrap';
  Object.assign(wrap.style, { position: 'absolute', left: '0px', top: '0px', width: FRAME[0] + 'px', height: FRAME[1] + 'px', overflow: 'hidden', pointerEvents: 'none' });
  if (mode === 'split') { wrap.style.webkitMaskImage = MASK; wrap.style.maskImage = MASK; }
  const canvas = document.createElement('canvas'); canvas.id = 'k3d';
  Object.assign(canvas.style, { position: 'absolute', left: '0px', top: '0px', width: FRAME[0] + 'px', height: FRAME[1] + 'px' });
  wrap.appendChild(canvas);
  const root = document.getElementById('root') || document.body, before = document.getElementById('vignette');
  if (before && before.parentNode === root) root.insertBefore(wrap, before); else root.appendChild(wrap);
  const S = createStage(Object.assign({ fov: 26, anchor: ANCHOR[mode] || ANCHOR.fv }, o, { canvas, w: FRAME[0], h: FRAME[1] }));
  S.mode = mode;
  S.frameRect = mode === 'split' ? [-1, -9, 1, 1] : [-1, -1, 1, 1];     // a split's bottom is the soft fade: nothing is "cut" there
  registerSliverCheck(S, 'frame', o.sliver || {});
  return S;
}

const _v = new THREE.Vector3(), _b = new THREE.Box3();
/* the projected box of one or more objects (each visible mesh's own bounding box, 8 corners): [x0, y0, x1, y1] layout px */
export function screenBox(S, objs) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const shown = (m) => { for (let p = m; p; p = p.parent) if (p.visible === false) return false; return true; };
  for (const obj of [].concat(objs)) obj.traverse((m) => {
    if (!m.isMesh || !shown(m)) return;
    if (m.isInstancedMesh) { if (!m.boundingBox) m.computeBoundingBox(); _b.copy(m.boundingBox); }
    else { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); _b.copy(m.geometry.boundingBox); }
    for (let k = 0; k < 8; k++) {
      _v.set(k & 1 ? _b.max.x : _b.min.x, k & 2 ? _b.max.y : _b.min.y, k & 4 ? _b.max.z : _b.min.z).applyMatrix4(m.matrixWorld);
      const [x, y] = S.project(_v); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  });
  return x1 < x0 ? null : [x0, y0, x1, y1];
}

/* the subject stays in its layout's area at every output frame (check3d.cjs): watchSafe(S, 'desk', [deskTop, monitor], o)
   o: { from, to | when(t), box: [x0, y0, x1, y1] (default SAFE[mode]), tol (px, default 8), cover: true on run 0 (frame 0 keeps
   it below COVER_Y) }. Pass the parts that must read (a desk top, not its legs fading into a split's bottom).
   -> { what: 'off-safe', value_px, limit_px, side, at: [x, y] } */
export function watchSafe(S, name, objs, o = {}) {
  const box = o.box || SAFE[S.mode] || SAFE.fv, tol = o.tol ?? 8;
  checks().add('safe:' + name, (t) => {
    if ((o.from != null && t < o.from) || (o.to != null && t > o.to) || (o.when && !o.when(t))) return [];
    const b = screenBox(S, objs); if (!b) return [];
    const top = o.cover && t < 0.5 / 60 ? Math.max(box[1], COVER_Y) : box[1];
    const over = [['left', box[0] - b[0]], ['top', top - b[1]], ['right', b[2] - box[2]], ['bottom', b[3] - box[3]]].sort((p, q) => q[1] - p[1])[0];
    return over[1] > tol ? [{ what: 'off-safe', value_px: Math.round(over[1]), limit_px: tol, side: over[0], at: [Math.round((b[0] + b[2]) / 2), Math.round((b[1] + b[3]) / 2)] }] : [];
  });
}

/* flat 2D content exactly on a 3D quad (a screen, a sign): a CSS matrix3d mapping an element of w x h layout px onto 4
   projected points TL, TR, BR, BL (S.project of the corners, AFTER the camera ran this frame). DOM text stays crisp. */
export function mapToQuad(el, w, h, pts) {
  if (!el) return;
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = pts;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g = 0, h2 = 0;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) { a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; }
  else {
    const den = dx1 * dy2 - dx2 * dy1; g = (dx3 * dy2 - dx2 * dy3) / den; h2 = (dx1 * dy3 - dx3 * dy1) / den;
    a = x1 - x0 + g * x1; b = x3 - x0 + h2 * x3; c = x0; d = y1 - y0 + g * y1; e = y3 - y0 + h2 * y3; f = y0;
  }
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, h2 / h, 0, 0, 1, 0, c, f, 0, 1];
  const s = 'matrix3d(' + m.map((x) => x.toFixed(6)).join(',') + ')';
  el.style.transformOrigin = '0 0';
  if (el.__q !== s) { el.style.transform = s; el.__q = s; }
}
