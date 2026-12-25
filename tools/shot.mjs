#!/usr/bin/env node
/**
 * Headless screenshot / smoke-test helper (software WebGL, so it works on machines without a GPU).
 *
 *   node tools/shot.mjs --url /dev/city.html --out /tmp/shots/city.png
 *   node tools/shot.mjs --url / --shot "window.__game.cam(1)::/tmp/a.png" --shot "window.__game.cam(2)::/tmp/b.png"
 *
 * Options
 *   --url      path on the dev server (default "/") or absolute URL
 *   --base     server origin (default http://localhost:5173)
 *   --out      screenshot path (single shot)
 *   --shot     "<js expression>::<png path>"; repeatable, evaluated in order. Expression may return a promise.
 *   --size     WxH (default 960x540)
 *   --wait     JS expression polled until truthy (default "window.__ready === true")
 *   --timeout  seconds (default 180)
 *   --settle   ms to wait before each screenshot (default 400)
 *   --eval     JS expression evaluated once after ready; the result is printed as JSON
 *              (in --eval and --shot, "@file.js" evaluates the contents of a file)
 *   --touch    emulate a touch device
 *   --offline  once ready, cut the network and load the page again, as on a plane. Needs the final version:
 *              npm run build && npm run preview, then --base http://localhost:4173
 *
 * A lock file serialises Chrome instances: software rendering is heavy on CPU and memory.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright-core';

if (!process.env.SHOT_LOCKED) {
  // SHOT_SLOTS=2 allows a second instance on machines with memory to spare (about 1.5 GB each).
  const slots = ['/tmp/motocar-chrome.lock', '/tmp/motocar-chrome-2.lock'].slice(0, Number(process.env.SHOT_SLOTS || 1));
  const run = (...flags) => spawnSync('flock', [...flags, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SHOT_LOCKED: '1' } });
  const BUSY = 97;
  let r = null;
  for (const s of slots) {
    r = run('-n', '-E', String(BUSY), s);
    if (r.error || r.status !== BUSY) break;
  }
  if (!r.error && r.status === BUSY) r = run(slots[process.pid % slots.length]);
  // Without flock (macOS, Windows) just run unlocked.
  if (!r.error) process.exit(r.status ?? 1);
}

const args = process.argv.slice(2);
const opt = { url: '/', base: 'http://localhost:5173', size: '960x540', wait: 'window.__ready === true', timeout: '180', settle: '400' };
const shots = [];
for (let i = 0; i < args.length; i++) {
  const k = args[i].replace(/^--/, '');
  if (k === 'touch' || k === 'offline') { opt[k] = true; continue; }
  const v = args[++i];
  if (k === 'shot') {
    const at = v.lastIndexOf('::');
    shots.push({ js: v.slice(0, at), out: v.slice(at + 2) });
  } else opt[k] = v;
}
if (opt.out) shots.push({ js: '', out: opt.out });

const code = (js) => (js.startsWith('@') ? readFileSync(js.slice(1), 'utf8') : js);
const [width, height] = opt.size.split('x').map(Number);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
let failed = false;
try {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: !!opt.touch, isMobile: !!opt.touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const seen = new Map();
  const log = (kind, text) => {
    const key = `${kind}: ${text}`.slice(0, 1200);
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    if (n === 1) console.log(`[${key}]`);
  };
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) || process.env.SHOT_VERBOSE) log(m.type(), m.text()); });
  page.on('pageerror', (e) => { failed = true; log('PAGEERROR', e.stack || e.message); });
  page.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }));
  page.on('requestfailed', (r) => log('REQFAIL', r.url()));
  const ready = async (how, load) => {
    const t0 = Date.now();
    await load();
    await page.waitForFunction(opt.wait, null, { timeout: Number(opt.timeout) * 1000, polling: 250 });
    console.log(`${how} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  };
  await ready('ready', () => page.goto(new URL(opt.url, opt.base).href, { waitUntil: 'load', timeout: 60000 }));
  if (opt.offline) {
    // The service worker only starts work once the whole game has been downloaded.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await ctx.setOffline(true);
    await ready('ready without a network', () => page.reload({ waitUntil: 'load', timeout: 60000 }));
  }
  if (opt.eval) console.log('eval:', JSON.stringify(await page.evaluate(code(opt.eval)), null, 1));
  for (const s of shots) {
    if (s.js) {
      const r = await page.evaluate(code(s.js));
      if (r !== undefined && r !== null && typeof r !== 'function') console.log('->', JSON.stringify(r)?.slice(0, Number(process.env.SHOT_CHARS || 1500)));
    }
    await page.waitForTimeout(Number(opt.settle));
    mkdirSync(dirname(s.out), { recursive: true });
    await page.screenshot({ path: s.out, timeout: 120000 });
    console.log(`saved ${s.out}`);
  }
} catch (e) {
  failed = true;
  console.log('FAILED:', e.message.split('\n').slice(0, 6).join('\n'));
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
