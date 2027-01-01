// Math Maze student screen (maze/join.html) with the teacher screen as referee, against the emulators.
// Run with: npm run test:e2e. Port 8773 must be free. Names and IDs here are made up.
import assert from 'node:assert/strict';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { hashId } from '../maze/js/records.js';
import { mazeOf, openDirs, cellKind, neighbor, starsFor } from '../maze/js/engine.js';
import { chromium, OUT, until, step, serve, user, watch } from './e2e-helpers.mjs';

const PORT = 8773;
const BASE = `http://127.0.0.1:${PORT}`;
const HOST = `${BASE}/maze/index.html?emu=1&testSignIn=1`;
const ANIMALS = ['Panda', 'Koala', 'Fox', 'Otter', 'Lynx', 'Gecko', 'Heron', 'Bison', 'Moose', 'Newt', 'Seal', 'Wren',
  'Yak', 'Ibis', 'Mole', 'Crab', 'Dove', 'Hare', 'Kiwi', 'Lark', 'Orca', 'Puma', 'Swan', 'Toad'];
const idOf = (name) => String(400100 + ANIMALS.indexOf(name));
// What the student page must never load: answers, question makers, the engine, records.
const FORBIDDEN = [/\/maze\/js\/(engine|topics|records|referee|host|host-game)\.js/, /\/tug\/js\/gen\//, /\/tug\/js\/answers\.js/,
  /\/tug\/js\/game\.js/, /\/data\/games\.js/, /\/data\/pictures\.js/];
const IPAD = { width: 820, height: 1180 }, IPAD_WIDE = { width: 1180, height: 820 }, PHONE = { width: 390, height: 844 };

const server = await serve(PORT);
let browser, failed = false;
try {
  browser = await chromium.launch();
  const errors = [], requests = [];
  const t = await user(true);
  const salt = 'cd'.repeat(16);
  const students = await Promise.all(ANIMALS.map(async (name, i) => ({ key: `kj${String(i).padStart(4, '0')}abcdef`, name, hash: await hashId(salt, idOf(name)) })));
  const keyOf = (name) => students.find((s) => s.name === name).key;
  await setDoc(doc(t.db, 'rosters', 'classJ'), { name: 'Period 3', salt, students });

  // The teacher screen opens a game.
  const hctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await hctx.route('**/*github.io*/**', (r) => r.abort());
  const host = await hctx.newPage();
  watch(host, 'host', errors);
  await host.goto(HOST);
  await host.click('#bSignIn');
  await host.waitForSelector('#home:not([hidden])');
  await host.click('#bNew');
  await host.waitForSelector('#setup:not([hidden]) .topic');
  await host.click('.topic[data-t="u1a"]');
  await host.click('#classPick button[data-c="classJ"]');
  await host.click('#bCreate');
  await host.waitForSelector('#lobby:not([hidden])');
  const code = (await host.locator('#code').innerText()).trim();
  const JOIN = `${BASE}/maze/join.html?g=${code}&emu=1`;
  const P = async (uid) => (await getDoc(doc(t.db, 'mazes', code, 'players', uid))).data();
  const answer = (uid) => host.evaluate((u) => window.__mazeTest.answer(u), uid);

  // A student device: its own browser context (its own anonymous sign-in).
  const device = async (who, viewport, opts = {}) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, ...opts });
    await ctx.route('**/*github.io*/**', (r) => r.abort());
    const page = await ctx.newPage();
    watch(page, who, errors);
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(JOIN);
    return page;
  };
  const uidOf = (page) => page.evaluate(() => document.body.dataset.uid);
  const shots = async (page, name) => {
    await page.screenshot({ path: `${OUT}${name}.png` });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.screenshot({ path: `${OUT}${name}-dark.png` });
    await page.emulateMedia({ colorScheme: 'light' });
  };
  // The colours change every month (js/theme.js): also look at January's.
  const janShot = async (page, name) => {
    const month = (m) => page.evaluate((mm) => {
      const real = Date.prototype.getMonth;
      if (mm !== null) Date.prototype.getMonth = () => mm;
      window.applyTheme();
      window.teamColours();
      Date.prototype.getMonth = real;
    }, m);
    await month(0);
    await page.screenshot({ path: `${OUT}${name}-jan.png` });
    await month(null);
  };
  // Play must fit the screen: nothing scrolls, the controls are on screen.
  const fits = async (page, what) => {
    const m = await page.evaluate(() => {
      const r = (id) => document.getElementById(id).getBoundingClientRect();
      return { sh: document.documentElement.scrollHeight, h: innerHeight, sw: document.documentElement.scrollWidth, w: innerWidth,
        go: r('bGo').bottom, pad: r('pad').bottom, board: r('board').height };
    });
    assert.ok(m.sh <= m.h + 1 && m.sw <= m.w + 1, `${what}: page scrolls ${JSON.stringify(m)}`);
    assert.ok(m.go <= m.h && m.pad <= m.h, `${what}: controls off screen ${JSON.stringify(m)}`);
    assert.ok(m.board >= 200, `${what}: maze too small ${JSON.stringify(m)}`);
  };

  // 1. Join on an iPad: pick a name, a wrong ID, pick again, the right ID.
  const ipad = await device('ipad', IPAD);
  await ipad.waitForSelector('#names:not([hidden]) #nameList button');
  assert.equal(await ipad.locator('#nameList button').count(), 24);
  assert.equal(await ipad.locator('a').count(), 0, 'no links on the student page');
  await shots(ipad, 'maze-join-names');
  await ipad.click('#nameList button:text-is("Fox")');
  await ipad.waitForSelector('#idbox:not([hidden])');
  assert.equal(await ipad.getAttribute('#sid', 'inputmode'), 'numeric');
  await ipad.fill('#sid', idOf('Panda'));
  await ipad.click('#bId');
  await until('wrong ID', async () => /That ID doesn’t match\. Ask your teacher\./.test(await ipad.locator('#idFb').innerText()));
  await shots(ipad, 'maze-join-wrong-id');
  await ipad.click('#bNotMe');
  await ipad.click('#nameList button:text-is("Panda")');
  await ipad.fill('#sid', '999');
  await ipad.press('#sid', 'Enter');
  await until('wrong ID again', async () => /doesn’t match/.test(await ipad.locator('#idFb').innerText()));
  await ipad.fill('#sid', ` ${idOf('Panda')} `);
  await ipad.click('#bId');
  await ipad.waitForSelector('#lobby:not([hidden])');
  assert.match(await ipad.locator('#lobby').innerText(), /You’re in, Panda!/);
  const pandaUid = await uidOf(ipad);
  assert.equal((await P(pandaUid)).key, keyOf('Panda'));
  await shots(ipad, 'maze-join-lobby');
  step('iPad: names, wrong ID, pick another name, right ID, lobby');

  // 2. A phone joins (reduced motion: no walking animation).
  const phone = await device('phone', PHONE, { reducedMotion: 'reduce', isMobile: true });
  await phone.click('#nameList button:text-is("Koala")');
  await phone.fill('#sid', idOf('Koala'));
  await phone.dblclick('#bId'); // a double tap sends one check
  await phone.waitForSelector('#lobby:not([hidden])');
  const koalaUid = await uidOf(phone);
  step('phone: joined');

  // 3. Start: both see the maze, a question and only the open ways.
  await host.click('#bStart');
  for (const [page, uid] of [[ipad, pandaUid], [phone, koalaUid]]) {
    await page.waitForSelector('#play:not([hidden])');
    const p = await P(uid);
    await page.waitForSelector(`body[data-ev="${p.ev}"]`);
    assert.equal(await page.locator('#qText').innerText(), p.q.text);
    const shownDirs = await page.locator('#pad button:visible').evaluateAll((bs) => bs.map((b) => b.dataset.d).sort());
    assert.deepEqual(shownDirs, [...p.view.open].sort());
    assert.match(await page.locator('#hLv').innerText(), /Lv 1/);
    assert.equal(await page.locator('#hHearts, .hearts').count(), 0, 'no hearts');
    assert.equal(await page.locator('#bGo').isDisabled(), true, 'Go waits for a way and an answer');
  }
  await fits(ipad, 'iPad portrait');
  await fits(phone, 'phone');
  step('start: maze, question, open ways only, Go disabled');

  // ---- moves ----
  const ends = (maze, cell, dir) => { // where a way leads: the cell where the walk stops, and its kind
    let c = neighbor(maze, cell, dir), d = dir;
    const back = { U: 'D', D: 'U', L: 'R', R: 'L' };
    while (cellKind(maze, c) === 'corridor') { d = openDirs(maze, c).find((x) => x !== back[d]); c = neighbor(maze, c, d) }
    return { cell: c, kind: cellKind(maze, c) };
  };
  const towardExit = (state) => { // first way of the path to the exit
    const maze = mazeOf(state);
    const prev = new Map([[state.cell, null]]);
    const q = [state.cell];
    while (q.length) {
      const c = q.shift();
      if (c === maze.exit) break;
      for (const d of openDirs(maze, c)) { const n = neighbor(maze, c, d); if (!prev.has(n)) { prev.set(n, [c, d]); q.push(n) } }
    }
    let c = maze.exit, d = null;
    while (prev.get(c)) { [c, d] = [prev.get(c)[0], prev.get(c)[1]]; if (c === state.cell) return d }
    return d;
  };
  async function move(page, uid, dir, right, { keepPop = false } = {}) {
    const before = await P(uid);
    assert.ok(before.view.open.includes(dir));
    await page.click(`#pad button[data-d="${dir}"]`);
    assert.equal(await page.getAttribute(`#pad button[data-d="${dir}"]`, 'aria-pressed'), 'true');
    await page.fill('#ans', right ? await answer(uid) : 'nope');
    assert.equal(await page.locator('#bGo').isDisabled(), false);
    await page.click('#bGo');
    if (keepPop) return before;
    await page.waitForSelector(`body[data-ev="${before.ev + 1}"]:not([data-busy])`, { timeout: 20000 });
    return P(uid);
  }

  // 4. iPad: a wrong answer (the maze picks the way), then a dead end on purpose, then the way out.
  let p = await P(pandaUid);
  const wrongDir = p.view.open[0];
  await ipad.click(`#pad button[data-d="${wrongDir}"]`);
  await ipad.fill('#ans', 'nope');
  await ipad.click('#bGo');
  await ipad.waitForSelector('#toast.no:not([hidden])');
  assert.match(await ipad.locator('#toast').innerText(), /Wrong — the maze chose/);
  await ipad.waitForSelector(`body[data-ev="${p.ev + 1}"]:not([data-busy])`, { timeout: 20000 });
  p = await P(pandaUid);
  assert.equal(p.right, false);
  assert.equal(p.events[0].t, 'random');
  if (p.view.open.length === 1 && p.view.open[0] === wrongDir) assert.fail('random way');
  step('iPad: wrong answer, the maze chose a way');

  // Walk right answers until a way leads to a dead end; take it.
  let lostOne = false;
  for (let i = 0; i < 30 && !lostOne; i++) {
    const maze = mazeOf(p.state);
    const dead = p.view.open.find((d) => ends(maze, p.state.cell, d).kind === 'deadend');
    if (dead) {
      await ipad.click(`#pad button[data-d="${dead}"]`);
      await ipad.fill('#ans', await answer(pandaUid));
      const was = p.state;
      await ipad.click('#bGo');
      await ipad.waitForSelector('#toast.no:has-text("Dead end")');
      assert.match(await ipad.locator('#toast').innerText(), /^Dead end! Back to the last turn\.$/);
      // The banner sits on the question card, never over the maze (the flag or the explorer).
      const tb = await ipad.locator('#toast').boundingBox();
      const mb = await ipad.locator('#mz').boundingBox();
      const ab = await ipad.locator('#ask').boundingBox();
      assert.ok(tb.y >= mb.y + mb.height && tb.y >= ab.y && tb.y + tb.height <= ab.y + ab.height, 'banner off the maze');
      await ipad.screenshot({ path: `${OUT}maze-join-deadend.png` });
      await ipad.waitForSelector(`body[data-ev="${p.ev + 1}"]:not([data-busy])`, { timeout: 20000 });
      p = await P(pandaUid);
      assert.deepEqual(p.events.map((e) => e.t), ['walk', 'deadend', 'back']);
      assert.deepEqual([p.state.ms, p.state.cell, p.state.wrong], [was.ms, was.cell, was.wrong], 'same maze, same turn, nothing lost');
      lostOne = true;
    } else {
      // Somewhere new: not the way back, and not the exit yet.
      const ways = p.view.open.filter((d) => ends(maze, p.state.cell, d).kind === 'intersection');
      const fresh = ways.filter((d) => !(ends(maze, p.state.cell, d).cell in p.view.cells));
      p = await move(ipad, pandaUid, (fresh[0] ?? ways[0] ?? towardExit(p.state)), true);
    }
  }
  assert.ok(lostOne, 'found a dead end');
  assert.equal(await ipad.locator('#hRight').innerText(), String(p.state.stats.right));
  step('iPad: right answers move the tapped way; a dead end just goes back');

  // 5. Reload mid-game: straight back into the same maze (same anonymous sign-in), no name or ID again.
  const shapeBefore = await ipad.locator('#hShape').innerText();
  await ipad.reload();
  await ipad.waitForSelector('#play:not([hidden])');
  await ipad.waitForSelector(`body[data-ev="${p.ev}"]`);
  assert.equal(await ipad.locator('#hShape').innerText(), shapeBefore);
  assert.equal(await ipad.locator('#qText').innerText(), p.q.text);
  assert.equal(await uidOf(ipad), pandaUid);
  assert.match(await ipad.locator('#hClock').innerText(), /^\d+:\d\d$/);
  step('iPad: reload resumes the same maze without joining again');

  // Pick a way (shown on the maze), then screenshots of play.
  await ipad.click(`#pad button[data-d="${p.view.open[0]}"]`);
  await ipad.fill('#ans', '12');
  assert.equal(await ipad.locator('#mzTok .pick').count(), 1);
  await shots(ipad, 'maze-join-play');
  await janShot(ipad, 'maze-join-play');
  await ipad.setViewportSize(IPAD_WIDE);
  // The answer box has focus (fill), so the play screen follows the new height once the resize event runs.
  await until('refitted to landscape', async () => ['', `${IPAD_WIDE.height}px`].includes(await ipad.evaluate(() => document.getElementById('play').style.height)));
  await fits(ipad, 'iPad landscape');
  await shots(ipad, 'maze-join-play-wide');
  await ipad.setViewportSize(IPAD);
  // The keyboard: while the answer box has focus the play screen takes the visible height
  // (a smaller viewport stands in for the iPad keyboard), so the question, answer and Go stay on screen.
  await ipad.focus('#ans');
  await ipad.setViewportSize({ width: 820, height: 760 });
  await until('fitted to the visible part', async () => (await ipad.evaluate(() => document.getElementById('play').style.height)) === '760px');
  await fits(ipad, 'iPad with the keyboard up');
  await ipad.screenshot({ path: `${OUT}maze-join-keyboard.png` });
  await ipad.setViewportSize(IPAD);
  await ipad.evaluate(() => document.getElementById('ans').blur());
  await until('back to normal', async () => (await ipad.evaluate(() => document.getElementById('play').style.height)) === '');
  await ipad.click(`#pad button[data-d="${p.view.open[0]}"]`); // unpick
  await ipad.fill('#ans', '');

  // 6. Escape: right answers along the way out. One wrong answer in this maze: 3 stars, then Lv 2.
  for (let i = 0; i < 40; i++) {
    const d = towardExit(p.state);
    const last = ends(mazeOf(p.state), p.state.cell, d).kind === 'exit';
    if (last) {
      const before = await move(ipad, pandaUid, d, true, { keepPop: true });
      await ipad.waitForSelector('#pop:not([hidden])', { timeout: 20000 });
      assert.match(await ipad.locator('#popTitle').innerText(), /You escaped!/);
      assert.equal(p.state.wrong, 1);
      assert.equal(await ipad.locator('#popStars svg.on').count(), starsFor(p.state.wrong));
      await ipad.waitForTimeout(900);
      await shots(ipad, 'maze-join-escaped');
      if (await ipad.locator('#pop').isVisible()) await ipad.click('#bPop');
      await ipad.waitForSelector(`body[data-ev="${before.ev + 1}"]:not([data-busy])`);
      p = await P(pandaUid);
      break;
    }
    p = await move(ipad, pandaUid, d, true);
  }
  assert.equal(p.state.level, 2);
  assert.equal(p.state.stats.escaped, 1);
  assert.match(await ipad.locator('#hLv').innerText(), /Lv 2/);
  assert.equal(await ipad.locator('#hStars').innerText(), String(p.state.stats.stars));
  assert.equal(p.state.stats.stars, 3);
  assert.equal(p.state.wrong, 0);
  step('iPad: escaped with stars, next maze is Lv 2');

  // 7. Phone: right and wrong answers, screenshots.
  let k = await P(koalaUid);
  for (const right of [true, false, true]) k = await move(phone, koalaUid, k.view.open[0], right);
  assert.equal(k.state.stats.tried, 3);
  assert.equal(await phone.locator('#hRight').innerText(), String(k.state.stats.right));
  await phone.click(`#pad button[data-d="${k.view.open[0]}"]`);
  await phone.fill('#ans', '3/4');
  await fits(phone, 'phone with a question');
  await shots(phone, 'maze-join-phone');
  await janShot(phone, 'maze-join-phone');
  await phone.fill('#ans', '');
  step('phone: right and wrong answers');

  // 8. Koala on a second device: picks the name and ID again, the teacher moves the game there.
  const phone2 = await device('phone2', PHONE, { isMobile: true });
  await phone2.click('#nameList button:text-is("Koala")');
  await phone2.fill('#sid', idOf('Koala'));
  await phone2.click('#bId');
  await phone2.waitForSelector('#wait:not([hidden])');
  assert.match(await phone2.locator('#wait').innerText(), /playing on another device/);
  await host.click('#alertsB .alert:has-text("Koala") button');
  await phone2.waitForSelector('#play:not([hidden])');
  const koala2 = await uidOf(phone2);
  await until('moved', async () => (await P(koala2))?.ev === k.ev);
  await phone2.waitForSelector(`body[data-ev="${k.ev}"]`);
  assert.equal(await phone2.locator('#hRight').innerText(), String(k.state.stats.right));
  await phone.waitForSelector('#wait:not([hidden])');
  assert.match(await phone.locator('#wait').innerText(), /moved to another device/);
  k = await move(phone2, koala2, (await P(koala2)).view.open[0], true);
  step('second device: Move here keeps the maze; the old phone is told');

  // 9. End game while Koala taps Go: the answer counts or not, but the end screen and the record agree.
  const finalP = await P(pandaUid);
  k = await P(koala2);
  await phone2.click(`#pad button[data-d="${k.view.open[0]}"]`);
  await phone2.fill('#ans', await answer(koala2));
  await host.click('#bEnd');
  await host.waitForTimeout(600);
  await Promise.all([phone2.click('#bGo'), host.click('#bEnd')]);
  await host.waitForSelector('#end:not([hidden])');
  await ipad.waitForSelector('#end:not([hidden])');
  assert.match(await ipad.locator('#end').innerText(), /Great work, Panda![\s\S]*Your teacher has your score/);
  const facts = await ipad.locator('#endFacts .fact b').allInnerTexts();
  assert.deepEqual(facts, [String(finalP.state.stats.stars), String(finalP.state.stats.escaped), String(finalP.state.stats.right), `Lv ${finalP.state.level}`]);
  await shots(ipad, 'maze-join-end');
  await phone2.waitForSelector('#end:not([hidden])');
  const krec = await until('Koala saved', async () => (await getDoc(doc(t.db, 'records', keyOf('Koala')))).data());
  assert.equal(krec.history.length, 1, 'saved once');
  assert.ok([k.state.stats.tried, k.state.stats.tried + 1].includes(krec.history[0].tried));
  await until('end screen = record', async () => (await phone2.locator('#endFacts .fact b').allInnerTexts()).join()
    === [krec.history[0].stars, krec.history[0].escaped, krec.history[0].right, `Lv ${krec.history[0].level}`].join());
  await shots(phone2, 'maze-join-end-phone');
  // After the game is deleted, a reload still shows the end screen (no name kept on the device).
  await until('game deleted', async () => !(await getDoc(doc(t.db, 'mazes', code))).exists());
  await ipad.reload();
  await ipad.waitForSelector('#end:not([hidden])');
  assert.match(await ipad.locator('#end').innerText(), /Great work!/);
  assert.equal(await ipad.locator('#endFacts .fact b').first().innerText(), String(finalP.state.stats.stars));
  const stored = await ipad.evaluate(() => JSON.stringify(localStorage));
  assert.ok(!stored.includes('Panda'), 'no name in the device storage');
  step('end: stars, escapes, right answers and level; reload after the game is gone');

  // 10. A game that does not exist.
  const lost = await device('lost', PHONE);
  await lost.goto(`${BASE}/maze/join.html?g=QQQQ&emu=1`);
  await until('not found', async () => /Game not found/.test(await lost.locator('#note').innerText()));
  step('unknown code: Game not found');

  // The student pages never asked for answers, question makers or the engine.
  const bad = requests.filter((u) => FORBIDDEN.some((re) => re.test(u)));
  assert.deepEqual(bad, [], `student page loaded: ${bad.join(', ')}`);
  assert.ok(requests.some((u) => u.includes('/maze/js/draw.js')), 'requests were recorded');
  step('student pages never load engine.js, topics.js, records.js, tug/js/gen/, answers.js, game.js, data/games.js');

  assert.deepEqual(errors, [], errors.join('\n'));
  step('no page errors');
} catch (e) {
  failed = true;
  console.log('FAIL ' + (e.stack || e));
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
