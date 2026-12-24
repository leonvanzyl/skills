// audit_gfx.cjs - the layout audit for a short's compositions (run from W: node scripts/audit_gfx.cjs audit s1_r0 s1_r2 ... --step 0.25).
// Looking at contact sheets alone missed overflows the user then found in a finished video: text past a glass UNDERLAY (a
// painted inset:0 sibling - a stat label 31 px out of its tile) and chips 11 px out of their card. Run it over EVERY composition
// before the full renders (several node processes in parallel) and look at a still of every real finding (shot): crossfades,
// scrolling terminals and cards in motion trip it legitimately. Halo rings drawn bigger on purpose and sub-0.3 s sweeps are info only.
// Headless Chrome via puppeteer-core, pages served from W/gfx over http, 1080x1920.
//   node scripts/audit_gfx.cjs audit s1_r0 [s1_r2 ...] [--step 0.1] [--edge]   text overflowing its box, text on text, badges
//        on text, tiny type (< 30 px), text in the layout's keep-out (split: below y 900, where the world fades into the caption
//        band and camera card; fv: below y 1230, the caption band) and, on a *_r0 page, text above y 620 at frame 0 (the cover)
//   node scripts/audit_gfx.cjs shot s1_r0 1.2 [2.5 ...]                stills at run times -> chk/c/<id>_<t>.png (fast look)
//   node scripts/audit_gfx.cjs probe s1_r0 '#card' [0.25]              an element's distance to the frame edges over time
//   node scripts/audit_gfx.cjs logos out.json file1 file2 ...          ink bbox (fractions) of logo files (svg / png)
//   node scripts/audit_gfx.cjs capture <url> out.png [cssW] [cssH] [full]   a real page at 2x
const path = require('path'), fs = require('fs'), http = require('http');
const NPX = path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
let PUP = null;
for (const d of fs.readdirSync(NPX)) { const p = path.join(NPX, d, 'node_modules', 'puppeteer-core'); if (fs.existsSync(p)) { PUP = p; } }
const puppeteer = require(PUP);
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && fs.existsSync(p));
const W = path.resolve(__dirname, '..');
let EDGE = false;   // --edge: also report visible text closer than 48 layout px to a frame edge
const GFX = path.join(W, 'gfx');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.json': 'application/json', '.woff2': 'font/woff2' };

function serve(root) {
  return new Promise((res) => {
    const srv = http.createServer((q, r) => {
      const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' });
      fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

async function openBeat(browser, port, id) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => { window.__timelines = {}; });
  await page.goto(`http://127.0.0.1:${port}/${id}.html`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
  await new Promise((r) => setTimeout(r, 150));
  return page;
}

const ANALYZE = () => {
  const FW = 1080, FH = 1920, mode = (window.CFG && window.CFG.mode) || 'fv';
  const KO = mode === 'split' ? { x0: 0, y0: 900, x1: FW, y1: FH } : { x0: 0, y0: 1230, x1: FW, y1: FH };   // the caption band / camera card
  const COVER = window.__COVER ? { x0: 0, y0: 0, x1: FW, y1: 620 } : null;                                   // frame 0 of run 0
  const root = document.getElementById('root');
  const SKIP = new Set(['ground', 'beam-a', 'beam-b', 'wave', 'vignette', 'bd-img', 'bd-wash', 'viewport', 'world', 'root', 'v-bd', 'k3dwrap', 'k3d']);
  const csC = new Map();
  const cs = (e) => { let c = csC.get(e); if (!c) { c = getComputedStyle(e); csC.set(e, c); } return c; };
  function vis(el) { let o = 1; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = cs(e); if (c.display === 'none' || c.visibility === 'hidden') return 0; o *= parseFloat(c.opacity); if (o < 0.02) return 0; } return o; }
  const inter = (a, b) => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
  const area = (r) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
  const R = (q) => ({ x0: q.left, y0: q.top, x1: q.right, y1: q.bottom });
  // the visible part of an element: clipped by ancestors with overflow != visible
  function clipRect(el, r) {
    for (let e = el.parentElement; e && e !== root; e = e.parentElement) {
      const c = cs(e); if (c.overflow !== 'visible' || c.overflowX !== 'visible') { r = inter(r, R(e.getBoundingClientRect())); if (area(r) <= 0) return r; }
    }
    return r;
  }
  const painted = (e) => { const c = cs(e); const bg = c.backgroundColor; const hasBg = bg && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(bg); return hasBg || (c.backgroundImage && c.backgroundImage !== 'none') || parseFloat(c.borderTopWidth) > 0.5 || e.tagName === 'IMG' || e.tagName === 'VIDEO' || e.tagName === 'CANVAS' && e.id !== 'wave'; };
  // an element whose box is drawn by a painted child covering it exactly (a glass underlay: <div class=abs style="inset:0;...">)
  const underlay = (e) => { const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return false;
    for (const c of e.children) { if (!painted(c) || c.tagName === 'IMG' || c.tagName.toLowerCase() === 'svg') continue; const q = c.getBoundingClientRect();
      if (Math.abs(q.left - r.left) < 2 && Math.abs(q.top - r.top) < 2 && Math.abs(q.right - r.right) < 2 && Math.abs(q.bottom - r.bottom) < 2) return true; }
    return false; };
  const label = (e) => { let s = e.tagName.toLowerCase(); for (let p = e; p && p !== root; p = p.parentElement) { if (p.id) { s = '#' + p.id + (p === e ? '' : ' ' + s); break; } } return s; };
  // texts
  const texts = [];
  const wk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (wk.nextNode()) {
    const n = wk.currentNode; const txt = n.textContent.trim(); if (!txt) continue;
    const el = n.parentElement; if (el.closest('svg') && el.tagName.toLowerCase() !== 'text') continue;
    const o = vis(el); if (o < 0.25) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    const rects = [...rg.getClientRects()].filter((q) => q.width > 1 && q.height > 1).map(R);
    if (!rects.length) continue;
    const bb = rects.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }));
    let vbb = clipRect(el, bb);
    if (mode === 'split' && el.closest('#viewport,#k3dwrap')) vbb = inter(vbb, { x0: 0, y0: 0, x1: FW, y1: 1060 });   // the split mask hides it below 1060
    texts.push({ el, txt: txt.slice(0, 36), rects, bb, vbb, o });
  }
  const issues = [];
  // 1. text clipped by its box / sticking out of its painted box
  for (const t of texts) {
    const okClip = !!t.el.closest('[data-clip]');
    if (!okClip && area(t.vbb) < area(t.bb) - 2) issues.push(['clipped', t.txt, label(t.el), Math.round(area(t.bb) - area(t.vbb))]);
    let box = null;
    for (let e = t.el; e && e !== root; e = e.parentElement) { if (SKIP.has(e.id)) break; const r = e.getBoundingClientRect(); if (r.width > FW * 0.97 && r.height > FH * 0.97) break; if ((painted(e) || underlay(e)) && e.tagName !== 'IMG') { box = e; break; } }
    if (box && !okClip) { const b = R(box.getBoundingClientRect()); const pad = 0.5;
      if (t.bb.x0 < b.x0 - pad || t.bb.x1 > b.x1 + pad || t.bb.y0 < b.y0 - pad - 4 || t.bb.y1 > b.y1 + pad + 4) issues.push(['outside-box', t.txt, label(box), [Math.round(t.bb.x0 - b.x0), Math.round(b.x1 - t.bb.x1)].join('/')]); }
    // size
    const c = cs(t.el); const sc = t.el.offsetWidth > 0 ? t.el.getBoundingClientRect().width / t.el.offsetWidth : 1;
    const fpx = parseFloat(c.fontSize) * sc; if (fpx < 29.5 && t.o > 0.5 && area(t.vbb) > 4) issues.push(['small', t.txt, label(t.el), fpx.toFixed(1)]);
    // the layout's keep-out (captions / camera card) and the cover
    const k = inter(t.vbb, KO); if (area(k) > 4 && t.o > 0.25) issues.push(['keepout', t.txt, label(t.el), Math.round(t.vbb.y1)]);
    if (COVER && area(inter(t.vbb, COVER)) > 4 && t.o > 0.25) issues.push(['cover', t.txt, label(t.el), Math.round(t.vbb.y0)]);
    // off frame
    if (t.o > 0.5 && area(t.vbb) > 4 && (t.vbb.x0 < 0 || t.vbb.x1 > FW || t.vbb.y0 < 0 || t.vbb.y1 > FH)) issues.push(['offframe', t.txt, label(t.el), '']);
    if (window.__EDGE && t.o > 0.5 && area(t.vbb) > 4 && (t.vbb.x0 < 48 || t.vbb.x1 > FW - 48 || t.vbb.y0 < 48 || t.vbb.y1 > FH - 48)) issues.push(['edge<48', t.txt, label(t.el), [t.vbb.x0, t.vbb.y0].map(Math.round).join(',')]);
  }
  // 2. text on text
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j]; if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    if (a.o < 0.35 || b.o < 0.35) continue;
    const ta = a.el.closest('[data-twin]'), tb = b.el.closest('[data-twin]'); if (ta && tb && ta.dataset.twin === tb.dataset.twin) continue;
    if (a.el.closest('[data-over]') || b.el.closest('[data-over]')) continue;
    let ov = 0; for (const ra of a.rects) for (const rb of b.rects) ov += area(inter(inter(ra, rb), inter(a.vbb, b.vbb)));
    if (ov > 30) issues.push(['text-on-text', a.txt + ' | ' + b.txt, label(a.el) + ' | ' + label(b.el), Math.round(ov)]);
  }
  // 3. painted things in the cover area at frame 0; badges on text
  const all = root.querySelectorAll('*');
  for (const e of all) {
    if (SKIP.has(e.id) || e.closest('#ground')) continue;
    if (!painted(e)) continue;
    const r0 = e.getBoundingClientRect(); if (r0.width < 2 || r0.height < 2) continue; if (r0.width > FW * 0.97 && r0.height > FH * 0.97) continue;
    const o = vis(e); if (o < 0.2) continue;
    const r = clipRect(e, R(r0)); if (area(r) < 4) continue;
    if (COVER && area(inter(r, COVER)) > 40) issues.push(['cover', '', label(e), Math.round(r.y0)]);
    // agent bubbles (factory world) must stay fully inside the frame with a margin
    if (e.closest('[id^="bub"],[id^="mbub"]')) { const m = 12, d = Math.min(r0.top, r0.left, FW - r0.right, FH - r0.bottom);
      if (d < m) issues.push(['frame-edge', '', label(e.closest('[id^="bub"],[id^="mbub"]')), Math.round(d)]); }
    // --edge: any small painted thing (chip, card, badge) cut by a frame edge
    else if (window.__EDGE && r0.width < 700 && r0.height < 400 && o > 0.5) { const d = Math.min(r0.top, r0.left, FW - r0.right, FH - r0.bottom);
      const inside = r0.bottom > 8 && r0.top < FH - 8 && r0.right > 8 && r0.left < FW - 8; if (inside && d < 0) issues.push(['cut', '', label(e), Math.round(d)]); }
    if (r0.width < 360 && r0.height < 160 && o > 0.5 && !e.dataset.band && !e.closest('[data-over]')) {
      for (const t of texts) { if (e.contains(t.el) || t.el.contains(e)) continue; const ov = area(inter(r, t.vbb)); if (ov > 60 && t.o > 0.5) {
        // only if the badge is painted ABOVE the text: compare stacking via elementFromPoint at the overlap centre
        const q = inter(r, t.vbb); const top = document.elementFromPoint((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2);
        if (top && (top === e || e.contains(top)) ) issues.push(['badge-on-text', t.txt, label(e), Math.round(ov)]); } }
    }
  }
  // 4. a painted chip / pill / card sticking out of the painted box it sits in (beyond a 3 px glow ring)
  for (const e of all) {
    if (SKIP.has(e.id) || e.closest('#ground') || e.closest('[data-over]') || e.closest('[data-clip]')) continue;
    if (!painted(e) || e.tagName === 'IMG' || e.tagName.toLowerCase() === 'svg' || e.closest('svg')) continue;
    const r0 = e.getBoundingClientRect(); if (r0.width < 6 || r0.height < 6 || r0.width > FW * 0.95 || r0.height > FH * 0.8) continue;
    if (vis(e) < 0.3) continue;
    let box = null;
    for (let p = e.parentElement; p && p !== root; p = p.parentElement) { if (SKIP.has(p.id)) break; const r = p.getBoundingClientRect(); if (r.width > FW * 0.97 && r.height > FH * 0.97) break;
      if ((painted(p) || underlay(p)) && p.tagName !== 'IMG') { box = p; break; } }
    if (!box || vis(box) < 0.3) continue;
    const b = box.getBoundingClientRect(); const tol = 3;
    const out = [b.left - r0.left, r0.right - b.right, b.top - r0.top, r0.bottom - b.bottom];
    const ring = Math.min(...out) > 0 && Math.max(...out) - Math.min(...out) <= 4;      // a halo ring around its node: drawn bigger on purpose
    if (Math.max(...out) > tol && !ring && !(Math.abs(r0.width - b.width) < 6 && Math.abs(r0.height - b.height) < 6)) issues.push(['box-out', (e.innerText || '').trim().slice(0, 30), label(e) + ' in ' + label(box), out.map(Math.round).join('/')]);
  }
  return issues;
};

async function audit(ids, step) {
  const srv = await serve(GFX); const port = srv.address().port;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars', '--disable-gpu'] });
  let bad = 0;
  for (const id of ids) {
    const page = await openBeat(browser, port, id);
    const dur = await page.evaluate(() => window.CFG.dur);
    const seen = new Map();
    for (let t = 0; t <= dur - 0.02 + 1e-9; t += step) {
      const iss = await page.evaluate((tt, fn, edge, cover) => { window.__EDGE = edge; window.__COVER = cover; window.__render(tt); return eval('(' + fn + ')')(); }, t, ANALYZE.toString(), EDGE, /_r0$/.test(id) && t < 0.01);
      for (const [type, txt, where, x] of iss) { const key = type + '|' + txt + '|' + where; const s = seen.get(key) || { type, txt, where, x, ts: [] }; s.ts.push(+t.toFixed(2)); seen.set(key, s); }
    }
    const spans = (ts) => { const out = []; let a = ts[0], b = ts[0]; for (const v of ts.slice(1)) { if (v - b <= step * 1.5) b = v; else { out.push([a, b]); a = b = v; } } out.push([a, b]); return out.map(([a, b]) => a === b ? `${a}` : `${a}-${b}`).join(', '); };
    // transitional tiny type (a landing scaling in, a flip) is fine: report 'small' / 'keepout' only when it lasts >= 0.4 s
    const longest = (ts) => { let best = 1, run = 1; for (let i = 1; i < ts.length; i++) { run = (ts[i] - ts[i - 1] <= step * 1.5) ? run + 1 : 1; best = Math.max(best, run); } return best; };
    const brief = (s) => ((s.type === 'small' || s.type === 'keepout') && longest(s.ts) * step < 0.4) || (s.type === 'box-out' && longest(s.ts) * step < 0.3);   // a landing / sweep in passing
    const real = [...seen.values()].filter((s) => s.type !== 'offframe' && !brief(s));
    const info = [...seen.values()].filter((s) => s.type === 'offframe' || (s.type === 'box-out' && brief(s)));
    console.log(`== ${id} (${dur}s): ${real.length} issue(s)`);
    for (const s of real) { bad++; console.log(`  ${s.type.padEnd(14)} "${s.txt}" @ ${s.where} [${s.x}]  t=${spans(s.ts)}`); }
    for (const s of info) console.log(`  (info) ${s.type.padEnd(7)} "${s.txt}" @ ${s.where}  t=${spans(s.ts)}`);
    await page.close();
  }
  await browser.close(); srv.close();
  return bad;
}

async function shots(id, ts) {
  const srv = await serve(GFX); const port = srv.address().port;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
  const page = await openBeat(browser, port, id);
  fs.mkdirSync(path.join(W, 'chk', 'c'), { recursive: true });
  for (const t of ts) {
    await page.evaluate((tt) => window.__render(tt), t);
    // let the (time-driven) wave canvas and fonts settle
    await new Promise((r) => setTimeout(r, 60));
    const f = path.join(W, 'chk', 'c', `${id}_${t.toFixed(2)}.png`);
    await page.screenshot({ path: f });
    console.log(f);
  }
  await browser.close(); srv.close();
}

async function logos(out, files) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage();
  const res = {};
  for (const f of files) {
    const data = fs.readFileSync(f); const ext = path.extname(f).toLowerCase();
    const url = `data:${MIME[ext] || 'image/png'};base64,${data.toString('base64')}`;
    res[path.basename(f)] = await page.evaluate(async (u) => {
      const im = new Image(); im.src = u; await im.decode();
      let w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) { w = 1024; h = 1024; }
      const S = 1600 / Math.max(w, h); const cw = Math.round(w * S), ch = Math.round(h * S);
      const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'); x.drawImage(im, 0, 0, cw, ch);
      const d = x.getImageData(0, 0, cw, ch).data; let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
      for (let y = 0; y < ch; y++) for (let xx = 0; xx < cw; xx++) if (d[(y * cw + xx) * 4 + 3] > 24) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return { w, h, ink: [x0 / cw, y0 / ch, (x1 + 1) / cw, (y1 + 1) / ch].map((v) => +v.toFixed(4)) };
    }, url);
  }
  fs.writeFileSync(out, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res));
  await browser.close();
}

(async () => {
  const [mode, ...args] = process.argv.slice(2);
  if (mode === 'audit') {
    let step = 0.1; const ids = [];
    if (args.includes('--edge')) EDGE = true;
    for (let i = 0; i < args.length; i++) { if (args[i] === '--step') step = parseFloat(args[++i]); else if (args[i] !== '--edge') ids.push(args[i]); }
    const n = await audit(ids, step); process.exitCode = n ? 1 : 0;
  } else if (mode === 'probe') {
    // probe <id> <selector> [step]: the element's on-screen rect over time (top/left/right/bottom distance to the frame)
    const [id, sel, st] = args; const step = parseFloat(st || 0.5);
    const srv = await serve(GFX); const port = srv.address().port;
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars', '--disable-gpu'] });
    const page = await openBeat(browser, port, id);
    const dur = await page.evaluate(() => window.CFG.dur);
    for (let t = 0; t <= dur - 0.02 + 1e-9; t += step) {
      const r = await page.evaluate((tt, s) => { window.__render(tt); const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect();
        let o = 1; for (let p = e; p && p !== document.body; p = p.parentElement) o *= parseFloat(getComputedStyle(p).opacity);
        return [q.top, q.left, 1080 - q.right, 1920 - q.bottom, o].map((v) => Math.round(v * 100) / 100); }, t, sel);
      console.log(t.toFixed(2), r ? `top ${r[0]} left ${r[1]} right ${r[2]} bottom ${r[3]} o ${r[4]}` : 'none');
    }
    await browser.close(); srv.close();
  } else if (mode === 'shot') {
    await shots(args[0], args.slice(1).map(parseFloat));
  } else if (mode === 'logos') {
    await logos(args[0], args.slice(1));
  } else if (mode === 'capture') {
    // capture <url> <out.png> [cssWidth] [cssHeight]: a real page at 2x (light theme, logged out)
    const [url, out, cw, ch] = args;
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--hide-scrollbars'] });
    const page = await browser.newPage();
    await page.setViewport({ width: +(cw || 1440), height: +(ch || 1200), deviceScaleFactor: 2 });
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 1500));
    await page.screenshot({ path: out });
    if (args[4] === 'full') { const fo = out.replace(/\.png$/, '_full.png'); await page.screenshot({ path: fo, fullPage: true }); console.log(fo); }
    console.log(out);
    await browser.close();
  } else console.log('usage: audit <ids> | shot <id> <t...> | logos out.json files...');
})();
