/* nav.js - no walking through anything (Leon, review 2: "some of the characters are actually walking through some of the
   objects in the scene"). Reusable kit code for every scene with people:
     const nav = new Nav({ bounds: [x0, z0, x1, z1], radius: 0.24 });      // the character's footprint radius (metres)
     nav.box(cx, cz, w, d, rotY, 'desk'); nav.circle(cx, cz, r, 'plant'); nav.seg(ax, az, bx, bz, thick, 'wall');   // floor footprints
     nav.build();                                                          // inflated walkable grid
     const R = nav.route([[x, z], [x, z], ...]);   // A* between the waypoints on the grid, string-pulled, corners eased (fillets),
                                                   // checked clear at every 2 cm -> R.length, R.at(s) -> {x, z, rotY}
     nav.clearance(x, z, ignoreTags) -> metres to the nearest raw obstacle footprint (negative inside)
   and the per-frame CHECK (runCheck) that samples every character at 60 fps: footprint overlaps (obstacles + other characters),
   carried items vs tall obstacles, and the arm metrics (reach <= 0.95 chain, elbow angle 25..160 deg). Deterministic, no rendering. */

import { checks } from './contact.js';      // ONE registry with the contact checks (window.__check3d)

export class Nav {
  constructor(o = {}) {
    this.b = o.bounds || [-6, -4, 6, 4]; this.r = o.radius ?? 0.24; this.margin = o.margin ?? 0.07; this.cell = o.cell ?? 0.05;
    this.shapes = [];
  }
  box(cx, cz, w, d, rotY = 0, tag = 'box', h = 1) { this.shapes.push({ t: 'box', cx, cz, hw: w / 2, hd: d / 2, c: Math.cos(rotY), s: Math.sin(rotY), tag, h }); return this; }
  circle(cx, cz, r, tag = 'circle', h = 1) { this.shapes.push({ t: 'circ', cx, cz, r, tag, h }); return this; }
  seg(ax, az, bx, bz, thick = 0.15, tag = 'wall', h = 3) { this.shapes.push({ t: 'seg', ax, az, bx, bz, hw: thick / 2, tag, h }); return this; }
  /* signed distance from (x, z) to one footprint */
  dist(sh, x, z) {
    if (sh.t === 'circ') return Math.hypot(x - sh.cx, z - sh.cz) - sh.r;
    if (sh.t === 'box') {   // rotY rotates the box about +Y (three.js convention): local = R(-rotY) (p - c)
      const dx = x - sh.cx, dz = z - sh.cz; const lx = dx * sh.c - dz * sh.s, lz = dx * sh.s + dz * sh.c;
      const qx = Math.abs(lx) - sh.hw, qz = Math.abs(lz) - sh.hd;
      return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
    }
    const vx = sh.bx - sh.ax, vz = sh.bz - sh.az, L2 = vx * vx + vz * vz || 1e-9;
    const u = Math.max(0, Math.min(1, ((x - sh.ax) * vx + (z - sh.az) * vz) / L2));
    return Math.hypot(x - (sh.ax + u * vx), z - (sh.az + u * vz)) - sh.hw;
  }
  clearance(x, z, ignore = [], minH = 0) {
    let m = Infinity, tag = null;
    for (const sh of this.shapes) { if (ignore.includes(sh.tag) || sh.h < minH) continue; const d = this.dist(sh, x, z); if (d < m) { m = d; tag = sh.tag; } }
    this.lastTag = tag; return m;
  }
  build() {
    const [x0, z0, x1, z1] = this.b, c = this.cell;
    this.nx = Math.ceil((x1 - x0) / c); this.nz = Math.ceil((z1 - z0) / c);
    this.free = new Uint8Array(this.nx * this.nz);
    const need = this.r + this.margin;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = x0 + (i + 0.5) * c, z = z0 + (j + 0.5) * c;
      this.free[j * this.nx + i] = this.clearance(x, z) >= need ? 1 : 0;
    }
    return this;
  }
  cellOf(x, z) { return [Math.floor((x - this.b[0]) / this.cell), Math.floor((z - this.b[1]) / this.cell)]; }
  centre(i, j) { return [this.b[0] + (i + 0.5) * this.cell, this.b[1] + (j + 0.5) * this.cell]; }
  isFree(i, j) { return i >= 0 && j >= 0 && i < this.nx && j < this.nz && this.free[j * this.nx + i] === 1; }
  nearestFree(i, j) {
    if (this.isFree(i, j)) return [i, j];
    for (let rr = 1; rr < 60; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) if ((Math.abs(di) === rr || Math.abs(dj) === rr) && this.isFree(i + di, j + dj)) return [i + di, j + dj];
    throw new Error('nav: no free cell near ' + i + ',' + j);
  }
  /* A* on the 8-connected grid */
  astar(a, b) {
    const [si, sj] = this.nearestFree(...this.cellOf(...a)), [gi, gj] = this.nearestFree(...this.cellOf(...b));
    const N = this.nx * this.nz, g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const h = (i, j) => { const dx = Math.abs(i - gi), dz = Math.abs(j - gj); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
    const open = [[h(si, sj), si, sj]]; g[sj * this.nx + si] = 0;
    const push = (e) => { open.push(e); let k = open.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (open[p][0] <= open[k][0]) break; [open[p], open[k]] = [open[k], open[p]]; k = p; } };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k;
      if (l < open.length && open[l][0] < open[m][0]) m = l; if (r < open.length && open[r][0] < open[m][0]) m = r; if (m === k) break; [open[m], open[k]] = [open[k], open[m]]; k = m; } } return top; };
    while (open.length) {
      const [, i, j] = pop(); const id = j * this.nx + i; if (closed[id]) continue; closed[id] = 1;
      if (i === gi && j === gj) break;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (!this.isFree(ni, nj)) continue;
        if (di && dj && (!this.isFree(i + di, j) || !this.isFree(i, j + dj))) continue;    // no corner cutting
        const nid = nj * this.nx + ni, ng = g[id] + (di && dj ? Math.SQRT2 : 1);
        if (ng < g[nid]) { g[nid] = ng; from[nid] = id; push([ng + h(ni, nj), ni, nj]); }
      }
    }
    const pts = []; let id = gj * this.nx + gi; if (from[id] < 0 && !(gi === si && gj === sj)) throw new Error('nav: no path');
    while (id >= 0) { const i = id % this.nx, j = (id / this.nx) | 0; pts.push(this.centre(i, j)); id = from[id]; }
    pts.reverse(); pts[0] = a.slice(); pts[pts.length - 1] = b.slice();
    return pts;
  }
  visible(p, q, need) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.ceil(L / 0.02));
    for (let k = 0; k <= n; k++) { const u = k / n; if (this.clearance(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u) < need) return false; } return true; }
  pull(pts, need) {   // string pulling: keep only the corners
    const out = [pts[0]]; let k = 0;
    while (k < pts.length - 1) { let far = k + 1; for (let m = pts.length - 1; m > k + 1; m--) if (this.visible(pts[k], pts[m], need)) { far = m; break; } out.push(pts[far]); k = far; }
    return out;
  }
  /* round every corner with a quadratic fillet (eased turns), sampled every 2 cm; shrink a fillet until the path stays clear */
  fillet(pts, need, R0 = 0.7) {
    if (pts.length < 3) return densify(pts);
    const out = [pts[0]];
    for (let k = 1; k < pts.length - 1; k++) {
      const a = pts[k - 1], v = pts[k], b = pts[k + 1];
      const la = Math.hypot(v[0] - a[0], v[1] - a[1]), lb = Math.hypot(b[0] - v[0], b[1] - v[1]);
      let f = Math.min(R0, la * 0.48, lb * 0.48); let seg = null;
      for (let tries = 0; tries < 8; tries++) {
        const p0 = [v[0] + (a[0] - v[0]) / la * f, v[1] + (a[1] - v[1]) / la * f], p2 = [v[0] + (b[0] - v[0]) / lb * f, v[1] + (b[1] - v[1]) / lb * f];
        seg = []; for (let q = 0; q <= 16; q++) { const u = q / 16, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u; seg.push([w0 * p0[0] + w1 * v[0] + w2 * p2[0], w0 * p0[1] + w1 * v[1] + w2 * p2[1]]); }
        if (seg.every((p) => this.clearance(p[0], p[1]) >= this.r)) break; f *= 0.6;
      }
      out.push(...seg);
    }
    out.push(pts[pts.length - 1]);
    return densify(out);
  }
  /* a walkable route through the waypoints */
  route(wps, o = {}) {
    const need = this.r + this.margin * 0.5; let pts = [];
    // every waypoint (the ends especially: a walker stands there) must leave the footprint radius clear
    for (const w of wps) { const c = this.clearance(w[0], w[1]); if (c < this.r) throw new Error(`nav: waypoint [${w}] is ${((this.r - c) * 1000).toFixed(0)} mm too close to '${this.lastTag}' (radius ${this.r.toFixed(2)} m)`); }
    // string-pull each leg on its own (the route passes through every waypoint; a closed loop cannot collapse to its start)
    for (let k = 0; k < wps.length - 1; k++) { const seg = this.pull(this.astar(wps[k], wps[k + 1]), need); if (k) seg.shift(); pts.push(...seg); }
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-6);
    pts = this.fillet(pts, need, o.turn ?? 0.7);
    return new Route(pts);
  }
}

function densify(pts, step = 0.02) {
  const out = [pts[0]];
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step));
    for (let q = 1; q <= n; q++) out.push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n]); }
  return out;
}

export class Route {
  constructor(pts) {
    this.pts = pts; this.acc = [0];
    for (let k = 1; k < pts.length; k++) this.acc.push(this.acc[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    this.length = this.acc[this.acc.length - 1];
  }
  at(s) {
    s = Math.max(0, Math.min(this.length, s));
    let lo = 0, hi = this.acc.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.acc[m] <= s) lo = m; else hi = m; }
    const a = this.pts[lo], b = this.pts[hi], L = this.acc[hi] - this.acc[lo] || 1e-9, u = (s - this.acc[lo]) / L;
    // heading from a centred finite difference over +-0.25 m (eased turns)
    const p = (q) => { q = Math.max(0, Math.min(this.length, q)); let l = 0, h = this.acc.length - 1; while (h - l > 1) { const m = (l + h) >> 1; if (this.acc[m] <= q) l = m; else h = m; }
      const A = this.pts[l], B = this.pts[h], LL = this.acc[h] - this.acc[l] || 1e-9, uu = (q - this.acc[l]) / LL; return [A[0] + (B[0] - A[0]) * uu, A[1] + (B[1] - A[1]) * uu]; };
    const f = p(s + 0.25), r = p(s - 0.25);
    return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, rotY: Math.atan2(f[0] - r[0], f[1] - r[1]) };
  }
}

/* distance travelled at time t along a route walked at `speed`, starting at t0, easing in/out over `ease` seconds; optional
   pauses [[sAt, seconds], ...] (stop at distance sAt) */
export function walkS(t, t0, speed, length, ease = 0.45, pauses = []) {
  let tt = t - t0; if (tt <= 0) return 0;
  // build the timeline: segments of walking with ease at each start/stop
  let s = 0, cur = 0; const stops = [...pauses.map((p) => [Math.min(p[0], length), p[1]]), [length, 1e9]];
  for (const [sAt, hold] of stops) {
    const D = sAt - cur; if (D <= 1e-6) { if (tt < hold) return cur; tt -= hold; continue; }
    const e = Math.min(ease, D / speed / 2), T = D / speed + e;     // trapezoid: accelerate e, cruise, decelerate e
    if (tt < T) {
      if (tt < e) return cur + speed * tt * tt / (2 * e);
      if (tt < T - e) return cur + speed * (tt - e / 2);
      const r = T - tt; return sAt - speed * r * r / (2 * e);
    }
    tt -= T; cur = sAt; s = cur;
    if (tt < hold) return cur; tt -= hold;
  }
  return Math.min(length, s);
}

/* the gait amount (0..1) for people2 pose({ gait }) from the walkS speed profile: 0 standing, 1 at cruising speed */
export function walkK(t, t0, speed, length, ease = 0.45, pauses = []) {
  const h = 0.02, v = (walkS(t + h, t0, speed, length, ease, pauses) - walkS(t - h, t0, speed, length, ease, pauses)) / (2 * h) / speed;
  return Math.pow(Math.min(1, Math.max(0, v)), 0.7);
}
/* walk a lane there and back for any beat length: fwd = nav.route(wps), back = nav.route([...wps].reverse()). Eased starts and
   stops, hold s standing at each end (turning round on the spot, a little step in the turn, over the last `turn` s of the hold).
   -> { x, z, rotY, dist, gait } for pose({ mode: 'walk', pos: [x, 0, z], rotY, dist, gait }). Pick lane ends with room around
   them (a carried item swings round with the turn: >= 0.45 m clear of tall footprints). */
export function shuttle(t, t0, speed, fwd, back, o = {}) {
  const ease = o.ease ?? 0.45, hold = o.hold ?? 1.8, turn = Math.min(o.turn ?? 0.9, hold);
  const dur = (R) => R.length / speed + Math.min(ease, R.length / speed / 2);
  const lf = dur(fwd), lb = dur(back), per = lf + hold + lb + hold;
  let u = t - t0; const n = Math.floor(u / per); u -= n * per;
  const d0 = n * (fwd.length + back.length + 2 * 0.3 * Math.PI);
  const leg = (R, v, d) => { const s = walkS(v, 0, speed, R.length, ease), p = R.at(s); return { x: p.x, z: p.z, rotY: p.rotY, dist: d + s, gait: walkK(v, 0, speed, R.length, ease) }; };
  const pivot = (A, B, v, d) => { const e = A.at(A.length), b = B.at(0); let dy = b.rotY - e.rotY; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const x = Math.min(1, Math.max(0, (v - (hold - turn)) / turn)), k = x * x * (3 - 2 * x);
    return { x: e.x, z: e.z, rotY: e.rotY + dy * k, dist: d + 0.3 * Math.abs(dy) * k, gait: 0.35 * Math.sin(Math.PI * x) }; };
  if (u < lf) return leg(fwd, u, d0);
  u -= lf; if (u < hold) return pivot(fwd, back, u, d0 + fwd.length);
  u -= hold; if (u < lb) return leg(back, u, d0 + fwd.length + 0.3 * Math.PI);
  u -= lb; return pivot(back, fwd, u, d0 + fwd.length + back.length + 0.3 * Math.PI);
}

/* the per-frame CHECK. movers: () => [{name, x, z, r, moving, items:[{x,z,r,h}]}] (call after update(t)). EVERY person goes in:
   walkers (moving: true) and the ones who stay put (moving: false; SEATED people with r >= 0.35 = their shoulders, standing >= 0.3) -
   walkers' bodies AND held items (tray, plates, mug, laptop; r = the item's real radius) are tested against all of them; arms: () => [{name, side,
   reach, elbow}] (reach = shoulder-wrist / chain, elbow in degrees). Returns a report; ok = no collisions and no arm violations. */
export function runCheck({ fps = 60, dur, update, nav, movers, arms, ignore = {} }) {
  const n = Math.round(dur * fps), rep = { frames: n, collisions: 0, collisionFrames: [], worstClearance: Infinity, worstAt: null, worstItemPerson: Infinity, worstItemAt: null, worstPerson: Infinity, worstPersonAt: null, arm: { violations: 0, worstReach: 0, worstReachAt: null, minElbow: 999, maxElbow: 0, worstElbowAt: null, measured: 0 } };
  for (let f = 0; f < n; f++) {
    const t = f / fps; update(t);
    const ms = movers();
    for (const m of ms) {
      if (!m.moving) continue;
      const c = nav.clearance(m.x, m.z, ignore[m.name] || []) - m.r;
      if (c < rep.worstClearance) { rep.worstClearance = c; rep.worstAt = { t: +t.toFixed(2), who: m.name, near: nav.lastTag }; }
      let hit = c < 0 ? 'obstacle:' + nav.lastTag : null;
      for (const o of ms) { if (o === m) continue; const d = Math.hypot(o.x - m.x, o.z - m.z) - (o.r + m.r);
        if (d < rep.worstPerson) { rep.worstPerson = d; rep.worstPersonAt = { t: +t.toFixed(2), who: m.name, with: o.name }; } if (d < 0) hit = hit || ('person:' + o.name); }
      for (const it of (m.items || [])) { const ci = nav.clearance(it.x, it.z, ignore[m.name] || [], it.h) - it.r; if (ci < 0) hit = hit || ('item:' + nav.lastTag); }
      // held items vs every other person (seated people are static movers with their shoulder radius): a tray never passes through anyone
      for (const it of (m.items || [])) for (const o of ms) { if (o === m) continue; const d = Math.hypot(it.x - o.x, it.z - o.z) - (it.r + o.r);
        if (d < rep.worstItemPerson) { rep.worstItemPerson = d; rep.worstItemAt = { t: +t.toFixed(2), who: m.name, with: o.name }; } if (d < 0) hit = hit || ('item-person:' + o.name); }
      if (hit) { rep.collisions++; if (rep.collisionFrames.length < 12) rep.collisionFrames.push({ f, t: +t.toFixed(2), who: m.name, hit }); }
    }
    for (const a of (arms ? arms() : [])) {
      rep.arm.measured++;
      if (a.reach > rep.arm.worstReach) { rep.arm.worstReach = a.reach; rep.arm.worstReachAt = { t: +t.toFixed(2), who: a.name, side: a.side }; }
      if (a.elbow < rep.arm.minElbow) { rep.arm.minElbow = a.elbow; rep.arm.worstElbowAt = { t: +t.toFixed(2), who: a.name, side: a.side, deg: +a.elbow.toFixed(1) }; }
      rep.arm.maxElbow = Math.max(rep.arm.maxElbow, a.elbow);
      if (a.reach > 0.95 || a.elbow < 25 || a.elbow > 160) { rep.arm.violations++; if (!rep.arm.first) rep.arm.first = { t: +t.toFixed(2), who: a.name, side: a.side, reach: +a.reach.toFixed(3), elbow: +a.elbow.toFixed(1) }; }
    }
  }
  rep.worstClearance = +rep.worstClearance.toFixed(3); rep.worstItemPerson = +rep.worstItemPerson.toFixed(3); rep.worstPerson = +rep.worstPerson.toFixed(3); rep.arm.worstReach = +rep.arm.worstReach.toFixed(3); rep.arm.minElbow = +rep.arm.minElbow.toFixed(1); rep.arm.maxElbow = +rep.arm.maxElbow.toFixed(1);
  rep.ok = rep.collisions === 0 && rep.arm.violations === 0;
  return rep;
}

/* register a scene's people checks: walk-through / item-through (movers vs footprints and each other) and arm-stretch / elbow-bend */
export { checks };
export function registerPeopleChecks(name, { nav, movers, arms, ignore = {} }) {
  const R = checks();
  R.add('walk:' + name, () => {
    const out = [], ms = movers();
    for (const m of ms) {
      if (!m.moving) continue;
      const c = nav.clearance(m.x, m.z, ignore[m.name] || []) - m.r;
      if (c < 0) out.push({ what: 'walk-through', value_mm: Math.round(-c * 1000), limit_mm: 0, at: [m.x, 0, m.z], who: m.name, with: nav.lastTag });
      for (const o of ms) { const d = Math.hypot(o.x - m.x, o.z - m.z) - (o.r + m.r); if (o !== m && d < 0) out.push({ what: 'walk-through', value_mm: Math.round(-d * 1000), limit_mm: 0, at: [m.x, 0, m.z], who: m.name, with: o.name }); }
      for (const it of (m.items || [])) { const ci = nav.clearance(it.x, it.z, ignore[m.name] || [], it.h) - it.r; if (ci < 0) out.push({ what: 'item-through', value_mm: Math.round(-ci * 1000), limit_mm: 0, at: [it.x, it.h, it.z], who: m.name, with: nav.lastTag }); }
      for (const it of (m.items || [])) for (const o of ms) { if (o === m) continue; const d = Math.hypot(it.x - o.x, it.z - o.z) - (it.r + o.r);
        if (d < 0) out.push({ what: 'item-through', value_mm: Math.round(-d * 1000), limit_mm: 0, at: [it.x, it.h, it.z], who: m.name, with: 'person:' + o.name }); }
    }
    return out;
  });
  R.add('arms:' + name, () => {
    const out = [];
    for (const a of (arms ? arms() : [])) {
      if (a.reach > 0.95) out.push({ what: 'arm-stretch', value_mm: Math.round((a.reach - 0.95) * (a.chain || 0.5) * 1000), limit_mm: 0, at: a.at, who: a.name, side: a.side, reach: +a.reach.toFixed(3) });
      if (a.elbow < 25 || a.elbow > 160) out.push({ what: 'elbow-bend', value_deg: +(a.elbow < 25 ? 25 - a.elbow : a.elbow - 160).toFixed(1), limit_deg: 0, at: a.at, who: a.name, side: a.side, elbow: +a.elbow.toFixed(1) });
    }
    return out;
  });
  return R;
}
