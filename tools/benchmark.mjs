/** Compare two production builds in the same Chrome, at the same resolution and simulation speed. */
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const baseline = process.argv[2];
assert(baseline, 'Usage: npm run test:fps -- <previous dist directory>');
const builds = { previous: resolve(baseline), current: resolve('dist') };
assert.notEqual(builds.previous, builds.current, 'Baseline must be a separate build');
for (const dir of Object.values(builds)) await access(resolve(dir, 'index.html'));

const routes = [
  { name: 'Market waterfront', place: 'mercado', hour: 10 },
  { name: 'Zeca Xibelão at night', place: 'curral_caprichoso', hour: 21 },
];

async function measure(browser, version) {
  const server = await preview({
    configFile: false, build: { outDir: builds[version] }, preview: { host: '127.0.0.1', port: 0 },
  });
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: 640, height: 360 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
    serviceWorkers: 'block', reducedMotion: 'reduce',
  });
  try {
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.setFixedTime(new Date('2026-06-27T12:00:00Z'));
    const { port } = server.httpServer.address();
    await page.goto(`http://127.0.0.1:${port}/?dev=manual&q=low&lang=en`);
    await page.waitForFunction(() => window.__ready || document.querySelector('#fatal')?.textContent, null, { timeout: 180000 });
    await page.evaluate(() => {
      if (!window.__ready) throw Error(document.querySelector('#fatal').textContent);
      const g = window.__g;
      g.progress.start({ ...g.progress.s, day: 2, pedalDone: 3 }, 0);
      g.progress.save();
      g.toTitle();
      document.querySelector('[data-a="continue"]').click();
    });
    await page.waitForFunction(() => window.__g.mode === 'drive' && !window.__ui.blocking);
    const results = [];
    for (const route of routes) {
      const sample = await page.evaluate(async ({ place, hour }) => {
        const { __g: g, __engine: engine, __run: step, __draw: draw } = window;
        const { layout, traffic, peds } = g.w;
        const { x, z, heading } = layout.place(place).stop;
        const gl = engine.renderer.getContext();
        const pixel = new Uint8Array(4);
        g.hour = hour;
        g.sim.teleport(x, g.groundY(x, z), z, heading);
        g.rig.snap(g.sim);
        // Let the chase camera, nearby actors, lights and shaders settle before timing.
        step(1);
        g.sim.body.setLinvel({ x: 12 * Math.sin(heading), y: 0, z: 12 * Math.cos(heading) }, true);
        const frame = () => {
          step(1 / 30, { throttle: 1 });
          return draw();
        };
        // A readback at each batch boundary waits for GPU work, not just command submission.
        const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        for (let i = 0; i < 6; i++) frame();
        drain();
        const times = [];
        let info;
        for (let batch = 0; batch < 3; batch++) {
          const start = performance.now();
          for (let i = 0; i < 12; i++) {
            await new Promise(requestAnimationFrame);
            info = frame();
          }
          drain();
          times.push((performance.now() - start) / 12);
        }
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL error');
        return {
          fps: 1000 / times.sort((a, b) => a - b)[1], calls: info.calls, triangles: info.tris,
          distance: Math.hypot(g.sim.pos.x - x, g.sim.pos.z - z),
          traffic: traffic.list().length, pedestrians: !!peds.witness(g.sim.pos.x, g.sim.pos.z, 120),
        };
      }, route);
      console.log(`${version} | ${route.name}: ${sample.fps.toFixed(2)} FPS, ${sample.calls} calls, ${sample.triangles} triangles, ${sample.distance.toFixed(1)} m, ${sample.traffic} vehicles, pedestrians: ${sample.pedestrians}`);
      assert(Number.isFinite(sample.fps) && sample.fps > 0 && sample.triangles > 0, 'No rendered frames');
      assert(sample.distance > 10 && sample.traffic && sample.pedestrians, `Inactive world on ${route.name}`);
      results.push(sample.fps);
    }
    assert.deepEqual(errors, []);
    return results;
  } finally {
    await page.close();
    await server.close();
  }
}

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio',
    ...(process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
});
try {
  const previous = await measure(browser, 'previous');
  const current = await measure(browser, 'current');
  const drops = () => routes.filter((_, i) => current[i] < previous[i] * 0.85);
  if (drops().length) {
    // Confirm in reverse order so a single slow VM timeslice cannot veto a deployment.
    const next = await measure(browser, 'current');
    const base = await measure(browser, 'previous');
    for (let i = 0; i < routes.length; i++) {
      current[i] += next[i];
      previous[i] += base[i];
    }
  }
  routes.forEach(({ name }, i) => console.log(`${name}: ${((current[i] / previous[i] - 1) * 100).toFixed(1)}% FPS vs previous`));
  assert(!drops().length, `FPS regression >15%: ${drops().map(r => r.name).join(', ')}`);
} finally {
  await browser.close();
}
