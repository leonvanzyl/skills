/* K3D screens - real recording frames (pre-extracted JPG sequences, frame-mapped to t) or a canvas drawn per t, shown
   EXACTLY (the material pre-applies the inverse of the stage's tone curve, so the grade gives back the footage's own
   pixels). Content never blooms (white is capped just under the bloom threshold); a separate additive glare sheet adds
   the glass reflections of the studio environment on top.
     import { footageScreen, canvasScreen, screenMaterial, glareMaterial } from './assets/k3d/screen.js';
     const scr = footageScreen(S, { base: 'assets/scr/<beat>/', count: 236, fps: 25, w: 1240, h: 698 });
     monitor.setScreen(scr.material);   // S = the stage: registers the per-frame update + the async prepare for hf-seek
     scr.gain = 1 (brightness), scr.offset (seconds added to t)
   Frames are named f_00000.jpg ... (base + 'f_' + 5 digits + ext); frame i is shown at t = i / fps. */
import * as THREE from 'three';
import { GLSL_CURVE } from './stage.js';
import { qt, OUT_FPS } from './util.js';

export function screenMaterial(tex, o = {}) {
  const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  m.userData.gain = { value: o.gain ?? 1 };
  m.userData.cap = { value: o.cap ?? 1.0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.scrGain = m.userData.gain; sh.uniforms.scrCap = m.userData.cap;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float scrGain; uniform float scrCap;\n' + GLSL_CURVE)
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = k3dInv(min(diffuseColor.rgb * scrCap, vec3(0.85))) * scrGain;');
  };
  m.customProgramCacheKey = () => 'k3dscreen';
  return m;
}
/* glass glare on a screen / a display: additive environment reflections only */
export function glareMaterial(o = {}) {
  return new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: o.roughness ?? 0.06, metalness: 0, clearcoat: 0, envMapIntensity: o.env ?? 0.9,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, premultipliedAlpha: false });
}

export function footageScreen(S, o) {
  const fps = o.fps || 25, count = o.count, ext = o.ext || '.jpg';
  const tex = new THREE.Texture(); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 8;
  const mat = screenMaterial(tex, o);
  const cache = new Map(), order = [], MAX = o.cache || 10;
  let shown = -1;
  const url = (i) => o.base + 'f_' + String(i).padStart(5, '0') + ext;
  // quantise t to the OUTPUT frame it belongs to before picking the footage frame (util.qt: the full render blends the
  // captures at n/60 +- 4.2 ms into frame n), so a footage change never lands inside a blend - two different screen frames
  // blended read as doubled, ghosted text
  const OUT = o.outFps || OUT_FPS;
  const idx = (t) => { const tq = qt(t + (scr.offset || 0), OUT); return Math.max(0, Math.min(count - 1, Math.floor(tq * fps + 1e-6))); };
  function load(i) {
    if (cache.has(i)) return cache.get(i).p;
    const img = new Image(); img.decoding = 'sync'; img.src = url(i);
    const rec = { img, ok: false, p: null };
    rec.p = img.decode().then(() => { rec.ok = true; }, () => { rec.ok = true; console.warn('k3d screen frame failed', url(i)); });
    cache.set(i, rec); order.push(i);
    while (order.length > MAX) { const k = order.shift(); if (k !== shown) cache.delete(k); else order.push(k); }
    return rec.p;
  }
  const scr = {
    material: mat, texture: tex, offset: 0,
    get gain() { return mat.userData.gain.value; }, set gain(v) { mat.userData.gain.value = v; },
    prepare(t) { const i = idx(t); const r = cache.get(i); if (r && r.ok) return null; const p = load(i); load(Math.min(count - 1, i + 1)); return p; },
    update(t) {
      const i = idx(t); const r = cache.get(i);
      if (!r) { load(i); return; }
      if (!r.ok || i === shown) return;
      tex.image = r.img; tex.needsUpdate = true; shown = i;
      if (o.onFrame) o.onFrame(i);
    },
  };
  if (S) { S.onPrepare((t) => scr.prepare(t)); S.onFrame((t) => scr.update(t)); }
  return scr;
}

/* a screen drawn with canvas 2D per frame: draw(ctx, t, w, h). Redraws only when key(t) changes (default every frame). */
export function canvasScreen(S, o) {
  const w = o.w || 1280, h = o.h || 720;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = screenMaterial(tex, o);
  let lastKey = null;
  const scr = {
    material: mat, texture: tex, canvas: c, ctx,
    get gain() { return mat.userData.gain.value; }, set gain(v) { mat.userData.gain.value = v; },
    // a draw made before S.ready() things (fonts, logos) had loaded is never kept: S.loaded is part of the key
    update(t) { const k = (S && !S.loaded ? 'early|' : '') + (o.key ? o.key(t) : t); if (k === lastKey) return; lastKey = k; o.draw(ctx, t, w, h); tex.needsUpdate = true; },
  };
  if (o.images) S.ready(Promise.all(o.images.map((im) => (im.complete ? Promise.resolve() : im.decode().catch(() => null)))));
  if (S) S.onFrame((t) => scr.update(t));
  return scr;
}
