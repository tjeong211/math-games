// Jeopardy must look the same after the picture/theme code moved to shared files.
// node tests/jeopardy-same.mjs before   -> tests/out/before-*.png (run on the old code)
// node tests/jeopardy-same.mjs          -> tests/out/after-*.png, compared pixel by pixel
// Needs Playwright + python3. Port 8767 must be free.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const out = root + 'tests/out/';
const mode = process.argv[2] === 'before' ? 'before' : 'after';
const URL0 = 'http://127.0.0.1:8767/';
const SHOTS = ['menu', 'u1-board', 'u1-clue', 'u2h-tape'];
// Jeopardy was at the root before the home page was added, so "before" images can come from an older checkout.
const GAME = URL0 + (existsSync(root + 'jeopardy/index.html') ? 'jeopardy/' : '');
mkdirSync(out, { recursive: true });

const server = spawn('python3', ['-m', 'http.server', '8767', '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
let browser, failed = false;
const fail = m => { failed = true; console.log('FAIL ' + m) };
try {
  for (let i = 0; ; i++) {
    try { await fetch(URL0); break } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)) }
  }
  if (server.exitCode !== null) throw new Error('server did not start (port 8767 busy?)');
  browser = await chromium.launch();
  const errors = [];
  const newPage = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', colorScheme: 'light' });
    await ctx.route('**/*github.io*/**', r => r.abort());
    // Same month (so same theme) and same Daily Double on every run.
    await ctx.addInitScript(() => {
      const D = Date, now = new D(2026, 11, 15, 12).getTime();
      window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [now])) } static now() { return now } };
      let seed = 1; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    return page;
  };
  const shot = async (page, name) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(i => i.decode().catch(() => {})));
    });
    await page.mouse.move(0, 0);
    // Chromium anti-aliases the native Sound dropdown's text differently from run to run, so leave it out.
    // The "← Games" link is the one intended difference; tests/home.e2e.mjs checks it.
    await page.addStyleTag({ content: '#snd{color:transparent!important}.home{display:none!important}' });
    await page.screenshot({ path: `${out}${mode}-${name}.png`, fullPage: true, animations: 'disabled' });
  };

  let page = await newPage();
  await page.goto(GAME);
  await shot(page, 'menu');
  await page.goto(GAME + '#u1');
  await shot(page, 'u1-board');
  await page.click('.tile[data-i="12"]');
  await page.click('#bRev');
  if (!await page.locator('#fig > *').count()) fail('u1 clue 12 has no picture');
  await shot(page, 'u1-clue');
  page = await newPage();
  await page.goto(GAME + '#u2h');
  const tape = await page.evaluate(() => {
    const [k] = Object.entries(PICS.u2h).find(([k, s]) => k !== 'F' && s.t === 'tape');
    const [c, r] = k.split('.').map(Number);
    return c * GAMES.u2h.cats[0].qs.length + r;
  });
  await page.click(`.tile[data-i="${tape}"]`);
  if (!await page.locator('#fig .tape').count()) fail('u2h clue has no tape diagram');
  await shot(page, 'u2h-tape');

  if (mode === 'after') {
    // Pixel compare in the browser, so no image library is needed.
    const cmp = await browser.newPage();
    for (const name of SHOTS) {
      const [a, b] = ['before', 'after'].map(m => readFileSync(`${out}${m}-${name}.png`).toString('base64'));
      const res = await cmp.evaluate(async ([a, b]) => {
        const load = async s => {
          const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode();
          const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0);
          return c.getImageData(0, 0, i.width, i.height);
        };
        const A = await load(a), B = await load(b);
        if (A.width !== B.width || A.height !== B.height) return { size: `${A.width}x${A.height} vs ${B.width}x${B.height}`, diff: -1 };
        let diff = 0;
        for (let p = 0; p < A.data.length; p += 4) if ([0, 1, 2, 3].some(k => A.data[p + k] !== B.data[p + k])) diff++;
        return { size: `${A.width}x${A.height}`, diff };
      }, [a, b]);
      console.log(`${name}: ${res.size}, differing pixels: ${res.diff}`);
      if (res.diff !== 0) fail(name + ' changed');
    }

    // The shared files must also work from a subfolder like tug/.
    for (const hub of ['down', 'up']) {
      page = await newPage();
      if (hub === 'up') await page.context().route('https://tjeong211.github.io/class-hub/themes/themes.js',
        r => r.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'themes/themes.js', 'utf8') }));
      await page.route('**/tug/_probe.html', r => r.fulfill({ contentType: 'text/html', body:
        '<!DOCTYPE html><link rel="stylesheet" href="../css/pic.css"><body><div id="heroPic"></div>' +
        '<script src="https://tjeong211.github.io/class-hub/themes/themes.js"></script>' +
        '<script src="../js/theme.js"></script><script src="../js/pic.js"></script>' }));
      await page.goto(URL0 + 'tug/_probe.html');
      await page.waitForFunction(() => document.querySelector('#heroPic img')?.naturalWidth > 0, null, { timeout: 5000 }).catch(() => fail(`subfolder sticker, hub ${hub}`));
      const got = await page.evaluate(() => ({
        blue: document.documentElement.style.getPropertyValue('--blue'),
        src: document.querySelector('#heroPic img')?.getAttribute('src'),
        bad: hubSticker('../x.png'),
        esc: esc('<a>'),
        pic: pic({ t: 'table', r: [['x', 1, '?']] }).includes('rtab'),
      }));
      if (!got.blue || got.src?.includes('/tug/') || got.bad !== null || got.esc !== '&lt;a&gt;' || !got.pic) fail(`subfolder, hub ${hub}: ${JSON.stringify(got)}`);
      else console.log(`subfolder page, hub ${hub}: theme ${got.blue}, sticker ${got.src}`);
    }
  }
  if (errors.length) fail('page errors: ' + errors.join(' | '));
  console.log(failed ? 'FAILED' : mode === 'before' ? 'before images written' : 'PASS: no changed pixels, no page errors');
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
