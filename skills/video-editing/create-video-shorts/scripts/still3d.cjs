// still3d.cjs - PNG stills of any page in W/gfx at given times, through headless Chrome on the hardware GPU (ANGLE/D3D11),
// served over a tiny local http server (ES modules + import maps need http, not file://). Made for 3D (K3D kit) beats but
// works for every graphics page.
//
//   node scripts/still3d.cjs <page>[?query] <t1,t2,...> [options]
//     <page>        s2_r0 | s2_r0.html | view3d.html?m=gpu&az=30   (relative to W/gfx; the query reaches the page)
//     <t...>        run-relative seconds, comma separated (default 0)
//   options
//     --dpr 2       device scale (default 1 = the short's own 1080x1920 output; 2 = a closer look at fine detail)
//     --size WxH    viewport in layout px (default 1080x1920; e.g. 700x550 for a standalone transparent still)
//     --alpha       transparent PNG (omitBackground; the page itself must not paint a background - e.g. view3d.html?alpha=1
//                   or a standalone 3D page). A 2D composition can then place the PNG as an image asset.
//     --out PATH    a file (one time) or a folder (default W/chk/3d/); files are <page>_<t>[_2x].png
//     --timing      also print the GPU time of one 3D frame (renders 3 extra frames with a GPU sync)
//     --eval JS     print the value of a JS expression after each seek (e.g. "document.getElementById('x').style.transform")
//
// What it waits for: document fonts, every window.__hf.buildReady promise (the K3D build), then per time: the page's GSAP
// timeline is seeked (compositions built by build_gfx_common.page), or window.__K3D.render(t) is called (standalone pages);
// the 3D stage's async screen frames (window.__K3D.prepare) are awaited first. Prints page errors and 404s.
// Chrome: env CHROME (path) or the usual install paths; puppeteer-core from the npx cache (npx puppeteer-core once if missing).
const path = require('path'), fs = require('fs'), http = require('http'), os = require('os');

function findPuppeteer() {
  try { return require.resolve('puppeteer-core'); } catch (e) { /* npx cache */ }
  const NPX = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.npm'), process.env.LOCALAPPDATA ? 'npm-cache' : '', '_npx');
  if (fs.existsSync(NPX)) for (const d of fs.readdirSync(NPX)) { const p = path.join(NPX, d, 'node_modules', 'puppeteer-core'); if (fs.existsSync(p)) return p; }
  throw new Error('puppeteer-core not found: run `npx --yes puppeteer-core@latest --version` once');
}
function findChrome() {
  const c = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  for (const p of c) if (p && fs.existsSync(p)) return p;
  throw new Error('Chrome not found: set CHROME=<path>');
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.cjs': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.mp4': 'video/mp4',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream' };

const argv = process.argv.slice(2);
if (!argv.length || argv[0] === '-h' || argv[0] === '--help') { console.log(fs.readFileSync(__filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(0); }
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes(k);
const W = path.resolve(__dirname, '..'), GFX = path.join(W, 'gfx');
let [pageArg, timesArg] = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--dpr', '--size', '--out', '--eval'].includes(argv[i - 1])));
const times = (timesArg || '0').split(',').map(Number);
let [pfile, query] = pageArg.split('?'); if (!pfile.endsWith('.html')) pfile += '.html';
const dpr = parseFloat(opt('--dpr', '1')); const [vw, vh] = opt('--size', '1080x1920').split('x').map(Number);
const alpha = flag('--alpha'), timing = flag('--timing'), evalJs = opt('--eval', null);
const outArg = opt('--out', path.join(W, 'chk', '3d'));

const srv = http.createServer((q, r) => {
  const f = path.join(GFX, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(GFX) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' });
  fs.createReadStream(f).pipe(r);
});
srv.listen(0, '127.0.0.1', async () => {
  const puppeteer = require(findPuppeteer());
  const browser = await puppeteer.launch({ executablePath: findChrome(), headless: 'new',
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type()) && !/X3577|GPU stall|Failed to load resource/.test(m.text())) console.log('[page]', m.type(), m.text().slice(0, 400)); });
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 600)));
  page.on('requestfailed', (r) => console.log('[failed]', r.url()));
  page.on('response', (r) => { if (r.status() === 404 && !r.url().endsWith('favicon.ico')) console.log('[404]', r.url()); });
  await page.setViewport({ width: vw, height: vh, deviceScaleFactor: dpr });
  await page.evaluateOnNewDocument(() => { window.__timelines = window.__timelines || {}; });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${srv.address().port}/${pfile}${query ? '?' + query : ''}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  try {
    await page.waitForFunction('!window.__hf || !window.__hf.buildReady || Object.keys(window.__hf.buildReady).length > 0 || window.__K3D', { timeout: 15000 });
    await page.evaluate(() => Promise.all(Object.values((window.__hf && window.__hf.buildReady) || {})));
  } catch (e) { console.log('build wait:', String(e).slice(0, 300)); }
  console.log(`build ${Date.now() - t0} ms`);
  const multi = times.length > 1 || !/\.png$/i.test(outArg);
  if (multi) fs.mkdirSync(outArg, { recursive: true }); else fs.mkdirSync(path.dirname(outArg), { recursive: true });
  for (const t of times) {
    const ms = await page.evaluate(async (t, timing) => {
      const S = window.__K3D;
      if (S) { const p = S.prepare(t); if (p) await p; }
      const tl = Object.values(window.__timelines || {})[0];
      if (tl) tl.seek(t, false); else if (S) S.render(t);
      await Promise.all([...document.querySelectorAll('video')].map((v) => (v.readyState >= 2 ? 0 : new Promise((r) => { v.onloadeddata = r; setTimeout(r, 1500); }))));
      let dt = 0;
      if (S && timing) { const gl = S.renderer.getContext(), px = new Uint8Array(4), a = performance.now();
        for (let i = 0; i < 3; i++) { S.render(t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } dt = (performance.now() - a) / 3; S.render(t); }
      return dt;
    }, t, timing);
    const stem = pfile.replace(/\.html$/, '') + (query ? '_' + query.replace(/[^a-z0-9]+/gi, '-').slice(0, 40) : '');
    const out = multi ? path.join(outArg, `${stem}_${t.toFixed(2)}${dpr > 1 ? '_' + dpr + 'x' : ''}.png`) : outArg;
    await page.screenshot({ path: out, omitBackground: alpha });
    console.log(out + (timing ? `  (3D frame ${ms.toFixed(1)} ms)` : ''));
    if (evalJs) console.log('  eval:', JSON.stringify(await page.evaluate((js) => { try { return eval(js); } catch (e) { return 'ERR ' + e; } }, evalJs)));
  }
  await browser.close(); srv.close();
});
