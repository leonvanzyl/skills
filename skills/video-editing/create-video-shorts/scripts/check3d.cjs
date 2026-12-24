// check3d.cjs - runs a 3D page's physical checks at EVERY output frame and reports violations. It must print 0 problems
// before a full render (references/3d-kit.md, "Checks"; render_full.sh refuses a 3D page that fails). Checks are registered by the scene on window.__check3d
// (k3d/contact.js watch(): things resting / landing must not go > 1 mm into a desk, shelf, paper stack ...; nav.js adds
// walk-through, item-through, arm-stretch and elbow-bend for people: registerPeopleChecks; contact.watchFrame adds set-edge:
// the stage showing through where the shot must read as inside the place; portrait.js adds edge:frame (bright slivers at the
// frame edge) and watchSafe's safe:<name> (the subject outside its layout's area, or above y 620 on a cover frame) - one API, one report format.
//
//   node scripts/check3d.cjs <page>[?query] [--fps 60] [--from s] [--to s] [--max 40] [--json out.jsonl]
//     prints   check3d <page>: <frames> frames, <checks> checks, <n> problems   (+ the first --max violations, one JSON line
//              each: {"check","t","what","value_mm","limit_mm","at"})          exit 1 when n > 0, 2 when the page fails to build
// The scene is posed with window.__K3D.pose(t) (camera, models, pins - no drawing), so an 8 s run checks in seconds.
const path = require('path'), fs = require('fs'), http = require('http'), os = require('os');
function findPuppeteer() {
  try { return require.resolve('puppeteer-core'); } catch (e) { /* npx cache */ }
  const NPX = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.npm'), process.env.LOCALAPPDATA ? 'npm-cache' : '', '_npx');
  if (fs.existsSync(NPX)) for (const d of fs.readdirSync(NPX)) { const p = path.join(NPX, d, 'node_modules', 'puppeteer-core'); if (fs.existsSync(p)) return p; }
  throw new Error('puppeteer-core not found: run `npx --yes puppeteer-core@latest --version` once');
}
function findChrome() {
  for (const p of [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']) if (p && fs.existsSync(p)) return p;
  throw new Error('Chrome not found: set CHROME=<path>');
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream' };
const argv = process.argv.slice(2);
if (!argv.length || argv[0] === '-h') { console.log(fs.readFileSync(__filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(0); }
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const GFX = path.join(path.resolve(__dirname, '..'), 'gfx');
let [pfile, query] = argv[0].split('?'); if (!pfile.endsWith('.html')) pfile += '.html';
const fps = +opt('--fps', 60), from = +opt('--from', 0), maxPrint = +opt('--max', 40), jsonOut = opt('--json', null);
const srv = http.createServer((q, r) => {
  const f = path.join(GFX, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(GFX) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
srv.listen(0, '127.0.0.1', async () => {
  const puppeteer = require(findPuppeteer());
  const browser = await puppeteer.launch({ executablePath: findChrome(), headless: 'new', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 400)));
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => { window.__timelines = window.__timelines || {}; });
  await page.goto(`http://127.0.0.1:${srv.address().port}/${pfile}${query ? '?' + query : ''}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__K3D || (window.__hf && window.__hf.buildReady && Object.keys(window.__hf.buildReady).length)', { timeout: 20000 });
  try {   // a page that fails to parse never resolves buildReady: give up after 60 s instead of hanging
    await page.evaluate(() => Promise.race([Promise.all(Object.values((window.__hf && window.__hf.buildReady) || {})),
      new Promise((_, j) => setTimeout(() => j(new Error('buildReady not resolved after 60 s')), 60000))]));
  } catch (e) {
    console.log(`check3d ${pfile.replace(/\.html$/, '')}: page did not build (${String(e.message || e).slice(0, 200)}) - see [pageerror] above`);
    await browser.close(); srv.close(); process.exit(2);
  }
  const info = await page.evaluate(() => {
    const root = document.querySelector('[data-composition-id]');
    return { dur: (window.CFG && window.CFG.dur) || (root && +root.dataset.duration) || 0, n: window.__check3d ? window.__check3d.list.length : 0, pose: !!(window.__K3D && window.__K3D.pose) };
  });
  const to = +opt('--to', info.dur);
  if (!info.pose) { console.log('check3d: no K3D stage (window.__K3D.pose) on this page'); }
  const frames = [];
  for (let i = Math.round(from * fps); i / fps < to - 1e-6; i++) frames.push(i / fps);
  const problems = await page.evaluate(async (frames) => {
    const out = [], S = window.__K3D, C = window.__check3d;
    if (!S || !C) return out;
    for (const t of frames) { S.pose(t); for (const v of C.run(t)) out.push(v); }
    return out;
  }, frames);
  if (jsonOut) fs.writeFileSync(jsonOut, problems.map((p) => JSON.stringify(p)).join('\n') + (problems.length ? '\n' : ''));
  problems.slice(0, maxPrint).forEach((p) => console.log(JSON.stringify(p)));
  const worst = problems.reduce((m, p) => Math.max(m, p.value_mm || 0), 0);
  console.log(`check3d ${pfile.replace(/\.html$/, '')}: ${frames.length} frames, ${info.n} checks, ${problems.length} problems` + (problems.length ? ` (worst ${worst} mm)` : ''));
  await browser.close(); srv.close();
  process.exit(problems.length ? 1 : 0);
});
