// The lower-third comparison reel: each variant of lowerthirds.html over the real opening (layout_v3 frames 0-189),
// seeked frame by frame, transparent 4K PNGs composited by ffmpeg.
//   node lt_render.mjs --preview 1.5,2.9      stills per variant over the background still -> lt/preview/
//   node lt_render.mjs --out reel.mp4          the silent reel (8 x 3.8 s)
import fs from 'node:fs'; import path from 'node:path'; import { spawn, spawnSync } from 'node:child_process';
import puppeteer from '../broll/render/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const args = process.argv.slice(2); const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const FPS = 50, N = 190, V = 8;
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  userDataDir: path.join(process.env.LOCALAPPDATA, 'video-pro-edit', 'chrome-lt', String(process.pid)),
  args: ['--allow-file-access-from-files', '--force-color-profile=srgb'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 2 } });
const page = await browser.newPage();
await page.goto('file:///' + path.join(here, 'lowerthirds.html').split(path.sep).join('/'));
await page.evaluate(() => window.ready);
const shot = () => page.screenshot({ type: 'png', omitBackground: true });
if (opt('--preview')) {
  fs.mkdirSync(path.join(here, 'preview'), { recursive: true });
  for (let i = 0; i < V; i++) for (const t of opt('--preview').split(',').map(Number)) {
    await page.evaluate((i, t) => window.render(i, t), i, t);
    fs.writeFileSync(path.join(here, 'preview', `v${i}_${t}.png`), await shot());
  }
  await browser.close(); console.log('previews done'); process.exit(0);
}
const out = opt('--out');
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-stream_loop', String(V - 1), '-i', path.join(here, 'bg.mp4'),
  '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(FPS), '-i', '-',
  '-filter_complex', '[1:v]format=rgba[o];[0:v][o]overlay=0:0:format=auto,format=yuv420p[v]', '-map', '[v]', '-frames:v', String(N * V),
  '-r', String(FPS), '-c:v', 'h264_nvenc', '-preset', 'p6', '-rc', 'vbr', '-cq', '16', '-b:v', '0',
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const write = b => new Promise(r => { if (!ff.stdin.write(b)) ff.stdin.once('drain', r); else r(); });
const t0 = Date.now();
for (let i = 0; i < V; i++) { for (let n = 0; n < N; n++) { await page.evaluate((i, t) => window.render(i, t), i, n / FPS); await write(await shot()); }
  console.log(`variant ${i + 1}/${V} ${((Date.now() - t0) / 1000).toFixed(0)}s`); }
ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close(); console.log('done', out);
