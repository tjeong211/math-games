// Home page and the links between it and the games. Run with: npm run test:e2e. Port 8771 must be free.
import assert from 'node:assert/strict';
import { chromium, OUT, step, serve } from './e2e-helpers.mjs';

const PORT = 8771;
const HOME = `http://127.0.0.1:${PORT}/`;

const server = await serve(PORT);
let browser, failed = false;
try {
  browser = await chromium.launch();
  const errors = [];
  const newPage = async (opts) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce', ...opts });
    // Only this server: github.io is aborted so the backup theme is used, and tug/ must not reach the real Firebase.
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  };
  const shot = async (page, name) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    });
    await page.screenshot({ path: `${OUT}${name}.png`, fullPage: true });
  };
  const atHome = async (page) => {
    await page.waitForURL(HOME);
    assert.equal(await page.locator('h1').innerText(), "Mr. Jeong's Math Playground");
  };

  const page = await newPage();
  await page.goto(HOME);
  await atHome(page);
  await page.waitForFunction(() => document.querySelector('#heroPic img')?.naturalWidth > 0);
  assert.ok(await page.evaluate(() => document.documentElement.style.getPropertyValue('--blue')), 'theme applied');
  assert.equal(await page.locator('.game').count(), 4);
  assert.equal(await page.locator('a.game').count(), 3, 'Escape Room is not a link');
  await shot(page, 'home-light');
  step('home page: theme, sticker, three game links and one coming soon');

  await page.click('a.game[href="jeopardy/"]');
  await page.waitForURL(HOME + 'jeopardy/');
  await page.waitForFunction(() => document.querySelector('#heroPic img')?.naturalWidth > 0);
  await shot(page, 'jeopardy-menu');
  await page.click('#go');
  await page.waitForSelector('#game:not([hidden]) .tile');
  await page.click('#bMenu');
  await page.click('#menuWrap a.home');
  await atHome(page);
  step('Jeopardy card opens jeopardy/, a game starts, "← Games" returns home');

  await page.click('a.game[href="tug/"]');
  await page.waitForURL(HOME + 'tug/');
  await page.waitForSelector('#signin:not([hidden])');
  await page.click('#hero a.home');
  await atHome(page);
  step('Tug card opens tug/, "← Games" returns home');

  await page.click('a.game[href="maze/"]');
  await page.waitForURL(HOME + 'maze/');
  await page.waitForSelector('#signin:not([hidden])');
  await page.click('#hero a.home');
  await page.waitForURL(HOME + 'index.html');
  assert.equal(await page.locator('h1').innerText(), "Mr. Jeong's Math Playground");
  step('Math Maze card opens maze/, "← Games" returns home');

  await page.goto(HOME + 'tug/join.html?g=ABCD');
  await page.waitForSelector('#loading', { state: 'hidden' });
  const links = await page.evaluate(() => [...document.querySelectorAll('[href]')].filter((e) => e.matches('a, area')).map((e) => e.href));
  assert.deepEqual(links, [], 'the student page has no links');
  step('join.html has no link home or to Jeopardy');

  const dark = await newPage({ colorScheme: 'dark' });
  await dark.goto(HOME);
  await shot(dark, 'home-dark');
  const phone = await newPage({ viewport: { width: 390, height: 844 } });
  await phone.goto(HOME);
  await shot(phone, 'home-phone');
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll on a phone');

  assert.deepEqual(errors, [], errors.join('\n'));
  step('dark and phone screenshots, no page errors');
} catch (e) {
  failed = true;
  console.log('FAIL ' + (e.stack || e));
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
