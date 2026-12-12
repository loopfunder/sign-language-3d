// Run with PLAYWRIGHT_CORE set to the path of an existing playwright-core installation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const root = new URL('../', import.meta.url);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});

const errors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const request = new URL(route.request().url());
    if (request.origin !== 'https://atlas.test') return route.abort();
    const path = request.pathname === '/' ? 'index.html' : request.pathname.slice(1);
    const file = new URL(path, root);
    if (!file.href.startsWith(root.href)) return route.abort();
    const types = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css',
      json: 'application/json', jpg: 'image/jpeg', svg: 'image/svg+xml' };
    const body = await readFile(file).catch(() => null);
    return body ? route.fulfill({ body, contentType: types[path.split('.').pop()] }) : route.fulfill({ status: 404 });
  });
  await page.goto('https://atlas.test/');
  await page.waitForFunction(() => document.querySelector('#studio-hud').textContent.includes('1 animation clip'));
  for (const width of [1366, 760, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('.sign-card.is-built').first().click();
    await page.waitForFunction(() => document.querySelector('.stage-wrap').getBoundingClientRect().top < 480);
    // Wait for a smooth scroll to settle before checking which element receives the tap.
    await page.evaluate(() => new Promise(done => {
      let last = -1, steady = 0;
      function check() {
        steady = last === window.scrollY ? steady + 1 : 0;
        last = window.scrollY;
        if (steady >= 5) done();
        else requestAnimationFrame(check);
      }
      requestAnimationFrame(check);
    }));
    const issues = await page.evaluate(() => {
      const problems = [];
      const bounds = selector => document.querySelector(selector).getBoundingClientRect();
      const play = bounds('#btn-play'), canvas = bounds('#stage canvas');
      if (document.elementFromPoint(play.x + play.width / 2, play.y + play.height / 2)?.id !== 'btn-play') {
        problems.push('sticky header hides playback');
      }
      if (Math.abs(canvas.width - bounds('#stage').width) > 1) problems.push('canvas extends beyond the stage');
      const hud = bounds('#studio-hud');
      if (canvas.bottom > hud.top + 1 && canvas.top < hud.bottom - 1) problems.push('status overlaps hands');
      if (document.documentElement.scrollWidth > innerWidth) problems.push('horizontal overflow');
      return problems;
    });
    errors.push(...issues.map(issue => width + 'px ' + issue));
  }
  await page.close();
} finally {
  await browser.close();
}
assert.deepEqual(errors, []);
console.log('Playback, status and canvas fit on desktop, tablet and both phone widths.');
