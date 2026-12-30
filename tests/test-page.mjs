// tug/test.html against the emulators. Run with: npm run test:page. Port 8768 must be free.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const URL0 = 'http://127.0.0.1:8768/tug/test.html';
mkdirSync(root + 'tests/out', { recursive: true });

const server = spawn('python3', ['-m', 'http.server', '8768', '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
let browser, failed = false;
try {
  for (let i = 0; ; i++) {
    try { await fetch(URL0); break } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)) }
  }
  browser = await chromium.launch();
  const run = async (name, query, banner, icons, block) => {
    const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, colorScheme: name === 'dark' ? 'dark' : 'light' });
    await ctx.route('**/*github.io*/**', r => r.abort());
    if (block) await ctx.route(block, r => r.abort());
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(URL0 + query);
    await page.waitForFunction(() => !document.querySelector('#banner').textContent.startsWith('Checking'), null, { timeout: 45000 });
    const got = await page.evaluate(() => ({
      banner: document.querySelector('#banner').textContent,
      icons: [...document.querySelectorAll('li b')].map(b => b.textContent).join(''),
      rows: [...document.querySelectorAll('li')].map(li => li.innerText.replace(/\s+/g, ' ')),
    }));
    await page.screenshot({ path: `${root}tests/out/test-page-${name}.png` });
    const ok = got.banner === banner && got.icons === icons && !errors.length;
    if (!ok) failed = true;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got.banner} | ${got.rows.join(' | ')}${errors.length ? ' | ' + errors : ''}`);
    await ctx.close();
  };
  await run('light', '?emu=1', 'All good!', '✅✅✅✅');
  await run('dark', '?emu=1', 'All good!', '✅✅✅✅');
  await run('no-config', '', 'Not set up yet', '⏳⏳⏳⏳');
  await run('blocked', '?emu=1', 'Not working: Saved', '✅✅❌⏳', /127\.0\.0\.1:8080/);
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
